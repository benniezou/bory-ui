<script setup lang="ts" name="PurchaseAgreement">
/**
 * 厂商合约列表页
 *
 * - 合约号/状态由服务端维护，列表只做查询与状态流转入口
 * - 状态机：草稿 → 待审核 → 已批准 → 生效中 ↔ 已暂停 → 已终止
 * - 供货能力、阶梯价、分配策略从「供货与报价」抽屉维护，选商对比页可直接消费
 */
import type { Supplier } from '@/types/api/erp/supplier/info'
import type { Agreement, AgreementQueryParams } from '@/types/api/erp/purchase/sourcing/agreement'
import {
  changeAgreementStatus,
  delAgreement,
  getAgreement,
  listAgreement,
} from '@/api/erp/purchase/sourcing/agreement'
import { listPurchaseSupplierOptions } from '@/api/erp/purchase/sourcing/option'
import AgreementFormDrawer from './AgreementFormDrawer.vue'
import SupplyPanel from './SupplyPanel.vue'

const { proxy } = getCurrentInstance()
const { erp_agreement_type, erp_agreement_status, erp_agreement_change_type } = useDict(
  'erp_agreement_type',
  'erp_agreement_status',
  'erp_agreement_change_type',
)

const list = ref<Agreement[]>([])
const supplierOptions = ref<Supplier[]>([])
const loading = ref(false)
const showSearch = ref(true)
const total = ref(0)
const detailVisible = ref(false)
const detail = ref<Agreement>({})

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  agreementNo: undefined,
  agreementName: undefined,
  supplierId: undefined,
  agreementType: undefined,
  status: undefined,
} as AgreementQueryParams)

const formDrawerRef = ref()
const supplyPanelRef = ref()

function getList() {
  loading.value = true
  listAgreement(query)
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

function handleAdd() {
  formDrawerRef.value.open()
}

function handleUpdate(row: Agreement) {
  formDrawerRef.value.open(row)
}

function handleDetail(row: Agreement) {
  getAgreement(row.id!).then((res) => {
    detail.value = res.data || {}
    detailVisible.value = true
  })
}

function handleSupply() {
  supplyPanelRef.value.open()
}

/** 状态流转：按钮文案与 action 一一对应，后端做相邻状态校验 */
function handleAction(row: Agreement, action: string, label: string, tip: string) {
  proxy.$modal
    .confirm(`是否确认${label}合约「${row.agreementNo}」？${tip}`)
    .then(() => changeAgreementStatus(row.id!, action))
    .then(() => {
      proxy.$modal.msgSuccess(`${label}成功`)
      getList()
    })
    .catch(() => {})
}

function handleDelete(row: Agreement) {
  proxy.$modal
    .confirm(`是否确认删除草稿合约「${row.agreementNo}」？其物料范围将一并删除。`)
    .then(() => delAgreement(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('删除成功')
      getList()
    })
    .catch(() => {})
}

function tagType(status?: string): 'success' | 'info' | 'warning' | 'danger' | 'primary' {
  switch (status) {
    case 'ACTIVE':
      return 'success'
    case 'APPROVED':
      return 'primary'
    case 'PENDING_APPROVAL':
    case 'PAUSED':
      return 'warning'
    case 'TERMINATED':
    case 'EXPIRED':
      return 'danger'
    default:
      return 'info'
  }
}

listPurchaseSupplierOptions().then((res) => (supplierOptions.value = res.data || []))
getList()
</script>

<template>
  <div class="app-container">
    <el-form ref="queryRef" :model="query" v-show="showSearch" label-width="82px">
      <el-row :gutter="16">
        <el-col :span="6">
          <el-form-item label="合约编号" prop="agreementNo">
            <el-input
              v-model="query.agreementNo"
              placeholder="请输入合约编号"
              clearable
              @keyup.enter="handleQuery"
            />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="合约名称" prop="agreementName">
            <el-input
              v-model="query.agreementName"
              placeholder="请输入合约名称"
              clearable
              @keyup.enter="handleQuery"
            />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="供应商" prop="supplierId">
            <el-select v-model="query.supplierId" placeholder="全部" clearable filterable style="width: 100%">
              <el-option
                v-for="supplier in supplierOptions"
                :key="supplier.id"
                :label="supplier.supplierName"
                :value="supplier.id!"
              />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="合约类型" prop="agreementType">
            <el-select v-model="query.agreementType" placeholder="全部" clearable style="width: 100%">
              <el-option
                v-for="dict in erp_agreement_type"
                :key="dict.value"
                :label="dict.label"
                :value="dict.value"
              />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="合约状态" prop="status">
            <el-select v-model="query.status" placeholder="全部" clearable style="width: 100%">
              <el-option
                v-for="dict in erp_agreement_status"
                :key="dict.value"
                :label="dict.label"
                :value="dict.value"
              />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="18" class="query-actions">
          <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
          <el-button icon="Refresh" @click="resetQuery">重置</el-button>
        </el-col>
      </el-row>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button v-hasPermi="['purchase:agreement:add']" type="primary" plain icon="Plus" @click="handleAdd">
          新增合约
        </el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button v-hasPermi="['purchase:supply:list']" type="warning" plain icon="Goods" @click="handleSupply">
          供货与报价
        </el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList" />
    </el-row>

    <el-table v-loading="loading" :data="list" border>
      <el-table-column label="合约编号" prop="agreementNo" width="150" />
      <el-table-column label="合约名称" prop="agreementName" min-width="200" show-overflow-tooltip />
      <el-table-column label="供应商" prop="supplierName" min-width="180" show-overflow-tooltip />
      <el-table-column label="类型" width="100" align="center">
        <template #default="{ row }">
          <dict-tag :options="erp_agreement_type" :value="row.agreementType" />
        </template>
      </el-table-column>
      <el-table-column label="有效期" width="200" align="center">
        <template #default="{ row }">{{ row.effectiveDate }} ~ {{ row.expiryDate }}</template>
      </el-table-column>
      <el-table-column label="税率" prop="taxRate" width="80" align="center" />
      <el-table-column label="物料数" prop="itemCount" width="80" align="center" />
      <el-table-column label="状态" width="100" align="center">
        <template #default="{ row }">
          <el-tag :type="tagType(row.status)">
            {{ erp_agreement_status.find((dict: any) => dict.value === row.status)?.label || row.status }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="创建时间" prop="gmtCreate" width="160" align="center" />
      <el-table-column label="操作" width="260" fixed="right" align="center">
        <template #default="{ row }">
          <el-button link type="primary" @click="handleDetail(row)">详情</el-button>
          <el-button
            v-if="['DRAFT', 'PENDING_APPROVAL'].includes(row.status)"
            v-hasPermi="['purchase:agreement:edit']"
            link
            type="primary"
            @click="handleUpdate(row)"
          >
            修改
          </el-button>
          <el-button
            v-if="row.status === 'DRAFT'"
            v-hasPermi="['purchase:agreement:audit']"
            link
            type="warning"
            @click="handleAction(row, 'submit', '提交审批', '')"
          >
            提交
          </el-button>
          <el-button
            v-if="row.status === 'PENDING_APPROVAL'"
            v-hasPermi="['purchase:agreement:audit']"
            link
            type="success"
            @click="handleAction(row, 'approve', '批准', '')"
          >
            批准
          </el-button>
          <el-button
            v-if="row.status === 'PENDING_APPROVAL'"
            v-hasPermi="['purchase:agreement:audit']"
            link
            type="info"
            @click="handleAction(row, 'reject', '驳回', '')"
          >
            驳回
          </el-button>
          <el-button
            v-if="row.status === 'APPROVED'"
            v-hasPermi="['purchase:agreement:audit']"
            link
            type="success"
            @click="handleAction(row, 'activate', '生效', '生效后其协议价才能被选商采用。')"
          >
            生效
          </el-button>
          <el-button
            v-if="row.status === 'ACTIVE'"
            v-hasPermi="['purchase:agreement:audit']"
            link
            type="warning"
            @click="handleAction(row, 'pause', '暂停', '暂停后协议价不再参与选商。')"
          >
            暂停
          </el-button>
          <el-button
            v-if="row.status === 'PAUSED'"
            v-hasPermi="['purchase:agreement:audit']"
            link
            type="success"
            @click="handleAction(row, 'resume', '恢复', '')"
          >
            恢复
          </el-button>
          <el-button
            v-if="row.status === 'DRAFT'"
            v-hasPermi="['purchase:agreement:remove']"
            link
            type="danger"
            @click="handleDelete(row)"
          >
            删除
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination
      v-show="total > 0"
      v-model:page="query.pageNum"
      v-model:limit="query.pageSize"
      :total="total"
      @pagination="getList"
    />

    <AgreementFormDrawer ref="formDrawerRef" @success="getList" />
    <SupplyPanel ref="supplyPanelRef" @success="getList" />

    <el-drawer v-model="detailVisible" :title="`合约详情 ${detail.agreementNo || ''}`" size="58%" append-to-body>
      <el-descriptions :column="2" border>
        <el-descriptions-item label="合约编号">{{ detail.agreementNo }}</el-descriptions-item>
        <el-descriptions-item label="合约名称">{{ detail.agreementName }}</el-descriptions-item>
        <el-descriptions-item label="供应商">
          {{ detail.supplierCode }} {{ detail.supplierName }}
        </el-descriptions-item>
        <el-descriptions-item label="商务合同号">{{ detail.externalContractNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="有效期">
          {{ detail.effectiveDate }} ~ {{ detail.expiryDate }}
        </el-descriptions-item>
        <el-descriptions-item label="状态">
          {{ erp_agreement_status.find((dict: any) => dict.value === detail.status)?.label || detail.status }}
        </el-descriptions-item>
        <el-descriptions-item label="付款条件">{{ detail.paymentTerms || '-' }}</el-descriptions-item>
        <el-descriptions-item label="默认税率">{{ detail.taxRate }}%</el-descriptions-item>
        <el-descriptions-item label="备注" :span="2">{{ detail.remark || '-' }}</el-descriptions-item>
      </el-descriptions>

      <el-divider content-position="left">覆盖物料（{{ detail.items?.length || 0 }}）</el-divider>
      <el-table :data="detail.items" size="small" border>
        <el-table-column label="料号" prop="materialCode" width="130" />
        <el-table-column label="品名" prop="materialName" min-width="160" show-overflow-tooltip />
        <el-table-column label="规格" prop="specModel" min-width="120" show-overflow-tooltip />
        <el-table-column label="状态" width="80" align="center">
          <template #default="{ row }">
            <el-tag :type="row.itemStatus === 'ACTIVE' ? 'success' : 'info'" size="small">
              {{ row.itemStatus === 'ACTIVE' ? '生效' : '停用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="纳入日期" prop="effectiveDate" width="110" align="center" />
        <el-table-column label="退出日期" prop="expiryDate" width="110" align="center" />
      </el-table>

      <el-divider content-position="left">变更记录（{{ detail.changes?.length || 0 }}）</el-divider>
      <el-table :data="detail.changes" size="small" border>
        <el-table-column label="变更单号" prop="changeNo" width="150" />
        <el-table-column label="类型" width="110" align="center">
          <template #default="{ row }">
            <dict-tag :options="erp_agreement_change_type" :value="row.changeType" />
          </template>
        </el-table-column>
        <el-table-column label="变更内容" min-width="200" show-overflow-tooltip>
          <template #default="{ row }">{{ row.changeReason || `${row.beforeData} → ${row.afterData}` }}</template>
        </el-table-column>
        <el-table-column label="状态" prop="status" width="110" align="center" />
        <el-table-column label="时间" prop="gmtCreate" width="160" align="center" />
      </el-table>
    </el-drawer>
  </div>
</template>

<style scoped>
.query-actions {
  display: flex;
  align-items: flex-start;
  justify-content: flex-end;
}
</style>
