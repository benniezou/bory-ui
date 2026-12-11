<script setup lang="ts" name="FmsArInvoice">
/**
 * 应收发票列表
 *
 * - 生命周期：DRAFT 草稿 → REVIEWED 已审核 → POSTED 已过账 → REVERSED 已红冲
 * - 行内动作按状态开放：编辑/审核/删除仅草稿；过账已审核；红冲、收款核销已过账
 * - 抬头金额由行明细分派（数量×单价、按税率自动算税），后端为最终口径
 * - 核销明细在详情抽屉查看，生效核销可反核销（不生成 GL 凭证）
 */
import type { ErpFilterField, ErpListColumn, ErpListQueryParams } from '@/components/Erp/types/query-list'
import type {
  ArInvoiceDetail,
  ArInvoiceSaveRequest,
  FmArInvoice,
  FmArInvoiceQuery,
  FmArReceipt,
  FmArWriteoff
} from '@/types/api/fms/ar'
import ErpQueryListPage from '@/components/Erp/ErpQueryListPage.vue'
import { useErpHotkeys } from '@/composables/useErpHotkeys'
import { checkPermi } from '@/utils/permission'
import {
  addInvoice,
  delInvoice,
  getInvoice,
  listInvoice,
  listReceipt,
  postInvoice,
  reverseInvoice,
  reverseWriteoff,
  reviewInvoice,
  updateInvoice,
  writeOff
} from '@/api/fms/ar'

const { proxy } = getCurrentInstance()!

const STATUS_OPTIONS = [
  { label: '草稿', value: 'DRAFT' },
  { label: '已审核', value: 'REVIEWED' },
  { label: '已过账', value: 'POSTED' },
  { label: '已红冲', value: 'REVERSED' }
]

const STATUS_MAP: Record<string, { label: string; theme: 'draft' | 'pending' | 'approved' | 'completed' | 'danger' }> = {
  DRAFT: { label: '草稿', theme: 'draft' },
  REVIEWED: { label: '已审核', theme: 'approved' },
  POSTED: { label: '已过账', theme: 'completed' },
  REVERSED: { label: '已红冲', theme: 'danger' }
}

const WRITEOFF_STATUS_MAP: Record<string, { label: string; type: 'success' | 'info' }> = {
  ACTIVE: { label: '生效', type: 'success' },
  REVERSED: { label: '已反冲', type: 'info' }
}

const loading = ref(false)
const list = ref<FmArInvoice[]>([])
const total = ref(0)
const query = reactive<FmArInvoiceQuery>({ pageNum: 1, pageSize: 20 })

const filterFields = computed<ErpFilterField[]>(() => [
  { prop: 'invoiceNo', label: '发票号', type: 'text', primary: true, width: 180 },
  { prop: 'customerName', label: '客户名称', type: 'text', primary: true, width: 180 },
  { prop: 'status', label: '状态', type: 'select', primary: true, width: 120, options: STATUS_OPTIONS },
  { prop: 'dateRange', label: '开票日期', type: 'daterange', width: 260 }
])

const columns: ErpListColumn[] = [
  { prop: 'invoiceNo', label: '发票号', type: 'docNo', width: 180 },
  { prop: 'invoiceDate', label: '开票日期', type: 'date', width: 110 },
  { prop: 'dueDate', label: '到期日', type: 'date', width: 110 },
  { prop: 'customerName', label: '客户名称', minWidth: 200 },
  { prop: 'amountExclTax', label: '不含税', type: 'money', width: 130, precision: 2 },
  { prop: 'taxAmount', label: '税额', type: 'money', width: 110, precision: 2 },
  { prop: 'amountInclTax', label: '含税', type: 'money', width: 130, precision: 2 },
  { prop: 'outstandingAmount', label: '未收', type: 'money', width: 120, precision: 2 },
  { prop: 'status', label: '状态', type: 'status', width: 100, align: 'center', statusMap: STATUS_MAP }
]

function formatToday(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

function fmtAmount(value: number): string {
  return Number(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function fmtRate(value?: number): string {
  return `${Number((Number(value ?? 0) * 100).toFixed(4))}%`
}

function fmtDateTime(value?: string): string {
  return value ? String(value).replace('T', ' ').slice(0, 19) : '—'
}

function getList(): void {
  loading.value = true
  listInvoice(query)
    .then((res) => {
      list.value = res.rows
      total.value = res.total
    })
    .finally(() => {
      loading.value = false
    })
}

function handleQueryChange(params: ErpListQueryParams): void {
  query.pageNum = Number(params.pageNum ?? 1)
  query.pageSize = Number(params.pageSize ?? 20)
  query.invoiceNo = (params.invoiceNo as string) || undefined
  query.customerName = (params.customerName as string) || undefined
  query.status = (params.status as string) || undefined
  query.beginDate = (params.dateRangeStart as string) || undefined
  query.endDate = (params.dateRangeEnd as string) || undefined
  getList()
}

// ---- 编辑抽屉 ----

interface LineModel {
  key: string
  itemCode?: string
  itemName?: string
  qty?: number
  priceExclTax?: number
  taxRate?: number
}

let rowSeed = 0

const editVisible = ref(false)
const editLoading = ref(false)
const editSaving = ref(false)
const editForm = ref<Record<string, any>>(createEmptyForm())
const editLines = ref<LineModel[]>([createLine()])

const editTitle = computed(() =>
  editForm.value.id ? `编辑应收发票 ${editForm.value.invoiceNo ?? ''}` : '新增应收发票'
)

function createEmptyForm(): Record<string, any> {
  return {
    id: undefined,
    version: undefined,
    invoiceNo: '',
    invoiceDate: formatToday(),
    dueDate: undefined,
    customerName: '',
    remark: ''
  }
}

function createLine(): LineModel {
  rowSeed += 1
  return { key: `ar_line_${Date.now().toString(36)}_${rowSeed}` }
}

function lineExclTax(line: LineModel): number {
  return round2(Number(line.qty ?? 0) * Number(line.priceExclTax ?? 0))
}

function lineTaxAmount(line: LineModel): number {
  return round2(Number(line.qty ?? 0) * Number(line.priceExclTax ?? 0) * Number(line.taxRate ?? 0))
}

function lineInclTax(line: LineModel): number {
  return round2(lineExclTax(line) + lineTaxAmount(line))
}

const editTotals = computed(() => {
  let excl = 0
  let tax = 0
  for (const line of editLines.value) {
    excl += lineExclTax(line)
    tax += lineTaxAmount(line)
  }
  excl = round2(excl)
  tax = round2(tax)
  return { excl, tax, incl: round2(excl + tax) }
})

function openAdd(): void {
  editForm.value = createEmptyForm()
  editLines.value = [createLine()]
  editVisible.value = true
}

function openEdit(row: FmArInvoice): void {
  editVisible.value = true
  editLoading.value = true
  getInvoice(row.id!)
    .then((res) => {
      const detail = res.data
      const invoice = detail?.invoice ?? {}
      editForm.value = {
        id: invoice.id,
        version: invoice.version,
        invoiceNo: invoice.invoiceNo ?? '',
        invoiceDate: invoice.invoiceDate ?? formatToday(),
        dueDate: invoice.dueDate ?? undefined,
        customerName: invoice.customerName ?? '',
        remark: invoice.remark ?? ''
      }
      editLines.value = (detail?.lines ?? []).map((line) => {
        const model = createLine()
        model.itemCode = line.itemCode
        model.itemName = line.itemName
        model.qty = Number(line.qty ?? 0)
        model.priceExclTax = Number(line.priceExclTax ?? 0)
        model.taxRate = Number(line.taxRate ?? 0)
        return model
      })
      if (editLines.value.length === 0) editLines.value = [createLine()]
    })
    .catch(() => {})
    .finally(() => {
      editLoading.value = false
    })
}

function addLine(): void {
  editLines.value.push(createLine())
}

function removeLine(index: number): void {
  if (editLines.value.length <= 1) {
    proxy.$modal.msgWarning('发票至少需要一行明细')
    return
  }
  editLines.value.splice(index, 1)
}

function firstInvalidMessage(): string | null {
  if (!editForm.value.invoiceDate) return '请填写开票日期'
  if (!editForm.value.customerName) return '请填写客户名称'
  if (editLines.value.length === 0) return '发票至少需要一行明细'
  for (let index = 0; index < editLines.value.length; index++) {
    const line = editLines.value[index]
    if (!line.itemName) return `第 ${index + 1} 行未填写品名`
    if (!(Number(line.qty ?? 0) > 0)) return `第 ${index + 1} 行数量必须大于 0`
    if (Number(line.priceExclTax ?? 0) < 0) return `第 ${index + 1} 行单价不能为负数`
    const rate = Number(line.taxRate ?? 0)
    if (rate < 0 || rate > 1) return `第 ${index + 1} 行税率须在 0 与 1 之间（0.13 = 13%）`
  }
  if (editTotals.value.incl <= 0) return '发票含税金额不能为零'
  return null
}

function handleSaveEdit(): void {
  if (editSaving.value) return
  const invalid = firstInvalidMessage()
  if (invalid) {
    proxy.$modal.msgError(invalid)
    return
  }
  const payload: ArInvoiceSaveRequest = {
    id: editForm.value.id,
    version: editForm.value.version,
    invoiceDate: editForm.value.invoiceDate,
    dueDate: editForm.value.dueDate || undefined,
    customerName: editForm.value.customerName,
    currencyCode: 'CNY',
    remark: editForm.value.remark || undefined,
    lines: editLines.value.map((line: LineModel) => ({
      itemCode: line.itemCode || undefined,
      itemName: line.itemName,
      qty: Number(line.qty ?? 0),
      priceExclTax: Number(line.priceExclTax ?? 0),
      taxRate: Number(line.taxRate ?? 0)
    }))
  }
  editSaving.value = true
  const request = editForm.value.id ? updateInvoice(payload) : addInvoice(payload)
  request
    .then(() => {
      proxy.$modal.msgSuccess(editForm.value.id ? '保存成功' : '保存成功，发票号已生成')
      editVisible.value = false
      getList()
    })
    .catch(() => {})
    .finally(() => {
      editSaving.value = false
    })
}

// ---- 详情抽屉 ----

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<ArInvoiceDetail>()

function loadDetail(id: string): void {
  detailLoading.value = true
  getInvoice(id)
    .then((res) => {
      detail.value = res.data
    })
    .catch(() => {})
    .finally(() => {
      detailLoading.value = false
    })
}

function openDetail(row: FmArInvoice): void {
  detailVisible.value = true
  detail.value = undefined
  loadDetail(row.id!)
}

// ---- 状态动作 ----

function handleReview(row: FmArInvoice): void {
  proxy.$modal
    .confirm(`是否确认审核发票「${row.invoiceNo}」？审核后不可修改，可继续过账。`)
    .then(() => reviewInvoice(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('审核成功')
      getList()
    })
    .catch(() => {})
}

function handlePost(row: FmArInvoice): void {
  proxy.$modal
    .confirm(`是否确认过账发票「${row.invoiceNo}」？过账后将生成并过账 GL 凭证。`)
    .then(() => postInvoice(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('过账成功')
      getList()
    })
    .catch(() => {})
}

function handleReverse(row: FmArInvoice): void {
  proxy.$prompt('请输入红冲原因', `红冲 - ${row.invoiceNo}`, {
    confirmButtonText: '红冲',
    cancelButtonText: '取消',
    inputPlaceholder: '如：录错客户'
  })
    .then(({ value }: { value: string }) => reverseInvoice(row.id!, value))
    .then((res: any) => {
      proxy.$modal.msgSuccess(`红冲成功，红字凭证已生成${res?.data ? `（ID ${res.data}）` : ''}`)
      getList()
    })
    .catch(() => {})
}

function handleDelete(row: FmArInvoice): void {
  proxy.$modal
    .confirm(`是否确认删除草稿发票「${row.invoiceNo}」？`)
    .then(() => delInvoice(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('删除成功')
      getList()
    })
    .catch(() => {})
}

function handleReverseWriteoff(row: FmArWriteoff): void {
  proxy.$prompt('请输入反核销原因', `反核销 - ${row.receiptNo ?? ''}`, {
    confirmButtonText: '反核销',
    cancelButtonText: '取消',
    inputPlaceholder: '如：核销错单'
  })
    .then(({ value }: { value: string }) => reverseWriteoff(row.id!, value))
    .then(() => {
      proxy.$modal.msgSuccess('反核销成功')
      if (detail.value?.invoice?.id) loadDetail(detail.value.invoice.id)
      getList()
    })
    .catch(() => {})
}

// ---- 收款核销对话框 ----

const writeoffVisible = ref(false)
const writeoffLoading = ref(false)
const writeoffSaving = ref(false)
const writeoffInvoice = ref<FmArInvoice>()
const writeoffReceipts = ref<FmArReceipt[]>([])
const writeoffForm = reactive<{ receiptId?: string; amount?: number; writeOffDate: string }>({
  receiptId: undefined,
  amount: undefined,
  writeOffDate: formatToday()
})

const selectedReceipt = computed(() =>
  writeoffReceipts.value.find((item: FmArReceipt) => String(item.id) === String(writeoffForm.receiptId))
)

const writeoffMax = computed(() => {
  const invoice = writeoffInvoice.value
  const receipt = selectedReceipt.value
  if (!invoice || !receipt) return 0
  return round2(
    Math.min(Number(invoice.outstandingAmount ?? 0), Number(receipt.unappliedAmount ?? 0))
  )
})

const receiptOptions = computed(() =>
  writeoffReceipts.value.map((receipt: FmArReceipt) => ({
    label: `${receipt.receiptNo}（未核销 ${fmtAmount(Number(receipt.unappliedAmount ?? 0))}）`,
    value: String(receipt.id)
  }))
)

function openWriteoff(row: FmArInvoice): void {
  writeoffInvoice.value = row
  writeoffReceipts.value = []
  writeoffForm.receiptId = undefined
  writeoffForm.amount = undefined
  writeoffForm.writeOffDate = formatToday()
  writeoffVisible.value = true
  writeoffLoading.value = true
  listReceipt({ pageNum: 1, pageSize: 200, status: 'POSTED', customerName: row.customerName })
    .then((res) => {
      writeoffReceipts.value = (res.rows ?? []).filter(
        (receipt) =>
          receipt.customerName === row.customerName && Number(receipt.unappliedAmount ?? 0) > 0
      )
    })
    .catch(() => {})
    .finally(() => {
      writeoffLoading.value = false
    })
}

function handleWriteoffReceiptChange(): void {
  writeoffForm.amount = writeoffMax.value > 0 ? writeoffMax.value : undefined
}

function handleWriteoffSubmit(): void {
  if (writeoffSaving.value) return
  if (!writeoffForm.receiptId) {
    proxy.$modal.msgError('请选择收款单')
    return
  }
  const amount = Number(writeoffForm.amount ?? 0)
  if (!(amount > 0)) {
    proxy.$modal.msgError('核销金额必须大于 0')
    return
  }
  if (amount > writeoffMax.value) {
    proxy.$modal.msgError(`核销金额不能超过 ${fmtAmount(writeoffMax.value)}（发票未收与收款未核销取小）`)
    return
  }
  if (!writeoffForm.writeOffDate) {
    proxy.$modal.msgError('请填写核销日期')
    return
  }
  writeoffSaving.value = true
  writeOff({
    invoiceId: writeoffInvoice.value?.id,
    receiptId: writeoffForm.receiptId,
    amount: round2(amount),
    writeOffDate: writeoffForm.writeOffDate
  })
    .then(() => {
      proxy.$modal.msgSuccess('核销成功')
      writeoffVisible.value = false
      getList()
    })
    .catch(() => {})
    .finally(() => {
      writeoffSaving.value = false
    })
}

getList()

let skipFirstActivate = true
onActivated(() => {
  if (skipFirstActivate) {
    skipFirstActivate = false
    return
  }
  getList()
})

useErpHotkeys({
  onNew: () => openAdd(),
  canNew: () => checkPermi(['fms:arInvoice:add'])
})
</script>

<template>
  <div class="app-container">
    <ErpQueryListPage
      title="应收发票"
      storage-key="fms-ar-invoice-list"
      :filter-fields="filterFields"
      :columns="columns"
      :rows="list"
      :total-count="total"
      :loading="loading"
      :show-selection="false"
      :show-action-column="true"
      :action-column-width="320"
      :show-summary="false"
      :open-drawer-on-doc-click="false"
      drawer-title="应收发票详情"
      :doc-no-field="'invoiceNo'"
      @query-change="handleQueryChange"
      @doc-click="openDetail"
    >
      <template #toolbar-right>
        <el-button type="primary" plain icon="Plus" v-hasPermi="['fms:arInvoice:add']" @click="openAdd">新增发票</el-button>
      </template>

      <template #row-actions="{ row }">
        <el-button link type="primary" icon="View" @click="openDetail(row)">详情</el-button>
        <el-button
          v-if="row.status === 'DRAFT'"
          link
          type="primary"
          icon="Edit"
          v-hasPermi="['fms:arInvoice:edit']"
          @click="openEdit(row)"
        >
          编辑
        </el-button>
        <el-button
          v-if="row.status === 'DRAFT'"
          link
          type="success"
          icon="Select"
          v-hasPermi="['fms:arInvoice:review']"
          @click="handleReview(row)"
        >
          审核
        </el-button>
        <el-button
          v-if="row.status === 'REVIEWED'"
          link
          type="success"
          icon="Finished"
          v-hasPermi="['fms:arInvoice:post']"
          @click="handlePost(row)"
        >
          过账
        </el-button>
        <el-button
          v-if="row.status === 'POSTED' && Number(row.outstandingAmount ?? 0) > 0"
          link
          type="primary"
          icon="Money"
          v-hasPermi="['fms:arInvoice:writeoff']"
          @click="openWriteoff(row)"
        >
          收款核销
        </el-button>
        <el-button
          v-if="row.status === 'POSTED'"
          link
          type="danger"
          icon="Pointer"
          v-hasPermi="['fms:arInvoice:reverse']"
          @click="handleReverse(row)"
        >
          红冲
        </el-button>
        <el-button
          v-if="row.status === 'DRAFT'"
          link
          type="danger"
          icon="Delete"
          v-hasPermi="['fms:arInvoice:remove']"
          @click="handleDelete(row)"
        >
          删除
        </el-button>
      </template>
    </ErpQueryListPage>

    <!-- 编辑抽屉 -->
    <el-drawer v-model="editVisible" :title="editTitle" size="70%" append-to-body destroy-on-close>
      <div v-loading="editLoading" class="ar-edit">
        <el-form label-width="90px">
          <el-row :gutter="12">
            <el-col :span="8">
              <el-form-item label="发票号">
                <el-input :model-value="editForm.invoiceNo" readonly placeholder="保存后自动生成" />
              </el-form-item>
            </el-col>
            <el-col :span="8">
              <el-form-item label="开票日期" required>
                <el-date-picker
                  v-model="editForm.invoiceDate"
                  type="date"
                  value-format="YYYY-MM-DD"
                  style="width: 100%"
                />
              </el-form-item>
            </el-col>
            <el-col :span="8">
              <el-form-item label="到期日">
                <el-date-picker
                  v-model="editForm.dueDate"
                  type="date"
                  value-format="YYYY-MM-DD"
                  clearable
                  style="width: 100%"
                />
              </el-form-item>
            </el-col>
            <el-col :span="8">
              <el-form-item label="客户名称" required>
                <el-input v-model="editForm.customerName" maxlength="200" placeholder="客户名称" />
              </el-form-item>
            </el-col>
            <el-col :span="16">
              <el-form-item label="备注">
                <el-input v-model="editForm.remark" maxlength="500" placeholder="选填" />
              </el-form-item>
            </el-col>
          </el-row>
        </el-form>

        <div class="line-toolbar">
          <span class="section-title">发票明细</span>
          <el-button size="small" type="primary" plain icon="Plus" @click="addLine">添加明细</el-button>
        </div>

        <el-table :data="editLines" row-key="key" size="small" border class="line-table">
          <el-table-column label="行号" width="54" align="center">
            <template #default="{ $index }">{{ $index + 1 }}</template>
          </el-table-column>
          <el-table-column label="物料编码" width="130">
            <template #default="{ row }">
              <el-input v-model="row.itemCode" maxlength="50" />
            </template>
          </el-table-column>
          <el-table-column label="品名" min-width="170">
            <template #default="{ row }">
              <el-input v-model="row.itemName" maxlength="200" />
            </template>
          </el-table-column>
          <el-table-column label="数量" width="100" align="right">
            <template #default="{ row }">
              <el-input-number v-model="row.qty" :min="0" :precision="2" :controls="false" style="width: 100%" />
            </template>
          </el-table-column>
          <el-table-column label="不含税单价" width="120" align="right">
            <template #default="{ row }">
              <el-input-number
                v-model="row.priceExclTax"
                :min="0"
                :precision="2"
                :controls="false"
                style="width: 100%"
              />
            </template>
          </el-table-column>
          <el-table-column label="税率" width="96" align="right">
            <template #default="{ row }">
              <el-input-number
                v-model="row.taxRate"
                :min="0"
                :max="1"
                :precision="4"
                :controls="false"
                style="width: 100%"
              />
            </template>
          </el-table-column>
          <el-table-column label="不含税金额" width="116" align="right">
            <template #default="{ row }">
              <span class="tabular-nums">{{ fmtAmount(lineExclTax(row)) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="税额" width="104" align="right">
            <template #default="{ row }">
              <span class="tabular-nums">{{ fmtAmount(lineTaxAmount(row)) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="含税金额" width="116" align="right">
            <template #default="{ row }">
              <span class="tabular-nums">{{ fmtAmount(lineInclTax(row)) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="64" align="center">
            <template #default="{ $index }">
              <el-button link type="danger" icon="Delete" @click="removeLine($index)" />
            </template>
          </el-table-column>
        </el-table>

        <div class="totals-bar">
          <span>不含税 <b class="tabular-nums">{{ fmtAmount(editTotals.excl) }}</b></span>
          <span>税额 <b class="tabular-nums">{{ fmtAmount(editTotals.tax) }}</b></span>
          <span>含税 <b class="tabular-nums">{{ fmtAmount(editTotals.incl) }}</b></span>
          <span class="totals-hint">税率按小数录入（0.13 = 13%），税额按税率自动计算</span>
        </div>

        <div class="drawer-footer">
          <el-button @click="editVisible = false">取消</el-button>
          <el-button type="primary" :loading="editSaving" @click="handleSaveEdit">保存</el-button>
        </div>
      </div>
    </el-drawer>

    <!-- 详情抽屉 -->
    <el-drawer v-model="detailVisible" title="应收发票详情" size="72%" append-to-body destroy-on-close>
      <div v-loading="detailLoading" class="ar-detail">
        <el-descriptions v-if="detail?.invoice" :column="4" border size="small">
          <el-descriptions-item label="发票号">{{ detail.invoice.invoiceNo ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="开票日期">{{ detail.invoice.invoiceDate ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="到期日">{{ detail.invoice.dueDate ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            {{ STATUS_MAP[detail.invoice.status ?? '']?.label ?? detail.invoice.status ?? '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="客户名称">{{ detail.invoice.customerName ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="币种">{{ detail.invoice.currencyCode ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="含税金额">
            <span class="tabular-nums">{{ fmtAmount(Number(detail.invoice.amountInclTax ?? 0)) }}</span>
          </el-descriptions-item>
          <el-descriptions-item label="未收金额">
            <span class="tabular-nums">{{ fmtAmount(Number(detail.invoice.outstandingAmount ?? 0)) }}</span>
          </el-descriptions-item>
          <el-descriptions-item label="GL 凭证">
            {{ detail.invoice.voucherId ? `#${detail.invoice.voucherId}` : '—' }}
            <template v-if="detail.invoice.reversalVoucherId">/ 红冲 #{{ detail.invoice.reversalVoucherId }}</template>
          </el-descriptions-item>
          <el-descriptions-item label="过账时间">{{ fmtDateTime(detail.invoice.postedAt) }}</el-descriptions-item>
          <el-descriptions-item label="红冲时间">{{ fmtDateTime(detail.invoice.reversedAt) }}</el-descriptions-item>
          <el-descriptions-item label="创建人">{{ detail.invoice.createBy ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="备注" :span="4">{{ detail.invoice.remark || '—' }}</el-descriptions-item>
        </el-descriptions>

        <el-table :data="detail?.lines ?? []" size="small" border style="margin-top: 12px">
          <el-table-column prop="lineNo" label="行号" width="60" align="center" />
          <el-table-column prop="itemCode" label="物料编码" width="130" />
          <el-table-column prop="itemName" label="品名" min-width="160" show-overflow-tooltip />
          <el-table-column label="数量" width="90" align="right">
            <template #default="{ row }"><span class="tabular-nums">{{ row.qty }}</span></template>
          </el-table-column>
          <el-table-column label="不含税单价" width="120" align="right">
            <template #default="{ row }">
              <span class="tabular-nums">{{ fmtAmount(Number(row.priceExclTax ?? 0)) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="税率" width="80" align="right">
            <template #default="{ row }">{{ fmtRate(row.taxRate) }}</template>
          </el-table-column>
          <el-table-column label="不含税金额" width="120" align="right">
            <template #default="{ row }">
              <span class="tabular-nums">{{ fmtAmount(Number(row.amountExclTax ?? 0)) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="税额" width="110" align="right">
            <template #default="{ row }">
              <span class="tabular-nums">{{ fmtAmount(Number(row.taxAmount ?? 0)) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="含税金额" width="120" align="right">
            <template #default="{ row }">
              <span class="tabular-nums">{{ fmtAmount(Number(row.amountInclTax ?? 0)) }}</span>
            </template>
          </el-table-column>
        </el-table>

        <div class="line-toolbar" style="margin-top: 16px">
          <span class="section-title">核销记录</span>
        </div>
        <el-table :data="detail?.writeoffs ?? []" size="small" border>
          <el-table-column prop="receiptNo" label="收款单号" width="170" />
          <el-table-column prop="receiptDate" label="收款日期" width="110" />
          <el-table-column label="核销金额" width="120" align="right">
            <template #default="{ row }">
              <span class="tabular-nums">{{ fmtAmount(Number(row.writeOffAmount ?? 0)) }}</span>
            </template>
          </el-table-column>
          <el-table-column prop="writeOffDate" label="核销日期" width="110" />
          <el-table-column label="状态" width="90" align="center">
            <template #default="{ row }">
              <el-tag :type="WRITEOFF_STATUS_MAP[row.status ?? '']?.type ?? 'info'" size="small">
                {{ WRITEOFF_STATUS_MAP[row.status ?? '']?.label ?? row.status }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="reversedReason" label="反核销原因" min-width="130" show-overflow-tooltip />
          <el-table-column label="操作" width="100" align="center">
            <template #default="{ row }">
              <el-button
                v-if="row.status === 'ACTIVE'"
                link
                type="warning"
                icon="RefreshLeft"
                v-hasPermi="['fms:arInvoice:unwriteoff']"
                @click="handleReverseWriteoff(row)"
              >
                反核销
              </el-button>
              <span v-else>—</span>
            </template>
          </el-table-column>
        </el-table>
      </div>
    </el-drawer>

    <!-- 收款核销对话框 -->
    <el-dialog
      v-model="writeoffVisible"
      :title="`收款核销 - ${writeoffInvoice?.invoiceNo ?? ''}`"
      width="580px"
      append-to-body
    >
      <div v-loading="writeoffLoading">
        <el-alert
          type="info"
          :closable="false"
          style="margin-bottom: 12px"
          :title="`发票含税 ${fmtAmount(Number(writeoffInvoice?.amountInclTax ?? 0))}，未收 ${fmtAmount(Number(writeoffInvoice?.outstandingAmount ?? 0))}`"
        />
        <el-form label-width="90px">
          <el-form-item label="收款单" required>
            <el-select
              v-model="writeoffForm.receiptId"
              filterable
              style="width: 100%"
              placeholder="选择该客户已过账且未核销完的收款单"
              @change="handleWriteoffReceiptChange"
            >
              <el-option v-for="opt in receiptOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="核销日期" required>
            <el-date-picker
              v-model="writeoffForm.writeOffDate"
              type="date"
              value-format="YYYY-MM-DD"
              style="width: 100%"
            />
          </el-form-item>
          <el-form-item label="核销金额" required>
            <el-input-number
              v-model="writeoffForm.amount"
              :min="0"
              :max="writeoffMax > 0 ? writeoffMax : undefined"
              :precision="2"
              :controls="false"
              style="width: 100%"
            />
          </el-form-item>
        </el-form>
        <div class="writeoff-hint">
          可核销上限 {{ fmtAmount(writeoffMax) }}（发票未收与收款未核销取小）
          <span v-if="!writeoffLoading && receiptOptions.length === 0">：该客户暂无可用收款单</span>
        </div>
      </div>
      <template #footer>
        <el-button @click="writeoffVisible = false">取消</el-button>
        <el-button type="primary" :loading="writeoffSaving" @click="handleWriteoffSubmit">核销</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/tokens.scss' as t;

.ar-edit,
.ar-detail {
  padding: 4px 8px 16px;
}

.line-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 4px 0 8px;

  .section-title {
    font-weight: 700;
    color: var(--erp-heading);
  }
}

.line-table {
  :deep(.cell) {
    padding: 0 4px;
  }
  :deep(.el-input__wrapper),
  :deep(.el-select__wrapper) {
    box-shadow: none;
    background: transparent;
  }
}

.totals-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 20px;
  margin-top: 8px;
  padding: 6px 10px;
  background-color: var(--erp-surface-2);
  border: 1px solid var(--erp-border-light);
  border-radius: t.$radius-sm;
  font-size: t.$font-sm;
  color: var(--erp-text-2);

  b {
    color: var(--erp-heading);
  }

  .totals-hint {
    margin-left: auto;
    color: var(--erp-text-3);
    font-size: t.$font-xs;
  }
}

.drawer-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 16px;
}

.writeoff-hint {
  margin-top: 4px;
  font-size: t.$font-xs;
  color: var(--erp-text-3);
}
</style>
