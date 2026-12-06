<script setup lang="ts">
/**
 * 订阅源编辑对话框。
 *
 * 拦截 / 白名单的选择决定了条目写进 filters 还是 whitelist_filters 段。
 * 编辑已有条目时不允许改类型——那需要在两个数组间搬移，容易出错，因此只允许
 * 删除后重新添加（与重构前一致）。
 */
import { computed, ref, watch } from 'vue'
import {
  MiuixButton,
  MiuixDialog,
  MiuixInput,
  MiuixSwitchPreference,
  MiuixTabRow,
} from 'miuix-vue'

import { t } from '@/i18n'
import { PRESETS, type FilterDraft } from '@/composables/useFilters'

const props = defineProps<{
  modelValue: boolean
  /** 'add' 新建，'edit' 修改已有条目 */
  mode: 'add' | 'edit'
  /** 编辑时的初始类型 */
  type: 'block' | 'allow'
  /** 初始值 */
  initial?: FilterDraft
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  save: [type: 'block' | 'allow', draft: FilterDraft]
  remove: []
}>()

const typeTabs = computed(() => [t('filter.type.block'), t('filter.type.allow')])

/** 0 = block，1 = allow，与 MiuixTabRow 的下标对应 */
const typeIndex = ref(props.type === 'allow' ? 1 : 0)
const name = ref('')
const url = ref('')
const enabled = ref(true)

const isEdit = computed(() => props.mode === 'edit')
const title = computed(() =>
  isEdit.value ? t('filter.dialog_edit') : t('filter.dialog_add'),
)
const hint = computed(() =>
  isEdit.value ? t('filter.dialog_hint_locked') : t('filter.dialog_hint'),
)

const presets = computed(() => PRESETS[typeIndex.value === 1 ? 'allow' : 'block'])

/** 每次打开时重置表单 */
watch(
  () => props.modelValue,
  (open) => {
    if (!open) return
    typeIndex.value = props.type === 'allow' ? 1 : 0
    name.value = props.initial?.name ?? ''
    url.value = props.initial?.url ?? ''
    enabled.value = props.initial?.enabled ?? true
  },
  { immediate: true },
)

function applyPreset(preset: { name: string; url: string }): void {
  name.value = preset.name
  url.value = preset.url
}

function close(): void {
  emit('update:modelValue', false)
}

function onSave(): void {
  const target = typeIndex.value === 1 ? 'allow' : 'block'
  emit('save', target, {
    name: name.value.trim(),
    url: url.value.trim(),
    enabled: enabled.value,
  })
}
</script>

<template>
  <MiuixDialog
    :model-value="props.modelValue"
    :title="title"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="dlg">
      <!-- 编辑已有条目时不允许切换类型，否则要在两个数组间搬移条目。
           锁定用 pointer-events: none 实现，模板里不再需要回调。 -->
      <MiuixTabRow
        v-model="typeIndex"
        :tabs="typeTabs"
        contour
        :class="{ 'dlg__tabs--locked': isEdit }"
      />

      <MiuixInput v-model="name" :label="t('filter.name')" />
      <MiuixInput v-model="url" :label="t('filter.url')" />
      <MiuixSwitchPreference v-model="enabled" :title="t('filter.enabled')" />

      <div v-if="!isEdit" class="dlg__presets">
        <p class="hint dlg__presets-title">{{ t('filter.preset') }}</p>
        <div class="chip-row">
          <button
            v-for="preset in presets"
            :key="preset.url"
            type="button"
            class="chip"
            @click="applyPreset(preset)"
          >
            {{ preset.name }}
          </button>
        </div>
      </div>

      <p class="hint dlg__hint">{{ hint }}</p>
    </div>

    <div class="dlg__actions">
      <MiuixButton v-if="isEdit" class="dlg__delete" @click="emit('remove')">
        {{ t('button.delete') }}
      </MiuixButton>
      <span class="dlg__spacer" />
      <MiuixButton @click="close">{{ t('button.cancel') }}</MiuixButton>
      <MiuixButton type="primary" @click="onSave">{{ t('button.confirm') }}</MiuixButton>
    </div>
  </MiuixDialog>
</template>

<style scoped>
.dlg {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.dlg__tabs--locked {
  pointer-events: none;
  opacity: 0.6;
}

.dlg__presets-title {
  margin: 0 0 4px;
  font-size: 13px;
}

.dlg__hint {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
}

.dlg__actions {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 16px;
}

.dlg__delete {
  color: var(--m-color-error);
}

.dlg__spacer {
  flex: 1;
}
</style>
