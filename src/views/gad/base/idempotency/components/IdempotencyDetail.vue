<script setup lang="ts">
import {
  formatResponseSnapshot,
  processStatusLabel,
  processStatusTagType,
  type IdempotencyRecordVO
} from '@/types/gad/base/idempotency-record'
import { formatDateTime } from '@/utils/gad/common/display'

/**
 * 幂等记录详情抽屉（只读）。
 */
defineProps<{
  modelValue: boolean
  detail: IdempotencyRecordVO | null
  loading?: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [visible: boolean]
}>()
</script>

<template>
  <el-drawer
    :model-value="modelValue"
    title="幂等记录详情"
    size="900px"
    append-to-body
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div v-loading="loading" class="idem-detail">
      <template v-if="detail">
        <div class="idem-detail__head">
          <h3 class="idem-detail__key">{{ detail.idempotencyKey }}</h3>
          <el-tag :type="processStatusTagType(detail.processStatus)" size="small">
            {{ processStatusLabel(detail.processStatus) }}
          </el-tag>
        </div>
        <p class="idem-detail__sub">
          {{ detail.businessDomain }} / {{ detail.businessType }} / {{ detail.actionCode }}
        </p>

        <el-descriptions :column="2" border size="small">
          <el-descriptions-item label="记录ID">
            {{ detail.id || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="公司ID">
            {{ detail.companyId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="幂等键">
            {{ detail.idempotencyKey || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="处理状态">
            {{ processStatusLabel(detail.processStatus) }}（{{ detail.processStatus || '—' }}）
          </el-descriptions-item>
          <el-descriptions-item label="业务域">
            {{ detail.businessDomain || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="业务对象类型">
            {{ detail.businessType || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="业务动作编码">
            {{ detail.actionCode || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="业务ID">
            {{ detail.businessId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="请求摘要" :span="2">
            <span class="idem-detail__mono">{{ detail.requestDigest || '—' }}</span>
          </el-descriptions-item>
          <el-descriptions-item label="错误编码">
            {{ detail.errorCode || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="过期时间">
            {{ formatDateTime(detail.expiresAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="创建时间">
            {{ formatDateTime(detail.createdAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="完成时间">
            {{ formatDateTime(detail.completedAt) }}
          </el-descriptions-item>
        </el-descriptions>

        <h4 class="idem-detail__section-title">响应快照</h4>
        <pre class="idem-detail__pre">{{ formatResponseSnapshot(detail.responseSnapshot) }}</pre>

        <h4 class="idem-detail__section-title">错误信息</h4>
        <pre class="idem-detail__pre">{{ detail.errorMessage || '—' }}</pre>

        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="idem-detail__tip"
          title="幂等记录由占用/完成/失败接口推进状态机：PROCESSING → SUCCESS 或 FAILED，不提供物理删除。"
        />
      </template>

      <el-empty v-else-if="!loading" :image-size="72" description="幂等记录不存在" />
    </div>

    <template #footer>
      <div class="idem-detail__footer">
        <el-button @click="emit('update:modelValue', false)">关 闭</el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.idem-detail {
  min-height: 180px;
}

.idem-detail__head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.idem-detail__key {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  word-break: break-all;
}

.idem-detail__sub {
  margin: 4px 0 12px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  word-break: break-all;
}

.idem-detail__mono {
  font-family: 'Courier New', Courier, monospace;
  word-break: break-all;
}

.idem-detail__section-title {
  margin: 16px 0 8px;
  font-size: 13px;
  font-weight: 600;
}

.idem-detail__pre {
  margin: 0;
  padding: 12px;
  max-height: 260px;
  overflow: auto;
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-all;
  background: var(--el-fill-color-light);
  border-radius: 6px;
}

.idem-detail__tip {
  margin-top: 12px;
}

.idem-detail__footer {
  display: flex;
  justify-content: flex-end;
}
</style>
