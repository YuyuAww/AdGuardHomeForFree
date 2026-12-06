<script setup lang="ts">
/**
 * 日志页：查看核心日志（bin.log）与模块运行历史（history.log）。
 *
 * 只取最后 100 行——完整日志可能上百 KB，在 WebView 里整段高亮会明显卡顿。
 */
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import {
  MiuixCard,
  MiuixIcon,
  MiuixIconButton,
  MiuixSmallTitle,
  MiuixTabRow,
} from 'miuix-vue'
import { Refresh } from 'miuix-vue/icons'

import { t } from '@/i18n'
import { useLogs } from '@/composables/useLogs'

const { source, html, loading, empty, load, setSource } = useLogs()

const panelRef = ref<HTMLElement | null>(null)

/** 0 = 核心日志，1 = 运行历史，与 MiuixTabRow 的下标对应 */
const tabIndex = computed({
  get: () => (source.value === 'bin' ? 0 : 1),
  set: (v: number) => {
    void setSource(v === 0 ? 'bin' : 'module')
  },
})

const tabs = computed(() => [t('logs.core'), t('logs.history')])

/** 加载完成后滚到最底部，和旧实现一致 */
watch(html, async () => {
  await nextTick()
  const el = panelRef.value
  if (el) el.scrollTop = el.scrollHeight
})

onMounted(() => {
  void load()
})
</script>

<template>
  <div>
    <MiuixSmallTitle :text="t('logs.core')" />

    <MiuixCard class="page-card logs__tabs">
      <MiuixTabRow v-model="tabIndex" :tabs="tabs" />
    </MiuixCard>

    <div class="logs__toolbar">
      <span class="hint">{{ t('logs.tail_hint') }}</span>
      <MiuixIconButton :aria-label="t('logs.refresh')" :disabled="loading" @click="load">
        <MiuixIcon :icon="Refresh" :size="20" />
      </MiuixIconButton>
    </div>

    <div class="logs__body">
      <MiuixCard class="logs__card">
        <div ref="panelRef" class="log-panel">
          <div v-if="empty" class="log-panel__empty">{{ t('logs.empty') }}</div>
          <!-- 内容已转义、仅含本文件生成的 span，v-html 在这里是安全的 -->
          <div v-else v-html="html" />
        </div>
      </MiuixCard>
    </div>
  </div>
</template>

<style scoped>
.logs__tabs {
  padding: 8px;
}

.logs__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 0 12px 4px 16px;
  font-size: 12px;
}

.logs__body {
  padding: 0 12px 12px;
}

/* 卡片自带圆角与背景，内部的日志面板不再重复留白 */
.logs__card {
  padding: 8px;
}
</style>
