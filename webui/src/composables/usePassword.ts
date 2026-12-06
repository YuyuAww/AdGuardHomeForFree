/**
 * 密码页：把明文转成 AdGuardHome.yaml 需要的 bcrypt 哈希，并写回 users 段。
 *
 * 写回是危险操作，沿用重构前的两道保护：
 *   · 只替换目标用户 password 那一行，其余行原样保留；
 *   · 5 秒内连续点击两次「写入配置」才真正落盘。
 * 写入前会备份为 .bak，写入后回读校验，失败时明确提示而不是静默成功。
 */
import { ref } from 'vue'

import { HASH_RE, getBcrypt } from '@/lib/bcrypt-api'
import { YAML_PATH } from '@/lib/constants'
import { exec } from '@/lib/exec'
import { listUsers, readYamlLines } from '@/lib/yaml-users'

/** 二次确认的有效窗口（毫秒） */
const CONFIRM_WINDOW = 5000

export function usePassword() {
  const user = ref('')
  const plain = ref('')
  const confirm = ref('')
  /** 与 MiuixInput 保持一致用字符串；校验时才转成数字 */
  const cost = ref(String(getBcrypt()?.DEFAULT_COST ?? 12))
  const hash = ref('')
  const status = ref('')
  const busy = ref(false)

  /** 上一次「写入配置」的时间戳，0 表示未处于确认窗口内 */
  let applyArmedAt = 0

  /** 首次进入页面时用配置里的用户名预填 */
  async function loadDefaultUser(): Promise<void> {
    if (user.value) return
    const lines = await readYamlLines()
    const users = lines ? listUsers(lines) : []
    user.value = users.length ? users[0].name : 'root'
  }

  function reset(): void {
    plain.value = ''
    confirm.value = ''
    hash.value = ''
    cost.value = String(getBcrypt()?.DEFAULT_COST ?? 12)
    applyArmedAt = 0
    status.value = ''
  }

  /**
   * 计算哈希。
   * @param onProgress 进度回调（0~1），用于驱动进度条
   * @returns 失败时返回提示用的文案 key，成功返回 null
   */
  async function generate(onProgress?: (progress: number) => void): Promise<string | null> {
    const bcrypt = getBcrypt()
    if (!bcrypt) return 'toast.pw_no_lib'
    if (busy.value) return null

    if (!plain.value) return 'toast.pw_empty'
    if (plain.value !== confirm.value) return 'toast.pw_mismatch'

    const c = Math.trunc(Number(cost.value))
    if (!(c >= bcrypt.MIN_COST && c <= bcrypt.MAX_COST)) return 'toast.pw_cost'

    busy.value = true
    hash.value = ''
    status.value = ''

    try {
      hash.value = await bcrypt.hash(plain.value, c, (progress) => {
        onProgress?.(progress)
      })
      return null
    } catch (err) {
      status.value = ''
      const tooLong = err instanceof Error && err.message === 'BCRYPT_PASSWORD_TOO_LONG'
      return tooLong ? 'toast.pw_too_long' : 'toast.pw_fail'
    } finally {
      busy.value = false
    }
  }

  /**
   * 复制哈希到剪贴板。
   * @returns 提示用的文案 key，成功返回 null
   */
  async function copy(): Promise<string | null> {
    if (!hash.value) return 'toast.pw_empty'

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(hash.value)
        return null
      }
    } catch {
      // 非安全上下文下 Clipboard API 不可用，落到下面的兜底
    }

    // 兜底：选中只读文本框内容后执行 document.execCommand('copy')
    const area = document.createElement('textarea')
    area.value = hash.value
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    let ok = false
    try {
      ok = document.execCommand('copy')
    } catch {
      ok = false
    }
    document.body.removeChild(area)

    return ok ? null : 'toast.pw_copy_fail'
  }

  /**
   * 写入配置。
   * @returns ok 表示是否写入成功；key 为附带提示；armed 表示需要再次点击确认
   */
  async function apply(): Promise<{ ok: boolean; key: string; armed?: boolean }> {
    const value = hash.value.trim()
    const name = user.value.trim()

    if (!HASH_RE.test(value)) return { ok: false, key: 'toast.pw_empty' }
    if (!name) return { ok: false, key: 'toast.pw_user' }

    const lines = await readYamlLines()
    if (!lines) return { ok: false, key: 'toast.pw_yaml_read' }

    const entry = listUsers(lines).find((u) => u.name === name)
    if (!entry) return { ok: false, key: 'toast.pw_user_missing' }
    if (entry.pwLine < 0) return { ok: false, key: 'toast.pw_no_field' }

    if (Date.now() - applyArmedAt > CONFIRM_WINDOW) {
      applyArmedAt = Date.now()
      status.value = ''
      return { ok: false, key: 'toast.pw_confirm', armed: true }
    }
    applyArmedAt = 0

    // sed 脚本用单引号包裹：bcrypt 哈希里的 $ 在双引号中会被 shell 当变量展开。
    // 哈希只包含 ./A-Za-z0-9，不会破坏 sed 的 | 分隔符。
    const indent = (/^\s*/.exec(lines[entry.pwLine - 1]) || [''])[0]
    const newLine = indent + 'password: ' + value

    await exec(`cp -f '${YAML_PATH}' '${YAML_PATH}.bak'`)
    const res = await exec(`sed -i '${entry.pwLine}s|.*|${newLine}|' '${YAML_PATH}'`)
    const written =
      res.e === 0 ? (await exec(`sed -n '${entry.pwLine}p' '${YAML_PATH}'`)).s.trim() : ''

    if (written !== newLine.trim()) {
      status.value = ''
      return { ok: false, key: 'toast.pw_apply_fail' }
    }

    status.value = '__saved__'
    return { ok: true, key: 'toast.pw_applied' }
  }

  return { user, plain, confirm, cost, hash, status, busy, loadDefaultUser, reset, generate, copy, apply }
}
