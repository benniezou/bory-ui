<script setup lang="ts">
import { computed } from 'vue'

import {
  definitionScopeLabel,
  definitionStatusLabel,
  definitionStatusTagType,
  reportTypeLabel,
  type ReportDefinitionVO
} from '@/types/gad/report/catalog-definition'
import { formatDateTime } from '@/utils/gad/common/display'

const props = defineProps<{
  modelValue: boolean
  detail: ReportDefinitionVO | null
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
  <el-drawer v-model="visible" title="报表定义详情" size="860px" append-to-body>
    <div v-loading="loading" class="report-definition-detail">
      <el-descriptions v-if="detail" :column="2" border>
        <el-descriptions-item label="报表编码">{{ detail.reportCode || '—' }}</el-descriptions-item>
        <el-descriptions-item label="报表名称">{{ detail.reportName || '—' }}</el-descriptions-item>
        <el-descriptions-item label="归属范围">{{ definitionScopeLabel(detail.scopeType) }}</el-descriptions-item>
        <el-descriptions-item label="归属公司">{{ detail.companyId || '集团公共' }}</el-descriptions-item>
        <el-descriptions-item label="分类ID">{{ detail.categoryId || '—' }}</el-descriptions-item>
        <el-descriptions-item label="报表类型">{{ reportTypeLabel(detail.reportType) }}</el-descriptions-item>
        <el-descriptions-item label="业务域">{{ detail.reportDomain || '—' }}</el-descriptions-item>
        <el-descriptions-item label="引用数据集ID">{{ detail.datasetId || '—' }}</el-descriptions-item>
        <el-descriptions-item label="权限编码" :span="2">
          {{ detail.permissionCode || '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="版本号">V{{ detail.version ?? 1 }}</el-descriptions-item>
        <el-descriptions-item label="状态">
          <el-tag :type="definitionStatusTagType(detail.reportStatus)" size="small">
            {{ definitionStatusLabel(detail.reportStatus) }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="发布人">{{ detail.publishedBy || '—' }}</el-descriptions-item>
        <el-descriptions-item label="发布时间">{{ formatDateTime(detail.publishedAt) }}</el-descriptions-item>
        <el-descriptions-item label="创建人">{{ detail.createdBy || '—' }}</el-descriptions-item>
        <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
        <el-descriptions-item label="更新人">{{ detail.updatedBy || '—' }}</el-descriptions-item>
        <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
        <el-descriptions-item label="报表说明" :span="2">
          {{ detail.reportDescription || '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="报表配置" :span="2">
          <pre class="report-definition-detail__json">{{ prettyJson(detail.reportConfig) }}</pre>
        </el-descriptions-item>
        <el-descriptions-item label="默认参数" :span="2">
          <pre class="report-definition-detail__json">{{ prettyJson(detail.defaultParameters) }}</pre>
        </el-descriptions-item>
        <el-descriptions-item label="默认排序配置" :span="2">
          <pre class="report-definition-detail__json">{{ prettyJson(detail.defaultSortConfig) }}</pre>
        </el-descriptions-item>
      </el-descriptions>
      <el-empty v-else description="暂无报表定义详情" />
    </div>
  </el-drawer>
</template>

<style scoped>
.report-definition-detail {
  padding: 0 12px;
  min-height: 240px;
}

.report-definition-detail__json {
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
