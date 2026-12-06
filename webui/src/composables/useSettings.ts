/**
 * settings.conf 的读取与保存。
 *
 * 保存方式沿用重构前的做法：对每个键执行一次 sed 的行内替换（把以该键开头的
 * 整行替换为新的键值）。好处是不会重排文件、不会丢掉注释，代价是这些键必须
 * 已经存在于文件中（模块自带的 settings.conf 都包含，升级时也不会缺）。
 */
import { reactive } from 'vue'

import { SETTINGS_PATH, SCRIPT_TOOL } from '@/lib/constants'
import { exec } from '@/lib/exec'

export interface SettingsForm {
  enable_iptables: boolean
  block_ipv6_dns: boolean
  redir_port: string
  adg_user: string
  adg_group: string
}

const form = reactive<SettingsForm>({
  enable_iptables: true,
  block_ipv6_dns: true,
  redir_port: '',
  adg_user: '',
  adg_group: '',
})

/** 是否已经用文件内容初始化过表单，避免轮询覆盖用户正在编辑的值 */
let hydrated = false

/** 解析 `key=value` 形式的配置文本（忽略注释与内部路径变量） */
export function parseSettings(raw: string): Record<string, string> {
  const conf: Record<string, string> = {}
  raw.split('\n').forEach((line) => {
    const kv = line.split('=')
    if (kv.length === 2) conf[kv[0].trim()] = kv[1].trim()
  })
  return conf
}

export function useSettings() {
  /** 用 settings.conf 的内容填充表单，只在第一次调用时生效 */
  function hydrate(raw: string): void {
    if (hydrated || !raw) return

    const conf = parseSettings(raw)
    form.enable_iptables = conf.enable_iptables === 'true'
    form.block_ipv6_dns = conf.block_ipv6_dns === 'true'
    form.redir_port = conf.redir_port || ''
    form.adg_user = conf.adg_user || ''
    form.adg_group = conf.adg_group || ''
    hydrated = true
  }

  /** 写回 settings.conf；返回是否执行成功 */
  async function save(): Promise<boolean> {
    let cmd = ''
    cmd += `sed -i "s/^enable_iptables=.*/enable_iptables=${form.enable_iptables}/" ${SETTINGS_PATH}; `
    cmd += `sed -i "s/^block_ipv6_dns=.*/block_ipv6_dns=${form.block_ipv6_dns}/" ${SETTINGS_PATH}; `
    cmd += `sed -i "s/^redir_port=.*/redir_port=${form.redir_port}/" ${SETTINGS_PATH}; `
    cmd += `sed -i "s/^adg_user=.*/adg_user=${form.adg_user}/" ${SETTINGS_PATH}; `
    cmd += `sed -i "s/^adg_group=.*/adg_group=${form.adg_group}/" ${SETTINGS_PATH}; `

    const res = await exec(cmd)
    return res.e === 0
  }

  return { form, hydrate, save }
}

/** 服务控制的三个动作与打开面板，集中在一处便于复用 */
export async function controlCore(action: 'start' | 'stop' | 'restart'): Promise<void> {
  if (action === 'start') {
    await exec(`${SCRIPT_TOOL} start`)
    return
  }
  if (action === 'stop') {
    await exec(`${SCRIPT_TOOL} stop`)
    return
  }
  await exec(`${SCRIPT_TOOL} stop`)
  await exec(`${SCRIPT_TOOL} start`)
}

/** 把 YAML 里的监听地址转换成浏览器可以直接打开的 URL */
export function panelUrl(addr: string): string {
  let host = addr || '127.0.0.1:3000'
  if (host.startsWith(':')) host = '127.0.0.1' + host
  if (host.startsWith('0.0.0.0')) host = host.replace('0.0.0.0', '127.0.0.1')
  return `http://${host}`
}
