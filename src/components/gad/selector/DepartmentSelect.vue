<script setup lang="ts">
import { computed } from 'vue'

import GadRemoteSelect from './RemoteSelect.vue'
import type { GadId } from '@/types/gad/selector'
import type { GadRemoteSelectLoader } from '@/composables/gad/useRemoteSelect'
import { createUnavailableSelectorLoader } from '@/api/gad/common/selector'

/**
 * 部门选择器。
 *
 * 组织层级与公司隔离由 HRM/组织模块保证；当前没有公开部门选择接口，
 * 必须注入 loader，未注入时禁用并提示“接口未接入”。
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
    placeholder: '请选择部门',
    fallbackLabel: ''
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: GadId | GadId[] | null]
}>()

function handleUpdate(value: GadId | GadId[] | null): void {
  emit('update:modelValue', value)
}

const resolvedLoader = computed(
  () => props.loader ?? createUnavailableSelectorLoader('部门')
)
const isDisabled = computed(() => props.disabled || props.loader === undefined)
const resolvedPlaceholder = computed(() =>
  props.loader === undefined ? '部门选择接口未接入' : props.placeholder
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
