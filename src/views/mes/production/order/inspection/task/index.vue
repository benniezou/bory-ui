<script setup lang="ts" name="ProductionInspTask">
/**
 * 生产巡检任务中心
 *
 * - 任务由排程引擎按计划生成，逾期只打标记不改状态（PENDING/IN_PROGRESS 均可执行）
 * - 现场执行在抽屉内完成：暂存实测值或正式提交，提交后不合格自动生成 NCR
 * - 顶部统计：待执行/执行中/逾期/今日完成
 */
import type { ProdInspTask, ProdInspTaskStats } from '@/types/api/mes/production/order/inspection'
import { cancelInspTask, getInspTaskStats, listInspTask } from '@/api/mes/production/order/inspection'
import TaskExecuteDrawer from './TaskExecuteDrawer.vue'

const { proxy } = getCurrentInstance()
const { prod_insp_task_status, prod_insp_biz_result, prod_insp_plan_type } = useDict(
  'prod_insp_task_status',
  'prod_insp_biz_result',
  'prod_insp_plan_type',
)

const loading = ref(false)
const showSearch = ref(true)
const list = ref<ProdInspTask[]>([])
const total = ref(0)
const stats = ref<ProdInspTaskStats>({})

const drawerRef = ref<InstanceType<typeof TaskExecuteDrawer>>()

/** 日期区间 → plannedFrom/plannedTo（含首尾整天） */
const dateRange = ref<[string, string] | null>(null)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  taskNo: undefined,
  planName: undefined,
  materialName: undefined,
  prodOrderNo: undefined,
  taskStatus: undefined,
  bizResult: undefined,
  isOverdue: undefined,
} as Record<string, any>)

function getList() {
  loading.value = true
  const params: Record<string, any> = { ...query }
  if (dateRange.value && dateRange.value.length === 2) {
    params.plannedFrom = `${dateRange.value[0]} 00:00:00`
    params.plannedTo = `${dateRange.value[1]} 23:59:59`
  }
  listInspTask(params)
    .then((res) => {
      list.value = res.rows
      total.value = res.total
    })
    .finally(() => {
      loading.value = false
    })
}

function getStats() {
  getInspTaskStats().then((res) => {
    stats.value = res.data || {}
  })
}

function refreshAll() {
  getList()
  getStats()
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

function handleExecute(row: ProdInspTask) {
  drawerRef.value?.open(row.id!)
}

function handleCancel(row: ProdInspTask) {
  proxy.$modal
    .confirm(`是否确认取消任务「${row.taskNo}」？取消后不可恢复。`)
    .then(() => cancelInspTask(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('已取消')
      refreshAll()
    })
    .catch(() => {})
}

function canExecute(row: ProdInspTask): boolean {
  return row.taskStatus === 'PENDING' || row.taskStatus === 'IN_PROGRESS'
}

getStats()
getList()
</script>

<template>
  <div class="app-container">
    <el-row :gutter="12" class="mb8">
      <el-col :span="6">
        <el-card shadow="never" class="stat-card">
          <div class="stat-label">待执行</div>
          <div class="stat-value">{{ stats.pendingCount ?? 0 }}</div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="never" class="stat-card">
          <div class="stat-label">执行中</div>
          <div class="stat-value">{{ stats.inProgressCount ?? 0 }}</div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="never" class="stat-card">
          <div class="stat-label">逾期未完成</div>
          <div class="stat-value danger">{{ stats.overdueCount ?? 0 }}</div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="never" class="stat-card">
          <div class="stat-label">今日完成</div>
          <div class="stat-value success">{{ stats.todayCompletedCount ?? 0 }}</div>
        </el-card>
      </el-col>
    </el-row>

    <el-form :model="query" ref="queryRef" :inline="true" v-show="showSearch" label-width="80px">
      <el-form-item label="任务编号" prop="taskNo">
        <el-input v-model="query.taskNo" placeholder="请输入任务编号" clearable style="width: 170px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="计划名称" prop="planName">
        <el-input v-model="query.planName" placeholder="请输入计划名称" clearable style="width: 160px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="产品名称" prop="materialName">
        <el-input v-model="query.materialName" placeholder="请输入产品名称" clearable style="width: 150px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="任务状态" prop="taskStatus">
        <el-select v-model="query.taskStatus" placeholder="全部" clearable style="width: 120px">
          <el-option v-for="item in prod_insp_task_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="业务结论" prop="bizResult">
        <el-select v-model="query.bizResult" placeholder="全部" clearable style="width: 120px">
          <el-option v-for="item in prod_insp_biz_result" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="是否逾期" prop="isOverdue">
        <el-select v-model="query.isOverdue" placeholder="全部" clearable style="width: 110px">
          <el-option label="已逾期" value="1" />
          <el-option label="正常" value="0" />
        </el-select>
      </el-form-item>
      <el-form-item label="计划时间">
        <el-date-picker
          v-model="dateRange"
          type="daterange"
          value-format="YYYY-MM-DD"
          range-separator="~"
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

    <el-table v-loading="loading" :data="list" border>
      <el-table-column label="任务编号" prop="taskNo" width="170" />
      <el-table-column label="来源计划" min-width="170" show-overflow-tooltip>
        <template #default="scope">{{ scope.row.planCode }}｜{{ scope.row.planName }}</template>
      </el-table-column>
      <el-table-column label="类型" width="90" align="center">
        <template #default="scope">
          <dict-tag :options="prod_insp_plan_type" :value="scope.row.taskType" />
        </template>
      </el-table-column>
      <el-table-column label="生产工单" prop="prodOrderNo" width="150" />
      <el-table-column label="产品" min-width="160" show-overflow-tooltip>
        <template #default="scope">{{ scope.row.materialCode }}｜{{ scope.row.materialName }}</template>
      </el-table-column>
      <el-table-column label="计划执行" prop="scheduledAt" width="160" align="center" />
      <el-table-column label="最晚完成" width="180" align="center">
        <template #default="scope">
          <span>{{ scope.row.deadlineAt || '-' }}</span>
          <el-tag v-if="scope.row.isOverdue === '1'" type="danger" size="small" class="ml6">逾期</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="执行人" prop="inspectorName" width="100" align="center" />
      <el-table-column label="任务状态" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="prod_insp_task_status" :value="scope.row.taskStatus" />
        </template>
      </el-table-column>
      <el-table-column label="业务结论" width="110" align="center">
        <template #default="scope">
          <dict-tag :options="prod_insp_biz_result" :value="scope.row.bizResult" />
        </template>
      </el-table-column>
      <el-table-column label="关联NCR" width="160" align="center">
        <template #default="scope">{{ scope.row.qcNcrNo || '-' }}</template>
      </el-table-column>
      <el-table-column label="操作" align="center" width="170" fixed="right" class-name="small-padding fixed-width">
        <template #default="scope">
          <el-button
            link
            type="primary"
            :icon="canExecute(scope.row) ? 'Edit' : 'View'"
            @click="handleExecute(scope.row)"
            v-hasPermi="['production:inspTask:execute']"
          >
            {{ canExecute(scope.row) ? '执行' : '查看' }}
          </el-button>
          <el-button
            v-if="canExecute(scope.row)"
            link
            type="danger"
            icon="CircleClose"
            @click="handleCancel(scope.row)"
            v-hasPermi="['production:inspTask:cancel']"
          >
            取消
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination v-show="total > 0" :total="total" v-model:page="query.pageNum" v-model:limit="query.pageSize" @pagination="getList" />

    <task-execute-drawer ref="drawerRef" @success="refreshAll" />
  </div>
</template>

<style scoped>
.stat-card {
  text-align: center;
}

.stat-label {
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

.stat-value {
  margin-top: 6px;
  font-size: 26px;
  font-weight: 600;
}

.stat-value.danger {
  color: var(--el-color-danger);
}

.stat-value.success {
  color: var(--el-color-success);
}

.ml6 {
  margin-left: 6px;
}
</style>
