<script setup lang="ts" name="PurchaseOrderEdit">
import { ElMessage } from 'element-plus'
import type { PurchaseOrder, PurchaseOrderItem } from '@/types/api/erp/purchase/order/order'
import type { Supplier } from '@/types/api/erp/supplier/info'
import type { PurchaseUnitOption } from '@/api/erp/purchase/sourcing/option'
import type {
  ErpDetailRow,
  ErpEditableColumn,
  ErpMaterialItem,
  ErpSelectOption
} from '@/components/Erp/types/editable-table'
import type { ErpDocStatus, ErpHeaderField, ErpStatusStampConfig } from '@/components/Erp/types/master-detail'
import { addOrder, getOrder, updateOrder } from '@/api/erp/purchase/order/order'
import { listPurchaseSupplierOptions, listPurchaseUnitOptions } from '@/api/erp/purchase/sourcing/option'
import { listMaterialCategoryOptions } from '@/api/plm/material/info'
import { createMaterialFetcher } from '@/components/Erp/adapters/materialStock'
import { useErpHotkeys } from '@/composables/useErpHotkeys'
import { checkPermi } from '@/utils/permission'
import MasterDetailLayout from '@/components/Erp/MasterDetailLayout.vue'
import EditableTable from '@/components/Erp/EditableTable.vue'

const route = useRoute()
const router = useRouter()
const { proxy } = getCurrentInstance()!
const { erp_doc_audit_status, erp_asset_category } = useDict('erp_doc_audit_status', 'erp_asset_category')

const orderId = computed(() => String(route.params.id ?? ''))
const isEdit = computed(() => orderId.value !== '')
const docTitle = computed(() => (isEdit.value ? '采购订单' : '新增采购订单'))

const loading = ref(false)
const saving = ref(false)
const form = ref<PurchaseOrder>(createEmptyForm())
const lines = ref<ErpDetailRow[]>([])
const supplierOptions = ref<Supplier[]>([])
const unitOptions = ref<PurchaseUnitOption[]>([])
const materialCategoryOptions = ref<ErpSelectOption[]>([])
const layoutRef = ref<InstanceType<typeof MasterDetailLayout> | null>(null)
const tableRef = ref<InstanceType<typeof EditableTable> | null>(null)

const fetchMaterials = createMaterialFetcher()

const ASSET_FLAG_OPTIONS: ErpSelectOption[] = [
  { label: '否', value: '0' },
  { label: '是', value: '1' }
]

const AUDIT_STATUS_KEY: Record<string, ErpDocStatus> = {
  '0': 'draft',
  '1': 'pending',
  '2': 'approved',
  '3': 'rejected'
}

const AUDIT_STATUS_THEME: Record<string, ErpStatusStampConfig['theme']> = {
  '0': 'draft',
  '1': 'pending',
  '2': 'approved',
  '3': 'danger'
}

const auditStatusCode = computed(() => String(form.value.auditStatus ?? '0'))
const editable = computed(() => !isEdit.value || auditStatusCode.value === '0' || auditStatusCode.value === '3')
const status = computed<ErpDocStatus>(() => AUDIT_STATUS_KEY[auditStatusCode.value] ?? 'draft')

const statusMap = computed<Partial<Record<ErpDocStatus, ErpStatusStampConfig>>>(() => {
  const map: Partial<Record<ErpDocStatus, ErpStatusStampConfig>> = {}
  for (const item of erp_doc_audit_status.value ?? []) {
    const key = AUDIT_STATUS_KEY[item.value]
    if (!key) continue
    map[key] = { label: item.label, theme: AUDIT_STATUS_THEME[item.value] ?? 'draft' }
  }
  return map
})

const headerFields = computed<ErpHeaderField[]>(() => [
  {
    prop: 'supplierId',
    label: '供应商',
    type: 'select',
    span: 1,
    required: true,
    options: supplierOptions.value.map((s: Supplier) => ({
      label: s.supplierName ?? s.supplierCode ?? '-',
      value: s.id ?? ''
    }))
  },
  { prop: 'orderDate', label: '下单日期', type: 'date', span: 1, required: true },
  { prop: 'deliveryDate', label: '约定交货', type: 'date', span: 1, required: true },
  { prop: 'currency', label: '结算币种', type: 'text', span: 1, placeholder: 'CNY' },
  { prop: 'taxRate', label: '默认税率%', type: 'number', span: 1, precision: 2 },
  { prop: 'paymentDays', label: '账期(天)', type: 'number', span: 1, precision: 0 },
  { prop: 'remark', label: '备注', type: 'textarea', span: 2, rows: 1, placeholder: '采购说明、交付要求等' }
])

const unitSelectOptions = computed<ErpSelectOption[]>(() =>
  unitOptions.value.map((item: PurchaseUnitOption) => ({ label: item.label, value: item.value }))
)

const assetCategoryOptions = computed<ErpSelectOption[]>(() =>
  (erp_asset_category.value ?? []).map((item: any) => ({ label: item.label, value: item.value }))
)

const lineColumns = computed<ErpEditableColumn[]>(() => {
  const cols: ErpEditableColumn[] = [
    { prop: 'materialCode', label: '物料', type: 'material', minWidth: 240, required: true },
    { prop: 'spec', label: '规格型号', minWidth: 150, editable: false },
    { prop: 'unitId', label: '单位', type: 'select', width: 110, options: unitSelectOptions.value, required: true },
    { prop: 'orderQty', label: '订购数量', type: 'number', width: 120, precision: 3, min: 0, required: true },
    { prop: 'unitPrice', label: '含税单价', type: 'number', width: 120, precision: 2, min: 0 },
    { prop: 'taxRate', label: '税率%', type: 'number', width: 100, precision: 2, min: 0 },
    { prop: 'assetFlag', label: '资产类', type: 'select', width: 100, options: ASSET_FLAG_OPTIONS },
    { prop: 'assetCategory', label: '资产大类', type: 'select', width: 140, options: assetCategoryOptions.value },
    { prop: 'amount', label: '含税金额', width: 120, summary: 'sum' },
    { prop: 'deliveryDate', label: '行交货', type: 'date', width: 145 }
  ]
  if (isEdit.value) {
    cols.splice(cols.length - 1, 0, { prop: 'receivedQty', label: '已收货', type: 'number', width: 100, editable: false })
  }
  return cols
})

let rowSeed = 0

function nextRowId(): string {
  rowSeed += 1
  return `po_line_${Date.now().toString(36)}_${rowSeed}`
}

function formatToday(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

function createEmptyForm(): PurchaseOrder {
  return {
    currency: 'CNY',
    taxRate: 13,
    paymentDays: 30,
    orderDate: formatToday(),
    deliveryDate: formatToday(),
    items: []
  }
}

function toDetailRow(item: PurchaseOrderItem): ErpDetailRow {
  const qty = Number(item.orderQty ?? 0)
  const price = Number(item.unitPrice ?? 0)
  return {
    _rowId: nextRowId(),
    id: item.id,
    materialId: item.materialId,
    materialCode: item.materialCode ?? '',
    materialName: item.materialName ?? '',
    spec: item.specModel ?? '',
    unit: item.unitName ?? '',
    unitId: item.unitId,
    unitName: item.unitName,
    orderQty: qty,
    unitPrice: price,
    taxRate: item.taxRate ?? form.value.taxRate ?? 13,
    deliveryDate: item.deliveryDate,
    receivedQty: item.receivedQty,
    assetFlag: item.assetFlag ?? '0',
    assetCategory: item.assetCategory,
    amount: Math.round((qty * price + Number.EPSILON) * 100) / 100
  }
}

function createDefaultRow(): Partial<ErpDetailRow> {
  return {
    orderQty: 1,
    unitPrice: 0,
    taxRate: form.value.taxRate ?? 13,
    assetFlag: '0',
    deliveryDate: form.value.deliveryDate
  }
}

function mapMaterialToRow(material: ErpMaterialItem, currentRow: ErpDetailRow): Partial<ErpDetailRow> {
  return {
    materialId: material.id,
    materialCode: material.materialCode,
    materialName: material.materialName,
    spec: material.spec ?? '',
    unit: material.unit ?? '',
    unitId: material.baseUnitId ?? currentRow.unitId,
    unitName: material.baseUnitName ?? material.unit ?? currentRow.unitName
  }
}

watch(
  lines,
  (rows: ErpDetailRow[]) => {
    for (const row of rows) {
      if (row.assetFlag !== '1' && row.assetCategory) row.assetCategory = undefined
    }
  },
  { deep: true }
)

function loadOptions(): void {
  listPurchaseSupplierOptions()
    .then((res) => { supplierOptions.value = res.data ?? [] })
    .catch(() => {})
  listPurchaseUnitOptions()
    .then((res) => { unitOptions.value = res.data ?? [] })
    .catch(() => {})
  listMaterialCategoryOptions()
    .then((res) => {
      materialCategoryOptions.value = (res.data ?? [])
        .filter((item) => item.value !== undefined)
        .map((item) => ({ label: item.label ?? item.value ?? '', value: item.value ?? '' }))
    })
    .catch(() => {})
}

async function loadOrder(): Promise<void> {
  if (!isEdit.value) {
    form.value = createEmptyForm()
    lines.value = [toDetailRow({ orderQty: 1, unitPrice: 0, taxRate: 13, assetFlag: '0' })]
    return
  }
  loading.value = true
  try {
    const res = await getOrder(orderId.value)
    const data = res.data
    if (!data) {
      proxy?.$modal.msgError('采购订单不存在')
      router.replace('/purchase/order')
      return
    }
    form.value = { ...data, items: data.items ?? [] }
    lines.value = (data.items ?? []).map(toDetailRow)
  } catch {
    router.replace('/purchase/order')
  } finally {
    loading.value = false
  }
}

function validateItems(): string | null {
  if (lines.value.length === 0) return '请至少添加一条明细'
  for (let i = 0; i < lines.value.length; i++) {
    const row = lines.value[i]
    if (!row.materialId) return `第 ${i + 1} 行请选择物料`
    if (!row.unitId) return `第 ${i + 1} 行请选择计量单位`
    if (row.assetFlag === '1' && !row.assetCategory) return `第 ${i + 1} 行已选择资产类，请选择资产大类`
    if (!row.orderQty || Number(row.orderQty) <= 0) return `第 ${i + 1} 行订购数量必须大于 0`
    if (Number(row.orderQty) < Number(row.receivedQty || 0)) return `第 ${i + 1} 行订购数量不能小于已收货数量`
  }
  return null
}

function toPayload(): PurchaseOrder {
  return {
    id: form.value.id,
    version: form.value.version,
    supplierId: form.value.supplierId,
    orderDate: form.value.orderDate,
    deliveryDate: form.value.deliveryDate,
    currency: form.value.currency || 'CNY',
    taxRate: form.value.taxRate ?? 13,
    paymentDays: form.value.paymentDays ?? 30,
    remark: form.value.remark,
    items: lines.value.map((row: ErpDetailRow, index: number) => ({
      id: row.id as string | undefined,
      lineNo: (index + 1) * 10,
      materialId: row.materialId as string | undefined,
      unitId: row.unitId as string | undefined,
      orderQty: Number(row.orderQty ?? 0),
      unitPrice: Number(row.unitPrice ?? 0),
      taxRate: Number(row.taxRate ?? form.value.taxRate ?? 13),
      deliveryDate: (row.deliveryDate as string | undefined) || form.value.deliveryDate,
      assetFlag: String(row.assetFlag ?? '0'),
      assetCategory: row.assetFlag === '1' ? (row.assetCategory as string | undefined) : undefined
    }))
  }
}

async function handleSave(): Promise<void> {
  if (!editable.value || saving.value) return
  const headerValid = await layoutRef.value?.validateHeader()
  if (headerValid === false) return
  if (tableRef.value && !tableRef.value.validateRows()) return
  const message = validateItems()
  if (message) {
    ElMessage.warning(message)
    return
  }
  saving.value = true
  try {
    const payload = toPayload()
    if (payload.id) await updateOrder(payload)
    else await addOrder(payload)
    proxy?.$modal.msgSuccess(payload.id ? '修改成功' : '新增成功')
    await router.push('/purchase/order')
  } catch {
    // 请求拦截器已提示错误，保留当前编辑态
  } finally {
    saving.value = false
  }
}

function handleBack(): void {
  router.push('/purchase/order')
}

useErpHotkeys({
  onSave: () => handleSave(),
  canSave: () => editable.value && !saving.value,
  onNew: () => { if (editable.value) tableRef.value?.addRow(true) },
  canNew: () => editable.value
})

onMounted(async () => {
  if (isEdit.value && !checkPermi(['purchase:order:edit'])) {
    proxy?.$modal.msgError('没有采购订单编辑权限')
    router.replace('/purchase/order')
    return
  }
  if (!isEdit.value && !checkPermi(['purchase:order:add'])) {
    proxy?.$modal.msgError('没有采购订单新增权限')
    router.replace('/purchase/order')
    return
  }
  loadOptions()
  await loadOrder()
})
</script>

<template>
  <div v-loading="loading" class="order-edit-page">
    <MasterDetailLayout
      ref="layoutRef"
      v-model="form"
      :doc-title="docTitle"
      :doc-no="form.poNo"
      :status="status"
      :status-map="statusMap"
      :header-fields="headerFields"
      :readonly="!editable"
      :saving="saving"
      :show-nav-pager="false"
      :show-save="true"
      :show-approve="false"
      :show-unapprove="false"
      :show-print="false"
      header-section-title="订单主信息"
      detail-section-title="订单明细"
      @back="handleBack"
      @save="handleSave"
    >
      <template #detail>
        <EditableTable
          ref="tableRef"
          v-model="lines"
          :columns="lineColumns"
          :readonly="!editable"
          quantity-field="orderQty"
          unit-price-field="unitPrice"
          amount-field="amount"
          :show-available-stock="false"
          :auto-refresh-stock-on-warehouse-change="false"
          :create-default-row="createDefaultRow"
          :fetch-materials="fetchMaterials"
          :material-category-options="materialCategoryOptions"
          :map-material-to-row="mapMaterialToRow"
          height="calc(100vh - 390px)"
        />
      </template>
    </MasterDetailLayout>
  </div>
</template>

<style scoped lang="scss">
.order-edit-page { min-height: 100%; }
</style>
