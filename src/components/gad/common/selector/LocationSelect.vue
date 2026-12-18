<script setup lang="ts">
import { computed } from 'vue'

import RemoteSelect from './RemoteSelect.vue'
import type { Id, SelectQuery } from '@/types/gad/common/selector'
import type { RemoteSelectLoader } from '@/composables/gad/common/useRemoteSelect'
import { locationSelectorLoader } from '@/api/gad/common/selector'

/**
 * 地点选择器（地点主档 site，复用 GET /site/selectable）。
 *
 * 树形展示层级；只保存 locationId，不复制地点主数据。
 * 新建/搜索过滤停用地点；编辑历史值由 fallbackLabel 回显并标记不可重新选择。
 * 地点 V2：业务方通过 domainCode（推荐）/usageCode/locationTypes 限定可选范围，
 * 默认 excludeRoots=true 排除系统顶级领域根与不可选节点。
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
    /** 顶级领域编码：OFFICE / WAREHOUSE / DUTY / DORMITORY / PRODUCTION */
    domainCode?: string
    /** 用途编码 */
    usageCode?: string
    /** 物理类型白名单 */
    locationTypes?: string[]
    /** 是否排除系统顶级领域根与不可选节点，默认 true */
    excludeRoots?: boolean
  }>(),
  {
    multiple: false,
    disabled: false,
    clearable: true,
    placeholder: '搜索并选择地点',
    fallbackLabel: '',
    excludeRoots: true
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: Id | Id[] | null]
}>()

function handleUpdate(value: Id | Id[] | null): void {
  emit('update:modelValue', value)
}

const resolvedLoader = computed(() => props.loader ?? locationSelectorLoader)
const searchFilters = computed<SelectQuery>(() => ({
  domainCode: props.domainCode || undefined,
  usageCode: props.usageCode || undefined,
  locationTypes: props.locationTypes && props.locationTypes.length > 0 ? props.locationTypes : undefined,
  excludeRoots: props.excludeRoots
}))
</script>

<template>
  <RemoteSelect
    tree
    :model-value="modelValue"
    :company-id="companyId"
    :loader="resolvedLoader"
    :filters="searchFilters"
    :multiple="multiple"
    :disabled="disabled"
    :clearable="clearable"
    :placeholder="placeholder"
    :fallback-label="fallbackLabel"
    @update:model-value="handleUpdate"
  />
</template>
