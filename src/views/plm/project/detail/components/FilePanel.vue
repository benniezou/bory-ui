<script setup lang="ts" name="ProjectFilePanel">
/** 工作台-文件中心：项目文件最近上传与快速下载（完整管理跳转文件中心） */
import { useRouter } from 'vue-router'
import type { ProjectFileObject } from '@/types/api/plm/file'
import { downloadFile, listFile } from '@/api/plm/file'
import { dictLabel, toDateText } from '../../../shared/utils'

const props = defineProps<{ projectId: string }>()
const router = useRouter()
const { erp_pm_file_scan_status, erp_pm_file_status } = useDict('erp_pm_file_scan_status', 'erp_pm_file_status')

const loading = ref(false)
const rows = ref<ProjectFileObject[]>([])

function load() {
  loading.value = true
  listFile({ pageNum: 1, pageSize: 10, projectId: props.projectId })
    .then((res) => {
      rows.value = res.rows || []
    })
    .finally(() => {
      loading.value = false
    })
}

function fmtSize(size?: string): string {
  const num = Number(size || 0)
  if (!num) return '-'
  if (num < 1024) return `${num} B`
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`
  return `${(num / 1024 / 1024).toFixed(1)} MB`
}

function handleDownload(row: ProjectFileObject) {
  downloadFile(row.id!, row.fileName)
}

function openFileCenter() {
  router.push({ path: '/project/files', query: { projectId: props.projectId } })
}

load()
</script>

<template>
  <div v-loading="loading">
    <div class="panel-toolbar">
      <span class="toolbar-tip">最近上传 10 个文件；目录、版本、权限与访问日志在文件中心管理</span>
      <div class="toolbar-right">
        <el-button link type="primary" @click="openFileCenter">进入项目文件中心</el-button>
      </div>
    </div>

    <el-table :data="rows" size="small" border>
      <el-table-column label="文件名" prop="fileName" min-width="220" show-overflow-tooltip />
      <el-table-column label="大小" width="90" align="right">
        <template #default="{ row }">{{ fmtSize(row.fileSize) }}</template>
      </el-table-column>
      <el-table-column label="扫描状态" width="100" align="center">
        <template #default="{ row }">{{ dictLabel(erp_pm_file_scan_status, row.scanStatus) }}</template>
      </el-table-column>
      <el-table-column label="文件状态" width="100" align="center">
        <template #default="{ row }">{{ dictLabel(erp_pm_file_status, row.fileStatus) }}</template>
      </el-table-column>
      <el-table-column label="上传时间" width="150" align="center">
        <template #default="{ row }">{{ toDateText(row.uploadedAt) }}</template>
      </el-table-column>
      <el-table-column label="操作" width="80" align="center">
        <template #default="{ row }">
          <el-button link type="primary" @click="handleDownload(row)">下载</el-button>
        </template>
      </el-table-column>
    </el-table>
    <el-empty v-if="!loading && rows.length === 0" description="暂无项目文件" :image-size="60" />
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
