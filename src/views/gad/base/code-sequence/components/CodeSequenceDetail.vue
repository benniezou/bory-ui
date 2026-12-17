<script setup lang="ts">
import {
  sequenceScopeLabel,
  sequenceScopeTagType,
  type CodeSequenceVO
} from '@/types/gad/base/code-sequence'
import { formatDateTime } from '@/utils/gad/common/display'

/**
 * 编码流水详情抽屉（只读）。
 */
defineProps<{
  modelValue: boolean
  detail: CodeSequenceVO | null
  loading?: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [visible: boolean]
}>()
</script>

<template>
  <el-drawer
    :model-value="modelValue"
    title="编码流水详情"
    size="720px"
    append-to-body
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div v-loading="loading" class="seq-detail">
      <template v-if="detail">
        <div class="seq-detail__head">
          <h3 class="seq-detail__name">{{ detail.sequenceKey }}</h3>
          <el-tag :type="sequenceScopeTagType(detail.sequenceScope)" size="small">
            {{ sequenceScopeLabel(detail.sequenceScope) }}
          </el-tag>
        </div>
        <p class="seq-detail__sub">
          当前编码预览：{{ detail.codePrefix }}{{ detail.currentValue ?? 0 }}
        </p>

        <el-descriptions :column="2" border size="small">
          <el-descriptions-item label="流水ID">
            {{ detail.id || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="流水类型编码">
            {{ detail.sequenceKey || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="流水范围">
            {{ sequenceScopeLabel(detail.sequenceScope) }}（{{ detail.sequenceScope }}）
          </el-descriptions-item>
          <el-descriptions-item label="公司ID">
            {{ detail.companyId || '—（集团级）' }}
          </el-descriptions-item>
          <el-descriptions-item label="编码前缀">
            {{ detail.codePrefix || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="当前流水值">
            {{ detail.currentValue ?? 0 }}
          </el-descriptions-item>
          <el-descriptions-item label="递增步长">
            {{ detail.stepValue ?? '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="版本号">
            {{ `v${detail.versionNo ?? 0}` }}
          </el-descriptions-item>
          <el-descriptions-item label="创建人 ID">
            {{ detail.createdBy || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="创建时间">
            {{ formatDateTime(detail.createdAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="更新人 ID">
            {{ detail.updatedBy || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="更新时间">
            {{ formatDateTime(detail.updatedAt) }}
          </el-descriptions-item>
        </el-descriptions>

        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="seq-detail__tip"
          title="流水只增不减、不回收；实际生成下一编码请使用「生成下一编码」，以事务行锁推进并返回最新编码。"
        />
      </template>

      <el-empty v-else-if="!loading" :image-size="72" description="编码流水不存在" />
    </div>

    <template #footer>
      <div class="seq-detail__footer">
        <el-button @click="emit('update:modelValue', false)">关 闭</el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.seq-detail {
  min-height: 180px;
}

.seq-detail__head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.seq-detail__name {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  word-break: break-all;
}

.seq-detail__sub {
  margin: 4px 0 12px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  word-break: break-all;
}

.seq-detail__tip {
  margin-top: 12px;
}

.seq-detail__footer {
  display: flex;
  justify-content: flex-end;
}
</style>
