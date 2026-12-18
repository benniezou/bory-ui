<script setup name="GadPurchaseStockCount" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import {
  approveStockCount,
  cancelStockCount,
  createStockCount,
  entryStockCount,
  getStockCount,
  getStockCountActions,
  listStockCounts,
  postStockCount,
  recountStockCount,
  rejectStockCount,
  releaseStockCount,
  removeStockCount,
  startStockCount,
  submitStockCount,
  updateStockCount
} from '@/api/gad/purchase/stock-count'
import { listItemOptions } from '@/api/gad/purchase/item'
import type { SupplyItem } from '@/types/gad/purchase/item'
import type {
  Id,
  StockCountActionCode,
  StockCountEntryItem,
  StockCountLineVO,
  StockCountRecountItem,
  StockCountScope,
  StockCountStatus,
  StockCountType,
  StockCountUpsertPayload,
  StockCountVO
} from '@/types/gad/purchase/stock-count'
import {
  STOCK_COUNT_SCOPE_OPTIONS,
  STOCK_COUNT_STATUS_OPTIONS,
  STOCK_COUNT_TYPE_OPTIONS,
  stockCountLineStatusLabel,
  stockCountScopeLabel,
  stockCountStatusLabel,
  stockCountStatusTagType,
  stockCountTypeLabel
} from '@/types/gad/purchase/stock-count'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-02.2.5 库存盘点页（menu: gad/purchase/stock-count/index）。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:supply:stock:count:list',
  query: 'gad:supply:stock:count:query',
  add: 'gad:supply:stock:count:add',
  entry: 'gad:supply:stock:count:entry',
  recheck: 'gad:supply:stock:count:recheck',
  submit: 'gad:supply:stock:count:submit',
  review: 'gad:supply:stock:count:review',
  confirm: 'gad:supply:stock:count:confirm',
  cancel: 'gad:supply:stock:count:cancel'
} as const

const ACTION_PERMISSIONS: Record<StockCountActionCode, string> = {
  VIEW: PERM.query,
  EDIT: PERM.add,
  RELEASE: PERM.add,
  START: PERM.add,
  ENTRY: PERM.entry,
  RECOUNT: PERM.recheck,
  SUBMIT: PERM.submit,
  CONFIRM: PERM.review,
  REJECT: PERM.review,
  POST: PERM.confirm,
  CANCEL: PERM.cancel,
  REMOVE: PERM.add
}

const ACTION_LABELS: Record<StockCountActionCode, string> = {
  VIEW: '详情',
  EDIT: '编辑',
  RELEASE: '发布',
  START: '开始盘点',
  ENTRY: '初盘录入',
  RECOUNT: '复盘录入',
  SUBMIT: '提交',
  CONFIRM: '审批通过',
  REJECT: '驳回',
  POST: '过账',
  CANCEL: '取消',
  REMOVE: '删除'
}

const DIGITS_PATTERN = /^\d+$/
const DECIMAL_PATTERN = /^\d+(\.\d+)?$/

function isNonNegativeDecimal(value: string): boolean {
  const text = value.trim()
  return DECIMAL_PATTERN.test(text)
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

function formatDateTimeInput(value?: string | null): string {
  if (!value) return ''
  return value.replace('T', ' ').slice(0, 19)
}

const query = reactive<{
  pageNum: number
  pageSize: number
  status: StockCountStatus | ''
  countType: StockCountType | ''
  countScope: StockCountScope | ''
  locationId: string
  ownerId: string
  keyword: string
}>({
  pageNum: 1,
  pageSize: 10,
  status: '',
  countType: '',
  countScope: '',
  locationId: '',
  ownerId: '',
  keyword: ''
})
const dateRange = ref<[string, string] | null>(null)

const loading = ref(false)
const rows = ref<StockCountVO[]>([])
const total = ref(0)
let listSeq = 0

const canUseActionColumn = computed<boolean>(() => checkPermi(Object.values(ACTION_PERMISSIONS)))

async function loadList(): Promise<void> {
  if (companyKey.value === '') return
  const seq = listSeq + 1
  listSeq = seq
  loading.value = true
  try {
    const page = await listStockCounts({
      companyId: companyKey.value,
      status: query.status || undefined,
      countType: query.countType || undefined,
      countScope: query.countScope || undefined,
      locationId: query.locationId.trim() || undefined,
      ownerId: query.ownerId.trim() || undefined,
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
  query.countType = ''
  query.countScope = ''
  query.locationId = ''
  query.ownerId = ''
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

function canRow(row: StockCountVO, code: StockCountActionCode): boolean {
  return (row.availableActions ?? []).includes(code) && checkPermi([ACTION_PERMISSIONS[code]])
}

function visibleActions(row: StockCountVO): StockCountActionCode[] {
  return (row.availableActions ?? []).filter(
    (code: StockCountActionCode) => code !== 'VIEW' && canRow(row, code)
  )
}

const actionBusy = ref('')

async function runAction(row: StockCountVO, code: StockCountActionCode): Promise<void> {
  if (actionBusy.value !== '') return
  if (code === 'VIEW') {
    await openDetail(row.id)
    return
  }
  if (code === 'EDIT') {
    await openEdit(row.id)
    return
  }
  if (code === 'RELEASE' && row.countScope === 'ITEM') {
    await openRelease(row)
    return
  }
  if (code === 'ENTRY') {
    await openEntry(row.id)
    return
  }
  if (code === 'RECOUNT') {
    await openRecount(row.id)
    return
  }
  const companyId = companyKey.value
  actionBusy.value = `${row.id}:${code}`
  try {
    if (code === 'RELEASE') {
      await ElMessageBox.confirm(`发布盘点单 ${row.countNo}？将按盘点范围生成盘点快照行。`, '发布确认', {
        confirmButtonText: '发布',
        cancelButtonText: '取消',
        type: 'warning'
      })
      await releaseStockCount(row.id, companyId)
    } else if (code === 'START') {
      await ElMessageBox.confirm(`开始盘点单 ${row.countNo}？开始后即可录入盘点数量。`, '开始盘点', {
        confirmButtonText: '开始',
        cancelButtonText: '取消',
        type: 'warning'
      })
      await startStockCount(row.id, companyId)
    } else if (code === 'SUBMIT') {
      await ElMessageBox.confirm(
        `提交盘点单 ${row.countNo}？所有明细须完成初盘，差异行须完成复盘并填写差异原因。`,
        '提交确认',
        { confirmButtonText: '提交', cancelButtonText: '取消', type: 'warning' }
      )
      await submitStockCount(row.id, companyId)
    } else if (code === 'CONFIRM') {
      const { value } = await ElMessageBox.prompt(`审批通过盘点单 ${row.countNo}，审批意见选填。`, '审批通过', {
        inputType: 'textarea',
        inputPlaceholder: '审批意见（选填）',
        inputValidator: optionalTextValidator('审批意见')
      })
      await approveStockCount(row.id, companyId, String(value ?? '').trim() || undefined)
    } else if (code === 'REJECT') {
      const { value } = await ElMessageBox.prompt(`驳回盘点单 ${row.countNo}，驳回原因必填。`, '驳回', {
        inputType: 'textarea',
        inputPlaceholder: '驳回原因（必填）',
        inputValidator: requiredTextValidator('驳回原因')
      })
      await rejectStockCount(row.id, companyId, String(value ?? '').trim())
    } else if (code === 'POST') {
      await ElMessageBox.confirm(
        `过账盘点单 ${row.countNo}？将按盘点差异调整库存余额并写入库存流水，确认执行？`,
        '过账确认',
        { confirmButtonText: '过账', cancelButtonText: '取消', type: 'warning' }
      )
      await postStockCount(row.id, companyId)
    } else if (code === 'CANCEL') {
      const { value } = await ElMessageBox.prompt(`取消盘点单 ${row.countNo}，取消原因必填。`, '取消盘点单', {
        inputType: 'textarea',
        inputPlaceholder: '取消原因（必填）',
        inputValidator: requiredTextValidator('取消原因')
      })
      await cancelStockCount(row.id, companyId, String(value ?? '').trim())
    } else if (code === 'REMOVE') {
      await ElMessageBox.confirm(`删除草稿盘点单 ${row.countNo}？`, '删除确认', {
        confirmButtonText: '删除',
        cancelButtonText: '取消',
        type: 'warning'
      })
      await removeStockCount(row.id, companyId)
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

// ---------------------------------------------------------------- 物品远程选项

const itemLoading = ref(false)
const itemOptions = ref<SupplyItem[]>([])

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

// ---------------------------------------------------------------- 新建 / 编辑

const editVisible = ref(false)
const editMode = ref<'create' | 'edit'>('create')
const editId = ref<Id>('')
const saving = ref(false)

const editForm = reactive<{
  countType: StockCountType
  countScope: StockCountScope
  locationId: string
  categoryId: string
  plannedAt: string
  freezeStock: boolean
  ownerId: string
  remark: string
}>({
  countType: 'TEMPORARY',
  countScope: 'LOCATION',
  locationId: '',
  categoryId: '',
  plannedAt: '',
  freezeStock: true,
  ownerId: '',
  remark: ''
})

function openCreate(): void {
  if (companyKey.value === '') return
  editMode.value = 'create'
  editId.value = ''
  Object.assign(editForm, {
    countType: 'TEMPORARY' as StockCountType,
    countScope: 'LOCATION' as StockCountScope,
    locationId: '',
    categoryId: '',
    plannedAt: '',
    freezeStock: true,
    ownerId: '',
    remark: ''
  })
  editVisible.value = true
}

async function openEdit(id: Id): Promise<void> {
  if (companyKey.value === '') return
  actionBusy.value = `${id}:EDIT`
  try {
    const detail = await getStockCount(id, companyKey.value)
    editMode.value = 'edit'
    editId.value = detail.id
    Object.assign(editForm, {
      countType: detail.countType ?? 'TEMPORARY',
      countScope: detail.countScope ?? 'LOCATION',
      locationId: detail.locationId ?? '',
      categoryId: detail.categoryId ?? '',
      plannedAt: formatDateTimeInput(detail.plannedAt),
      freezeStock:
        detail.freezeStock === undefined || detail.freezeStock === null
          ? true
          : Number(detail.freezeStock) === 1,
      ownerId: detail.ownerId ?? '',
      remark: detail.remark ?? ''
    })
    editVisible.value = true
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actionBusy.value = ''
  }
}

function validateCountForm(): string {
  if (editForm.countScope === 'LOCATION') {
    if (!DIGITS_PATTERN.test(editForm.locationId.trim())) return '按仓位盘点时必须填写仓位 ID（数字）'
  }
  if (editForm.countScope === 'CATEGORY') {
    if (!DIGITS_PATTERN.test(editForm.categoryId.trim())) return '按物品分类盘点时必须填写分类 ID（数字）'
  }
  if (editForm.locationId.trim() !== '' && !DIGITS_PATTERN.test(editForm.locationId.trim())) {
    return '仓位 ID 必须为数字'
  }
  if (editForm.categoryId.trim() !== '' && !DIGITS_PATTERN.test(editForm.categoryId.trim())) {
    return '分类 ID 必须为数字'
  }
  if (editForm.ownerId.trim() !== '' && !DIGITS_PATTERN.test(editForm.ownerId.trim())) {
    return '负责人 ID 必须为数字'
  }
  if (editForm.remark.trim().length > 500) return '备注最多 500 字符'
  return ''
}

async function saveCount(): Promise<void> {
  if (saving.value) return
  const invalid = validateCountForm()
  if (invalid !== '') {
    ElMessage.warning(invalid)
    return
  }
  const payload: StockCountUpsertPayload = {
    companyId: companyKey.value,
    countType: editForm.countType,
    countScope: editForm.countScope,
    locationId: editForm.locationId.trim() || null,
    categoryId: editForm.categoryId.trim() || null,
    plannedAt: editForm.plannedAt.trim() || null,
    freezeStock: editForm.freezeStock ? 1 : 0,
    ownerId: editForm.ownerId.trim() || null,
    remark: editForm.remark.trim() || null
  }
  saving.value = true
  try {
    if (editMode.value === 'create') {
      await createStockCount(payload)
      ElMessage.success('盘点单已创建（草稿）')
    } else {
      await updateStockCount(editId.value, payload)
      ElMessage.success('盘点单已保存')
    }
    editVisible.value = false
    await loadList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    saving.value = false
  }
}

// ---------------------------------------------------------------- 按指定物品发布

const releaseVisible = ref(false)
const releaseSaving = ref(false)
const releaseTarget = ref<StockCountVO | null>(null)
const releaseItemIds = ref<Id[]>([])

async function openRelease(row: StockCountVO): Promise<void> {
  if (companyKey.value === '') return
  releaseTarget.value = row
  releaseItemIds.value = []
  releaseVisible.value = true
  await searchItems('')
}

async function submitRelease(): Promise<void> {
  if (releaseSaving.value || !releaseTarget.value) return
  if (releaseItemIds.value.length === 0) {
    ElMessage.warning('按指定物品盘点发布时必须至少选择一个物品')
    return
  }
  releaseSaving.value = true
  try {
    await releaseStockCount(releaseTarget.value.id, companyKey.value, releaseItemIds.value)
    ElMessage.success('盘点任务已发布')
    releaseVisible.value = false
    await loadList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    releaseSaving.value = false
  }
}

// ---------------------------------------------------------------- 初盘录入 / 复盘录入

interface CountInputLine {
  lineId: Id
  lineNo: number | null
  itemCode: string
  itemName: string
  locationId: string
  lotNo: string
  unitCode: string
  bookQty: string | null
  inputQty: string
  differenceReason: string
}

const entryVisible = ref(false)
const entrySaving = ref(false)
const entryTarget = ref<StockCountVO | null>(null)
const entryLines = ref<CountInputLine[]>([])

const recountVisible = ref(false)
const recountSaving = ref(false)
const recountTarget = ref<StockCountVO | null>(null)
const recountLines = ref<CountInputLine[]>([])

function toInputLine(line: StockCountLineVO, qty: string): CountInputLine {
  return {
    lineId: line.id,
    lineNo: line.lineNo ?? null,
    itemCode: line.itemCode ?? '',
    itemName: line.itemName ?? '',
    locationId: line.locationId ?? '',
    lotNo: line.lotNo ?? '',
    unitCode: line.unitCode ?? '',
    bookQty: line.bookQty ?? null,
    inputQty: qty,
    differenceReason: line.differenceReason ?? ''
  }
}

async function openEntry(id: Id): Promise<void> {
  if (companyKey.value === '') return
  actionBusy.value = `${id}:ENTRY`
  try {
    const detail = await getStockCount(id, companyKey.value)
    const eligible = (detail.lines ?? []).filter(
      (line: StockCountLineVO) => line.lineStatus === 'PENDING' || line.lineStatus === 'COUNTED'
    )
    if (eligible.length === 0) {
      ElMessage.warning('该盘点单没有可录入的明细行，请刷新后重试')
      return
    }
    entryTarget.value = detail
    entryLines.value = eligible.map((line: StockCountLineVO) => toInputLine(line, line.countedQty ?? ''))
    entryVisible.value = true
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actionBusy.value = ''
  }
}

async function openRecount(id: Id): Promise<void> {
  if (companyKey.value === '') return
  actionBusy.value = `${id}:RECOUNT`
  try {
    const detail = await getStockCount(id, companyKey.value)
    const eligible = (detail.lines ?? []).filter(
      (line: StockCountLineVO) => line.lineStatus === 'COUNTED' || line.lineStatus === 'RECOUNTED'
    )
    if (eligible.length === 0) {
      ElMessage.warning('该盘点单没有可复盘的明细行，请刷新后重试')
      return
    }
    recountTarget.value = detail
    recountLines.value = eligible.map((line: StockCountLineVO) =>
      toInputLine(line, line.recountQty ?? line.countedQty ?? '')
    )
    recountVisible.value = true
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actionBusy.value = ''
  }
}

function validateInputLines(lines: CountInputLine[], actionLabel: string): string {
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    const qtyText = line.inputQty.trim()
    if (qtyText === '') continue
    const label = line.lineNo === null ? `第 ${index + 1} 行` : `第 ${line.lineNo} 行`
    if (!isNonNegativeDecimal(qtyText)) return `${label}${actionLabel}数量必须为不小于 0 的数字`
    if (line.differenceReason.trim().length > 300) return `${label}差异原因最多 300 字符`
    if (line.bookQty !== null && line.bookQty !== '') {
      const diff = Number(qtyText) - Number(line.bookQty)
      if (Number.isFinite(diff) && Math.abs(diff) > 1e-9 && line.differenceReason.trim() === '') {
        return `${label}与账面数量存在差异，请填写差异原因`
      }
    }
  }
  return ''
}

async function submitEntry(): Promise<void> {
  if (entrySaving.value || !entryTarget.value) return
  const invalid = validateInputLines(entryLines.value, '初盘')
  if (invalid !== '') {
    ElMessage.warning(invalid)
    return
  }
  const items: StockCountEntryItem[] = []
  for (const line of entryLines.value) {
    const qtyText = line.inputQty.trim()
    if (qtyText === '') continue
    items.push({
      lineId: line.lineId,
      countedQty: qtyText,
      differenceReason: line.differenceReason.trim() || null
    })
  }
  if (items.length === 0) {
    ElMessage.warning('请至少录入一行盘点数量')
    return
  }
  entrySaving.value = true
  try {
    await entryStockCount(entryTarget.value.id, companyKey.value, { items })
    ElMessage.success('初盘数据已保存')
    entryVisible.value = false
    await loadList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    entrySaving.value = false
  }
}

async function submitRecount(): Promise<void> {
  if (recountSaving.value || !recountTarget.value) return
  const invalid = validateInputLines(recountLines.value, '复盘')
  if (invalid !== '') {
    ElMessage.warning(invalid)
    return
  }
  const items: StockCountRecountItem[] = []
  for (const line of recountLines.value) {
    const qtyText = line.inputQty.trim()
    if (qtyText === '') continue
    items.push({
      lineId: line.lineId,
      recountQty: qtyText,
      differenceReason: line.differenceReason.trim() || null
    })
  }
  if (items.length === 0) {
    ElMessage.warning('请至少录入一行复盘数量')
    return
  }
  recountSaving.value = true
  try {
    await recountStockCount(recountTarget.value.id, companyKey.value, { items })
    ElMessage.success('复盘数据已保存')
    recountVisible.value = false
    await loadList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    recountSaving.value = false
  }
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<StockCountVO | null>(null)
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
      getStockCount(id, companyKey.value),
      getStockCountActions(id, companyKey.value)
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
  releaseVisible.value = false
  releaseTarget.value = null
  releaseItemIds.value = []
  entryVisible.value = false
  entryTarget.value = null
  entryLines.value = []
  recountVisible.value = false
  recountTarget.value = null
  recountLines.value = []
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
  <div class="app-container purchase-stock-count">

    <el-form :inline="true" :model="query" class="sc__filters" @submit.prevent>
      <el-form-item label="状态">
        <el-select v-model="query.status" clearable placeholder="全部" style="width: 120px">
          <el-option
            v-for="option in STOCK_COUNT_STATUS_OPTIONS"
            :key="option.value"
            :label="option.label"
            :value="option.value"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="盘点类型">
        <el-select v-model="query.countType" clearable placeholder="全部" style="width: 120px">
          <el-option
            v-for="option in STOCK_COUNT_TYPE_OPTIONS"
            :key="option.value"
            :label="option.label"
            :value="option.value"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="盘点范围">
        <el-select v-model="query.countScope" clearable placeholder="全部" style="width: 130px">
          <el-option
            v-for="option in STOCK_COUNT_SCOPE_OPTIONS"
            :key="option.value"
            :label="option.label"
            :value="option.value"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="关键词">
        <el-input v-model="query.keyword" clearable placeholder="单号/备注" style="width: 150px" />
      </el-form-item>
      <el-form-item label="仓位">
        <GadRefInput v-model="query.locationId" kind="location" domain-code="WAREHOUSE" :company-id="companyKey" clearable placeholder="请选择仓位" style="width: 110px" />
      </el-form-item>
      <el-form-item label="负责人">
        <GadRefInput v-model="query.ownerId" kind="user" :company-id="companyKey" clearable placeholder="请选择负责人" style="width: 110px" />
      </el-form-item>
      <el-form-item label="计划时间">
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

    <el-row :gutter="10" class="sc__toolbar">
      <el-col :span="1.5">
        <el-button v-if="checkPermi([PERM.add])" type="primary" plain icon="Plus" @click="openCreate">
          新增盘点单
        </el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button icon="Refresh" @click="loadList">刷新</el-button>
      </el-col>
    </el-row>

    <el-table v-loading="loading" :data="rows" row-key="id" border>
      <el-table-column prop="countNo" label="盘点单号" min-width="170" show-overflow-tooltip />
      <el-table-column label="盘点类型" width="100">
        <template #default="{ row }">{{ stockCountTypeLabel(row.countType) }}</template>
      </el-table-column>
      <el-table-column label="盘点范围" width="110">
        <template #default="{ row }">{{ stockCountScopeLabel(row.countScope) }}</template>
      </el-table-column>
      <el-table-column label="计划盘点时间" width="170">
        <template #default="{ row }">{{ formatDateTime(row.plannedAt) }}</template>
      </el-table-column>
      <el-table-column label="状态" width="100" align="center">
        <template #default="{ row }">
          <el-tag :type="stockCountStatusTagType(row.status)" size="small">
            {{ stockCountStatusLabel(row.status) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="审核结论" width="90" align="center">
        <template #default="{ row }">{{ reviewResultLabel(row.reviewResult) }}</template>
      </el-table-column>
      <el-table-column label="冻结库存" width="90" align="center">
        <template #default="{ row }">{{ row.freezeStock === 0 ? '否' : '是' }}</template>
      </el-table-column>
      <el-table-column label="创建时间" width="170">
        <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
      </el-table-column>
      <el-table-column v-if="canUseActionColumn" label="操作" width="340" fixed="right">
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
        <el-empty :image-size="72" description="暂无盘点单" />
      </template>
    </el-table>

    <el-pagination
      :current-page="query.pageNum"
      :page-size="query.pageSize"
      :total="total"
      :page-sizes="[10, 20, 50, 100]"
      layout="total, sizes, prev, pager, next, jumper"
      class="sc__pagination"
      @size-change="handleSizeChange"
      @current-change="handleCurrentChange"
    />

    <!-- 新建 / 编辑盘点单 -->
    <el-dialog
      v-model="editVisible"
      :title="editMode === 'create' ? '新增盘点单' : '编辑盘点单'"
      width="720px"
      :close-on-click-modal="false"
    >
      <el-form label-width="110px">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="盘点类型" required>
              <el-select v-model="editForm.countType" style="width: 100%">
                <el-option
                  v-for="option in STOCK_COUNT_TYPE_OPTIONS"
                  :key="option.value"
                  :label="option.label"
                  :value="option.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="盘点范围" required>
              <el-select v-model="editForm.countScope" style="width: 100%">
                <el-option
                  v-for="option in STOCK_COUNT_SCOPE_OPTIONS"
                  :key="option.value"
                  :label="option.label"
                  :value="option.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="仓位 ID" :required="editForm.countScope === 'LOCATION'">
              <GadRefInput v-model="editForm.locationId" kind="location" domain-code="WAREHOUSE" :company-id="companyKey" clearable placeholder="请选择仓位 ID" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="分类 ID" :required="editForm.countScope === 'CATEGORY'">
              <el-input
                v-model="editForm.categoryId"
                maxlength="20"
                :placeholder="editForm.countScope === 'CATEGORY' ? '按物品分类盘点必填（数字）' : '选填（数字）'"
              />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="计划盘点时间">
              <el-date-picker
                v-model="editForm.plannedAt"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                placeholder="留空默认当前时间"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="负责人">
              <GadRefInput v-model="editForm.ownerId" kind="user" :company-id="companyKey" clearable placeholder="请选择负责人" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="冻结库存">
          <el-switch v-model="editForm.freezeStock" active-text="冻结" inactive-text="不冻结" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="editForm.remark" type="textarea" :rows="2" maxlength="500" show-word-limit />
        </el-form-item>
        <el-alert
          v-if="editForm.countScope === 'ITEM'"
          type="info"
          :closable="false"
          show-icon
          title="按指定物品盘点：保存草稿后，在列表点击“发布”时选择具体物品。"
        />
      </el-form>
      <template #footer>
        <el-button @click="editVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="saveCount">保存</el-button>
      </template>
    </el-dialog>

    <!-- 按指定物品发布 -->
    <el-dialog v-model="releaseVisible" title="发布盘点任务（按指定物品）" width="560px" :close-on-click-modal="false">
      <el-form label-width="90px">
        <el-form-item label="盘点单">
          <span>{{ releaseTarget?.countNo }}</span>
        </el-form-item>
        <el-form-item label="盘点物品" required>
          <el-select
            v-model="releaseItemIds"
            multiple
            filterable
            remote
            :remote-method="searchItems"
            :loading="itemLoading"
            placeholder="搜索并选择物品（可多选）"
            style="width: 100%"
          >
            <el-option
              v-for="item in itemOptions"
              :key="item.id"
              :label="`${item.itemCode} ${item.itemName}`"
              :value="item.id"
            />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="releaseVisible = false">取消</el-button>
        <el-button type="primary" :loading="releaseSaving" @click="submitRelease">确认发布</el-button>
      </template>
    </el-dialog>

    <!-- 初盘录入 -->
    <el-dialog
      v-model="entryVisible"
      :title="`初盘录入 - ${entryTarget?.countNo ?? ''}`"
      width="980px"
      :close-on-click-modal="false"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="sc__alert"
        title="仅填写本次需要录入的明细行；与账面数量存在差异时必须填写差异原因。盲盘期间账面数量与差异由后端隐藏。"
      />
      <el-table :data="entryLines" border size="small">
        <el-table-column prop="lineNo" label="行号" width="60" align="center" />
        <el-table-column label="物品" min-width="170">
          <template #default="{ row }">{{ row.itemCode }} {{ row.itemName }}</template>
        </el-table-column>
        <el-table-column prop="locationId" label="仓位" width="90"><template #default="{ row }"><GadRefLabel kind="location" :value="row.locationId" :company-id="companyKey" /></template></el-table-column>
        <el-table-column prop="lotNo" label="批次" width="110" />
        <el-table-column label="账面数量" width="100">
          <template #default="{ row }">{{ row.bookQty ?? '—' }}</template>
        </el-table-column>
        <el-table-column label="初盘数量" width="130">
          <template #default="{ row }">
            <el-input v-model="row.inputQty" placeholder="不小于 0 的数字" />
          </template>
        </el-table-column>
        <el-table-column label="差异原因" min-width="180">
          <template #default="{ row }">
            <el-input v-model="row.differenceReason" maxlength="300" placeholder="有差异时必填" />
          </template>
        </el-table-column>
      </el-table>
      <template #footer>
        <el-button @click="entryVisible = false">取消</el-button>
        <el-button type="primary" :loading="entrySaving" @click="submitEntry">保存初盘</el-button>
      </template>
    </el-dialog>

    <!-- 复盘录入 -->
    <el-dialog
      v-model="recountVisible"
      :title="`复盘录入 - ${recountTarget?.countNo ?? ''}`"
      width="980px"
      :close-on-click-modal="false"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="sc__alert"
        title="仅填写本次需要复盘的明细行；复盘人与初盘人不得为同一人，与账面数量存在差异时必须填写差异原因。"
      />
      <el-table :data="recountLines" border size="small">
        <el-table-column prop="lineNo" label="行号" width="60" align="center" />
        <el-table-column label="物品" min-width="170">
          <template #default="{ row }">{{ row.itemCode }} {{ row.itemName }}</template>
        </el-table-column>
        <el-table-column prop="locationId" label="仓位" width="90"><template #default="{ row }"><GadRefLabel kind="location" :value="row.locationId" :company-id="companyKey" /></template></el-table-column>
        <el-table-column prop="lotNo" label="批次" width="110" />
        <el-table-column label="账面数量" width="100">
          <template #default="{ row }">{{ row.bookQty ?? '—' }}</template>
        </el-table-column>
        <el-table-column label="复盘数量" width="130">
          <template #default="{ row }">
            <el-input v-model="row.inputQty" placeholder="不小于 0 的数字" />
          </template>
        </el-table-column>
        <el-table-column label="差异原因" min-width="180">
          <template #default="{ row }">
            <el-input v-model="row.differenceReason" maxlength="300" placeholder="有差异时必填" />
          </template>
        </el-table-column>
      </el-table>
      <template #footer>
        <el-button @click="recountVisible = false">取消</el-button>
        <el-button type="primary" :loading="recountSaving" @click="submitRecount">保存复盘</el-button>
      </template>
    </el-dialog>

    <!-- 详情 -->
    <el-drawer v-model="detailVisible" :title="`盘点单详情 - ${detail?.countNo ?? ''}`" size="860px">
      <div v-loading="detailLoading">
        <template v-if="detail">
          <el-descriptions :column="2" border class="sc__desc">
            <el-descriptions-item label="盘点单号">{{ detail.countNo }}</el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag :type="stockCountStatusTagType(detail.status)" size="small">
                {{ stockCountStatusLabel(detail.status) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="盘点类型">{{ stockCountTypeLabel(detail.countType) }}</el-descriptions-item>
            <el-descriptions-item label="盘点范围">{{ stockCountScopeLabel(detail.countScope) }}</el-descriptions-item>
            <el-descriptions-item label="仓位"><GadRefLabel kind="location" :value="detail.locationId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="分类">{{ detail.categoryId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="计划盘点时间">{{ formatDateTime(detail.plannedAt) }}</el-descriptions-item>
            <el-descriptions-item label="快照时间">{{ formatDateTime(detail.snapshotAt) }}</el-descriptions-item>
            <el-descriptions-item label="冻结库存">{{ detail.freezeStock === 0 ? '否' : '是' }}</el-descriptions-item>
            <el-descriptions-item label="负责人"><GadRefLabel kind="person" :value="detail.ownerId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="审核结论">{{ reviewResultLabel(detail.reviewResult) }}</el-descriptions-item>
            <el-descriptions-item label="审核意见">{{ detail.reviewComment || '—' }}</el-descriptions-item>
            <el-descriptions-item label="提交人"><GadRefLabel kind="person" :value="detail.submittedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="提交时间">{{ formatDateTime(detail.submittedAt) }}</el-descriptions-item>
            <el-descriptions-item label="过账时间">{{ formatDateTime(detail.postedAt) }}</el-descriptions-item>
            <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
            <el-descriptions-item label="备注" :span="2">{{ detail.remark || '—' }}</el-descriptions-item>
          </el-descriptions>
          <el-table :data="detail.lines || []" border size="small">
            <el-table-column prop="lineNo" label="行号" width="56" align="center" />
            <el-table-column prop="itemCode" label="物品编码" width="120" />
            <el-table-column prop="itemName" label="物品名称" min-width="130" show-overflow-tooltip />
            <el-table-column prop="locationId" label="仓位" width="80"><template #default="{ row }"><GadRefLabel kind="location" :value="row.locationId" :company-id="companyKey" /></template></el-table-column>
            <el-table-column prop="lotNo" label="批次" width="100" />
            <el-table-column label="账面数量" width="85">
              <template #default="{ row }">{{ row.bookQty ?? '—' }}</template>
            </el-table-column>
            <el-table-column label="初盘数量" width="85">
              <template #default="{ row }">{{ row.countedQty ?? '—' }}</template>
            </el-table-column>
            <el-table-column label="差异数量" width="85">
              <template #default="{ row }">{{ row.differenceQty ?? '—' }}</template>
            </el-table-column>
            <el-table-column label="差异原因" min-width="140" show-overflow-tooltip>
              <template #default="{ row }">{{ row.differenceReason || '—' }}</template>
            </el-table-column>
            <el-table-column label="复盘数量" width="85">
              <template #default="{ row }">{{ row.recountQty ?? '—' }}</template>
            </el-table-column>
            <el-table-column label="行状态" width="85">
              <template #default="{ row }">{{ stockCountLineStatusLabel(row.lineStatus) }}</template>
            </el-table-column>
          </el-table>
        </template>
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.purchase-stock-count {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sc__filters {
  margin-top: 0;
}

.sc__toolbar {
  margin-bottom: 8px;
}

.sc__pagination {
  margin-top: 8px;
  justify-content: flex-end;
}

.sc__desc {
  margin-bottom: 12px;
}

.sc__alert {
  margin-bottom: 8px;
}
</style>
