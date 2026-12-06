<script setup lang="ts">
/**
 * 工具页：收集诊断信息、打开生成的调试日志。
 *
 * 两个动作都通过 am start 交给系统处理，因此在部分精简系统上可能没有可用的
 * 文件查看器，失败时只提示、不阻塞界面。
 */
import {
  MiuixArrowPreference,
  MiuixCard,
  MiuixSmallTitle,
  showSnackbar,
} from 'miuix-vue'

import { t } from '@/i18n'
import { DEBUG_LOG_PATH, SCRIPT_DEBUG } from '@/lib/constants'
import { exec } from '@/lib/exec'

async function onGenerate(): Promise<void> {
  showSnackbar({ message: t('toast.generating') })
  await exec(SCRIPT_DEBUG)
  showSnackbar({ message: `${t('toast.generated')} ${DEBUG_LOG_PATH}` })
}

async function onOpen(): Promise<void> {
  const contentUri =
    'content://com.android.externalstorage.documents/document/primary%3A' +
    DEBUG_LOG_PATH.replace(/^\/data\/adb\//, 'adb/')

  await exec(
    `am start -a android.intent.action.VIEW -d "file://${DEBUG_LOG_PATH}" -t "text/plain" || ` +
      `am start -a android.intent.action.VIEW -d "${contentUri}" -t "text/plain"`,
  )
  showSnackbar({ message: t('toast.opening_file') })
}
</script>

<template>
  <div>
    <MiuixSmallTitle :text="t('tools.title')" />
    <p class="page-block hint">{{ t('tools.desc') }}</p>

    <MiuixCard class="page-card">
      <MiuixArrowPreference
        :title="t('tools.generate_debug')"
        :summary="t('tools.generate_debug_desc')"
        @click="onGenerate"
      />
      <MiuixArrowPreference
        :title="t('tools.open_debug')"
        :summary="t('tools.open_debug_desc')"
        @click="onOpen"
      />
    </MiuixCard>
  </div>
</template>
