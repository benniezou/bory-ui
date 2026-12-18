<script setup lang="ts">
import { computed } from 'vue'

import EmployeeSelect from '@/components/gad/common/selector/EmployeeSelect.vue'
import DepartmentSelect from '@/components/gad/common/selector/DepartmentSelect.vue'
import LocationSelect from '@/components/gad/common/selector/LocationSelect.vue'
import type { DormFieldMeta, DormOption } from '@/types/gad/dorm/resource'

const props = withDefaults(
  defineProps<{
    field: DormFieldMeta
    modelValue?: unknown
    companyId?: string
    refOptions?: Record<string, DormOption[]>
    compact?: boolean
  }>(),
  {
    modelValue: undefined,
    companyId: '',
    refOptions: () => ({}),
    compact: false
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: unknown]
}>()

const placeholder = computed(() => props.field.placeholder ?? `请选择${props.field.label}`)

const selectValue = computed<string | number | undefined>(() => {
  const value = props.modelValue
  if (value === null || value === undefined || value === '') return undefined
  if (typeof value === 'number' || typeof value === 'string') return value
  if (typeof value === 'boolean') return value ? 1 : 0
  return undefined
})

const selectorValue = computed<string | undefined>(() => {
  const value = props.modelValue
  if (value === null || value === undefined || value === '') return undefined
  return String(value)
})

const textValue = computed<string>(() => {
  const value = props.modelValue
  if (value === null || value === undefined) return ''
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  return JSON.stringify(value)
})

const numberValue = computed<number | undefined>(() => {
  const value = props.modelValue
  if (value === null || value === undefined || value === '') return undefined
  const parsed = Number(value)
  return Number.isNaN(parsed) ? undefined : parsed
})

const options = computed<DormOption[]>(() => {
  if (props.field.options && props.field.options.length > 0) return props.field.options
  if (props.field.type === 'ref' && props.field.refResource) {
    return props.refOptions[props.field.refResource] ?? []
  }
  return []
})

function update(value: unknown): void {
  emit('update:modelValue', value)
}
</script>

<template>
  <el-select
    v-if="field.type === 'select' || field.type === 'bool'"
    :model-value="selectValue"
    :placeholder="placeholder"
    :clearable="!compact"
    filterable
    class="dorm-control"
    @update:model-value="update"
  >
    <el-option
      v-for="item in options"
      :key="String(item.value)"
      :label="item.label"
      :value="item.value"
    />
  </el-select>

  <EmployeeSelect
    v-else-if="field.type === 'employee'"
    :model-value="selectorValue"
    :company-id="companyId"
    :placeholder="placeholder"
    :clearable="!compact"
    @update:model-value="update"
  />

  <DepartmentSelect
    v-else-if="field.type === 'department'"
    :model-value="selectorValue"
    :company-id="companyId"
    :placeholder="placeholder"
    :clearable="!compact"
    @update:model-value="update"
  />

  <LocationSelect
    v-else-if="field.type === 'location'"
    :model-value="selectorValue"
    :company-id="companyId"
    domain-code="DORMITORY"
    :placeholder="placeholder"
    :clearable="!compact"
    @update:model-value="update"
  />

  <el-select
    v-else-if="field.type === 'ref'"
    :model-value="selectValue"
    :placeholder="placeholder"
    :clearable="!compact"
    filterable
    class="dorm-control"
    @update:model-value="update"
  >
    <el-option
      v-for="item in options"
      :key="String(item.value)"
      :label="item.label"
      :value="item.value"
    />
  </el-select>

  <el-date-picker
    v-else-if="field.type === 'date'"
    :model-value="selectorValue"
    type="date"
    value-format="YYYY-MM-DD"
    :placeholder="placeholder"
    class="dorm-control"
    @update:model-value="update"
  />

  <el-date-picker
    v-else-if="field.type === 'datetime'"
    :model-value="selectorValue"
    type="datetime"
    value-format="YYYY-MM-DD HH:mm:ss"
    :placeholder="placeholder"
    class="dorm-control"
    @update:model-value="update"
  />

  <el-input-number
    v-else-if="field.type === 'number'"
    :model-value="numberValue"
    :controls="!compact"
    controls-position="right"
    class="dorm-control"
    @update:model-value="update"
  />

  <el-input
    v-else-if="field.type === 'textarea' || field.type === 'json'"
    :model-value="textValue"
    type="textarea"
    :rows="field.type === 'json' ? 3 : 2"
    :placeholder="placeholder"
    @update:model-value="update"
  />

  <el-input
    v-else
    :model-value="textValue"
    :placeholder="placeholder"
    clearable
    @update:model-value="update"
  />
</template>

<style scoped>
.dorm-control {
  width: 100%;
}
</style>
