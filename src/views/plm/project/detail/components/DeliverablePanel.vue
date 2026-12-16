<script setup lang="ts" name="ProjectDeliverablePanel">
/** 工作台-交付物：项目交付物清单（维护入口跳转交付物页） */
import { useRouter } from 'vue-router'
import type { ProjectDeliverable } from '@/types/api/plm/deliverable'
import { listDeliverable } from '@/api/plm/deliverable'
import { useUserOptions } from '../../../shared/useUserOptions'
import { dictLabel, toDateText } from '../../../shared/utils'

const props = defineProps<{ projectId: string }>()
const router = useRouter()
const { userName } = useUserOptions()
const { erp_pm_deliverable_type, erp_pm_deliverable_review_status, erp_pm_delivery_status } = useDict(
  'erp_pm_deliverable_type',
  'erp_pm_deliverable_review_status',
  'erp_pm_delivery_status',
)

const loading = ref(false)
const rows = ref<ProjectDeliverable[]>([])

function load() {
  loading.value = true
  listDeliverable({ pageNum: 1, pageSize: 100, projectId: props.projectId })
    .then((res) => {
      rows.value = res.rows || []
    })
    .finally(() => {
      loading.value = false
    })
}

function openDeliverablePage() {
  router.push({ path: '/project/quality/deliverable', query: { projectId: props.projectId } })
}

load()
</script>

<template>
  <div v-loading="loading">
    <div class="panel-toolbar">
      <span class="toolbar-tip">共 {{ rows.length }} 个交付物</span>
      <div class="toolbar-right">
        <el-button link type="primary" @click="openDeliverablePage">进入交付物管理</el-button>
      </div>
    </div>

    <el-table :data="rows" size="small" border>
      <el-table-column label="交付物编号" prop="deliverableCode" width="150" show-overflow-tooltip />
      <el-table-column label="交付物名称" prop="deliverableName" min-width="180" show-overflow-tooltip />
      <el-table-column label="类型" width="100" align="center">
        <template #default="{ row }">{{ dictLabel(erp_pm_deliverable_type, row.deliverableType) }}</template>
      </el-table-column>
      <el-table-column label="业务版本" prop="versionNo" width="80" align="center" />
      <el-table-column label="责任人" width="90" align="center">
        <template #default="{ row }">{{ userName(row.ownerUserId) }}</template>
      </el-table-column>
      <el-table-column label="审核状态" width="100" align="center">
        <template #default="{ row }">{{ dictLabel(erp_pm_deliverable_review_status, row.reviewStatus) }}</template>
      </el-table-column>
      <el-table-column label="交付状态" width="100" align="center">
        <template #default="{ row }">{{ dictLabel(erp_pm_delivery_status, row.deliveryStatus) }}</template>
      </el-table-column>
      <el-table-column label="实际交付" width="100" align="center">
        <template #default="{ row }">{{ toDateText(row.deliveredAt) }}</template>
      </el-table-column>
    </el-table>
    <el-empty v-if="!loading && rows.length === 0" description="暂无交付物" :image-size="60" />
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

.toolbar-right {
  margin-left: auto;
}
</style>
