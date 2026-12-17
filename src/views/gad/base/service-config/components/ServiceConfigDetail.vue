<script setup lang="ts">
import { computed } from 'vue'

import {
  configEnabledLabel,
  configEnabledTagType,
  configValueTypeLabel,
  formatConfigValue,
  type ServiceConfigVO
} from '@/types/gad/base/service-config'
import { formatDateTime } from '@/utils/gad/common/display'

/**
 * 行政服务配置详情抽屉。
 *
 * 配置值展示为格式化 JSON 文本；后端未返回的操作人姓名不伪造，只显示 ID。
 */
const props = defineProps<{
  modelValue: boolean
  detail: ServiceConfigVO | null
  loading?: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [visible: boolean]
  edit: [row: ServiceConfigVO]
}>()

const formattedValue = computed<string>(() => formatConfigValue(props.detail?.configValue))

function openEdit(): void {
  if (!props.detail) return
  emit('edit', props.detail)
}
</script>

<template>
  <el-drawer
    :model-value="modelValue"
    title="服务配置详情"
    size="720px"
    append-to-body
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div v-loading="loading" class="config-detail">
      <template v-if="detail">
        <div class="config-detail__head">
          <h3 class="config-detail__name">{{ detail.configName }}</h3>
          <el-tag :type="configEnabledTagType(detail.isEnabled)" size="small">
            {{ configEnabledLabel(detail.isEnabled) }}
          </el-tag>
        </div>
        <p class="config-detail__sub">
          {{ detail.configGroup }} / {{ detail.configKey }}
        </p>

        <el-descriptions :column="2" border size="small">
          <el-descriptions-item label="所属公司">
            {{ detail.companyId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="版本号">
            {{ detail.versionNo ? `v${detail.versionNo}` : '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="配置分组">
            {{ detail.configGroup || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="配置键">
            {{ detail.configKey || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="配置名称" :span="2">
            {{ detail.configName || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="值类型">
            <el-tag size="small" type="info">{{ configValueTypeLabel(detail.valueType) }}</el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="启用状态">
            {{ configEnabledLabel(detail.isEnabled) }}
          </el-descriptions-item>
          <el-descriptions-item label="生效时间">
            {{ formatDateTime(detail.effectiveAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="配置说明" :span="2">
            {{ detail.description || '—' }}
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

        <div class="config-detail__value">
          <h4>配置值</h4>
          <p class="config-detail__value-hint">
            配置值来自后端 JSON 原始文本，以下按 JSON 格式化展示。
          </p>
          <pre>{{ formattedValue }}</pre>
        </div>
      </template>

      <el-empty v-else-if="!loading" :image-size="72" description="配置不存在或不属于当前公司" />
    </div>

    <template #footer>
      <div class="config-detail__footer">
        <el-button @click="emit('update:modelValue', false)">关 闭</el-button>
        <el-button
          v-hasPermi="['gad:base:config:edit']"
          type="primary"
          :disabled="!detail"
          @click="openEdit"
        >
          编 辑
        </el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.config-detail {
  min-height: 200px;
}

.config-detail__head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.config-detail__name {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.config-detail__sub {
  margin: 4px 0 12px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  word-break: break-all;
}

.config-detail__value {
  margin-top: 16px;
}

.config-detail__value h4 {
  margin: 0 0 4px;
  font-size: 14px;
  font-weight: 600;
}

.config-detail__value-hint {
  margin: 0 0 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.config-detail__value pre {
  margin: 0;
  padding: 10px;
  max-height: 360px;
  overflow: auto;
  font-size: 12px;
  line-height: 1.6;
  background: var(--el-fill-color-light);
  border-radius: 4px;
  white-space: pre-wrap;
  word-break: break-all;
}

.config-detail__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
