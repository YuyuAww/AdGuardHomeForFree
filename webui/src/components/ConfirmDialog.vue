<script setup lang="ts">
/**
 * 通用确认框。
 *
 * 用 Promise 化的方式调用：`const ok = await confirm.ask(title, text)`。
 * 危险操作（删除订阅源）在写入配置前必须经过它。
 */
import { ref } from 'vue'
import { MiuixButton, MiuixDialog } from 'miuix-vue'

import { t } from '@/i18n'

const open = ref(false)
const title = ref('')
const text = ref('')

let resolver: ((ok: boolean) => void) | null = null

function settle(ok: boolean): void {
  open.value = false
  const fn = resolver
  resolver = null
  if (fn) fn(ok)
}

function ask(nextTitle: string, nextText: string): Promise<boolean> {
  title.value = nextTitle
  text.value = nextText
  open.value = true
  return new Promise<boolean>((resolve) => {
    resolver = resolve
  })
}

defineExpose({ ask })
</script>

<template>
  <MiuixDialog v-model="open" :title="title" :summary="text">
    <div class="confirm__actions">
      <MiuixButton @click="settle(false)">{{ t('button.cancel') }}</MiuixButton>
      <MiuixButton type="primary" @click="settle(true)">{{ t('button.confirm') }}</MiuixButton>
    </div>
  </MiuixDialog>
</template>

<style scoped>
.confirm__actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 16px;
}
</style>
