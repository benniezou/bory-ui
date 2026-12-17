<script setup lang="ts">
import { computed } from 'vue'

import GadRemoteSelect from './RemoteSelect.vue'
import type { GadId } from '@/types/gad/selector'
import type { GadRemoteSelectLoader } from '@/composables/gad/useRemoteSelect'
import { gadLocationSelectorLoader } from '@/api/gad/common/selector'

/**
 * 地点选择器（地点主档 site，复用 GET /site/selectable）。
 *
 * 树形展示层级；只保存 locationId，不复制地点主数据。
 * 新建/搜索过滤停用地点；编辑历史值由 fallbackLabel 回显并标记不可重新选择。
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
    placeholder: '搜索并选择地点',
    fallbackLabel: ''
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: GadId | GadId[] | null]
}>()

function handleUpdate(value: GadId | GadId[] | null): void {
  emit('update:modelValue', value)
}

const resolvedLoader = computed(() => props.loader ?? gadLocationSelectorLoader)
const isDisabled = computed(() => props.disabled || !props.companyId)
const resolvedPlaceholder = computed(() =>
  props.companyId ? props.placeholder : '请先选择公司'
)
</script>

<template>
  <GadRemoteSelect
    tree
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
