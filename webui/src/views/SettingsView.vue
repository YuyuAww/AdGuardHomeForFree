<script setup lang="ts">
/**
 * 设置页：服务控制 + 流量重定向。
 *
 * 服务控制直接调用 scripts/tool.sh，重定向参数写回 settings.conf。
 * 状态与版本来自 useStatus 的 5 秒轮询，这里只负责触发与提示。
 */
import { computed, watch } from 'vue'
import {
  MiuixBasicComponent,
  MiuixButton,
  MiuixCard,
  MiuixInput,
  MiuixSmallTitle,
  MiuixSwitchPreference,
  showSnackbar,
} from 'miuix-vue'

import { t } from '@/i18n'
import { useSettings, controlCore, panelUrl } from '@/composables/useSettings'
import { useStatus } from '@/composables/useStatus'

const { status, pid, rawSettings, available, isRunning, refresh, webAddr } = useStatus()
const { form, hydrate, save } = useSettings()

// 第一次轮询回来后再填充表单，避免把用户正在编辑的值覆盖掉
watch(rawSettings, (raw) => hydrate(raw), { immediate: true })

const pidText = computed(() =>
  isRunning.value && pid.value ? 'PID ' + pid.value : t('control.pid_none'),
)

async function onControl(action: 'start' | 'stop' | 'restart'): Promise<void> {
  showSnackbar({
    message:
      action === 'start'
        ? t('toast.starting')
        : action === 'stop'
          ? t('toast.stopping')
          : t('toast.restarting'),
  })
  await controlCore(action)
  await refresh()
}

async function onSave(): Promise<void> {
  const ok = await save()
  showSnackbar({ message: ok ? t('toast.saved') : t('toast.save_fail') })
  await refresh()
}

function onOpenPanel(): void {
  window.open(panelUrl(webAddr.value), '_blank', 'noopener,noreferrer')
}

</script>

<template>
  <div>
    <MiuixSmallTitle :text="t('control.title')" />
    <MiuixCard class="page-card">
      <MiuixBasicComponent
        :title="t('control.run_state')"
        :summary="pidText"
      />

      <div class="btn-row">
        <MiuixButton
          type="primary"
          :disabled="!available || isRunning"
          @click="onControl('start')"
        >
          {{ t('button.start') }}
        </MiuixButton>
        <MiuixButton :disabled="!available || !isRunning" @click="onControl('stop')">
          {{ t('button.stop') }}
        </MiuixButton>
        <MiuixButton :disabled="!available || status === 'checking'" @click="onControl('restart')">
          {{ t('button.restart') }}
        </MiuixButton>
      </div>

      <div class="btn-row">
        <MiuixButton :disabled="!available" @click="onOpenPanel">
          {{ t('button.panel') }}
        </MiuixButton>
      </div>
    </MiuixCard>

    <MiuixSmallTitle :text="t('settings.title')" />
    <MiuixCard class="page-card">
      <MiuixSwitchPreference
        v-model="form.enable_iptables"
        :title="t('settings.enable_iptables')"
        :summary="t('settings.enable_iptables_desc')"
      />
      <MiuixSwitchPreference
        v-model="form.block_ipv6_dns"
        :title="t('settings.block_ipv6')"
        :summary="t('settings.block_ipv6_desc')"
      />
    </MiuixCard>

    <MiuixCard class="page-card">
      <div class="settings-fields">
        <MiuixInput v-model="form.redir_port" :label="t('settings.redir_port')" />
        <MiuixInput v-model="form.adg_user" :label="t('settings.user')" />
        <MiuixInput v-model="form.adg_group" :label="t('settings.group')" />
      </div>

      <div class="btn-row">
        <MiuixButton type="primary" :disabled="!available" @click="onSave">
          {{ t('button.save') }}
        </MiuixButton>
      </div>
    </MiuixCard>

    <p class="page-block hint">{{ t('settings.restart_hint') }}</p>
  </div>
</template>

<style scoped>
.settings-fields {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 12px;
}
</style>
