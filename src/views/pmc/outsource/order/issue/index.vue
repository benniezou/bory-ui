<script setup lang="ts" name="OutsourceIssue">
/**
 * 委外发料单列表
 *
 * - 草稿可编辑/删除/确认；确认后扣减本厂仓库存并写外协仓台账，行不可编辑
 * - 列表实体无订单号/供应商名快照，用订单与供应商选项在前端关联展示
 * - 行展开懒加载 getIssue 明细，确认前据此展示数量与预估成本合计
 */
import type { OsOrder } from '@/types/api/pmc/outsource/order/order'
import type { OsMaterialIssue, OsMaterialIssueDetail } from '@/types/api/pmc/outsource/order/issue'
import type { Supplier } from '@/types/api/erp/supplier/info'
import type { SiteNode } from '@/types/api/gad/site'
import { confirmIssue, delIssue, getIssue, listIssue } from '@/api/pmc/outsource/order/issue'
import { listOrder } from '@/api/pmc/outsource/order/order'
import { listSupplierOptions } from '@/api/erp/supplier/info'
import { getSiteTree } from '@/api/gad/site'
import IssueFormDialog from './components/IssueFormDialog.vue'

const { proxy } = getCurrentInstance()
const { erp_os_issue_status } = useDict('erp_os_issue_status')

const list = ref<OsMaterialIssue[]>([])
const loading = ref(false)
const showSearch = ref(true)
const total = ref(0)
const dateRange = ref<[string, string] | null>(null)
const orderOptions = ref<OsOrder[]>([])
const supplierOptions = ref<Supplier[]>([])
const siteNameMap = ref<Record<string, string>>({})
const expandDetails = reactive<Record<string, OsMaterialIssueDetail[]>>({})
const issueDialogRef = ref()
const tableRef = ref()

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  issueNo: undefined as string | undefined,
  orderId: undefined as string | undefined,
  issueStatus: undefined as string | undefined,
})

/** 新增发料可选订单：已审核/执行中 */
const issuableOrders = computed(() =>
  orderOptions.value.filter(
    (item: OsOrder) => item.orderStatus === 'APPROVED' || item.orderStatus === 'IN_PROGRESS',
  ),
)

function buildQuery(): Record<string, any> {
  const params: Record<string, any> = {
    pageNum: query.pageNum,
    pageSize: query.pageSize,
    issueNo: query.issueNo,
    orderId: query.orderId,
    issueStatus: query.issueStatus,
  }
  if (dateRange.value && dateRange.value.length === 2) {
    params.params = { beginTime: dateRange.value[0], endTime: dateRange.value[1] }
  }
  return params
}

function getList() {
  loading.value = true
  listIssue(buildQuery())
    .then((res) => {
      list.value = res.rows
      total.value = res.total
    })
    .finally(() => {
      loading.value = false
    })
}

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

function fmtMoney(value?: number | string): string {
  if (value === null || value === undefined || value === '') return '0.00'
  return Number(value).toFixed(2)
}

function isDraft(row: OsMaterialIssue): boolean {
  return row.issueStatus === 'DRAFT'
}

/** 展开行懒加载明细 */
function handleExpandChange(row: OsMaterialIssue, expandedRows: OsMaterialIssue[]) {
  const expanded = expandedRows.some((item: OsMaterialIssue) => item.id === row.id)
  if (!expanded || !row.id || expandDetails[row.id]) return
  getIssue(row.id).then((res) => {
    expandDetails[row.id!] = res.data?.details || []
  })
}

function handleView(row: OsMaterialIssue) {
  if (!tableRef.value || !row.id) return
  tableRef.value.toggleRowExpansion(row, !expandDetails[row.id])
}

function handleQuery() {
  query.pageNum = 1
  getList()
}

function resetQuery() {
  proxy.resetForm('queryRef')
  dateRange.value = null
  handleQuery()
}

function handleAdd() {
  issueDialogRef.value.open()
}

/** 新增/编辑成功：先收起展开行再清缓存刷新（row-key 会保留展开态，否则空明细无法重建） */
function handleSuccess() {
  list.value.forEach((row: OsMaterialIssue) => {
    if (row.id) tableRef.value?.toggleRowExpansion(row, false)
  })
  Object.keys(expandDetails).forEach((key: string) => delete expandDetails[key])
  getList()
}

function handleUpdate(row: OsMaterialIssue) {
  issueDialogRef.value.open(row.id)
}

function handleDelete(row: OsMaterialIssue) {
  proxy.$modal
    .confirm(`是否删除发料单「${row.issueNo}」？`)
    .then(() => delIssue(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('删除成功')
      getList()
    })
    .catch(() => {})
}

/** 确认前汇总行数/数量/预估成本（明细取服务端快照） */
function handleConfirm(row: OsMaterialIssue) {
  if (!row.id) return
  getIssue(row.id)
    .then((res) => {
      const details = res.data?.details || []
      const qty = details.reduce((sum: number, item: OsMaterialIssueDetail) => sum + Number(item.qty || 0), 0)
      const cost = details.reduce(
        (sum: number, item: OsMaterialIssueDetail) => sum + Number(item.qty || 0) * Number(item.unitCost || 0),
        0,
      )
      // 草稿阶段明细 unitCost 尚未回填（确认时才按库存成本写账），全 0 时不展示误导性 0.00
      const hasCost = details.some((item: OsMaterialIssueDetail) => Number(item.unitCost || 0) > 0)
      const costText = hasCost ? `预估成本 ${fmtMoney(cost)}` : '单位成本将在确认时按库存实际成本回填'
      proxy.$modal
        .confirm(
          `发料单「${row.issueNo}」共 ${details.length} 行，合计数量 ${fmtQty(qty)}，${costText}。` +
            '确认后将扣减本厂仓库存并写入外协仓台账，且单据不可修改。是否确认？',
        )
        .then(() => confirmIssue(row.id!))
        .then(() => {
          proxy.$modal.msgSuccess('发料已确认')
          // 确认后行仍在列表，复用 handleSuccess 收起展开态并刷新，避免空明细死状态
          handleSuccess()
        })
        .catch(() => {})
    })
    .catch(() => {})
}

loadOptions()
getList()
</script>

<template>
  <div class="app-container">
    <el-form :model="query" ref="queryRef" :inline="true" v-show="showSearch" label-width="80px">
      <el-form-item label="发料单号" prop="issueNo">
        <el-input v-model="query.issueNo" placeholder="发料单号" clearable style="width: 170px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="委外订单" prop="orderId">
        <el-select v-model="query.orderId" placeholder="全部订单" clearable filterable style="width: 200px">
          <el-option
            v-for="item in orderOptions"
            :key="item.id"
            :label="`${item.orderNo} · ${item.supplierName || ''}`"
            :value="item.id!"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="状态" prop="issueStatus">
        <el-select v-model="query.issueStatus" placeholder="全部状态" clearable style="width: 120px">
          <el-option v-for="item in erp_os_issue_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="发料日期">
        <el-date-picker
          v-model="dateRange"
          type="daterange"
          value-format="YYYY-MM-DD"
          start-placeholder="开始日期"
          end-placeholder="结束日期"
          style="width: 240px"
        />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Plus" @click="handleAdd" v-hasPermi="['outsource:issue:add']">新增</el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList"></right-toolbar>
    </el-row>

    <el-table ref="tableRef" v-loading="loading" :data="list" row-key="id" @expand-change="handleExpandChange">
      <el-table-column type="expand">
        <template #default="scope">
          <div class="expand-wrap">
            <el-table :data="expandDetails[scope.row.id] || []" size="small" border>
              <el-table-column label="物料编码" prop="materialCode" width="140" />
              <el-table-column label="物料名称" prop="materialName" min-width="140" show-overflow-tooltip />
              <el-table-column label="规格型号" prop="specModel" width="120" show-overflow-tooltip />
              <el-table-column label="批次号" width="120">
                <template #default="child">{{ child.row.lotNo || '-' }}</template>
              </el-table-column>
              <el-table-column label="库区" width="130">
                <template #default="child">{{ siteName(child.row.zoneSiteId) }}</template>
              </el-table-column>
              <el-table-column label="库位" width="130">
                <template #default="child">{{ siteName(child.row.locationSiteId) }}</template>
              </el-table-column>
              <el-table-column label="发料数量" width="110" align="right">
                <template #default="child">{{ fmtQty(child.row.qty) }}</template>
              </el-table-column>
              <el-table-column label="单位成本" width="100" align="right">
                <template #default="child">{{ fmtMoney(child.row.unitCost) }}</template>
              </el-table-column>
              <el-table-column label="金额" width="110" align="right">
                <template #default="child">{{ fmtMoney(Number(child.row.qty || 0) * Number(child.row.unitCost || 0)) }}</template>
              </el-table-column>
            </el-table>
          </div>
        </template>
      </el-table-column>
      <el-table-column label="发料单号" width="185" fixed="left">
        <template #default="scope">
          <el-link type="primary" @click="handleView(scope.row)">{{ scope.row.issueNo }}</el-link>
        </template>
      </el-table-column>
      <el-table-column label="委外订单" width="180">
        <template #default="scope">{{ orderNo(scope.row.orderId) }}</template>
      </el-table-column>
      <el-table-column label="供应商" min-width="150" show-overflow-tooltip>
        <template #default="scope">{{ supplierName(scope.row.supplierId) }}</template>
      </el-table-column>
      <el-table-column label="发料仓" width="140" show-overflow-tooltip>
        <template #default="scope">{{ siteName(scope.row.outWarehouseId) }}</template>
      </el-table-column>
      <el-table-column label="发料日期" prop="issueDate" width="110" align="center" />
      <el-table-column label="状态" width="90" align="center">
        <template #default="scope">
          <dict-tag :options="erp_os_issue_status" :value="scope.row.issueStatus" />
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
          <el-button v-if="isDraft(scope.row)" link type="primary" icon="Edit" @click="handleUpdate(scope.row)" v-hasPermi="['outsource:issue:edit']">
            修改
          </el-button>
          <el-button v-if="isDraft(scope.row)" link type="success" icon="Check" @click="handleConfirm(scope.row)" v-hasPermi="['outsource:issue:confirm']">
            确认
          </el-button>
          <el-button v-if="isDraft(scope.row)" link type="danger" icon="Delete" @click="handleDelete(scope.row)" v-hasPermi="['outsource:issue:remove']">
            删除
          </el-button>
          <span v-if="!isDraft(scope.row)" class="text-muted">已确认</span>
        </template>
      </el-table-column>
    </el-table>

    <pagination v-show="total > 0" :total="total" v-model:page="query.pageNum" v-model:limit="query.pageSize" @pagination="getList" />

    <IssueFormDialog ref="issueDialogRef" :order-options="issuableOrders" @success="handleSuccess" />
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
