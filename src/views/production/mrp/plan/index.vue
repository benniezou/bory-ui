<script setup lang="ts" name="ProductionMrpPlan">
/**
 * MRP 计划页
 *
 * - 计划是运算入口：ACTIVE 计划可「立即运算」，同步执行全量净需求运算并生成批次
 * - 每次运算生成一条 mrp_plan_run 批次（失败同样留痕），批次历史抽屉可查看统计与失败原因
 * - 有批次记录的计划不允许删除，只能停用；运算中的计划禁止停用/删除/重复运算
 */
import type { AjaxResult } from '@/types/api/common'
import type { MrpPlan, MrpPlanRun } from '@/types/api/production/mrpPlan'
import { delMrpPlan, listMrpPlan, runMrpPlan } from '@/api/production/mrpPlan'
import MrpPlanFormDialog from './MrpPlanFormDialog.vue'
import MrpRunHistoryDrawer from './MrpRunHistoryDrawer.vue'

const { proxy } = getCurrentInstance()
const { erp_mrp_plan_status, erp_mrp_run_status } = useDict('erp_mrp_plan_status', 'erp_mrp_run_status')

const loading = ref(false)
const showSearch = ref(true)
const list = ref<MrpPlan[]>([])
const total = ref(0)
const ids = ref<string[]>([])
const multiple = ref(true)

/** 正在运算的计划ID：只对当前行显示按钮 loading */
const runningId = ref<string>()

const formRef = ref<InstanceType<typeof MrpPlanFormDialog>>()
const historyRef = ref<InstanceType<typeof MrpRunHistoryDrawer>>()

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  planNo: undefined,
  planName: undefined,
  status: undefined,
} as Record<string, any>)

/** 本次运算返回的批次结果（弹出统计） */
const runResult = ref<MrpPlanRun | null>(null)
const resultVisible = ref(false)

function getList() {
  loading.value = true
  listMrpPlan(query)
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

function handleSelectionChange(selection: MrpPlan[]) {
  ids.value = selection.map((item) => item.id!) as string[]
  multiple.value = !selection.length
}

function handleAdd() {
  formRef.value?.open()
}

function handleUpdate(row: MrpPlan) {
  formRef.value?.open(row.id)
}

function handleDelete(row?: MrpPlan) {
  const targetIds = row?.id ? [row.id] : ids.value
  if (!targetIds.length) {
    proxy.$modal.msgWarning('请先选择要删除的计划')
    return
  }
  proxy.$modal
    .confirm(`是否确认删除选中的 ${targetIds.length} 条 MRP 计划？有批次记录的计划会被拒绝，请改为停用。`)
    .then(() => delMrpPlan(targetIds))
    .then(() => {
      proxy.$modal.msgSuccess('删除成功')
      getList()
    })
    .catch(() => {})
}

function handleRun(row: MrpPlan) {
  proxy.$modal
    .confirm(`是否立即运算计划「${row.planNo}」？将按未结案生产工单汇总毛需求，同步执行全量净需求运算并生成批次。`)
    .then(() => {
      runningId.value = row.id
      return runMrpPlan(row.id!)
    })
    .then((res: AjaxResult<MrpPlanRun>) => {
      runResult.value = res.data || null
      resultVisible.value = true
      proxy.$modal.msgSuccess('MRP 运算完成')
      getList()
    })
    .finally(() => {
      runningId.value = undefined
    })
    .catch(() => {})
}

function handleHistory(row: MrpPlan) {
  historyRef.value?.open(row)
}

/** 展望期展示：两端都可能为空 */
function formatHorizon(row: MrpPlan): string {
  if (!row.horizonStart && !row.horizonEnd) return '-'
  return `${row.horizonStart || '…'} ~ ${row.horizonEnd || '…'}`
}

getList()
</script>

<template>
  <div class="app-container">
    <el-form :model="query" ref="queryRef" :inline="true" v-show="showSearch" label-width="70px">
      <el-form-item label="计划号" prop="planNo">
        <el-input v-model="query.planNo" placeholder="请输入计划号" clearable style="width: 180px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="计划名称" prop="planName">
        <el-input v-model="query.planName" placeholder="请输入计划名称" clearable style="width: 180px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="状态" prop="status">
        <el-select v-model="query.status" placeholder="全部状态" clearable style="width: 130px">
          <el-option v-for="item in erp_mrp_plan_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Plus" @click="handleAdd" v-hasPermi="['production:mrp:plan:add']">新建计划</el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button
          type="danger"
          plain
          icon="Delete"
          :disabled="multiple"
          @click="handleDelete()"
          v-hasPermi="['production:mrp:plan:remove']"
        >
          删除
        </el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList"></right-toolbar>
    </el-row>

    <el-table v-loading="loading" :data="list" border @selection-change="handleSelectionChange">
      <el-table-column type="selection" width="50" align="center" />
      <el-table-column label="计划号" prop="planNo" width="170" />
      <el-table-column label="计划名称" prop="planName" min-width="180" show-overflow-tooltip />
      <el-table-column label="展望期" width="200" align="center">
        <template #default="scope">{{ formatHorizon(scope.row) }}</template>
      </el-table-column>
      <el-table-column label="最近批次" width="220" align="center">
        <template #default="scope">
          <template v-if="scope.row.running">
            <el-tag type="warning">运算中…</el-tag>
          </template>
          <template v-else-if="scope.row.latestRunNo">
            <span class="mrp-run-no">{{ scope.row.latestRunNo }}</span>
            <dict-tag :options="erp_mrp_run_status" :value="scope.row.latestRunStatus" />
          </template>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column label="最近运算时间" prop="latestRunTime" width="160" align="center">
        <template #default="scope">{{ scope.row.latestRunTime || '-' }}</template>
      </el-table-column>
      <el-table-column label="状态" width="90" align="center">
        <template #default="scope">
          <dict-tag :options="erp_mrp_plan_status" :value="scope.row.status" />
        </template>
      </el-table-column>
      <el-table-column label="备注" prop="remark" min-width="140" show-overflow-tooltip />
      <el-table-column label="创建时间" prop="gmtCreate" width="160" align="center" />
      <el-table-column label="操作" align="center" width="300" fixed="right" class-name="small-padding fixed-width">
        <template #default="scope">
          <el-button
            link
            type="success"
            icon="VideoPlay"
            :loading="runningId === scope.row.id"
            :disabled="scope.row.status !== 'ACTIVE' || scope.row.running || !!runningId"
            @click="handleRun(scope.row)"
            v-hasPermi="['production:mrp:plan:run']"
          >
            立即运算
          </el-button>
          <el-button link type="primary" icon="History" @click="handleHistory(scope.row)" v-hasPermi="['production:mrp:run:list']">
            批次历史
          </el-button>
          <el-button link type="primary" icon="Edit" @click="handleUpdate(scope.row)" v-hasPermi="['production:mrp:plan:edit']">编辑</el-button>
          <el-button
            link
            type="danger"
            icon="Delete"
            :disabled="scope.row.running"
            @click="handleDelete(scope.row)"
            v-hasPermi="['production:mrp:plan:remove']"
          >
            删除
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination v-show="total > 0" :total="total" v-model:page="query.pageNum" v-model:limit="query.pageSize" @pagination="getList" />

    <mrp-plan-form-dialog ref="formRef" @success="getList" />
    <mrp-run-history-drawer ref="historyRef" />

    <el-dialog title="MRP 运算结果" v-model="resultVisible" width="480px" append-to-body>
      <el-descriptions :column="1" border>
        <el-descriptions-item label="批次号">{{ runResult?.runNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="参与工单">{{ runResult?.moCount ?? '-' }}</el-descriptions-item>
        <el-descriptions-item label="运算物料">{{ runResult?.materialCount ?? '-' }}</el-descriptions-item>
        <el-descriptions-item label="缺口物料">{{ runResult?.shortageMaterialCount ?? '-' }}</el-descriptions-item>
        <el-descriptions-item label="建议变更">{{ runResult?.createdCount ?? '-' }}</el-descriptions-item>
        <el-descriptions-item label="耗时">{{ runResult?.costMillis ?? '-' }} ms</el-descriptions-item>
      </el-descriptions>
      <template #footer>
        <el-button type="primary" @click="resultVisible = false">知道了</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.mrp-run-no {
  margin-right: 6px;
  font-family: var(--el-font-family-mono, monospace);
}
</style>
