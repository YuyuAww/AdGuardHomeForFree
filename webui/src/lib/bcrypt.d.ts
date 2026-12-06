/** bcrypt 实现（由 lib/bcrypt.js 挂到 window.bcrypt 上）的接口声明 */

export interface BcryptApi {
  MIN_COST: number
  MAX_COST: number
  DEFAULT_COST: number
  MAX_PASSWORD_BYTES: number
  genSalt(cost?: number): string
  hashSync(password: string, saltOrCost?: number | string): string
  hash(
    password: string,
    saltOrCost?: number | string,
    onProgress?: (progress: number) => void,
  ): Promise<string>
}

declare global {
  interface Window {
    bcrypt?: BcryptApi
  }
}

