<script setup lang="ts" name="HrmEmploymentSelect">
/**
 * 用工关系选择器（按员工过滤 listEmployment；已选 ID 用 getEmployment 回显）
 * 默认仅加载 ACTIVE 用工关系，历史 ENDED 记录（编辑回显）单独补取。
 * activeOnly=true 时强制仅展示 ACTIVE（覆盖 employmentStatus 传空串），
 * 用于合同新增等后端仅接受 ACTIVE 用工的写入场景。
 */
import { getEmployment, listEmployment } from '@/api/hrm/employment'
import type { HrmEmployment } from '@/types/api/hrm'

const props = withDefaults(
  defineProps<{
    employeeId?: string | null
    /** 用工状态过滤，默认 ACTIVE；传空串则不过滤（activeOnly=true 时被覆盖为 ACTIVE） */
    employmentStatus?: string
    /** 仅展示 ACTIVE 状态用工（后端合同/班组新增仅接受 ACTIVE 用工） */
    activeOnly?: boolean
    placeholder?: string
    disabled?: boolean
  }>(),
  { employeeId: null, employmentStatus: 'ACTIVE', activeOnly: false, placeholder: '请选择用工关系', disabled: false }
)

const model = defineModel<string | null | undefined>()

const options = ref<HrmEmployment[]>([])
const loading = ref(false)

const value = computed({
  get: () => model.value ?? undefined,
  set: (val: string | undefined) => {
    model.value = val || null
  }
})

function employmentLabel(row: HrmEmployment): string {
  return `${row.employmentNo}（${row.startDate} 起）`
}

/** 生效状态过滤：activeOnly 优先，其次 employmentStatus（空串=不过滤） */
function statusFilter(): string | undefined {
  return props.activeOnly ? 'ACTIVE' : props.employmentStatus || undefined
}

function load() {
  if (!props.employeeId) {
    options.value = []
    return
  }
  loading.value = true
  listEmployment({
    pageNum: 1,
    pageSize: 100,
    employeeId: props.employeeId,
    employmentStatus: statusFilter()
  })
    .then((res) => {
      options.value = res.rows || []
      ensureOption(model.value)
    })
    .finally(() => {
      loading.value = false
    })
}

/** 已选用工关系不在过滤结果内（如已结束）时补取回显；activeOnly 下不回显非 ACTIVE 用工 */
function ensureOption(id?: string | null) {
  if (!id || options.value.some((e: HrmEmployment) => e.id === id)) return
  getEmployment(id)
    .then((res) => {
      if (res.data && (!props.employeeId || res.data.employeeId === props.employeeId)) {
        if (props.activeOnly && res.data.employmentStatus !== 'ACTIVE') return
        options.value = [res.data, ...options.value]
      }
    })
    .catch(() => {
      /* 回显失败时保持 ID */
    })
}

watch(
  () => props.employeeId,
  (val: string | null | undefined, old: string | null | undefined) => {
    if (old !== undefined && val !== old) {
      model.value = null
    }
    if (val) {
      load()
    } else {
      options.value = []
    }
  },
  { immediate: true }
)

watch(
  () => model.value,
  (val: string | null | undefined) => ensureOption(val)
)

function handleVisible(visible: boolean) {
  if (visible && options.value.length === 0) {
    load()
  }
}
</script>

<template>
  <el-select
    v-model="value"
    clearable
    :placeholder="placeholder"
    :disabled="disabled || !employeeId"
    :loading="loading"
    style="width: 100%"
    @visible-change="handleVisible"
  >
    <el-option v-for="row in options" :key="row.id" :label="employmentLabel(row)" :value="row.id" />
  </el-select>
</template>
