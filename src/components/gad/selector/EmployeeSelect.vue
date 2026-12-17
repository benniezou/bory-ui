<script setup lang="ts">
import { computed } from 'vue'

import GadRemoteSelect from './RemoteSelect.vue'
import type { GadId } from '@/types/gad/selector'
import type { GadRemoteSelectLoader } from '@/composables/gad/useRemoteSelect'
import { gadEmployeeSelectorLoader } from '@/api/gad/common/selector'

/**
 * 员工选择器（HRM）。
 *
 * 只保存员工 ID，不复制姓名/部门。HRM 当前只提供列表选择接口，
 * 没有按 ID 查单个员工的公开接口；编辑回显用详情里的名称或 fallbackLabel 兜底。
 *
 * 部门过滤：HRM 选择接口尚未确认 departmentId 参数，本组件不伪造该参数；
 * 后端确定后再通过 loader 注入。
 */
const props = withDefaults(
  defineProps<{
    modelValue?: GadId | GadId[] | null
    companyId?: GadId
    loader?: GadRemoteSelectLoader
    multiple?: boolean
    disabled?: boolean
    clearable?: boolean
    placeholder?: string
    fallbackLabel?: string
  }>(),
  {
    multiple: false,
    disabled: false,
    clearable: true,
    placeholder: '搜索并选择员工',
    fallbackLabel: ''
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: GadId | GadId[] | null]
}>()

function handleUpdate(value: GadId | GadId[] | null): void {
  emit('update:modelValue', value)
}

const resolvedLoader = computed(() => props.loader ?? gadEmployeeSelectorLoader)
const isDisabled = computed(() => props.disabled || !props.companyId)
const resolvedPlaceholder = computed(() =>
  props.companyId ? props.placeholder : '请先选择公司'
)
</script>

<template>
  <GadRemoteSelect
    :model-value="modelValue"
    :company-id="companyId"
    :loader="resolvedLoader"
    :multiple="multiple"
    :disabled="isDisabled"
    :clearable="clearable"
    :placeholder="resolvedPlaceholder"
    :fallback-label="fallbackLabel"
    @update:model-value="handleUpdate"
  />
</template>
