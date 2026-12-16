<script setup lang="ts" name="AssetCapitalization">
/**
 * 待转固池
 *
 * - 采购收货的资产类合格行自动入池，转固按数量拆成 N 张资产卡
 * - 状态卡用 4 次 pageSize=1 的查询读 total（后端没有独立统计端点）
 * - 可转固量 = qualifiedQty - capitalizedQty，前端只做展示，服务端二次校验
 */
import { ElMessageBox } from 'element-plus'
import type { AssetCapitalization, AssetCapitalizationQuery } from '@/types/api/gad/asset/base/capitalization'
import { discardCapitalization, listCapitalization } from '@/api/gad/asset/base/capitalization'
import CapitalizationConfirmDialog from './components/CapitalizationConfirmDialog.vue'

const { proxy } = getCurrentInstance()
const { erp_asset_capital_status } = useDict('erp_asset_capital_status')

const loading = ref(false)
const showSearch = ref(true)
const list = ref<AssetCapitalization[]>([])
const total = ref(0)
const dateRange = ref<string[]>([])
const confirmDialogRef = ref()

const counts = reactive<Record<string, number>>({
  PENDING: 0,
  PARTIAL: 0,
  CONFIRMED: 0,
  DISCARDED: 0,
})

const statCards = computed(() => [
  { label: '待转固', value: String(counts.PENDING ?? 0), cls: 'is-warning' },
  { label: '部分转固', value: String(counts.PARTIAL ?? 0), cls: 'is-primary' },
  { label: '已转固', value: String(counts.CONFIRMED ?? 0), cls: 'is-success' },
  { label: '已放弃', value: String(counts.DISCARDED ?? 0), cls: 'is-info' },
])

const query = reactive<AssetCapitalizationQuery>({
  pageNum: 1,
  pageSize: 10,
  capitalStatus: undefined,
  receiptNo: undefined,
  materialCode: undefined,
  materialName: undefined,
  supplierName: undefined,
})

function money(value?: number): string {
  return Number(value ?? 0).toFixed(2)
}

function remainQty(row: AssetCapitalization): number {
  return Number(row.qualifiedQty ?? 0) - Number(row.capitalizedQty ?? 0)
}

function canConfirm(row: AssetCapitalization): boolean {
  return (row.capitalStatus === 'PENDING' || row.capitalStatus === 'PARTIAL') && remainQty(row) > 0
}

/** 放弃只允许未转过固的行（后端对 capitalizedQty > 0 一律拒绝） */
function canDiscard(row: AssetCapitalization): boolean {
  return row.capitalStatus === 'PENDING' && Number(row.capitalizedQty ?? 0) === 0
}

function getList() {
  loading.value = true
  listCapitalization(proxy?.addDateRange({ ...query }, dateRange.value))
    .then((res) => {
      list.value = res.rows || []
      total.value = res.total || 0
    })
    .finally(() => {
      loading.value = false
    })
}

function loadCounts() {
  const statuses = ['PENDING', 'PARTIAL', 'CONFIRMED', 'DISCARDED']
  statuses.forEach((status: string) => {
    listCapitalization({ pageNum: 1, pageSize: 1, capitalStatus: status }).then((res) => {
      counts[status] = res.total || 0
    })
  })
}

function refreshAll() {
  getList()
  loadCounts()
}

function handleQuery() {
  query.pageNum = 1
  getList()
}

function resetQuery() {
  dateRange.value = []
  proxy?.resetForm('queryRef')
  handleQuery()
}

function handleConfirm(row: AssetCapitalization) {
  // 大类缺失时后端建卡阶段必拒，提前给出可自救的提示
  if (!row.assetCategory) {
    proxy?.$modal.msgWarning('该行缺少资产大类，请先在采购订单行补资产标识')
    return
  }
  confirmDialogRef.value.open(row)
}

function handleDiscard(row: AssetCapitalization) {
  ElMessageBox.prompt(
    `放弃后该行剩余 ${remainQty(row)} 台不再转固，且不可恢复。请输入放弃原因`,
    `放弃转固 - ${row.capitalizationNo || row.materialName || ''}`,
    {
      inputType: 'textarea',
      inputPlaceholder: '如：验收不合格已退货',
      inputValidator: (value: string) => (value && value.trim() ? true : '放弃原因不能为空'),
    },
  )
    .then(({ value }: { value: string }) =>
      discardCapitalization(row.id!, value.trim()).then(() => {
        proxy?.$modal.msgSuccess('已放弃转固')
        refreshAll()
      }),
    )
    .catch(() => {})
}

refreshAll()
</script>

<template>
  <div class="app-container">
    <el-row :gutter="12" class="stat-row">
      <el-col v-for="card in statCards" :key="card.label" :span="6">
        <el-card shadow="hover" class="stat-card">
          <div class="stat-label">{{ card.label }}</div>
          <div class="stat-value" :class="card.cls">{{ card.value }}</div>
        </el-card>
      </el-col>
    </el-row>

    <el-form v-show="showSearch" ref="queryRef" :model="query" :inline="true" label-width="82px">
      <el-form-item label="收货单号" prop="receiptNo">
        <el-input v-model="query.receiptNo" placeholder="请输入收货单号" clearable style="width: 180px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="物料编码" prop="materialCode">
        <el-input v-model="query.materialCode" placeholder="请输入物料编码" clearable style="width: 170px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="物料名称" prop="materialName">
        <el-input v-model="query.materialName" placeholder="请输入物料名称" clearable style="width: 170px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="供应商" prop="supplierName">
        <el-input v-model="query.supplierName" placeholder="请输入供应商名称" clearable style="width: 170px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="状态" prop="capitalStatus">
        <el-select v-model="query.capitalStatus" placeholder="全部状态" clearable style="width: 130px">
          <el-option v-for="item in erp_asset_capital_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="验收日期">
        <el-date-picker
          v-model="dateRange"
          type="daterange"
          value-format="YYYY-MM-DD"
          range-separator="-"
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
      <right-toolbar v-model:showSearch="showSearch" @queryTable="refreshAll"></right-toolbar>
    </el-row>

    <el-table v-loading="loading" :data="list">
      <el-table-column label="单号" prop="capitalizationNo" width="170" />
      <el-table-column label="收货单号" prop="receiptNo" width="170" />
      <el-table-column label="供应商" prop="supplierName" min-width="160" show-overflow-tooltip />
      <el-table-column label="物料编码" prop="materialCode" width="140" />
      <el-table-column label="物料名称" prop="materialName" min-width="150" show-overflow-tooltip />
      <el-table-column label="规格型号" prop="specModel" width="130" show-overflow-tooltip />
      <el-table-column label="可转固量" width="100" align="right">
        <template #default="scope">{{ remainQty(scope.row) }}</template>
      </el-table-column>
      <el-table-column label="已转固量" prop="capitalizedQty" width="100" align="right" />
      <el-table-column label="单价" width="110" align="right">
        <template #default="scope">{{ money(scope.row.unitPrice) }}</template>
      </el-table-column>
      <el-table-column label="验收日期" prop="receiptDate" width="110" align="center" />
      <el-table-column label="状态" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="erp_asset_capital_status" :value="scope.row.capitalStatus" />
        </template>
      </el-table-column>
      <el-table-column label="操作" align="center" width="150" fixed="right" class-name="small-padding fixed-width">
        <template #default="scope">
          <el-button
            v-if="canConfirm(scope.row)"
            link
            type="primary"
            icon="CircleCheck"
            @click="handleConfirm(scope.row)"
            v-hasPermi="['asset:capitalization:confirm']"
          >
            转固
          </el-button>
          <el-button
            v-if="canDiscard(scope.row)"
            link
            type="danger"
            icon="CircleClose"
            @click="handleDiscard(scope.row)"
            v-hasPermi="['asset:capitalization:discard']"
          >
            放弃
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination
      v-show="total > 0"
      :total="total"
      v-model:page="query.pageNum"
      v-model:limit="query.pageSize"
      @pagination="getList"
    />

    <CapitalizationConfirmDialog ref="confirmDialogRef" @success="refreshAll" />
  </div>
</template>

<style scoped>
.stat-row {
  margin-bottom: 12px;
}
.stat-card {
  text-align: center;
}
.stat-card :deep(.el-card__body) {
  padding: 14px 16px;
}
.stat-label {
  color: #909399;
  font-size: 13px;
}
.stat-value {
  margin-top: 6px;
  font-size: 24px;
  font-weight: 600;
  line-height: 1.2;
}
.stat-value.is-primary {
  color: #409eff;
}
.stat-value.is-success {
  color: #67c23a;
}
.stat-value.is-warning {
  color: #e6a23c;
}
.stat-value.is-info {
  color: #606266;
}
</style>
