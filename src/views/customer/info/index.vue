<script setup lang="ts" name="CustomerInfo">
/**
 * 客户列表页（工业紧凑风）
 *
 * - 默认表格展示主档核心字段（编码/全称/类型/分级/主要联系人/归属/账期/标签/状态）
 * - 点击「详细信息」才请求明细接口，在抽屉的选项卡中查看与维护子档案
 * - 「分配」统一维护归属销售员与公私海状态；留空即退回公海池
 * - 新增/修改复用 CustomerFormDialog，明细复用 CustomerDetailDrawer
 */
import type { Customer, CustomerQueryParams, OwnerOption } from '@/types/api/customer/info'
import { delCustomer, listCustomer, transferCustomer } from '@/api/customer/info'
import { dictLabel, dictTagType, formatMoney, loadOwnerOptions, ownerOptionLabel, tagStyle } from './shared'
import CustomerFormDialog from './CustomerFormDialog.vue'
import CustomerDetailDrawer from './CustomerDetailDrawer.vue'

const { proxy } = getCurrentInstance()

/** 查询下拉与列表标签共用的字典 */
const { erp_customer_type, erp_customer_level, erp_customer_pool, erp_customer_status, erp_customer_payment_term } = useDict(
  'erp_customer_type',
  'erp_customer_level',
  'erp_customer_pool',
  'erp_customer_status',
  'erp_customer_payment_term',
)

/* ========== 列表数据 ========== */
const list = ref<Customer[]>([])
const loading = ref(false)
const showSearch = ref(true)
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 20,
  customerCode: undefined,
  customerName: undefined,
  customerType: undefined,
  customerLevel: undefined,
  poolStatus: undefined,
  status: undefined,
} as CustomerQueryParams)

const formDialogRef = ref()
const detailDrawerRef = ref()

/** 查询列表 */
function getList() {
  loading.value = true
  listCustomer(query)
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

function handleUpdate(row: Customer) {
  formDialogRef.value.open(row)
}

/** 详细信息：打开明细抽屉（此时才请求明细接口） */
function handleDetail(row: Customer) {
  detailDrawerRef.value.open(row.id)
}

function handleDelete(row: Customer) {
  proxy.$modal
    .confirm(`是否确认删除客户「${row.customerName}」？联系人、地址、银行账户、负责人履历将一并清理。`)
    .then(() => {
      return delCustomer(row.id!)
    })
    .then(() => {
      proxy.$modal.msgSuccess('删除成功')
      getList()
    })
    .catch(() => {})
}

function handleExport() {
  proxy.download('customer/info/export', { ...query }, `customer_${Date.now()}.xlsx`)
}

/* ========== 分配 / 退回公海池 ========== */
const transferVisible = ref(false)
const transferSubmitting = ref(false)
const transferForm = ref<Customer>({})
const transferOwnerOptions = ref<OwnerOption[]>([])

function handleTransfer(row: Customer) {
  transferForm.value = {
    id: row.id,
    customerName: row.customerName,
    ownerUserId: row.ownerUserId,
    poolStatus: row.poolStatus,
  }
  transferVisible.value = true
  loadOwnerOptions().then((options) => {
    transferOwnerOptions.value = options
  })
}

/** 提交分配：无归属退回公海池；有归属时保留已成交状态，否则进入私海跟进中 */
function submitTransfer() {
  const ownerUserId = transferForm.value.ownerUserId || null
  const poolStatus = ownerUserId
    ? transferForm.value.poolStatus && transferForm.value.poolStatus !== '0'
      ? transferForm.value.poolStatus
      : '1'
    : '0'
  transferSubmitting.value = true
  transferCustomer({ id: transferForm.value.id, ownerUserId, poolStatus })
    .then(() => {
      proxy.$modal.msgSuccess(ownerUserId ? '分配成功' : '已退回公海池')
      transferVisible.value = false
      getList()
    })
    .finally(() => {
      transferSubmitting.value = false
    })
}

getList()
</script>

<template>
  <div class="erp-page">
    <!-- ==================== 页面标题条 ==================== -->
    <div class="erp-page-header">
      <div>
        <strong class="erp-page-title">客户主数据管理</strong>
        <span class="erp-page-sub">{{ total }} 条客户档案 · 供报价、销售订单、发货出库、财务对账复用</span>
      </div>
      <div class="erp-page-actions">
        <el-button type="primary" size="small" icon="Plus" @click="handleAdd" v-hasPermi="['customer:info:add']">新增客户</el-button>
        <el-button size="small" icon="Download" @click="handleExport" v-hasPermi="['customer:info:export']">导出</el-button>
        <el-button size="small" icon="Refresh" @click="getList">刷新</el-button>
      </div>
    </div>

    <!-- ==================== 查询条件 ==================== -->
    <el-card shadow="never" class="erp-card">
      <div class="filter-head">
        <el-form :model="query" ref="queryRef" :inline="true" v-show="showSearch" label-width="76px" size="small" class="filter-form">
          <el-form-item label="客户编码" prop="customerCode">
            <el-input v-model="query.customerCode" placeholder="请输入客户编码" clearable style="width: 150px" @keyup.enter="handleQuery" />
          </el-form-item>
          <el-form-item label="客户全称" prop="customerName">
            <el-input v-model="query.customerName" placeholder="请输入客户全称" clearable style="width: 190px" @keyup.enter="handleQuery" />
          </el-form-item>
          <el-form-item label="客户类型" prop="customerType">
            <el-select v-model="query.customerType" placeholder="全部" clearable style="width: 120px">
              <el-option v-for="item in erp_customer_type" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="客户分级" prop="customerLevel">
            <el-select v-model="query.customerLevel" placeholder="全部" clearable style="width: 100px">
              <el-option v-for="item in erp_customer_level" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="归属状态" prop="poolStatus">
            <el-select v-model="query.poolStatus" placeholder="全部" clearable style="width: 120px">
              <el-option v-for="item in erp_customer_pool" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="客户状态" prop="status">
            <el-select v-model="query.status" placeholder="全部" clearable style="width: 100px">
              <el-option v-for="item in erp_customer_status" :key="item.value" :label="item.label" :value="item.value" />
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
      <el-table v-loading="loading" :data="list" border size="small" @row-dblclick="handleDetail">
        <el-table-column label="客户编码" prop="customerCode" width="155">
          <template #default="scope">
            <span class="erp-code">{{ scope.row.customerCode }}</span>
          </template>
        </el-table-column>
        <el-table-column label="客户全称" prop="customerName" min-width="200" :show-overflow-tooltip="true" />
        <el-table-column label="简称" prop="shortName" width="100" :show-overflow-tooltip="true" />
        <el-table-column label="类型" width="105" align="center">
          <template #default="scope">
            <el-tag v-if="scope.row.customerType" :type="dictTagType(erp_customer_type, scope.row.customerType)" effect="plain" size="small">
              {{ dictLabel(erp_customer_type, scope.row.customerType) }}
            </el-tag>
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column label="分级" width="70" align="center">
          <template #default="scope">
            <el-tag v-if="scope.row.customerLevel" :type="dictTagType(erp_customer_level, scope.row.customerLevel)" effect="plain" size="small">
              {{ dictLabel(erp_customer_level, scope.row.customerLevel) }}
            </el-tag>
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column label="主要联系人" width="180">
          <template #default="scope">
            <span>{{ scope.row.defaultContactName || '-' }}</span>
            <span v-if="scope.row.defaultContactMobile" class="erp-mono sub-text">{{ scope.row.defaultContactMobile }}</span>
          </template>
        </el-table-column>
        <el-table-column label="归属销售员" width="100" align="center">
          <template #default="scope">{{ scope.row.ownerUserName || '-' }}</template>
        </el-table-column>
        <el-table-column label="归属状态" width="105" align="center">
          <template #default="scope">
            <el-tag v-if="scope.row.poolStatus" :type="dictTagType(erp_customer_pool, scope.row.poolStatus)" effect="plain" size="small">
              {{ dictLabel(erp_customer_pool, scope.row.poolStatus) }}
            </el-tag>
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column label="结算/账期" width="120" align="center">
          <template #default="scope">
            <span>{{ scope.row.currency || '-' }} / {{ dictLabel(erp_customer_payment_term, scope.row.paymentTerm) || '-' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="授信额度" width="120" align="right">
          <template #default="scope">{{ formatMoney(scope.row.creditLimit, scope.row.currency) }}</template>
        </el-table-column>
        <el-table-column label="标签" min-width="150">
          <template #default="scope">
            <template v-if="scope.row.tags && scope.row.tags.length">
              <el-tag v-for="tag in scope.row.tags" :key="tag.id" :style="tagStyle(tag)" effect="plain" size="small" class="tag-item">
                {{ tag.tagName }}
              </el-tag>
            </template>
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="75" align="center">
          <template #default="scope">
            <el-tag v-if="scope.row.status" :type="dictTagType(erp_customer_status, scope.row.status)" effect="plain" size="small">
              {{ dictLabel(erp_customer_status, scope.row.status) }}
            </el-tag>
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="215" fixed="right" align="center" class-name="small-padding fixed-width">
          <template #default="scope">
            <el-button link type="primary" size="small" @click="handleDetail(scope.row)" v-hasPermi="['customer:info:query']">详情/子档案</el-button>
            <el-button link type="primary" size="small" @click="handleUpdate(scope.row)" v-hasPermi="['customer:info:edit']">编辑</el-button>
            <el-button link type="primary" size="small" @click="handleTransfer(scope.row)" v-hasPermi="['customer:info:assign']">分配</el-button>
            <el-button link type="danger" size="small" @click="handleDelete(scope.row)" v-hasPermi="['customer:info:remove']">删除</el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="pagination-wrap">
        <pagination v-show="total > 0" :total="total" v-model:page="query.pageNum" v-model:limit="query.pageSize" @pagination="getList" />
      </div>
    </el-card>

    <!-- ==================== 新增/修改对话框 ==================== -->
    <CustomerFormDialog ref="formDialogRef" @success="getList" />

    <!-- ==================== 明细抽屉（5 个子档案 + 审计日志） ==================== -->
    <CustomerDetailDrawer ref="detailDrawerRef" @refresh="getList" />

    <!-- ==================== 分配 / 退回公海池 ==================== -->
    <el-dialog title="分配客户" v-model="transferVisible" width="480px" append-to-body destroy-on-close>
      <el-form label-width="100px" size="small">
        <el-form-item label="客户">
          <span>{{ transferForm.customerName || '-' }}</span>
        </el-form-item>
        <el-form-item label="归属销售员">
          <el-select v-model="transferForm.ownerUserId" placeholder="留空表示退回公海池" clearable filterable style="width: 100%">
            <el-option v-for="item in transferOwnerOptions" :key="item.userId" :label="ownerOptionLabel(item)" :value="item.userId!" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-alert type="info" :closable="false" show-icon title="留空保存即退回公海池；已成交客户的归属状态会保留。" />
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="dialog-footer">
          <el-button type="primary" size="small" :loading="transferSubmitting" @click="submitTransfer">确 定</el-button>
          <el-button size="small" @click="transferVisible = false">取 消</el-button>
        </div>
      </template>
    </el-dialog>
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
.tag-item {
  margin-right: 4px;
}
.pagination-wrap {
  display: flex;
  justify-content: flex-end;
  margin-top: 10px;
}
</style>
