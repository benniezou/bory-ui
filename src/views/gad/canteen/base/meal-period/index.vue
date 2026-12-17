<script setup name="GadCanteenMealPeriod" lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  changeMealPeriodStatus,
  createMealPeriod,
  getMealPeriod,
  listMealPeriods,
  updateMealPeriod
} from '@/api/gad/canteen/meal-period'
import { listCanteens } from '@/api/gad/canteen/canteen'
import {
  MEAL_PERIOD_STATUS_OPTIONS,
  MEAL_TYPE_OPTIONS,
  mealPeriodStatusLabel,
  mealPeriodStatusTagType,
  mealTypeLabel,
  type MealPeriodVO
} from '@/types/gad/canteen/meal-period'
import type { CanteenVO } from '@/types/gad/canteen/canteen'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-07.3 餐厅餐次定义（菜单组件 gad/canteen/base/meal-period/index）。
 *
 * - 覆盖列表/详情/新增/修改/状态变更全部端点；
 * - 所属餐厅与餐次编码不可变；供餐开始时间必须早于结束时间；
 * - 已关闭餐厅不允许维护餐次；餐次状态 ACTIVE↔INACTIVE。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:canteen:meal-period:list',
  query: 'gad:canteen:meal-period:query',
  add: 'gad:canteen:meal-period:add',
  edit: 'gad:canteen:meal-period:edit',
  status: 'gad:canteen:meal-period:status'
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
const canteenLoading = ref(false)

async function loadCanteenOptions(): Promise<void> {
  if (companyKey.value === '') return
  canteenLoading.value = true
  try {
    const result = await listCanteens({
      companyId: companyKey.value,
      pageNum: 1,
      pageSize: 200
    })
    canteenOptions.value = result.rows
  } catch {
    canteenOptions.value = []
  } finally {
    canteenLoading.value = false
  }
}

const canteenSelectOptions = computed(() =>
  canteenOptions.value.filter((item: CanteenVO) => item.status !== 'CLOSED')
)

function canteenLabel(id?: string | null): string {
  if (!id) return '—'
  const matched = canteenOptions.value.find((item: CanteenVO) => item.id === id)
  return matched ? `${matched.canteenName}（${matched.canteenCode}）` : id
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<MealPeriodVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  canteenId: '',
  mealType: '',
  status: '',
  keyword: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const seq = ++listRequestSeq
  loading.value = true
  try {
    const result = await listMealPeriods({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      canteenId: query.canteenId || undefined,
      mealType: query.mealType || undefined,
      status: query.status || undefined,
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

function resetQuery(): void {
  query.canteenId = ''
  query.mealType = ''
  query.status = ''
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

interface MealPeriodFormModel {
  canteenId: string
  mealCode: string
  mealName: string
  mealType: string
  serviceStartTime: string
  serviceEndTime: string
  bookingRequired: number
  bookingCutoffMinutes: number | undefined
  defaultPrice: number | undefined
  currencyCode: string
  status: string
  sortOrder: number | undefined
  changeReason: string
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const formLoading = ref(false)
const formSubmitting = ref(false)
const currentId = ref('')
const originalStatus = ref('')
const formRef = ref<FormInstance>()
let formRequestSeq = 0

const form = reactive<MealPeriodFormModel>({
  canteenId: '',
  mealCode: '',
  mealName: '',
  mealType: '',
  serviceStartTime: '',
  serviceEndTime: '',
  bookingRequired: 0,
  bookingCutoffMinutes: undefined,
  defaultPrice: undefined,
  currencyCode: '',
  status: 'ACTIVE',
  sortOrder: undefined,
  changeReason: ''
})

const isEdit = computed(() => formMode.value === 'edit')
const formTitle = computed(() => (isEdit.value ? '编辑餐次' : '新增餐次'))

const rules: FormRules = {
  canteenId: [{ required: true, message: '请选择所属餐厅', trigger: 'change' }],
  mealCode: [
    { required: true, message: '请输入餐次编码', trigger: 'blur' },
    { max: 32, message: '餐次编码不能超过 32 个字符', trigger: 'blur' }
  ],
  mealName: [
    { required: true, message: '请输入餐次名称', trigger: 'blur' },
    { max: 64, message: '餐次名称不能超过 64 个字符', trigger: 'blur' }
  ],
  mealType: [{ required: true, message: '请选择餐次类型', trigger: 'change' }],
  serviceStartTime: [{ required: true, message: '请选择供餐开始时间', trigger: 'change' }],
  serviceEndTime: [{ required: true, message: '请选择供餐结束时间', trigger: 'change' }],
  currencyCode: [{ max: 8, message: '币种不能超过 8 个字符', trigger: 'blur' }],
  changeReason: [{ max: 1000, message: '变更原因不能超过 1000 个字符', trigger: 'blur' }]
}

function resetForm(): void {
  Object.assign(form, {
    canteenId: '',
    mealCode: '',
    mealName: '',
    mealType: '',
    serviceStartTime: '',
    serviceEndTime: '',
    bookingRequired: 0,
    bookingCutoffMinutes: undefined,
    defaultPrice: undefined,
    currencyCode: '',
    status: 'ACTIVE',
    sortOrder: undefined,
    changeReason: ''
  })
  originalStatus.value = ''
}

async function openCreate(): Promise<void> {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增餐次权限')
    return
  }
  formMode.value = 'create'
  currentId.value = ''
  resetForm()
  form.canteenId = query.canteenId
  formVisible.value = true
  formRequestSeq += 1
  formLoading.value = false
  await loadCanteenOptions()
  await Promise.resolve()
  formRef.value?.clearValidate()
}

async function openEdit(row: MealPeriodVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑餐次权限')
    return
  }
  const canteen = canteenOptions.value.find((item: CanteenVO) => item.id === row.canteenId)
  if (canteen && canteen.status === 'CLOSED') {
    ElMessage.warning('已关闭餐厅不允许维护餐次')
    return
  }
  formMode.value = 'edit'
  currentId.value = row.id
  resetForm()
  formVisible.value = true
  const seq = ++formRequestSeq
  formLoading.value = true
  try {
    const detail = await getMealPeriod(row.id, companyKey.value)
    if (seq !== formRequestSeq) return
    Object.assign(form, {
      canteenId: detail.canteenId ?? '',
      mealCode: detail.mealCode ?? '',
      mealName: detail.mealName ?? '',
      mealType: detail.mealType ?? '',
      serviceStartTime: detail.serviceStartTime ?? '',
      serviceEndTime: detail.serviceEndTime ?? '',
      bookingRequired: detail.bookingRequired === null || detail.bookingRequired === undefined ? 0 : Number(detail.bookingRequired),
      bookingCutoffMinutes: detail.bookingCutoffMinutes === null || detail.bookingCutoffMinutes === undefined ? undefined : Number(detail.bookingCutoffMinutes),
      defaultPrice: detail.defaultPrice === null || detail.defaultPrice === undefined || detail.defaultPrice === '' ? undefined : Number(detail.defaultPrice),
      currencyCode: detail.currencyCode ?? '',
      status: detail.status ?? '',
      sortOrder: detail.sortOrder === null || detail.sortOrder === undefined ? undefined : Number(detail.sortOrder),
      changeReason: ''
    })
    originalStatus.value = detail.status ?? ''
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
  const mealCode = form.mealCode.trim()
  const mealName = form.mealName.trim()
  if (canteenId === '') {
    ElMessage.warning('请选择所属餐厅')
    return
  }
  if (mealCode === '' || mealName === '') {
    ElMessage.warning('餐次编码与餐次名称不能为空')
    return
  }
  if (form.serviceStartTime === '' || form.serviceEndTime === '') {
    ElMessage.warning('供餐开始时间与结束时间不能为空')
    return
  }
  if (form.serviceStartTime >= form.serviceEndTime) {
    ElMessage.warning('供餐开始时间必须早于结束时间')
    return
  }
  if (form.bookingCutoffMinutes !== undefined && form.bookingCutoffMinutes !== null) {
    if (!Number.isInteger(form.bookingCutoffMinutes) || form.bookingCutoffMinutes < 0) {
      ElMessage.warning('预约截止提前分钟数必须为非负整数')
      return
    }
  }
  if (form.defaultPrice !== undefined && form.defaultPrice !== null && form.defaultPrice < 0) {
    ElMessage.warning('默认餐价不能为负数')
    return
  }
  if (form.sortOrder !== undefined && form.sortOrder !== null) {
    if (!Number.isInteger(form.sortOrder) || form.sortOrder < 0) {
      ElMessage.warning('排序号必须为非负整数')
      return
    }
  }
  formSubmitting.value = true
  try {
    const payload = {
      companyId: companyKey.value,
      canteenId,
      mealCode,
      mealName,
      mealType: form.mealType,
      serviceStartTime: form.serviceStartTime,
      serviceEndTime: form.serviceEndTime,
      bookingRequired: form.bookingRequired,
      bookingCutoffMinutes: form.bookingCutoffMinutes ?? null,
      defaultPrice: form.defaultPrice ?? null,
      currencyCode: form.currencyCode,
      status: isEdit.value ? originalStatus.value : form.status,
      sortOrder: form.sortOrder ?? null,
      changeReason: form.changeReason
    }
    if (isEdit.value) {
      await updateMealPeriod(currentId.value, payload)
      ElMessage.success('餐次已更新')
    } else {
      await createMealPeriod(payload)
      ElMessage.success('餐次已创建')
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
const detail = ref<MealPeriodVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: MealPeriodVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看餐次详情的权限')
    return
  }
  detailId.value = row.id
  detail.value = null
  detailVisible.value = true
  const seq = ++detailRequestSeq
  detailLoading.value = true
  try {
    const result = await getMealPeriod(row.id, companyKey.value)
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

// ---------------------------------------------------------------- 状态变更

const statusVisible = ref(false)
const statusSubmitting = ref(false)
const statusRow = ref<MealPeriodVO | null>(null)
const statusTarget = ref('')
const statusReason = ref('')

function openStatus(row: MealPeriodVO): void {
  if (!hasPermission(PERM.status)) {
    ElMessage.warning('当前用户没有变更餐次状态的权限')
    return
  }
  statusRow.value = row
  statusTarget.value = row.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'
  statusReason.value = ''
  statusVisible.value = true
}

function handleStatusClosed(): void {
  statusSubmitting.value = false
  statusRow.value = null
  statusTarget.value = ''
  statusReason.value = ''
}

async function submitStatus(): Promise<void> {
  if (statusSubmitting.value) return
  const row = statusRow.value
  if (row === null) return
  if (statusTarget.value === '') {
    ElMessage.warning('请选择目标状态')
    return
  }
  if (statusReason.value.trim().length > 1000) {
    ElMessage.warning('变更原因不能超过 1000 个字符')
    return
  }
  statusSubmitting.value = true
  try {
    await changeMealPeriodStatus(row.id, companyKey.value, statusTarget.value, statusReason.value.trim() || undefined)
    ElMessage.success(`餐次状态已变更为${mealPeriodStatusLabel(statusTarget.value)}`)
    statusVisible.value = false
    await getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    statusSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 公司切换 / 初始化

async function initialize(): Promise<void> {
  await loadCanteenOptions()
  await getList()
}

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  listRequestSeq += 1
  loading.value = false
  formVisible.value = false
  detailVisible.value = false
  statusVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
  formRequestSeq += 1
  formLoading.value = false
  rows.value = []
  total.value = 0
  canteenOptions.value = []
  query.pageNum = 1
  query.canteenId = ''
  query.mealType = ''
  query.status = ''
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
  <div class="meal-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="info"
      :closable="false"
      show-icon
      class="meal-page__alert"
      title="当前未解析到公司上下文：餐厅餐次必须按公司隔离维护，请先选择公司。"
    />

    <template v-else>
      <el-card shadow="never" class="meal-page__filter">
        <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
          <el-form-item label="所属餐厅">
            <el-select v-model="query.canteenId" clearable filterable placeholder="全部" style="width: 190px">
              <el-option v-for="item in canteenOptions" :key="item.id" :label="`${item.canteenName}（${item.canteenCode}）`" :value="item.id" />
            </el-select>
          </el-form-item>
          <el-form-item label="餐次类型">
            <el-select v-model="query.mealType" clearable placeholder="全部" style="width: 120px">
              <el-option v-for="item in MEAL_TYPE_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="状态">
            <el-select v-model="query.status" clearable placeholder="全部" style="width: 120px">
              <el-option v-for="item in MEAL_PERIOD_STATUS_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="关键字">
            <el-input v-model="query.keyword" clearable maxlength="128" placeholder="编码/名称" style="width: 180px" @keyup.enter="handleQuery" />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" :loading="loading" @click="handleQuery">查询</el-button>
            <el-button @click="resetQuery">重置</el-button>
          </el-form-item>
        </el-form>
      </el-card>

      <el-card shadow="never">
        <template #header>
          <div class="meal-page__toolbar">
            <span class="meal-page__title">餐厅餐次定义</span>
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">新增餐次</el-button>
          </div>
        </template>

        <el-table v-loading="loading" :data="rows" border stripe row-key="id" empty-text="暂无餐次数据">
          <el-table-column label="所属餐厅" min-width="180" show-overflow-tooltip>
            <template #default="{ row }">{{ canteenLabel(row.canteenId) }}</template>
          </el-table-column>
          <el-table-column label="餐次编码" prop="mealCode" min-width="110" show-overflow-tooltip />
          <el-table-column label="餐次名称" prop="mealName" min-width="130" show-overflow-tooltip />
          <el-table-column label="餐次类型" width="90" align="center">
            <template #default="{ row }">{{ mealTypeLabel(row.mealType) }}</template>
          </el-table-column>
          <el-table-column label="供餐时段" width="170" align="center">
            <template #default="{ row }">{{ row.serviceStartTime || '—' }} ~ {{ row.serviceEndTime || '—' }}</template>
          </el-table-column>
          <el-table-column label="需预约" width="80" align="center">
            <template #default="{ row }">{{ row.bookingRequired === 1 ? '是' : '否' }}</template>
          </el-table-column>
          <el-table-column label="预约截止(分钟)" width="125" align="right">
            <template #default="{ row }">{{ row.bookingCutoffMinutes ?? '—' }}</template>
          </el-table-column>
          <el-table-column label="默认餐价" width="110" align="right">
            <template #default="{ row }">{{ row.defaultPrice ?? '—' }} {{ row.currencyCode || '' }}</template>
          </el-table-column>
          <el-table-column label="排序号" width="80" align="right">
            <template #default="{ row }">{{ row.sortOrder ?? '—' }}</template>
          </el-table-column>
          <el-table-column label="状态" width="85" align="center">
            <template #default="{ row }">
              <el-tag :type="mealPeriodStatusTagType(row.status)" size="small">{{ mealPeriodStatusLabel(row.status) }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="创建时间" width="165">
            <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="230" fixed="right">
            <template #default="{ row }">
              <el-button v-if="hasPermission(PERM.query)" link type="primary" size="small" @click="openDetail(row)">详情</el-button>
              <el-button v-if="hasPermission(PERM.edit)" link type="primary" size="small" @click="openEdit(row)">编辑</el-button>
              <el-button v-if="hasPermission(PERM.status)" link type="primary" size="small" @click="openStatus(row)">状态变更</el-button>
            </template>
          </el-table-column>
        </el-table>

        <el-pagination
          class="meal-page__pagination"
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

    <el-drawer v-model="formVisible" :title="formTitle" size="640px" append-to-body :close-on-click-modal="false" @closed="handleFormClosed">
      <div v-loading="formLoading">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="meal-page__form-alert"
          title="餐次所属餐厅与餐次编码创建后不可修改；供餐开始时间必须早于结束时间；已关闭餐厅不允许维护餐次。"
        />
        <el-form ref="formRef" :model="form" :rules="rules" label-width="130px">
          <el-form-item label="所属餐厅" prop="canteenId">
            <el-select v-model="form.canteenId" :disabled="isEdit" filterable :loading="canteenLoading" placeholder="请选择餐厅" style="width: 100%">
              <el-option v-for="item in isEdit ? canteenOptions : canteenSelectOptions" :key="item.id" :label="`${item.canteenName}（${item.canteenCode}）`" :value="item.id" />
            </el-select>
            <p v-if="isEdit" class="meal-page__hint">餐次所属餐厅不允许修改。</p>
          </el-form-item>
          <el-form-item label="餐次编码" prop="mealCode">
            <el-input v-model="form.mealCode" :disabled="isEdit" maxlength="32" placeholder="如 LUNCH" />
          </el-form-item>
          <el-form-item label="餐次名称" prop="mealName">
            <el-input v-model="form.mealName" maxlength="64" placeholder="如 午餐" />
          </el-form-item>
          <el-form-item label="餐次类型" prop="mealType">
            <el-select v-model="form.mealType" placeholder="请选择" style="width: 220px">
              <el-option v-for="item in MEAL_TYPE_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="供餐开始时间" prop="serviceStartTime">
            <el-time-picker v-model="form.serviceStartTime" value-format="HH:mm:ss" format="HH:mm:ss" placeholder="请选择" style="width: 220px" />
          </el-form-item>
          <el-form-item label="供餐结束时间" prop="serviceEndTime">
            <el-time-picker v-model="form.serviceEndTime" value-format="HH:mm:ss" format="HH:mm:ss" placeholder="请选择" style="width: 220px" />
            <p class="meal-page__hint">开始时间必须早于结束时间。</p>
          </el-form-item>
          <el-form-item label="是否需要预约">
            <el-select v-model="form.bookingRequired" style="width: 220px">
              <el-option label="否" :value="0" />
              <el-option label="是" :value="1" />
            </el-select>
          </el-form-item>
          <el-form-item label="预约截止提前分钟">
            <el-input-number v-model="form.bookingCutoffMinutes" :min="0" :precision="0" controls-position="right" style="width: 200px" />
            <p class="meal-page__hint">非负整数，缺省 0。</p>
          </el-form-item>
          <el-form-item label="默认餐价">
            <el-input-number v-model="form.defaultPrice" :min="0" :precision="2" controls-position="right" style="width: 200px" />
            <p class="meal-page__hint">非负数值，选填。</p>
          </el-form-item>
          <el-form-item label="币种" prop="currencyCode">
            <el-input v-model="form.currencyCode" maxlength="8" placeholder="如 CNY" style="width: 220px" />
          </el-form-item>
          <el-form-item label="排序号">
            <el-input-number v-model="form.sortOrder" :min="0" :precision="0" controls-position="right" style="width: 200px" />
            <p class="meal-page__hint">非负整数，缺省 0。</p>
          </el-form-item>
          <el-form-item v-if="!isEdit" label="初始状态">
            <el-select v-model="form.status" style="width: 220px">
              <el-option v-for="item in MEAL_PERIOD_STATUS_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item v-else label="当前状态">
            <el-tag :type="mealPeriodStatusTagType(originalStatus)" size="small">{{ mealPeriodStatusLabel(originalStatus) }}</el-tag>
            <p class="meal-page__hint">状态请通过「状态变更」维护。</p>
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

    <el-drawer v-model="detailVisible" title="餐次详情" size="600px" append-to-body @closed="handleDetailClosed">
      <div v-loading="detailLoading">
        <el-descriptions v-if="detail !== null" :column="2" border size="small">
          <el-descriptions-item label="所属餐厅" :span="2">{{ canteenLabel(detail.canteenId) }}</el-descriptions-item>
          <el-descriptions-item label="餐次编码">{{ detail.mealCode }}</el-descriptions-item>
          <el-descriptions-item label="餐次名称">{{ detail.mealName }}</el-descriptions-item>
          <el-descriptions-item label="餐次类型">{{ mealTypeLabel(detail.mealType) }}</el-descriptions-item>
          <el-descriptions-item label="供餐时段">{{ detail.serviceStartTime || '—' }} ~ {{ detail.serviceEndTime || '—' }}</el-descriptions-item>
          <el-descriptions-item label="是否需要预约">{{ detail.bookingRequired === 1 ? '是' : '否' }}</el-descriptions-item>
          <el-descriptions-item label="预约截止提前分钟">{{ detail.bookingCutoffMinutes ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="默认餐价">{{ detail.defaultPrice ?? '—' }} {{ detail.currencyCode || '' }}</el-descriptions-item>
          <el-descriptions-item label="币种">{{ detail.currencyCode || '—' }}</el-descriptions-item>
          <el-descriptions-item label="排序号">{{ detail.sortOrder ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="mealPeriodStatusTagType(detail.status)" size="small">{{ mealPeriodStatusLabel(detail.status) }}</el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
          <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
        </el-descriptions>
        <el-empty v-else description="暂无详情数据" />
      </div>
    </el-drawer>

    <el-dialog v-model="statusVisible" title="餐次状态变更" width="460px" append-to-body :close-on-click-modal="false" @closed="handleStatusClosed">
      <el-form label-width="100px">
        <el-form-item label="餐次">
          <span>{{ statusRow?.mealName || statusRow?.mealCode || '—' }}</span>
        </el-form-item>
        <el-form-item label="当前状态">
          <el-tag :type="mealPeriodStatusTagType(statusRow?.status)" size="small">{{ mealPeriodStatusLabel(statusRow?.status) }}</el-tag>
        </el-form-item>
        <el-form-item label="目标状态" required>
          <el-select v-model="statusTarget" style="width: 100%">
            <el-option v-for="item in MEAL_PERIOD_STATUS_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="变更原因">
          <el-input v-model="statusReason" type="textarea" :rows="3" maxlength="1000" show-word-limit placeholder="选填，默认“状态变更”" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="statusVisible = false">取消</el-button>
        <el-button type="primary" :loading="statusSubmitting" @click="submitStatus">确认变更</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
.meal-page__alert {
  margin-bottom: 12px;
}

.meal-page__filter {
  margin-bottom: 12px;
}

.meal-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.meal-page__title {
  font-size: 15px;
  font-weight: 600;
}

.meal-page__pagination {
  margin-top: 16px;
  justify-content: flex-end;
}

.meal-page__hint {
  margin: 4px 0 0;
  width: 100%;
  color: #909399;
  font-size: 12px;
  line-height: 1.4;
}

.meal-page__form-alert {
  margin-bottom: 16px;
}
</style>
