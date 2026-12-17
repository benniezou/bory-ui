<script setup name="GadCanteenExpense" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  cancelCanteenExpense,
  confirmCanteenExpense,
  createCanteenExpense,
  getCanteenExpense,
  listCanteenExpenses,
  updateCanteenExpense
} from '@/api/gad/canteen/finance/expense'
import {
  CANTEEN_EXPENSE_COLLECT_STATUS_OPTIONS,
  CANTEEN_EXPENSE_STATUS_OPTIONS,
  CANTEEN_EXPENSE_TYPE_OPTIONS,
  expenseCollectStatusLabel,
  expenseCollectStatusTagType,
  expenseStatusLabel,
  expenseStatusTagType,
  expenseTypeLabel,
  type CanteenExpenseVO
} from '@/types/gad/canteen/finance/expense'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-07 员工餐厅日常费用页（菜单组件 gad/canteen/finance/expense/index）。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:canteen:expense:list',
  query: 'gad:canteen:expense:query',
  add: 'gad:canteen:expense:add',
  edit: 'gad:canteen:expense:edit',
  confirm: 'gad:canteen:expense:confirm',
  cancel: 'gad:canteen:expense:cancel'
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

function canCancelExpense(row: CanteenExpenseVO): boolean {
  const statusOk = row.status === 'DRAFT' || row.status === 'CONFIRMED'
  const collectOk = row.gad10CollectStatus === 'PENDING' || row.gad10CollectStatus === 'FAILED'
  return statusOk && collectOk
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<CanteenExpenseVO[]>([])
const total = ref(0)
const expenseDateRange = ref<string[] | null>([])

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  canteenId: '',
  expenseType: '',
  status: '',
  gad10CollectStatus: ''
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
  const range = expenseDateRange.value ?? []
  const expenseDateFrom = range.length === 2 ? range[0] : undefined
  const expenseDateTo = range.length === 2 ? range[1] : undefined
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listCanteenExpenses({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      keyword: query.keyword.trim() || undefined,
      canteenId: canteenId || undefined,
      expenseType: query.expenseType || undefined,
      status: query.status || undefined,
      gad10CollectStatus: query.gad10CollectStatus || undefined,
      expenseDateFrom,
      expenseDateTo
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
  query.expenseType = ''
  query.status = ''
  query.gad10CollectStatus = ''
  expenseDateRange.value = []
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
const detail = ref<CanteenExpenseVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getCanteenExpense(detailId.value, companyKey.value)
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

async function openDetail(row: CanteenExpenseVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看费用详情的权限')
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

// ---------------------------------------------------------------- 新增 / 编辑

type FormMode = 'create' | 'edit'

interface ExpenseFormModel {
  expenseNo: string
  canteenId: string
  expenseType: string
  expenseDate: string
  expenseDescription: string
  supplierId: string
  quantity: number | undefined
  unitPrice: number | undefined
  expenseAmount: number | undefined
  currencyCode: string
  remark: string
  changeReason: string
}

const formVisible = ref(false)
const formMode = ref<FormMode>('create')
const formLoading = ref(false)
const formSubmitting = ref(false)
const currentId = ref('')
const formRef = ref<FormInstance>()

const form = reactive<ExpenseFormModel>({
  expenseNo: '',
  canteenId: '',
  expenseType: '',
  expenseDate: '',
  expenseDescription: '',
  supplierId: '',
  quantity: undefined,
  unitPrice: undefined,
  expenseAmount: undefined,
  currencyCode: 'CNY',
  remark: '',
  changeReason: ''
})

const rules = reactive<FormRules>({
  canteenId: [
    { required: true, message: '请输入餐厅ID', trigger: 'blur' },
    {
      validator: (_rule, value, callback) => {
        if (!isNumericId(String(value ?? '').trim())) {
          callback(new Error('餐厅ID必须为数字'))
          return
        }
        callback()
      },
      trigger: 'blur'
    }
  ],
  expenseType: [{ required: true, message: '请选择费用类型', trigger: 'change' }],
  expenseDate: [{ required: true, message: '请选择费用发生日期', trigger: 'change' }],
  expenseDescription: [
    { required: true, message: '请输入费用说明', trigger: 'blur' },
    { max: 1000, message: '费用说明长度不能超过 1000 个字符', trigger: 'blur' }
  ],
  supplierId: [
    {
      validator: (_rule, value, callback) => {
        const text = String(value ?? '').trim()
        if (text !== '' && !isNumericId(text)) {
          callback(new Error('供应商ID必须为数字'))
          return
        }
        callback()
      },
      trigger: 'blur'
    }
  ],
  quantity: [
    {
      validator: (_rule, value, callback) => {
        if (value === undefined || value === null) {
          callback()
          return
        }
        if (Number(value) < 0) {
          callback(new Error('数量不能为负数'))
          return
        }
        callback()
      },
      trigger: 'change'
    }
  ],
  unitPrice: [
    {
      validator: (_rule, value, callback) => {
        if (value === undefined || value === null) {
          callback()
          return
        }
        if (Number(value) < 0) {
          callback(new Error('单价不能为负数'))
          return
        }
        callback()
      },
      trigger: 'change'
    }
  ],
  expenseAmount: [
    { required: true, message: '请输入费用金额', trigger: 'change' },
    {
      validator: (_rule, value, callback) => {
        if (value === undefined || value === null) {
          callback(new Error('请输入费用金额'))
          return
        }
        if (Number(value) <= 0) {
          callback(new Error('费用金额必须大于 0'))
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
  remark: [{ max: 1000, message: '备注长度不能超过 1000 个字符', trigger: 'blur' }]
})

function resetForm(): void {
  form.expenseNo = ''
  form.canteenId = ''
  form.expenseType = ''
  form.expenseDate = ''
  form.expenseDescription = ''
  form.supplierId = ''
  form.quantity = undefined
  form.unitPrice = undefined
  form.expenseAmount = undefined
  form.currencyCode = 'CNY'
  form.remark = ''
  form.changeReason = ''
  formRef.value?.clearValidate()
}

function fillForm(data: CanteenExpenseVO): void {
  form.expenseNo = data.expenseNo ?? ''
  form.canteenId = data.canteenId ?? ''
  form.expenseType = data.expenseType ?? ''
  form.expenseDate = data.expenseDate ?? ''
  form.expenseDescription = data.expenseDescription ?? ''
  form.supplierId = data.supplierId ?? ''
  form.quantity =
    data.quantity === null || data.quantity === undefined || data.quantity === ''
      ? undefined
      : Number(data.quantity)
  form.unitPrice =
    data.unitPrice === null || data.unitPrice === undefined || data.unitPrice === ''
      ? undefined
      : Number(data.unitPrice)
  form.expenseAmount =
    data.expenseAmount === null || data.expenseAmount === undefined || data.expenseAmount === ''
      ? undefined
      : Number(data.expenseAmount)
  form.currencyCode = data.currencyCode ?? ''
  form.remark = data.remark ?? ''
  form.changeReason = ''
  formRef.value?.clearValidate()
}

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增费用权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法新增费用')
    return
  }
  formMode.value = 'create'
  currentId.value = ''
  resetForm()
  formVisible.value = true
}

async function openEdit(row: CanteenExpenseVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑费用权限')
    return
  }
  if (row.status !== 'DRAFT') {
    ElMessage.warning('仅草稿状态的费用可修改')
    return
  }
  formMode.value = 'edit'
  currentId.value = row.id
  fillForm(row)
  formVisible.value = true
  formLoading.value = true
  try {
    const result = await getCanteenExpense(row.id, companyKey.value)
    if (currentId.value === row.id && formVisible.value) {
      fillForm(result)
    }
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formLoading.value = false
  }
}

async function submitForm(): Promise<void> {
  if (!formRef.value) return
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法保存费用')
    return
  }
  if (form.expenseAmount === undefined) return
  formSubmitting.value = true
  try {
    const payload = {
      companyId: companyKey.value,
      canteenId: form.canteenId.trim(),
      expenseType: form.expenseType,
      expenseDate: form.expenseDate,
      expenseDescription: form.expenseDescription.trim(),
      supplierId: form.supplierId.trim() || null,
      quantity: form.quantity ?? null,
      unitPrice: form.unitPrice ?? null,
      expenseAmount: Number(form.expenseAmount),
      currencyCode: form.currencyCode.trim(),
      remark: form.remark.trim() || null,
      changeReason: form.changeReason.trim() || null
    }
    if (formMode.value === 'create') {
      await createCanteenExpense(payload)
      ElMessage.success('费用已创建，费用编号由系统生成，状态为草稿')
    } else {
      await updateCanteenExpense(currentId.value, payload)
      ElMessage.success('费用已更新')
    }
    formVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 确认

const confirmVisible = ref(false)
const confirmSubmitting = ref(false)
const confirmRow = ref<CanteenExpenseVO | null>(null)
const confirmReason = ref('')

function openConfirm(row: CanteenExpenseVO): void {
  if (!hasPermission(PERM.confirm)) {
    ElMessage.warning('当前用户没有确认费用权限')
    return
  }
  if (row.status !== 'DRAFT') {
    ElMessage.warning('仅草稿状态的费用可确认')
    return
  }
  confirmRow.value = row
  confirmReason.value = ''
  confirmVisible.value = true
}

async function submitConfirm(): Promise<void> {
  if (!confirmRow.value) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法确认费用')
    return
  }
  confirmSubmitting.value = true
  try {
    await confirmCanteenExpense(confirmRow.value.id, {
      companyId: companyKey.value,
      reason: confirmReason.value.trim() || null
    })
    ElMessage.success('费用已确认，确认后金额不可变')
    confirmVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    confirmSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 作废

const cancelVisible = ref(false)
const cancelSubmitting = ref(false)
const cancelRow = ref<CanteenExpenseVO | null>(null)
const cancelReason = ref('')
const cancelChangeReason = ref('')

function openCancel(row: CanteenExpenseVO): void {
  if (!hasPermission(PERM.cancel)) {
    ElMessage.warning('当前用户没有作废费用权限')
    return
  }
  if (row.status === 'CANCELLED') {
    ElMessage.warning('费用已作废，不允许重复作废')
    return
  }
  if (row.gad10CollectStatus === 'SYNCED') {
    ElMessage.warning('费用已归集，请先冲销归集后再作废')
    return
  }
  if (row.gad10CollectStatus === 'REVERSED') {
    ElMessage.warning('费用归集已冲销，不允许作废')
    return
  }
  if (row.status !== 'DRAFT' && row.status !== 'CONFIRMED') {
    ElMessage.warning('当前费用状态不允许作废')
    return
  }
  if (row.gad10CollectStatus !== 'PENDING' && row.gad10CollectStatus !== 'FAILED') {
    ElMessage.warning('当前费用归集状态不允许作废')
    return
  }
  cancelRow.value = row
  cancelReason.value = ''
  cancelChangeReason.value = ''
  cancelVisible.value = true
}

async function submitCancel(): Promise<void> {
  if (!cancelRow.value) return
  const reason = cancelReason.value.trim()
  if (reason === '') {
    ElMessage.warning('请填写作废原因')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法作废费用')
    return
  }
  cancelSubmitting.value = true
  try {
    await cancelCanteenExpense(cancelRow.value.id, {
      companyId: companyKey.value,
      reason,
      changeReason: cancelChangeReason.value.trim() || null
    })
    ElMessage.success('费用已作废')
    cancelVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    cancelSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  formVisible.value = false
  confirmVisible.value = false
  cancelVisible.value = false
  detailVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
  rows.value = []
  total.value = 0
  query.pageNum = 1
  currentId.value = ''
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
      title="当前未解析到公司上下文，无法查询餐厅日常费用，请先选择公司。"
    />

    <el-card shadow="never" class="canteen-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="80"
            placeholder="费用编号/说明"
            style="width: 160px"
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
        <el-form-item label="费用类型">
          <el-select v-model="query.expenseType" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in CANTEEN_EXPENSE_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="费用状态">
          <el-select v-model="query.status" clearable placeholder="全部" style="width: 110px">
            <el-option
              v-for="item in CANTEEN_EXPENSE_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="归集状态">
          <el-select v-model="query.gad10CollectStatus" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in CANTEEN_EXPENSE_COLLECT_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="发生日期">
          <el-date-picker
            v-model="expenseDateRange"
            type="daterange"
            value-format="YYYY-MM-DD"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            style="width: 260px"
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
          <span class="canteen-page__title">餐厅日常费用</span>
          <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
            新增费用
          </el-button>
        </div>
      </template>

      <el-table v-loading="loading" :data="rows" border stripe row-key="id" empty-text="暂无费用记录">
        <el-table-column label="费用编号" prop="expenseNo" min-width="150" show-overflow-tooltip />
        <el-table-column label="餐厅ID" prop="canteenId" width="90" show-overflow-tooltip />
        <el-table-column label="费用类型" width="100" align="center">
          <template #default="{ row }">
            {{ expenseTypeLabel(row.expenseType) }}
          </template>
        </el-table-column>
        <el-table-column label="发生日期" prop="expenseDate" width="110" align="center" />
        <el-table-column label="费用说明" prop="expenseDescription" min-width="180" show-overflow-tooltip />
        <el-table-column label="数量" width="90" align="right">
          <template #default="{ row }">
            {{ row.quantity ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="单价" width="100" align="right">
          <template #default="{ row }">
            {{ row.unitPrice ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="费用金额" width="110" align="right">
          <template #default="{ row }">
            {{ row.expenseAmount ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="币种" width="70" align="center">
          <template #default="{ row }">
            {{ row.currencyCode || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="费用状态" width="95" align="center">
          <template #default="{ row }">
            <el-tag :type="expenseStatusTagType(row.status)" size="small">
              {{ expenseStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="归集状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="expenseCollectStatusTagType(row.gad10CollectStatus)" size="small">
              {{ expenseCollectStatusLabel(row.gad10CollectStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="210" fixed="right">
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
              v-if="hasPermission(PERM.edit) && row.status === 'DRAFT'"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.confirm) && row.status === 'DRAFT'"
              link
              type="success"
              size="small"
              @click="openConfirm(row)"
            >
              确认
            </el-button>
            <el-button
              v-if="hasPermission(PERM.cancel) && canCancelExpense(row)"
              link
              type="danger"
              size="small"
              @click="openCancel(row)"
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
      v-model="formVisible"
      :title="formMode === 'create' ? '新增费用' : '编辑费用'"
      width="760px"
      :close-on-click-modal="false"
      destroy-on-close
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="canteen-page__dialog-alert"
        :title="
          formMode === 'create'
            ? '费用编号由系统生成（GAD-CEX + 序列），新建后状态为草稿、归集状态为待归集。'
            : '仅草稿状态费用可修改；费用编号不可修改，修改将整体覆盖已保存的费用信息。'
        "
      />
      <el-form ref="formRef" v-loading="formLoading" :model="form" :rules="rules" label-width="100px">
        <el-form-item v-if="formMode === 'edit'" label="费用编号">
          <el-input :model-value="form.expenseNo" disabled />
        </el-form-item>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="餐厅ID" prop="canteenId">
              <el-input v-model="form.canteenId" maxlength="19" placeholder="数字ID" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="费用类型" prop="expenseType">
              <el-select v-model="form.expenseType" placeholder="请选择" style="width: 100%">
                <el-option
                  v-for="item in CANTEEN_EXPENSE_TYPE_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="发生日期" prop="expenseDate">
              <el-date-picker
                v-model="form.expenseDate"
                type="date"
                value-format="YYYY-MM-DD"
                placeholder="费用发生日期"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="供应商ID" prop="supplierId">
              <el-input v-model="form.supplierId" maxlength="19" placeholder="选填，数字ID" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="数量" prop="quantity">
              <el-input-number
                v-model="form.quantity"
                :min="0"
                :precision="4"
                :controls="false"
                placeholder="选填，非负"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="单价" prop="unitPrice">
              <el-input-number
                v-model="form.unitPrice"
                :min="0"
                :precision="4"
                :controls="false"
                placeholder="选填，非负"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="费用金额" prop="expenseAmount">
              <el-input-number
                v-model="form.expenseAmount"
                :min="0"
                :precision="2"
                :controls="false"
                placeholder="必填，大于 0"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="币种" prop="currencyCode">
              <el-input v-model="form.currencyCode" maxlength="8" placeholder="如 CNY" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="费用说明" prop="expenseDescription">
              <el-input
                v-model="form.expenseDescription"
                type="textarea"
                :rows="3"
                maxlength="1000"
                show-word-limit
                placeholder="请填写费用说明"
              />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="备注" prop="remark">
              <el-input
                v-model="form.remark"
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
                v-model="form.changeReason"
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
        <el-button @click="formVisible = false">取消</el-button>
        <el-button type="primary" :loading="formSubmitting" @click="submitForm">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="confirmVisible" title="确认费用" width="500px" destroy-on-close>
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="canteen-page__dialog-alert"
        title="仅草稿状态费用可确认；确认人不能与费用创建人相同；确认后金额不可变，不可再编辑。"
      />
      <el-form label-width="90px">
        <el-form-item label="费用编号">{{ confirmRow?.expenseNo || '—' }}</el-form-item>
        <el-form-item label="费用金额">{{ confirmRow?.expenseAmount || '—' }}</el-form-item>
        <el-form-item label="确认说明">
          <el-input
            v-model="confirmReason"
            type="textarea"
            :rows="2"
            maxlength="1000"
            show-word-limit
            placeholder="选填"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="confirmVisible = false">取消</el-button>
        <el-button type="primary" :loading="confirmSubmitting" @click="submitConfirm">确定确认</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="cancelVisible" title="作废费用" width="500px" destroy-on-close>
      <el-alert
        type="warning"
        :closable="false"
        show-icon
        class="canteen-page__dialog-alert"
        title="仅草稿/已确认且未归集（归集状态待归集/归集失败）的费用可作废；作废后状态为已作废（终态），不可恢复。"
      />
      <el-form label-width="90px">
        <el-form-item label="费用编号">{{ cancelRow?.expenseNo || '—' }}</el-form-item>
        <el-form-item label="作废原因" required>
          <el-input
            v-model="cancelReason"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="请填写作废原因"
          />
        </el-form-item>
        <el-form-item label="变更原因">
          <el-input
            v-model="cancelChangeReason"
            type="textarea"
            :rows="2"
            maxlength="1000"
            show-word-limit
            placeholder="选填"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="cancelVisible = false">取消</el-button>
        <el-button type="danger" :loading="cancelSubmitting" @click="submitCancel">确定作废</el-button>
      </template>
    </el-dialog>

    <el-drawer
      :model-value="detailVisible"
      title="费用详情"
      size="640px"
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="费用ID">{{ detail.id }}</el-descriptions-item>
          <el-descriptions-item label="公司ID">{{ detail.companyId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="费用编号">{{ detail.expenseNo }}</el-descriptions-item>
          <el-descriptions-item label="费用状态">
            <el-tag :type="expenseStatusTagType(detail.status)" size="small">
              {{ expenseStatusLabel(detail.status) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="餐厅ID">{{ detail.canteenId }}</el-descriptions-item>
          <el-descriptions-item label="费用类型">{{ expenseTypeLabel(detail.expenseType) }}</el-descriptions-item>
          <el-descriptions-item label="发生日期">{{ detail.expenseDate || '—' }}</el-descriptions-item>
          <el-descriptions-item label="供应商ID">{{ detail.supplierId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="数量">{{ detail.quantity ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="单价">{{ detail.unitPrice ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="费用金额">{{ detail.expenseAmount ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="币种">{{ detail.currencyCode || '—' }}</el-descriptions-item>
          <el-descriptions-item label="归集状态">
            <el-tag :type="expenseCollectStatusTagType(detail.gad10CollectStatus)" size="small">
              {{ expenseCollectStatusLabel(detail.gad10CollectStatus) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="GAD-10 记录ID">{{ detail.gad10ExpenseId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="GAD-10 同步时间">
            {{ formatDateTime(detail.gad10SyncedAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="确认人ID">{{ detail.confirmedBy || '—' }}</el-descriptions-item>
          <el-descriptions-item label="确认时间">{{ formatDateTime(detail.confirmedAt) }}</el-descriptions-item>
          <el-descriptions-item label="创建人ID">{{ detail.createdBy || '—' }}</el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
          <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
          <el-descriptions-item label="费用说明" :span="2">{{ detail.expenseDescription || '—' }}</el-descriptions-item>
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
