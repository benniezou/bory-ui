<script setup lang="ts">
import {
  auditActionLabel,
  auditActionTagType,
  formatAuditSnapshot,
  type OperationAuditVO
} from '@/types/gad/base/operation-audit'
import { formatDateTime } from '@/utils/gad/common/display'

/**
 * 操作审计详情抽屉（只读，快照按 JSON 美化展示）。
 */
defineProps<{
  modelValue: boolean
  detail: OperationAuditVO | null
  loading?: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [visible: boolean]
}>()
</script>

<template>
  <el-drawer
    :model-value="modelValue"
    title="操作审计详情"
    size="880px"
    append-to-body
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div v-loading="loading" class="audit-detail">
      <template v-if="detail">
        <div class="audit-detail__head">
          <h3 class="audit-detail__name">{{ auditActionLabel(detail.actionCode) }}</h3>
          <el-tag :type="auditActionTagType(detail.actionCode)" size="small">
            {{ detail.actionCode }}
          </el-tag>
        </div>
        <p class="audit-detail__sub">
          {{ detail.businessDomain }} / {{ detail.businessType }} / {{ detail.businessId }}
        </p>

        <el-descriptions :column="2" border size="small">
          <el-descriptions-item label="记录ID">
            {{ detail.id || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="所属公司">
            {{ detail.companyId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="业务域">
            {{ detail.businessDomain || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="业务对象类型">
            {{ detail.businessType || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="业务对象ID">
            {{ detail.businessId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="操作类型">
            {{ auditActionLabel(detail.actionCode) }}（{{ detail.actionCode || '—' }}）
          </el-descriptions-item>
          <el-descriptions-item label="操作人 ID">
            {{ detail.operatorId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="操作人名称">
            {{ detail.operatorName || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="操作时间">
            {{ formatDateTime(detail.operatedAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="来源IP">
            {{ detail.sourceIp || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="请求追踪ID" :span="2">
            {{ detail.sourceRequestId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="操作原因" :span="2">
            {{ detail.changeReason || '—' }}
          </el-descriptions-item>
        </el-descriptions>

        <div class="audit-detail__snapshots">
          <div class="audit-detail__snapshot">
            <h4>操作前快照</h4>
            <pre>{{ formatAuditSnapshot(detail.beforeSnapshot) }}</pre>
          </div>
          <div class="audit-detail__snapshot">
            <h4>操作后快照</h4>
            <pre>{{ formatAuditSnapshot(detail.afterSnapshot) }}</pre>
          </div>
        </div>
      </template>

      <el-empty v-else-if="!loading" :image-size="72" description="操作审计记录不存在或不属于当前公司" />
    </div>

    <template #footer>
      <div class="audit-detail__footer">
        <el-button @click="emit('update:modelValue', false)">关 闭</el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.audit-detail {
  min-height: 180px;
}

.audit-detail__head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.audit-detail__name {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.audit-detail__sub {
  margin: 4px 0 12px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  word-break: break-all;
}

.audit-detail__snapshots {
  margin-top: 16px;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.audit-detail__snapshot h4 {
  margin: 0 0 6px;
  font-size: 13px;
  font-weight: 600;
}

.audit-detail__snapshot pre {
  margin: 0;
  padding: 10px;
  max-height: 320px;
  overflow: auto;
  font-size: 12px;
  line-height: 1.6;
  background: var(--el-fill-color-light);
  border-radius: 4px;
  white-space: pre-wrap;
  word-break: break-all;
}

.audit-detail__footer {
  display: flex;
  justify-content: flex-end;
}
</style>
