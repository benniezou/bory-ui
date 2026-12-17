<script setup name="GadCanteenMealRecord" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  createCanteenMealRecord,
  getCanteenMealRecord,
  listCanteenMealRecords,
  updateCanteenMealRecord,
  voidCanteenMealRecord
} from '@/api/gad/canteen/meal/meal-record'
import {
  CANTEEN_DINER_TYPE_OPTIONS,
  CANTEEN_EXTERNAL_REQUIRED_SOURCES,
  CANTEEN_MEAL_METHOD_OPTIONS,
  CANTEEN_MEAL_RECORD_STATUS_OPTIONS,
  CANTEEN_PAYMENT_METHOD_OPTIONS,
  CANTEEN_RECORD_SOURCE_OPTIONS,
  dinerTypeLabel,
  mealMethodLabel,
  mealRecordStatusLabel,
  mealRecordStatusTagType,
  paymentMethodLabel,
  recordSourceLabel,
  type CanteenDinerType,
  type CanteenMealMethod,
  type CanteenMealRecordVO,
  type CanteenPaymentMethod,
  type CanteenRecordSource
} from '@/types/gad/canteen/meal/meal-record'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-07 员工餐厅就餐记录页（菜单组件 gad/canteen/meal/meal-record/index）。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:canteen:meal-record:list',
  query: 'gad:canteen:meal-record:query',
  add: 'gad:canteen:meal-record:add',
  edit: 'gad:canteen:meal-record:edit',
  void: 'gad:canteen:meal-record:void'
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

function isNumericId(value: string): boolean {
  return /^\d+$/.test(value)
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<CanteenMealRecordVO[]>([])
const total = ref(0)
const mealAtRange = ref<string[] | null>([])

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  canteenId: '',
  mealPeriodId: '',
  employeeId: '',
  dinerType: '',
  recordSource: '',
  recordStatus: '',
  externalRecordNo: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const canteenId = query.canteenId.trim()
  if (canteenId !== '' && !isNumericId(canteenId)) {
    ElMessage.warning('餐厅ID必须为数字')
    return
  }
  const mealPeriodId = query.mealPeriodId.trim()
  if (mealPeriodId !== '' && !isNumericId(mealPeriodId)) {
    ElMessage.warning('餐次ID必须为数字')
    return
  }
  const employeeId = query.employeeId.trim()
  if (employeeId !== '' && !isNumericId(employeeId)) {
    ElMessage.warning('员工ID必须为数字')
    return
  }
  const range = mealAtRange.value ?? []
  const mealAtFrom = range.length === 2 ? range[0] : undefined
  const mealAtTo = range.length === 2 ? range[1] : undefined
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listCanteenMealRecords({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      keyword: query.keyword.trim() || undefined,
      canteenId: canteenId || undefined,
      mealPeriodId: mealPeriodId || undefined,
      employeeId: employeeId || undefined,
      dinerType: query.dinerType || undefined,
      recordSource: query.recordSource || undefined,
      recordStatus: query.recordStatus || undefined,
      externalRecordNo: query.externalRecordNo.trim() || undefined,
      mealAtFrom,
      mealAtTo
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
  query.keyword = ''
  query.canteenId = ''
  query.mealPeriodId = ''
  query.employeeId = ''
  query.dinerType = ''
  query.recordSource = ''
  query.recordStatus = ''
  query.externalRecordNo = ''
  mealAtRange.value = []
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

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<CanteenMealRecordVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getCanteenMealRecord(detailId.value, companyKey.value)
    if (seq !== detailRequestSeq) return
    detail.value = result
  } catch (error) {
    if (seq !== detailRequestSeq) return
    detail.value = null
    ElMessage.error(errorMessage(error))
    detailVisible.value = false
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

async function openDetail(row: CanteenMealRecordVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看就餐记录详情的权限')
    return
  }
  detailId.value = row.id
  detail.value = null
  detailVisible.value = true
  await loadDetail()
}

function handleDetailVisibleChange(value: boolean): void {
  detailVisible.value = value
  if (!value) {
    detailRequestSeq += 1
    detailLoading.value = false
    detail.value = null
  }
}

// ---------------------------------------------------------------- 新建

interface RecordCreateFormModel {
  canteenId: string
  servicePlanId: string
  mealPeriodId: string
  employeeId: string
  employeeName: string
  departmentId: string
  dinerType: CanteenDinerType
  mealMethod: CanteenMealMethod
  mealAt: string
  quantity: number | undefined
  grossAmount: number | undefined
  currencyCode: string
  paymentMethod: CanteenPaymentMethod | ''
  externalRecordNo: string
  recordSource: CanteenRecordSource
  remark: string
  changeReason: string
}

const createVisible = ref(false)
const createSubmitting = ref(false)
const createFormRef = ref<FormInstance>()

const createForm = reactive<RecordCreateFormModel>({
  canteenId: '',
  servicePlanId: '',
  mealPeriodId: '',
  employeeId: '',
  employeeName: '',
  departmentId: '',
  dinerType: 'EMPLOYEE',
  mealMethod: 'DINE_IN',
  mealAt: '',
  quantity: undefined,
  grossAmount: undefined,
  currencyCode: 'CNY',
  paymentMethod: '',
  externalRecordNo: '',
  recordSource: 'MANUAL',
  remark: '',
  changeReason: ''
})

const createRules = reactive<FormRules>({
  canteenId: [
    { required: true, message: '请输入餐厅ID', trigger: 'blur' },
    {
      validator: (_rule, value, callback) => {
        if (value !== undefined && value !== null && !isNumericId(String(value).trim())) {
          callback(new Error('餐厅ID必须为数字'))
          return
        }
        callback()
      },
      trigger: 'blur'
    }
  ],
  servicePlanId: [
    {
      validator: (_rule, value, callback) => {
        const text = String(value ?? '').trim()
        if (text !== '' && !isNumericId(text)) {
          callback(new Error('供餐计划ID必须为数字'))
          return
        }
        callback()
      },
      trigger: 'blur'
    }
  ],
  mealPeriodId: [
    { required: true, message: '请输入餐次ID', trigger: 'blur' },
    {
      validator: (_rule, value, callback) => {
        if (value !== undefined && value !== null && !isNumericId(String(value).trim())) {
          callback(new Error('餐次ID必须为数字'))
          return
        }
        callback()
      },
      trigger: 'blur'
    }
  ],
  employeeId: [
    {
      validator: (_rule, value, callback) => {
        const text = String(value ?? '').trim()
        if (text !== '' && !isNumericId(text)) {
          callback(new Error('员工ID必须为数字'))
          return
        }
        callback()
      },
      trigger: 'blur'
    }
  ],
  employeeName: [{ max: 128, message: '员工姓名长度不能超过 128 个字符', trigger: 'blur' }],
  departmentId: [
    {
      validator: (_rule, value, callback) => {
        const text = String(value ?? '').trim()
        if (text !== '' && !isNumericId(text)) {
          callback(new Error('部门ID必须为数字'))
          return
        }
        callback()
      },
      trigger: 'blur'
    }
  ],
  mealAt: [{ required: true, message: '请选择就餐时间', trigger: 'change' }],
  quantity: [
    { required: true, message: '请输入就餐份数', trigger: 'change' },
    {
      validator: (_rule, value, callback) => {
        if (value === undefined || value === null) {
          callback(new Error('请输入就餐份数'))
          return
        }
        if (Number(value) <= 0) {
          callback(new Error('就餐份数必须大于 0'))
          return
        }
        callback()
      },
      trigger: 'change'
    }
  ],
  grossAmount: [
    { required: true, message: '请输入原始金额', trigger: 'change' },
    {
      validator: (_rule, value, callback) => {
        if (value === undefined || value === null) {
          callback(new Error('请输入原始金额'))
          return
        }
        if (Number(value) < 0) {
          callback(new Error('原始金额不能为负数'))
          return
        }
        callback()
      },
      trigger: 'change'
    }
  ],
  currencyCode: [
    { required: true, message: '请输入币种', trigger: 'blur' },
    { max: 8, message: '币种长度不能超过 8 个字符', trigger: 'blur' }
  ],
  externalRecordNo: [
    { max: 128, message: '外部消费流水号长度不能超过 128 个字符', trigger: 'blur' },
    {
      validator: (_rule, value, callback) => {
        const source = createForm.recordSource
        const text = String(value ?? '').trim()
        if (CANTEEN_EXTERNAL_REQUIRED_SOURCES.includes(source) && text === '') {
          callback(new Error('设备采集/批量导入/接口接入来源必须填写外部消费流水号'))
          return
        }
        callback()
      },
      trigger: 'blur'
    }
  ]
})

function resetCreateForm(): void {
  createForm.canteenId = ''
  createForm.servicePlanId = ''
  createForm.mealPeriodId = ''
  createForm.employeeId = ''
  createForm.employeeName = ''
  createForm.departmentId = ''
  createForm.dinerType = 'EMPLOYEE'
  createForm.mealMethod = 'DINE_IN'
  createForm.mealAt = ''
  createForm.quantity = undefined
  createForm.grossAmount = undefined
  createForm.currencyCode = 'CNY'
  createForm.paymentMethod = ''
  createForm.externalRecordNo = ''
  createForm.recordSource = 'MANUAL'
  createForm.remark = ''
  createForm.changeReason = ''
  createFormRef.value?.clearValidate()
}

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增就餐记录权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法新增就餐记录')
    return
  }
  resetCreateForm()
  createVisible.value = true
}

async function submitCreate(): Promise<void> {
  if (!createFormRef.value) return
  const valid = await createFormRef.value.validate().catch(() => false)
  if (!valid) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法新增就餐记录')
    return
  }
  if (createForm.quantity === undefined || createForm.grossAmount === undefined) return
  createSubmitting.value = true
  try {
    await createCanteenMealRecord({
      companyId: companyKey.value,
      canteenId: createForm.canteenId.trim(),
      servicePlanId: createForm.servicePlanId.trim() || null,
      mealPeriodId: createForm.mealPeriodId.trim(),
      employeeId: createForm.employeeId.trim() || null,
      employeeName: createForm.employeeName.trim() || null,
      departmentId: createForm.departmentId.trim() || null,
      dinerType: createForm.dinerType,
      mealMethod: createForm.mealMethod,
      mealAt: createForm.mealAt,
      quantity: Number(createForm.quantity),
      grossAmount: Number(createForm.grossAmount),
      currencyCode: createForm.currencyCode.trim(),
      paymentMethod: createForm.paymentMethod || null,
      externalRecordNo: createForm.externalRecordNo.trim() || null,
      recordSource: createForm.recordSource,
      remark: createForm.remark.trim() || null,
      changeReason: createForm.changeReason.trim() || null
    })
    ElMessage.success('就餐记录已创建，补贴金额与应付金额已按补贴标准计算')
    createVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    createSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 编辑（仅非消费信息）

interface RecordEditFormModel {
  mealRecordNo: string
  mealMethod: CanteenMealMethod | ''
  paymentMethod: CanteenPaymentMethod | ''
  employeeName: string
  departmentId: string
  remark: string
  changeReason: string
}

const editVisible = ref(false)
const editLoading = ref(false)
const editSubmitting = ref(false)
const editId = ref('')
const editFormRef = ref<FormInstance>()

const editForm = reactive<RecordEditFormModel>({
  mealRecordNo: '',
  mealMethod: '',
  paymentMethod: '',
  employeeName: '',
  departmentId: '',
  remark: '',
  changeReason: ''
})

const editRules = reactive<FormRules>({
  employeeName: [{ max: 128, message: '员工姓名长度不能超过 128 个字符', trigger: 'blur' }],
  departmentId: [
    {
      validator: (_rule, value, callback) => {
        const text = String(value ?? '').trim()
        if (text !== '' && !isNumericId(text)) {
          callback(new Error('部门ID必须为数字'))
          return
        }
        callback()
      },
      trigger: 'blur'
    }
  ],
  remark: [{ max: 1000, message: '备注长度不能超过 1000 个字符', trigger: 'blur' }]
})

function applyEditDetail(data: CanteenMealRecordVO): void {
  editForm.mealRecordNo = data.mealRecordNo ?? ''
  editForm.mealMethod = (data.mealMethod as CanteenMealMethod) || ''
  editForm.paymentMethod = (data.paymentMethod as CanteenPaymentMethod) || ''
  editForm.employeeName = data.employeeName ?? ''
  editForm.departmentId = data.departmentId ?? ''
  editForm.remark = data.remark ?? ''
  editForm.changeReason = ''
  editFormRef.value?.clearValidate()
}

async function openEdit(row: CanteenMealRecordVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑就餐记录权限')
    return
  }
  if (row.recordStatus !== 'NORMAL') {
    ElMessage.warning('仅正常状态就餐记录允许修改')
    return
  }
  editId.value = row.id
  editForm.mealRecordNo = row.mealRecordNo ?? ''
  editForm.mealMethod = (row.mealMethod as CanteenMealMethod) || ''
  editForm.paymentMethod = (row.paymentMethod as CanteenPaymentMethod) || ''
  editForm.employeeName = row.employeeName ?? ''
  editForm.departmentId = row.departmentId ?? ''
  editForm.remark = row.remark ?? ''
  editForm.changeReason = ''
  editVisible.value = true
  editLoading.value = true
  try {
    const result = await getCanteenMealRecord(row.id, companyKey.value)
    if (editId.value === row.id) {
      applyEditDetail(result)
    }
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    editLoading.value = false
  }
}

async function submitEdit(): Promise<void> {
  if (!editFormRef.value) return
  const valid = await editFormRef.value.validate().catch(() => false)
  if (!valid) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法修改就餐记录')
    return
  }
  editSubmitting.value = true
  try {
    await updateCanteenMealRecord(editId.value, {
      companyId: companyKey.value,
      mealMethod: editForm.mealMethod || null,
      paymentMethod: editForm.paymentMethod || null,
      employeeName: editForm.employeeName.trim(),
      departmentId: editForm.departmentId.trim() || null,
      remark: editForm.remark.trim(),
      changeReason: editForm.changeReason.trim() || null
    })
    ElMessage.success('就餐记录已更新')
    editVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    editSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 作废

const voidVisible = ref(false)
const voidSubmitting = ref(false)
const voidRow = ref<CanteenMealRecordVO | null>(null)
const voidReason = ref('')

function openVoid(row: CanteenMealRecordVO): void {
  if (!hasPermission(PERM.void)) {
    ElMessage.warning('当前用户没有作废就餐记录权限')
    return
  }
  if (row.recordStatus !== 'NORMAL') {
    ElMessage.warning('仅正常状态就餐记录允许作废')
    return
  }
  voidRow.value = row
  voidReason.value = ''
  voidVisible.value = true
}

async function submitVoid(): Promise<void> {
  if (!voidRow.value) return
  const reason = voidReason.value.trim()
  if (reason === '') {
    ElMessage.warning('请填写作废原因')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法作废就餐记录')
    return
  }
  voidSubmitting.value = true
  try {
    await voidCanteenMealRecord(voidRow.value.id, {
      companyId: companyKey.value,
      reason
    })
    ElMessage.success('就餐记录已作废')
    voidVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    voidSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  createVisible.value = false
  editVisible.value = false
  voidVisible.value = false
  detailVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
  rows.value = []
  total.value = 0
  query.pageNum = 1
  editId.value = ''
  if (value !== '') {
    void getList()
  }
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="canteen-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="canteen-page__alert"
      title="当前未解析到公司上下文，无法查询就餐记录，请先选择公司。"
    />

    <el-card shadow="never" class="canteen-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="80"
            placeholder="记录编号等"
            style="width: 150px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="餐厅ID">
          <el-input
            v-model="query.canteenId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 120px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="餐次ID">
          <el-input
            v-model="query.mealPeriodId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 120px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="员工ID">
          <el-input
            v-model="query.employeeId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 120px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="就餐人类型">
          <el-select v-model="query.dinerType" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in CANTEEN_DINER_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="来源">
          <el-select v-model="query.recordSource" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in CANTEEN_RECORD_SOURCE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.recordStatus" clearable placeholder="全部" style="width: 110px">
            <el-option
              v-for="item in CANTEEN_MEAL_RECORD_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="外部流水号">
          <el-input
            v-model="query.externalRecordNo"
            clearable
            maxlength="128"
            placeholder="外部消费流水号"
            style="width: 150px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="就餐时间">
          <el-date-picker
            v-model="mealAtRange"
            type="datetimerange"
            value-format="YYYY-MM-DD HH:mm:ss"
            start-placeholder="开始时间"
            end-placeholder="结束时间"
            style="width: 340px"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" @click="handleQuery">查询</el-button>
          <el-button @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never">
      <template #header>
        <div class="canteen-page__toolbar">
          <span class="canteen-page__title">就餐记录</span>
          <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
            新增就餐记录
          </el-button>
        </div>
      </template>

      <el-table v-loading="loading" :data="rows" border stripe row-key="id" empty-text="暂无就餐记录">
        <el-table-column label="记录编号" prop="mealRecordNo" min-width="160" show-overflow-tooltip />
        <el-table-column label="餐厅ID" prop="canteenId" width="90" show-overflow-tooltip />
        <el-table-column label="餐次ID" prop="mealPeriodId" width="90" show-overflow-tooltip />
        <el-table-column label="员工姓名" min-width="100" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.employeeName || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="就餐人类型" width="100" align="center">
          <template #default="{ row }">
            {{ dinerTypeLabel(row.dinerType) }}
          </template>
        </el-table-column>
        <el-table-column label="就餐时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.mealAt) }}
          </template>
        </el-table-column>
        <el-table-column label="份数" width="80" align="right">
          <template #default="{ row }">
            {{ row.quantity ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="原始金额" width="100" align="right">
          <template #default="{ row }">
            {{ row.grossAmount ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="补贴金额" width="100" align="right">
          <template #default="{ row }">
            {{ row.subsidyAmount ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="应付金额" width="100" align="right">
          <template #default="{ row }">
            {{ row.payableAmount ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="币种" width="70" align="center">
          <template #default="{ row }">
            {{ row.currencyCode || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="来源" width="100" align="center">
          <template #default="{ row }">
            {{ recordSourceLabel(row.recordSource) }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="mealRecordStatusTagType(row.recordStatus)" size="small">
              {{ mealRecordStatusLabel(row.recordStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="记录时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.recordedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="200" fixed="right">
          <template #default="{ row }">
            <el-button
              v-if="hasPermission(PERM.query)"
              link
              type="primary"
              size="small"
              @click="openDetail(row)"
            >
              查看
            </el-button>
            <el-button
              v-if="hasPermission(PERM.edit) && row.recordStatus === 'NORMAL'"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.void) && row.recordStatus === 'NORMAL'"
              link
              type="danger"
              size="small"
              @click="openVoid(row)"
            >
              作废
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="canteen-page__pagination">
        <el-pagination
          :current-page="query.pageNum"
          :page-size="query.pageSize"
          :total="total"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next, jumper"
          @size-change="handleSizeChange"
          @current-change="handlePageChange"
        />
      </div>
    </el-card>

    <el-dialog
      v-model="createVisible"
      title="新增就餐记录"
      width="780px"
      :close-on-click-modal="false"
      destroy-on-close
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="canteen-page__dialog-alert"
        title="就餐记录编号由系统生成；补贴金额与应付金额由系统按补贴标准自动计算。"
      />
      <el-form ref="createFormRef" :model="createForm" :rules="createRules" label-width="110px">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="餐厅ID" prop="canteenId">
              <el-input v-model="createForm.canteenId" maxlength="19" placeholder="数字ID" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="餐次ID" prop="mealPeriodId">
              <el-input v-model="createForm.mealPeriodId" maxlength="19" placeholder="数字ID" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="供餐计划ID" prop="servicePlanId">
              <el-input v-model="createForm.servicePlanId" maxlength="19" placeholder="选填，数字ID" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="就餐时间" prop="mealAt">
              <el-date-picker
                v-model="createForm.mealAt"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                placeholder="就餐时间"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="就餐份数" prop="quantity">
              <el-input-number
                v-model="createForm.quantity"
                :min="0"
                :precision="4"
                :controls="false"
                placeholder="大于 0"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="原始金额" prop="grossAmount">
              <el-input-number
                v-model="createForm.grossAmount"
                :min="0"
                :precision="2"
                :controls="false"
                placeholder="必填"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="币种" prop="currencyCode">
              <el-input v-model="createForm.currencyCode" maxlength="8" placeholder="如 CNY" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="员工ID">
              <el-input v-model="createForm.employeeId" maxlength="19" placeholder="选填，数字ID" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="员工姓名" prop="employeeName">
              <el-input v-model="createForm.employeeName" maxlength="128" placeholder="选填" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="部门ID" prop="departmentId">
              <el-input v-model="createForm.departmentId" maxlength="19" placeholder="选填，数字ID" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="就餐人类型">
              <el-select v-model="createForm.dinerType" style="width: 100%">
                <el-option
                  v-for="item in CANTEEN_DINER_TYPE_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="就餐方式">
              <el-select v-model="createForm.mealMethod" style="width: 100%">
                <el-option
                  v-for="item in CANTEEN_MEAL_METHOD_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="支付方式">
              <el-select v-model="createForm.paymentMethod" clearable placeholder="选填" style="width: 100%">
                <el-option
                  v-for="item in CANTEEN_PAYMENT_METHOD_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="记录来源">
              <el-select v-model="createForm.recordSource" style="width: 100%">
                <el-option
                  v-for="item in CANTEEN_RECORD_SOURCE_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="外部流水号" prop="externalRecordNo">
              <el-input
                v-model="createForm.externalRecordNo"
                maxlength="128"
                placeholder="设备/导入/接口来源必填"
              />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="备注">
              <el-input
                v-model="createForm.remark"
                type="textarea"
                :rows="2"
                maxlength="1000"
                show-word-limit
                placeholder="选填"
              />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="变更原因">
              <el-input
                v-model="createForm.changeReason"
                type="textarea"
                :rows="2"
                maxlength="1000"
                show-word-limit
                placeholder="选填"
              />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">取消</el-button>
        <el-button type="primary" :loading="createSubmitting" @click="submitCreate">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="editVisible"
      title="编辑就餐记录（非消费信息）"
      width="620px"
      :close-on-click-modal="false"
      destroy-on-close
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="canteen-page__dialog-alert"
        title="仅允许修改就餐方式、支付方式、员工姓名、部门与备注；消费信息不可修改。"
      />
      <el-form ref="editFormRef" v-loading="editLoading" :model="editForm" :rules="editRules" label-width="100px">
        <el-form-item label="记录编号">
          <el-input :model-value="editForm.mealRecordNo" disabled />
        </el-form-item>
        <el-form-item label="就餐方式">
          <el-select v-model="editForm.mealMethod" style="width: 100%">
            <el-option
              v-for="item in CANTEEN_MEAL_METHOD_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="支付方式">
          <el-select v-model="editForm.paymentMethod" clearable placeholder="选填" style="width: 100%">
            <el-option
              v-for="item in CANTEEN_PAYMENT_METHOD_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="员工姓名" prop="employeeName">
          <el-input v-model="editForm.employeeName" maxlength="128" placeholder="员工姓名" />
        </el-form-item>
        <el-form-item label="部门ID" prop="departmentId">
          <el-input
            v-model="editForm.departmentId"
            maxlength="19"
            placeholder="数字ID，留空表示不修改"
          />
        </el-form-item>
        <el-form-item label="备注" prop="remark">
          <el-input
            v-model="editForm.remark"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="备注"
          />
        </el-form-item>
        <el-form-item label="变更原因">
          <el-input
            v-model="editForm.changeReason"
            type="textarea"
            :rows="2"
            maxlength="1000"
            show-word-limit
            placeholder="选填"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editVisible = false">取消</el-button>
        <el-button type="primary" :loading="editSubmitting" @click="submitEdit">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="voidVisible" title="作废就餐记录" width="480px" destroy-on-close>
      <el-alert
        type="warning"
        :closable="false"
        show-icon
        class="canteen-page__dialog-alert"
        title="作废后记录状态变为已作废（终态），不可恢复；已冲销记录不允许作废。"
      />
      <el-form label-width="90px">
        <el-form-item label="记录编号">
          {{ voidRow?.mealRecordNo || '—' }}
        </el-form-item>
        <el-form-item label="作废原因" required>
          <el-input
            v-model="voidReason"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="请填写作废原因"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="voidVisible = false">取消</el-button>
        <el-button type="danger" :loading="voidSubmitting" @click="submitVoid">确定作废</el-button>
      </template>
    </el-dialog>

    <el-drawer
      :model-value="detailVisible"
      title="就餐记录详情"
      size="640px"
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="记录ID">{{ detail.id }}</el-descriptions-item>
          <el-descriptions-item label="公司ID">{{ detail.companyId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="记录编号">{{ detail.mealRecordNo }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="mealRecordStatusTagType(detail.recordStatus)" size="small">
              {{ mealRecordStatusLabel(detail.recordStatus) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="餐厅ID">{{ detail.canteenId }}</el-descriptions-item>
          <el-descriptions-item label="餐次ID">{{ detail.mealPeriodId }}</el-descriptions-item>
          <el-descriptions-item label="供餐计划ID">{{ detail.servicePlanId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="就餐时间">{{ formatDateTime(detail.mealAt) }}</el-descriptions-item>
          <el-descriptions-item label="员工ID">{{ detail.employeeId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="员工姓名">{{ detail.employeeName || '—' }}</el-descriptions-item>
          <el-descriptions-item label="部门ID">{{ detail.departmentId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="就餐人类型">{{ dinerTypeLabel(detail.dinerType) }}</el-descriptions-item>
          <el-descriptions-item label="就餐方式">{{ mealMethodLabel(detail.mealMethod) }}</el-descriptions-item>
          <el-descriptions-item label="支付方式">{{ paymentMethodLabel(detail.paymentMethod) }}</el-descriptions-item>
          <el-descriptions-item label="就餐份数">{{ detail.quantity ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="原始金额">{{ detail.grossAmount ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="补贴金额">{{ detail.subsidyAmount ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="应付金额">{{ detail.payableAmount ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="币种">{{ detail.currencyCode || '—' }}</el-descriptions-item>
          <el-descriptions-item label="记录来源">{{ recordSourceLabel(detail.recordSource) }}</el-descriptions-item>
          <el-descriptions-item label="外部流水号">{{ detail.externalRecordNo || '—' }}</el-descriptions-item>
          <el-descriptions-item label="记录人">{{ detail.recordedBy || '—' }}</el-descriptions-item>
          <el-descriptions-item label="记录时间">{{ formatDateTime(detail.recordedAt) }}</el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
          <el-descriptions-item label="备注" :span="2">{{ detail.remark || '—' }}</el-descriptions-item>
        </el-descriptions>
        <el-empty v-else description="暂无详情" />
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.canteen-page__alert {
  margin-bottom: 12px;
}

.canteen-page__filter {
  margin-bottom: 12px;
}

.canteen-page__filter :deep(.el-form-item) {
  margin-bottom: 8px;
}

.canteen-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.canteen-page__title {
  font-size: 15px;
  font-weight: 600;
}

.canteen-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.canteen-page__dialog-alert {
  margin-bottom: 12px;
}
</style>
