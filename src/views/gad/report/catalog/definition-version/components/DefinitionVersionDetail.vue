<script setup lang="ts">
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed } from 'vue'

import {
  versionNoLabel,
  type ReportDefinitionVersionVO
} from '@/types/gad/report/catalog-definition-version'
import { formatDateTime } from '@/utils/gad/common/display'

const props = defineProps<{
  modelValue: boolean
  detail: ReportDefinitionVersionVO | null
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
  <el-drawer v-model="visible" title="报表版本快照详情" size="820px" append-to-body>
    <div v-loading="loading" class="report-definition-version-detail">
      <el-descriptions v-if="detail" :column="2" border>
        <el-descriptions-item label="报表定义ID">{{ detail.reportId || '—' }}</el-descriptions-item>
        <el-descriptions-item label="版本号">{{ versionNoLabel(detail.versionNo) }}</el-descriptions-item>
        <el-descriptions-item label="数据集ID">{{ detail.datasetId || '—' }}</el-descriptions-item>
        <el-descriptions-item label="发布人"><GadRefLabel kind="person" :value="detail.publishedBy" /></el-descriptions-item>
        <el-descriptions-item label="发布时间">{{ formatDateTime(detail.publishedAt) }}</el-descriptions-item>
        <el-descriptions-item label="创建人"><GadRefLabel kind="person" :value="detail.createdBy" /></el-descriptions-item>
        <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
        <el-descriptions-item label="变更原因" :span="2">
          {{ detail.changeReason || '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="报表配置快照" :span="2">
          <pre class="report-definition-version-detail__json">{{ prettyJson(detail.reportConfig) }}</pre>
        </el-descriptions-item>
        <el-descriptions-item label="参数配置快照" :span="2">
          <pre class="report-definition-version-detail__json">{{ prettyJson(detail.parameterConfig) }}</pre>
        </el-descriptions-item>
      </el-descriptions>
      <el-empty v-else description="暂无报表版本快照详情" />
    </div>
  </el-drawer>
</template>

<style scoped>
.report-definition-version-detail {
  padding: 0 12px;
  min-height: 240px;
}

.report-definition-version-detail__json {
  margin: 0;
  max-height: 300px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-all;
  font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace;
  font-size: 12px;
  line-height: 1.6;
}
</style>
