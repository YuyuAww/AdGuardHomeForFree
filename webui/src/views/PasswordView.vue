<script setup lang="ts">
/**
 * 密码页：生成 AdGuardHome.yaml 里 users[].password 需要的 bcrypt 哈希。
 *
 * 哈希在页面本地计算（lib/bcrypt.js），不会上传到任何地方；写入配置前会备份
 * 为 .bak，并且需要 5 秒内连续点击两次才会真正落盘。
 */
import { onMounted, ref } from 'vue'
import {
  MiuixButton,
  MiuixCard,
  MiuixInput,
  MiuixProgressIndicator,
  MiuixSmallTitle,
  showSnackbar,
} from 'miuix-vue'

import { t } from '@/i18n'
import { getBcrypt } from '@/lib/bcrypt-api'
import { usePassword } from '@/composables/usePassword'

const {
  user,
  plain,
  confirm,
  cost,
  hash,
  busy,
  loadDefaultUser,
  reset,
  generate,
  copy,
  apply,
} = usePassword()

/** 计算进度（0~1），null 表示当前没有进行中的计算 */
const progress = ref<number | null>(null)
/** 最近一次计算耗时（秒） */
const elapsed = ref('')

const costMin = getBcrypt()?.MIN_COST ?? 4
const costMax = getBcrypt()?.MAX_COST ?? 16

onMounted(() => {
  void loadDefaultUser()
})

async function onGenerate(): Promise<void> {
  progress.value = 0
  elapsed.value = ''
  const started = Date.now()

  const errKey = await generate((p) => {
    progress.value = p
  })

  if (errKey) {
    showSnackbar({
      message:
        errKey === 'toast.pw_cost' ? `${t('toast.pw_cost')} ${costMin}-${costMax}` : t(errKey),
    })
  } else {
    elapsed.value = ((Date.now() - started) / 1000).toFixed(2)
    showSnackbar({ message: t('toast.pw_done') })
  }

  progress.value = null
}

async function onCopy(): Promise<void> {
  const errKey = await copy()
  showSnackbar({ message: errKey ? t(errKey) : t('toast.pw_copied') })
}

async function onApply(): Promise<void> {
  const result = await apply()
  if (result.ok) {
    showSnackbar({ message: `${t(result.key)} · ${t('toast.pw_restart')}` })
    return
  }
  showSnackbar({ message: t(result.key) })
}

function onReset(): void {
  reset()
  progress.value = null
  elapsed.value = ''
}
</script>


<template>
  <div>
    <MiuixSmallTitle :text="t('password.title')" />
    <p class="page-block hint">{{ t('password.desc') }}</p>

    <MiuixCard class="page-card">
      <div class="pw-stack">
        <MiuixInput v-model="user" :label="t('password.user')" />

        <!-- MiuixInput 固定 type="text"，密码框改用同视觉的原生输入 -->
        <label class="pw-field" :class="{ 'pw-field--floating': plain.length > 0 }">
          <span class="pw-field__label">{{ t('password.plain') }}</span>
          <input
            v-model="plain"
            class="pw-field__input"
            type="password"
            autocomplete="new-password"
            spellcheck="false"
          />
        </label>

        <label class="pw-field" :class="{ 'pw-field--floating': confirm.length > 0 }">
          <span class="pw-field__label">{{ t('password.confirm') }}</span>
          <input
            v-model="confirm"
            class="pw-field__input"
            type="password"
            autocomplete="new-password"
            spellcheck="false"
          />
        </label>

        <MiuixInput v-model="cost" :label="t('password.cost')" />
      </div>

      <div class="btn-row">
        <MiuixButton type="primary" :disabled="busy" @click="onGenerate">
          {{ t('password.generate') }}
        </MiuixButton>
        <MiuixButton :disabled="busy" @click="onReset">{{ t('password.clear') }}</MiuixButton>
      </div>

      <div v-if="progress !== null" class="pw-progress">
        <MiuixProgressIndicator :progress="progress" />
        <span>{{ Math.round(progress * 100) }}%</span>
      </div>
    </MiuixCard>

    <MiuixCard class="page-card">
      <!-- 只读展示用 textarea：哈希较长，需要自动换行且不能误改 -->
      <label class="pw-stack">
        <textarea
          class="pw-result"
          :value="hash"
          rows="2"
          readonly
          spellcheck="false"
          :placeholder="t('password.result')"
        />
      </label>

      <div class="btn-row">
        <MiuixButton :disabled="!hash" @click="onCopy">{{ t('password.copy') }}</MiuixButton>
        <MiuixButton :disabled="!hash || !user" @click="onApply">
          {{ t('password.apply') }}
        </MiuixButton>
      </div>

      <p v-if="elapsed" class="pw-status">
        {{ t('toast.pw_done') }} ({{ elapsed }}s)
      </p>
    </MiuixCard>

    <p class="page-block hint pw-hint">{{ t('password.hint') }}</p>
  </div>
</template>

<style scoped>
/* 只读的哈希框：等宽字体 + 自动换行 */
.pw-result {
  box-sizing: border-box;
  width: 100%;
  padding: 16px;
  border: 0;
  border-radius: var(--m-radius-md);
  background: var(--m-color-secondary-container);
  color: var(--m-color-on-background);
  font-family: ui-monospace, 'Cascadia Mono', Menlo, monospace;
  font-size: 12.5px;
  line-height: 1.6;
  word-break: break-all;
  resize: vertical;
  outline: none;
}

.pw-result::placeholder {
  color: var(--m-color-on-secondary-container);
  font-family: inherit;
}

/* 哈希区上下留白与卡片内其它元素一致 */
.pw-stack {
  display: block;
}

.pw-status {
  margin: 0;
  padding: 0 12px 12px;
  font-size: 12px;
  color: var(--m-color-on-surface-container-variant);
}

.pw-hint {
  font-size: 12px;
  line-height: 1.5;
}
</style>
