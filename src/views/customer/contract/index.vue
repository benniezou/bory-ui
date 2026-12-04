<script setup lang="ts" name="CustomerContract">
/**
 * 客户销售合约列表页（工业紧凑风）
 *
 * - 草稿：可编辑、删除、激活；激活后销售订单即可引用合约行下单
 * - 生效中/已到期：可查看、终止；终止后不能再引用，历史订单占用保留
 * - 合约行占用 = 销售订单行实时聚合（排除作废订单），列表不存累计列
 * - 导入：一份 Excel 一张合约，按客户编码 + 物料料号匹配主档，失败返回逐行错误
 */
import type { CustomerContract, CustomerContractQueryParams } from '@/types/api/customer/contract'
import { activateContract, delContract, listContract, terminateContract } from '@/api/customer/contract'
import { dictLabel, dictTagType } from '../info/shared'
import ContractFormDialog from './ContractFormDialog.vue'
import ResultImportDialog from '@/components/ExcelImportDialog/ResultImportDialog.vue'

const { proxy } = getCurrentInstance()
const { erp_contract_status } = useDict('erp_contract_status')

/* ========== 列表数据 ========== */
const list = ref<CustomerContract[]>([])
const loading = ref(false)
const showSearch = ref(true)
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 20,
  systemCode: undefined,
  contractNo: undefined,
  customerName: undefined,
  contractStatus: undefined,
} as CustomerContractQueryParams)

const formDialogRef = ref()
const importDialogRef = ref()

/** 导入成功摘要字段 */
const importSummaryFields = [
  { label: '系统合约号', key: 'systemCode' },
  { label: '合同编号', key: 'contractNo' },
  { label: '明细行数', key: 'lineCount' },
]

/** 查询列表 */
function getList() {
  loading.value = true
  listContract(query)
    .then((res) => {
      list.value = res.rows
      total.value = res.total
    })
    .finally(() => {
      loading.value = false
    })
}

function handleQuery() {
  query.pageNum = 1
  getList()
}

function resetQuery() {
  proxy.resetForm('queryRef')
  handleQuery()
}

/* ========== 行操作 ========== */
function handleAdd() {
  formDialogRef.value.open()
}

/** 查看/编辑共用对话框：非草稿自动只读 */
function handleOpen(row: CustomerContract) {
  formDialogRef.value.open(row)
}

function handleActivate(row: CustomerContract) {
  proxy.$modal
    .confirm(`是否确认激活合约「${row.systemCode}」？激活后销售订单即可引用其行额度下单。`)
    .then(() => {
      return activateContract(row.id!)
    })
    .then(() => {
      proxy.$modal.msgSuccess('合约已激活')
      getList()
    })
    .catch(() => {})
}

function handleTerminate(row: CustomerContract) {
  proxy.$modal
    .confirm(`是否确认终止合约「${row.systemCode}」？终止后不能再引用下单，已占用额度保留在历史订单中。`)
    .then(() => {
      return terminateContract(row.id!)
    })
    .then(() => {
      proxy.$modal.msgSuccess('合约已终止')
      getList()
    })
    .catch(() => {})
}

function handleDelete(row: CustomerContract) {
  proxy.$modal
    .confirm(`是否确认删除草稿合约「${row.systemCode}」？明细行将一并清理。`)
    .then(() => {
      return delContract(row.id!)
    })
    .then(() => {
      proxy.$modal.msgSuccess('删除成功')
      getList()
    })
    .catch(() => {})
}

getList()
</script>

<template>
  <div class="erp-page">
    <!-- ==================== 页面标题条 ==================== -->
    <div class="erp-page-header">
      <div>
        <strong class="erp-page-title">客户销售合约</strong>
        <span class="erp-page-sub">{{ total }} 份合约 · 激活后销售订单行可引用约定额度与价格</span>
      </div>
      <div class="erp-page-actions">
        <el-button type="primary" size="small" icon="Plus" @click="handleAdd" v-hasPermi="['customer:contract:add']">新增合约</el-button>
        <el-button size="small" icon="Upload" @click="importDialogRef.open()" v-hasPermi="['customer:contract:import']">导入合约</el-button>
        <el-button size="small" icon="Refresh" @click="getList">刷新</el-button>
      </div>
    </div>

    <!-- ==================== 查询条件 ==================== -->
    <el-card shadow="never" class="erp-card">
      <div class="filter-head">
        <el-form :model="query" ref="queryRef" :inline="true" v-show="showSearch" label-width="84px" size="small" class="filter-form">
          <el-form-item label="系统合约号" prop="systemCode">
            <el-input v-model="query.systemCode" placeholder="请输入系统合约号" clearable style="width: 170px" @keyup.enter="handleQuery" />
          </el-form-item>
          <el-form-item label="合同编号" prop="contractNo">
            <el-input v-model="query.contractNo" placeholder="外部合同编号" clearable style="width: 150px" @keyup.enter="handleQuery" />
          </el-form-item>
          <el-form-item label="客户名称" prop="customerName">
            <el-input v-model="query.customerName" placeholder="请输入客户名称" clearable style="width: 190px" @keyup.enter="handleQuery" />
          </el-form-item>
          <el-form-item label="合约状态" prop="contractStatus">
            <el-select v-model="query.contractStatus" placeholder="全部" clearable style="width: 110px">
              <el-option v-for="item in erp_contract_status" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item>
            <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
            <el-button icon="Refresh" @click="resetQuery">重置</el-button>
          </el-form-item>
        </el-form>
        <right-toolbar v-model:showSearch="showSearch" @queryTable="getList"></right-toolbar>
      </div>
    </el-card>

    <!-- ==================== 列表 ==================== -->
    <el-card shadow="never" class="erp-card">
      <el-table v-loading="loading" :data="list" border size="small" @row-dblclick="handleOpen">
        <el-table-column label="系统合约号" prop="systemCode" width="175">
          <template #default="scope">
            <span class="erp-code">{{ scope.row.systemCode }}</span>
          </template>
        </el-table-column>
        <el-table-column label="合同编号" prop="contractNo" width="140" :show-overflow-tooltip="true">
          <template #default="scope">{{ scope.row.contractNo || '-' }}</template>
        </el-table-column>
        <el-table-column label="客户" min-width="200" :show-overflow-tooltip="true">
          <template #default="scope">
            <span>{{ scope.row.customerName || '-' }}</span>
            <span class="sub-text erp-mono">{{ scope.row.customerCode }}</span>
          </template>
        </el-table-column>
        <el-table-column label="签约销售员" width="105" align="center">
          <template #default="scope">{{ scope.row.salespersonName || '-' }}</template>
        </el-table-column>
        <el-table-column label="签约日期" width="105" align="center">
          <template #default="scope">{{ scope.row.signDate || '-' }}</template>
        </el-table-column>
        <el-table-column label="有效期" width="195" align="center">
          <template #default="scope">{{ scope.row.validFrom || '-' }} ~ {{ scope.row.validTo || '-' }}</template>
        </el-table-column>
        <el-table-column label="币种/税率" width="110" align="center">
          <template #default="scope">{{ scope.row.currency || '-' }} / {{ scope.row.taxRate ?? '-' }}%</template>
        </el-table-column>
        <el-table-column label="状态" width="90" align="center">
          <template #default="scope">
            <el-tag v-if="scope.row.contractStatus" :type="dictTagType(erp_contract_status, scope.row.contractStatus)" effect="plain" size="small">
              {{ dictLabel(erp_contract_status, scope.row.contractStatus) }}
            </el-tag>
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="235" fixed="right" align="center" class-name="small-padding fixed-width">
          <template #default="scope">
            <el-button link type="primary" size="small" @click="handleOpen(scope.row)" v-hasPermi="['customer:contract:query']">
              {{ scope.row.contractStatus === 'DRAFT' ? '编辑' : '查看' }}
            </el-button>
            <el-button
              v-if="scope.row.contractStatus === 'DRAFT'"
              link
              type="success"
              size="small"
              @click="handleActivate(scope.row)"
              v-hasPermi="['customer:contract:activate']"
            >激活</el-button>
            <el-button
              v-if="scope.row.contractStatus === 'ACTIVE' || scope.row.contractStatus === 'EXPIRED'"
              link
              type="warning"
              size="small"
              @click="handleTerminate(scope.row)"
              v-hasPermi="['customer:contract:terminate']"
            >终止</el-button>
            <el-button
              v-if="scope.row.contractStatus === 'DRAFT'"
              link
              type="danger"
              size="small"
              @click="handleDelete(scope.row)"
              v-hasPermi="['customer:contract:remove']"
            >删除</el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="pagination-wrap">
        <pagination v-show="total > 0" :total="total" v-model:page="query.pageNum" v-model:limit="query.pageSize" @pagination="getList" />
      </div>
    </el-card>

    <!-- ==================== 新增/编辑/查看对话框 ==================== -->
    <ContractFormDialog ref="formDialogRef" @success="getList" />
    <!-- 导入：一份 Excel 一张合约，整单原子，失败回显逐行错误并支持导出错误行报告 -->
    <ResultImportDialog
      ref="importDialogRef"
      title="客户合约导入"
      action="/customer/contract/importData"
      template-action="/customer/contract/importTemplate"
      template-file-name="customer_contract_import"
      hint="一份 Excel 只导入一张合约：合约头在首行填写，后续行仅填明细并继承表头；客户编码、物料料号、日期与单价/数量必须通过校验，同一合约内重复料号会被拦截。"
      :summary-fields="importSummaryFields"
      @success="getList"
    />
  </div>
</template>

<style scoped>
.erp-page {
  padding: 12px;
  min-height: calc(100vh - 84px);
  background: #f4f6f8;
}
.erp-page-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
  padding: 10px 14px;
  background: #fff;
  border: 1px solid #d8dee6;
}
.erp-page-title {
  font-size: 16px;
  color: #1e3a5f;
}
.erp-page-sub {
  margin-left: 10px;
  font-size: 12px;
  color: #6b7280;
}
.erp-card {
  margin-bottom: 12px;
  border: 1px solid #d8dee6;
  border-radius: 2px;
}
.erp-card :deep(.el-card__body) {
  padding: 10px 14px;
}
.filter-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
}
.filter-form :deep(.el-form-item) {
  margin-bottom: 8px;
}
.erp-code {
  font-family: Consolas, Monaco, monospace;
  font-weight: 600;
  color: #1e3a5f;
}
.erp-mono {
  font-family: Consolas, Monaco, monospace;
}
.sub-text {
  margin-left: 6px;
  font-size: 12px;
  color: #6b7280;
}
.pagination-wrap {
  display: flex;
  justify-content: flex-end;
  margin-top: 10px;
}
</style>
