<script setup lang="ts">
import { computed } from 'vue'

import RemoteSelect from './RemoteSelect.vue'
import type { Id } from '@/types/gad/common/selector'
import type { RemoteSelectLoader } from '@/composables/gad/common/useRemoteSelect'
import { employeeSelectorLoader } from '@/api/gad/common/selector'

/**
 * 员工选择器（HRM）。
 *
 * 只保存员工 ID，不复制姓名/部门。默认调用 HRM `GET /hrm/employee/list`
 * 与 `GET /hrm/employee/{id}` 完成搜索和编辑回显；调用方也可注入自定义 loader。
 *
 * 部门过滤：HRM 选择接口尚未确认 departmentId 参数，本组件不伪造该参数；
 * 后端确定后再通过 loader 注入。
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
    placeholder: '搜索并选择员工',
    fallbackLabel: ''
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: Id | Id[] | null]
}>()

function handleUpdate(value: Id | Id[] | null): void {
  emit('update:modelValue', value)
}

const resolvedLoader = computed(() => props.loader ?? employeeSelectorLoader)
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
