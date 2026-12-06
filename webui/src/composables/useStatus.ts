/**
 * 核心进程状态。
 *
 * 轮询逻辑与重构前 refresh() 等价：一次 exec 里用 ::SPLIT:: 分隔四段输出，
 * 分别是 PID、settings.conf、监听地址、AdGuardHome 版本。5 秒轮询一次，
 * 组件卸载时停止。
 */
import { computed, ref } from 'vue'

import { AGH_BINARY, PID_FILE, SETTINGS_PATH, YAML_PATH } from '@/lib/constants'
import { exec, hasExec } from '@/lib/exec'

export type RunStatus = 'checking' | 'running' | 'stopped'

const MARKER = '::SPLIT::'

const status = ref<RunStatus>('checking')
const pid = ref('')
const version = ref('')
const webAddr = ref('127.0.0.1:3000')
/** settings.conf 的原始内容，由设置页解析后填充输入框 */
const rawSettings = ref('')
/** 是否有可用执行器；false 时页面提示从管理器打开 */
const available = ref(hasExec())

let timer: number | null = null
let inflight = false

export function useStatus() {
  const isRunning = computed(() => status.value === 'running')

  async function refresh(): Promise<void> {
    if (!available.value || inflight) return
    inflight = true

    try {
      const cmd = `
        [ -f ${PID_FILE} ] && cat ${PID_FILE} || echo ""; echo "${MARKER}";
        cat ${SETTINGS_PATH} 2>/dev/null; echo "${MARKER}";
        grep -m1 "address:" ${YAML_PATH} | sed 's/.*address: *//'; echo "${MARKER}";
        ${AGH_BINARY} --version | head -1 | sed 's/.*version //'
      `
      const res = await exec(cmd)
      const parts = res.s.split(MARKER).map((p) => p.trim())

      const nextPid = parts[0]
      const running = !!nextPid && /^\d+$/.test(nextPid)

      status.value = running ? 'running' : 'stopped'
      pid.value = running ? nextPid : ''
      rawSettings.value = parts[1] || ''
      webAddr.value = parts[2] || '127.0.0.1:3000'
      version.value = parts[3] || ''
    } finally {
      inflight = false
    }
  }

  function startPolling(): void {
    // 执行器可能在模块加载后才被注入（开发期替身），这里重新检测一次
    available.value = hasExec()

    if (!available.value) {
      status.value = 'stopped'
      return
    }
    void refresh()
    if (timer === null) {
      timer = window.setInterval(() => void refresh(), 5000)
    }
  }

  function stopPolling(): void {
    if (timer !== null) {
      window.clearInterval(timer)
      timer = null
    }
  }

  // 轮询是模块级的：App.vue 挂载时启动，页面本身不会卸载，因此不在这里绑定
  // 组件生命周期，避免任意子页面（如设置页）卸载时误停整站的刷新。
  return {
    status,
    pid,
    version,
    webAddr,
    rawSettings,
    available,
    isRunning,
    refresh,
    startPolling,
    stopPolling,
  }
}
