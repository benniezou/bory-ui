<script setup lang="ts">
import { computed } from 'vue'

import RemoteSelect from './RemoteSelect.vue'
import type { Id } from '@/types/gad/common/selector'
import type { RemoteSelectLoader } from '@/composables/gad/common/useRemoteSelect'
import { locationSelectorLoader } from '@/api/gad/common/selector'

/**
 * 地点选择器（地点主档 site，复用 GET /site/selectable）。
 *
 * 树形展示层级；只保存 locationId，不复制地点主数据。
 * 新建/搜索过滤停用地点；编辑历史值由 fallbackLabel 回显并标记不可重新选择。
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
    placeholder: '搜索并选择地点',
    fallbackLabel: ''
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: Id | Id[] | null]
}>()

function handleUpdate(value: Id | Id[] | null): void {
  emit('update:modelValue', value)
}

const resolvedLoader = computed(() => props.loader ?? locationSelectorLoader)
const isDisabled = computed(() => props.disabled || !props.companyId)
const resolvedPlaceholder = computed(() =>
  props.companyId ? props.placeholder : '请先选择公司'
)
</script>

<template>
  <RemoteSelect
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
