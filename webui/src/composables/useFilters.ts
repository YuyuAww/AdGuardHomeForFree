/**
 * 订阅源（filters / whitelist_filters）的编辑状态与写回流程。
 *
 * 写回策略与重构前完全一致，这是整个页面最关键的一段：
 *   1. 核心在运行时先停止（AdGuardHome 退出时会把自己内存里的配置写回文件，
 *      先读文件再停止会读到即将被覆盖的内容）；
 *   2. 重新读取 AdGuardHome.yaml，二次确认两段仍可解析；
 *   3. 按行替换两段（spliceFilters），整体转 base64 分块送入暂存文件；
 *   4. 校验暂存文件体积，再交给 scripts/filters.sh 做最终校验与替换；
 *   5. 无论成功失败，只要开始时核心在运行就重新启动，绝不把核心留在停止状态。
 */
import { computed, reactive } from 'vue'

import { SCRIPT_FILTERS, SCRIPT_TOOL, YAML_STAGING_PATH } from '@/lib/constants'
import { exec } from '@/lib/exec'
import {
  parseFiltersYaml,
  spliceFilters,
  type FilterEntry,
  type FiltersState,
} from '@/lib/filters-yaml'
import { readYamlLines } from '@/lib/yaml-users'

export interface FilterRow {
  type: 'block' | 'allow'
  index: number
  item: FilterEntry
}

export interface FilterDraft {
  name: string
  url: string
  enabled: boolean
}

/** 推荐订阅源，与重构前保持一致 */
export const PRESETS: Record<'block' | 'allow', Array<{ name: string; url: string }>> = {
  block: [
    {
      name: 'AWAvenue Ads Rule',
      url: 'https://raw.githubusercontent.com/TG-Twilight/AWAvenue-Ads-Rule/main/AWAvenue-Ads-Rule.txt',
    },
    { name: 'CHN: anti-AD', url: 'https://anti-ad.net/adguard.txt' },
    {
      name: 'CHN: AdRules DNS List',
      url: 'https://raw.githubusercontent.com/Cats-Team/AdRules/main/dns.txt',
    },
    {
      name: 'AdGuard DNS filter',
      url: 'https://adguardteam.github.io/AdGuardSDNSFilter/Filters/filter.txt',
    },
    { name: 'OISD Blocklist Small', url: 'https://small.oisd.nl/' },
    {
      name: '1Hosts (Lite)',
      url: 'https://cdn.jsdelivr.net/gh/badmojr/1Hosts@master/Lite/adblock.txt',
    },
    {
      name: "HaGeZi's Normal Blocklist",
      url: 'https://cdn.jsdelivr.net/gh/hagezi/dns-blocklists@latest/adblock/multi.txt',
    },
    {
      name: "Steven Black's List",
      url: 'https://raw.githubusercontent.com/StevenBlack/hosts/master/hosts',
    },
  ],
  allow: [
    {
      name: "HaGeZi's Allowlist Referral",
      url: 'https://cdn.jsdelivr.net/gh/hagezi/dns-blocklists@latest/adblock/whitelist-referral.txt',
    },
  ],
}

const state = reactive({
  block: [] as FilterEntry[],
  allow: [] as FilterEntry[],
  loaded: false,
  loading: false,
  dirty: false,
  snapshot: '',
  /** 读取失败 / 解析失败的提示 key，空字符串表示正常 */
  error: '',
  applying: false,
})

function snapshotFilters(): string {
  return JSON.stringify({ block: state.block, allow: state.allow })
}

function markDirty(): void {
  state.dirty = snapshotFilters() !== state.snapshot
}

function allFilters(): FilterEntry[] {
  return state.block.concat(state.allow)
}

/** 生成不与现有条目冲突的 id（AdGuardHome 用 Unix 时间戳作为初始 id） */
function nextId(): number {
  const used = new Set(allFilters().map((f) => Number(f.id) || 0))
  let id = Math.floor(Date.now() / 1000)
  while (used.has(id) || id <= 0) id++
  return id
}

function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunk)))
  }
  return btoa(binary)
}

/**
 * 暂存文件通过 base64 传输，避免任何 YAML 字节被 shell 改写。
 * 分块是为了让每次 exec 的参数远小于内核 ARG_MAX，否则大配置会失败。
 */
const B64_CHUNK = 1200

async function writeStaging(b64: string): Promise<boolean> {
  const tmp = YAML_STAGING_PATH

  await exec(`rm -f '${tmp}'`)

  const write = async (decoder: string): Promise<void> => {
    let offset = 0
    let first = true
    while (offset < b64.length) {
      const part = b64.slice(offset, offset + B64_CHUNK)
      offset += B64_CHUNK
      const op = first ? '>' : '>>'
      await exec(`printf '%s' '${part}' | ${decoder} ${op} '${tmp}'`)
      first = false
    }
  }

  await write('base64 -d')

  let size = await exec(`wc -c < '${tmp}' 2>/dev/null | tr -d ' '`)
  if (!size.s.trim() || size.s.trim() === '0') {
    // 部分设备的 base64 由 busybox 提供，需要显式经 busybox 调用
    await exec(`rm -f '${tmp}'`)
    await write('busybox base64 -d')
    size = await exec(`wc -c < '${tmp}' 2>/dev/null | tr -d ' '`)
  }

  const bytes = Number(size.s.trim())
  return !!bytes && bytes >= 100
}

export function useFilters() {
  const rows = computed<FilterRow[]>(() => [
    ...state.block.map((item, index) => ({ type: 'block' as const, index, item })),
    ...state.allow.map((item, index) => ({ type: 'allow' as const, index, item })),
  ])

  const isEmpty = computed(() => rows.value.length === 0)

  /** 读取配置；force 用于「放弃更改」后强制刷新 */
  async function load(force = false): Promise<void> {
    if (state.loading) return
    if (state.loaded && !force) return
    if (state.dirty && !force) return

    state.loading = true
    const lines = await readYamlLines()
    state.loading = false

    if (!lines) {
      state.error = 'filter.read_fail'
      state.block = []
      state.allow = []
      state.loaded = false
      return
    }

    const parsed = parseFiltersYaml(lines)
    if (!parsed) {
      state.error = 'filter.parse_fail'
      state.block = []
      state.allow = []
      state.loaded = false
      return
    }

    state.block = parsed.block
    state.allow = parsed.allow
    state.loaded = true
    state.error = ''
    state.snapshot = snapshotFilters()
    state.dirty = false
  }

  function setEnabled(row: FilterRow, enabled: boolean): void {
    row.item.enabled = enabled
    markDirty()
  }

  function addEntry(type: 'block' | 'allow', entry: FilterDraft): void {
    state[type].push({
      enabled: entry.enabled,
      url: entry.url,
      name: entry.name,
      id: nextId(),
    })
    markDirty()
  }

  function updateEntry(type: 'block' | 'allow', index: number, entry: FilterDraft): void {
    const item = state[type][index]
    if (!item) return
    item.url = entry.url
    item.name = entry.name
    item.enabled = entry.enabled
    markDirty()
  }

  function removeEntry(type: 'block' | 'allow', index: number): void {
    state[type].splice(index, 1)
    markDirty()
  }

  /** 与现有条目重复（忽略大小写），编辑自身时排除 */
  function isDuplicate(url: string, self?: FilterEntry): boolean {
    const target = url.toLowerCase()
    return allFilters().some((f) => f !== self && f.url.toLowerCase() === target)
  }

  async function discard(): Promise<void> {
    state.dirty = false
    await load(true)
  }

  /**
   * 应用更改。
   * @param wasRunning 应用前核心是否在运行；结束时据此决定是否重新启动
   */
  async function apply(wasRunning: boolean): Promise<{ ok: boolean; key?: string }> {
    if (state.applying) return { ok: false }
    state.applying = true

    try {
      if (wasRunning) {
        await exec(`${SCRIPT_TOOL} stop`)
      }

      const lines = await readYamlLines()
      if (!lines) return { ok: false, key: 'filter.read_fail' }
      if (!parseFiltersYaml(lines)) return { ok: false, key: 'filter.parse_fail' }

      const next = spliceFilters(lines, {
        block: state.block,
        allow: state.allow,
      } satisfies FiltersState)
      if (!next) return { ok: false, key: 'filter.parse_fail' }

      const staged = await writeStaging(toBase64(next.join('\n')))
      if (!staged) return { ok: false, key: 'filter.err_write' }

      const res = await exec(`sh '${SCRIPT_FILTERS}' install 2>&1`)
      if (res.e !== 0) return { ok: false, key: 'filter.err_write' }

      state.snapshot = snapshotFilters()
      state.dirty = false
      state.loaded = false
      return { ok: true }
    } finally {
      state.applying = false
      // 核心在写入前被停止，无论写入是否成功都必须恢复运行状态。
      if (wasRunning) {
        await exec(`${SCRIPT_TOOL} start`)
      }
    }
  }

  return {
    state,
    rows,
    isEmpty,
    load,
    setEnabled,
    addEntry,
    updateEntry,
    removeEntry,
    isDuplicate,
    discard,
    apply,
  }
}
