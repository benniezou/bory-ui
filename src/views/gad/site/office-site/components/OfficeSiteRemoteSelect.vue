<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import type { OfficeSiteSelectOption } from '@/types/gad/site/office-site'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

/**
 * 办公场所表单用的远程选择器基座（地点 / 员工）。
 *
 * 只做三件事：远程检索、失败可重试、公司切换清空旧值。
 * 数据来自 MD / HRM 的公开接口，GAD 不直连对方库表；接口未就绪时用户能看到明确错误，
 * 不会拿到一份假的本地选项。
 */
const props = withDefaults(
  defineProps<{
    modelValue?: string
    companyId: string
    loader: (params: {
      companyId: string
      keyword?: string
    }) => Promise<OfficeSiteSelectOption[]>
    placeholder?: string
    /** 编辑回显：历史值不在当前有效选项里时，用它显示人类可读标签 */
    fallbackLabel?: string
    disabled?: boolean
    clearable?: boolean
  }>(),
  {
    placeholder: '请选择',
    fallbackLabel: '',
    disabled: false,
    clearable: true
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const options = ref<OfficeSiteSelectOption[]>([])
const loading = ref(false)
const loaded = ref(false)
const errorText = ref('')
let requestSeq = 0

const selectValue = computed<string>({
  get: () => props.modelValue ?? '',
  set: (value?: string) => emit('update:modelValue', value ?? '')
})

function normalize(rows: OfficeSiteSelectOption[]): OfficeSiteSelectOption[] {
  return rows.map((item: OfficeSiteSelectOption) => ({
    id: String(item.id),
    label: item.label ?? String(item.id),
    disabled: item.disabled
  }))
}

/**
 * 编辑回显：后端详情只给 ID，不给名称；若该 ID 不在当前有效选项里
 * （例如地点已停用、员工已离职），仍然要显示一个可识别的标签，不能变成空白。
 * 回显项标记 disabled，避免用户误以为还能重新选中。
 */
function ensureSelectedOption(): void {
  const id = props.modelValue ?? ''
  if (id === '') {
    options.value = options.value.filter((item: OfficeSiteSelectOption) => !item.fallback)
    return
  }
  options.value = options.value.filter((item: OfficeSiteSelectOption) => !item.fallback || item.id === id)
  if (options.value.some((item: OfficeSiteSelectOption) => item.id === id && !item.fallback)) {
    options.value = options.value.filter((item: OfficeSiteSelectOption) => !item.fallback)
    return
  }
  if (options.value.some((item: OfficeSiteSelectOption) => item.id === id)) return
  const label = props.fallbackLabel.trim() === '' ? `ID ${id}` : props.fallbackLabel.trim()
  options.value = [{ id, label, disabled: true, fallback: true }, ...options.value]
}

async function load(keyword = ''): Promise<void> {
  if (props.companyId.trim() === '') {
    options.value = []
    return
  }

  const seq = requestSeq + 1
  requestSeq = seq
  loading.value = true
  errorText.value = ''
  try {
    const rows = await props.loader({
      companyId: props.companyId,
      keyword: keyword.trim() === '' ? undefined : keyword.trim()
    })
    if (seq !== requestSeq) return
    options.value = normalize(rows ?? [])
    loaded.value = true
    ensureSelectedOption()
  } catch (error) {
    if (seq !== requestSeq) return
    options.value = []
    loaded.value = false
    ensureSelectedOption()
    errorText.value = normalizeError(error).message
  } finally {
    if (seq === requestSeq) loading.value = false
  }
}

function handleVisibleChange(visible: boolean): void {
  if (visible && !loaded.value) void load()
}

function handleSearch(keyword: string): void {
  void load(keyword)
}

watch(
  () => props.companyId,
  () => {
    // 关键：让切换公司前发出的旧请求失效，否则旧公司的结果会覆盖新公司选项
    requestSeq += 1
    loading.value = false
    loaded.value = false
    emit('update:modelValue', '')
    options.value = []
    errorText.value = ''
  }
)

watch(
  [() => props.modelValue, () => props.fallbackLabel],
  () => ensureSelectedOption(),
  { immediate: true }
)
</script>

<template>
  <el-select
    v-model="selectValue"
    filterable
    remote
    reserve-keyword
    :remote-method="handleSearch"
    :loading="loading"
    :disabled="disabled || companyId.trim() === ''"
    :clearable="clearable"
    :placeholder="companyId.trim() === '' ? '请先选择公司' : placeholder"
    style="width: 100%"
    @visible-change="handleVisibleChange"
  >
    <el-option
      v-for="item in options"
      :key="item.id"
      :label="item.label"
      :value="item.id"
      :disabled="item.disabled"
    />
    <template #empty>
      <div class="remote-select__empty">
        <span v-if="errorText">{{ errorText }}</span>
        <span v-else-if="loading">加载中…</span>
        <span v-else>未找到数据</span>
        <el-button v-if="errorText" link type="primary" size="small" @click="load()">
          重试
        </el-button>
      </div>
    </template>
  </el-select>
</template>

<style scoped>
.remote-select__empty {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 8px 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>
