<script setup lang="ts">
/**
 * 订阅页：管理 AdGuardHome.yaml 里的过滤规则订阅。
 *
 * 所有修改都先落在内存里，点「应用」才写回文件并重启核心，因此需要一个
 * 明显的「有未应用的更改」提示条。业务逻辑全部在 useFilters 中。
 */
import { computed, onMounted, ref } from 'vue'
import {
  MiuixButton,
  MiuixCard,
  MiuixFloatingActionButton,
  MiuixIcon,
  MiuixIconButton,
  MiuixSmallTitle,
  MiuixSwitchPreference,
  showSnackbar,
} from 'miuix-vue'
import { Add, Edit } from 'miuix-vue/icons'

import { t } from '@/i18n'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import FilterEditorDialog from '@/components/FilterEditorDialog.vue'
import { useFilters, type FilterDraft, type FilterRow } from '@/composables/useFilters'
import { useStatus } from '@/composables/useStatus'

const { isRunning, refresh } = useStatus()
const {
  state,
  rows,
  isEmpty,
  load,
  setEnabled,
  addEntry,
  updateEntry,
  removeEntry,
  isDuplicate,
  discard,
  apply,
} = useFilters()

const confirmRef = ref<InstanceType<typeof ConfirmDialog> | null>(null)

/* ------------------------------------------------------------- 编辑对话框 */

const editorOpen = ref(false)
const editorMode = ref<'add' | 'edit'>('add')
const editorType = ref<'block' | 'allow'>('block')
const editorInitial = ref<FilterDraft>()
const editingRow = ref<FilterRow | null>(null)

const errorText = computed(() => (state.error ? t(state.error) : ''))

onMounted(() => {
  void load()
})

function openAdd(): void {
  editorMode.value = 'add'
  editorType.value = 'block'
  editorInitial.value = undefined
  editingRow.value = null
  editorOpen.value = true
}

function openEdit(row: FilterRow): void {
  editorMode.value = 'edit'
  editorType.value = row.type
  editorInitial.value = {
    name: row.item.name,
    url: row.item.url,
    enabled: row.item.enabled,
  }
  editingRow.value = row
  editorOpen.value = true
}

/** URL 合法性校验与重构前一致：必须是 http(s) 链接 */
function validUrl(url: string): boolean {
  return /^https?:\/\/[^\s]+$/i.test(url)
}

function onSaveDraft(type: 'block' | 'allow', draft: FilterDraft): void {
  if (!draft.url) {
    showSnackbar({ message: t('filter.err_url') })
    return
  }
  if (!validUrl(draft.url)) {
    showSnackbar({ message: t('filter.err_url_invalid') })
    return
  }

  if (editorMode.value === 'add') {
    if (isDuplicate(draft.url)) {
      showSnackbar({ message: t('filter.err_duplicate') })
      return
    }
    addEntry(type, draft)
  } else {
    const row = editingRow.value
    if (!row) return
    if (isDuplicate(draft.url, row.item)) {
      showSnackbar({ message: t('filter.err_duplicate') })
      return
    }
    updateEntry(row.type, row.index, draft)
  }

  editorOpen.value = false
}

async function onRemove(): Promise<void> {
  const row = editingRow.value
  editorOpen.value = false
  if (!row) return

  const label = row.item.name || row.item.url
  const ok = await confirmRef.value?.ask(
    t('filter.delete_title'),
    t('filter.delete_text').replace('{name}', label),
  )
  if (!ok) return

  removeEntry(row.type, row.index)
}

/* --------------------------------------------------------------- 应用更改 */

async function onDiscard(): Promise<void> {
  await discard()
  showSnackbar({ message: t('filter.discarded') })
}

async function onApply(): Promise<void> {
  const wasRunning = isRunning.value

  if (wasRunning) {
    showSnackbar({ message: t('toast.stopping') })
  }

  const result = await apply(wasRunning)

  showSnackbar({
    message: result.ok ? t('toast.filter_applied') : t(result.key ?? 'filter.err_write'),
  })

  await refresh()
  await load(true)
}
</script>

<template>
  <div>
    <MiuixSmallTitle :text="t('filter.title')" />
    <p class="page-block hint">{{ t('filter.desc') }}</p>

    <MiuixCard class="page-card">
      <p v-if="errorText" class="filters__msg filters__msg--error">{{ errorText }}</p>
      <p v-else-if="state.loading" class="filters__msg">{{ t('toast.loading') }}</p>
      <p v-else-if="isEmpty" class="filters__msg">{{ t('filter.empty') }}</p>

      <div v-else class="filters__list">
        <div v-for="row in rows" :key="row.type + '-' + row.index" class="filter-row">
          <span
            class="filter-row__tag"
            :class="{ 'filter-row__tag--allow': row.type === 'allow' }"
          >
            {{ t(row.type === 'allow' ? 'filter.type.allow' : 'filter.type.block') }}
          </span>
          <MiuixSwitchPreference
            v-model="row.item.enabled"
            class="filter-row__item"
            :title="row.item.name || row.item.url"
            :summary="row.item.url"
            @update:model-value="(v: boolean) => setEnabled(row, v)"
          />
          <!-- 开关独占整行点击，编辑入口单独放在右侧，避免一次点击触发两件事 -->
          <MiuixIconButton
            class="filter-row__edit"
            :aria-label="t('filter.dialog_edit')"
            @click="openEdit(row)"
          >
            <MiuixIcon :icon="Edit" :size="18" />
          </MiuixIconButton>
        </div>
      </div>
    </MiuixCard>

    <Transition name="fade">
      <div v-if="state.dirty" class="apply-bar">
        <span class="apply-bar__text">{{ t('filter.dirty') }}</span>
        <MiuixButton :disabled="state.applying" @click="onDiscard">
          {{ t('button.discard') }}
        </MiuixButton>
        <MiuixButton type="primary" :disabled="state.applying" @click="onApply">
          {{ t('button.apply') }}
        </MiuixButton>
      </div>
    </Transition>

    <p class="page-block hint filters__note">{{ t('filter.note') }}</p>

    <MiuixFloatingActionButton class="filters__fab" @click="openAdd">
      <MiuixIcon :icon="Add" :size="26" />
    </MiuixFloatingActionButton>

    <FilterEditorDialog
      v-model="editorOpen"
      :mode="editorMode"
      :type="editorType"
      :initial="editorInitial"
      @save="onSaveDraft"
      @remove="onRemove"
    />

    <ConfirmDialog ref="confirmRef" />
  </div>
</template>

<style scoped>
.filters__msg {
  margin: 0;
  padding: 24px 12px;
  text-align: center;
  font-size: 13px;
  color: var(--m-color-on-surface-container-variant);
}

.filters__msg--error {
  color: var(--m-color-error);
}

.filters__list {
  padding: 4px 0;
}

.filter-row__item {
  flex: 1;
  min-width: 0;
  padding-left: 0;
  padding-right: 0;
}

.filter-row__edit {
  flex: none;
  color: var(--m-color-on-surface-variant-actions);
}

.filters__note {
  font-size: 12px;
  line-height: 1.5;
}

/* 悬浮按钮固定在右下角，避开底部导航与安全区 */
.filters__fab {
  position: fixed;
  right: 16px;
  bottom: calc(76px + env(safe-area-inset-bottom, 0px));
  z-index: 8;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.16s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
