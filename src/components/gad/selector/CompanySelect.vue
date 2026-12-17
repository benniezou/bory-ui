<script setup lang="ts">
import { computed } from 'vue'

import GadRemoteSelect from './RemoteSelect.vue'
import type { GadId } from '@/types/gad/selector'
import type { GadRemoteSelectLoader } from '@/composables/gad/useRemoteSelect'
import { createUnavailableSelectorLoader } from '@/api/gad/common/selector'

/**
 * 公司选择器。
 *
 * 公司授权范围由后端裁决；当前 GAD 片段没有公司选择接口，
 * 必须由调用方注入 loader。未注入时组件禁用并明确提示“接口未接入”，不返回假公司。
 */
const props = withDefaults(
  defineProps<{
    modelValue?: GadId | GadId[] | null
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
    placeholder: '请选择公司',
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
  () => props.loader ?? createUnavailableSelectorLoader('公司')
)
const isDisabled = computed(() => props.disabled || props.loader === undefined)
const resolvedPlaceholder = computed(() =>
  props.loader === undefined ? '公司选择接口未接入' : props.placeholder
)
</script>

<template>
  <GadRemoteSelect
    :model-value="modelValue"
    :loader="resolvedLoader"
    :multiple="multiple"
    :disabled="isDisabled"
    :clearable="clearable"
    :placeholder="resolvedPlaceholder"
    :fallback-label="fallbackLabel"
    @update:model-value="handleUpdate"
  />
</template>
