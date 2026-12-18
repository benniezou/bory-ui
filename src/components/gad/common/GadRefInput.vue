<script setup lang="ts">
import { computed } from 'vue'

import EmployeeSelect from '@/components/gad/common/selector/EmployeeSelect.vue'
import DepartmentSelect from '@/components/gad/common/selector/DepartmentSelect.vue'
import LocationSelect from '@/components/gad/common/selector/LocationSelect.vue'
import RemoteSelect from '@/components/gad/common/selector/RemoteSelect.vue'
import type { GadRefKind } from '@/api/gad/common/ref-label'
import {
  driverSelectorLoader,
  employeeSelectorLoader,
  departmentSelectorLoader,
  locationSelectorLoader,
  userSelectorLoader,
  visitorProfileSelectorLoader,
  roleSelectorLoader
} from '@/api/gad/common/selector'
import type { Id } from '@/types/gad/common/selector'

const props = withDefaults(
  defineProps<{
    kind: GadRefKind
    modelValue?: string | number | null
    companyId?: string | number | null
    disabled?: boolean
    clearable?: boolean
    placeholder?: string
    /** 仅 kind=location 生效：限定顶级领域 */
    domainCode?: string
    /** 仅 kind=location 生效：限定用途编码 */
    usageCode?: string
    /** 仅 kind=location 生效：限定物理类型白名单 */
    locationTypes?: string[]
  }>(),
  {
    modelValue: null,
    companyId: '',
    disabled: false,
    clearable: true,
    placeholder: ''
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const kindPlaceholder: Record<GadRefKind, string> = {
  employee: '搜索并选择员工',
  department: '搜索并选择部门',
  location: '搜索并选择地点',
  user: '搜索并选择用户',
  driver: '搜索并选择司机',
  visitor: '搜索并选择访客',
  person: '搜索并选择人员',
  role: '搜索并选择角色'
}

const resolvedComponent = computed(() => {
  switch (props.kind) {
    case 'employee':
      return EmployeeSelect
    case 'department':
      return DepartmentSelect
    case 'location':
      return LocationSelect
    default:
      return RemoteSelect
  }
})

const resolvedLoader = computed(() => {
  switch (props.kind) {
    case 'employee':
      return employeeSelectorLoader
    case 'department':
      return departmentSelectorLoader
    case 'location':
      return locationSelectorLoader
    case 'user':
    case 'person':
      return userSelectorLoader
    case 'driver':
      return driverSelectorLoader
    case 'role':
      return roleSelectorLoader
    default:
      return visitorProfileSelectorLoader
  }
})

const stringModel = computed<Id | null>(() => {
  const value = props.modelValue
  if (value === null || value === undefined || value === '') return null
  return String(value)
})

const company = computed<string>(() => {
  const value = props.companyId
  if (value === null || value === undefined || value === '') return ''
  return String(value)
})

const locationFilterProps = computed<Record<string, unknown>>(() => {
  if (props.kind !== 'location') return {}
  return {
    domainCode: props.domainCode || undefined,
    usageCode: props.usageCode || undefined,
    locationTypes: props.locationTypes && props.locationTypes.length > 0 ? props.locationTypes : undefined
  }
})

const needsCompany = computed(() => props.kind === 'driver' || props.kind === 'visitor')
const isDisabled = computed(() => props.disabled || (needsCompany.value && company.value === ''))
const resolvedPlaceholder = computed(() => {
  if (props.placeholder) return props.placeholder
  if (needsCompany.value && company.value === '') return '请先选择公司'
  return kindPlaceholder[props.kind as GadRefKind]
})

function handleUpdate(value: Id | Id[] | null): void {
  if (Array.isArray(value)) {
    emit('update:modelValue', value[0] ?? '')
    return
  }
  emit('update:modelValue', value ?? '')
}
</script>

<template>
  <component
    :is="resolvedComponent"
    :model-value="stringModel"
    :company-id="company"
    :loader="resolvedLoader"
    :disabled="isDisabled"
    :clearable="clearable"
    :placeholder="resolvedPlaceholder"
    v-bind="locationFilterProps"
    style="width: 100%"
    @update:model-value="handleUpdate"
  />
</template>
