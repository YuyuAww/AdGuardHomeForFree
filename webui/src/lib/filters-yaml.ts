/**
 * AdGuardHome.yaml 中 filters / whitelist_filters 两段的解析与重写。
 *
 * 这里刻意只做「按行编辑」：AdGuardHome 写出的配置里包含大量与本功能无关的
 * 字段（stats、querylog、dns、tls…），用完整 YAML 库解析再序列化会改变它们的
 * 排版甚至丢字段。因此解析只定位这两段，重写时也只替换这两段的行。
 *
 * 该文件的所有函数都是重构前 assets/index.js 中同名函数的直接移植。
 */

export interface FilterEntry {
  enabled: boolean
  url: string
  name: string
  id: number
}

export interface FiltersState {
  block: FilterEntry[]
  allow: FilterEntry[]
}

interface Section {
  /** `key:` 所在行的下标 */
  start: number
  /** 该段结束行的下标（不含） */
  end: number
  /** `key:` 后面的内容，用于区分 `key: []` 与块序列 */
  inline: string
}

const SECTION_RE = (key: string): RegExp => new RegExp('^' + key + ':[ \\t]*(.*)$')

/** 定位顶层 `key:` 段的行范围 */
export function findSection(lines: string[], key: string): Section | null {
  const re = SECTION_RE(key)

  for (let i = 0; i < lines.length; i++) {
    const m = re.exec(lines[i])
    if (!m) continue

    let end = lines.length
    for (let j = i + 1; j < lines.length; j++) {
      if (!lines[j].trim()) continue
      // 下一个顶层键，或顶层注释之后的内容
      if (/^[^\s#]/.test(lines[j])) {
        end = j
        break
      }
    }
    return { start: i, end: end, inline: m[1] }
  }
  return null
}

/** 去掉 YAML 标量外层引号并还原转义 */
export function unquote(value: string): string {
  const v = value.trim()

  if (v.length >= 2 && v[0] === '"' && v[v.length - 1] === '"') {
    const inner = v.slice(1, -1)
    let out = ''
    for (let i = 0; i < inner.length; i++) {
      const c = inner[i]
      if (c === '\\' && i + 1 < inner.length) {
        const n = inner[++i]
        if (n === 'n') out += '\n'
        else if (n === 't') out += '\t'
        else out += n
      } else {
        out += c
      }
    }
    return out
  }

  if (v.length >= 2 && v[0] === "'" && v[v.length - 1] === "'") {
    return v.slice(1, -1).replace(/''/g, "'")
  }

  return v
}

/** 解析段内的 `- key: value` 条目序列 */
function parseEntryLines(lines: string[], from: number, to: number): FilterEntry[] | null {
  const entries: Array<Record<string, string>> = []
  let cur: Record<string, string> | null = null

  const take = (text: string): void => {
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*:\s*(.*?)\s*$/.exec(text)
    if (!m || !cur) return
    if (m[2] !== '') cur[m[1]] = unquote(m[2])
  }

  for (let i = from; i < to; i++) {
    const line = lines[i]
    if (!line.trim() || /^\s*#/.test(line)) continue

    const item = /^\s*-\s*(.*)$/.exec(line)
    if (item) {
      if (cur) entries.push(cur)
      cur = {}
      take(item[1])
    } else {
      take(line)
    }
  }
  if (cur) entries.push(cur)

  // AdGuardHome 写出的每个条目都有 url。缺失说明这一段不是本解析器认识的形状，
  // 直接重写会丢数据，因此把整段当作无法解析处理。
  if (entries.some((e) => !e.url)) return null

  return entries.map((e) => ({
    enabled: e.enabled === undefined ? true : String(e.enabled).toLowerCase() === 'true',
    url: e.url,
    name: e.name || '',
    id: Number(e.id) || 0,
  }))
}

/**
 * AdGuardHome 自身不会写出 `filters: [{...}]` 这种行内流式语法。
 * 强行编辑会静默丢条目，因此视为不支持，交给上层报解析失败。
 */
function unsupportedInline(inline: string): boolean {
  const v = (inline || '').trim()
  return v.startsWith('[') && v !== '[]'
}

/** 解析 filters 与 whitelist_filters；不确定时返回 null（调用方不得写回） */
export function parseFiltersYaml(lines: string[]): FiltersState | null {
  const block = findSection(lines, 'filters')
  if (!block) return null
  if (unsupportedInline(block.inline)) return null

  const allow = findSection(lines, 'whitelist_filters')
  if (allow && unsupportedInline(allow.inline)) return null

  const result: FiltersState = { block: [], allow: [] }

  // 空的 inline 值表示块序列从下一行开始，这是 AdGuardHome 写非空列表的方式：
  //   filters:
  //     - enabled: true
  // 只有显式的 `[]` 才代表列表确实为空。
  if (block.inline !== '[]') {
    const parsed = parseEntryLines(lines, block.start, block.end)
    if (!parsed) return null
    result.block = parsed
  }

  if (allow && allow.inline !== '[]') {
    const parsed = parseEntryLines(lines, allow.start, allow.end)
    if (!parsed) return null
    result.allow = parsed
  }

  return result
}

/** 按 AdGuardHome 的写法给字符串加双引号 */
export function yamlQuote(value: string): string {
  const s = String(value)
  if (s === '') return '""'
  return (
    '"' +
    s
      .replace(/\\/g, '\\\\')
      .replace(/"/g, '\\"')
      .replace(/\t/g, '\\t')
      .replace(/\n/g, '\\n') +
    '"'
  )
}

function buildBlock(key: string, entries: FilterEntry[]): string[] {
  if (!entries.length) return [`${key}: []`]

  const out: string[] = [`${key}:`]
  for (const f of entries) {
    out.push(`  - enabled: ${f.enabled ? 'true' : 'false'}`)
    out.push(`    url: ${yamlQuote(f.url)}`)
    out.push(`    name: ${yamlQuote(f.name || '')}`)
    out.push(`    id: ${Number(f.id) || 0}`)
  }
  return out
}

/** 用给定条目替换文件中的两段，返回新的完整行数组；定位失败返回 null */
export function spliceFilters(lines: string[], state: FiltersState): string[] | null {
  const out = lines.slice()

  let range = findSection(out, 'filters')
  if (!range) return null
  out.splice(range.start, range.end - range.start, ...buildBlock('filters', state.block))

  range = findSection(out, 'whitelist_filters')
  if (range) {
    out.splice(
      range.start,
      range.end - range.start,
      ...buildBlock('whitelist_filters', state.allow),
    )
  } else {
    // 原文件没有 whitelist_filters 段时，紧跟在 filters 段之后补一段。
    const after = findSection(out, 'filters')
    if (!after) return null
    out.splice(after.end, 0, ...buildBlock('whitelist_filters', state.allow))
  }

  return out
}
