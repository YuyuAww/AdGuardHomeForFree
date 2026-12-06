/**
 * 界面文案。
 *
 * 语言包沿用重构前的 key（zh.json / en.json 由 assets/locales 原样迁移），
 * 因此既有的翻译内容不需要改动。与旧实现的两点差异：
 *   1. JSON 直接打包进 bundle，不再运行时 fetch，离线更稳、无缓存问题；
 *   2. 语言切换是响应式的（ref），模板里用 t() 即可自动更新，不需要
 *      再监听 languageChanged 事件后手动重渲染。
 */
import { computed, ref, watchEffect, type ComputedRef } from 'vue'

import en from './en.json'
import zh from './zh.json'

export type Lang = 'zh' | 'en'

type Dict = Record<string, string>

const DICTS: Record<Lang, Dict> = {
  zh: zh as Dict,
  en: en as Dict,
}

/** 与旧版本保持一致，避免升级后用户的语言选择被重置 */
const STORAGE_KEY = 'agh_lang'

function detectLang(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'zh' || saved === 'en') return saved
  } catch {
    // localStorage 在部分 WebView 隐私模式下不可用，忽略即可
  }

  const nav = typeof navigator !== 'undefined' ? navigator.language.toLowerCase() : 'en'
  return nav.startsWith('zh') || nav.includes('cn') ? 'zh' : 'en'
}

const lang = ref<Lang>(detectLang())

/** 语言切换时更新 <html lang> 与页面标题 */
watchEffect(() => {
  if (typeof document === 'undefined') return
  document.documentElement.lang = lang.value
  document.title = DICTS[lang.value]['app.title'] ?? 'AdGuardHome'
})

/** 按当前语言取文案；缺失时回退英文，再回退 key 本身 */
export function t(key: string): string {
  return DICTS[lang.value][key] ?? DICTS.en[key] ?? key
}

export function setLang(next: Lang): void {
  lang.value = next
  try {
    localStorage.setItem(STORAGE_KEY, next)
  } catch {
    // 存不下也不影响本次会话
  }
}

export function toggleLang(): void {
  setLang(lang.value === 'zh' ? 'en' : 'zh')
}

export function useI18n(): {
  lang: ComputedRef<Lang>
  t: (key: string) => string
  setLang: (next: Lang) => void
  toggleLang: () => void
} {
  return {
    lang: computed(() => lang.value),
    t,
    setLang,
    toggleLang,
  }
}
