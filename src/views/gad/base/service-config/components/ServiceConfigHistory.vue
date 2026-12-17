<script setup lang="ts">
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import { listServiceConfigHistory } from '@/api/gad/base/service-config'
import {
  formatConfigValue,
  type ServiceConfigHistoryVO
} from '@/types/gad/base/service-config'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'

/**
 * 服务配置变更历史抽屉。
 *
 * 历史接口返回完整列表（append-only，按版本倒序展示）；行展开查看变更前后完整值。
 */
const props = defineProps<{
  modelValue: boolean
  configId: string
  companyId: string
  configTitle?: string
}>()

const emit = defineEmits<{
  'update:modelValue': [visible: boolean]
}>()

const loading = ref(false)
const errorMessageText = ref('')
const rows = ref<ServiceConfigHistoryVO[]>([])
let requestSeq = 0

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

async function loadHistory(): Promise<void> {
  if (!props.modelValue) return
  if (props.configId === '') return
  if (props.companyId === '') {
    errorMessageText.value = '缺少公司信息，无法加载配置历史'
    return
  }
  const seq = requestSeq + 1
  requestSeq = seq
  loading.value = true
  errorMessageText.value = ''
  try {
    const result = await listServiceConfigHistory(props.configId, props.companyId)
    if (seq !== requestSeq) return
    rows.value = [...result].sort((left, right) => {
      const leftVersion = left.versionNo ?? 0
      const rightVersion = right.versionNo ?? 0
      if (rightVersion !== leftVersion) return rightVersion - leftVersion
      return (right.operatedAt ?? '').localeCompare(left.operatedAt ?? '')
    })
  } catch (error) {
    if (seq !== requestSeq) return
    rows.value = []
    errorMessageText.value = errorMessage(error)
    ElMessage.error(errorMessageText.value)
  } finally {
    if (seq === requestSeq) loading.value = false
  }
}

watch(
  () => [props.modelValue, props.configId, props.companyId] as const,
  ([visible]: [boolean, string, string]) => {
    if (!visible) {
      requestSeq += 1
      loading.value = false
      return
    }
    rows.value = []
    errorMessageText.value = ''
    void loadHistory()
  },
  { immediate: true }
)
</script>

<template>
  <el-drawer
    :model-value="modelValue"
    title="配置变更历史"
    size="860px"
    append-to-body
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="config-history">
      <p v-if="configTitle" class="config-history__target">{{ configTitle }}</p>

      <el-alert
        v-if="errorMessageText !== '' && !loading"
        type="error"
        :closable="false"
        show-icon
        class="config-history__error"
        :title="errorMessageText"
      />

      <div v-loading="loading" class="config-history__body">
        <el-empty
          v-if="!loading && errorMessageText === '' && rows.length === 0"
          :image-size="72"
          description="暂无变更历史"
        />
        <el-table
          v-else
          :data="rows"
          border
          stripe
          row-key="id"
          empty-text="暂无变更历史"
        >
          <el-table-column type="expand">
            <template #default="{ row }">
              <div class="history-expand">
                <div class="history-expand__block">
                  <h4>变更前值</h4>
                  <pre>{{ formatConfigValue(row.beforeValue) }}</pre>
                </div>
                <div class="history-expand__block">
                  <h4>变更后值</h4>
                  <pre>{{ formatConfigValue(row.afterValue) }}</pre>
                </div>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="版本" width="72" align="center">
            <template #default="{ row }">
              v{{ row.versionNo ?? '—' }}
            </template>
          </el-table-column>
          <el-table-column
            label="变更原因"
            min-width="180"
            prop="changeReason"
            show-overflow-tooltip
          />
          <el-table-column
            label="操作人"
            min-width="150"
            prop="operatorId"
            show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="person" :value="row.operatorId" :company-id="props.companyId" /></template></el-table-column>
          <el-table-column label="操作时间" width="165">
            <template #default="{ row }">
              {{ formatDateTime(row.operatedAt) }}
            </template>
          </el-table-column>
          <el-table-column label="审核结果" width="105" show-overflow-tooltip>
            <template #default="{ row }">
              {{ row.reviewResult || '—' }}
            </template>
          </el-table-column>
          <el-table-column
            label="审核意见"
            min-width="150"
            prop="reviewComment"
            show-overflow-tooltip
          />
        </el-table>
      </div>
    </div>

    <template #footer>
      <div class="config-history__footer">
        <el-button @click="emit('update:modelValue', false)">关 闭</el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.config-history__target {
  margin: 0 0 12px;
  font-size: 13px;
  font-weight: 600;
  word-break: break-all;
}

.config-history__error {
  margin-bottom: 12px;
}

.config-history__body {
  min-height: 160px;
}

.history-expand {
  padding: 8px 16px;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.history-expand__block h4 {
  margin: 0 0 6px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.history-expand__block pre {
  margin: 0;
  padding: 8px;
  max-height: 260px;
  overflow: auto;
  font-size: 12px;
  line-height: 1.5;
  background: var(--el-fill-color-light);
  border-radius: 4px;
  white-space: pre-wrap;
  word-break: break-all;
}

.config-history__footer {
  display: flex;
  justify-content: flex-end;
}
</style>
