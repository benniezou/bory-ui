<script setup lang="ts">
import { computed } from 'vue'

import {
  datasetScopeLabel,
  datasetStatusLabel,
  datasetStatusTagType,
  datasetTypeLabel,
  refreshModeLabel,
  type ReportDatasetVO
} from '@/types/gad/report/catalog-dataset'
import { formatDateTime } from '@/utils/gad/common/display'

const props = defineProps<{
  modelValue: boolean
  detail: ReportDatasetVO | null
  loading: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [visible: boolean]
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value)
})

function prettyJson(value?: string | null): string {
  if (!value) return '—'
  try {
    const parsed: unknown = JSON.parse(value)
    return JSON.stringify(parsed, null, 2)
  } catch {
    return value
  }
}
</script>

<template>
  <el-drawer v-model="visible" title="报表数据集详情" size="820px" append-to-body>
    <div v-loading="loading" class="report-dataset-detail">
      <el-descriptions v-if="detail" :column="2" border>
        <el-descriptions-item label="数据集编码">{{ detail.datasetCode || '—' }}</el-descriptions-item>
        <el-descriptions-item label="数据集名称">{{ detail.datasetName || '—' }}</el-descriptions-item>
        <el-descriptions-item label="归属范围">{{ datasetScopeLabel(detail.scopeType) }}</el-descriptions-item>
        <el-descriptions-item label="归属公司">{{ detail.companyId || '集团公共' }}</el-descriptions-item>
        <el-descriptions-item label="来源业务域">{{ detail.sourceDomain || '—' }}</el-descriptions-item>
        <el-descriptions-item label="数据集类型">{{ datasetTypeLabel(detail.datasetType) }}</el-descriptions-item>
        <el-descriptions-item label="刷新方式">{{ refreshModeLabel(detail.refreshMode) }}</el-descriptions-item>
        <el-descriptions-item label="数据集版本">{{ detail.datasetVersion ?? '—' }}</el-descriptions-item>
        <el-descriptions-item label="状态">
          <el-tag :type="datasetStatusTagType(detail.datasetStatus)" size="small">
            {{ datasetStatusLabel(detail.datasetStatus) }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="查询模板">{{ detail.queryTemplate || '—' }}</el-descriptions-item>
        <el-descriptions-item label="创建人">{{ detail.createdBy || '—' }}</el-descriptions-item>
        <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
        <el-descriptions-item label="更新时间" :span="2">
          {{ formatDateTime(detail.updatedAt) }}
        </el-descriptions-item>
        <el-descriptions-item label="字段配置" :span="2">
          <pre class="report-dataset-detail__json">{{ prettyJson(detail.fieldConfig) }}</pre>
        </el-descriptions-item>
        <el-descriptions-item label="筛选配置" :span="2">
          <pre class="report-dataset-detail__json">{{ prettyJson(detail.filterConfig) }}</pre>
        </el-descriptions-item>
        <el-descriptions-item label="权限配置" :span="2">
          <pre class="report-dataset-detail__json">{{ prettyJson(detail.permissionConfig) }}</pre>
        </el-descriptions-item>
      </el-descriptions>
      <el-empty v-else description="暂无报表数据集详情" />
    </div>
  </el-drawer>
</template>

<style scoped>
.report-dataset-detail {
  padding: 0 12px;
  min-height: 240px;
}

.report-dataset-detail__json {
  margin: 0;
  max-height: 260px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-all;
  font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace;
  font-size: 12px;
  line-height: 1.6;
}
</style>
