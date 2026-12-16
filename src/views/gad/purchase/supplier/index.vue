<script setup name="PurchaseSupplier" lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'

import {
  confirmLinkage,
  convertQuotation,
  createLinkage,
  createQuotation,
  getCurrentQuotation,
  getLinkage,
  listLinkages,
  listQuotations,
  resumeLinkage,
  suspendLinkage,
  terminateLinkage,
  updateLinkage,
  voidQuotation
} from '@/api/gad/purchase/supplier'
import type {
  Id,
  ItemQuotation,
  ItemSupplierLinkage,
  LinkageActionCode,
  LinkageStatus,
  LinkageUpsertPayload,
  QuotationUpsertPayload
} from '@/types/gad/purchase/supplier'
import { LINKAGE_ACTION_LABELS, LINKAGE_STATUS_LABELS } from '@/types/gad/purchase/supplier'
import { listItemOptions } from '@/api/gad/purchase/item'
import type { SupplyItem } from '@/types/gad/purchase/item'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'
import { listGadDictItems } from '@/api/gad/purchase/dict'
import type { GadDictOption } from '@/api/gad/purchase/dict'

/**
 * GAD-02.1.2 物品供应商关联 + 报价历史页（后端 `SupplyItemSupplierController`）。
 *
 * 边界：
 * - 关联四态 PENDING/ACTIVE/SUSPENDED/TERMINATED，状态动作走独立端点；
 *   本表无 version_no，动作只传 companyId，服务端原子 CAS，0 行即状态冲突（刷新兜底）；
 * - 可用动作内嵌在列表 VO（availableActions），无需逐行补取；CLOSE 动作码 = 终止；
 * - 供应商主档在 ERP 域（本切片仅暴露 SupplierGateway 校验），无列表查询端点，
 *   supplierId 走手工录入 + 服务端存在性/启用校验（fail-closed）；
 * - 报价只追加：改价=新增记录；作废走独立端点（原因入流转日志）；
 *   转关联：已有记录更新回填来源报价，否则新建 PENDING 关联；
 * - 唯一约束（SV-E01 同组合唯一 / 默认、优选唯一降级）最终裁决在服务端。
 */
const props = defineProps<{ companyId?: string | number }>()

const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:supply:supplier:list',
  query: 'gad:supply:supplier:query',
  add: 'gad:supply:supplier:add',
  edit: 'gad:supply:supplier:edit',
  terminate: 'gad:supply:supplier:terminate',
  quotation: 'gad:supply:supplier:quotation'
} as const

const ACTION_PERMISSIONS: Record<LinkageActionCode, string> = {
  VIEW: PERM.query,
  EDIT: PERM.edit,
  CONFIRM: PERM.edit,
  SUSPEND: PERM.edit,
  RESUME: PERM.edit,
  CLOSE: PERM.terminate
}

// ---------------------------------------------------------------- 工具

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

function offers(row: ItemSupplierLinkage, code: LinkageActionCode): boolean {
  return (row.availableActions ?? []).includes(code)
}

function hasAction(row: ItemSupplierLinkage, code: LinkageActionCode): boolean {
  return offers(row, code) && checkPermi([ACTION_PERMISSIONS[code]])
}

function statusTagType(status?: LinkageStatus): 'info' | 'warning' | 'success' | 'danger' {
  if (status === 'ACTIVE') return 'success'
  if (status === 'PENDING') return 'warning'
  if (status === 'SUSPENDED') return 'info'
  if (status === 'TERMINATED') return 'danger'
  return 'info'
}

function money(value?: string): string {
  if (value === undefined || value === null || value === '') return '—'
  const num = Number(value)
  return Number.isFinite(num) ? num.toFixed(2) : value
}

function trimmed(value: string | number | undefined): string | undefined {
  const text = String(value ?? '').trim()
  return text === '' ? undefined : text
}

function supplierLabel(row: ItemSupplierLinkage): string {
  return row.supplierName || (row.supplierId ? `#${row.supplierId}` : '—')
}

const unitDict = ref<GadDictOption[]>([])
watch(
  companyKey,
  (company: string) => {
    if (company === '') return
    void listGadDictItems('gad_supply_unit', company)
      .then((items) => {
        unitDict.value = items
      })
      .catch(() => {
        unitDict.value = []
      })
  },
  { immediate: true }
)

function unitLabel(code?: string): string {
  if (!code) return '—'
  const hit = unitDict.value.find((item: GadDictOption) => item.value === code)
  return hit ? hit.label : code
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const busy = ref(false)
const rows = ref<ItemSupplierLinkage[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  status: '' as LinkageStatus | '',
  itemId: '' as Id | ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法查询供货关联')
    return
  }
  if (!checkPermi([PERM.list])) {
    ElMessage.warning('当前用户没有供货关联查询权限')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listLinkages({
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      companyId: companyKey.value,
      keyword: trimmed(query.keyword),
      status: (query.status || undefined) as LinkageStatus | undefined,
      itemId: query.itemId || undefined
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
  query.status = ''
  query.itemId = ''
  queryFilterItemLabel.value = ''
  query.pageNum = 1
  void getList()
}

// 列表物品筛选复用远程搜索
const queryItemOptions = ref<SupplyItem[]>([])
const queryFilterItemLabel = ref('')

async function searchQueryItems(keyword: string): Promise<void> {
  if (companyKey.value === '') return
  try {
    queryItemOptions.value = await listItemOptions({
      companyId: companyKey.value,
      keyword: trimmed(keyword),
      limit: 30
    })
  } catch {
    queryItemOptions.value = []
  }
}

function onQueryItemChange(value: Id | undefined): void {
  query.itemId = value ?? ''
  handleQuery()
}

// ---------------------------------------------------------------- 关联表单

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const saving = ref(false)
const editingId = ref<Id>('')
const formRef = ref<FormInstance>()

const form = reactive({
  itemId: '' as Id | '',
  itemLabel: '',
  supplierId: '',
  supplierItemCode: '',
  supplierItemName: '',
  quotedPrice: '',
  itemQtyPerSupplierUnit: '1',
  supplierUnitCode: '',
  contractPrice: '',
  taxRate: '',
  priceType: '',
  isDefault: false,
  isPreferred: false,
  currencyCode: '',
  leadTimeDays: undefined as number | undefined,
  effectiveFrom: '',
  effectiveTo: '',
  remark: ''
})

const formRules = computed<FormRules>(() => ({
  itemId: [{ required: formMode.value === 'create', message: '请选择物品', trigger: 'change' }],
  supplierId: [{ required: formMode.value === 'create', message: '请填写供应商 ID', trigger: 'blur' }],
  itemQtyPerSupplierUnit: [
    {
      required: true,
      validator: (_rule: unknown, value: string | number | boolean | undefined, callback: (error?: Error) => void) => {
        const num = Number(String(value ?? '').trim())
        if (!Number.isFinite(num) || num <= 0) {
          callback(new Error('单位换算系数必须大于 0（SV-E04）'))
        } else {
          callback()
        }
      },
      trigger: 'blur'
    }
  ]
}))

// 表单物品远程搜索
const itemOptions = ref<SupplyItem[]>([])
const itemSearching = ref(false)

async function searchItems(keyword: string): Promise<void> {
  if (companyKey.value === '') return
  itemSearching.value = true
  try {
    itemOptions.value = await listItemOptions({
      companyId: companyKey.value,
      keyword: trimmed(keyword),
      limit: 30
    })
  } catch (error) {
    itemOptions.value = []
    ElMessage.error(errorMessage(error))
  } finally {
    itemSearching.value = false
  }
}

function onFormItemChange(value: Id | undefined): void {
  const hit = value ? itemOptions.value.find((item: SupplyItem) => item.id === value) : undefined
  form.itemId = value ?? ''
  form.itemLabel = hit ? `${hit.itemName}（${hit.itemCode ?? '—'}）` : ''
  if (hit && !form.supplierUnitCode && hit.unitCode) {
    // 默认以物品基本单位起算，换算系数保持可编辑
    form.supplierUnitCode = hit.unitCode
  }
}

function openCreate(): void {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法新增供货关联')
    return
  }
  formMode.value = 'create'
  editingId.value = ''
  Object.assign(form, {
    itemId: '',
    itemLabel: '',
    supplierId: '',
    supplierItemCode: '',
    supplierItemName: '',
    quotedPrice: '',
    itemQtyPerSupplierUnit: '1',
    supplierUnitCode: '',
    contractPrice: '',
    taxRate: '',
    priceType: '',
    isDefault: false,
    isPreferred: false,
    currencyCode: '',
    leadTimeDays: undefined,
    effectiveFrom: '',
    effectiveTo: '',
    remark: ''
  })
  void searchItems('')
  formVisible.value = true
}

async function openEdit(row: ItemSupplierLinkage): Promise<void> {
  if (!hasAction(row, 'EDIT')) {
    ElMessage.warning('当前状态或服务端动作不允许编辑')
    return
  }
  try {
    const detail = await getLinkage(row.id, companyKey.value)
    formMode.value = 'edit'
    editingId.value = detail.id
    Object.assign(form, {
      itemId: detail.itemId ?? '',
      itemLabel: `${detail.itemName ?? ''}（${detail.itemCode ?? '—'}）`,
      supplierId: String(detail.supplierId ?? ''),
      supplierItemCode: detail.supplierItemCode ?? '',
      supplierItemName: detail.supplierItemName ?? '',
      quotedPrice: detail.quotedPrice ?? '',
      itemQtyPerSupplierUnit: detail.itemQtyPerSupplierUnit ?? '1',
      supplierUnitCode: detail.supplierUnitCode ?? '',
      contractPrice: detail.contractPrice ?? '',
      taxRate: detail.taxRate ?? '',
      priceType: detail.priceType ?? '',
      isDefault: detail.isDefault === 1,
      isPreferred: detail.isPreferred === 1,
      currencyCode: detail.currencyCode ?? '',
      leadTimeDays: detail.leadTimeDays ?? undefined,
      effectiveFrom: detail.effectiveFrom ?? '',
      effectiveTo: detail.effectiveTo ?? '',
      remark: detail.remark ?? ''
    })
    void searchItems('')
    formVisible.value = true
  } catch (error) {
    ElMessage.error(errorMessage(error))
  }
}

function buildPayload(): LinkageUpsertPayload {
  return {
    companyId: companyKey.value,
    itemId: form.itemId || undefined,
    supplierId: trimmed(form.supplierId),
    supplierItemCode: trimmed(form.supplierItemCode),
    supplierItemName: trimmed(form.supplierItemName),
    quotedPrice: trimmed(form.quotedPrice),
    itemQtyPerSupplierUnit: String(form.itemQtyPerSupplierUnit ?? '').trim() || '1',
    supplierUnitCode: trimmed(form.supplierUnitCode),
    contractPrice: trimmed(form.contractPrice),
    taxRate: trimmed(form.taxRate),
    priceType: (form.priceType || undefined) as LinkageUpsertPayload['priceType'],
    isDefault: form.isDefault ? 1 : 0,
    isPreferred: form.isPreferred ? 1 : 0,
    currencyCode: trimmed(form.currencyCode),
    leadTimeDays: form.leadTimeDays,
    effectiveFrom: trimmed(form.effectiveFrom),
    effectiveTo: trimmed(form.effectiveTo),
    remark: trimmed(form.remark)
  }
}

async function handleSave(): Promise<void> {
  if (saving.value) return
  const formEl = formRef.value
  if (!formEl) return
  const valid = await formEl.validate().catch(() => false)
  if (!valid) return
  saving.value = true
  try {
    if (formMode.value === 'create') {
      await createLinkage(buildPayload())
      ElMessage.success('关联已建档（待确认），请由他人确认后生效')
    } else {
      await updateLinkage(editingId.value, { ...buildPayload(), id: editingId.value })
      ElMessage.success('关联已保存')
    }
    formVisible.value = false
    void getList()
  } catch (error) {
    const message = errorMessage(error)
    if (message.includes('已存在')) {
      ElMessage.error(`${message}（SV-E01：同一物品+供应商仅允许一条关联，请直接编辑既有记录）`)
    } else {
      ElMessage.error(message)
    }
    void getList()
  } finally {
    saving.value = false
  }
}

// ---------------------------------------------------------------- 状态动作

async function promptReason(title: string, placeholder: string): Promise<string | undefined> {
  try {
    const result = await ElMessageBox.prompt(title, placeholder, {
      inputType: 'textarea',
      inputValidator: (value: string) => (String(value ?? '').trim() === '' ? '终止/暂停原因必填' : true)
    })
    return String(result.value ?? '').trim() || undefined
  } catch {
    return undefined
  }
}

async function handleAction(row: ItemSupplierLinkage, code: LinkageActionCode): Promise<void> {
  if (busy.value) return
  if (!hasAction(row, code)) {
    ElMessage.warning(checkPermi([ACTION_PERMISSIONS[code]])
      ? `当前状态不支持「${LINKAGE_ACTION_LABELS[code]}」，请刷新后查看`
      : `缺少权限：${ACTION_PERMISSIONS[code]}`)
    return
  }
  busy.value = true
  try {
    if (code === 'CONFIRM') {
      const ok = await ElMessageBox.confirm(
        `确认物品「${row.itemName ?? '—'}」与供应商「${supplierLabel(row)}」进入合作中？确认人须与建档人不同（SV-E09）。`,
        '确认关联',
        { type: 'warning' }
      ).catch(() => false)
      if (!ok) return
      await confirmLinkage(row.id, companyKey.value)
      ElMessage.success('关联已确认生效')
    } else if (code === 'SUSPEND') {
      const reason = await promptReason('暂停原因（必填）', '暂停后请购单不再可选该供应商')
      if (reason === undefined) return
      await suspendLinkage(row.id, companyKey.value, reason)
      ElMessage.success('关联已暂停（原因已入流转日志）')
    } else if (code === 'RESUME') {
      const ok = await ElMessageBox.confirm('恢复该关联为合作中？物品须仍为生效状态。', '恢复关联', {
        type: 'warning'
      }).catch(() => false)
      if (!ok) return
      await resumeLinkage(row.id, companyKey.value)
      ElMessage.success('关联已恢复')
    } else if (code === 'CLOSE') {
      const reason = await promptReason('终止原因（必填）', '终止为终态，同组合不可再建档（SV-E08）')
      if (reason === undefined) return
      await terminateLinkage(row.id, companyKey.value, reason)
      ElMessage.success('关联已终止')
    }
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
    void getList()
  } finally {
    busy.value = false
  }
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<ItemSupplierLinkage | undefined>(undefined)

async function openDetail(row: ItemSupplierLinkage): Promise<void> {
  detailVisible.value = true
  detailLoading.value = true
  try {
    detail.value = await getLinkage(row.id, companyKey.value)
  } catch (error) {
    detail.value = undefined
    ElMessage.error(errorMessage(error))
  } finally {
    detailLoading.value = false
  }
}

// ---------------------------------------------------------------- 报价历史

const quotationVisible = ref(false)
const quotationLoading = ref(false)
const quotations = ref<ItemQuotation[]>([])
const currentQuotation = ref<ItemQuotation | null>(null)
const quotationScope = reactive({ itemId: '' as Id | '', itemLabel: '', supplierId: '' })

async function loadQuotations(): Promise<void> {
  if (quotationScope.itemId === '') return
  quotationLoading.value = true
  try {
    const [list, current] = await Promise.all([
      listQuotations({
        companyId: companyKey.value,
        itemId: quotationScope.itemId,
        supplierId: trimmed(quotationScope.supplierId),
        limit: 50
      }),
      getCurrentQuotation({
        companyId: companyKey.value,
        itemId: quotationScope.itemId,
        supplierId: trimmed(quotationScope.supplierId)
      })
    ])
    quotations.value = list
    currentQuotation.value = current
  } catch (error) {
    quotations.value = []
    currentQuotation.value = null
    ElMessage.error(errorMessage(error))
  } finally {
    quotationLoading.value = false
  }
}

function openQuotations(itemId?: Id, itemLabel?: string, supplierId?: Id): void {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文')
    return
  }
  if (!itemId) {
    ElMessage.warning('该关联缺少物品信息，无法查看报价历史')
    return
  }
  quotationScope.itemId = itemId
  quotationScope.itemLabel = itemLabel ?? ''
  quotationScope.supplierId = supplierId ? String(supplierId) : ''
  quotationVisible.value = true
  void loadQuotations()
}

// 报价登记表单（只追加）
const quoteFormVisible = ref(false)
const quoteSaving = ref(false)
const quoteFormRef = ref<FormInstance>()
const quoteForm = reactive({
  quotationNo: '',
  supplierId: '',
  unitCode: '',
  quotedPrice: '',
  currencyCode: '',
  minOrderQty: '',
  taxRate: '',
  leadTimeDays: undefined as number | undefined,
  validFrom: '',
  validTo: '',
  sourceType: 'MANUAL',
  remark: ''
})
const quoteRules = computed<FormRules>(() => ({
  quotationNo: [{ required: true, message: '报价单号必填（公司内唯一）', trigger: 'blur' }],
  supplierId: [{ required: true, message: '供应商 ID 必填', trigger: 'blur' }],
  quotedPrice: [
    {
      required: true,
      validator: (_rule: unknown, value: string | number | boolean | undefined, callback: (error?: Error) => void) => {
        const num = Number(String(value ?? '').trim())
        if (!Number.isFinite(num) || num <= 0) callback(new Error('报价必须大于 0'))
        else callback()
      },
      trigger: 'blur'
    }
  ],
  validTo: [{ required: true, message: '有效期至必填（Q3：无失效期报价不可登记）', trigger: 'change' }]
}))

function openQuoteForm(): void {
  Object.assign(quoteForm, {
    quotationNo: '',
    supplierId: quotationScope.supplierId || '',
    unitCode: '',
    quotedPrice: '',
    currencyCode: '',
    minOrderQty: '',
    taxRate: '',
    leadTimeDays: undefined,
    validFrom: '',
    validTo: '',
    sourceType: 'MANUAL',
    remark: ''
  })
  quoteFormVisible.value = true
}

async function handleCreateQuotation(): Promise<void> {
  if (quoteSaving.value) return
  const formEl = quoteFormRef.value
  if (!formEl) return
  const valid = await formEl.validate().catch(() => false)
  if (!valid) return
  quoteSaving.value = true
  try {
    const payload: QuotationUpsertPayload = {
      companyId: companyKey.value,
      quotationNo: quoteForm.quotationNo.trim(),
      itemId: quotationScope.itemId as Id,
      supplierId: quoteForm.supplierId.trim(),
      unitCode: trimmed(quoteForm.unitCode),
      quotedPrice: quoteForm.quotedPrice.trim(),
      currencyCode: trimmed(quoteForm.currencyCode),
      minOrderQty: trimmed(quoteForm.minOrderQty),
      taxRate: trimmed(quoteForm.taxRate),
      leadTimeDays: quoteForm.leadTimeDays,
      validFrom: trimmed(quoteForm.validFrom),
      validTo: quoteForm.validTo,
      sourceType: quoteForm.sourceType as QuotationUpsertPayload['sourceType'],
      remark: trimmed(quoteForm.remark)
    }
    await createQuotation(payload)
    ElMessage.success('报价已登记（历史只追加，改价请再次登记）')
    quoteFormVisible.value = false
    void loadQuotations()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    quoteSaving.value = false
  }
}

async function handleVoidQuotation(row: ItemQuotation): Promise<void> {
  if (busy.value) return
  const reason = await promptReason('作废原因（必填）', '报价不可修改，作废后请重新登记')
  if (reason === undefined) return
  busy.value = true
  try {
    await voidQuotation(row.id, companyKey.value, reason)
    ElMessage.success('报价已作废')
    void loadQuotations()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    busy.value = false
  }
}

/** 报价转关联：已有记录更新回填来源，否则新建 PENDING；同组合已终止会被拒绝 */
async function handleConvertQuotation(row: ItemQuotation): Promise<void> {
  if (busy.value) return
  let factor: string | undefined
  try {
    const result = await ElMessageBox.prompt(
      `将报价「${row.quotationNo}」转入供货关联：换算系数（1 供应商单位 = ? 物品单位）可留空默认 1。`,
      '报价转关联',
      {
        inputValue: '1',
        inputValidator: (value: string) => {
          const text = String(value ?? '').trim()
          if (text === '') return true
          const num = Number(text)
          return Number.isFinite(num) && num > 0 ? true : '换算系数必须大于 0'
        }
      }
    )
    factor = trimmed(result.value)
  } catch {
    return
  }
  busy.value = true
  try {
    const linkageId = await convertQuotation(row.id, companyKey.value, factor)
    ElMessage.success(`已转入供货关联（ID ${linkageId}），新建记录为待确认态`)
    void loadQuotations()
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    busy.value = false
  }
}

function quotationTag(row: ItemQuotation): { label: string; type: 'success' | 'info' | 'danger' } {
  if (row.expired === true) return { label: '已过期', type: 'danger' }
  if (row.currentEffective === true) return { label: '当前有效', type: 'success' }
  return { label: '历史', type: 'info' }
}

// ---------------------------------------------------------------- 生命周期

onMounted(() => {
  void getList()
})

watch(companyKey, (value: string, previous: string) => {
  if (value !== previous) {
    query.pageNum = 1
    void getList()
  }
})
</script>

<template>
  <div class="app-container purchase-supplier">
    <el-alert
      type="info"
      :closable="false"
      show-icon
      class="ps__alert"
      title="供货关联四态：待确认 → 合作中 ⇄ 已暂停 → 已终止（终态）；建档后需他人确认方可在请购中选用（SV-E07）"
      description="同物品+供应商仅允许一条关联；默认/优选供应商各自唯一，新的设置会自动降级旧记录；报价历史只追加、不可修改，改价=再登记一笔。"
    />
    <el-alert
      v-if="companyKey === ''"
      type="error"
      :closable="false"
      show-icon
      class="ps__alert"
      title="缺少公司上下文（companyId），本页查询与写入均不可用"
    />

    <el-form :inline="true" :model="query" class="ps__filters">
      <el-form-item label="关键字">
        <el-input
          v-model="query.keyword"
          clearable
          placeholder="物品 / 供应商编号或名称"
          style="width: 200px"
          @keyup.enter="handleQuery"
        />
      </el-form-item>
      <el-form-item label="物品">
        <el-select
          :model-value="query.itemId || undefined"
          filterable
          remote
          clearable
          placeholder="搜索物品"
          :remote-method="searchQueryItems"
          style="width: 200px"
          @update:model-value="onQueryItemChange"
        >
          <el-option
            v-for="item in queryItemOptions"
            :key="item.id"
            :label="`${item.itemName}（${item.itemCode ?? '—'}）`"
            :value="item.id"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="状态">
        <el-select v-model="query.status" clearable placeholder="全部" style="width: 120px">
          <el-option
            v-for="(label, value) in LINKAGE_STATUS_LABELS"
            :key="value"
            :label="label"
            :value="value"
          />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">查询</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="ps__toolbar">
      <el-col :span="1.5">
        <el-button v-hasPermi="[PERM.add]" type="primary" plain icon="Plus" @click="openCreate">
          新增关联
        </el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button icon="Refresh" @click="getList">刷新</el-button>
      </el-col>
    </el-row>

    <el-table v-loading="loading" :data="rows" row-key="id" border>
      <el-table-column label="物品" min-width="180" show-overflow-tooltip>
        <template #default="{ row }">
          {{ row.itemName || '—' }}
          <span class="ps__muted">{{ row.itemCode }}</span>
        </template>
      </el-table-column>
      <el-table-column label="供应商" min-width="150" show-overflow-tooltip>
        <template #default="{ row }">
          {{ supplierLabel(row) }}
          <span v-if="row.supplierCode" class="ps__muted">{{ row.supplierCode }}</span>
        </template>
      </el-table-column>
      <el-table-column label="供方货号" min-width="120" show-overflow-tooltip>
        <template #default="{ row }">
          {{ [row.supplierItemCode, row.supplierItemName].filter(Boolean).join(' / ') || '—' }}
        </template>
      </el-table-column>
      <el-table-column label="价格" width="150" align="right">
        <template #default="{ row }">
          <div>报价 {{ money(row.quotedPrice) }}</div>
          <div v-if="row.contractPrice" class="ps__muted ps__right">合同 {{ money(row.contractPrice) }}</div>
        </template>
      </el-table-column>
      <el-table-column label="价格类型" width="90" align="center">
        <template #default="{ row }">{{ row.priceType || '—' }}</template>
      </el-table-column>
      <el-table-column label="换算" width="120" show-overflow-tooltip>
        <template #default="{ row }">
          1 {{ unitLabel(row.supplierUnitCode) }} = {{ row.itemQtyPerSupplierUnit ?? '—' }}
        </template>
      </el-table-column>
      <el-table-column label="标记" width="100" align="center">
        <template #default="{ row }">
          <el-tag v-if="row.isDefault === 1" size="small">默认</el-tag>
          <el-tag v-if="row.isPreferred === 1" size="small" type="success">优选</el-tag>
          <span v-if="row.isDefault !== 1 && row.isPreferred !== 1">—</span>
        </template>
      </el-table-column>
      <el-table-column label="有效期" width="170">
        <template #default="{ row }">
          {{ row.effectiveFrom || '—' }} ~ {{ row.effectiveTo || '—' }}
        </template>
      </el-table-column>
      <el-table-column label="状态" width="95" align="center">
        <template #default="{ row }">
          <el-tooltip v-if="row.status === 'TERMINATED' && row.terminateReason" :content="row.terminateReason">
            <el-tag :type="statusTagType(row.status)" size="small">
              {{ LINKAGE_STATUS_LABELS[row.status as LinkageStatus] ?? row.status }}
            </el-tag>
          </el-tooltip>
          <el-tag v-else :type="statusTagType(row.status)" size="small">
            {{ LINKAGE_STATUS_LABELS[row.status as LinkageStatus] ?? row.status }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="最近修改" width="155">
        <template #default="{ row }">{{ formatDateTime(row.updatedAt || row.createdAt) }}</template>
      </el-table-column>
      <el-table-column label="操作" width="300" fixed="right">
        <template #default="{ row }">
          <el-button v-hasPermi="[PERM.query]" link type="primary" @click="openDetail(row)">详情</el-button>
          <el-button link type="info" @click="openQuotations(row.itemId, row.itemName, row.supplierId)">
            报价
          </el-button>
          <el-button v-if="hasAction(row, 'EDIT')" v-hasPermi="[PERM.edit]" link type="primary" @click="openEdit(row)">
            编辑
          </el-button>
          <el-button v-if="hasAction(row, 'CONFIRM')" v-hasPermi="[PERM.edit]" link type="success" @click="handleAction(row, 'CONFIRM')">
            确认
          </el-button>
          <el-button v-if="hasAction(row, 'SUSPEND')" v-hasPermi="[PERM.edit]" link type="warning" @click="handleAction(row, 'SUSPEND')">
            暂停
          </el-button>
          <el-button v-if="hasAction(row, 'RESUME')" v-hasPermi="[PERM.edit]" link type="success" @click="handleAction(row, 'RESUME')">
            恢复
          </el-button>
          <el-button v-if="hasAction(row, 'CLOSE')" v-hasPermi="[PERM.terminate]" link type="danger" @click="handleAction(row, 'CLOSE')">
            终止
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-pagination
      v-model:current-page="query.pageNum"
      v-model:page-size="query.pageSize"
      :total="total"
      :page-sizes="[10, 20, 50]"
      layout="total, sizes, prev, pager, next"
      class="ps__pager"
      @current-change="handlePageChange"
      @size-change="handleSizeChange"
    />

    <!-- 关联表单 -->
    <el-dialog v-model="formVisible" :title="formMode === 'create' ? '新增供货关联' : '编辑供货关联'" width="720px">
      <el-form ref="formRef" :model="form" :rules="formRules" label-width="110px">
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="物品" prop="itemId">
              <el-select
                v-if="formMode === 'create'"
                v-model="form.itemId"
                filterable
                remote
                clearable
                placeholder="搜索物品名称/编码"
                :remote-method="searchItems"
                :loading="itemSearching"
                style="width: 100%"
                @update:model-value="onFormItemChange"
              >
                <el-option
                  v-for="item in itemOptions"
                  :key="item.id"
                  :label="`${item.itemName}（${item.itemCode ?? '—'}）`"
                  :value="item.id"
                />
              </el-select>
              <el-input v-else :model-value="form.itemLabel" disabled />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="供应商 ID" prop="supplierId">
              <el-input v-model="form.supplierId" :disabled="formMode === 'edit'" placeholder="ERP 供应商主档 ID（建后不可换）" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="供方货号">
              <el-input v-model="form.supplierItemCode" maxlength="64" placeholder="选填" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="供方品名">
              <el-input v-model="form.supplierItemName" maxlength="120" placeholder="选填" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="报价单价">
              <el-input v-model="form.quotedPrice" placeholder="选填" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="合同价">
              <el-input v-model="form.contractPrice" placeholder="选填" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="价格类型">
              <el-select v-model="form.priceType" clearable placeholder="选填" style="width: 100%">
                <el-option label="合同价" value="CONTRACT" />
                <el-option label="报价" value="QUOTE" />
                <el-option label="历史价" value="HISTORY" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="供应商单位">
              <el-select v-model="form.supplierUnitCode" clearable placeholder="如 箱" style="width: 100%">
                <el-option v-for="item in unitDict" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="换算系数" prop="itemQtyPerSupplierUnit">
              <el-tooltip content="1 个供应商单位折算多少个物品单位，必须 > 0（SV-E04）" placement="top">
                <el-input v-model="form.itemQtyPerSupplierUnit" placeholder="> 0，默认 1" />
              </el-tooltip>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="税率(%)">
              <el-input v-model="form.taxRate" placeholder="选填" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="币种">
              <el-input v-model="form.currencyCode" maxlength="8" placeholder="如 CNY" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="交货周期(天)">
              <el-input-number v-model="form.leadTimeDays" :min="0" :max="3650" controls-position="right" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="4">
            <el-form-item label="默认">
              <el-switch v-model="form.isDefault" />
            </el-form-item>
          </el-col>
          <el-col :span="4">
            <el-form-item label="优选">
              <el-switch v-model="form.isPreferred" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="生效日期">
              <el-date-picker v-model="form.effectiveFrom" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="失效日期">
              <el-date-picker v-model="form.effectiveTo" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="备注">
              <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="500" show-word-limit />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
      <template #footer>
        <el-button @click="formVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSave">保存</el-button>
      </template>
    </el-dialog>

    <!-- 关联详情 -->
    <el-drawer v-model="detailVisible" size="480px" title="供货关联详情">
      <div v-loading="detailLoading">
        <el-descriptions v-if="detail" :column="1" border size="small">
          <el-descriptions-item label="物品">
            {{ detail.itemName || '—' }}（{{ detail.itemCode || '—' }}）
          </el-descriptions-item>
          <el-descriptions-item label="供应商">
            {{ supplierLabel(detail) }}（{{ detail.supplierCode || detail.supplierId || '—' }}）
          </el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="statusTagType(detail.status)" size="small">
              {{ LINKAGE_STATUS_LABELS[detail.status] ?? detail.status }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="供方货号/品名">
            {{ [detail.supplierItemCode, detail.supplierItemName].filter(Boolean).join(' / ') || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="报价 / 合同价">
            {{ money(detail.quotedPrice) }} / {{ money(detail.contractPrice) }}
            <span v-if="detail.priceType" class="ps__muted">（{{ detail.priceType }}）</span>
          </el-descriptions-item>
          <el-descriptions-item label="换算系数">
            1 {{ unitLabel(detail.supplierUnitCode) }} = {{ detail.itemQtyPerSupplierUnit ?? '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="默认 / 优选">
            {{ detail.isDefault === 1 ? '默认' : '—' }} / {{ detail.isPreferred === 1 ? '优选' : '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="来源报价">
            {{ detail.sourceQuotationId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="有效期">
            {{ detail.effectiveFrom || '—' }} ~ {{ detail.effectiveTo || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="交货周期">{{ detail.leadTimeDays ?? '—' }} 天</el-descriptions-item>
          <el-descriptions-item label="备注">{{ detail.remark || '—' }}</el-descriptions-item>
          <el-descriptions-item label="建档">
            {{ detail.createdBy || '—' }} / {{ formatDateTime(detail.createdAt) }}
          </el-descriptions-item>
          <el-descriptions-item v-if="detail.terminatedAt" label="终止信息">
            {{ formatDateTime(detail.terminatedAt) }}
            <span v-if="detail.terminateReason" class="ps__muted">（{{ detail.terminateReason }}）</span>
          </el-descriptions-item>
        </el-descriptions>
        <el-empty v-else-if="!detailLoading" description="暂无详情（无权限或记录不存在）" />
      </div>
    </el-drawer>

    <!-- 报价历史 -->
    <el-drawer v-model="quotationVisible" size="70%" :title="`报价历史 · ${quotationScope.itemLabel || quotationScope.itemId}`">
      <div class="ps__quote-bar">
        <span>
          当前有效：
          <template v-if="currentQuotation">
            {{ money(currentQuotation.quotedPrice) }}（{{ currentQuotation.quotationNo }}，至 {{ currentQuotation.validTo || '—' }}）
          </template>
          <span v-else class="ps__muted">无（有效期内最低报价优先）</span>
        </span>
        <el-button v-hasPermi="[PERM.quotation]" type="primary" plain size="small" icon="Plus" @click="openQuoteForm">
          登记报价
        </el-button>
      </div>
      <el-table v-loading="quotationLoading" :data="quotations" border size="small">
        <el-table-column prop="quotationNo" label="报价单号" width="150" show-overflow-tooltip />
        <el-table-column label="供应商" width="150" show-overflow-tooltip>
          <template #default="{ row }">{{ row.supplierName || row.supplierId || '—' }}</template>
        </el-table-column>
        <el-table-column label="单价" width="100" align="right">
          <template #default="{ row }">{{ money(row.quotedPrice) }} {{ row.currencyCode || '' }}</template>
        </el-table-column>
        <el-table-column label="起订量" width="90" align="right">
          <template #default="{ row }">{{ row.minOrderQty || '—' }}</template>
        </el-table-column>
        <el-table-column label="有效期" width="180">
          <template #default="{ row }">{{ row.validFrom || '—' }} ~ {{ row.validTo || '—' }}</template>
        </el-table-column>
        <el-table-column label="状态" width="95" align="center">
          <template #default="{ row }">
            <el-tag :type="quotationTag(row).type" size="small">{{ quotationTag(row).label }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="来源" width="90">
          <template #default="{ row }">{{ row.sourceType || 'MANUAL' }}</template>
        </el-table-column>
        <el-table-column label="登记" width="150">
          <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="130" align="center">
          <template #default="{ row }">
            <el-button
              v-hasPermi="[PERM.quotation]"
              link
              type="primary"
              @click="handleConvertQuotation(row)"
            >
              转关联
            </el-button>
            <el-button
              v-hasPermi="[PERM.quotation]"
              link
              type="danger"
              @click="handleVoidQuotation(row)"
            >
              作废
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-drawer>

    <!-- 报价登记 -->
    <el-dialog v-model="quoteFormVisible" title="登记报价（只追加，不可修改）" width="620px">
      <el-form ref="quoteFormRef" :model="quoteForm" :rules="quoteRules" label-width="100px">
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="报价单号" prop="quotationNo">
              <el-input v-model="quoteForm.quotationNo" maxlength="64" placeholder="手工录入，公司内唯一（发号规则未播种）" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="供应商 ID" prop="supplierId">
              <el-input v-model="quoteForm.supplierId" placeholder="ERP 供应商主档 ID" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="报价单价" prop="quotedPrice">
              <el-input v-model="quoteForm.quotedPrice" placeholder="> 0" />
            </el-form-item>
          </el-col>
          <el-col :span="6">
            <el-form-item label="币种">
              <el-input v-model="quoteForm.currencyCode" maxlength="8" placeholder="CNY" />
            </el-form-item>
          </el-col>
          <el-col :span="6">
            <el-form-item label="计价单位">
              <el-select v-model="quoteForm.unitCode" clearable placeholder="选填" style="width: 100%">
                <el-option v-for="item in unitDict" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="起订量">
              <el-input v-model="quoteForm.minOrderQty" placeholder="选填" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="税率(%)">
              <el-input v-model="quoteForm.taxRate" placeholder="选填" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="交货周期(天)">
              <el-input-number v-model="quoteForm.leadTimeDays" :min="0" :max="3650" controls-position="right" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="生效日期">
              <el-date-picker v-model="quoteForm.validFrom" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="有效期至" prop="validTo">
              <el-date-picker v-model="quoteForm.validTo" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="来源">
              <el-select v-model="quoteForm.sourceType" style="width: 100%">
                <el-option label="手工登记" value="MANUAL" />
                <el-option label="历史价" value="HISTORY" />
                <el-option label="导入" value="IMPORT" />
                <el-option label="报价单" value="QUOTE_DOC" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="备注">
              <el-input v-model="quoteForm.remark" maxlength="500" placeholder="选填" />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
      <template #footer>
        <el-button @click="quoteFormVisible = false">取消</el-button>
        <el-button type="primary" :loading="quoteSaving" @click="handleCreateQuotation">登记</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.purchase-supplier .ps__alert {
  margin-bottom: 10px;
}
.ps__filters {
  margin-bottom: 4px;
}
.ps__toolbar {
  margin-bottom: 10px;
}
.ps__pager {
  margin-top: 12px;
  justify-content: flex-end;
}
.ps__quote-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
  font-size: 13px;
}
.ps__muted {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  margin-left: 6px;
}
.ps__right {
  margin-left: 0;
  text-align: right;
}
</style>
