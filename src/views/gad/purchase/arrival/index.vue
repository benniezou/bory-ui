<script setup name="PurchaseArrival" lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'

import {
  cancelArrival,
  createArrival,
  getArrival,
  getArrivalActions,
  isArrivalVersionConflict,
  listAcceptanceCandidates,
  listArrivals,
  updateArrival
} from '@/api/gad/purchase/arrival'
import type {
  ArrivalActionCode,
  ArrivalItem,
  ArrivalItemInput,
  ArrivalStatus,
  ArrivalUpdatePayload,
  ArrivalUpsertPayload,
  Id,
  SupplyArrival
} from '@/types/gad/purchase/arrival'
import { ARRIVAL_ACTION_LABELS, ARRIVAL_STATUS_LABELS } from '@/types/gad/purchase/arrival'
import { getExecution, listExecutions } from '@/api/gad/purchase/execution'
import type { PurchaseExecutionItem, SupplyPurchaseExecution } from '@/types/gad/purchase/execution'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-02.1.6 到货登记页（menu 4707，component gad/purchase/arrival/index）。
 *
 * 边界（与后端 `SupplyArrivalController` 合同一致）：
 * - 到货登记只记实物到达与凭证，验收数量与结论在采购验收页处理；库存变化在入库页处理；
 * - 已取消（CANCELLED）不可恢复；单号、状态、收货人、数量合计由服务端生成，前端不传；
 * - 动作按钮只按后端 availableActions 渲染（EDIT/CANCEL 为本页动作，ACCEPT/INBOUND 属其它页）；
 * - 明细来源两种：已确认执行单（新建首笔到货，取 `GET /gad/supply/execution/{id}` 的 items）或
 *   待验收候选到货单（补录/追加）；数量/单位一律字符串，金额/数量禁止 Number() 相加。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:supply:arrival:list',
  query: 'gad:supply:arrival:query',
  add: 'gad:supply:arrival:add',
  edit: 'gad:supply:arrival:edit',
  cancel: 'gad:supply:arrival:cancel'
} as const

const ACTION_PERMISSIONS: Record<ArrivalActionCode, string> = {
  EDIT: PERM.edit,
  ACCEPT: PERM.list,
  INBOUND: PERM.list,
  CANCEL: PERM.cancel
}

/** 本页可直接执行的动作（ACCEPT/INBOUND 引导到验收 / 入库页） */
const OWNED_ACTIONS: ArrivalActionCode[] = ['EDIT', 'CANCEL']

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

/** 数量：null / 空串 → 「—」，不显示 0。 */
function qtyText(value?: string | null): string {
  const text = (value ?? '').toString().trim()
  return text === '' ? '—' : text
}

function statusTagType(status?: string): 'success' | 'warning' | 'info' | 'danger' {
  if (status === 'ACCEPTED') return 'success'
  if (status === 'PARTIAL_ACCEPTED') return 'warning'
  if (status === 'REJECTED' || status === 'CANCELLED') return 'danger'
  return 'info'
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<SupplyArrival[]>([])
const total = ref(0)
const busy = ref(false)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  taskId: '',
  executionId: '',
  status: '' as ArrivalStatus | '',
  arrivalDateRange: null as [string, string] | null
})

/** 竞态守卫：翻页 / 切条件时旧请求回包一律丢弃 */
let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法查询到货登记')
    return
  }
  if (!checkPermi([PERM.list])) {
    ElMessage.warning('当前用户没有到货登记查询权限')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listArrivals({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      keyword: query.keyword.trim() || undefined,
      taskId: query.taskId.trim() || undefined,
      executionId: query.executionId.trim() || undefined,
      status: query.status || undefined,
      arrivalDateFrom: query.arrivalDateRange?.[0],
      arrivalDateTo: query.arrivalDateRange?.[1]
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
  query.taskId = ''
  query.executionId = ''
  query.status = ''
  query.arrivalDateRange = null
  query.pageNum = 1
  void getList()
}

function canAction(row: SupplyArrival, code: ArrivalActionCode): boolean {
  return (row.availableActions ?? []).includes(code) && checkPermi([ACTION_PERMISSIONS[code]])
}

async function runAction(row: SupplyArrival, code: ArrivalActionCode): Promise<void> {
  if (busy.value) return
  if (code === 'EDIT') {
    await openEdit(row.id)
    return
  }
  if (code === 'CANCEL') {
    await handleCancel(row)
    return
  }
  // ACCEPT / INBOUND 属验收页 / 入库页，本页不落地跨页流程
  ElMessage.info(
    code === 'ACCEPT'
      ? '验收数量与结论请在「采购验收」页处理'
      : '入库动作请在「库存入库」页处理'
  )
}

// ---------------------------------------------------------------- 新建 / 修改对话框

const DECIMAL_PATTERN = /^\d+(\.\d{1,6})?$/

const editVisible = ref(false)
const editMode = ref<'create' | 'edit'>('create')
const editId = ref<Id>('')
const editVersion = ref<number | undefined>(undefined)
const saving = ref(false)
const formRef = ref<FormInstance>()

const candidates = ref<SupplyArrival[]>([])
const candidateLoading = ref(false)
const selectedCandidateId = ref<Id>('')

/** 明细来源：execution = 已确认执行单（首笔到货）；candidate = 待验收候选单 */
const sourceMode = ref<'execution' | 'candidate'>('execution')
const executions = ref<SupplyPurchaseExecution[]>([])
const executionLoading = ref(false)
const selectedExecutionId = ref<Id>('')

interface EditLine {
  executionItemId?: Id
  requestLineId: Id
  itemId: Id
  itemCode?: string
  itemName?: string
  unitCode?: string
  arrivedQty: string
  lotNo: string
  /** 候选行的未验量（只读提示，服务端派生） */
  uninspectedQty?: string
}

const form = reactive({
  executionId: '' as Id,
  taskId: '' as Id,
  arrivalDate: '',
  deliveryAddressSnapshot: '',
  attachmentRefs: '',
  remark: ''
})

const editLines = ref<EditLine[]>([])

const rules = reactive<FormRules>({
  executionId: [{ required: true, message: '请选择已确认的执行单或待验收候选到货单', trigger: 'change' }]
})

async function loadCandidates(): Promise<void> {
  if (companyKey.value === '' || !checkPermi([PERM.list])) return
  candidateLoading.value = true
  try {
    candidates.value = await listAcceptanceCandidates({ companyId: companyKey.value, limit: 200 })
  } catch (error) {
    candidates.value = []
    ElMessage.error(errorMessage(error))
  } finally {
    candidateLoading.value = false
  }
}

function candidateLabel(arrival: SupplyArrival): string {
  const supplier = arrival.supplierName || arrival.supplierId || '—'
  return `${arrival.arrivalNo}｜${supplier}｜${formatDateTime(arrival.arrivalDate)}`
}

/** 选中候选到货单：带出执行单 / 任务与明细行锚点（数量留空由录入者填）。 */
function onCandidateChange(candidateId: Id): void {
  const candidate = candidates.value.find((item: SupplyArrival) => item.id === candidateId)
  if (!candidate) {
    form.executionId = ''
    form.taskId = ''
    editLines.value = []
    return
  }
  form.executionId = candidate.executionId ?? ''
  form.taskId = candidate.taskId ?? ''
  form.deliveryAddressSnapshot = form.deliveryAddressSnapshot || candidate.deliveryAddress || ''
  editLines.value = (candidate.items ?? []).map((item: ArrivalItem) => ({
    executionItemId: item.executionItemId,
    requestLineId: item.requestLineId ?? '',
    itemId: item.itemId ?? '',
    itemCode: item.itemCode,
    itemName: item.itemName,
    unitCode: item.unitCode,
    arrivedQty: '',
    lotNo: '',
    uninspectedQty: item.uninspectedQty
  }))
}

async function loadExecutions(): Promise<void> {
  if (companyKey.value === '' || !checkPermi([PERM.list])) return
  executionLoading.value = true
  try {
    // 只有已确认成交的执行单才允许登记到货（02.1.5 §5.4：未确认不占额度、不成成交事实）
    const page = await listExecutions({
      companyId: companyKey.value,
      pageNum: 1,
      pageSize: 200,
      status: 'CONFIRMED'
    })
    executions.value = page.rows
  } catch (error) {
    executions.value = []
    ElMessage.error(errorMessage(error))
  } finally {
    executionLoading.value = false
  }
}

function executionLabel(execution: SupplyPurchaseExecution): string {
  const supplier = execution.supplierNameSnapshot || execution.supplierId || '—'
  return `${execution.executionNo}｜${supplier}｜${execution.purchaseDate || '—'}`
}

function linesFromItems(items: PurchaseExecutionItem[]): EditLine[] {
  return items.map((item) => ({
    executionItemId: item.id,
    requestLineId: item.requestLineId ?? '',
    itemId: item.itemId ?? '',
    itemCode: item.itemCodeSnapshot,
    itemName: item.itemNameSnapshot,
    unitCode: item.unitCode,
    arrivedQty: '',
    lotNo: ''
  }))
}

/** 选中执行单：取详情明细作为到货行锚点（服务端要求 executionItemId 归属该执行单）。 */
async function onExecutionChange(executionId: Id): Promise<void> {
  if (executionId === '') {
    form.executionId = ''
    form.taskId = ''
    editLines.value = []
    return
  }
  try {
    const detail = await getExecution(executionId, companyKey.value)
    form.executionId = detail.id
    form.taskId = detail.taskId ?? ''
    editLines.value = linesFromItems(detail.items ?? [])
    if (editLines.value.length === 0) {
      ElMessage.warning('该执行单无明细行，无法带入到货数量')
    }
  } catch (error) {
    ElMessage.error(errorMessage(error))
  }
}

function onSourceModeChange(): void {
  selectedCandidateId.value = ''
  selectedExecutionId.value = ''
  form.executionId = ''
  form.taskId = ''
  editLines.value = []
}

function openCreate(): void {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法新建到货登记')
    return
  }
  editMode.value = 'create'
  editId.value = ''
  editVersion.value = undefined
  sourceMode.value = 'execution'
  selectedCandidateId.value = ''
  selectedExecutionId.value = ''
  Object.assign(form, {
    executionId: '',
    taskId: '',
    arrivalDate: '',
    deliveryAddressSnapshot: '',
    attachmentRefs: '',
    remark: ''
  })
  editLines.value = []
  editVisible.value = true
  void loadCandidates()
  void loadExecutions()
}

async function openEdit(id: Id): Promise<void> {
  if (busy.value) return
  try {
    const detail = await getArrival(id, companyKey.value)
    editMode.value = 'edit'
    editId.value = detail.id
    editVersion.value = detail.version
    Object.assign(form, {
      executionId: detail.executionId ?? '',
      taskId: detail.taskId ?? '',
      arrivalDate: detail.arrivalDate ?? '',
      deliveryAddressSnapshot: detail.deliveryAddress ?? '',
      attachmentRefs: detail.attachmentRefs ?? '',
      remark: detail.remark ?? ''
    })
    editLines.value = (detail.items ?? []).map((item) => ({
      executionItemId: item.executionItemId,
      requestLineId: item.requestLineId ?? '',
      itemId: item.itemId ?? '',
      itemCode: item.itemCode,
      itemName: item.itemName,
      unitCode: item.unitCode,
      arrivedQty: item.arrivedQty ?? '',
      lotNo: item.lotNo ?? '',
      uninspectedQty: item.uninspectedQty
    }))
    editVisible.value = true
    void loadCandidates()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  }
}

function addLine(): void {
  editLines.value.push({
    requestLineId: '',
    itemId: '',
    arrivedQty: '',
    lotNo: ''
  })
}

function removeLine(index: number): void {
  editLines.value.splice(index, 1)
}

/** 提交前本地校验：每行 requestLineId + itemId 必填、数量为正小数字符串（不做数值相加）。 */
function validateLines(): boolean {
  if (editLines.value.length === 0) {
    ElMessage.warning('请至少添加一行到货明细')
    return false
  }
  for (const [index, line] of editLines.value.entries()) {
    if (line.requestLineId.trim() === '' || line.itemId.trim() === '') {
      ElMessage.warning(`第 ${index + 1} 行缺少物品来源（请从候选到货单带出明细）`)
      return false
    }
    const qty = line.arrivedQty.trim()
    if (qty === '' || !DECIMAL_PATTERN.test(qty) || qty.replace(/^0+(?=\d)/, '') === '0') {
      ElMessage.warning(`第 ${index + 1} 行实到数量须为正小数（最多 6 位）`)
      return false
    }
  }
  return true
}

function buildPayload(): ArrivalUpsertPayload {
  const items: ArrivalItemInput[] = editLines.value.map((line: EditLine) => ({
    executionItemId: line.executionItemId || undefined,
    requestLineId: line.requestLineId.trim(),
    itemId: line.itemId.trim(),
    unitCode: line.unitCode || undefined,
    arrivedQty: line.arrivedQty.trim(),
    lotNo: line.lotNo.trim() || undefined
  }))
  return {
    companyId: companyKey.value,
    executionId: form.executionId,
    taskId: form.taskId || undefined,
    arrivalDate: form.arrivalDate || undefined,
    deliveryAddressSnapshot: form.deliveryAddressSnapshot.trim() || undefined,
    attachmentRefs: form.attachmentRefs.trim() || undefined,
    remark: form.remark.trim() || undefined,
    items
  }
}

async function handleSave(): Promise<void> {
  if (saving.value) return
  const formEl = formRef.value
  if (!formEl) return
  const valid = await formEl.validate().catch(() => false)
  if (!valid) return
  if (!validateLines()) return
  saving.value = true
  try {
    if (editMode.value === 'create') {
      await createArrival(buildPayload())
      ElMessage.success('到货登记已创建')
    } else {
      if (editVersion.value === undefined) {
        ElMessage.warning('缺少版本号，请关闭对话框刷新后重试')
        return
      }
      const payload: ArrivalUpdatePayload = { ...buildPayload(), id: editId.value, version: editVersion.value }
      await updateArrival(editId.value, payload)
      ElMessage.success('到货登记已保存')
    }
    editVisible.value = false
    void getList()
  } catch (error) {
    if (isArrivalVersionConflict(error)) {
      ElMessage.warning('到货登记已被他人修改，已刷新，请确认后重试')
      editVisible.value = false
      void getList()
    } else {
      ElMessage.error(errorMessage(error))
    }
  } finally {
    saving.value = false
  }
}

// ---------------------------------------------------------------- 取消（作废）

async function handleCancel(row: SupplyArrival): Promise<void> {
  if (busy.value) return
  if (row.version === undefined) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  busy.value = true
  try {
    const { value } = await ElMessageBox.prompt(
      `作废到货登记 ${row.arrivalNo}？作废仅对未进入验收的登记开放，且不可恢复，原因必填。`,
      '作废确认',
      {
        inputType: 'textarea',
        inputPlaceholder: '作废原因（必填）',
        inputValidator: (text: string) => ((text ?? '').trim() !== '' ? true : '作废原因必填'),
        confirmButtonText: '作废',
        cancelButtonText: '取消',
        type: 'warning'
      }
    )
    await cancelArrival(row.id, {
      companyId: companyKey.value,
      version: row.version,
      reason: String(value ?? '').trim()
    })
    ElMessage.success('到货登记已作废')
    await getList()
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    if (isArrivalVersionConflict(error)) {
      ElMessage.warning('到货登记已被他人修改，已刷新，请确认后重试')
    } else {
      ElMessage.error(errorMessage(error))
    }
    await getList()
  } finally {
    busy.value = false
  }
}

// ---------------------------------------------------------------- 详情抽屉（明细 + 回读动作）

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<SupplyArrival | null>(null)
const detailActions = ref<ArrivalActionCode[]>([])
let detailRequestSeq = 0

async function openDetail(id: Id): Promise<void> {
  detail.value = null
  detailActions.value = []
  detailVisible.value = true
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const [loaded, actions] = await Promise.all([
      getArrival(id, companyKey.value),
      getArrivalActions(id, companyKey.value)
    ])
    if (seq !== detailRequestSeq) return
    detail.value = loaded
    detailActions.value = actions
  } catch (error) {
    if (seq !== detailRequestSeq) return
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

const detailItemTotal = computed(() => qtyText(detail.value?.arrivedQtyTotal))

// ---------------------------------------------------------------- 生命周期

watch(companyKey, (value: string, previous: string) => {
  if (value !== previous) {
    query.pageNum = 1
    void getList()
  }
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="app-container purchase-arrival">
    <el-alert
      type="warning"
      :closable="false"
      show-icon
      class="ar__alert"
      title="到货登记只记实物到达，验收数量与结论在采购验收页处理；已取消不可恢复。"
      description="本页不动库存：入库动作在库存入库页处理；作废仅对未进入验收的登记开放。"
    />
    <el-alert
      v-if="companyKey === ''"
      type="error"
      :closable="false"
      show-icon
      class="ar__alert"
      title="缺少公司上下文（companyId），本页查询与写入均不可用"
    />

    <el-form :inline="true" :model="query" class="ar__filters" @submit.prevent>
      <el-form-item label="期间">
        <el-date-picker
          v-model="query.arrivalDateRange"
          type="monthrange"
          value-format="YYYY-MM-DD"
          range-separator="至"
          start-placeholder="开始月"
          end-placeholder="结束月"
          style="width: 240px"
        />
      </el-form-item>
      <el-form-item label="状态">
        <el-select v-model="query.status" clearable placeholder="全部" style="width: 130px">
          <el-option v-for="(label, value) in ARRIVAL_STATUS_LABELS" :key="value" :label="label" :value="value" />
        </el-select>
      </el-form-item>
      <el-form-item label="供应商/单号">
        <el-input v-model="query.keyword" clearable placeholder="到货单号 / 供应商名称" style="width: 180px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="任务ID">
        <el-input v-model="query.taskId" clearable placeholder="采购任务 ID" style="width: 130px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="执行单ID">
        <el-input v-model="query.executionId" clearable placeholder="执行单 ID" style="width: 130px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">查询</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="ar__toolbar">
      <el-col :span="1.5">
        <el-button v-hasPermi="[PERM.add]" type="primary" plain icon="Plus" @click="openCreate">新建到货登记</el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button icon="Refresh" @click="getList">刷新</el-button>
      </el-col>
    </el-row>

    <el-table v-loading="loading" :data="rows" row-key="id" border>
      <el-table-column prop="arrivalNo" label="到货单号" min-width="150" show-overflow-tooltip />
      <el-table-column label="供应商" min-width="140" show-overflow-tooltip>
        <template #default="{ row }">{{ row.supplierName || row.supplierId || '—' }}</template>
      </el-table-column>
      <el-table-column label="到货日期" width="160">
        <template #default="{ row }">{{ formatDateTime(row.arrivalDate) }}</template>
      </el-table-column>
      <el-table-column label="到货量合计" width="120" align="right">
        <template #default="{ row }">{{ qtyText(row.arrivedQtyTotal) }}</template>
      </el-table-column>
      <el-table-column label="已验合格量" width="120" align="right">
        <template #default="{ row }">{{ qtyText(row.acceptedQtyTotal) }}</template>
      </el-table-column>
      <el-table-column label="执行单" width="120">
        <template #default="{ row }">{{ row.executionId || '—' }}</template>
      </el-table-column>
      <el-table-column label="状态" width="110" align="center">
        <template #default="{ row }">
          <el-tag :type="statusTagType(row.status)" size="small">
            {{ ARRIVAL_STATUS_LABELS[row.status as ArrivalStatus] ?? row.status ?? '—' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="登记时间" width="160">
        <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
      </el-table-column>
      <el-table-column label="操作" width="200" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" @click="openDetail(row.id)">详情</el-button>
          <el-button
            v-for="code in OWNED_ACTIONS"
            :key="code"
            v-show="canAction(row, code)"
            link
            :type="code === 'CANCEL' ? 'danger' : 'primary'"
            :disabled="busy"
            @click="runAction(row, code)"
          >
            {{ ARRIVAL_ACTION_LABELS[code] ?? code }}
          </el-button>
          <el-button
            v-for="code in (row.availableActions || []).filter((a: ArrivalActionCode) => a === 'ACCEPT' || a === 'INBOUND')"
            :key="`x-${code}`"
            link
            type="info"
            :disabled="busy"
            @click="runAction(row, code)"
          >
            {{ ARRIVAL_ACTION_LABELS[code] ?? code }}
          </el-button>
        </template>
      </el-table-column>
      <template #empty>
        <el-empty :image-size="72" description="暂无到货登记" />
      </template>
    </el-table>

    <el-pagination
      :current-page="query.pageNum"
      :page-size="query.pageSize"
      :total="total"
      :page-sizes="[10, 20, 50, 100]"
      layout="total, sizes, prev, pager, next, jumper"
      class="ar__pagination"
      @size-change="(size: number) => { query.pageSize = size; query.pageNum = 1; getList() }"
      @current-change="(page: number) => { query.pageNum = page; getList() }"
    />

    <!-- 新建 / 修改对话框 -->
    <el-dialog v-model="editVisible" :title="editMode === 'create' ? '新建到货登记' : '修改到货登记'" width="900px">
      <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="ar__alert"
          title="明细来源二选一：已确认执行单（首笔到货）或仍有未验量的候选到货单（追加）；实到数量逐行录入，验收与入库在其它页处理。"
        />
        <el-form-item v-if="editMode === 'create'" label="明细来源">
          <el-radio-group v-model="sourceMode" @change="onSourceModeChange">
            <el-radio-button value="execution">已确认执行单</el-radio-button>
            <el-radio-button value="candidate">待验收候选到货单</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-row :gutter="16">
          <el-col v-if="editMode === 'create' && sourceMode === 'execution'" :span="12">
            <el-form-item label="执行单">
              <el-select
                v-model="selectedExecutionId"
                filterable
                clearable
                :loading="executionLoading"
                placeholder="选择已确认成交的执行单"
                style="width: 100%"
                @change="onExecutionChange"
              >
                <el-option v-for="item in executions" :key="item.id" :label="executionLabel(item)" :value="item.id" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col v-else :span="12">
            <el-form-item label="候选到货单">
              <el-select
                v-model="selectedCandidateId"
                filterable
                clearable
                :loading="candidateLoading"
                :disabled="editMode === 'edit'"
                placeholder="选择仍有未验量的到货单"
                style="width: 100%"
                @change="onCandidateChange"
              >
                <el-option v-for="item in candidates" :key="item.id" :label="candidateLabel(item)" :value="item.id" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="执行单" prop="executionId">
              <el-input v-model="form.executionId" disabled placeholder="由所选来源带出" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="到货时间">
              <el-date-picker v-model="form.arrivalDate" type="datetime" value-format="YYYY-MM-DD HH:mm:ss" placeholder="缺省取当前时间" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="收货地址">
              <el-input v-model="form.deliveryAddressSnapshot" maxlength="255" placeholder="快照地址（选填）" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="附件引用">
          <el-input v-model="form.attachmentRefs" placeholder="照片/送货单附件引用（JSON 数组字符串，选填）" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="500" show-word-limit />
        </el-form-item>
        <el-form-item label="到货明细">
          <el-table :data="editLines" border size="small">
            <el-table-column label="物品编码" width="120">
              <template #default="{ row }">{{ row.itemCode || '—' }}</template>
            </el-table-column>
            <el-table-column label="物品名称" min-width="140">
              <template #default="{ row }">{{ row.itemName || '—' }}</template>
            </el-table-column>
            <el-table-column label="单位" width="80">
              <template #default="{ row }">{{ row.unitCode || '—' }}</template>
            </el-table-column>
            <el-table-column label="未验量" width="90" align="right">
              <template #default="{ row }">{{ qtyText(row.uninspectedQty) }}</template>
            </el-table-column>
            <el-table-column label="实到数量" width="140">
              <template #default="{ row }">
                <el-input v-model="row.arrivedQty" placeholder="正小数" />
              </template>
            </el-table-column>
            <el-table-column label="批次号" width="130">
              <template #default="{ row }">
                <el-input v-model="row.lotNo" placeholder="无批次留空" />
              </template>
            </el-table-column>
            <el-table-column label="操作" width="70" align="center">
              <template #default="{ $index }">
                <el-button link type="danger" @click="removeLine($index)">删除</el-button>
              </template>
            </el-table-column>
            <template #empty>
              <span class="ar__hint">请先选择候选到货单带出明细，或手动添加行并填写物品来源</span>
            </template>
          </el-table>
          <el-button link type="primary" icon="Plus" class="ar__addline" @click="addLine">添加明细行</el-button>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSave">保存</el-button>
      </template>
    </el-dialog>

    <!-- 详情抽屉 -->
    <el-drawer v-model="detailVisible" title="到货登记详情" size="720px">
      <div v-loading="detailLoading">
        <template v-if="detail">
          <el-descriptions :column="2" border>
            <el-descriptions-item label="到货单号">{{ detail.arrivalNo }}</el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag :type="statusTagType(detail.status)" size="small">
                {{ ARRIVAL_STATUS_LABELS[detail.status as ArrivalStatus] ?? detail.status ?? '—' }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="供应商">{{ detail.supplierName || detail.supplierId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="到货日期">{{ formatDateTime(detail.arrivalDate) }}</el-descriptions-item>
            <el-descriptions-item label="任务ID">{{ detail.taskId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="执行单ID">{{ detail.executionId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="到货量合计">{{ detailItemTotal }}</el-descriptions-item>
            <el-descriptions-item label="已验合格量">{{ qtyText(detail.acceptedQtyTotal) }}</el-descriptions-item>
            <el-descriptions-item label="收货地址" :span="2">{{ detail.deliveryAddress || '—' }}</el-descriptions-item>
            <el-descriptions-item label="备注" :span="2">{{ detail.remark || '—' }}</el-descriptions-item>
            <el-descriptions-item label="登记人">{{ detail.createdBy || '—' }}</el-descriptions-item>
            <el-descriptions-item label="登记时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
          </el-descriptions>
          <div class="ar__actions">
            <span class="ar__actions-label">可执行动作：</span>
            <el-tag v-for="code in detailActions" :key="code" size="small" type="info" class="ar__action-tag">
              {{ ARRIVAL_ACTION_LABELS[code] ?? code }}
            </el-tag>
            <span v-if="detailActions.length === 0">—</span>
          </div>
          <el-table :data="detail.items || []" border size="small" style="margin-top: 16px">
            <el-table-column prop="itemCode" label="编码" width="120" />
            <el-table-column prop="itemName" label="名称" min-width="140" />
            <el-table-column prop="unitCode" label="单位" width="70" />
            <el-table-column label="实到" width="90" align="right">
              <template #default="{ row }">{{ qtyText(row.arrivedQty) }}</template>
            </el-table-column>
            <el-table-column label="合格" width="90" align="right">
              <template #default="{ row }">{{ qtyText(row.acceptedQty) }}</template>
            </el-table-column>
            <el-table-column label="不合格" width="90" align="right">
              <template #default="{ row }">{{ qtyText(row.unacceptedQty) }}</template>
            </el-table-column>
            <el-table-column label="未验" width="90" align="right">
              <template #default="{ row }">{{ qtyText(row.uninspectedQty) }}</template>
            </el-table-column>
            <el-table-column prop="lotNo" label="批次" width="110" />
          </el-table>
        </template>
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.purchase-arrival {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ar__alert {
  margin-bottom: 8px;
}

.ar__filters {
  margin-top: 0;
}

.ar__toolbar {
  margin-bottom: 8px;
}

.ar__pagination {
  margin-top: 8px;
  justify-content: flex-end;
}

.ar__hint {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.ar__addline {
  margin-top: 8px;
}

.ar__actions {
  margin-top: 12px;
}

.ar__actions-label {
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

.ar__action-tag {
  margin-right: 6px;
}
</style>
