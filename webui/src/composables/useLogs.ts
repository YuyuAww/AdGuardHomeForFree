/**
 * 日志查看。
 *
 * 与重构前一致：读取 bin.log（核心日志）或 history.log（模块运行历史）的
 * 最后 100 行，转成带高亮的 HTML 后交给模板 v-html 渲染。
 */
import { ref } from 'vue'

import { BIN_LOG_PATH, HISTORY_LOG_PATH } from '@/lib/constants'
import { exec } from '@/lib/exec'
import { highlightLog } from '@/lib/log-highlight'

export type LogSource = 'bin' | 'module'

export function useLogs() {
  const source = ref<LogSource>('bin')
  const html = ref('')
  const loading = ref(false)
  const empty = ref(true)

  async function load(): Promise<void> {
    loading.value = true
    try {
      const path = source.value === 'bin' ? BIN_LOG_PATH : HISTORY_LOG_PATH
      const res = await exec(`tail -n 100 ${path}`)
      const text = res.s.replace(/\s+$/, '')

      empty.value = !text.trim()
      html.value = empty.value ? '' : highlightLog(text)
    } finally {
      loading.value = false
    }
  }

  async function setSource(next: LogSource): Promise<void> {
    if (source.value === next) return
    source.value = next
    await load()
  }

  return { source, html, loading, empty, load, setSource }
}
