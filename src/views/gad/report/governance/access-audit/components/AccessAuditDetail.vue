<script setup lang="ts">
import { computed } from 'vue'

import {
  accessResultLabel,
  accessResultTagType,
  accessTypeLabel,
  type ReportAccessAuditVO
} from '@/types/gad/report/governance-access-audit'
import { formatDateTime } from '@/utils/gad/common/display'

const props = defineProps<{
  modelValue: boolean
  detail: ReportAccessAuditVO | null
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
  <el-drawer v-model="visible" title="访问审计详情" size="820px" append-to-body>
    <div v-loading="loading" class="report-access-audit-detail">
      <el-descriptions v-if="detail" :column="2" border>
        <el-descriptions-item label="访问时间">
          {{ formatDateTime(detail.accessedAt) }}
        </el-descriptions-item>
        <el-descriptions-item label="用户ID">{{ detail.userId || '—' }}</el-descriptions-item>
        <el-descriptions-item label="归属公司">
          {{ detail.companyId || '集团公共' }}
        </el-descriptions-item>
        <el-descriptions-item label="报表ID">{{ detail.reportId || '—' }}</el-descriptions-item>
        <el-descriptions-item label="报表运行ID">
          {{ detail.reportRunId || '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="访问类型">
          {{ accessTypeLabel(detail.accessType) }}
        </el-descriptions-item>
        <el-descriptions-item label="访问结果">
          <el-tag :type="accessResultTagType(detail.accessResult)" size="small">
            {{ accessResultLabel(detail.accessResult) }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="客户端IP">{{ detail.clientIp || '—' }}</el-descriptions-item>
        <el-descriptions-item label="客户端标识" :span="2">
          {{ detail.userAgent || '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="失败原因" :span="2">
          {{ detail.failureReason || '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="数据权限范围快照" :span="2">
          <pre class="report-access-audit-detail__json">{{ prettyJson(detail.dataScopeSnapshot) }}</pre>
        </el-descriptions-item>
        <el-descriptions-item label="参数摘要" :span="2">
          <pre class="report-access-audit-detail__json">{{ prettyJson(detail.parameterSummary) }}</pre>
        </el-descriptions-item>
      </el-descriptions>
      <el-empty v-else description="暂无访问审计详情" />
    </div>
  </el-drawer>
</template>

<style scoped>
.report-access-audit-detail {
  padding: 0 12px;
  min-height: 240px;
}

.report-access-audit-detail__json {
  margin: 0;
  max-height: 240px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-all;
  font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace;
  font-size: 12px;
  line-height: 1.6;
}
</style>
