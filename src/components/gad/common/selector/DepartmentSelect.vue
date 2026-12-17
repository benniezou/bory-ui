<script setup lang="ts">
import { computed } from 'vue'

import RemoteSelect from './RemoteSelect.vue'
import type { Id } from '@/types/gad/common/selector'
import type { RemoteSelectLoader } from '@/composables/gad/common/useRemoteSelect'
import { departmentSelectorLoader } from '@/api/gad/common/selector'

/**
 * 部门选择器（HRM 组织树）。
 *
 * 组织层级与公司隔离由 HRM/组织模块保证；默认使用 `/hrm/organization/tree`，
 * 调用方也可注入自定义 loader。
 */
const props = withDefaults(
  defineProps<{
    modelValue?: Id | Id[] | null
    companyId?: Id
    loader?: RemoteSelectLoader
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
    placeholder: '请选择部门',
    fallbackLabel: ''
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: Id | Id[] | null]
}>()

function handleUpdate(value: Id | Id[] | null): void {
  emit('update:modelValue', value)
}

const resolvedLoader = computed(() => props.loader ?? departmentSelectorLoader)
const isDisabled = computed(() => props.disabled || !props.companyId)
const resolvedPlaceholder = computed(() =>
  props.companyId ? props.placeholder : '请先选择公司'
)
</script>

<template>
  <RemoteSelect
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
