/**
 * 构建产物的冒烟测试（仅开发期使用，不随模块打包）。
 *
 * 模块管理页运行在 KernelSU / APatch 的 WebView 里，本机无法直接跑；因此这里
 * 用 jsdom 造一个最小 DOM，把 src/webroot/assets/app.js 真实执行一遍，验证：
 *   1. 脚本能加载并完成 Vue 挂载（不抛异常、不白屏）；
 *   2. 顶栏、底部导航、设置页文本都渲染出来了；
 *   3. 逐个点击底部导航，五个分页都能挂载且无异常；
 *   4. 注入 ksu.exec 替身后能读到状态与版本，说明命令层通路正常。
 *
 * 运行：node scripts/smoke.mjs
 */
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { JSDOM } from 'jsdom'

const here = dirname(fileURLToPath(import.meta.url))
const webroot = resolve(here, '../../src/webroot')
const html = readFileSync(resolve(webroot, 'index.html'), 'utf8')
const appJs = readFileSync(resolve(webroot, 'assets/app.js'), 'utf8')

const SAMPLE_PID = '4242'
const SAMPLE_YAML = [
  'schema_version: 28',
  'users:',
  '  - name: root',
  '    password: $2b$12$0000000000000000000000000000000000000000000000000000',
  'filters:',
  '  - enabled: true',
  '    url: "https://anti-ad.net/adguard.txt"',
  '    name: "CHN: anti-AD"',
  '    id: 1732747955',
  'whitelist_filters: []',
  '',
].join('\n')
const SAMPLE_LOG = '2026/12/06 10:12:33.501234 [info] AdGuard Home is running'

const dom = new JSDOM(html, {
  url: 'https://localhost/',
  pretendToBeVisual: true,
  runScripts: 'outside-only',
})

const { window } = dom
const doc = window.document

// 模拟 KernelSU 的命令执行接口，返回固定输出
window.ksu = {
  exec(cmd, _options, callback) {
    let out = ''
    if (cmd.includes('agh.pid')) out = SAMPLE_PID
    else if (cmd.includes('settings.conf')) out = 'enable_iptables=true\nredir_port=5591\n'
    else if (cmd.includes('grep -m1')) out = '127.0.0.1:3000'
    else if (cmd.includes('--version')) out = 'v0.107.62'
    else if (cmd.includes('tail -n 100')) out = SAMPLE_LOG
    else if (cmd.includes('AdGuardHome.yaml')) out = SAMPLE_YAML

    const cb = window[callback]
    if (typeof cb === 'function') {
      window.setTimeout(() => cb(0, out, ''), 0)
    }
  },
}

const errors = []
window.addEventListener('error', (e) => errors.push(String(e.error || e.message)))
window.addEventListener('unhandledrejection', (e) => errors.push(String(e.reason)))

// jsdom 不实现 matchMedia / ResizeObserver，组件库会用到，补最小实现
window.matchMedia = () => ({
  matches: false,
  addEventListener() {},
  removeEventListener() {},
})
window.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

// jsdom 不实现 Element.scrollTo / scrollBy，MiuixTabRow 会用到（浏览器均支持）
window.Element.prototype.scrollTo = function scrollTo() {}
window.Element.prototype.scrollBy = function scrollBy() {}

const wait = (ms) => new Promise((r) => window.setTimeout(r, ms))

window.eval(appJs)

// 等待异步组件与轮询回调落地
await wait(600)

const root = doc.getElementById('app')
const textOf = () => (root ? root.textContent.replace(/\s+/g, ' ') : '')

const checks = [
  ['挂载节点非空', !!root && root.children.length > 0],
  ['顶栏标题', textOf().includes('AdGuardHome')],
  ['运行状态', textOf().includes('PID ' + SAMPLE_PID)],
  ['设置页内容', textOf().includes('Core Process') || textOf().includes('核心进程')],
]

// 底部导航：依次点击，确认每个分页都能挂载
const navButtons = () => Array.from(doc.querySelectorAll('.m-navigation-bar__item'))
await wait(100)

const expectByTab = [
  'Open AdGuardHome Panel', // 设置
  'CHN: anti-AD', // 订阅（来自样例 YAML）
  'AdGuard Home is running', // 日志（来自样例日志）
  'debug.log', // 工具
  'bcrypt', // 密码
]

for (let i = 0; i < 5; i++) {
  const buttons = navButtons()
  if (buttons[i]) {
    buttons[i].click()
    await wait(250)
  }
  const expect = expectByTab[i]
  checks.push([`分页 ${i + 1} 渲染`, textOf().includes(expect)])
}

checks.push(['未捕获异常', errors.length === 0])

let failed = 0
for (const [name, ok] of checks) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`)
  if (!ok) failed++
}

if (errors.length) {
  console.log('\n捕获到的错误：')
  errors.forEach((e) => console.log('  - ' + e))
}

console.log(`\n最终渲染文本片段：${textOf().slice(0, 200)}`)
process.exit(failed === 0 ? 0 : 1)
