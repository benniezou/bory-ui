<script setup name="GadCanteenExpenseSync" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  checkCanteenExpenseSync,
  collectCanteenExpenseSync,
  getCanteenExpenseSyncLog,
  listCanteenExpenseSyncLogs,
  markCanteenExpenseSyncFailed,
  markCanteenExpenseSyncSuccess,
  reverseCanteenExpenseSync
} from '@/api/gad/canteen/finance/expense-sync'
import {
  CANTEEN_EXPENSE_SYNC_SOURCE_OPTIONS,
  CANTEEN_EXPENSE_SYNC_STATUS_OPTIONS,
  expenseSyncSourceLabel,
  expenseSyncStatusLabel,
  expenseSyncStatusTagType,
  type CanteenExpenseSyncCheckVO,
  type CanteenExpenseSyncLogVO
} from '@/types/gad/canteen/finance/expense-sync'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-07 员工餐厅费用归集交接页（菜单组件 gad/canteen/finance/expense-sync/index）。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:canteen:expense-sync:list',
  query: 'gad:canteen:expense-sync:query',
  check: 'gad:canteen:expense-sync:check',
  collect: 'gad:canteen:expense-sync:collect',
  markSuccess: 'gad:canteen:expense-sync:mark-success',
  markFailed: 'gad:canteen:expense-sync:mark-failed',
  reverse: 'gad:canteen:expense-sync:reverse'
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

function prettyJson(text: string | null | undefined): string {
  if (!text) return '—'
  try {
    return JSON.stringify(JSON.parse(text), null, 2)
  } catch {
    return text
  }
}

function canWriteBack(status: string | null | undefined): boolean {
  return status === 'PENDING' || status === 'FAILED'
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<CanteenExpenseSyncLogVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  sourceType: '',
  sourceId: '',
  syncStatus: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const sourceId = query.sourceId.trim()
  if (sourceId !== '' && !isNumericId(sourceId)) {
    ElMessage.warning('来源费用ID必须为数字')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listCanteenExpenseSyncLogs({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      keyword: query.keyword.trim() || undefined,
      sourceType: query.sourceType || undefined,
      sourceId: sourceId || undefined,
      syncStatus: query.syncStatus || undefined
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
  query.sourceType = ''
  query.sourceId = ''
  query.syncStatus = ''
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
const detail = ref<CanteenExpenseSyncLogVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getCanteenExpenseSyncLog(detailId.value, companyKey.value)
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

async function openDetail(row: CanteenExpenseSyncLogVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看归集交接记录详情的权限')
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

// ---------------------------------------------------------------- 发起归集

const collectVisible = ref(false)
const collectSubmitting = ref(false)
const collectFormRef = ref<FormInstance>()
const collectForm = reactive({ expenseId: '' })

const collectRules = reactive<FormRules>({
  expenseId: [
    { required: true, message: '请输入费用ID', trigger: 'blur' },
    {
      validator: (_rule, value, callback) => {
        if (!isNumericId(String(value ?? '').trim())) {
          callback(new Error('费用ID必须为数字'))
          return
        }
        callback()
      },
      trigger: 'blur'
    }
  ]
})

function openCollect(): void {
  if (!hasPermission(PERM.collect)) {
    ElMessage.warning('当前用户没有发起费用归集的权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法发起费用归集')
    return
  }
  collectForm.expenseId = ''
  collectFormRef.value?.clearValidate()
  collectVisible.value = true
}

async function submitCollect(): Promise<void> {
  if (!collectFormRef.value) return
  const valid = await collectFormRef.value.validate().catch(() => false)
  if (!valid) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法发起费用归集')
    return
  }
  collectSubmitting.value = true
  try {
    const logId = await collectCanteenExpenseSync({
      companyId: companyKey.value,
      expenseId: collectForm.expenseId.trim()
    })
    ElMessage.success(`已发起费用归集，交接记录ID：${logId || '—'}`)
    collectVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    collectSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 对账检查

const checkVisible = ref(false)
const checkLoading = ref(false)
const checkQueried = ref(false)
const checkResult = ref<CanteenExpenseSyncCheckVO | null>(null)
const checkFormRef = ref<FormInstance>()
const checkForm = reactive({ expenseId: '' })

const checkRules = reactive<FormRules>({
  expenseId: [
    { required: true, message: '请输入费用ID', trigger: 'blur' },
    {
      validator: (_rule, value, callback) => {
        if (!isNumericId(String(value ?? '').trim())) {
          callback(new Error('费用ID必须为数字'))
          return
        }
        callback()
      },
      trigger: 'blur'
    }
  ]
})

function openCheck(): void {
  if (!hasPermission(PERM.check)) {
    ElMessage.warning('当前用户没有对账检查的权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法对账检查')
    return
  }
  checkForm.expenseId = ''
  checkQueried.value = false
  checkResult.value = null
  checkFormRef.value?.clearValidate()
  checkVisible.value = true
}

async function submitCheck(): Promise<void> {
  if (!checkFormRef.value) return
  const valid = await checkFormRef.value.validate().catch(() => false)
  if (!valid) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法对账检查')
    return
  }
  checkLoading.value = true
  try {
    checkResult.value = await checkCanteenExpenseSync(companyKey.value, checkForm.expenseId.trim())
    checkQueried.value = true
  } catch (error) {
    checkResult.value = null
    checkQueried.value = false
    ElMessage.error(errorMessage(error))
  } finally {
    checkLoading.value = false
  }
}

// ---------------------------------------------------------------- 成功回写

const successVisible = ref(false)
const successSubmitting = ref(false)
const successRow = ref<CanteenExpenseSyncLogVO | null>(null)
const successFormRef = ref<FormInstance>()
const successForm = reactive({
  targetRecordId: '',
  resultMessage: ''
})

const successRules = reactive<FormRules>({
  targetRecordId: [
    { required: true, message: '请输入目标费用记录ID', trigger: 'blur' },
    {
      validator: (_rule, value, callback) => {
        const text = String(value ?? '').trim()
        if (!isNumericId(text) || Number(text) <= 0) {
          callback(new Error('目标费用记录ID必须为大于 0 的数字ID'))
          return
        }
        callback()
      },
      trigger: 'blur'
    }
  ],
  resultMessage: [
    { max: 2000, message: '处理结果说明长度不能超过 2000 个字符', trigger: 'blur' }
  ]
})

function openMarkSuccess(row: CanteenExpenseSyncLogVO): void {
  if (!hasPermission(PERM.markSuccess)) {
    ElMessage.warning('当前用户没有成功回写的权限')
    return
  }
  if (row.syncStatus === 'REVERSED') {
    ElMessage.warning('归集记录已冲销，不允许标记成功')
    return
  }
  if (!canWriteBack(row.syncStatus)) {
    ElMessage.warning('仅待处理/失败状态的交接记录允许标记成功')
    return
  }
  successRow.value = row
  successForm.targetRecordId = ''
  successForm.resultMessage = ''
  successFormRef.value?.clearValidate()
  successVisible.value = true
}

async function submitMarkSuccess(): Promise<void> {
  if (!successFormRef.value || !successRow.value) return
  const valid = await successFormRef.value.validate().catch(() => false)
  if (!valid) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法成功回写')
    return
  }
  successSubmitting.value = true
  try {
    await markCanteenExpenseSyncSuccess(successRow.value.id, {
      companyId: companyKey.value,
      targetRecordId: successForm.targetRecordId.trim(),
      resultMessage: successForm.resultMessage.trim() || null
    })
    ElMessage.success('已回写归集成功，关联费用归集状态已更新为已归集')
    successVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    successSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 失败回写

const failedVisible = ref(false)
const failedSubmitting = ref(false)
const failedRow = ref<CanteenExpenseSyncLogVO | null>(null)
const failedFormRef = ref<FormInstance>()
const failedForm = reactive({ resultMessage: '' })

const failedRules = reactive<FormRules>({
  resultMessage: [
    { required: true, message: '请输入失败原因', trigger: 'blur' },
    { max: 2000, message: '失败原因长度不能超过 2000 个字符', trigger: 'blur' }
  ]
})

function openMarkFailed(row: CanteenExpenseSyncLogVO): void {
  if (!hasPermission(PERM.markFailed)) {
    ElMessage.warning('当前用户没有失败回写的权限')
    return
  }
  if (!canWriteBack(row.syncStatus)) {
    ElMessage.warning('仅待处理/失败状态的交接记录允许标记失败')
    return
  }
  failedRow.value = row
  failedForm.resultMessage = ''
  failedFormRef.value?.clearValidate()
  failedVisible.value = true
}

async function submitMarkFailed(): Promise<void> {
  if (!failedFormRef.value || !failedRow.value) return
  const valid = await failedFormRef.value.validate().catch(() => false)
  if (!valid) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法失败回写')
    return
  }
  failedSubmitting.value = true
  try {
    await markCanteenExpenseSyncFailed(failedRow.value.id, {
      companyId: companyKey.value,
      resultMessage: failedForm.resultMessage.trim()
    })
    ElMessage.success('已回写归集失败，关联费用归集状态已更新为失败')
    failedVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    failedSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 冲销

const reverseVisible = ref(false)
const reverseSubmitting = ref(false)
const reverseRow = ref<CanteenExpenseSyncLogVO | null>(null)
const reverseFormRef = ref<FormInstance>()
const reverseForm = reactive({ reason: '' })

const reverseRules = reactive<FormRules>({
  reason: [
    { required: true, message: '请输入冲销原因', trigger: 'blur' },
    { max: 1000, message: '冲销原因长度不能超过 1000 个字符', trigger: 'blur' }
  ]
})

function openReverse(row: CanteenExpenseSyncLogVO): void {
  if (!hasPermission(PERM.reverse)) {
    ElMessage.warning('当前用户没有冲销归集的权限')
    return
  }
  if (row.syncStatus !== 'SUCCESS') {
    ElMessage.warning('仅已归集成功（SUCCESS）的交接记录允许冲销')
    return
  }
  reverseRow.value = row
  reverseForm.reason = ''
  reverseFormRef.value?.clearValidate()
  reverseVisible.value = true
}

async function submitReverse(): Promise<void> {
  if (!reverseFormRef.value || !reverseRow.value) return
  const valid = await reverseFormRef.value.validate().catch(() => false)
  if (!valid) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法冲销归集记录')
    return
  }
  reverseSubmitting.value = true
  try {
    await reverseCanteenExpenseSync(reverseRow.value.id, {
      companyId: companyKey.value,
      reason: reverseForm.reason.trim()
    })
    ElMessage.success('归集交接记录已冲销')
    reverseVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    reverseSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  detailVisible.value = false
  collectVisible.value = false
  checkVisible.value = false
  successVisible.value = false
  failedVisible.value = false
  reverseVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
  checkQueried.value = false
  checkResult.value = null
  rows.value = []
  total.value = 0
  query.pageNum = 1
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
      title="当前未解析到公司上下文，无法查询费用归集交接记录，请先选择公司。"
    />

    <el-card shadow="never" class="canteen-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="80"
            placeholder="交接键/结果说明"
            style="width: 170px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="来源类型">
          <el-select v-model="query.sourceType" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in CANTEEN_EXPENSE_SYNC_SOURCE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="来源费用ID">
          <el-input
            v-model="query.sourceId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 130px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="交接状态">
          <el-select v-model="query.syncStatus" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in CANTEEN_EXPENSE_SYNC_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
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
          <span class="canteen-page__title">费用归集交接</span>
          <div class="canteen-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.check)" @click="openCheck">对账检查</el-button>
            <el-button v-if="hasPermission(PERM.collect)" type="primary" @click="openCollect">
              发起归集
            </el-button>
          </div>
        </div>
      </template>

      <el-table v-loading="loading" :data="rows" border stripe row-key="id" empty-text="暂无归集交接记录">
        <el-table-column label="交接记录ID" prop="id" width="100" show-overflow-tooltip />
        <el-table-column label="来源类型" width="110" align="center">
          <template #default="{ row }">
            {{ expenseSyncSourceLabel(row.sourceType) }}
          </template>
        </el-table-column>
        <el-table-column label="来源费用ID" prop="sourceId" width="105" show-overflow-tooltip />
        <el-table-column label="交接键" prop="syncKey" min-width="230" show-overflow-tooltip />
        <el-table-column label="目标模块" prop="targetModule" width="95" align="center" />
        <el-table-column label="目标记录ID" width="110" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.targetRecordId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="交接状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="expenseSyncStatusTagType(row.syncStatus)" size="small">
              {{ expenseSyncStatusLabel(row.syncStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="尝试次数" width="90" align="right">
          <template #default="{ row }">
            {{ row.attemptCount ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="最近尝试时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.lastAttemptAt) }}
          </template>
        </el-table-column>
        <el-table-column label="结果说明" min-width="160" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.resultMessage || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="240" fixed="right">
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
              v-if="hasPermission(PERM.markSuccess) && canWriteBack(row.syncStatus)"
              link
              type="success"
              size="small"
              @click="openMarkSuccess(row)"
            >
              成功回写
            </el-button>
            <el-button
              v-if="hasPermission(PERM.markFailed) && canWriteBack(row.syncStatus)"
              link
              type="warning"
              size="small"
              @click="openMarkFailed(row)"
            >
              失败回写
            </el-button>
            <el-button
              v-if="hasPermission(PERM.reverse) && row.syncStatus === 'SUCCESS'"
              link
              type="danger"
              size="small"
              @click="openReverse(row)"
            >
              冲销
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
      v-model="collectVisible"
      title="发起费用归集"
      width="520px"
      :close-on-click-modal="false"
      destroy-on-close
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="canteen-page__dialog-alert"
        title="仅已确认（CONFIRMED）且归集状态为待处理/失败的餐厅费用可发起或重试归集；重复发起将复用待处理/失败交接记录并累加尝试次数。"
      />
      <el-form ref="collectFormRef" :model="collectForm" :rules="collectRules" label-width="90px">
        <el-form-item label="费用ID" prop="expenseId">
          <el-input v-model="collectForm.expenseId" maxlength="19" placeholder="餐厅日常费用ID（数字）" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="collectVisible = false">取消</el-button>
        <el-button type="primary" :loading="collectSubmitting" @click="submitCollect">发起归集</el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="checkVisible"
      title="费用归集对账检查"
      width="680px"
      :close-on-click-modal="false"
      destroy-on-close
    >
      <el-form ref="checkFormRef" :model="checkForm" :rules="checkRules" label-width="90px">
        <el-form-item label="费用ID" prop="expenseId">
          <el-input v-model="checkForm.expenseId" maxlength="19" placeholder="餐厅日常费用ID（数字）" />
        </el-form-item>
      </el-form>
      <div class="canteen-page__toolbar-actions canteen-page__check-submit">
        <el-button type="primary" :loading="checkLoading" @click="submitCheck">检查</el-button>
      </div>
      <div v-loading="checkLoading" class="canteen-page__check-result">
        <template v-if="checkQueried && checkResult">
          <el-alert
            v-if="checkResult.consistent"
            type="success"
            :closable="false"
            show-icon
            class="canteen-page__dialog-alert"
            title="费用与交接记录一致"
          />
          <el-alert
            v-else
            type="error"
            :closable="false"
            show-icon
            class="canteen-page__dialog-alert"
            title="费用与交接记录存在不一致"
          />
          <el-descriptions :column="2" border>
            <el-descriptions-item label="费用ID">{{ checkResult.expenseId }}</el-descriptions-item>
            <el-descriptions-item label="费用编号">{{ checkResult.expenseNo || '—' }}</el-descriptions-item>
            <el-descriptions-item label="费用状态">
              {{ checkResult.expenseStatus || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="费用归集状态">
              {{ checkResult.expenseCollectStatus || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="GAD-10 记录ID">
              {{ checkResult.gad10ExpenseId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="交接记录ID">
              {{ checkResult.syncLogId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="交接键">{{ checkResult.syncKey || '—' }}</el-descriptions-item>
            <el-descriptions-item label="交接状态">
              {{ expenseSyncStatusLabel(checkResult.syncStatus) }}
            </el-descriptions-item>
            <el-descriptions-item label="目标记录ID">
              {{ checkResult.targetRecordId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="尝试次数">
              {{ checkResult.attemptCount ?? '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="检查时间">
              {{ formatDateTime(checkResult.checkedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="一致性">
              <el-tag :type="checkResult.consistent ? 'success' : 'danger'" size="small">
                {{ checkResult.consistent ? '一致' : '不一致' }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item
              v-if="checkResult.differences && checkResult.differences.length > 0"
              label="差异清单"
              :span="2"
            >
              <ul class="canteen-page__diff-list">
                <li v-for="(item, index) in checkResult.differences" :key="index">{{ item }}</li>
              </ul>
            </el-descriptions-item>
          </el-descriptions>
        </template>
        <el-empty v-else :image-size="60" description="填写费用ID后点击检查" />
      </div>
      <template #footer>
        <el-button @click="checkVisible = false">关闭</el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="successVisible"
      title="成功回写"
      width="560px"
      :close-on-click-modal="false"
      destroy-on-close
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="canteen-page__dialog-alert"
        title="仅待处理/失败状态的归集交接记录且费用已确认、归集状态为待处理/失败时允许成功回写；回写后费用归集状态变为已归集（SYNCED），并记录 GAD-10 费用记录ID。"
      />
      <el-descriptions :column="1" border class="canteen-page__dialog-desc">
        <el-descriptions-item label="交接记录ID">{{ successRow?.id || '—' }}</el-descriptions-item>
        <el-descriptions-item label="交接键">{{ successRow?.syncKey || '—' }}</el-descriptions-item>
        <el-descriptions-item label="来源费用ID">{{ successRow?.sourceId || '—' }}</el-descriptions-item>
      </el-descriptions>
      <el-form ref="successFormRef" :model="successForm" :rules="successRules" label-width="130px">
        <el-form-item label="目标费用记录ID" prop="targetRecordId">
          <el-input
            v-model="successForm.targetRecordId"
            maxlength="19"
            placeholder="GAD-10 目标费用记录ID（大于0的数字）"
          />
        </el-form-item>
        <el-form-item label="处理结果说明" prop="resultMessage">
          <el-input
            v-model="successForm.resultMessage"
            type="textarea"
            :rows="2"
            maxlength="2000"
            show-word-limit
            placeholder="选填，缺省为 SUCCESS"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="successVisible = false">取消</el-button>
        <el-button type="primary" :loading="successSubmitting" @click="submitMarkSuccess">
          提交回写
        </el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="failedVisible"
      title="失败回写"
      width="560px"
      :close-on-click-modal="false"
      destroy-on-close
    >
      <el-alert
        type="warning"
        :closable="false"
        show-icon
        class="canteen-page__dialog-alert"
        title="失败回写后费用归集状态变为失败（FAILED），可重新发起归集重试。"
      />
      <el-descriptions :column="1" border class="canteen-page__dialog-desc">
        <el-descriptions-item label="交接记录ID">{{ failedRow?.id || '—' }}</el-descriptions-item>
        <el-descriptions-item label="交接键">{{ failedRow?.syncKey || '—' }}</el-descriptions-item>
        <el-descriptions-item label="来源费用ID">{{ failedRow?.sourceId || '—' }}</el-descriptions-item>
      </el-descriptions>
      <el-form ref="failedFormRef" :model="failedForm" :rules="failedRules" label-width="90px">
        <el-form-item label="失败原因" prop="resultMessage">
          <el-input
            v-model="failedForm.resultMessage"
            type="textarea"
            :rows="3"
            maxlength="2000"
            show-word-limit
            placeholder="请填写失败原因/处理结果"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="failedVisible = false">取消</el-button>
        <el-button type="danger" :loading="failedSubmitting" @click="submitMarkFailed">
          提交回写
        </el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="reverseVisible"
      title="冲销费用归集"
      width="560px"
      :close-on-click-modal="false"
      destroy-on-close
    >
      <el-alert
        type="warning"
        :closable="false"
        show-icon
        class="canteen-page__dialog-alert"
        title="仅已归集成功（SUCCESS）且费用归集状态为已归集（SYNCED）的记录允许冲销；冲销后保留 GAD-10 记录追踪信息，且禁止再次发起归集。"
      />
      <el-descriptions :column="1" border class="canteen-page__dialog-desc">
        <el-descriptions-item label="交接记录ID">{{ reverseRow?.id || '—' }}</el-descriptions-item>
        <el-descriptions-item label="交接键">{{ reverseRow?.syncKey || '—' }}</el-descriptions-item>
        <el-descriptions-item label="目标记录ID">{{ reverseRow?.targetRecordId || '—' }}</el-descriptions-item>
      </el-descriptions>
      <el-form ref="reverseFormRef" :model="reverseForm" :rules="reverseRules" label-width="90px">
        <el-form-item label="冲销原因" prop="reason">
          <el-input
            v-model="reverseForm.reason"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="请填写冲销原因"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="reverseVisible = false">取消</el-button>
        <el-button type="danger" :loading="reverseSubmitting" @click="submitReverse">
          确定冲销
        </el-button>
      </template>
    </el-dialog>

    <el-drawer
      :model-value="detailVisible"
      title="归集交接记录详情"
      size="660px"
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading">
        <template v-if="detail">
          <el-descriptions :column="2" border>
            <el-descriptions-item label="交接记录ID">{{ detail.id }}</el-descriptions-item>
            <el-descriptions-item label="公司ID">{{ detail.companyId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="来源类型">
              {{ expenseSyncSourceLabel(detail.sourceType) }}
            </el-descriptions-item>
            <el-descriptions-item label="来源费用ID">{{ detail.sourceId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="交接键" :span="2">{{ detail.syncKey || '—' }}</el-descriptions-item>
            <el-descriptions-item label="目标模块">{{ detail.targetModule || '—' }}</el-descriptions-item>
            <el-descriptions-item label="目标记录ID">{{ detail.targetRecordId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="交接状态">
              <el-tag :type="expenseSyncStatusTagType(detail.syncStatus)" size="small">
                {{ expenseSyncStatusLabel(detail.syncStatus) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="尝试次数">{{ detail.attemptCount ?? '—' }}</el-descriptions-item>
            <el-descriptions-item label="最近尝试时间">
              {{ formatDateTime(detail.lastAttemptAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="创建时间">
              {{ formatDateTime(detail.createdAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="更新时间">
              {{ formatDateTime(detail.updatedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="结果说明" :span="2">
              {{ detail.resultMessage || '—' }}
            </el-descriptions-item>
          </el-descriptions>
          <div class="canteen-page__json-title">载荷快照</div>
          <pre class="canteen-page__json">{{ prettyJson(detail.payloadSnapshot) }}</pre>
        </template>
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

.canteen-page__toolbar-actions {
  display: flex;
  align-items: center;
  gap: 8px;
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

.canteen-page__dialog-desc {
  margin-bottom: 12px;
}

.canteen-page__check-submit {
  justify-content: flex-end;
  margin-bottom: 12px;
}

.canteen-page__check-result {
  min-height: 100px;
}

.canteen-page__diff-list {
  margin: 0;
  padding-left: 18px;
}

.canteen-page__json-title {
  margin: 12px 0 6px;
  font-size: 14px;
  font-weight: 600;
}

.canteen-page__json {
  margin: 0;
  padding: 10px;
  background: #f5f7fa;
  border-radius: 4px;
  font-size: 12px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-all;
  max-height: 320px;
  overflow: auto;
}
</style>
