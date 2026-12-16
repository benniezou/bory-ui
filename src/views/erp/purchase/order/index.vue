<script setup lang="ts" name="PurchaseOrder">
/**
 * 采购订单列表页
 *
 * - 查询/列配置/分页由 QueryListPage 统一承载（内部复用 DataTable + Pagination）
 * - 新增/修改跳转全页编辑路由，保存返回后 onActivated 刷新
 * - 审批/关闭/删除保持原有后端契约与按钮权限
 */
import type { PurchaseOrder, PurchaseOrderQueryParams } from '@/types/api/erp/purchase/order/order'
import type { Supplier } from '@/types/api/erp/supplier/info'
import type { ErpFilterField, ErpListColumn, ErpListQueryParams } from '@/components/Erp/types/query-list'
import { approveOrder, closeOrder, delOrder, listOrder } from '@/api/erp/purchase/order/order'
import { printPurchaseOrder } from '@/api/print/job/biz'
import { listPurchaseSupplierOptions } from '@/api/erp/purchase/sourcing/option'
import { checkPermi } from '@/utils/permission'
import { useErpHotkeys } from '@/composables/useErpHotkeys'
import QueryListPage from '@/components/Erp/QueryListPage.vue'
import SendDialog from '@/components/Print/SendDialog.vue'
import OrderDetailDrawer from './OrderDetailDrawer.vue'

const { proxy } = getCurrentInstance()
const router = useRouter()
const { erp_doc_audit_status, erp_po_status } = useDict('erp_doc_audit_status', 'erp_po_status')

const list = ref<PurchaseOrder[]>([])
const supplierOptions = ref<Supplier[]>([])
const loading = ref(false)
const total = ref(0)
const detailDrawerRef = ref()
const query = reactive<PurchaseOrderQueryParams>({
  pageNum: 1,
  pageSize: 20
})

const filterFields = computed<ErpFilterField[]>(() => [
  { prop: 'poNo', label: '订单号', type: 'text', primary: true, width: 180 },
  {
    prop: 'supplierId',
    label: '供应商',
    type: 'select',
    primary: true,
    width: 200,
    options: supplierOptions.value.map((s: Supplier) => ({
      label: s.supplierName ?? s.supplierCode ?? '-',
      value: s.id ?? ''
    }))
  },
  {
    prop: 'auditStatus',
    label: '审批状态',
    type: 'select',
    primary: true,
    width: 130,
    options: (erp_doc_audit_status.value ?? []).map((item: any) => ({ label: item.label, value: item.value }))
  },
  {
    prop: 'poStatus',
    label: '执行状态',
    type: 'select',
    primary: true,
    width: 130,
    options: (erp_po_status.value ?? []).map((item: any) => ({ label: item.label, value: item.value }))
  }
])

const columns: ErpListColumn[] = [
  { prop: 'poNo', label: '订单号', type: 'docNo', width: 190, sortable: 'custom' },
  { prop: 'supplierName', label: '供应商', minWidth: 180 },
  { prop: 'orderDate', label: '下单日期', type: 'date', width: 110 },
  { prop: 'deliveryDate', label: '约定交货', type: 'date', width: 110 },
  { prop: 'totalAmount', label: '含税金额', type: 'money', width: 130, precision: 2 },
  { prop: 'untaxedAmount', label: '不含税金额', type: 'money', width: 130, precision: 2 },
  { prop: 'auditStatus', label: '审批状态', type: 'status', width: 110, align: 'center' },
  { prop: 'poStatus', label: '执行状态', type: 'status', width: 110, align: 'center' }
]

function editable(row: PurchaseOrder): boolean {
  return row.auditStatus === '0' || row.auditStatus === '3'
}

function closable(row: PurchaseOrder): boolean {
  return row.auditStatus === '2' && (row.poStatus === '0' || row.poStatus === '1')
}

function getList(): void {
  loading.value = true
  listOrder(query)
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
  query.poNo = (params.poNo as string) || undefined
  query.supplierId = (params.supplierId as string) || undefined
  query.auditStatus = (params.auditStatus as string) || undefined
  query.poStatus = (params.poStatus as string) || undefined
  query.orderByColumn = (params.sortField as string) || undefined
  query.isAsc = params.sortOrder === 'ascending' ? 'asc' : params.sortOrder === 'descending' ? 'desc' : undefined
  getList()
}

function handleAdd(): void {
  router.push('/purchase/order-edit')
}

function handleUpdate(row: PurchaseOrder): void {
  router.push(`/purchase/order-edit/${row.id}`)
}

function handleDetail(row: PurchaseOrder): void {
  detailDrawerRef.value?.open(row.id)
}

const printVisible = ref(false)
const printTarget = ref<PurchaseOrder>()
const printSubject = computed(() => (printTarget.value ? `采购订单 ${printTarget.value.poNo ?? ''}` : ''))

function handlePrint(row: PurchaseOrder): void {
  printTarget.value = row
  printVisible.value = true
}

function handlePrintConfirm(payload: { printerCode?: string; copies: number }): void {
  const target = printTarget.value
  if (!target?.id) return
  printPurchaseOrder(target.id, payload.copies, payload.printerCode).then((res) => {
    const job = res.data?.job
    const jobNo = job?.jobNo || ''
    if (res.data?.renderError) {
      proxy.$modal.msgWarning(`打印任务 ${jobNo} 已创建，但 PDF 生成失败：${res.data.renderError}`)
    } else {
      proxy.$modal.msgSuccess(`打印任务 ${jobNo} 已创建，PDF 已归档`)
    }
  })
}

function handleApprove(row: PurchaseOrder): void {
  proxy.$modal
    .confirm(`是否确认审批生效采购订单「${row.poNo}」？生效后即可按明细收货。`)
    .then(() => approveOrder(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('已生效')
      getList()
    })
    .catch(() => {})
}

function handleClose(row: PurchaseOrder): void {
  proxy.$modal
    .confirm(`是否确认关闭采购订单「${row.poNo}」？关闭后不再允许收货与作废收货单。`)
    .then(() => closeOrder(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('已关闭')
      getList()
    })
    .catch(() => {})
}

function handleDelete(row: PurchaseOrder): void {
  proxy.$modal
    .confirm(`是否确认删除采购订单「${row.poNo}」？已存在收货记录的订单不允许删除。`)
    .then(() => delOrder(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('删除成功')
      getList()
    })
    .catch(() => {})
}

listPurchaseSupplierOptions()
  .then((res) => { supplierOptions.value = res.data || [] })
  .catch(() => {})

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
  onNew: () => handleAdd(),
  canNew: () => checkPermi(['purchase:order:add'])
})
</script>

<template>
  <div class="app-container">
    <QueryListPage
      title="采购订单"
      storage-key="purchase-order-list"
      :filter-fields="filterFields"
      :columns="columns"
      :rows="list"
      :total-count="total"
      :loading="loading"
      :page-sizes="[20, 50, 100, 200]"
      :default-page-size="20"
      :show-selection="false"
      :show-action-column="true"
      :action-column-width="400"
      :show-summary="false"
      :open-drawer-on-doc-click="false"
      @query-change="handleQueryChange"
      @doc-click="handleDetail"
    >
      <template #toolbar-right>
        <el-button type="primary" plain icon="Plus" @click="handleAdd" v-hasPermi="['purchase:order:add']">新增</el-button>
      </template>

      <template #col-auditStatus="{ row }">
        <dict-tag :options="erp_doc_audit_status" :value="row.auditStatus" />
      </template>

      <template #col-poStatus="{ row }">
        <dict-tag :options="erp_po_status" :value="row.poStatus" />
      </template>

      <template #row-actions="{ row }">
        <el-button link type="primary" icon="View" @click="handleDetail(row)" v-hasPermi="['purchase:order:query']">详情</el-button>
        <el-button
          link
          type="primary"
          icon="Printer"
          @click="handlePrint(row)"
          v-hasPermi="['print:job:add']"
        >
          打印
        </el-button>
        <el-button
          v-if="editable(row)"
          link
          type="primary"
          icon="Edit"
          @click="handleUpdate(row)"
          v-hasPermi="['purchase:order:edit']"
        >
          修改
        </el-button>
        <el-button
          v-if="editable(row)"
          link
          type="success"
          icon="Select"
          @click="handleApprove(row)"
          v-hasPermi="['purchase:order:approve']"
        >
          审批
        </el-button>
        <el-button
          v-if="closable(row)"
          link
          type="warning"
          icon="CircleClose"
          @click="handleClose(row)"
          v-hasPermi="['purchase:order:close']"
        >
          关闭
        </el-button>
        <el-button
          v-if="editable(row)"
          link
          type="danger"
          icon="Delete"
          @click="handleDelete(row)"
          v-hasPermi="['purchase:order:remove']"
        >
          删除
        </el-button>
      </template>
    </QueryListPage>

    <OrderDetailDrawer ref="detailDrawerRef" />
    <SendDialog v-model="printVisible" :subject="printSubject" @confirm="handlePrintConfirm" />
  </div>
</template>
