<script setup lang="ts" name="AssetDepreciation">
/**
 * 资产折旧计提
 *
 * - 按期间（YYYY-MM）执行月度计提，同期间幂等（服务端账期闸门 + 生成列唯一键）
 * - 试算纯读：结果抽屉可直接确认执行，与手工执行走同一条 runDepreciation
 * - 冲销只对 POSTED 的正常批次开放；冲销批本身不可再冲销
 */
import { ElMessage } from 'element-plus'
import type { AssetDepreciation, AssetDepreciationQuery } from '@/types/api/gad/asset/base/depreciation'
import { listDepreciation, runDepreciation } from '@/api/gad/asset/base/depreciation'
import DepreciationDetailDrawer from './components/DepreciationDetailDrawer.vue'
import DepreciationPreviewDrawer from './components/DepreciationPreviewDrawer.vue'
import DepreciationReverseDialog from './components/DepreciationReverseDialog.vue'

const { proxy } = getCurrentInstance()
const { erp_asset_depreciation_status, erp_asset_depreciation_batch_type } = useDict(
  'erp_asset_depreciation_status',
  'erp_asset_depreciation_batch_type',
)

const loading = ref(false)
const showSearch = ref(true)
const list = ref<AssetDepreciation[]>([])
const total = ref(0)
const runVisible = ref(false)
const running = ref(false)
const runPeriod = ref<string>()
const detailDrawerRef = ref()
const previewDrawerRef = ref()
const reverseDialogRef = ref()

const query = reactive<AssetDepreciationQuery>({
  pageNum: 1,
  pageSize: 10,
  batchNo: undefined,
  periodMonth: undefined,
  batchStatus: undefined,
})

function money(value?: number): string {
  return Number(value ?? 0).toFixed(2)
}

function getList() {
  loading.value = true
  listDepreciation(query)
    .then((res) => {
      list.value = res.rows || []
      total.value = res.total || 0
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
  proxy?.resetForm('queryRef')
  handleQuery()
}

function handleRun() {
  runPeriod.value = currentMonth()
  runVisible.value = true
}

/** 本地时区 YYYY-MM，避免 toISOString 的 UTC 跨月偏差 */
function currentMonth(): string {
  const now = new Date()
  return `${now.getFullYear()}-${`${now.getMonth() + 1}`.padStart(2, '0')}`
}

function handlePreview() {
  if (!runPeriod.value) {
    ElMessage.warning('请选择计提期间')
    return
  }
  previewDrawerRef.value.open(runPeriod.value)
}

function submitRun() {
  if (!runPeriod.value) {
    ElMessage.warning('请选择计提期间')
    return
  }
  executeRun(runPeriod.value)
}

function executeRun(period: string) {
  running.value = true
  runDepreciation({ periodMonth: period })
    .then((res) => {
      proxy?.$modal.msgSuccess(`计提完成，批次号：${res.data || '-'}`)
      runVisible.value = false
      getList()
    })
    .finally(() => {
      running.value = false
    })
}

function handleExecuteFromPreview(period: string) {
  runPeriod.value = period
  executeRun(period)
}

function handleDetail(row: AssetDepreciation) {
  detailDrawerRef.value.open(row)
}

function handleReverse(row: AssetDepreciation) {
  reverseDialogRef.value.open(row)
}

/** REVERSAL 批次不能再被冲销；RUNNING/FAILED/REVERSED 也不在人工冲销范围 */
function canReverse(row: AssetDepreciation): boolean {
  return row.batchStatus === 'POSTED' && row.batchType !== 'REVERSAL'
}

getList()
</script>

<template>
  <div class="app-container">
    <el-form v-show="showSearch" ref="queryRef" :model="query" :inline="true" label-width="82px">
      <el-form-item label="批次号" prop="batchNo">
        <el-input v-model="query.batchNo" placeholder="请输入批次号" clearable style="width: 190px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="计提期间" prop="periodMonth">
        <el-date-picker
          v-model="query.periodMonth"
          type="month"
          value-format="YYYY-MM"
          placeholder="选择期间"
          style="width: 150px"
        />
      </el-form-item>
      <el-form-item label="批次状态" prop="batchStatus">
        <el-select v-model="query.batchStatus" placeholder="全部状态" clearable style="width: 130px">
          <el-option
            v-for="item in erp_asset_depreciation_status"
            :key="item.value"
            :label="item.label"
            :value="item.value"
          />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Money" @click="handleRun" v-hasPermi="['asset:depreciation:run']">
          执行计提
        </el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList"></right-toolbar>
    </el-row>

    <el-table v-loading="loading" :data="list" @row-dblclick="handleDetail">
      <el-table-column label="批次号" prop="batchNo" width="190" />
      <el-table-column label="类型" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="erp_asset_depreciation_batch_type" :value="scope.row.batchType" />
        </template>
      </el-table-column>
      <el-table-column label="触发" width="90" align="center">
        <template #default="scope">{{ scope.row.triggerSource === 'SCHEDULED' ? '定时' : '手工' }}</template>
      </el-table-column>
      <el-table-column label="计提期间" prop="periodMonth" width="110" align="center" />
      <el-table-column label="进度" width="110" align="center">
        <template #default="scope">{{ scope.row.processedCount ?? 0 }} / {{ scope.row.assetTotal ?? 0 }}</template>
      </el-table-column>
      <el-table-column label="计提总额" width="130" align="right">
        <template #default="scope">{{ money(scope.row.totalDepreciationAmount) }}</template>
      </el-table-column>
      <el-table-column label="批次状态" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="erp_asset_depreciation_status" :value="scope.row.batchStatus" />
        </template>
      </el-table-column>
      <el-table-column label="异常/原因" min-width="160" show-overflow-tooltip>
        <template #default="scope">{{ scope.row.errorMessage || '-' }}</template>
      </el-table-column>
      <el-table-column label="操作" align="center" width="150" fixed="right" class-name="small-padding fixed-width">
        <template #default="scope">
          <el-button
            link
            type="primary"
            icon="View"
            @click="handleDetail(scope.row)"
            v-hasPermi="['asset:depreciation:query']"
          >
            明细
          </el-button>
          <el-button
            v-if="canReverse(scope.row)"
            link
            type="danger"
            icon="RefreshLeft"
            @click="handleReverse(scope.row)"
            v-hasPermi="['asset:depreciation:reverse']"
          >
            冲销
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

    <el-dialog v-model="runVisible" title="执行月度计提" width="460px" append-to-body>
      <el-alert
        type="info"
        :closable="false"
        show-icon
        title="按期间计提全部未报废且配置为直线法的资产折旧，已计提过的期间不允许重复执行。"
        style="margin-bottom: 12px"
      />
      <el-form label-width="90px">
        <el-form-item label="计提期间" required>
          <el-date-picker v-model="runPeriod" type="month" value-format="YYYY-MM" placeholder="选择期间" style="width: 100%" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="runVisible = false">取消</el-button>
        <el-button icon="View" @click="handlePreview" v-hasPermi="['asset:depreciation:preview']">试算</el-button>
        <el-button type="primary" :loading="running" @click="submitRun">开始计提</el-button>
      </template>
    </el-dialog>

    <DepreciationDetailDrawer ref="detailDrawerRef" />
    <DepreciationPreviewDrawer ref="previewDrawerRef" @execute="handleExecuteFromPreview" />
    <DepreciationReverseDialog ref="reverseDialogRef" @success="getList" />
  </div>
</template>
