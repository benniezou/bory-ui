<script setup lang="ts">
import { computed } from 'vue'

import {
  checkResultLabel,
  checkResultTagType,
  checkTypeLabel,
  type ReportDataQualityCheckVO
} from '@/types/gad/report/governance-data-quality-check'
import { formatDateTime } from '@/utils/gad/common/display'

const props = defineProps<{
  modelValue: boolean
  detail: ReportDataQualityCheckVO | null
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
  <el-drawer v-model="visible" title="数据质量检查详情" size="820px" append-to-body>
    <div v-loading="loading" class="report-dqc-detail">
      <el-descriptions v-if="detail" :column="2" border>
        <el-descriptions-item label="检查编号">{{ detail.checkNo || '—' }}</el-descriptions-item>
        <el-descriptions-item label="归属公司">
          {{ detail.companyId || '集团公共' }}
        </el-descriptions-item>
        <el-descriptions-item label="来源业务域">
          {{ detail.sourceDomain || '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="数据集ID">{{ detail.datasetId || '—' }}</el-descriptions-item>
        <el-descriptions-item label="检查类型">
          {{ checkTypeLabel(detail.checkType) }}
        </el-descriptions-item>
        <el-descriptions-item label="检查结果">
          <el-tag :type="checkResultTagType(detail.checkResult)" size="small">
            {{ checkResultLabel(detail.checkResult) }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="预期值">{{ detail.expectedValue || '—' }}</el-descriptions-item>
        <el-descriptions-item label="实际值">{{ detail.actualValue || '—' }}</el-descriptions-item>
        <el-descriptions-item label="影响数量">
          {{ detail.affectedCount ?? 0 }}
        </el-descriptions-item>
        <el-descriptions-item label="检查时间">
          {{ formatDateTime(detail.checkedAt) }}
        </el-descriptions-item>
        <el-descriptions-item label="创建时间" :span="2">
          {{ formatDateTime(detail.createdAt) }}
        </el-descriptions-item>
        <el-descriptions-item label="检查描述" :span="2">
          {{ detail.checkDescription || '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="检查明细" :span="2">
          <pre class="report-dqc-detail__json">{{ prettyJson(detail.checkDetails) }}</pre>
        </el-descriptions-item>
      </el-descriptions>
      <el-empty v-else description="暂无数据质量检查详情" />
    </div>
  </el-drawer>
</template>

<style scoped>
.report-dqc-detail {
  padding: 0 12px;
  min-height: 240px;
}

.report-dqc-detail__json {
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
