/**
 * 开发期命令替身。
 *
 * KernelSU / APatch 的 ksu.exec、ap.exec 只有在管理器 WebView 里才存在，
 * 桌面浏览器 `npm run dev` 时需要一份固定输出，否则界面全是空态。
 * 该文件只在 import.meta.env.DEV 为 true 时被 main.ts 引入，构建产物中会被
 * Vite 静态剔除。
 */
import type { Executor } from './exec'
import { setExecutor } from './exec'

const SAMPLE_PID = '12345'

const SAMPLE_SETTINGS = [
  'enable_iptables=true',
  'block_ipv6_dns=true',
  'redir_port=5591',
  'adg_user=root',
  'adg_group=net_raw',
  '',
].join('\n')

const SAMPLE_LOG = [
  '2026/12/06 10:12:33.501234 [info] AdGuard Home is running',
  '2026/12/06 10:12:33.503210 [info] dnsproxy: starting the DNS proxy server',
  '2026/12/06 10:12:35.123456 [info] filter 1732747955 updated: 128923 rules',
  '2026/12/06 10:13:01.987654 [warn] dnsproxy: upstream is slow: 1200ms',
  '2026/12/06 10:13:02.000111 [error] dnsproxy: exchange failed: EOF',
].join('\n')

const SAMPLE_YAML = [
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
  '',
].join('\n')

function respond(cmd: string): string {
  if (cmd.includes('agh.pid')) return SAMPLE_PID
  if (cmd.includes('settings.conf')) return SAMPLE_SETTINGS
  if (cmd.includes('grep -m1') && cmd.includes('address:')) return '127.0.0.1:3000'
  if (cmd.includes('AdGuardHome --version')) return 'v0.107.62'
  if (cmd.includes('tail -n 100')) return SAMPLE_LOG
  if (cmd.includes('AdGuardHome.yaml')) return SAMPLE_YAML
  return ''
}

export function installDevExecutor(): void {
  const dev: Executor = {
    exec: (cmd, _options, callback) => {
      const host = globalThis as unknown as Record<string, unknown>
      const cb = host[callback] as
        | ((code: number, out: string, err: string) => void)
        | undefined
      if (!cb) return
      // 异步回调，模拟真实执行器，避免同步递归打乱 Vue 的更新时序。
      setTimeout(() => cb(0, respond(cmd), ''), 30)
    },
  }
  setExecutor(dev)
}
