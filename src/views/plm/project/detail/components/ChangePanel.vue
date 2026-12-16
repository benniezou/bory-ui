<script setup lang="ts" name="ProjectChangePanel">
/** 工作台-项目变更：变更记录摘要（维护入口跳转变更页） */
import { useRouter } from 'vue-router'
import type { ProjectChange } from '@/types/api/plm/change'
import { listProjectChanges } from '@/api/plm/change'
import { useUserOptions } from '../../../shared/useUserOptions'
import { dictLabel, toDateText } from '../../../shared/utils'

const props = defineProps<{ projectId: string }>()
const router = useRouter()
const { userName } = useUserOptions()
const { erp_pm_change_status, erp_pm_change_type } = useDict('erp_pm_change_status', 'erp_pm_change_type')

const loading = ref(false)
const rows = ref<ProjectChange[]>([])

function load() {
  loading.value = true
  listProjectChanges(props.projectId)
    .then((res) => {
      rows.value = res.data || []
    })
    .finally(() => {
      loading.value = false
    })
}

function openChangePage() {
  router.push({ path: '/project/archive/change', query: { projectId: props.projectId } })
}

load()
</script>

<template>
  <div v-loading="loading">
    <div class="panel-toolbar">
      <span class="toolbar-tip">共 {{ rows.length }} 条变更记录</span>
      <div class="toolbar-right">
        <el-button link type="primary" @click="openChangePage">进入变更记录</el-button>
      </div>
    </div>

    <el-table :data="rows" size="small" border>
      <el-table-column label="变更编号" prop="changeNo" width="150" show-overflow-tooltip />
      <el-table-column label="变更类型" width="100" align="center">
        <template #default="{ row }">{{ dictLabel(erp_pm_change_type, row.changeType) }}</template>
      </el-table-column>
      <el-table-column label="变更原因" prop="changeReason" min-width="200" show-overflow-tooltip />
      <el-table-column label="影响分析" prop="impactAnalysis" min-width="160" show-overflow-tooltip />
      <el-table-column label="申请人" width="90" align="center">
        <template #default="{ row }">{{ userName(row.applicantUserId) }}</template>
      </el-table-column>
      <el-table-column label="状态" width="90" align="center">
        <template #default="{ row }">
          <el-tag size="small" effect="plain">{{ dictLabel(erp_pm_change_status, row.approvalStatus) }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="生效时间" width="150" align="center">
        <template #default="{ row }">{{ toDateText(row.effectiveAt) }}</template>
      </el-table-column>
    </el-table>
    <el-empty v-if="!loading && rows.length === 0" description="暂无变更记录" :image-size="60" />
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
