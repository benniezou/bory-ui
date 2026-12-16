<script setup lang="ts" name="OutsourceReceipt">
/**
 * 委外收货与质检（同页双 Tab）
 *
 * - 收货：草稿可编辑/删除/确认；确认后按 IQC 基线分流（需检转待检、免检直接放行）
 * - 质检：默认展示待检记录（qcResult=PENDING），判定后刷新并回写订单
 * - 列表实体无订单号/供应商名快照，用订单与供应商选项在前端关联展示
 */
import type { OsOrder } from '@/types/api/pmc/outsource/order/order'
import type { OsReceipt, OsReceiptDetail } from '@/types/api/pmc/outsource/order/receipt'
import type { OsQcRecord } from '@/types/api/pmc/outsource/order/receipt'
import type { Supplier } from '@/types/api/erp/supplier/info'
import type { SiteNode } from '@/types/api/gad/site'
import {
  confirmReceipt,
  delReceipt,
  getReceipt,
  listQcRecord,
  listReceipt,
} from '@/api/pmc/outsource/order/receipt'
import { listOrder } from '@/api/pmc/outsource/order/order'
import { listSupplierOptions } from '@/api/erp/supplier/info'
import { getSiteTree } from '@/api/gad/site'
import ReceiptFormDialog from './components/ReceiptFormDialog.vue'
import QcJudgeDrawer from './components/QcJudgeDrawer.vue'

const { proxy } = getCurrentInstance()
const { erp_os_receipt_status, erp_os_qc_result, erp_os_duty_party, erp_os_dispose_method } = useDict(
  'erp_os_receipt_status',
  'erp_os_qc_result',
  'erp_os_duty_party',
  'erp_os_dispose_method',
)

const activeTab = ref<'receipt' | 'qc'>('receipt')
const orderOptions = ref<OsOrder[]>([])
const supplierOptions = ref<Supplier[]>([])
const siteNameMap = ref<Record<string, string>>({})

/** 收货单列表状态 */
const receiptList = ref<OsReceipt[]>([])
const receiptLoading = ref(false)
const receiptTotal = ref(0)
const receiptDateRange = ref<[string, string] | null>(null)
const receiptExpand = reactive<Record<string, OsReceiptDetail[]>>({})
const receiptQuery = reactive({
  pageNum: 1,
  pageSize: 10,
  receiptNo: undefined as string | undefined,
  orderId: undefined as string | undefined,
  receiptStatus: undefined as string | undefined,
})

/** 质检记录列表状态 */
const qcList = ref<OsQcRecord[]>([])
const qcLoading = ref(false)
const qcTotal = ref(0)
const qcQuery = reactive({
  pageNum: 1,
  pageSize: 10,
  qcNo: undefined as string | undefined,
  orderId: undefined as string | undefined,
  qcResult: 'PENDING' as string | undefined,
})

const receiptDialogRef = ref()
const qcDrawerRef = ref()
const receiptTableRef = ref()

/** 新增收货可选订单：已审核/执行中 */
const receivableOrders = computed(() =>
  orderOptions.value.filter(
    (item: OsOrder) => item.orderStatus === 'APPROVED' || item.orderStatus === 'IN_PROGRESS',
  ),
)

function loadOptions() {
  if (!orderOptions.value.length) {
    listOrder({ pageNum: 1, pageSize: 500 }).then((res) => (orderOptions.value = res.rows || []))
  }
  if (!supplierOptions.value.length) {
    listSupplierOptions().then((res) => (supplierOptions.value = res.data || []))
  }
  if (!Object.keys(siteNameMap.value).length) {
    getSiteTree().then((res) => {
      const map: Record<string, string> = {}
      const walk = (nodes: SiteNode[] = []) => {
        nodes.forEach((node: SiteNode) => {
          if (node.id) map[node.id] = node.siteName || ''
          if (node.children?.length) walk(node.children)
        })
      }
      walk(res.data || [])
      siteNameMap.value = map
    })
  }
}

function orderNo(orderId?: string): string {
  if (!orderId) return '-'
  return orderOptions.value.find((item: OsOrder) => item.id === orderId)?.orderNo || '-'
}

function supplierName(supplierId?: string): string {
  if (!supplierId) return '-'
  return supplierOptions.value.find((item: Supplier) => item.id === supplierId)?.supplierName || '-'
}

function siteName(siteId?: string): string {
  if (!siteId) return '-'
  return siteNameMap.value[siteId] || '-'
}

function fmtQty(value?: number | string): string {
  if (value === null || value === undefined || value === '') return '0'
  return String(Number(Number(value).toFixed(6)))
}

function isDraft(row: OsReceipt): boolean {
  return row.receiptStatus === 'DRAFT'
}

// ==================== 收货 Tab ====================

function buildReceiptQuery(): Record<string, any> {
  const params: Record<string, any> = {
    pageNum: receiptQuery.pageNum,
    pageSize: receiptQuery.pageSize,
    receiptNo: receiptQuery.receiptNo,
    orderId: receiptQuery.orderId,
    receiptStatus: receiptQuery.receiptStatus,
  }
  if (receiptDateRange.value && receiptDateRange.value.length === 2) {
    params.params = { beginTime: receiptDateRange.value[0], endTime: receiptDateRange.value[1] }
  }
  return params
}

function getReceiptList() {
  receiptLoading.value = true
  listReceipt(buildReceiptQuery())
    .then((res) => {
      receiptList.value = res.rows
      receiptTotal.value = res.total
    })
    .finally(() => {
      receiptLoading.value = false
    })
}

function handleReceiptExpand(row: OsReceipt, expandedRows: OsReceipt[]) {
  const expanded = expandedRows.some((item: OsReceipt) => item.id === row.id)
  if (!expanded || !row.id || receiptExpand[row.id]) return
  getReceipt(row.id).then((res) => {
    receiptExpand[row.id!] = res.data?.details || []
  })
}

function handleReceiptView(row: OsReceipt) {
  if (!receiptTableRef.value || !row.id) return
  receiptTableRef.value.toggleRowExpansion(row, !receiptExpand[row.id])
}

function handleReceiptQuery() {
  receiptQuery.pageNum = 1
  getReceiptList()
}

function resetReceiptQuery() {
  proxy.resetForm('receiptQueryRef')
  receiptDateRange.value = null
  handleReceiptQuery()
}

function handleReceiptAdd() {
  receiptDialogRef.value.open()
}

/** 收起全部收货展开行（row-key 会保留展开态，清缓存后空明细无法重建） */
function collapseReceiptRows() {
  receiptList.value.forEach((row: OsReceipt) => {
    if (row.id) receiptTableRef.value?.toggleRowExpansion(row, false)
  })
}

/** 新增/编辑成功：收起展开行、清缓存后刷新 */
function handleReceiptSuccess() {
  collapseReceiptRows()
  Object.keys(receiptExpand).forEach((key: string) => delete receiptExpand[key])
  getReceiptList()
}

/** 判定成功：收货明细的需检/质检记录也变化，清缓存并刷新两个 Tab */
function handleQcSuccess() {
  collapseReceiptRows()
  Object.keys(receiptExpand).forEach((key: string) => delete receiptExpand[key])
  getReceiptList()
  getQcList()
}

function handleReceiptUpdate(row: OsReceipt) {
  receiptDialogRef.value.open(row.id)
}

function handleReceiptDelete(row: OsReceipt) {
  proxy.$modal
    .confirm(`是否删除收货单「${row.receiptNo}」？`)
    .then(() => delReceipt(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('删除成功')
      getReceiptList()
    })
    .catch(() => {})
}

/** 确认收货：汇总明细并提示 IQC 分流规则 */
function handleReceiptConfirm(row: OsReceipt) {
  if (!row.id) return
  getReceipt(row.id)
    .then((res) => {
      const details = res.data?.details || []
      const qty = details.reduce((sum: number, item: OsReceiptDetail) => sum + Number(item.qty || 0), 0)
      proxy.$modal
        .confirm(
          `收货单「${row.receiptNo}」共 ${details.length} 行，合计报检数量 ${fmtQty(qty)}。` +
            '确认后按 IQC 基线分流：命中基线转待检，免检行直接放行；单据不可修改。是否确认？',
        )
        .then(() => confirmReceipt(row.id!))
        .then(() => {
          proxy.$modal.msgSuccess('收货已确认')
          // 确认后行仍在列表，收起展开态清缓存，两个 Tab 同步刷新
          handleReceiptSuccess()
          getQcList()
        })
        .catch(() => {})
    })
    .catch(() => {})
}

// ==================== 质检 Tab ====================

function buildQcQuery(): Record<string, any> {
  return {
    pageNum: qcQuery.pageNum,
    pageSize: qcQuery.pageSize,
    qcNo: qcQuery.qcNo,
    orderId: qcQuery.orderId,
    qcResult: qcQuery.qcResult,
  }
}

function getQcList() {
  qcLoading.value = true
  listQcRecord(buildQcQuery())
    .then((res) => {
      qcList.value = res.rows
      qcTotal.value = res.total
    })
    .finally(() => {
      qcLoading.value = false
    })
}

function handleQcQuery() {
  qcQuery.pageNum = 1
  getQcList()
}

function resetQcQuery() {
  proxy.resetForm('qcQueryRef')
  qcQuery.qcResult = 'PENDING'
  handleQcQuery()
}

function handleJudge(row: OsQcRecord) {
  qcDrawerRef.value.open(row)
}

function handleTabChange(name: string | number) {
  if (name === 'qc') {
    getQcList()
  } else {
    getReceiptList()
  }
}

loadOptions()
getReceiptList()
</script>

<template>
  <div class="app-container">
    <el-tabs v-model="activeTab" @tab-change="handleTabChange">
      <el-tab-pane label="收货单" name="receipt">
        <el-form :model="receiptQuery" ref="receiptQueryRef" :inline="true" label-width="80px">
          <el-form-item label="收货单号" prop="receiptNo">
            <el-input
              v-model="receiptQuery.receiptNo"
              placeholder="收货单号"
              clearable
              style="width: 170px"
              @keyup.enter="handleReceiptQuery"
            />
          </el-form-item>
          <el-form-item label="委外订单" prop="orderId">
            <el-select v-model="receiptQuery.orderId" placeholder="全部订单" clearable filterable style="width: 200px">
              <el-option
                v-for="item in orderOptions"
                :key="item.id"
                :label="`${item.orderNo} · ${item.supplierName || ''}`"
                :value="item.id!"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="状态" prop="receiptStatus">
            <el-select v-model="receiptQuery.receiptStatus" placeholder="全部状态" clearable style="width: 120px">
              <el-option v-for="item in erp_os_receipt_status" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="收货日期">
            <el-date-picker
              v-model="receiptDateRange"
              type="daterange"
              value-format="YYYY-MM-DD"
              start-placeholder="开始日期"
              end-placeholder="结束日期"
              style="width: 240px"
            />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" icon="Search" @click="handleReceiptQuery">搜索</el-button>
            <el-button icon="Refresh" @click="resetReceiptQuery">重置</el-button>
          </el-form-item>
        </el-form>

        <el-row :gutter="10" class="mb8">
          <el-col :span="1.5">
            <el-button type="primary" plain icon="Plus" @click="handleReceiptAdd" v-hasPermi="['outsource:receipt:add']">
              新增
            </el-button>
          </el-col>
          <right-toolbar @queryTable="getReceiptList"></right-toolbar>
        </el-row>

        <el-table
          ref="receiptTableRef"
          v-loading="receiptLoading"
          :data="receiptList"
          row-key="id"
          @expand-change="handleReceiptExpand"
        >
          <el-table-column type="expand">
            <template #default="scope">
              <div class="expand-wrap">
                <el-table :data="receiptExpand[scope.row.id] || []" size="small" border>
                  <el-table-column label="物料编码" prop="materialCode" width="140" />
                  <el-table-column label="物料名称" prop="materialName" min-width="140" show-overflow-tooltip />
                  <el-table-column label="规格型号" prop="specModel" width="120" show-overflow-tooltip />
                  <el-table-column label="批次号" width="120">
                    <template #default="child">{{ child.row.lotNo || '-' }}</template>
                  </el-table-column>
                  <el-table-column label="收货库位" width="130">
                    <template #default="child">{{ siteName(child.row.locationSiteId) }}</template>
                  </el-table-column>
                  <el-table-column label="报检数量" width="100" align="right">
                    <template #default="child">{{ fmtQty(child.row.qty) }}</template>
                  </el-table-column>
                  <el-table-column label="需检" width="80" align="center">
                    <template #default="child">
                      <el-tag v-if="child.row.qcRequired === '1'" type="warning" size="small">需检</el-tag>
                      <el-tag v-else-if="child.row.qcRequired === '0'" type="success" size="small">免检</el-tag>
                      <span v-else>-</span>
                    </template>
                  </el-table-column>
                </el-table>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="收货单号" width="185" fixed="left">
            <template #default="scope">
              <el-link type="primary" @click="handleReceiptView(scope.row)">{{ scope.row.receiptNo }}</el-link>
            </template>
          </el-table-column>
          <el-table-column label="委外订单" width="180">
            <template #default="scope">{{ orderNo(scope.row.orderId) }}</template>
          </el-table-column>
          <el-table-column label="供应商" min-width="150" show-overflow-tooltip>
            <template #default="scope">{{ supplierName(scope.row.supplierId) }}</template>
          </el-table-column>
          <el-table-column label="收货仓" width="140" show-overflow-tooltip>
            <template #default="scope">{{ siteName(scope.row.warehouseId) }}</template>
          </el-table-column>
          <el-table-column label="收货日期" prop="receiptDate" width="110" align="center" />
          <el-table-column label="状态" width="90" align="center">
            <template #default="scope">
              <dict-tag :options="erp_os_receipt_status" :value="scope.row.receiptStatus" />
            </template>
          </el-table-column>
          <el-table-column label="确认人 / 时间" width="160" align="center">
            <template #default="scope">
              <div v-if="scope.row.confirmedBy">
                <div>{{ scope.row.confirmedBy }}</div>
                <small class="text-muted">{{ scope.row.confirmedTime || '-' }}</small>
              </div>
              <span v-else class="text-muted">-</span>
            </template>
          </el-table-column>
          <el-table-column label="操作" align="center" width="200" fixed="right" class-name="small-padding fixed-width">
            <template #default="scope">
              <el-button v-if="isDraft(scope.row)" link type="primary" icon="Edit" @click="handleReceiptUpdate(scope.row)" v-hasPermi="['outsource:receipt:edit']">
                修改
              </el-button>
              <el-button v-if="isDraft(scope.row)" link type="success" icon="Check" @click="handleReceiptConfirm(scope.row)" v-hasPermi="['outsource:receipt:confirm']">
                确认
              </el-button>
              <el-button v-if="isDraft(scope.row)" link type="danger" icon="Delete" @click="handleReceiptDelete(scope.row)" v-hasPermi="['outsource:receipt:remove']">
                删除
              </el-button>
              <span v-if="!isDraft(scope.row)" class="text-muted">已确认</span>
            </template>
          </el-table-column>
        </el-table>

        <pagination
          v-show="receiptTotal > 0"
          :total="receiptTotal"
          v-model:page="receiptQuery.pageNum"
          v-model:limit="receiptQuery.pageSize"
          @pagination="getReceiptList"
        />
      </el-tab-pane>

      <el-tab-pane label="质检记录" name="qc">
        <el-form :model="qcQuery" ref="qcQueryRef" :inline="true" label-width="80px">
          <el-form-item label="质检单号" prop="qcNo">
            <el-input v-model="qcQuery.qcNo" placeholder="质检单号" clearable style="width: 170px" @keyup.enter="handleQcQuery" />
          </el-form-item>
          <el-form-item label="委外订单" prop="orderId">
            <el-select v-model="qcQuery.orderId" placeholder="全部订单" clearable filterable style="width: 200px">
              <el-option
                v-for="item in orderOptions"
                :key="item.id"
                :label="`${item.orderNo} · ${item.supplierName || ''}`"
                :value="item.id!"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="质检结果" prop="qcResult">
            <el-select v-model="qcQuery.qcResult" placeholder="全部结果" clearable style="width: 130px">
              <el-option v-for="item in erp_os_qc_result" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item>
            <el-button type="primary" icon="Search" @click="handleQcQuery">搜索</el-button>
            <el-button icon="Refresh" @click="resetQcQuery">重置</el-button>
          </el-form-item>
        </el-form>

        <el-row :gutter="10" class="mb8">
          <el-col :span="24">
            <span class="text-muted">默认展示待检记录；点击「判定」录入合格/不良/报废，判定后库存统一放行。</span>
          </el-col>
        </el-row>

        <el-table v-loading="qcLoading" :data="qcList">
          <el-table-column label="质检单号" prop="qcNo" width="200" fixed="left" show-overflow-tooltip />
          <el-table-column label="委外订单" width="170">
            <template #default="scope">{{ orderNo(scope.row.orderId) }}</template>
          </el-table-column>
          <el-table-column label="物料" min-width="180" show-overflow-tooltip>
            <template #default="scope">{{ scope.row.materialCode }} {{ scope.row.materialName }}</template>
          </el-table-column>
          <el-table-column label="报检量" width="95" align="right">
            <template #default="scope">{{ fmtQty(scope.row.inspectionQty) }}</template>
          </el-table-column>
          <el-table-column label="合格 / 不良 / 报废" width="160" align="center">
            <template #default="scope">
              {{ fmtQty(scope.row.qualifiedQty) }} / {{ fmtQty(scope.row.rejectedQty) }} / {{ fmtQty(scope.row.scrapQty) }}
            </template>
          </el-table-column>
          <el-table-column label="结果" width="95" align="center">
            <template #default="scope">
              <dict-tag :options="erp_os_qc_result" :value="scope.row.qcResult" />
            </template>
          </el-table-column>
          <el-table-column label="责任方" width="90" align="center">
            <template #default="scope">
              <dict-tag v-if="scope.row.dutyParty" :options="erp_os_duty_party" :value="scope.row.dutyParty" />
              <span v-else class="text-muted">-</span>
            </template>
          </el-table-column>
          <el-table-column label="处置方式" width="95" align="center">
            <template #default="scope">
              <dict-tag v-if="scope.row.disposeMethod" :options="erp_os_dispose_method" :value="scope.row.disposeMethod" />
              <span v-else class="text-muted">-</span>
            </template>
          </el-table-column>
          <el-table-column label="判定人 / 时间" width="160" align="center">
            <template #default="scope">
              <div v-if="scope.row.inspectBy">
                <div>{{ scope.row.inspectBy }}</div>
                <small class="text-muted">{{ scope.row.inspectTime || '-' }}</small>
              </div>
              <span v-else class="text-muted">-</span>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="100" align="center" fixed="right">
            <template #default="scope">
              <el-button
                v-if="scope.row.qcResult === 'PENDING'"
                link
                type="primary"
                icon="EditPen"
                @click="handleJudge(scope.row)"
                v-hasPermi="['outsource:receipt:judge']"
              >
                判定
              </el-button>
              <el-button v-else link type="primary" icon="View" @click="handleJudge(scope.row)" v-hasPermi="['outsource:receipt:query']">
                查看
              </el-button>
            </template>
          </el-table-column>
        </el-table>

        <pagination
          v-show="qcTotal > 0"
          :total="qcTotal"
          v-model:page="qcQuery.pageNum"
          v-model:limit="qcQuery.pageSize"
          @pagination="getQcList"
        />
      </el-tab-pane>
    </el-tabs>

    <ReceiptFormDialog ref="receiptDialogRef" :order-options="receivableOrders" @success="handleReceiptSuccess" />
    <QcJudgeDrawer ref="qcDrawerRef" @success="handleQcSuccess" />
  </div>
</template>

<style scoped>
.mb8 {
  margin-bottom: 8px;
}
.text-muted {
  color: #909399;
  font-size: 12px;
}
.expand-wrap {
  padding: 8px 16px 8px 48px;
  background: #fafafa;
}
</style>
