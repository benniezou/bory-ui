<script setup lang="ts" name="ProjectBudgetPanel">
/** 工作台-预算成本：预算主档 + 明细 + 调整履历摘要（维护入口跳转预算中心） */
import { useRouter } from 'vue-router'
import type { ProjectBudget, ProjectBudgetChangeRecord, ProjectBudgetDetail } from '@/types/api/plm/budget'
import type { ProjectOverview } from '@/types/api/plm/project'
import { getBudget, listBudget, listBudgetChanges } from '@/api/plm/budget'
import { getProjectOverview } from '@/api/plm/project'
import { dictLabel, fmtMoney, fmtPercent } from '../../../shared/utils'

const props = defineProps<{ projectId: string }>()
const router = useRouter()
const { erp_pm_budget_status, erp_pm_cost_category } = useDict('erp_pm_budget_status', 'erp_pm_cost_category')

const loading = ref(false)
const budget = ref<ProjectBudget>({})
const detail = ref<ProjectBudgetDetail>({})
const changes = ref<ProjectBudgetChangeRecord[]>([])
const overview = ref<ProjectOverview>({})

function load() {
  loading.value = true
  Promise.all([
    listBudget({ pageNum: 1, pageSize: 1, projectId: props.projectId }).then((res) => {
      budget.value = (res.rows || [])[0] || {}
    }),
    listBudgetChanges({ pageNum: 1, pageSize: 5, projectId: props.projectId }).then((res) => {
      changes.value = res.rows || []
    }),
    getProjectOverview(props.projectId).then((res) => {
      overview.value = res.data || {}
    }),
  ])
    .then(() => {
      if (budget.value.id) {
        return getBudget(budget.value.id).then((res) => {
          detail.value = res.data || {}
        })
      }
    })
    .finally(() => {
      loading.value = false
    })
}

const executionRate = computed(() => {
  const total = Number(budget.value.totalBudgetAmount || 0)
  const cost = Number(overview.value.confirmedCostAmount || 0)
  if (!total) return 0
  return (cost / total) * 100
})

function openBudget() {
  router.push({ path: '/project/finance/budget', query: { projectId: props.projectId } })
}

function openAnalysis() {
  router.push({ path: '/project/finance/analysis', query: { projectId: props.projectId } })
}

load()
</script>

<template>
  <div v-loading="loading">
    <div class="panel-toolbar">
      <el-button type="primary" plain @click="openBudget">预算维护</el-button>
      <el-button @click="openAnalysis">预算执行分析</el-button>
      <span class="toolbar-tip">一个项目一份预算，阶段/月度分配在预算中心维护</span>
    </div>

    <el-empty v-if="!loading && !budget.id" description="该项目尚未建立预算" :image-size="60">
      <el-button type="primary" @click="openBudget">去建立预算</el-button>
    </el-empty>

    <template v-else>
      <div class="budget-summary">
        <el-descriptions :column="4" border size="small">
          <el-descriptions-item label="预算编号">{{ budget.budgetNo || '-' }}</el-descriptions-item>
          <el-descriptions-item label="版本">V{{ budget.budgetVersion ?? '-' }}</el-descriptions-item>
          <el-descriptions-item label="状态">{{ dictLabel(erp_pm_budget_status, budget.status) }}</el-descriptions-item>
          <el-descriptions-item label="币种">{{ budget.currency || '-' }}</el-descriptions-item>
          <el-descriptions-item label="预算总额">{{ fmtMoney(budget.totalBudgetAmount) }}</el-descriptions-item>
          <el-descriptions-item label="已确认成本">{{ fmtMoney(overview.confirmedCostAmount) }}</el-descriptions-item>
          <el-descriptions-item label="预算执行率">{{ fmtPercent(executionRate) }}</el-descriptions-item>
          <el-descriptions-item label="已批准金额">{{ fmtMoney(budget.approvedAmount) }}</el-descriptions-item>
        </el-descriptions>
        <el-progress
          :percentage="Math.min(executionRate, 100)"
          :status="executionRate > 100 ? 'exception' : undefined"
          :stroke-width="12"
          class="exec-progress"
        />
      </div>

      <div class="panel-title">预算明细</div>
      <el-table :data="detail.items || []" size="small" border>
        <el-table-column label="序号" prop="itemNo" width="60" align="center" />
        <el-table-column label="费用类别" width="110" align="center">
          <template #default="{ row }">{{ dictLabel(erp_pm_cost_category, row.costCategory) }}</template>
        </el-table-column>
        <el-table-column label="明细名称" prop="itemName" min-width="160" show-overflow-tooltip />
        <el-table-column label="期间" width="185" align="center">
          <template #default="{ row }">{{ row.periodStart || '-' }} ~ {{ row.periodEnd || '-' }}</template>
        </el-table-column>
        <el-table-column label="数量" width="90" align="right">
          <template #default="{ row }">{{ row.budgetQty ?? '-' }}</template>
        </el-table-column>
        <el-table-column label="单价" width="110" align="right">
          <template #default="{ row }">{{ fmtMoney(row.unitPrice) }}</template>
        </el-table-column>
        <el-table-column label="预算金额" width="130" align="right">
          <template #default="{ row }">{{ fmtMoney(row.budgetAmount) }}</template>
        </el-table-column>
        <el-table-column label="需分配" width="80" align="center">
          <template #default="{ row }">{{ row.allocationRequired === 1 ? '是' : '否' }}</template>
        </el-table-column>
      </el-table>

      <template v-if="changes.length > 0">
        <div class="panel-title" style="margin-top: 14px">预算调整履历</div>
        <el-table :data="changes" size="small" border>
          <el-table-column label="调整单号" prop="changeNo" width="150" show-overflow-tooltip />
          <el-table-column label="版本" width="90" align="center">
            <template #default="{ row }">V{{ row.fromVersion }} → V{{ row.toVersion }}</template>
          </el-table-column>
          <el-table-column label="调整前" width="120" align="right">
            <template #default="{ row }">{{ fmtMoney(row.beforeAmount) }}</template>
          </el-table-column>
          <el-table-column label="调整后" width="120" align="right">
            <template #default="{ row }">{{ fmtMoney(row.afterAmount) }}</template>
          </el-table-column>
          <el-table-column label="原因" prop="changeReason" min-width="180" show-overflow-tooltip />
        </el-table>
      </template>
    </template>
  </div>
</template>

<style scoped>
.panel-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}

.toolbar-tip {
  font-size: 12px;
  color: #909399;
}

.budget-summary {
  margin-bottom: 14px;
}

.exec-progress {
  margin-top: 8px;
}

.panel-title {
  margin-bottom: 8px;
  font-weight: 600;
  color: #303133;
}
</style>
