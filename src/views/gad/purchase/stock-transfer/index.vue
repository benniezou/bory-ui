<script setup name="GadPurchaseStockTransfer" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import {
  approveStockTransfer,
  cancelStockTransfer,
  createStockTransfer,
  getStockTransfer,
  getStockTransferActions,
  listStockTransfers,
  receiveStockTransfer,
  rejectStockTransfer,
  removeStockTransfer,
  shipStockTransfer,
  submitStockTransfer,
  updateStockTransfer
} from '@/api/gad/purchase/stock-transfer'
import { listItemOptions } from '@/api/gad/purchase/item'
import type { SupplyItem } from '@/types/gad/purchase/item'
import type {
  Id,
  StockTransferActionCode,
  StockTransferLineVO,
  StockTransferReceiveItem,
  StockTransferStatus,
  StockTransferUpsertPayload,
  StockTransferVO
} from '@/types/gad/purchase/stock-transfer'
import {
  STOCK_TRANSFER_STATUS_OPTIONS,
  stockTransferLineStatusLabel,
  stockTransferStatusLabel,
  stockTransferStatusTagType
} from '@/types/gad/purchase/stock-transfer'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-02.2.4 库存调拨页（menu: gad/purchase/stock-transfer/index）。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:supply:stock:transfer:list',
  query: 'gad:supply:stock:transfer:query',
  add: 'gad:supply:stock:transfer:add',
  review: 'gad:supply:stock:transfer:review',
  ship: 'gad:supply:stock:transfer:ship',
  receive: 'gad:supply:stock:transfer:receive',
  cancel: 'gad:supply:stock:transfer:cancel'
} as const

const ACTION_PERMISSIONS: Record<StockTransferActionCode, string> = {
  VIEW: PERM.query,
  EDIT: PERM.add,
  SUBMIT: PERM.add,
  CONFIRM: PERM.review,
  REJECT: PERM.review,
  SHIP: PERM.ship,
  RECEIVE: PERM.receive,
  CANCEL: PERM.cancel,
  REMOVE: PERM.add
}

const ACTION_LABELS: Record<StockTransferActionCode, string> = {
  VIEW: '详情',
  EDIT: '编辑',
  SUBMIT: '提交',
  CONFIRM: '审批通过',
  REJECT: '驳回',
  SHIP: '发运',
  RECEIVE: '签收',
  CANCEL: '取消',
  REMOVE: '删除'
}

const DIGITS_PATTERN = /^\d+$/
const DECIMAL_PATTERN = /^\d+(\.\d+)?$/

function isPositiveDecimal(value: string): boolean {
  const text = value.trim()
  return DECIMAL_PATTERN.test(text) && Number(text) > 0
}

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  const message = normalized.message || '操作失败，请刷新后重试'
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

function requiredTextValidator(label: string): (text: string) => true | string {
  return (text: string) => {
    const value = String(text ?? '').trim()
    if (value === '') return `${label}不能为空`
    if (value.length > 500) return `${label}最多 500 字符`
    return true
  }
}

function optionalTextValidator(label: string): (text: string) => true | string {
  return (text: string) => {
    const value = String(text ?? '').trim()
    return value.length <= 500 ? true : `${label}最多 500 字符`
  }
}

function reviewResultLabel(value?: string | null): string {
  if (value === 'APPROVED') return '通过'
  if (value === 'REJECTED') return '驳回'
  return value || '—'
}

const query = reactive<{
  pageNum: number
  pageSize: number
  status: StockTransferStatus | ''
  sourceLocationId: string
  targetLocationId: string
  applicantId: string
  keyword: string
}>({
  pageNum: 1,
  pageSize: 10,
  status: '',
  sourceLocationId: '',
  targetLocationId: '',
  applicantId: '',
  keyword: ''
})
const dateRange = ref<[string, string] | null>(null)

const loading = ref(false)
const rows = ref<StockTransferVO[]>([])
const total = ref(0)
let listSeq = 0

const canUseActionColumn = computed<boolean>(() => checkPermi(Object.values(ACTION_PERMISSIONS)))

async function loadList(): Promise<void> {
  if (companyKey.value === '') return
  const seq = listSeq + 1
  listSeq = seq
  loading.value = true
  try {
    const page = await listStockTransfers({
      companyId: companyKey.value,
      status: query.status || undefined,
      sourceLocationId: query.sourceLocationId.trim() || undefined,
      targetLocationId: query.targetLocationId.trim() || undefined,
      applicantId: query.applicantId.trim() || undefined,
      keyword: query.keyword.trim() || undefined,
      beginDate: dateRange.value?.[0],
      endDate: dateRange.value?.[1],
      pageNum: query.pageNum,
      pageSize: query.pageSize
    })
    if (seq !== listSeq) return
    rows.value = page.rows
    total.value = page.total
  } catch (error) {
    if (seq !== listSeq) return
    rows.value = []
    total.value = 0
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === listSeq) loading.value = false
  }
}

function handleSearch(): void {
  query.pageNum = 1
  void loadList()
}

function handleReset(): void {
  query.pageNum = 1
  query.pageSize = 10
  query.status = ''
  query.sourceLocationId = ''
  query.targetLocationId = ''
  query.applicantId = ''
  query.keyword = ''
  dateRange.value = null
  void loadList()
}

function handleSizeChange(size: number): void {
  query.pageSize = size
  query.pageNum = 1
  void loadList()
}

function handleCurrentChange(page: number): void {
  query.pageNum = page
  void loadList()
}

function canRow(row: StockTransferVO, code: StockTransferActionCode): boolean {
  return (row.availableActions ?? []).includes(code) && checkPermi([ACTION_PERMISSIONS[code]])
}

function visibleActions(row: StockTransferVO): StockTransferActionCode[] {
  return (row.availableActions ?? []).filter(
    (code: StockTransferActionCode) => code !== 'VIEW' && canRow(row, code)
  )
}

const actionBusy = ref('')

async function runAction(row: StockTransferVO, code: StockTransferActionCode): Promise<void> {
  if (actionBusy.value !== '') return
  if (code === 'VIEW') {
    await openDetail(row.id)
    return
  }
  if (code === 'EDIT') {
    await openEdit(row.id)
    return
  }
  if (code === 'RECEIVE') {
    await openReceive(row.id)
    return
  }
  const companyId = companyKey.value
  actionBusy.value = `${row.id}:${code}`
  try {
    if (code === 'SUBMIT') {
      await ElMessageBox.confirm(`提交调拨单 ${row.transferNo}？提交后进入审批。`, '提交确认', {
        confirmButtonText: '提交',
        cancelButtonText: '取消',
        type: 'warning'
      })
      await submitStockTransfer(row.id, companyId)
    } else if (code === 'CONFIRM') {
      const { value } = await ElMessageBox.prompt(`审批通过调拨单 ${row.transferNo}，审批意见选填。`, '审批通过', {
        inputType: 'textarea',
        inputPlaceholder: '审批意见（选填）',
        inputValidator: optionalTextValidator('审批意见')
      })
      await approveStockTransfer(row.id, companyId, String(value ?? '').trim() || undefined)
    } else if (code === 'REJECT') {
      const { value } = await ElMessageBox.prompt(`驳回调拨单 ${row.transferNo}，驳回原因必填。`, '驳回', {
        inputType: 'textarea',
        inputPlaceholder: '驳回原因（必填）',
        inputValidator: requiredTextValidator('驳回原因')
      })
      await rejectStockTransfer(row.id, companyId, String(value ?? '').trim())
    } else if (code === 'SHIP') {
      await ElMessageBox.confirm(
        `发运调拨单 ${row.transferNo}？将扣减调出仓可用量并逐行落调拨出库流水，确认执行？`,
        '发运确认',
        { confirmButtonText: '发运', cancelButtonText: '取消', type: 'warning' }
      )
      await shipStockTransfer(row.id, companyId)
    } else if (code === 'CANCEL') {
      const { value } = await ElMessageBox.prompt(`取消调拨单 ${row.transferNo}，取消原因必填。`, '取消调拨单', {
        inputType: 'textarea',
        inputPlaceholder: '取消原因（必填）',
        inputValidator: requiredTextValidator('取消原因')
      })
      await cancelStockTransfer(row.id, companyId, String(value ?? '').trim())
    } else if (code === 'REMOVE') {
      await ElMessageBox.confirm(`删除草稿调拨单 ${row.transferNo}？`, '删除确认', {
        confirmButtonText: '删除',
        cancelButtonText: '取消',
        type: 'warning'
      })
      await removeStockTransfer(row.id, companyId)
    }
    ElMessage.success('操作成功')
    await loadList()
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    ElMessage.error(errorMessage(error))
    await loadList()
  } finally {
    actionBusy.value = ''
  }
}

// ---------------------------------------------------------------- 新建 / 编辑

interface TransferLineForm {
  itemId: string
  lotNo: string
  transferQty: string
  remark: string
}

const editVisible = ref(false)
const editMode = ref<'create' | 'edit'>('create')
const editId = ref<Id>('')
const saving = ref(false)
const itemLoading = ref(false)
const itemOptions = ref<SupplyItem[]>([])

const editForm = reactive<{
  transferDate: string
  sourceLocationId: string
  targetLocationId: string
  applicantId: string
  transferReason: string
  remark: string
  lines: TransferLineForm[]
}>({
  transferDate: '',
  sourceLocationId: '',
  targetLocationId: '',
  applicantId: '',
  transferReason: '',
  remark: '',
  lines: []
})

async function searchItems(keyword: string): Promise<void> {
  if (companyKey.value === '') return
  itemLoading.value = true
  try {
    itemOptions.value = await listItemOptions({ companyId: companyKey.value, keyword, limit: 50 })
  } catch {
    itemOptions.value = []
  } finally {
    itemLoading.value = false
  }
}

function mergeLineItemOptions(lines: StockTransferLineVO[]): void {
  const merged = [...itemOptions.value]
  for (const line of lines) {
    if (line.itemId && !merged.some((item: SupplyItem) => item.id === line.itemId)) {
      merged.push({
        id: line.itemId,
        companyId: companyKey.value,
        categoryId: '',
        itemCode: line.itemCode ?? line.itemId,
        itemName: line.itemName ?? '',
        status: 'ACTIVE'
      })
    }
  }
  itemOptions.value = merged
}

function openCreate(): void {
  if (companyKey.value === '') return
  editMode.value = 'create'
  editId.value = ''
  Object.assign(editForm, {
    transferDate: '',
    sourceLocationId: '',
    targetLocationId: '',
    applicantId: '',
    transferReason: '',
    remark: '',
    lines: [{ itemId: '', lotNo: '', transferQty: '', remark: '' }]
  })
  editVisible.value = true
  void searchItems('')
}

async function openEdit(id: Id): Promise<void> {
  if (companyKey.value === '') return
  actionBusy.value = `${id}:EDIT`
  try {
    const detail = await getStockTransfer(id, companyKey.value)
    editMode.value = 'edit'
    editId.value = detail.id
    Object.assign(editForm, {
      transferDate: formatDateTimeInput(detail.transferDate),
      sourceLocationId: detail.sourceLocationId ?? '',
      targetLocationId: detail.targetLocationId ?? '',
      applicantId: detail.applicantId ?? '',
      transferReason: detail.transferReason ?? '',
      remark: detail.remark ?? '',
      lines: (detail.lines ?? []).map((line: StockTransferLineVO) => ({
        itemId: line.itemId,
        lotNo: line.lotNo ?? '',
        transferQty: line.transferQty ?? '',
        remark: line.remark ?? ''
      }))
    })
    await searchItems('')
    mergeLineItemOptions(detail.lines ?? [])
    editVisible.value = true
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actionBusy.value = ''
  }
}

function formatDateTimeInput(value?: string | null): string {
  if (!value) return ''
  return value.replace('T', ' ').slice(0, 19)
}

function addLine(): void {
  if (editForm.lines.length >= 100) {
    ElMessage.warning('调拨明细最多 100 行')
    return
  }
  editForm.lines.push({ itemId: '', lotNo: '', transferQty: '', remark: '' })
}

function removeLine(index: number): void {
  editForm.lines.splice(index, 1)
}

function validateTransferForm(): string {
  const source = editForm.sourceLocationId.trim()
  const target = editForm.targetLocationId.trim()
  if (!DIGITS_PATTERN.test(source)) return '请填写调出仓位 ID（数字）'
  if (!DIGITS_PATTERN.test(target)) return '请填写调入仓位 ID（数字）'
  if (source === target) return '调出仓位与调入仓位不能相同'
  if (editForm.applicantId.trim() !== '' && !DIGITS_PATTERN.test(editForm.applicantId.trim())) {
    return '申请人 ID 必须为数字'
  }
  if (editForm.transferReason.trim() === '') return '请填写调拨原因'
  if (editForm.transferReason.trim().length > 500) return '调拨原因最多 500 字符'
  if (editForm.remark.trim().length > 500) return '备注最多 500 字符'
  if (editForm.lines.length === 0) return '请至少填写一行调拨明细'
  if (editForm.lines.length > 100) return '调拨明细最多 100 行'
  for (let index = 0; index < editForm.lines.length; index += 1) {
    const line = editForm.lines[index]
    const lineNo = index + 1
    if (line.itemId.trim() === '') return `第 ${lineNo} 行缺少物品`
    if (!isPositiveDecimal(line.transferQty)) return `第 ${lineNo} 行调拨数量必须为大于 0 的数字`
    if (line.lotNo.trim().length > 64) return `第 ${lineNo} 行批次号最多 64 字符`
    if (line.remark.trim().length > 300) return `第 ${lineNo} 行备注最多 300 字符`
  }
  return ''
}

async function saveTransfer(): Promise<void> {
  if (saving.value) return
  const invalid = validateTransferForm()
  if (invalid !== '') {
    ElMessage.warning(invalid)
    return
  }
  const payload: StockTransferUpsertPayload = {
    companyId: companyKey.value,
    transferDate: editForm.transferDate.trim() || null,
    sourceLocationId: editForm.sourceLocationId.trim(),
    targetLocationId: editForm.targetLocationId.trim(),
    applicantId: editForm.applicantId.trim() || null,
    transferReason: editForm.transferReason.trim(),
    remark: editForm.remark.trim() || null,
    lines: editForm.lines.map((line: TransferLineForm) => ({
      itemId: line.itemId.trim(),
      lotNo: line.lotNo.trim() || null,
      transferQty: line.transferQty.trim(),
      remark: line.remark.trim() || null
    }))
  }
  saving.value = true
  try {
    if (editMode.value === 'create') {
      await createStockTransfer(payload)
      ElMessage.success('调拨单已创建（草稿）')
    } else {
      await updateStockTransfer(editId.value, payload)
      ElMessage.success('调拨单已保存')
    }
    editVisible.value = false
    await loadList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    saving.value = false
  }
}

// ---------------------------------------------------------------- 签收

interface ReceiveLineForm {
  lineId: string
  lineNo: number | null
  itemCode: string
  itemName: string
  lotNo: string
  unitCode: string
  shippedQty: string
  receivedQty: string
  remainingText: string
  maxQty: number
  inputQty: string
  remark: string
}

const receiveVisible = ref(false)
const receiveSaving = ref(false)
const receiveTarget = ref<StockTransferVO | null>(null)
const receiveLines = ref<ReceiveLineForm[]>([])

function remainingOf(line: StockTransferLineVO): number {
  const shipped = Number(line.shippedQty ?? 0)
  const received = Number(line.receivedQty ?? 0)
  if (!Number.isFinite(shipped) || !Number.isFinite(received)) return 0
  return shipped - received
}

function formatQtyNumber(value: number): string {
  return String(Number(value.toFixed(6)))
}

async function openReceive(id: Id): Promise<void> {
  if (companyKey.value === '') return
  actionBusy.value = `${id}:RECEIVE`
  try {
    const detail = await getStockTransfer(id, companyKey.value)
    const eligible = (detail.lines ?? []).filter(
      (line: StockTransferLineVO) =>
        (line.lineStatus === 'SHIPPED' || line.lineStatus === 'PARTIAL') && remainingOf(line) > 0
    )
    if (eligible.length === 0) {
      ElMessage.warning('该调拨单没有可签收的明细行，请刷新后重试')
      return
    }
    receiveTarget.value = detail
    receiveLines.value = eligible.map((line: StockTransferLineVO) => {
      const remaining = remainingOf(line)
      const remainingText = formatQtyNumber(remaining)
      return {
        lineId: line.id,
        lineNo: line.lineNo ?? null,
        itemCode: line.itemCode ?? '',
        itemName: line.itemName ?? '',
        lotNo: line.lotNo ?? '',
        unitCode: line.unitCode ?? '',
        shippedQty: line.shippedQty ?? '0',
        receivedQty: line.receivedQty ?? '0',
        remainingText,
        maxQty: remaining,
        inputQty: remainingText,
        remark: ''
      }
    })
    receiveVisible.value = true
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actionBusy.value = ''
  }
}

async function submitReceive(): Promise<void> {
  if (receiveSaving.value) return
  const items: StockTransferReceiveItem[] = []
  for (let index = 0; index < receiveLines.value.length; index += 1) {
    const line = receiveLines.value[index]
    const qtyText = line.inputQty.trim()
    if (qtyText === '') continue
    const label = line.lineNo === null ? `第 ${index + 1} 行` : `第 ${line.lineNo} 行`
    if (!isPositiveDecimal(qtyText)) {
      ElMessage.warning(`${label}接收数量必须为大于 0 的数字`)
      return
    }
    if (Number(qtyText) > line.maxQty + 1e-9) {
      ElMessage.warning(`${label}接收数量不能超过待接收数量 ${line.remainingText}`)
      return
    }
    if (line.remark.trim().length > 300) {
      ElMessage.warning(`${label}备注最多 300 字符`)
      return
    }
    items.push({
      lineId: line.lineId,
      receivedQty: qtyText,
      remark: line.remark.trim() || null
    })
  }
  if (items.length === 0) {
    ElMessage.warning('请至少填写一行接收数量')
    return
  }
  if (!receiveTarget.value) return
  receiveSaving.value = true
  try {
    await receiveStockTransfer(receiveTarget.value.id, companyKey.value, { items })
    ElMessage.success('签收成功')
    receiveVisible.value = false
    await loadList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    receiveSaving.value = false
  }
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<StockTransferVO | null>(null)
let detailSeq = 0

async function openDetail(id: Id): Promise<void> {
  if (companyKey.value === '') return
  const seq = detailSeq + 1
  detailSeq = seq
  detail.value = null
  detailVisible.value = true
  detailLoading.value = true
  try {
    const [result, actions] = await Promise.all([
      getStockTransfer(id, companyKey.value),
      getStockTransferActions(id, companyKey.value)
    ])
    if (seq !== detailSeq) return
    detail.value = { ...result, availableActions: actions }
  } catch (error) {
    if (seq !== detailSeq) return
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === detailSeq) detailLoading.value = false
  }
}

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  listSeq += 1
  detailSeq += 1
  detailVisible.value = false
  detail.value = null
  editVisible.value = false
  receiveVisible.value = false
  receiveTarget.value = null
  receiveLines.value = []
  actionBusy.value = ''
  query.pageNum = 1
  rows.value = []
  total.value = 0
  if (value !== '') void loadList()
})

onMounted(() => {
  if (companyKey.value !== '') void loadList()
})
</script>

<template>
  <div class="app-container purchase-stock-transfer">

    <el-form :inline="true" :model="query" class="st__filters" @submit.prevent>
      <el-form-item label="状态">
        <el-select v-model="query.status" clearable placeholder="全部" style="width: 130px">
          <el-option
            v-for="option in STOCK_TRANSFER_STATUS_OPTIONS"
            :key="option.value"
            :label="option.label"
            :value="option.value"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="关键词">
        <el-input v-model="query.keyword" clearable placeholder="单号/原因" style="width: 160px" />
      </el-form-item>
      <el-form-item label="调出仓位">
        <el-input v-model="query.sourceLocationId" clearable placeholder="仓位 ID" style="width: 110px" />
      </el-form-item>
      <el-form-item label="调入仓位">
        <el-input v-model="query.targetLocationId" clearable placeholder="仓位 ID" style="width: 110px" />
      </el-form-item>
      <el-form-item label="申请人">
        <GadRefInput v-model="query.applicantId" kind="user" :company-id="companyKey" clearable placeholder="请选择申请人" style="width: 110px" />
      </el-form-item>
      <el-form-item label="申请时间">
        <el-date-picker
          v-model="dateRange"
          type="datetimerange"
          value-format="YYYY-MM-DD HH:mm:ss"
          start-placeholder="开始"
          end-placeholder="结束"
          style="width: 340px"
        />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleSearch">查询</el-button>
        <el-button icon="Refresh" @click="handleReset">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="st__toolbar">
      <el-col :span="1.5">
        <el-button v-if="checkPermi([PERM.add])" type="primary" plain icon="Plus" @click="openCreate">
          新增调拨单
        </el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button icon="Refresh" @click="loadList">刷新</el-button>
      </el-col>
    </el-row>

    <el-table v-loading="loading" :data="rows" row-key="id" border>
      <el-table-column prop="transferNo" label="调拨单号" min-width="170" show-overflow-tooltip />
      <el-table-column label="调拨日期" width="170">
        <template #default="{ row }">{{ formatDateTime(row.transferDate) }}</template>
      </el-table-column>
      <el-table-column prop="sourceLocationId" label="调出仓位" width="110" />
      <el-table-column prop="targetLocationId" label="调入仓位" width="110" />
      <el-table-column prop="transferReason" label="调拨原因" min-width="160" show-overflow-tooltip />
      <el-table-column label="状态" width="100" align="center">
        <template #default="{ row }">
          <el-tag :type="stockTransferStatusTagType(row.status)" size="small">
            {{ stockTransferStatusLabel(row.status) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="审核结论" width="90" align="center">
        <template #default="{ row }">{{ reviewResultLabel(row.reviewResult) }}</template>
      </el-table-column>
      <el-table-column label="创建时间" width="170">
        <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
      </el-table-column>
      <el-table-column v-if="canUseActionColumn" label="操作" width="300" fixed="right">
        <template #default="{ row }">
          <el-button
            v-if="checkPermi([PERM.query])"
            link
            type="primary"
            :disabled="actionBusy !== ''"
            @click="openDetail(row.id)"
          >
            详情
          </el-button>
          <el-button
            v-for="code in visibleActions(row)"
            :key="code"
            link
            :type="code === 'CANCEL' || code === 'REJECT' || code === 'REMOVE' ? 'danger' : 'primary'"
            :disabled="actionBusy !== ''"
            @click="runAction(row, code)"
          >
            {{ ACTION_LABELS[code] }}
          </el-button>
        </template>
      </el-table-column>
      <template #empty>
        <el-empty :image-size="72" description="暂无调拨单" />
      </template>
    </el-table>

    <el-pagination
      :current-page="query.pageNum"
      :page-size="query.pageSize"
      :total="total"
      :page-sizes="[10, 20, 50, 100]"
      layout="total, sizes, prev, pager, next, jumper"
      class="st__pagination"
      @size-change="handleSizeChange"
      @current-change="handleCurrentChange"
    />

    <!-- 新建 / 编辑调拨单 -->
    <el-dialog
      v-model="editVisible"
      :title="editMode === 'create' ? '新增调拨单' : '编辑调拨单'"
      width="980px"
      :close-on-click-modal="false"
    >
      <el-form label-width="100px">
        <el-row :gutter="16">
          <el-col :span="8">
            <el-form-item label="调拨日期">
              <el-date-picker
                v-model="editForm.transferDate"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                placeholder="留空默认当前时间"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="调出仓位" required>
              <el-input v-model="editForm.sourceLocationId" maxlength="20" placeholder="调出仓位 ID" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="调入仓位" required>
              <el-input v-model="editForm.targetLocationId" maxlength="20" placeholder="调入仓位 ID" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="8">
            <el-form-item label="申请人">
              <GadRefInput v-model="editForm.applicantId" kind="user" :company-id="companyKey" clearable placeholder="请选择申请人" />
            </el-form-item>
          </el-col>
          <el-col :span="16">
            <el-form-item label="调拨原因" required>
              <el-input
                v-model="editForm.transferReason"
                type="textarea"
                :rows="2"
                maxlength="500"
                show-word-limit
                placeholder="调拨原因必填"
              />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="备注">
          <el-input v-model="editForm.remark" type="textarea" :rows="2" maxlength="500" show-word-limit />
        </el-form-item>
        <el-form-item label="调拨明细" required>
          <el-table :data="editForm.lines" border size="small">
            <el-table-column label="物品" min-width="230">
              <template #default="{ row }">
                <el-select
                  v-model="row.itemId"
                  filterable
                  remote
                  :remote-method="searchItems"
                  :loading="itemLoading"
                  placeholder="搜索并选择物品"
                  style="width: 100%"
                >
                  <el-option
                    v-for="item in itemOptions"
                    :key="item.id"
                    :label="`${item.itemCode} ${item.itemName}`"
                    :value="item.id"
                  />
                </el-select>
              </template>
            </el-table-column>
            <el-table-column label="批次号" width="140">
              <template #default="{ row }">
                <el-input v-model="row.lotNo" maxlength="64" placeholder="无批次留空" />
              </template>
            </el-table-column>
            <el-table-column label="调拨数量" width="130">
              <template #default="{ row }">
                <el-input v-model="row.transferQty" placeholder="大于 0 的数字" />
              </template>
            </el-table-column>
            <el-table-column label="备注" min-width="140">
              <template #default="{ row }">
                <el-input v-model="row.remark" maxlength="300" placeholder="选填" />
              </template>
            </el-table-column>
            <el-table-column width="70" align="center">
              <template #default="{ $index }">
                <el-button link type="danger" @click="removeLine($index)">移除</el-button>
              </template>
            </el-table-column>
          </el-table>
          <el-button size="small" style="margin-top: 8px" :disabled="editForm.lines.length >= 100" @click="addLine">
            添加明细行
          </el-button>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="saveTransfer">保存</el-button>
      </template>
    </el-dialog>

    <!-- 签收 -->
    <el-dialog
      v-model="receiveVisible"
      :title="`调拨签收 - ${receiveTarget?.transferNo ?? ''}`"
      width="960px"
      :close-on-click-modal="false"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="st__alert"
        title="支持分批签收：每行本次接收数量不得超过待接收数量，未填写数量的行视为本次不接收。"
      />
      <el-table :data="receiveLines" border size="small">
        <el-table-column prop="lineNo" label="行号" width="60" align="center" />
        <el-table-column label="物品" min-width="170">
          <template #default="{ row }">{{ row.itemCode }} {{ row.itemName }}</template>
        </el-table-column>
        <el-table-column prop="lotNo" label="批次" width="110" />
        <el-table-column prop="shippedQty" label="已发运" width="90" />
        <el-table-column prop="receivedQty" label="已接收" width="90" />
        <el-table-column prop="remainingText" label="待接收" width="90" />
        <el-table-column label="本次接收数量" width="140">
          <template #default="{ row }">
            <el-input v-model="row.inputQty" placeholder="留空不接收" />
          </template>
        </el-table-column>
        <el-table-column label="备注" min-width="130">
          <template #default="{ row }">
            <el-input v-model="row.remark" maxlength="300" />
          </template>
        </el-table-column>
      </el-table>
      <template #footer>
        <el-button @click="receiveVisible = false">取消</el-button>
        <el-button type="primary" :loading="receiveSaving" @click="submitReceive">确认签收</el-button>
      </template>
    </el-dialog>

    <!-- 详情 -->
    <el-drawer v-model="detailVisible" :title="`调拨单详情 - ${detail?.transferNo ?? ''}`" size="720px">
      <div v-loading="detailLoading">
        <template v-if="detail">
          <el-descriptions :column="2" border class="st__desc">
            <el-descriptions-item label="调拨单号">{{ detail.transferNo }}</el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag :type="stockTransferStatusTagType(detail.status)" size="small">
                {{ stockTransferStatusLabel(detail.status) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="调拨日期">{{ formatDateTime(detail.transferDate) }}</el-descriptions-item>
            <el-descriptions-item label="申请人"><GadRefLabel kind="person" :value="detail.applicantId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="调出仓位">{{ detail.sourceLocationId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="调入仓位">{{ detail.targetLocationId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="调拨原因" :span="2">{{ detail.transferReason || '—' }}</el-descriptions-item>
            <el-descriptions-item label="审核结论">{{ reviewResultLabel(detail.reviewResult) }}</el-descriptions-item>
            <el-descriptions-item label="审核意见">{{ detail.reviewComment || '—' }}</el-descriptions-item>
            <el-descriptions-item label="发运人"><GadRefLabel kind="person" :value="detail.shippedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="发运时间">{{ formatDateTime(detail.shippedAt) }}</el-descriptions-item>
            <el-descriptions-item label="签收人"><GadRefLabel kind="person" :value="detail.receivedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="签收时间">{{ formatDateTime(detail.receivedAt) }}</el-descriptions-item>
            <el-descriptions-item label="备注" :span="2">{{ detail.remark || '—' }}</el-descriptions-item>
            <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
            <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
          </el-descriptions>
          <el-table :data="detail.lines || []" border size="small">
            <el-table-column prop="lineNo" label="行号" width="60" align="center" />
            <el-table-column prop="itemCode" label="物品编码" width="130" />
            <el-table-column prop="itemName" label="物品名称" min-width="140" show-overflow-tooltip />
            <el-table-column prop="lotNo" label="批次" width="110" />
            <el-table-column prop="unitCode" label="单位" width="70" />
            <el-table-column prop="transferQty" label="调拨数量" width="90" />
            <el-table-column prop="shippedQty" label="已发运" width="90" />
            <el-table-column prop="receivedQty" label="已签收" width="90" />
            <el-table-column prop="unitCost" label="单位成本" width="90" />
            <el-table-column label="行状态" width="90">
              <template #default="{ row }">{{ stockTransferLineStatusLabel(row.lineStatus) }}</template>
            </el-table-column>
          </el-table>
        </template>
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.purchase-stock-transfer {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.st__filters {
  margin-top: 0;
}

.st__toolbar {
  margin-bottom: 8px;
}

.st__pagination {
  margin-top: 8px;
  justify-content: flex-end;
}

.st__desc {
  margin-bottom: 12px;
}

.st__alert {
  margin-bottom: 8px;
}
</style>
