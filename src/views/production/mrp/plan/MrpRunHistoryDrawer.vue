<script setup lang="ts" name="MrpRunHistoryDrawer">
/**
 * MRP 批次历史抽屉
 *
 * - 展示该计划下所有运算批次（倒序）：状态、统计、耗时、起止时间、失败原因
 * - SUCCESS 批次可跳转采购建议页并带上 planRunId 过滤，查看该批次产生的建议
 * - 失败批次同样留痕（FAILED + error_message），用于排查引擎异常
 */
import type { MrpPlan, MrpPlanRun } from '@/types/api/production/mrpPlan'
import { listMrpRun } from '@/api/production/mrpPlan'

const router = useRouter()
const { erp_mrp_run_status, erp_mrp_run_type } = useDict('erp_mrp_run_status', 'erp_mrp_run_type')

const visible = ref(false)
const loading = ref(false)
const plan = ref<MrpPlan>({})
const list = ref<MrpPlanRun[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  planId: undefined as string | undefined,
  status: undefined as string | undefined,
})

function getList() {
  if (!query.planId) return
  loading.value = true
  listMrpRun({ ...query })
    .then((res) => {
      list.value = res.rows
      total.value = res.total
    })
    .finally(() => {
      loading.value = false
    })
}

function open(row: MrpPlan) {
  plan.value = row || {}
  query.planId = row.id
  query.pageNum = 1
  query.status = undefined
  visible.value = true
  getList()
}

function resetQuery() {
  query.status = undefined
  query.pageNum = 1
  getList()
}

function handleQuery() {
  query.pageNum = 1
  getList()
}

/** 跳转建议页并按批次过滤 */
function viewSuggestions(row: MrpPlanRun) {
  visible.value = false
  router.push({ path: '/production/mrp', query: { planRunId: row.id } })
}

/** 耗时友好展示：超过 1 秒换算成秒 */
function formatCost(millis?: number): string {
  if (millis === undefined || millis === null) return '-'
  if (millis < 1000) return `${millis} ms`
  return `${(millis / 1000).toFixed(2)} s`
}

defineExpose({ open })
</script>

<template>
  <el-drawer title="MRP 运算批次" v-model="visible" size="70%" append-to-body destroy-on-close>
    <el-descriptions :column="3" border class="mb8">
      <el-descriptions-item label="计划号">{{ plan.planNo || '-' }}</el-descriptions-item>
      <el-descriptions-item label="计划名称">{{ plan.planName || '-' }}</el-descriptions-item>
      <el-descriptions-item label="状态">
        <el-tag v-if="plan.running" type="warning">运算中</el-tag>
        <dict-tag v-else :options="erp_mrp_run_status" :value="plan.latestRunStatus" />
      </el-descriptions-item>
    </el-descriptions>

    <el-form :model="query" :inline="true" label-width="60px">
      <el-form-item label="状态">
        <el-select v-model="query.status" placeholder="全部状态" clearable style="width: 140px" @change="handleQuery">
          <el-option v-for="item in erp_mrp_run_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-table v-loading="loading" :data="list" border size="small">
      <el-table-column label="批次号" prop="runNo" width="170" />
      <el-table-column label="触发方式" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="erp_mrp_run_type" :value="scope.row.runType" />
        </template>
      </el-table-column>
      <el-table-column label="状态" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="erp_mrp_run_status" :value="scope.row.status" />
        </template>
      </el-table-column>
      <el-table-column label="工单数" prop="moCount" width="80" align="right" />
      <el-table-column label="物料数" prop="materialCount" width="80" align="right" />
      <el-table-column label="缺口物料" prop="shortageMaterialCount" width="90" align="right" />
      <el-table-column label="建议变更" prop="createdCount" width="90" align="right" />
      <el-table-column label="耗时" width="90" align="right">
        <template #default="scope">{{ formatCost(scope.row.costMillis) }}</template>
      </el-table-column>
      <el-table-column label="开始时间" prop="startTime" width="160" align="center" />
      <el-table-column label="结束时间" prop="finishTime" width="160" align="center" />
      <el-table-column label="失败原因" prop="errorMessage" min-width="160" show-overflow-tooltip />
      <el-table-column label="操作" width="110" align="center" fixed="right">
        <template #default="scope">
          <el-button
            v-if="scope.row.status === 'SUCCESS'"
            link
            type="primary"
            icon="View"
            @click="viewSuggestions(scope.row)"
            v-hasPermi="['production:mrp:plan:list']"
          >
            查看建议
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination v-show="total > 0" :total="total" v-model:page="query.pageNum" v-model:limit="query.pageSize" @pagination="getList" />
  </el-drawer>
</template>
