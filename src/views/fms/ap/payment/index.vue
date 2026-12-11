<script setup lang="ts" name="FmsApPayment">
/**
 * 应付付款单列表
 *
 * - 生命周期与发票同构：DRAFT → REVIEWED → POSTED → REVERSED
 * - 行内动作按状态开放：编辑/审核/删除仅草稿；过账已审核；红冲、去核销已过账
 * - applied/unapplied 由核销明细维护，反核销在详情抽屉操作（不生成 GL 凭证）
 */
import type { ErpFilterField, ErpListColumn, ErpListQueryParams } from '@/components/Erp/types/query-list'
import type {
  ApPaymentDetail,
  ApPaymentSaveRequest,
  FmApInvoice,
  FmApPayment,
  FmApPaymentQuery,
  FmApWriteoff
} from '@/types/api/fms/ap'
import type { Supplier } from '@/types/api/supplier/info'
import ErpQueryListPage from '@/components/Erp/ErpQueryListPage.vue'
import { useErpHotkeys } from '@/composables/useErpHotkeys'
import { checkPermi } from '@/utils/permission'
import { listSupplierOptions } from '@/api/supplier/info'
import {
  addPayment,
  delPayment,
  getPayment,
  listInvoice,
  listPayment,
  postPayment,
  reversePayment,
  reverseWriteoff,
  reviewPayment,
  updatePayment,
  writeOff
} from '@/api/fms/ap'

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

const PAYMENT_METHOD_OPTIONS = ['银行转账', '现金', '银行承兑汇票', '商业承兑汇票', '其他']

const loading = ref(false)
const list = ref<FmApPayment[]>([])
const total = ref(0)
const query = reactive<FmApPaymentQuery>({ pageNum: 1, pageSize: 20 })

const filterFields = computed<ErpFilterField[]>(() => [
  { prop: 'paymentNo', label: '付款单号', type: 'text', primary: true, width: 180 },
  { prop: 'supplierName', label: '供应商名称', type: 'text', primary: true, width: 180 },
  { prop: 'status', label: '状态', type: 'select', primary: true, width: 120, options: STATUS_OPTIONS },
  { prop: 'dateRange', label: '付款日期', type: 'daterange', width: 260 }
])

const columns: ErpListColumn[] = [
  { prop: 'paymentNo', label: '付款单号', type: 'docNo', width: 180 },
  { prop: 'paymentDate', label: '付款日期', type: 'date', width: 110 },
  { prop: 'supplierName', label: '供应商名称', minWidth: 200 },
  { prop: 'paymentMethod', label: '付款方式', width: 120, align: 'center' },
  { prop: 'amount', label: '付款金额', type: 'money', width: 130, precision: 2 },
  { prop: 'appliedAmount', label: '已核销', type: 'money', width: 120, precision: 2 },
  { prop: 'unappliedAmount', label: '未核销', type: 'money', width: 120, precision: 2 },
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

function fmtDateTime(value?: string): string {
  return value ? String(value).replace('T', ' ').slice(0, 19) : '—'
}

function getList(): void {
  loading.value = true
  listPayment(query)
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
  query.paymentNo = (params.paymentNo as string) || undefined
  query.supplierName = (params.supplierName as string) || undefined
  query.status = (params.status as string) || undefined
  query.beginDate = (params.dateRangeStart as string) || undefined
  query.endDate = (params.dateRangeEnd as string) || undefined
  getList()
}

// ---- 供应商 ----

const supplierOptions = ref<Supplier[]>([])

function loadSupplierOptions(): void {
  listSupplierOptions()
    .then((res) => {
      supplierOptions.value = res.data ?? []
      fillSupplierFromName()
    })
    .catch(() => {})
}

function handleSupplierChange(supplierId?: string): void {
  const supplier = supplierOptions.value.find((item) => item.id === supplierId)
  editForm.value.supplierName = supplier?.supplierName ?? ''
  editForm.value.supplierCode = supplier?.supplierCode ?? undefined
}

/** 历史付款单只有名称快照时，按名称匹配供应商选项回填 id/code */
function fillSupplierFromName(): void {
  if (editForm.value.supplierId || !editForm.value.supplierName) return
  const supplier = supplierOptions.value.find(
    (item) => item.supplierName === editForm.value.supplierName
  )
  if (supplier?.id) {
    editForm.value.supplierId = supplier.id
    editForm.value.supplierCode = supplier.supplierCode
  }
}

// ---- 编辑抽屉 ----

const editVisible = ref(false)
const editLoading = ref(false)
const editSaving = ref(false)
const editForm = ref<Record<string, any>>(createEmptyForm())

const editTitle = computed(() =>
  editForm.value.id ? `编辑付款单 ${editForm.value.paymentNo ?? ''}` : '新增付款单'
)

function createEmptyForm(): Record<string, any> {
  return {
    id: undefined,
    version: undefined,
    paymentNo: '',
    paymentDate: formatToday(),
    supplierId: undefined,
    supplierCode: undefined,
    supplierName: '',
    paymentMethod: '银行转账',
    amount: undefined,
    remark: ''
  }
}

function openAdd(): void {
  editForm.value = createEmptyForm()
  editVisible.value = true
}

function openEdit(row: FmApPayment): void {
  editVisible.value = true
  editLoading.value = true
  getPayment(row.id!)
    .then((res) => {
      const payment = res.data?.payment ?? {}
      editForm.value = {
        id: payment.id,
        version: payment.version,
        paymentNo: payment.paymentNo ?? '',
        paymentDate: payment.paymentDate ?? formatToday(),
        supplierId: payment.supplierId,
        supplierCode: payment.supplierCode,
        supplierName: payment.supplierName ?? '',
        paymentMethod: payment.paymentMethod ?? '银行转账',
        amount: Number(payment.amount ?? 0),
        remark: payment.remark ?? ''
      }
      fillSupplierFromName()
    })
    .catch(() => {})
    .finally(() => {
      editLoading.value = false
    })
}

function firstInvalidMessage(): string | null {
  if (!editForm.value.paymentDate) return '请填写付款日期'
  if (!editForm.value.supplierName) return '请填写供应商名称'
  if (!(Number(editForm.value.amount ?? 0) > 0)) return '付款金额必须大于 0'
  return null
}

function handleSaveEdit(): void {
  if (editSaving.value) return
  const invalid = firstInvalidMessage()
  if (invalid) {
    proxy.$modal.msgError(invalid)
    return
  }
  const payload: ApPaymentSaveRequest = {
    id: editForm.value.id,
    version: editForm.value.version,
    paymentDate: editForm.value.paymentDate,
    supplierId: editForm.value.supplierId,
    supplierCode: editForm.value.supplierCode,
    supplierName: editForm.value.supplierName,
    paymentMethod: editForm.value.paymentMethod || undefined,
    currencyCode: 'CNY',
    amount: round2(Number(editForm.value.amount ?? 0)),
    remark: editForm.value.remark || undefined
  }
  editSaving.value = true
  const request = editForm.value.id ? updatePayment(payload) : addPayment(payload)
  request
    .then(() => {
      proxy.$modal.msgSuccess(editForm.value.id ? '保存成功' : '保存成功，付款单号已生成')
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
const detail = ref<ApPaymentDetail>()

function loadDetail(id: string): void {
  detailLoading.value = true
  getPayment(id)
    .then((res) => {
      detail.value = res.data
    })
    .catch(() => {})
    .finally(() => {
      detailLoading.value = false
    })
}

function openDetail(row: FmApPayment): void {
  detailVisible.value = true
  detail.value = undefined
  loadDetail(row.id!)
}

// ---- 状态动作 ----

function handleReview(row: FmApPayment): void {
  proxy.$modal
    .confirm(`是否确认审核付款单「${row.paymentNo}」？审核后不可修改，可继续过账。`)
    .then(() => reviewPayment(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('审核成功')
      getList()
    })
    .catch(() => {})
}

function handlePost(row: FmApPayment): void {
  proxy.$modal
    .confirm(`是否确认过账付款单「${row.paymentNo}」？过账后将生成并过账 GL 凭证。`)
    .then(() => postPayment(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('过账成功')
      getList()
    })
    .catch(() => {})
}

function handleReverse(row: FmApPayment): void {
  proxy.$prompt('请输入红冲原因', `红冲 - ${row.paymentNo}`, {
    confirmButtonText: '红冲',
    cancelButtonText: '取消',
    inputPlaceholder: '如：付款重复录入'
  })
    .then(({ value }: { value: string }) => reversePayment(row.id!, value))
    .then((res: any) => {
      proxy.$modal.msgSuccess(`红冲成功，红字凭证已生成${res?.data ? `（ID ${res.data}）` : ''}`)
      getList()
    })
    .catch(() => {})
}

function handleDelete(row: FmApPayment): void {
  proxy.$modal
    .confirm(`是否确认删除草稿付款单「${row.paymentNo}」？`)
    .then(() => delPayment(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('删除成功')
      getList()
    })
    .catch(() => {})
}

function handleReverseWriteoff(row: FmApWriteoff): void {
  proxy.$prompt('请输入反核销原因', `反核销 - ${row.invoiceNo ?? ''}`, {
    confirmButtonText: '反核销',
    cancelButtonText: '取消',
    inputPlaceholder: '如：核销错单'
  })
    .then(({ value }: { value: string }) => reverseWriteoff(row.id!, value))
    .then(() => {
      proxy.$modal.msgSuccess('反核销成功')
      if (detail.value?.payment?.id) loadDetail(detail.value.payment.id)
      getList()
    })
    .catch(() => {})
}

// ---- 去核销对话框（选择供应商未付发票） ----

const writeoffVisible = ref(false)
const writeoffLoading = ref(false)
const writeoffSaving = ref(false)
const writeoffPayment = ref<FmApPayment>()
const writeoffInvoices = ref<FmApInvoice[]>([])
const writeoffForm = reactive<{ invoiceId?: string; amount?: number; writeOffDate: string }>({
  invoiceId: undefined,
  amount: undefined,
  writeOffDate: formatToday()
})

const selectedInvoice = computed(() =>
  writeoffInvoices.value.find((item: FmApInvoice) => String(item.id) === String(writeoffForm.invoiceId))
)

const writeoffMax = computed(() => {
  const payment = writeoffPayment.value
  const invoice = selectedInvoice.value
  if (!payment || !invoice) return 0
  return round2(
    Math.min(Number(invoice.outstandingAmount ?? 0), Number(payment.unappliedAmount ?? 0))
  )
})

const invoiceOptions = computed(() =>
  writeoffInvoices.value.map((invoice: FmApInvoice) => ({
    label: `${invoice.invoiceNo}（未付 ${fmtAmount(Number(invoice.outstandingAmount ?? 0))}）`,
    value: String(invoice.id)
  }))
)

function openWriteoff(row: FmApPayment): void {
  writeoffPayment.value = row
  writeoffInvoices.value = []
  writeoffForm.invoiceId = undefined
  writeoffForm.amount = undefined
  writeoffForm.writeOffDate = formatToday()
  writeoffVisible.value = true
  writeoffLoading.value = true
  listInvoice({ pageNum: 1, pageSize: 200, status: 'POSTED', supplierName: row.supplierName })
    .then((res) => {
      writeoffInvoices.value = (res.rows ?? []).filter(
        (invoice) =>
          invoice.supplierName === row.supplierName && Number(invoice.outstandingAmount ?? 0) > 0
      )
    })
    .catch(() => {})
    .finally(() => {
      writeoffLoading.value = false
    })
}

function handleWriteoffInvoiceChange(): void {
  writeoffForm.amount = writeoffMax.value > 0 ? writeoffMax.value : undefined
}

function handleWriteoffSubmit(): void {
  if (writeoffSaving.value) return
  if (!writeoffForm.invoiceId) {
    proxy.$modal.msgError('请选择发票')
    return
  }
  const amount = Number(writeoffForm.amount ?? 0)
  if (!(amount > 0)) {
    proxy.$modal.msgError('核销金额必须大于 0')
    return
  }
  if (amount > writeoffMax.value) {
    proxy.$modal.msgError(`核销金额不能超过 ${fmtAmount(writeoffMax.value)}（发票未付与付款未核销取小）`)
    return
  }
  if (!writeoffForm.writeOffDate) {
    proxy.$modal.msgError('请填写核销日期')
    return
  }
  writeoffSaving.value = true
  writeOff({
    invoiceId: writeoffForm.invoiceId,
    paymentId: writeoffPayment.value?.id,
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

loadSupplierOptions()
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
  canNew: () => checkPermi(['fms:apPayment:add'])
})
</script>

<template>
  <div class="app-container">
    <ErpQueryListPage
      title="付款单"
      storage-key="fms-ap-payment-list"
      :filter-fields="filterFields"
      :columns="columns"
      :rows="list"
      :total-count="total"
      :loading="loading"
      :show-selection="false"
      :show-action-column="true"
      :action-column-width="300"
      :show-summary="false"
      :open-drawer-on-doc-click="false"
      drawer-title="付款单详情"
      :doc-no-field="'paymentNo'"
      @query-change="handleQueryChange"
      @doc-click="openDetail"
    >
      <template #toolbar-right>
        <el-button type="primary" plain icon="Plus" v-hasPermi="['fms:apPayment:add']" @click="openAdd">新增付款</el-button>
      </template>

      <template #row-actions="{ row }">
        <el-button link type="primary" icon="View" @click="openDetail(row)">详情</el-button>
        <el-button
          v-if="row.status === 'DRAFT'"
          link
          type="primary"
          icon="Edit"
          v-hasPermi="['fms:apPayment:edit']"
          @click="openEdit(row)"
        >
          编辑
        </el-button>
        <el-button
          v-if="row.status === 'DRAFT'"
          link
          type="success"
          icon="Select"
          v-hasPermi="['fms:apPayment:review']"
          @click="handleReview(row)"
        >
          审核
        </el-button>
        <el-button
          v-if="row.status === 'REVIEWED'"
          link
          type="success"
          icon="Finished"
          v-hasPermi="['fms:apPayment:post']"
          @click="handlePost(row)"
        >
          过账
        </el-button>
        <el-button
          v-if="row.status === 'POSTED' && Number(row.unappliedAmount ?? 0) > 0"
          link
          type="primary"
          icon="Money"
          v-hasPermi="['fms:apInvoice:writeoff']"
          @click="openWriteoff(row)"
        >
          去核销
        </el-button>
        <el-button
          v-if="row.status === 'POSTED'"
          link
          type="danger"
          icon="Pointer"
          v-hasPermi="['fms:apPayment:reverse']"
          @click="handleReverse(row)"
        >
          红冲
        </el-button>
        <el-button
          v-if="row.status === 'DRAFT'"
          link
          type="danger"
          icon="Delete"
          v-hasPermi="['fms:apPayment:remove']"
          @click="handleDelete(row)"
        >
          删除
        </el-button>
      </template>
    </ErpQueryListPage>

    <!-- 编辑抽屉 -->
    <el-drawer v-model="editVisible" :title="editTitle" size="52%" append-to-body destroy-on-close>
      <div v-loading="editLoading" class="ap-edit">
        <el-form label-width="90px">
          <el-form-item label="付款单号">
            <el-input :model-value="editForm.paymentNo" readonly placeholder="保存后自动生成" />
          </el-form-item>
          <el-form-item label="付款日期" required>
            <el-date-picker
              v-model="editForm.paymentDate"
              type="date"
              value-format="YYYY-MM-DD"
              style="width: 100%"
            />
          </el-form-item>
          <el-form-item label="供应商" required>
            <el-select
              v-model="editForm.supplierId"
              filterable
              clearable
              :placeholder="editForm.supplierName || '选择供应商'"
              style="width: 100%"
              @change="handleSupplierChange"
            >
              <el-option
                v-for="supplier in supplierOptions"
                :key="supplier.id!"
                :label="supplier.supplierName || ''"
                :value="supplier.id!"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="付款方式">
            <el-select
              v-model="editForm.paymentMethod"
              filterable
              allow-create
              default-first-option
              style="width: 100%"
            >
              <el-option v-for="item in PAYMENT_METHOD_OPTIONS" :key="item" :label="item" :value="item" />
            </el-select>
          </el-form-item>
          <el-form-item label="付款金额" required>
            <el-input-number
              v-model="editForm.amount"
              :min="0"
              :precision="2"
              :controls="false"
              style="width: 100%"
              placeholder="必须大于 0"
            />
          </el-form-item>
          <el-form-item label="备注">
            <el-input v-model="editForm.remark" type="textarea" :rows="2" maxlength="500" placeholder="选填" />
          </el-form-item>
        </el-form>

        <div class="drawer-footer">
          <el-button @click="editVisible = false">取消</el-button>
          <el-button type="primary" :loading="editSaving" @click="handleSaveEdit">保存</el-button>
        </div>
      </div>
    </el-drawer>

    <!-- 详情抽屉 -->
    <el-drawer v-model="detailVisible" title="付款单详情" size="72%" append-to-body destroy-on-close>
      <div v-loading="detailLoading" class="ap-detail">
        <el-descriptions v-if="detail?.payment" :column="4" border size="small">
          <el-descriptions-item label="付款单号">{{ detail.payment.paymentNo ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="付款日期">{{ detail.payment.paymentDate ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="付款方式">{{ detail.payment.paymentMethod ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            {{ STATUS_MAP[detail.payment.status ?? '']?.label ?? detail.payment.status ?? '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="供应商名称">{{ detail.payment.supplierName ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="币种">{{ detail.payment.currencyCode ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="付款金额">
            <span class="tabular-nums">{{ fmtAmount(Number(detail.payment.amount ?? 0)) }}</span>
          </el-descriptions-item>
          <el-descriptions-item label="未核销金额">
            <span class="tabular-nums">{{ fmtAmount(Number(detail.payment.unappliedAmount ?? 0)) }}</span>
          </el-descriptions-item>
          <el-descriptions-item label="GL 凭证">
            {{ detail.payment.voucherId ? `#${detail.payment.voucherId}` : '—' }}
            <template v-if="detail.payment.reversalVoucherId">/ 红冲 #{{ detail.payment.reversalVoucherId }}</template>
          </el-descriptions-item>
          <el-descriptions-item label="过账时间">{{ fmtDateTime(detail.payment.postedAt) }}</el-descriptions-item>
          <el-descriptions-item label="红冲时间">{{ fmtDateTime(detail.payment.reversedAt) }}</el-descriptions-item>
          <el-descriptions-item label="创建人">{{ detail.payment.createBy ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="备注" :span="4">{{ detail.payment.remark || '—' }}</el-descriptions-item>
        </el-descriptions>

        <div class="line-toolbar" style="margin-top: 16px">
          <span class="section-title">核销记录</span>
        </div>
        <el-table :data="detail?.writeoffs ?? []" size="small" border>
          <el-table-column prop="invoiceNo" label="发票号" width="170" />
          <el-table-column prop="invoiceDate" label="开票日期" width="110" />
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
                v-hasPermi="['fms:apInvoice:unwriteoff']"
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

    <!-- 去核销对话框 -->
    <el-dialog
      v-model="writeoffVisible"
      :title="`去核销 - ${writeoffPayment?.paymentNo ?? ''}`"
      width="580px"
      append-to-body
    >
      <div v-loading="writeoffLoading">
        <el-alert
          type="info"
          :closable="false"
          style="margin-bottom: 12px"
          :title="`付款金额 ${fmtAmount(Number(writeoffPayment?.amount ?? 0))}，未核销 ${fmtAmount(Number(writeoffPayment?.unappliedAmount ?? 0))}`"
        />
        <el-form label-width="90px">
          <el-form-item label="发票" required>
            <el-select
              v-model="writeoffForm.invoiceId"
              filterable
              style="width: 100%"
              placeholder="选择该供应商已过账且未付完的发票"
              @change="handleWriteoffInvoiceChange"
            >
              <el-option v-for="opt in invoiceOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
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
          可核销上限 {{ fmtAmount(writeoffMax) }}（发票未付与付款未核销取小）
          <span v-if="!writeoffLoading && invoiceOptions.length === 0">：该供应商暂无未付发票</span>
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

.ap-edit,
.ap-detail {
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
