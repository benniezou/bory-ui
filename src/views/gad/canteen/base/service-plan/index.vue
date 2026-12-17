<script setup name="GadCanteenServicePlan" lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  cancelServicePlan,
  completeServicePlan,
  createServicePlan,
  getServicePlan,
  listServicePlans,
  readyServicePlan,
  serveServicePlan,
  updateServicePlan
} from '@/api/gad/canteen/service-plan'
import { listCanteens } from '@/api/gad/canteen/canteen'
import { listMealPeriods } from '@/api/gad/canteen/meal-period'
import { listMenus } from '@/api/gad/canteen/menu'
import {
  SERVICE_PLAN_STATUS_OPTIONS,
  servicePlanStatusLabel,
  servicePlanStatusTagType,
  type ServicePlanVO
} from '@/types/gad/canteen/service-plan'
import type { CanteenVO } from '@/types/gad/canteen/canteen'
import type { MealPeriodVO } from '@/types/gad/canteen/meal-period'
import type { MenuVO } from '@/types/gad/canteen/menu'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-07.8 供餐计划（菜单组件 gad/canteen/base/service-plan/index）。
 *
 * - 覆盖列表/详情/新增/修改/确认/开始供餐/完成供餐/取消全部端点；
 * - 新增仅可选启用状态餐厅；仅待供餐计划可修改；所属餐厅不可变；
 * - 餐次须属于所选餐厅；关联菜单须为同餐厅已发布菜单；
 * - 同餐厅同日期同餐次唯一；完成供餐可补录实际份数且不得超过计划份数；取消原因必填。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:canteen:service-plan:list',
  query: 'gad:canteen:service-plan:query',
  add: 'gad:canteen:service-plan:add',
  edit: 'gad:canteen:service-plan:edit',
  ready: 'gad:canteen:service-plan:ready',
  serve: 'gad:canteen:service-plan:serve',
  complete: 'gad:canteen:service-plan:complete',
  cancel: 'gad:canteen:service-plan:cancel'
} as const

function hasPermission(code: string): boolean {
  return checkPermi([code])
}

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

// ---------------------------------------------------------------- 选项

const canteenOptions = ref<CanteenVO[]>([])
const mealPeriodOptions = ref<MealPeriodVO[]>([])
const menuOptions = ref<MenuVO[]>([])
const optionsLoading = ref(false)

async function loadCanteenOptions(): Promise<void> {
  if (companyKey.value === '') return
  try {
    const result = await listCanteens({ companyId: companyKey.value, pageNum: 1, pageSize: 200 })
    canteenOptions.value = result.rows
  } catch {
    canteenOptions.value = []
  }
}

async function loadMealPeriodOptions(): Promise<void> {
  if (companyKey.value === '') return
  try {
    const result = await listMealPeriods({ companyId: companyKey.value, pageNum: 1, pageSize: 200 })
    mealPeriodOptions.value = result.rows
  } catch {
    mealPeriodOptions.value = []
  }
}

async function loadMenuOptions(): Promise<void> {
  if (companyKey.value === '') return
  try {
    const result = await listMenus({ companyId: companyKey.value, pageNum: 1, pageSize: 200 })
    menuOptions.value = result.rows
  } catch {
    menuOptions.value = []
  }
}

function canteenLabel(id?: string | null): string {
  if (!id) return '—'
  const matched = canteenOptions.value.find((item: CanteenVO) => item.id === id)
  return matched ? `${matched.canteenName}（${matched.canteenCode}）` : id
}

function mealPeriodLabel(id?: string | null): string {
  if (!id) return '—'
  const matched = mealPeriodOptions.value.find((item: MealPeriodVO) => item.id === id)
  return matched ? `${matched.mealName}（${matched.mealCode}）` : id
}

function menuLabel(id?: string | null): string {
  if (!id) return '—'
  const matched = menuOptions.value.find((item: MenuVO) => item.id === id)
  return matched ? `${matched.menuName}（${matched.menuCode}）` : id
}

const activeCanteenOptions = computed(() =>
  canteenOptions.value.filter((item: CanteenVO) => item.status === 'ACTIVE')
)

const queryMealPeriodOptions = computed<MealPeriodVO[]>(() => {
  if (query.canteenId === '') return mealPeriodOptions.value
  return mealPeriodOptions.value.filter((item: MealPeriodVO) => item.canteenId === query.canteenId)
})

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<ServicePlanVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  canteenId: '',
  mealPeriodId: '',
  serviceStatus: '',
  serviceDateFrom: '',
  serviceDateTo: '',
  keyword: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  if (query.serviceDateFrom !== '' && query.serviceDateTo !== '' && query.serviceDateFrom > query.serviceDateTo) {
    ElMessage.warning('供餐日期起不能晚于供餐日期止')
    return
  }
  const seq = ++listRequestSeq
  loading.value = true
  try {
    const result = await listServicePlans({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      canteenId: query.canteenId || undefined,
      mealPeriodId: query.mealPeriodId || undefined,
      serviceStatus: query.serviceStatus || undefined,
      serviceDateFrom: query.serviceDateFrom || undefined,
      serviceDateTo: query.serviceDateTo || undefined,
      keyword: query.keyword.trim() || undefined
    })
    if (seq !== listRequestSeq) return
    rows.value = result.rows
    total.value = result.total
  } catch (error) {
    if (seq !== listRequestSeq) return
    rows.value = []
    total.value = 0
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === listRequestSeq) loading.value = false
  }
}

function handleQuery(): void {
  query.pageNum = 1
  void getList()
}

function handleQueryCanteenChange(): void {
  if (query.mealPeriodId !== '') {
    const matched = mealPeriodOptions.value.find((item: MealPeriodVO) => item.id === query.mealPeriodId)
    if (matched && query.canteenId !== '' && matched.canteenId !== query.canteenId) {
      query.mealPeriodId = ''
    }
  }
}

function resetQuery(): void {
  query.canteenId = ''
  query.mealPeriodId = ''
  query.serviceStatus = ''
  query.serviceDateFrom = ''
  query.serviceDateTo = ''
  query.keyword = ''
  query.pageNum = 1
  void getList()
}

function handlePageChange(page: number): void {
  query.pageNum = page
  void getList()
}

function handleSizeChange(size: number): void {
  query.pageSize = size
  query.pageNum = 1
  void getList()
}

// ---------------------------------------------------------------- 新增 / 编辑

interface ServicePlanFormModel {
  canteenId: string
  planName: string
  serviceDate: string
  mealPeriodId: string
  menuId: string
  expectedPeople: number | undefined
  plannedPortions: number | undefined
  serviceStatus: string
  remark: string
  changeReason: string
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const formLoading = ref(false)
const formSubmitting = ref(false)
const currentId = ref('')
const originalStatus = ref('')
const formActualPortions = ref('')
const formRef = ref<FormInstance>()
let formRequestSeq = 0

const form = reactive<ServicePlanFormModel>({
  canteenId: '',
  planName: '',
  serviceDate: '',
  mealPeriodId: '',
  menuId: '',
  expectedPeople: undefined,
  plannedPortions: undefined,
  serviceStatus: 'PLANNED',
  remark: '',
  changeReason: ''
})

const isEdit = computed(() => formMode.value === 'edit')
const formTitle = computed(() => (isEdit.value ? '编辑供餐计划' : '新增供餐计划'))

const formCanteenOptions = computed<CanteenVO[]>(() => {
  const options = [...activeCanteenOptions.value]
  if (isEdit.value && form.canteenId !== '') {
    const current = canteenOptions.value.find((item: CanteenVO) => item.id === form.canteenId)
    if (current && !options.some((item: CanteenVO) => item.id === current.id)) {
      options.unshift(current)
    }
  }
  return options
})

const formMealPeriodOptions = computed<MealPeriodVO[]>(() => {
  if (form.canteenId === '') return mealPeriodOptions.value
  const options = mealPeriodOptions.value.filter((item: MealPeriodVO) => item.canteenId === form.canteenId)
  if (form.mealPeriodId !== '') {
    const current = mealPeriodOptions.value.find((item: MealPeriodVO) => item.id === form.mealPeriodId)
    if (current && !options.some((item: MealPeriodVO) => item.id === current.id)) {
      options.unshift(current)
    }
  }
  return options
})

const formMenuOptions = computed<MenuVO[]>(() => {
  if (form.canteenId === '') return menuOptions.value.filter((item: MenuVO) => item.status === 'PUBLISHED')
  const options = menuOptions.value.filter(
    (item: MenuVO) => item.canteenId === form.canteenId && item.status === 'PUBLISHED'
  )
  if (form.menuId !== '') {
    const current = menuOptions.value.find((item: MenuVO) => item.id === form.menuId)
    if (current && !options.some((item: MenuVO) => item.id === current.id)) {
      options.unshift(current)
    }
  }
  return options
})

const rules: FormRules = {
  canteenId: [{ required: true, message: '请选择所属餐厅', trigger: 'change' }],
  planName: [
    { required: true, message: '请输入计划名称', trigger: 'blur' },
    { max: 128, message: '计划名称不能超过 128 个字符', trigger: 'blur' }
  ],
  serviceDate: [{ required: true, message: '请选择供餐日期', trigger: 'change' }],
  mealPeriodId: [{ required: true, message: '请选择餐次', trigger: 'change' }],
  remark: [{ max: 1000, message: '备注不能超过 1000 个字符', trigger: 'blur' }],
  changeReason: [{ max: 1000, message: '变更原因不能超过 1000 个字符', trigger: 'blur' }]
}

function resetForm(): void {
  Object.assign(form, {
    canteenId: '',
    planName: '',
    serviceDate: '',
    mealPeriodId: '',
    menuId: '',
    expectedPeople: undefined,
    plannedPortions: undefined,
    serviceStatus: 'PLANNED',
    remark: '',
    changeReason: ''
  })
  originalStatus.value = ''
  formActualPortions.value = ''
}

function handleFormCanteenChange(): void {
  if (form.mealPeriodId !== '') {
    const period = mealPeriodOptions.value.find((item: MealPeriodVO) => item.id === form.mealPeriodId)
    if (period && period.canteenId !== form.canteenId) {
      form.mealPeriodId = ''
    }
  }
  if (form.menuId !== '') {
    const menu = menuOptions.value.find((item: MenuVO) => item.id === form.menuId)
    if (menu && menu.canteenId !== form.canteenId) {
      form.menuId = ''
    }
  }
}

async function openCreate(): Promise<void> {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增供餐计划权限')
    return
  }
  formMode.value = 'create'
  currentId.value = ''
  resetForm()
  form.canteenId = query.canteenId
  form.mealPeriodId = ''
  formVisible.value = true
  formRequestSeq += 1
  formLoading.value = false
  await loadOptions()
  await Promise.resolve()
  formRef.value?.clearValidate()
}

async function openEdit(row: ServicePlanVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑供餐计划权限')
    return
  }
  if (row.serviceStatus !== 'PLANNED') {
    ElMessage.warning('仅待供餐计划允许修改')
    return
  }
  formMode.value = 'edit'
  currentId.value = row.id
  resetForm()
  formVisible.value = true
  const seq = ++formRequestSeq
  formLoading.value = true
  try {
    const detail = await getServicePlan(row.id, companyKey.value)
    if (seq !== formRequestSeq) return
    if (detail.serviceStatus !== 'PLANNED') {
      ElMessage.warning('仅待供餐计划允许修改')
      formVisible.value = false
      return
    }
    Object.assign(form, {
      canteenId: detail.canteenId ?? '',
      planName: detail.planName ?? '',
      serviceDate: detail.serviceDate ?? '',
      mealPeriodId: detail.mealPeriodId ?? '',
      menuId: detail.menuId ?? '',
      expectedPeople: detail.expectedPeople === null || detail.expectedPeople === undefined ? undefined : Number(detail.expectedPeople),
      plannedPortions: detail.plannedPortions === null || detail.plannedPortions === undefined || detail.plannedPortions === '' ? undefined : Number(detail.plannedPortions),
      serviceStatus: detail.serviceStatus ?? 'PLANNED',
      remark: detail.remark ?? '',
      changeReason: ''
    })
    originalStatus.value = detail.serviceStatus ?? ''
    formActualPortions.value = detail.actualPortions ?? '—'
    await Promise.resolve()
    formRef.value?.clearValidate()
  } catch (error) {
    if (seq !== formRequestSeq) return
    ElMessage.error(errorMessage(error))
    formVisible.value = false
  } finally {
    if (seq === formRequestSeq) formLoading.value = false
  }
}

function handleFormClosed(): void {
  formRequestSeq += 1
  formLoading.value = false
  formSubmitting.value = false
}

async function submitForm(): Promise<void> {
  if (formSubmitting.value) return
  const instance = formRef.value
  if (instance) {
    try {
      await instance.validate()
    } catch {
      return
    }
  }
  const canteenId = form.canteenId.trim()
  const planName = form.planName.trim()
  const mealPeriodId = form.mealPeriodId.trim()
  if (canteenId === '') {
    ElMessage.warning('请选择所属餐厅')
    return
  }
  if (planName === '') {
    ElMessage.warning('请输入计划名称')
    return
  }
  if (form.serviceDate === '') {
    ElMessage.warning('请选择供餐日期')
    return
  }
  if (mealPeriodId === '') {
    ElMessage.warning('请选择餐次')
    return
  }
  if (!isEdit.value) {
    const canteen = canteenOptions.value.find((item: CanteenVO) => item.id === canteenId)
    if (canteen && canteen.status !== 'ACTIVE') {
      ElMessage.warning('仅启用状态餐厅可创建供餐计划')
      return
    }
  }
  if (form.expectedPeople !== undefined && form.expectedPeople !== null) {
    if (!Number.isInteger(form.expectedPeople) || form.expectedPeople < 0) {
      ElMessage.warning('预计就餐人数必须为非负整数')
      return
    }
  }
  if (form.plannedPortions !== undefined && form.plannedPortions !== null && form.plannedPortions < 0) {
    ElMessage.warning('计划供餐份数不能为负数')
    return
  }
  formSubmitting.value = true
  try {
    const payload = {
      companyId: companyKey.value,
      canteenId,
      planName,
      serviceDate: form.serviceDate,
      mealPeriodId,
      menuId: form.menuId.trim() === '' ? null : form.menuId.trim(),
      expectedPeople: form.expectedPeople ?? null,
      plannedPortions: form.plannedPortions ?? null,
      actualPortions: null,
      serviceStatus: 'PLANNED',
      remark: form.remark,
      changeReason: form.changeReason
    }
    if (isEdit.value) {
      await updateServicePlan(currentId.value, payload)
      ElMessage.success('供餐计划已更新')
    } else {
      await createServicePlan(payload)
      ElMessage.success('供餐计划已创建')
    }
    formVisible.value = false
    await getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<ServicePlanVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: ServicePlanVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看供餐计划详情的权限')
    return
  }
  detailId.value = row.id
  detail.value = null
  detailVisible.value = true
  const seq = ++detailRequestSeq
  detailLoading.value = true
  try {
    const result = await getServicePlan(row.id, companyKey.value)
    if (seq !== detailRequestSeq) return
    detail.value = result
  } catch (error) {
    if (seq !== detailRequestSeq) return
    ElMessage.error(errorMessage(error))
    detailVisible.value = false
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

function handleDetailClosed(): void {
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
}

// ---------------------------------------------------------------- 确认 / 开始供餐 / 完成 / 取消

type PlanActionType = 'ready' | 'serve' | 'complete' | 'cancel'

const actionVisible = ref(false)
const actionSubmitting = ref(false)
const actionType = ref<PlanActionType>('ready')
const actionRow = ref<ServicePlanVO | null>(null)
const actionReason = ref('')
const actionActualPortions = ref<number | undefined>(undefined)

const actionTitle = computed(() => {
  if (actionType.value === 'ready') return '确认供餐计划'
  if (actionType.value === 'serve') return '开始供餐'
  if (actionType.value === 'complete') return '完成供餐'
  return '取消供餐计划'
})

const actionHint = computed(() => {
  if (actionType.value === 'ready') return '仅待供餐计划可确认就绪；确认后计划进入已就绪状态。'
  if (actionType.value === 'serve') return '仅已就绪计划可开始供餐；开始后计划进入供餐中状态。'
  if (actionType.value === 'complete') return '仅供餐中计划可完成供餐；可补录实际供餐份数，且不得超过计划供餐份数。'
  return '待供餐、已就绪、供餐中计划均可取消；取消后计划进入终态，不可恢复。'
})

const actionReasonLabel = computed(() => (actionType.value === 'cancel' ? '取消原因' : '操作原因'))
const actionReasonRequired = computed(() => actionType.value === 'cancel')

const actionReasonPlaceholder = computed(() => {
  if (actionType.value === 'ready') return '选填，默认“确认供餐计划”'
  if (actionType.value === 'serve') return '选填，默认“开始供餐”'
  if (actionType.value === 'complete') return '选填，默认“完成供餐”'
  return '必填，请输入取消原因'
})

const showActualPortionsInput = computed(() => actionType.value === 'complete')
const actionPlannedPortions = computed<number | null>(() => {
  const raw = actionRow.value?.plannedPortions
  if (raw === null || raw === undefined || raw === '') return null
  const parsed = Number(raw)
  return Number.isNaN(parsed) ? null : parsed
})

const actionPermissionByType: Record<PlanActionType, string> = {
  ready: PERM.ready,
  serve: PERM.serve,
  complete: PERM.complete,
  cancel: PERM.cancel
}

function openAction(row: ServicePlanVO, type: PlanActionType): void {
  if (!hasPermission(actionPermissionByType[type])) {
    ElMessage.warning('当前用户没有执行该供餐计划操作的权限')
    return
  }
  if (type === 'ready' && row.serviceStatus !== 'PLANNED') {
    ElMessage.warning('仅待供餐计划可确认就绪')
    return
  }
  if (type === 'serve' && row.serviceStatus !== 'READY') {
    ElMessage.warning('仅已就绪计划可开始供餐')
    return
  }
  if (type === 'complete' && row.serviceStatus !== 'SERVING') {
    ElMessage.warning('仅供餐中计划可完成供餐')
    return
  }
  if (
    type === 'cancel' &&
    row.serviceStatus !== 'PLANNED' &&
    row.serviceStatus !== 'READY' &&
    row.serviceStatus !== 'SERVING'
  ) {
    ElMessage.warning('仅待供餐、已就绪或供餐中计划可取消')
    return
  }
  actionType.value = type
  actionRow.value = row
  actionReason.value = ''
  actionActualPortions.value = undefined
  actionVisible.value = true
}

function handleActionClosed(): void {
  actionSubmitting.value = false
  actionRow.value = null
  actionReason.value = ''
  actionActualPortions.value = undefined
}

async function submitAction(): Promise<void> {
  if (actionSubmitting.value) return
  const row = actionRow.value
  if (row === null) return
  const reason = actionReason.value.trim()
  if (actionReasonRequired.value && reason === '') {
    ElMessage.warning('请输入取消原因')
    return
  }
  if (reason.length > 1000) {
    ElMessage.warning('原因不能超过 1000 个字符')
    return
  }
  const actualPortions = actionType.value === 'complete' ? actionActualPortions.value ?? null : null
  if (actualPortions !== null) {
    if (actualPortions < 0) {
      ElMessage.warning('实际供餐份数不能为负数')
      return
    }
    if (actionPlannedPortions.value !== null && actualPortions > actionPlannedPortions.value) {
      ElMessage.warning('实际供餐份数不能超过计划供餐份数')
      return
    }
  }
  actionSubmitting.value = true
  try {
    if (actionType.value === 'ready') {
      await readyServicePlan(row.id, companyKey.value, reason === '' ? undefined : { reason })
      ElMessage.success('供餐计划已确认就绪')
    } else if (actionType.value === 'serve') {
      await serveServicePlan(row.id, companyKey.value, reason === '' ? undefined : { reason })
      ElMessage.success('供餐计划已开始供餐')
    } else if (actionType.value === 'complete') {
      const payload: { reason?: string; actualPortions?: number } = {}
      if (reason !== '') payload.reason = reason
      if (actualPortions !== null) payload.actualPortions = actualPortions
      await completeServicePlan(row.id, companyKey.value, Object.keys(payload).length === 0 ? undefined : payload)
      ElMessage.success('供餐计划已完成')
    } else {
      await cancelServicePlan(row.id, companyKey.value, { reason })
      ElMessage.success('供餐计划已取消')
    }
    actionVisible.value = false
    await getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actionSubmitting.value = false
  }
}

function canCancelPlan(row: ServicePlanVO): boolean {
  return row.serviceStatus === 'PLANNED' || row.serviceStatus === 'READY' || row.serviceStatus === 'SERVING'
}

// ---------------------------------------------------------------- 公司切换 / 初始化

async function loadOptions(): Promise<void> {
  optionsLoading.value = true
  try {
    await Promise.all([loadCanteenOptions(), loadMealPeriodOptions(), loadMenuOptions()])
  } finally {
    optionsLoading.value = false
  }
}

async function initialize(): Promise<void> {
  await loadOptions()
  await getList()
}

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  listRequestSeq += 1
  loading.value = false
  formVisible.value = false
  detailVisible.value = false
  actionVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
  formRequestSeq += 1
  formLoading.value = false
  rows.value = []
  total.value = 0
  canteenOptions.value = []
  mealPeriodOptions.value = []
  menuOptions.value = []
  query.pageNum = 1
  query.canteenId = ''
  query.mealPeriodId = ''
  query.serviceStatus = ''
  query.serviceDateFrom = ''
  query.serviceDateTo = ''
  query.keyword = ''
  if (value !== '') {
    void initialize()
  }
})

onMounted(() => {
  if (companyKey.value !== '') {
    void initialize()
  }
})
</script>

<template>
  <div class="service-plan-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="info"
      :closable="false"
      show-icon
      class="service-plan-page__alert"
      title="当前未解析到公司上下文：供餐计划必须按公司隔离维护，请先选择公司。"
    />

    <template v-else>
      <el-card shadow="never" class="service-plan-page__filter">
        <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
          <el-form-item label="所属餐厅">
            <el-select v-model="query.canteenId" clearable filterable placeholder="全部" style="width: 180px" @change="handleQueryCanteenChange">
              <el-option v-for="item in canteenOptions" :key="item.id" :label="`${item.canteenName}（${item.canteenCode}）`" :value="item.id" />
            </el-select>
          </el-form-item>
          <el-form-item label="餐次">
            <el-select v-model="query.mealPeriodId" clearable filterable placeholder="全部" style="width: 150px">
              <el-option v-for="item in queryMealPeriodOptions" :key="item.id" :label="`${item.mealName}（${item.mealCode}）`" :value="item.id" />
            </el-select>
          </el-form-item>
          <el-form-item label="状态">
            <el-select v-model="query.serviceStatus" clearable placeholder="全部" style="width: 115px">
              <el-option v-for="item in SERVICE_PLAN_STATUS_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="供餐日期起">
            <el-date-picker v-model="query.serviceDateFrom" type="date" value-format="YYYY-MM-DD" placeholder="开始日期" style="width: 145px" />
          </el-form-item>
          <el-form-item label="止">
            <el-date-picker v-model="query.serviceDateTo" type="date" value-format="YYYY-MM-DD" placeholder="结束日期" style="width: 145px" />
          </el-form-item>
          <el-form-item label="关键字">
            <el-input v-model="query.keyword" clearable maxlength="128" placeholder="计划编号/名称" style="width: 170px" @keyup.enter="handleQuery" />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" :loading="loading" @click="handleQuery">查询</el-button>
            <el-button @click="resetQuery">重置</el-button>
          </el-form-item>
        </el-form>
      </el-card>

      <el-card shadow="never">
        <template #header>
          <div class="service-plan-page__toolbar">
            <span class="service-plan-page__title">供餐计划</span>
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">新增供餐计划</el-button>
          </div>
        </template>

        <el-table v-loading="loading || optionsLoading" :data="rows" border stripe row-key="id" empty-text="暂无供餐计划数据">
          <el-table-column label="计划编号" prop="planNo" min-width="150" show-overflow-tooltip />
          <el-table-column label="计划名称" prop="planName" min-width="150" show-overflow-tooltip />
          <el-table-column label="所属餐厅" min-width="160" show-overflow-tooltip>
            <template #default="{ row }">{{ canteenLabel(row.canteenId) }}</template>
          </el-table-column>
          <el-table-column label="供餐日期" prop="serviceDate" width="110" align="center" />
          <el-table-column label="餐次" min-width="120" show-overflow-tooltip>
            <template #default="{ row }">{{ mealPeriodLabel(row.mealPeriodId) }}</template>
          </el-table-column>
          <el-table-column label="关联菜单" min-width="150" show-overflow-tooltip>
            <template #default="{ row }">{{ menuLabel(row.menuId) }}</template>
          </el-table-column>
          <el-table-column label="预计人数" width="90" align="right">
            <template #default="{ row }">{{ row.expectedPeople ?? '—' }}</template>
          </el-table-column>
          <el-table-column label="计划份数" width="95" align="right">
            <template #default="{ row }">{{ row.plannedPortions ?? '—' }}</template>
          </el-table-column>
          <el-table-column label="实际份数" width="95" align="right">
            <template #default="{ row }">{{ row.actualPortions ?? '—' }}</template>
          </el-table-column>
          <el-table-column label="状态" width="85" align="center">
            <template #default="{ row }">
              <el-tag :type="servicePlanStatusTagType(row.serviceStatus)" size="small">{{ servicePlanStatusLabel(row.serviceStatus) }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="确认时间" width="165">
            <template #default="{ row }">{{ formatDateTime(row.confirmedAt) }}</template>
          </el-table-column>
          <el-table-column label="完成时间" width="165">
            <template #default="{ row }">{{ formatDateTime(row.completedAt) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="330" fixed="right">
            <template #default="{ row }">
              <el-button v-if="hasPermission(PERM.query)" link type="primary" size="small" @click="openDetail(row)">详情</el-button>
              <el-button
                v-if="hasPermission(PERM.edit)"
                link
                type="primary"
                size="small"
                :disabled="row.serviceStatus !== 'PLANNED'"
                @click="openEdit(row)"
              >编辑</el-button>
              <el-button
                v-if="hasPermission(PERM.ready) && row.serviceStatus === 'PLANNED'"
                link
                type="success"
                size="small"
                @click="openAction(row, 'ready')"
              >确认就绪</el-button>
              <el-button
                v-if="hasPermission(PERM.serve) && row.serviceStatus === 'READY'"
                link
                type="success"
                size="small"
                @click="openAction(row, 'serve')"
              >开始供餐</el-button>
              <el-button
                v-if="hasPermission(PERM.complete) && row.serviceStatus === 'SERVING'"
                link
                type="success"
                size="small"
                @click="openAction(row, 'complete')"
              >完成供餐</el-button>
              <el-button
                v-if="hasPermission(PERM.cancel) && canCancelPlan(row)"
                link
                type="danger"
                size="small"
                @click="openAction(row, 'cancel')"
              >取消</el-button>
            </template>
          </el-table-column>
        </el-table>

        <el-pagination
          class="service-plan-page__pagination"
          :current-page="query.pageNum"
          :page-size="query.pageSize"
          :total="total"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next, jumper"
          @size-change="handleSizeChange"
          @current-change="handlePageChange"
        />
      </el-card>
    </template>

    <el-drawer v-model="formVisible" :title="formTitle" size="660px" append-to-body :close-on-click-modal="false" @closed="handleFormClosed">
      <div v-loading="formLoading">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="service-plan-page__form-alert"
          title="新增仅可选启用状态餐厅；仅待供餐计划可修改且所属餐厅不可变；餐次须属于所选餐厅；关联菜单仅可选同餐厅已发布菜单；同餐厅同日期同餐次唯一。"
        />
        <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
          <el-form-item label="所属餐厅" prop="canteenId">
            <el-select
              v-model="form.canteenId"
              :disabled="isEdit"
              filterable
              :loading="optionsLoading"
              placeholder="请选择餐厅（仅启用中）"
              style="width: 100%"
              @change="handleFormCanteenChange"
            >
              <el-option
                v-for="item in formCanteenOptions"
                :key="item.id"
                :label="`${item.canteenName}（${item.canteenCode}）${item.status === 'ACTIVE' ? '' : '（非启用）'}`"
                :value="item.id"
              />
            </el-select>
            <p v-if="isEdit" class="service-plan-page__hint">供餐计划所属餐厅不允许修改。</p>
          </el-form-item>
          <el-form-item label="计划名称" prop="planName">
            <el-input v-model="form.planName" maxlength="128" placeholder="请输入计划名称" />
          </el-form-item>
          <el-form-item label="供餐日期" prop="serviceDate">
            <el-date-picker v-model="form.serviceDate" type="date" value-format="YYYY-MM-DD" placeholder="请选择" style="width: 220px" />
          </el-form-item>
          <el-form-item label="餐次" prop="mealPeriodId">
            <el-select v-model="form.mealPeriodId" filterable placeholder="请选择餐次（须属于所选餐厅）" style="width: 100%">
              <el-option v-for="item in formMealPeriodOptions" :key="item.id" :label="`${item.mealName}（${item.mealCode}）`" :value="item.id" />
            </el-select>
          </el-form-item>
          <el-form-item label="关联菜单">
            <el-select v-model="form.menuId" clearable filterable placeholder="选填，仅同餐厅已发布菜单" style="width: 100%">
              <el-option
                v-for="item in formMenuOptions"
                :key="item.id"
                :label="`${item.menuName}（${item.menuCode}）${item.status === 'PUBLISHED' ? '' : '（非已发布）'}`"
                :value="item.id"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="预计就餐人数">
            <el-input-number v-model="form.expectedPeople" :min="0" :precision="0" controls-position="right" style="width: 200px" />
            <p class="service-plan-page__hint">非负整数，选填。</p>
          </el-form-item>
          <el-form-item label="计划供餐份数">
            <el-input-number v-model="form.plannedPortions" :min="0" controls-position="right" style="width: 200px" />
            <p class="service-plan-page__hint">非负数值，选填。</p>
          </el-form-item>
          <el-form-item label="实际供餐份数">
            <el-input v-if="isEdit" :model-value="formActualPortions" disabled />
            <span v-else class="service-plan-page__readonly">0（由完成供餐时维护）</span>
            <p class="service-plan-page__hint">新增/编辑不可录入实际供餐份数，请在「完成供餐」时补录。</p>
          </el-form-item>
          <el-form-item v-if="!isEdit" label="计划状态">
            <el-tag type="info" size="small">待供餐</el-tag>
            <p class="service-plan-page__hint">新建供餐计划固定为待供餐（PLANNED）。</p>
          </el-form-item>
          <el-form-item v-else label="当前状态">
            <el-tag :type="servicePlanStatusTagType(originalStatus)" size="small">{{ servicePlanStatusLabel(originalStatus) }}</el-tag>
          </el-form-item>
          <el-form-item label="备注" prop="remark">
            <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="1000" show-word-limit placeholder="选填" />
          </el-form-item>
          <el-form-item label="变更原因" prop="changeReason">
            <el-input v-model="form.changeReason" type="textarea" :rows="2" maxlength="1000" show-word-limit placeholder="选填" />
          </el-form-item>
        </el-form>
      </div>
      <template #footer>
        <el-button @click="formVisible = false">取消</el-button>
        <el-button type="primary" :loading="formSubmitting" :disabled="formLoading" @click="submitForm">保存</el-button>
      </template>
    </el-drawer>

    <el-drawer v-model="detailVisible" title="供餐计划详情" size="640px" append-to-body @closed="handleDetailClosed">
      <div v-loading="detailLoading">
        <el-descriptions v-if="detail !== null" :column="2" border size="small">
          <el-descriptions-item label="计划编号">{{ detail.planNo || '—' }}</el-descriptions-item>
          <el-descriptions-item label="计划名称">{{ detail.planName }}</el-descriptions-item>
          <el-descriptions-item label="所属餐厅" :span="2">{{ canteenLabel(detail.canteenId) }}</el-descriptions-item>
          <el-descriptions-item label="供餐日期">{{ detail.serviceDate || '—' }}</el-descriptions-item>
          <el-descriptions-item label="餐次">{{ mealPeriodLabel(detail.mealPeriodId) }}</el-descriptions-item>
          <el-descriptions-item label="关联菜单" :span="2">{{ menuLabel(detail.menuId) }}</el-descriptions-item>
          <el-descriptions-item label="预计就餐人数">{{ detail.expectedPeople ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="servicePlanStatusTagType(detail.serviceStatus)" size="small">{{ servicePlanStatusLabel(detail.serviceStatus) }}</el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="计划供餐份数">{{ detail.plannedPortions ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="实际供餐份数">{{ detail.actualPortions ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="确认人">{{ detail.confirmedBy || '—' }}</el-descriptions-item>
          <el-descriptions-item label="确认时间">{{ formatDateTime(detail.confirmedAt) }}</el-descriptions-item>
          <el-descriptions-item label="完成时间">{{ formatDateTime(detail.completedAt) }}</el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
          <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
          <el-descriptions-item label="备注" :span="2">{{ detail.remark || '—' }}</el-descriptions-item>
        </el-descriptions>
        <el-empty v-else description="暂无详情数据" />
      </div>
    </el-drawer>

    <el-dialog v-model="actionVisible" :title="actionTitle" width="500px" append-to-body :close-on-click-modal="false" @closed="handleActionClosed">
      <el-alert type="warning" :closable="false" show-icon class="service-plan-page__form-alert" :title="actionHint" />
      <el-form label-width="110px">
        <el-form-item label="供餐计划">
          <span>{{ actionRow?.planNo ? `${actionRow.planNo} ` : '' }}{{ actionRow?.planName || '—' }}</span>
        </el-form-item>
        <el-form-item label="当前状态">
          <el-tag :type="servicePlanStatusTagType(actionRow?.serviceStatus)" size="small">{{ servicePlanStatusLabel(actionRow?.serviceStatus) }}</el-tag>
        </el-form-item>
        <el-form-item v-if="showActualPortionsInput" label="实际供餐份数">
          <el-input-number v-model="actionActualPortions" :min="0" controls-position="right" style="width: 200px" />
          <p class="service-plan-page__hint">
            选填；计划供餐份数：{{ actionRow?.plannedPortions ?? '未设置' }}；不得大于计划供餐份数。
          </p>
        </el-form-item>
        <el-form-item :label="actionReasonLabel" :required="actionReasonRequired">
          <el-input v-model="actionReason" type="textarea" :rows="3" maxlength="1000" show-word-limit :placeholder="actionReasonPlaceholder" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="actionVisible = false">取消</el-button>
        <el-button type="primary" :loading="actionSubmitting" @click="submitAction">确认{{ actionTitle }}</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
.service-plan-page__alert {
  margin-bottom: 12px;
}

.service-plan-page__filter {
  margin-bottom: 12px;
}

.service-plan-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.service-plan-page__title {
  font-size: 15px;
  font-weight: 600;
}

.service-plan-page__pagination {
  margin-top: 16px;
  justify-content: flex-end;
}

.service-plan-page__hint {
  margin: 4px 0 0;
  width: 100%;
  color: #909399;
  font-size: 12px;
  line-height: 1.4;
}

.service-plan-page__form-alert {
  margin-bottom: 16px;
}

.service-plan-page__readonly {
  color: #606266;
  font-size: 13px;
}
</style>
