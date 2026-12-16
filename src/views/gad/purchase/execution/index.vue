<script setup name="PurchaseExecution" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'

import {
  cancelExecution,
  confirmExecution,
  createExecution,
  getExecution,
  getExecutionActions,
  isExecutionVersionConflict,
  linkExecutionOrder,
  listExecutions,
  reverseExecution,
  returnExecution,
  submitExecution,
  updateExecution
} from '@/api/gad/purchase/execution'
import { getTask } from '@/api/gad/purchase/task'
import type { PurchaseTaskLine, SupplyPurchaseTask } from '@/types/gad/purchase/task'
import type {
  ExecutionActionCode,
  ExecutionItemPayload,
  ExecutionLineType,
  ExecutionQueryParams,
  ExecutionStatus,
  ExecutionType,
  Id,
  SupplyPurchaseExecution
} from '@/types/gad/purchase/execution'
import { EXECUTION_STATUS_OPTIONS, EXECUTION_TYPE_OPTIONS } from '@/types/gad/purchase/execution'
import { listSupplierOptions } from '@/api/erp/supplier/info'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import useUserStore from '@/store/modules/user'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-02.1.5 采购执行列表页。
 *
 * 边界（与后端 `SupplyExecutionController` 合同一致）：
 * - 按钮显隐只认 `GET /{id}/actions`（LINK_ORDER 仅 ORDER 类型且未回填时下发）；
 * - 金额链服务端派生：行 amount = 数量 × 单价，单 amount = Σ 行；税额缺失留空（NULL，不写 0）；
 * - DIRECT 直采的三重校验（角色/分类/单笔）与拆单三式由服务端裁决，
 *   拒绝信息标明触发规则【xx规则】，原样展示、不可绕过；
 * - 红冲仅支持整单、一单一次，生成独立负数冲销单（本单转 REVERSED）；
 * - 占用守卫在提交时校验（同任务行未确认合计 ≤ 分派量）；
 * - 职责分离：执行确认必须由非经办人做出（后端未下发动作码，页面按 executorId 拦截并提示）；
 *   执行确认 ≠ 到货验收，验收是 `purchase-acceptance` 的独立事实，本页不做验收动作；
 * - 支持从任务页「去执行」跳转带入 taskId 过滤。
 */
const props = defineProps<{ companyId?: string | number }>()

const route = useRoute()
const userStore = useUserStore()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

/** 当前登录人（后端 id 为雪花字符串，比较一律字符串化） */
function isSelf(executorId?: Id | null): boolean {
  const me = String(userStore.id ?? '')
  return me !== '' && String(executorId ?? '') === me
}

const PERM = {
  list: 'gad:supply:execution:list',
  query: 'gad:supply:execution:query',
  add: 'gad:supply:execution:add',
  edit: 'gad:supply:execution:edit',
  confirm: 'gad:supply:execution:confirm',
  cancel: 'gad:supply:execution:cancel',
  reverse: 'gad:supply:execution:reverse',
  taskQuery: 'gad:supply:task:query'
} as const

const ACTION_PERMISSIONS: Record<ExecutionActionCode, string> = {
  VIEW: PERM.query,
  EDIT: PERM.edit,
  SUBMIT: PERM.edit,
  CONFIRM: PERM.confirm,
  RETURN: PERM.confirm,
  CANCEL: PERM.cancel,
  REVERSE: PERM.reverse,
  LINK_ORDER: PERM.edit
}

const ACTION_LABELS: Record<ExecutionActionCode, string> = {
  VIEW: '详情',
  EDIT: '编辑',
  SUBMIT: '提交',
  CONFIRM: '确认',
  RETURN: '退回',
  CANCEL: '取消',
  REVERSE: '红冲',
  LINK_ORDER: '回填订单'
}

const STATUS_LABELS: Partial<Record<ExecutionStatus, string>> = Object.fromEntries(
  EXECUTION_STATUS_OPTIONS.map((item) => [item.value, item.label])
)

const TYPE_LABELS: Partial<Record<ExecutionType, string>> = Object.fromEntries(
  EXECUTION_TYPE_OPTIONS.map((item) => [item.value, item.label])
)

function statusTagType(status?: ExecutionStatus): 'info' | 'warning' | 'success' | 'danger' | 'primary' {
  if (status === 'CONFIRMED') return 'success'
  if (status === 'SUBMITTED') return 'warning'
  if (status === 'REVERSED') return 'primary'
  if (status === 'CANCELLED') return 'danger'
  return 'info'
}

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const busy = ref(false)
const rows = ref<SupplyPurchaseExecution[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  taskId: '' as Id,
  status: '' as ExecutionStatus | '',
  executionType: '' as ExecutionType | '',
  dateRange: [] as string[],
  onlyMine: false
})

function offers(row: SupplyPurchaseExecution, code: ExecutionActionCode): boolean {
  return (row.availableActions ?? []).includes(code)
}

function hasAction(row: SupplyPurchaseExecution, code: ExecutionActionCode): boolean {
  return offers(row, code) && checkPermi([ACTION_PERMISSIONS[code]])
}

function buildQuery(): ExecutionQueryParams {
  return {
    pageNum: query.pageNum,
    pageSize: query.pageSize,
    companyId: companyKey.value,
    keyword: query.keyword.trim() === '' ? undefined : query.keyword.trim(),
    taskId: query.taskId || undefined,
    status: query.status || undefined,
    executionType: query.executionType || undefined,
    dateFrom: query.dateRange[0] || undefined,
    dateTo: query.dateRange[1] || undefined,
    onlyMine: query.onlyMine || undefined
  }
}

/** 竞态守卫：翻页/切条件时旧请求回包一律丢弃 */
let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法查询采购执行单')
    return
  }
  if (!checkPermi([PERM.list])) {
    ElMessage.warning('当前用户没有采购执行查询权限')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listExecutions(buildQuery())
    if (seq !== listRequestSeq) return
    rows.value = result.rows
    total.value = result.total
    void attachRowActions(seq)
  } catch (error) {
    if (seq !== listRequestSeq) return
    rows.value = []
    total.value = 0
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === listRequestSeq) loading.value = false
  }
}

async function attachRowActions(seq: number): Promise<void> {
  const targets = [...rows.value]
  await Promise.all(
    targets.map(async (row, index) => {
      let actions: ExecutionActionCode[] = []
      try {
        actions = await getExecutionActions(row.id, companyKey.value)
      } catch {
        actions = []
      }
      if (seq !== listRequestSeq) return
      const cell = rows.value[index]
      if (cell && cell.id === row.id) cell.availableActions = actions
    })
  )
}

function handleQuery(): void {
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

function resetQuery(): void {
  query.keyword = ''
  query.taskId = ''
  query.status = ''
  query.executionType = ''
  query.dateRange = []
  query.onlyMine = false
  query.pageNum = 1
  void getList()
}

// ---------------------------------------------------------------- 详情抽屉

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<SupplyPurchaseExecution | undefined>(undefined)

async function fetchDetail(id: Id): Promise<SupplyPurchaseExecution | undefined> {
  try {
    const result = await getExecution(id, companyKey.value)
    result.availableActions = await getExecutionActions(id, companyKey.value)
    return result
  } catch (error) {
    ElMessage.error(errorMessage(error))
    return undefined
  }
}

async function openDetail(row: SupplyPurchaseExecution): Promise<void> {
  if (!checkPermi([PERM.query])) {
    ElMessage.warning('当前用户没有执行单详情查询权限')
    return
  }
  detailLoading.value = true
  detailVisible.value = true
  try {
    detail.value = await fetchDetail(row.id)
  } finally {
    detailLoading.value = false
  }
}

async function refreshDetail(): Promise<void> {
  if (!detail.value) return
  detail.value = await fetchDetail(detail.value.id)
}

// ---------------------------------------------------------------- 状态动作

async function promptText(
  title: string,
  placeholder: string,
  required: boolean
): Promise<string | undefined> {
  const result = await ElMessageBox.prompt('', title, {
    inputType: 'textarea',
    inputPlaceholder: placeholder,
    inputValidator: (value: string) =>
      !required || (value ?? '').trim() !== '' ? true : '该项为必填',
    confirmButtonText: '确定',
    cancelButtonText: '取消'
  })
  const text = String(result.value ?? '').trim()
  return text === '' ? undefined : text
}

function requireVersion(row: SupplyPurchaseExecution): number | undefined {
  if (row.version === undefined || row.version === null) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    void getList()
    return undefined
  }
  return row.version
}

async function handleAction(row: SupplyPurchaseExecution, code: ExecutionActionCode): Promise<void> {
  if (busy.value) return
  if (!hasAction(row, code)) {
    ElMessage.warning(checkPermi([ACTION_PERMISSIONS[code]])
      ? `当前状态不支持「${ACTION_LABELS[code]}」，请刷新后查看`
      : `缺少权限：${ACTION_PERMISSIONS[code]}`)
    return
  }
  if (code === 'EDIT') {
    await openEdit(row)
    return
  }
  const version = requireVersion(row)
  if (version === undefined) return
  const params = { companyId: companyKey.value, version }
  busy.value = true
  try {
    switch (code) {
      case 'SUBMIT': {
        await ElMessageBox.confirm(
          `提交执行单「${row.executionNo}」？提交后进入待确认，占用量将按任务分派量校验。`,
          '提交确认',
          { confirmButtonText: '提交', cancelButtonText: '取消', type: 'warning' }
        )
        await submitExecution(row.id, params)
        break
      }
      case 'CONFIRM': {
        if (isSelf(row.executorId)) {
          ElMessage.warning('执行确认须由非经办人做出，请交由他人确认后重试')
          return
        }
        await ElMessageBox.confirm(
          `确认执行单「${row.executionNo}」？确认将同事务回写请购已购量并重算任务完成度。确认与到货验收分属两环节，本页不做验收。`,
          '确认执行',
          { confirmButtonText: '确认', cancelButtonText: '取消', type: 'warning' }
        )
        await confirmExecution(row.id, params)
        break
      }
      case 'RETURN': {
        const reason = await promptText('退回执行单', '退回原因（必填，单据回到草稿）', true)
        await returnExecution(row.id, { ...params, reason: reason ?? '' })
        break
      }
      case 'CANCEL': {
        const reason = await promptText('取消执行单', '取消原因（必填；已确认单据请走红冲）', true)
        await cancelExecution(row.id, { ...params, reason: reason ?? '' })
        break
      }
      case 'REVERSE': {
        const reason = await promptText(
          '红冲执行单',
          '红冲原因（必填；整单红冲生成负数冲销单，一单仅可红冲一次）',
          true
        )
        const reversalId = await reverseExecution(row.id, { ...params, reason: reason ?? '' })
        ElMessage.success(`红冲完成，冲销单号已生成（ID ${reversalId}）`)
        busy.value = false
        await getList()
        if (detail.value?.id === row.id) await refreshDetail()
        return
      }
      case 'LINK_ORDER': {
        const poRefNo = await promptText('回填采购订单号', '采购订单号（必填）', true)
        if (!poRefNo) throw new Error('订单号不能为空')
        await linkExecutionOrder(row.id, { ...params, poRefNo })
        break
      }
      default:
        busy.value = false
        return
    }
    ElMessage.success(`「${row.executionNo}」${ACTION_LABELS[code]}成功`)
    await getList()
    if (detail.value?.id === row.id) await refreshDetail()
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    if (isExecutionVersionConflict(error)) {
      ElMessage.warning('执行单已被他人修改，列表已刷新，请确认最新状态后重试')
    } else {
      ElMessage.error(errorMessage(error))
    }
    await getList()
  } finally {
    busy.value = false
  }
}

async function handleDetailAction(code: ExecutionActionCode): Promise<void> {
  if (!detail.value) return
  await handleAction(detail.value, code)
}

// ---------------------------------------------------------------- 登记/编辑抽屉

const DECIMAL_PATTERN = /^\d+(\.\d{1,6})?$/
const AMOUNT_PATTERN = /^\d+(\.\d{1,6})?$/

interface ItemRow {
  taskItemId: Id
  itemName: string
  unitCode?: string
  assignedQty?: string
  executedQty?: string
  remaining: number
  selected: boolean
  purchasedQty: string
  unitPrice: string
  supplierItemCode: string
  lineType: ExecutionLineType
  remark: string
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const saving = ref(false)
const formRef = ref<FormInstance>()
const editingId = ref<Id>('')
const formVersion = ref<number | undefined>(undefined)
const taskLoading = ref(false)
const loadedTask = ref<SupplyPurchaseTask | undefined>(undefined)
const itemRows = ref<ItemRow[]>([])

const supplierOptions = ref<Array<{ id: Id; name: string }>>([])

function loadSuppliers(): void {
  if (supplierOptions.value.length > 0) return
  listSupplierOptions()
    .then((res) => {
      supplierOptions.value = (res.data ?? []).map((row) => ({
        id: String(row.id ?? ''),
        name: String(row.supplierName ?? row.id ?? '')
      }))
    })
    .catch(() => {
      supplierOptions.value = []
    })
}

const form = reactive({
  taskId: '' as Id,
  executionType: 'DIRECT' as ExecutionType,
  supplierId: '' as Id,
  purchaseDate: '',
  taxAmount: '',
  currencyCode: '',
  remark: ''
})

const rules = reactive<FormRules>({
  taskId: [{ required: true, message: '请输入任务 ID 并装载明细', trigger: 'blur' }],
  executionType: [{ required: true, message: '请选择执行方式', trigger: 'change' }],
  supplierId: [{ required: true, message: '请选择供应商（服务端快照名称）', trigger: 'change' }],
  taxAmount: [{
    validator: (_rule: unknown, value: string, callback: (error?: Error) => void) => {
      const text = (value ?? '').trim()
      callback(text === '' || AMOUNT_PATTERN.test(text) ? undefined : new Error('请输入非负小数（最多 6 位）'))
    },
    trigger: 'blur'
  }]
})

function today(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

function emptyForm(): void {
  Object.assign(form, {
    taskId: '',
    executionType: 'DIRECT' as ExecutionType,
    supplierId: '',
    purchaseDate: today(),
    taxAmount: '',
    currencyCode: '',
    remark: ''
  })
  itemRows.value = []
  loadedTask.value = undefined
}

async function loadTaskLines(taskId?: Id): Promise<void> {
  const id = (taskId ?? form.taskId).trim()
  if (id === '') {
    ElMessage.warning('请先填写采购任务 ID')
    return
  }
  if (!checkPermi([PERM.taskQuery])) {
    ElMessage.warning('缺少任务查询权限，无法装载任务明细')
    return
  }
  taskLoading.value = true
  try {
    const task = await getTask(id, companyKey.value)
    loadedTask.value = task
    form.taskId = task.id
    if (!form.currencyCode) form.currencyCode = task.currencyCode ?? ''
    const existing = new Map<Id, ItemRow>(
      itemRows.value.map((row: ItemRow) => [row.taskItemId, row])
    )
    itemRows.value = (task.lines ?? [])
      .filter((line: PurchaseTaskLine) => line.lineStatus !== 'CANCELLED')
      .map((line) => {
        const remaining = Number(Math.max(Number(line.assignedQty ?? 0) - Number(line.executedQty ?? 0), 0))
        const hit = existing.get(line.id)
        return {
          taskItemId: line.id,
          itemName: line.itemNameSnapshot ?? line.itemCodeSnapshot ?? line.requestLineId,
          unitCode: line.unitCode,
          assignedQty: line.assignedQty,
          executedQty: line.executedQty,
          remaining: Number.isFinite(remaining) ? remaining : 0,
          selected: hit ? hit.selected : remaining > 0,
          purchasedQty: hit ? hit.purchasedQty : remaining > 0 ? String(remaining) : '',
          unitPrice: hit?.unitPrice ?? '',
          supplierItemCode: hit?.supplierItemCode ?? '',
          lineType: hit?.lineType ?? 'STOCK',
          remark: hit?.remark ?? ''
        }
      })
    if (itemRows.value.length === 0) {
      ElMessage.info('该任务没有可执行的有效明细行')
    }
  } catch (error) {
    loadedTask.value = undefined
    itemRows.value = []
    ElMessage.error(errorMessage(error))
  } finally {
    taskLoading.value = false
  }
}

function openCreate(): void {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法登记执行')
    return
  }
  loadSuppliers()
  formMode.value = 'create'
  editingId.value = ''
  formVersion.value = undefined
  emptyForm()
  // 任务页跳转携带 taskId 时自动装载
  const preset = String(route.query.taskId ?? '')
  if (preset !== '') {
    form.taskId = preset
    void loadTaskLines(preset)
  }
  formVisible.value = true
}

async function openEdit(row: SupplyPurchaseExecution): Promise<void> {
  if (!hasAction(row, 'EDIT')) {
    ElMessage.warning('当前状态或服务端动作不允许编辑')
    return
  }
  loadSuppliers()
  const fresh = await fetchDetail(row.id)
  if (!fresh) return
  formMode.value = 'edit'
  editingId.value = fresh.id
  formVersion.value = fresh.version
  Object.assign(form, {
    taskId: fresh.taskId,
    executionType: fresh.executionType,
    supplierId: fresh.supplierId ?? '',
    purchaseDate: fresh.purchaseDate ?? '',
    taxAmount: fresh.taxAmount ?? '',
    currencyCode: fresh.currencyCode ?? '',
    remark: fresh.remark ?? ''
  })
  formVisible.value = true
  await loadTaskLines(fresh.taskId)
  // 回填草稿已有明细
  const byItem = new Map((fresh.items ?? []).map((item) => [item.taskItemId, item]))
  itemRows.value.forEach((line: ItemRow) => {
    const hit = byItem.get(line.taskItemId)
    if (hit) {
      line.selected = true
      line.purchasedQty = hit.purchasedQty ?? ''
      line.unitPrice = hit.unitPrice ?? ''
      line.supplierItemCode = hit.supplierItemCode ?? ''
      line.lineType = hit.lineType ?? 'STOCK'
      line.remark = hit.remark ?? ''
    }
  })
}

// ref 的类型在 vue-tsc 下不保留，显式声明返回值让下游（items.find 等）可推断
function buildItemsPayload(): ExecutionItemPayload[] {
  return itemRows.value
    .filter((row: ItemRow) => row.selected)
    .map((row: ItemRow) => ({
      taskItemId: row.taskItemId,
      purchasedQty: row.purchasedQty.trim(),
      unitPrice: row.unitPrice.trim(),
      supplierItemCode: row.supplierItemCode.trim() || undefined,
      lineType: row.lineType || undefined,
      remark: row.remark.trim() || undefined
    }))
}

async function handleSave(): Promise<void> {
  if (saving.value) return
  const formEl = formRef.value
  if (!formEl) return
  const valid = await formEl.validate().catch(() => false)
  if (!valid) return
  const items = buildItemsPayload()
  if (items.length === 0) {
    ElMessage.warning('请至少勾选一条任务明细行')
    return
  }
  const bad = items.find(
    (item) =>
      !DECIMAL_PATTERN.test(item.purchasedQty) ||
      item.purchasedQty === '0' ||
      !DECIMAL_PATTERN.test(item.unitPrice)
  )
  if (bad) {
    ElMessage.warning('采购数量需为正数、单价需为非负小数（最多 6 位）')
    return
  }
  saving.value = true
  try {
    const payload = {
      companyId: companyKey.value,
      taskId: form.taskId.trim(),
      executionType: form.executionType,
      supplierId: form.supplierId,
      purchaseDate: form.purchaseDate || undefined,
      taxAmount: form.taxAmount.trim() || undefined,
      currencyCode: form.currencyCode.trim() || undefined,
      remark: form.remark.trim() || undefined,
      items
    }
    if (formMode.value === 'create') {
      await createExecution(payload)
      ElMessage.success('执行单草稿已登记（直采校验通过，单号服务端发号）')
    } else {
      if (formVersion.value === undefined) {
        ElMessage.warning('缺少版本号，请关闭抽屉刷新后重试')
        return
      }
      await updateExecution(editingId.value, { ...payload, version: formVersion.value })
      ElMessage.success('执行单草稿已保存（明细整体重建）')
    }
    formVisible.value = false
    void getList()
  } catch (error) {
    if (isExecutionVersionConflict(error)) {
      ElMessage.warning('任务/执行单已被他人修改，已关闭表单并刷新，请核对最新数量后重试')
      formVisible.value = false
      void getList()
    } else {
      // 直采三重校验 / 拆单三式拒绝：后端文案标明触发规则，原样展示
      ElMessage.error(errorMessage(error))
    }
  } finally {
    saving.value = false
  }
}

// ---------------------------------------------------------------- 生命周期

watch(companyKey, (value: string, previous: string) => {
  if (value !== previous) {
    query.pageNum = 1
    void getList()
  }
})

onMounted(() => {
  const presetTask = String(route.query.taskId ?? '')
  if (presetTask !== '') query.taskId = presetTask
  void getList()
})
</script>

<template>
  <div class="app-container purchase-execution">
    <el-alert
      type="info"
      :closable="false"
      show-icon
      class="pe__alert"
      title="直接采购按「角色+分类+单笔金额」三重授权并做拆单规避检测；确认执行即回写请购已购量，确认与验收分属两环节"
      description="执行确认须由非经办人做出；税额缺省留空（NULL，不按 0 记账）；已确认单据只能整单红冲（生成负数冲销单）。"
    />
    <el-alert
      v-if="companyKey === ''"
      type="error"
      :closable="false"
      show-icon
      class="pe__alert"
      title="缺少公司上下文（companyId），本页查询与写入均不可用"
    />

    <el-form :inline="true" :model="query" class="pe__filters">
      <el-form-item label="关键字">
        <el-input
          v-model="query.keyword"
          clearable
          placeholder="执行单号 / 任务号 / 供应商"
          style="width: 200px"
          @keyup.enter="handleQuery"
        />
      </el-form-item>
      <el-form-item label="任务 ID">
        <el-input v-model="query.taskId" clearable placeholder="从任务页跳转自动带入" style="width: 160px" />
      </el-form-item>
      <el-form-item label="方式">
        <el-select v-model="query.executionType" clearable placeholder="全部" style="width: 120px">
          <el-option
            v-for="item in EXECUTION_TYPE_OPTIONS"
            :key="item.value"
            :label="item.label"
            :value="item.value"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="状态">
        <el-select v-model="query.status" clearable placeholder="全部" style="width: 120px">
          <el-option
            v-for="item in EXECUTION_STATUS_OPTIONS"
            :key="item.value"
            :label="item.label"
            :value="item.value"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="采购日期">
        <el-date-picker
          v-model="query.dateRange"
          type="daterange"
          value-format="YYYY-MM-DD"
          start-placeholder="开始"
          end-placeholder="结束"
          style="width: 240px"
        />
      </el-form-item>
      <el-form-item label="只看我的">
        <el-tooltip content="仅本人经办的执行单" placement="top">
          <el-switch v-model="query.onlyMine" @change="handleQuery" />
        </el-tooltip>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">查询</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="pe__toolbar">
      <el-col :span="1.5">
        <el-button v-hasPermi="[PERM.add]" type="primary" plain icon="Plus" @click="openCreate">
          登记执行
        </el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button icon="Refresh" @click="getList">刷新</el-button>
      </el-col>
    </el-row>

    <el-table v-loading="loading" :data="rows" row-key="id" border>
      <el-table-column prop="executionNo" label="执行单号" width="150" show-overflow-tooltip />
      <el-table-column prop="taskNoSnapshot" label="任务号" width="150" show-overflow-tooltip />
      <el-table-column label="方式" width="100">
        <template #default="{ row }">
          <el-tag size="small" :type="row.executionType === 'DIRECT' ? 'warning' : 'info'">
            {{ TYPE_LABELS[row.executionType as ExecutionType] ?? row.executionType }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="供应商" min-width="150" show-overflow-tooltip>
        <template #default="{ row }">{{ row.supplierNameSnapshot || '—' }}</template>
      </el-table-column>
      <el-table-column label="经办" width="100" show-overflow-tooltip>
        <template #default="{ row }">{{ row.executorName || '—' }}</template>
      </el-table-column>
      <el-table-column label="采购日期" width="110">
        <template #default="{ row }">{{ row.purchaseDate || '—' }}</template>
      </el-table-column>
      <el-table-column label="金额" width="140" align="right">
        <template #default="{ row }">
          <el-tooltip
            :content="row.taxAmount ? `税额 ${row.taxAmount}` : '税额未登记（NULL，不按 0 记账）'"
            placement="top"
          >
            <span>{{ row.amount || '—' }} {{ row.currencyCode || '' }}</span>
          </el-tooltip>
        </template>
      </el-table-column>
      <el-table-column label="状态" width="100" align="center">
        <template #default="{ row }">
          <el-tag :type="statusTagType(row.status)" size="small">
            {{ STATUS_LABELS[row.status as ExecutionStatus] ?? row.status }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="订单回填" width="110" show-overflow-tooltip>
        <template #default="{ row }">{{ row.poRefNo || (row.poSyncStatus === 'PENDING' ? '待回填' : '—') }}</template>
      </el-table-column>
      <el-table-column label="操作" width="240" fixed="right">
        <template #default="{ row }">
          <el-button v-hasPermi="[PERM.query]" link type="primary" @click="openDetail(row)">
            详情
          </el-button>
          <el-button v-if="offers(row, 'EDIT')" v-hasPermi="[PERM.edit]" link type="primary" @click="handleAction(row, 'EDIT')">
            编辑
          </el-button>
          <el-button v-if="offers(row, 'SUBMIT')" v-hasPermi="[PERM.edit]" link type="primary" @click="handleAction(row, 'SUBMIT')">
            提交
          </el-button>
          <el-button v-if="offers(row, 'CONFIRM')" v-hasPermi="[PERM.confirm]" link type="success" @click="handleAction(row, 'CONFIRM')">
            确认
          </el-button>
          <el-button v-if="offers(row, 'RETURN')" v-hasPermi="[PERM.confirm]" link type="warning" @click="handleAction(row, 'RETURN')">
            退回
          </el-button>
          <el-button v-if="offers(row, 'CANCEL')" v-hasPermi="[PERM.cancel]" link type="danger" @click="handleAction(row, 'CANCEL')">
            取消
          </el-button>
          <el-button v-if="offers(row, 'REVERSE')" v-hasPermi="[PERM.reverse]" link type="danger" @click="handleAction(row, 'REVERSE')">
            红冲
          </el-button>
          <el-button v-if="offers(row, 'LINK_ORDER')" v-hasPermi="[PERM.edit]" link type="primary" @click="handleAction(row, 'LINK_ORDER')">
            回填订单
          </el-button>
        </template>
      </el-table-column>
      <template #empty>
        <el-empty :image-size="72" description="暂无采购执行单" />
      </template>
    </el-table>

    <el-pagination
      :current-page="query.pageNum"
      :page-size="query.pageSize"
      :total="total"
      :page-sizes="[10, 20, 50, 100]"
      layout="total, sizes, prev, pager, next, jumper"
      class="pe__pagination"
      @size-change="handleSizeChange"
      @current-change="handlePageChange"
    />

    <!-- 详情抽屉 -->
    <el-drawer v-model="detailVisible" title="采购执行单详情" size="780px">
      <div v-loading="detailLoading">
        <el-descriptions v-if="detail" :column="2" border size="small">
          <el-descriptions-item label="执行单号">{{ detail.executionNo }}</el-descriptions-item>
          <el-descriptions-item label="任务号">{{ detail.taskNoSnapshot || detail.taskId }}</el-descriptions-item>
          <el-descriptions-item label="执行方式">
            {{ TYPE_LABELS[detail.executionType] ?? detail.executionType }}
            <el-tag v-if="detail.authorizationBasis" size="small" class="pe__tag-gap">
              授权：{{ detail.authorizationBasis }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="供应商">{{ detail.supplierNameSnapshot || detail.supplierId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="经办人">{{ detail.executorName || '—' }}</el-descriptions-item>
          <el-descriptions-item label="采购日期">{{ detail.purchaseDate || '—' }}</el-descriptions-item>
          <el-descriptions-item label="执行金额">
            {{ detail.amount || '—' }} {{ detail.currencyCode || '' }}
          </el-descriptions-item>
          <el-descriptions-item label="税额">
            {{ detail.taxAmount === undefined || detail.taxAmount === null ? '未登记（NULL）' : detail.taxAmount }}
          </el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="statusTagType(detail.status)" size="small">
              {{ STATUS_LABELS[detail.status] ?? detail.status }}
            </el-tag>
            <el-tag v-if="detail.reversalOfId" size="small" type="primary" class="pe__tag-gap">红冲单</el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="订单回填">
            {{ detail.poSyncStatus ?? '—' }} {{ detail.poRefNo || '' }}
          </el-descriptions-item>
          <el-descriptions-item v-if="detail.splitCheckNote" label="直采留痕" :span="2">
            {{ detail.splitCheckNote }}
          </el-descriptions-item>
          <el-descriptions-item v-if="detail.reverseReason" label="红冲原因" :span="2">
            {{ detail.reverseReason }}
          </el-descriptions-item>
          <el-descriptions-item v-if="detail.rejectReason" label="退回原因" :span="2">
            {{ detail.rejectReason }}
          </el-descriptions-item>
          <el-descriptions-item label="确认人/时间" :span="2">
            {{ detail.confirmedBy || '—' }} {{ formatDateTime(detail.confirmedAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="版本">{{ detail.version ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="创建/修改">
            {{ formatDateTime(detail.createdAt) }} / {{ formatDateTime(detail.updatedAt) }}
          </el-descriptions-item>
        </el-descriptions>

        <template v-if="detail">
          <el-divider content-position="left">执行明细（金额链服务端派生）</el-divider>
          <el-table :data="detail.items ?? []" size="small" border>
            <el-table-column label="物品" min-width="150" show-overflow-tooltip>
              <template #default="{ row }">{{ row.itemNameSnapshot || row.itemCodeSnapshot || row.taskItemId }}</template>
            </el-table-column>
            <el-table-column prop="purchasedQty" label="数量" width="90" />
            <el-table-column prop="stockQty" label="库存数量" width="100" />
            <el-table-column prop="unitPrice" label="单价" width="100" />
            <el-table-column label="行金额" width="120">
              <template #default="{ row }">{{ row.amount || '—' }} {{ row.currencyCode || '' }}</template>
            </el-table-column>
            <el-table-column label="行类型" width="90">
              <template #default="{ row }">{{ row.lineType || '—' }}</template>
            </el-table-column>
            <el-table-column prop="remark" label="备注" min-width="110" show-overflow-tooltip />
          </el-table>

          <div class="pe__detail-actions">
            <el-button
              v-for="code in detail.availableActions ?? []"
              :key="code"
              size="small"
              :type="code === 'CANCEL' || code === 'REVERSE' ? 'danger' : 'primary'"
              plain
              @click="handleDetailAction(code)"
            >
              {{ ACTION_LABELS[code] }}
            </el-button>
          </div>
        </template>
        <el-empty v-else-if="!detailLoading" :image-size="72" description="暂无详情数据" />
      </div>
    </el-drawer>

    <!-- 登记/编辑抽屉 -->
    <el-drawer v-model="formVisible" :title="formMode === 'create' ? '登记采购执行' : '编辑执行草稿'" size="800px">
      <el-form ref="formRef" :model="form" :rules="rules" label-width="110px">
        <el-form-item label="采购任务" prop="taskId">
          <div class="pe__task-row">
            <el-input v-model="form.taskId" placeholder="任务 ID（执行中/部分完成任务）" :disabled="formMode === 'edit'" />
            <el-button
              type="primary"
              plain
              :loading="taskLoading"
              :disabled="formMode === 'edit'"
              @click="loadTaskLines()"
            >
              装载明细
            </el-button>
          </div>
          <div v-if="loadedTask" class="pe__muted">
            {{ loadedTask.taskNo }} · {{ loadedTask.status }} · 负责人 {{ loadedTask.ownerName || '—' }}
          </div>
        </el-form-item>
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="执行方式" prop="executionType">
              <el-select v-model="form.executionType" style="width: 100%">
                <el-option
                  v-for="item in EXECUTION_TYPE_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="采购日期">
              <el-date-picker v-model="form.purchaseDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="供应商" prop="supplierId">
          <el-select v-model="form.supplierId" filterable placeholder="供应商主档（名称服务端快照）" style="width: 100%">
            <el-option v-for="item in supplierOptions" :key="item.id" :label="item.name" :value="item.id" />
          </el-select>
        </el-form-item>
        <el-alert
          v-if="form.executionType === 'DIRECT'"
          type="warning"
          :closable="false"
          show-icon
          class="pe__alert"
          title="直接采购将由服务端执行三重校验（角色/分类/单笔金额）与拆单规避三式检测，超限即拒绝并标明触发规则"
        />
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="税额" prop="taxAmount">
              <el-input v-model="form.taxAmount" placeholder="财务要素，缺失留空（不按 0 记账）" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="币种">
              <el-input v-model="form.currencyCode" maxlength="3" placeholder="缺省继承任务/请购单" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="备注">
          <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="500" show-word-limit />
        </el-form-item>

        <el-divider content-position="left">执行明细（数量 × 单价 = 行金额，服务端派生）</el-divider>
        <el-table v-if="itemRows.length > 0 || taskLoading" :data="itemRows" size="small" border v-loading="taskLoading">
          <el-table-column label="选择" width="60" align="center">
            <template #default="{ row }">
              <el-checkbox v-model="row.selected" />
            </template>
          </el-table-column>
          <el-table-column prop="itemName" label="物品" min-width="140" show-overflow-tooltip />
          <el-table-column label="分派/已执行" width="110">
            <template #default="{ row }">{{ row.assignedQty ?? '—' }} / {{ row.executedQty ?? '0' }}</template>
          </el-table-column>
          <el-table-column label="数量" width="110">
            <template #default="{ row }">
              <el-input v-model="row.purchasedQty" size="small" :disabled="!row.selected" placeholder="剩余可购" />
            </template>
          </el-table-column>
          <el-table-column label="单价" width="110">
            <template #default="{ row }">
              <el-input v-model="row.unitPrice" size="small" :disabled="!row.selected" />
            </template>
          </el-table-column>
          <el-table-column label="行类型" width="130">
            <template #default="{ row }">
              <el-select v-model="row.lineType" size="small" :disabled="!row.selected" style="width: 100%">
                <el-option label="入库" value="STOCK" />
                <el-option label="交付" value="DELIVERY" />
                <el-option label="非库存" value="NON_STOCK" />
              </el-select>
            </template>
          </el-table-column>
          <el-table-column label="供应商货号" width="130">
            <template #default="{ row }">
              <el-input v-model="row.supplierItemCode" size="small" :disabled="!row.selected" />
            </template>
          </el-table-column>
        </el-table>
        <el-empty v-else :image-size="60" description="填写任务 ID 后点击「装载明细」" />
      </el-form>
      <template #footer>
        <el-button @click="formVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSave">保存草稿</el-button>
      </template>
    </el-drawer>
  </div>
</template>

<style scoped>
.purchase-execution {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.pe__alert {
  margin-bottom: 0;
}

.pe__filters {
  margin-top: 0;
}

.pe__toolbar {
  margin-bottom: 8px;
}

.pe__muted {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.pe__task-row {
  display: flex;
  gap: 8px;
  width: 100%;
}

.pe__tag-gap {
  margin-left: 6px;
}

.pe__detail-actions {
  margin-top: 12px;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.pe__pagination {
  margin-top: 8px;
  justify-content: flex-end;
}
</style>
