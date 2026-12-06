<script setup lang="ts">
/**
 * 页面骨架。
 *
 * 结构对应 miuix 的 Scaffold：顶栏 + 可滚动的正文 + 底部导航 + Snackbar 宿主。
 * 五个页面全部懒加载，首屏只加载设置页，缩短管理器 WebView 的白屏时间。
 */
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  MiuixIcon,
  MiuixIconButton,
  MiuixNavigationBar,
  MiuixScrollArea,
  MiuixSnackbarHost,
  MiuixTopAppBar,
  type MiuixNavigationItem,
} from 'miuix-vue'
import { Blocklist, Lock, Notes, Settings, Translate, Tune } from 'miuix-vue/icons'

import { t, toggleLang, useI18n } from '@/i18n'
import { useStatus } from '@/composables/useStatus'

const SettingsView = defineAsyncComponent(() => import('@/views/SettingsView.vue'))
const SourcesView = defineAsyncComponent(() => import('@/views/SourcesView.vue'))
const LogsView = defineAsyncComponent(() => import('@/views/LogsView.vue'))
const ToolsView = defineAsyncComponent(() => import('@/views/ToolsView.vue'))
const PasswordView = defineAsyncComponent(() => import('@/views/PasswordView.vue'))

const { lang } = useI18n()
const { status, pid, version, available, startPolling } = useStatus()

const tabIndex = ref(0)
const pages = [SettingsView, SourcesView, LogsView, ToolsView, PasswordView]
const currentPage = computed(() => pages[tabIndex.value])

/** 底部导航的图标，顺序与 pages 对应 */
const tabIcons = [Settings, Blocklist, Notes, Tune, Lock]

const navItems = computed<MiuixNavigationItem[]>(() => [
  { label: t('tab.settings') },
  { label: t('tab.subscriptions') },
  { label: t('tab.logs') },
  { label: t('tab.tools') },
  { label: t('tab.password') },
])

const langLabel = computed(() => lang.value.toUpperCase())

const statusText = computed(() => {
  if (!available.value) return t('toast.open_manager')
  if (status.value === 'checking') return t('status.checking')
  return t(status.value === 'running' ? 'status.running' : 'status.stopped')
})

/** 顶栏副标题：状态与核心版本同一行，避免在每个分页重复显示 */
const subtitle = computed(() => {
  const ver = version.value ? 'v' + version.value : ''
  const state = statusText.value
  if (status.value === 'running' && pid.value) {
    return `${state} · PID ${pid.value}${ver ? ' · ' + ver : ''}`
  }
  return ver ? `${state} · ${ver}` : state
})

const dotClass = computed(() => {
  if (status.value === 'running') {
    return 'app__status-dot app__status-dot--running'
  }
  if (status.value === 'stopped' && available.value) {
    return 'app__status-dot app__status-dot--stopped'
  }
  return 'app__status-dot'
})

/* ------------------------------------------------------------------ 滚动 */

const scrollerRef = ref<InstanceType<typeof MiuixScrollArea> | null>(null)
/** 每个分页各自记住滚动位置 */
const scrollPositions = new Map<number, number>()

watch(
  tabIndex,
  (_next, prev) => {
    scrollPositions.set(prev, scrollerRef.value?.getScrollTop() ?? 0)
  },
  { flush: 'pre' },
)

function onPageEnter(): void {
  scrollerRef.value?.setScrollTop(scrollPositions.get(tabIndex.value) ?? 0)
}

/* --------------------------------------------------- Snackbar 与底栏高度 */

// SnackbarHost 会 teleport 到 body 并浮在底部导航之上，需要知道导航条的实际
// 高度才不会挡住它。
const bottomBarRef = ref<HTMLElement | null>(null)
let barObserver: ResizeObserver | null = null

function syncSnackbarInset(): void {
  const h = bottomBarRef.value?.offsetHeight ?? 0
  document.documentElement.style.setProperty('--m-snackbar-inset-bottom', `${h}px`)
}

onMounted(() => {
  startPolling()
  syncSnackbarInset()
  if (bottomBarRef.value && typeof ResizeObserver !== 'undefined') {
    barObserver = new ResizeObserver(syncSnackbarInset)
    barObserver.observe(bottomBarRef.value)
  }
})

onBeforeUnmount(() => {
  barObserver?.disconnect()
  barObserver = null
  document.documentElement.style.removeProperty('--m-snackbar-inset-bottom')
})
</script>

<template>
  <div class="app">
    <MiuixScrollArea ref="scrollerRef" class="app__body">
      <MiuixTopAppBar :title="t('app.name')" :subtitle="subtitle">
        <template #navigation>
          <span :class="dotClass" aria-hidden="true" />
        </template>
        <template #actions>
          <MiuixIconButton :aria-label="t('lang.toggle')" @click="toggleLang">
            <span class="app__lang">
              <MiuixIcon :icon="Translate" :size="22" />
              <span class="app__lang-text">{{ langLabel }}</span>
            </span>
          </MiuixIconButton>
        </template>
      </MiuixTopAppBar>

      <Transition name="page" mode="out-in" @enter="onPageEnter">
        <KeepAlive>
          <component :is="currentPage" :key="tabIndex" />
        </KeepAlive>
      </Transition>
    </MiuixScrollArea>

    <div ref="bottomBarRef" class="app__bottom">
      <MiuixNavigationBar v-model="tabIndex" :items="navItems">
        <template #icon="{ index }">
          <MiuixIcon :icon="tabIcons[index]" :size="26" />
        </template>
      </MiuixNavigationBar>
    </div>

    <MiuixSnackbarHost />
  </div>
</template>

<style scoped>
/* 语言按钮：图标 + 当前语言缩写 */
.app__lang {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}

.app__lang-text {
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.4px;
  color: var(--m-color-on-surface-variant-summary);
}

/* 分页切换的淡入淡出 */
.page-enter-active,
.page-leave-active {
  transition: opacity 0.18s ease;
}

.page-enter-from,
.page-leave-to {
  opacity: 0;
}
</style>
