<script setup lang="ts">
import { computed } from 'vue'

import {
  currencyModeLabel,
  metricScopeLabel,
  metricStatusLabel,
  metricStatusTagType,
  metricTypeLabel,
  type ReportMetricVO
} from '@/types/gad/report/catalog-metric'
import { formatDateTime } from '@/utils/gad/common/display'

const props = defineProps<{
  modelValue: boolean
  detail: ReportMetricVO | null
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
  <el-drawer v-model="visible" title="指标详情" size="820px" append-to-body>
    <div v-loading="loading" class="report-metric-detail">
      <el-descriptions v-if="detail" :column="2" border>
        <el-descriptions-item label="指标编码">{{ detail.metricCode || '—' }}</el-descriptions-item>
        <el-descriptions-item label="指标名称">{{ detail.metricName || '—' }}</el-descriptions-item>
        <el-descriptions-item label="归属范围">{{ metricScopeLabel(detail.scopeType) }}</el-descriptions-item>
        <el-descriptions-item label="归属公司">{{ detail.companyId || '集团公共' }}</el-descriptions-item>
        <el-descriptions-item label="指标业务域">{{ detail.metricDomain || '—' }}</el-descriptions-item>
        <el-descriptions-item label="指标类型">{{ metricTypeLabel(detail.metricType) }}</el-descriptions-item>
        <el-descriptions-item label="引用数据集ID">{{ detail.datasetId || '—' }}</el-descriptions-item>
        <el-descriptions-item label="指标单位">{{ detail.unitName || '—' }}</el-descriptions-item>
        <el-descriptions-item label="展示精度">
          {{ detail.precisionScale ?? '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="币种模式">
          {{ currencyModeLabel(detail.currencyMode) }}
        </el-descriptions-item>
        <el-descriptions-item label="指标版本">V{{ detail.metricVersion ?? 1 }}</el-descriptions-item>
        <el-descriptions-item label="状态">
          <el-tag :type="metricStatusTagType(detail.metricStatus)" size="small">
            {{ metricStatusLabel(detail.metricStatus) }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="创建人">{{ detail.createdBy || '—' }}</el-descriptions-item>
        <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
        <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
        <el-descriptions-item label="指标说明" :span="2">
          {{ detail.metricDescription || '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="表达式配置" :span="2">
          <pre class="report-metric-detail__json">{{ prettyJson(detail.expressionConfig) }}</pre>
        </el-descriptions-item>
      </el-descriptions>
      <el-empty v-else description="暂无指标详情" />
    </div>
  </el-drawer>
</template>

<style scoped>
.report-metric-detail {
  padding: 0 12px;
  min-height: 240px;
}

.report-metric-detail__json {
  margin: 0;
  max-height: 280px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-all;
  font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace;
  font-size: 12px;
  line-height: 1.6;
}
</style>
