<script setup lang="ts" name="HrmEmployeeSelect">
/**
 * 员工远程选择器（工号/姓名关键字 → listEmployee；已选 ID 用 getEmployee 回显）
 *
 * - 关键字输入防抖 300ms；后端 employeeName/employeeNo 过滤为 AND 语义，
 *   因此分别按「工号」「姓名」两个查询参数各查一次后合并去重（等价 OR），工号与姓名都可命中
 * - 下拉选择回填员工 id，「姓名（工号）」作为展示标签；已选项在重新搜索后仍保留回显
 * - 仅展示员工主档非敏感信息（姓名/工号），不涉及任何账号字段。
 */
import { getEmployee, listEmployee } from '@/api/hrm/employee'
import type { TableDataInfo } from '@/types'
import type { HrmEmployeeQuery, HrmEmployeeVo } from '@/types/api/hrm'

const props = withDefaults(
  defineProps<{
    placeholder?: string
    disabled?: boolean
    /** 附加筛选（如 ACTIVE 仅在职） */
    employeeStatus?: string
  }>(),
  { placeholder: '输入工号/姓名搜索员工', disabled: false, employeeStatus: undefined }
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

let debounceTimer: ReturnType<typeof setTimeout> | undefined
/** 请求序号：丢弃过期响应，避免快速输入时旧结果覆盖新结果 */
let searchSeq = 0

function listBy(field: 'employeeName' | 'employeeNo', keyword: string) {
  const query: HrmEmployeeQuery = {
    pageNum: 1,
    pageSize: 20,
    employeeStatus: props.employeeStatus || undefined
  }
  query[field] = keyword
  return listEmployee(query)
}

/** 合并结果去重，并保留当前已选项（避免新搜索顶掉选中项后回显成裸 ID） */
function mergeOptions(rows: HrmEmployeeVo[]): HrmEmployeeVo[] {
  const merged: HrmEmployeeVo[] = []
  const seen = new Set<string>()
  const selected = options.value.find((e: HrmEmployeeVo) => e.id === model.value)
  if (selected) {
    seen.add(selected.id)
    merged.push(selected)
  }
  for (const row of rows) {
    if (!seen.has(row.id)) {
      seen.add(row.id)
      merged.push(row)
    }
  }
  return merged
}

/** 列表 api 泛型声明为 TableDataInfo<Vo[]>，TS 将 rows 推导为 Vo[][]（运行时实为 Vo[]），此处收敛为单层数组 */
function rowsOf(result: PromiseSettledResult<TableDataInfo<HrmEmployeeVo[]>>): HrmEmployeeVo[] {
  if (result.status !== 'fulfilled') return []
  const rows = result.value.rows || []
  return rows as unknown as HrmEmployeeVo[]
}

async function doSearch(keyword: string) {
  const kw = keyword.trim()
  const seq = ++searchSeq
  loading.value = true
  try {
    // 空关键字走全量（受 employeeStatus 过滤）；非空按工号/姓名两路查询后合并
    const tasks = kw
      ? [listBy('employeeNo', kw), listBy('employeeName', kw)]
      : [listBy('employeeName', '')]
    const results = await Promise.allSettled(tasks)
    if (seq !== searchSeq) return
    options.value = mergeOptions(results.flatMap((result) => rowsOf(result)))
  } finally {
    if (seq === searchSeq) loading.value = false
  }
}

/** el-select 远程搜索入口：输入防抖 300ms */
function remoteSearch(keyword: string) {
  if (debounceTimer) clearTimeout(debounceTimer)
  debounceTimer = setTimeout(() => doSearch(keyword), 300)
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
    doSearch('')
  }
}

onBeforeUnmount(() => {
  if (debounceTimer) clearTimeout(debounceTimer)
})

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
