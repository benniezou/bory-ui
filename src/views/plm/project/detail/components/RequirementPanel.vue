<script setup lang="ts" name="ProjectRequirementPanel">
/** 工作台-需求管理：项目需求版本清单（维护入口跳转需求页） */
import { useRouter } from 'vue-router'
import type { ProjectRequirement } from '@/types/api/plm/requirement'
import { listRequirement } from '@/api/plm/requirement'
import { dictLabel, toDateText } from '../../../shared/utils'

const props = defineProps<{ projectId: string }>()
const router = useRouter()
const { erp_pm_requirement_status, erp_pm_requirement_type, erp_pm_priority } = useDict(
  'erp_pm_requirement_status',
  'erp_pm_requirement_type',
  'erp_pm_priority',
)

const loading = ref(false)
const rows = ref<ProjectRequirement[]>([])

function load() {
  loading.value = true
  listRequirement({ pageNum: 1, pageSize: 100, projectId: props.projectId })
    .then((res) => {
      rows.value = res.rows || []
    })
    .finally(() => {
      loading.value = false
    })
}

function openRequirementPage() {
  router.push({ path: '/project/quality/requirement', query: { projectId: props.projectId } })
}

load()
</script>

<template>
  <div v-loading="loading">
    <div class="panel-toolbar">
      <span class="toolbar-tip">共 {{ rows.length }} 条需求（含历史版本）</span>
      <div class="toolbar-right">
        <el-button link type="primary" @click="openRequirementPage">进入需求管理</el-button>
      </div>
    </div>

    <el-table :data="rows" size="small" border>
      <el-table-column label="需求编号" prop="requirementNo" width="150" show-overflow-tooltip />
      <el-table-column label="需求名称" prop="requirementName" min-width="180" show-overflow-tooltip />
      <el-table-column label="类型" width="100" align="center">
        <template #default="{ row }">{{ dictLabel(erp_pm_requirement_type, row.requirementType) }}</template>
      </el-table-column>
      <el-table-column label="版本" width="60" align="center">
        <template #default="{ row }">V{{ row.versionNo }}</template>
      </el-table-column>
      <el-table-column label="优先级" width="80" align="center">
        <template #default="{ row }">{{ dictLabel(erp_pm_priority, row.priority) }}</template>
      </el-table-column>
      <el-table-column label="状态" width="90" align="center">
        <template #default="{ row }">
          <el-tag size="small" effect="plain">{{ dictLabel(erp_pm_requirement_status, row.status) }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="更新时间" width="110" align="center">
        <template #default="{ row }">{{ toDateText((row as any).gmtModified) }}</template>
      </el-table-column>
    </el-table>
    <el-empty v-if="!loading && rows.length === 0" description="暂无需求" :image-size="60" />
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
