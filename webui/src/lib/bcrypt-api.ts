/**
 * bcrypt 计算的入口。
 *
 * bcrypt.js 是纯函数实现，仅通过 `window.bcrypt = api` 暴露（见文件末尾的
 * UMD 判断）。为不改动经过验证的加密逻辑，这里只做「确保已加载 + 带类型访问」，
 * 不重写任何算法。
 */
import './bcrypt.js'
import type { BcryptApi } from './bcrypt.d'


/** 取得 bcrypt 实现；未加载时返回 null，调用方给出提示而不是抛错 */
export function getBcrypt(): BcryptApi | null {
  return typeof window !== 'undefined' ? window.bcrypt ?? null : null
}

/** bcrypt 哈希形如 $2b$12$<22 字符盐><31 字符摘要> */
export const HASH_RE = /^\$2[abxy]\$[0-9]{2}\$[./A-Za-z0-9]{53}$/
