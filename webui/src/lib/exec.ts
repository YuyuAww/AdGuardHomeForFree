/**
 * KernelSU / APatch WebUI 的命令执行封装。
 *
 * 行为与重构前的 assets/index.js 完全一致：回调编号保证并发调用互不干扰，
 * 输出统一去掉 \r，执行器缺失时返回 code -1，调用方据此走降级分支。
 */

export interface ExecResult {
  /** 退出码；-1 表示当前环境没有可用执行器 */
  e: number
  /** stdout */
  s: string
}

type ExecCallback = (code: string | number, out: string, err: string) => void
type ExecFn = (cmd: string, options: string, callback: string) => void

export interface Executor {
  exec: ExecFn
}

interface ExecHost {
  [key: string]: unknown
}

const globalScope = globalThis as unknown as ExecHost

function detectExecutor(): Executor | null {
  const ksuHost = globalScope.ksu as Executor | undefined
  if (ksuHost && typeof ksuHost.exec === 'function') return ksuHost

  const apHost = globalScope.ap as Executor | undefined
  if (apHost && typeof apHost.exec === 'function') return apHost

  return null
}

let executor: Executor | null = detectExecutor()
let seq = 0

/** 当前环境是否存在可用的命令执行器（KernelSU / APatch 管理器中为 true） */
export function hasExec(): boolean {
  return executor !== null
}

/** 供开发期替身注入，生产环境不会调用 */
export function setExecutor(next: Executor | null): void {
  executor = next
}

export function exec(cmd: string): Promise<ExecResult> {
  return new Promise((resolve) => {
    const current = executor
    if (!current) {
      resolve({ e: -1, s: '' })
      return
    }

    const cbName = '_mc' + seq++
    globalScope[cbName] = (code: string | number, out: string) => {
      delete globalScope[cbName]
      const num = Number(code)
      resolve({
        e: Number.isFinite(num) ? num : 0,
        s: (out || '').replace(/\r/g, ''),
      })
    }
    current.exec(cmd, '{}', cbName)
  })
}


/**
 * 开发时的执行器替身：浏览器里没有 ksu/ap，用固定的假数据渲染界面。
 * 仅在 `vite dev` 下由 main.ts 显式启用。
 */
export function installDevExecutor(): void {
  const responses: Array<(cmd: string) => ExecResult> = [
    (cmd) => {
      if (cmd.includes('agl.pid') || cmd.includes('agh.pid')) return { e: 0, s: '12345\n' }
      return { e: 0, s: '' }
    },
  ]
  void responses

  executor = {
    exec: (cmd: string, _options: string, callback: string) => {
      const cb = globalScope[callback] as ExecCallback | undefined
      if (!cb) return
      let out = ''

      if (cmd.includes('cat') && cmd.includes('agh.pid')) {
        out = '12345'
      } else if (cmd.includes('settings.conf')) {
        out =
          'enable_iptables=true\nblock_ipv6_dns=true\nredir_port=5591\nadg_user=root\nadg_group=net_raw\n'
      } else if (cmd.includes('AdGuardHome --version')) {
        out = 'v0.107.62'
      } else if (cmd.includes('grep -m1') && cmd.includes('address:')) {
        out = '127.0.0.1:3000'
      } else if (cmd.includes('tail -n 100')) {
        out = [
          '2026/12/06 10:12:33.501234 [info] AdGuard Home is running',
          '2026/12/06 10:12:33.503210 [info] dnsproxy: starting dns proxy server',
          '2026/12/06 10:12:35.123456 [info] filter 1 updated: 12000 rules',
          '2026/12/06 10:13:01.987654 [warn] dnsproxy: upstream is slow: 1.2s',
          '2026/12/06 10:13:02.000111 [error] dnsproxy: exchange failed: EOF',
        ].join('\n')
      } else if (cmd.includes('AdGuardHome.yaml')) {
        out = [
          'schema_version: 28',
          'users:',
          '  - name: root',
          '    password: $2b$12$D3zeMIBFfzcQTqGqB.k7GOkMvqx1jgsrdiRCn2kwOHl.kNmmPfMom',
          'filters:',
          '  - enabled: true',
          '    url: "https://anti-ad.net/adguard.txt"',
          '    name: "CHN: anti-AD"',
          '    id: 1732747955',
          'whitelist_filters: []',
        ].join('\n')
      } else if (cmd.includes('--version')) {
        out = 'v0.107.62'
      }

      // 通过 setTimeout 模拟异步回调，避免同步递归导致 Vue 更新丢失。
      setTimeout(() => cb(0, out, ''), 30)
    },
  }
}
