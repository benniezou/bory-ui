<script setup lang="ts">
import { computed } from 'vue'

import RemoteSelect from './RemoteSelect.vue'
import type { Id } from '@/types/gad/common/selector'
import type { RemoteSelectLoader } from '@/composables/gad/common/useRemoteSelect'
import { createUnavailableSelectorLoader } from '@/api/gad/common/selector'

/**
 * 供应商选择器。
 *
 * 供应商主档由供应商模块提供；联系人必须属于当前供应商的校验在后端完成。
 * 当前 GAD 片段没有供应商选择接口，必须注入 loader，未注入时禁用并提示。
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
    placeholder: '请选择供应商',
    fallbackLabel: ''
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: Id | Id[] | null]
}>()

function handleUpdate(value: Id | Id[] | null): void {
  emit('update:modelValue', value)
}

const resolvedLoader = computed(
  () => props.loader ?? createUnavailableSelectorLoader('供应商')
)
const isDisabled = computed(() => props.disabled || props.loader === undefined)
const resolvedPlaceholder = computed(() =>
  props.loader === undefined ? '供应商选择接口未接入' : props.placeholder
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
