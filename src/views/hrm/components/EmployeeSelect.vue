<script setup lang="ts" name="HrmEmployeeSelect">
/**
 * 员工远程选择器（姓名/工号关键字 → listEmployee；已选 ID 用 getEmployee 回显）
 * 仅展示员工主档非敏感信息（姓名/工号），不涉及任何账号字段。
 */
import { getEmployee, listEmployee } from '@/api/hrm/employee'
import type { HrmEmployeeVo } from '@/types/api/hrm'

const props = withDefaults(
  defineProps<{
    placeholder?: string
    disabled?: boolean
    /** 附加筛选（如 ACTIVE 仅在职） */
    employeeStatus?: string
  }>(),
  { placeholder: '输入姓名/工号搜索员工', disabled: false, employeeStatus: undefined }
)

const model = defineModel<string | null | undefined>()

const options = ref<HrmEmployeeVo[]>([])
const loading = ref(false)

const value = computed({
  get: () => model.value ?? undefined,
  set: (val: string | undefined) => {
    model.value = val || null
  }
})

function remoteSearch(keyword: string) {
  loading.value = true
  listEmployee({
    pageNum: 1,
    pageSize: 20,
    employeeName: keyword || undefined,
    employeeStatus: props.employeeStatus || undefined
  })
    .then((res) => {
      options.value = res.rows || []
    })
    .finally(() => {
      loading.value = false
    })
}

/** 已选员工不在当前候选集时回显（编辑/详情场景） */
function ensureOption(id?: string | null) {
  if (!id || options.value.some((e: HrmEmployeeVo) => e.id === id)) return
  getEmployee(id)
    .then((res) => {
      if (res.data) {
        options.value = [res.data, ...options.value]
      }
    })
    .catch(() => {
      /* 员工不存在或无权限时保持 ID 回显 */
    })
}

function handleVisible(visible: boolean) {
  if (visible && options.value.length === 0) {
    remoteSearch('')
  }
}

watch(
  () => model.value,
  (val: string | null | undefined) => ensureOption(val),
  { immediate: true }
)
</script>

<template>
  <el-select
    v-model="value"
    filterable
    remote
    reserve-keyword
    clearable
    :placeholder="placeholder"
    :disabled="disabled"
    :remote-method="remoteSearch"
    :loading="loading"
    style="width: 100%"
    @visible-change="handleVisible"
  >
    <el-option
      v-for="emp in options"
      :key="emp.id"
      :label="`${emp.employeeName}（${emp.employeeNo}）`"
      :value="emp.id"
    />
  </el-select>
</template>
