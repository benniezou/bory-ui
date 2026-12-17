<script setup lang="ts">
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, ref, watch } from 'vue'

import {
  contractChangeTypeLabel,
  contractReviewResultLabel,
  contractReviewResultTagType,
  contractStatusLabel,
  contractStatusTagType,
  type ContractVersionVO,
  type ContractVO
} from '@/types/gad/base/contract'
import { formatDateTime } from '@/utils/gad/common/display'

/**
 * 行政合同详情抽屉。
 *
 * 基本信息与版本历史均来自后端详情/版本接口，只读展示；版本快照按 JSON 格式化，
 * 不可编辑或删除历史版本（后端版本表为追加式）。
 */
const props = defineProps<{
  modelValue: boolean
  detail: ContractVO | null
  loading?: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [visible: boolean]
  edit: [row: ContractVO]
}>()

const activeTab = ref('base')

const sortedVersions = computed<ContractVersionVO[]>(() => {
  const versions = props.detail?.versions ?? []
  return [...versions].sort((left, right) => (right.versionNo ?? 0) - (left.versionNo ?? 0))
})

const canEdit = computed(
  () => props.detail !== null && (props.detail.availableActions ?? []).includes('EDIT')
)

function renewalText(value?: number | null): string {
  if (value === null || value === undefined) return '—'
  return value === 1 ? '允许续约' : '不允许续约'
}

function reminderText(value?: number | null): string {
  if (value === null || value === undefined) return '—'
  return `${value} 天`
}

function prettySnapshot(value?: string | null): string {
  if (!value) return '—'
  try {
    return JSON.stringify(JSON.parse(value), null, 2)
  } catch {
    return value
  }
}

function openEdit(): void {
  if (!props.detail || !canEdit.value) return
  emit('edit', props.detail)
}

watch(
  () => props.modelValue,
  (visible: boolean) => {
    if (visible) activeTab.value = 'base'
  }
)
</script>

<template>
  <el-drawer
    :model-value="modelValue"
    title="行政合同详情"
    size="880px"
    append-to-body
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div v-loading="loading" class="contract-detail">
      <template v-if="detail">
        <div class="contract-detail__head">
          <h3 class="contract-detail__name">{{ detail.contractName }}</h3>
          <el-tag :type="contractStatusTagType(detail.status)" size="small">
            {{ contractStatusLabel(detail.status) }}
          </el-tag>
        </div>
        <p class="contract-detail__sub">
          {{ detail.contractCode || '—' }} · {{ detail.contractType || '—' }}
        </p>

        <el-tabs v-model="activeTab">
          <el-tab-pane label="基本信息" name="base">
            <el-descriptions :column="2" border size="small">
              <el-descriptions-item label="合同编号">
                {{ detail.contractCode || '—' }}
              </el-descriptions-item>
              <el-descriptions-item label="合同状态">
                {{ contractStatusLabel(detail.status) }}
              </el-descriptions-item>
              <el-descriptions-item label="合同名称" :span="2">
                {{ detail.contractName || '—' }}
              </el-descriptions-item>
              <el-descriptions-item label="合同类型">
                {{ detail.contractType || '—' }}
              </el-descriptions-item>
              <el-descriptions-item label="服务商 ID">
                {{ detail.providerId || '—' }}
              </el-descriptions-item>
              <el-descriptions-item label="供应商 ID">
                {{ detail.supplierId || '—' }}
              </el-descriptions-item>
              <el-descriptions-item label="开始日期">
                {{ detail.startDate || '—' }}
              </el-descriptions-item>
              <el-descriptions-item label="结束日期">
                {{ detail.endDate || '—' }}
              </el-descriptions-item>
              <el-descriptions-item label="签订日期">
                {{ detail.signDate || '—' }}
              </el-descriptions-item>
              <el-descriptions-item label="币种">
                {{ detail.currencyCode || '—' }}
              </el-descriptions-item>
              <el-descriptions-item label="合同金额">
                {{ detail.contractAmount || '—' }}
              </el-descriptions-item>
              <el-descriptions-item label="税率">
                {{ detail.taxRate || '—' }}
              </el-descriptions-item>
              <el-descriptions-item label="负责部门">
                <GadRefLabel kind="department" :value="detail.responsibleDeptId" />
              </el-descriptions-item>
              <el-descriptions-item label="负责人">
                <GadRefLabel kind="person" :value="detail.responsibleUserId" />
              </el-descriptions-item>
              <el-descriptions-item label="允许续约">
                {{ renewalText(detail.renewalFlag) }}
              </el-descriptions-item>
              <el-descriptions-item label="到期提醒">
                {{ reminderText(detail.reminderDays) }}
              </el-descriptions-item>
              <el-descriptions-item v-if="detail.terminationReason" label="终止原因" :span="2">
                {{ detail.terminationReason }}
              </el-descriptions-item>
              <el-descriptions-item v-if="detail.terminatedAt" label="终止时间">
                {{ formatDateTime(detail.terminatedAt) }}
              </el-descriptions-item>
              <el-descriptions-item label="合同摘要" :span="2">
                {{ detail.contractSummary || '—' }}
              </el-descriptions-item>
              <el-descriptions-item label="备注" :span="2">
                {{ detail.remark || '—' }}
              </el-descriptions-item>
              <el-descriptions-item label="创建人">
                <GadRefLabel kind="person" :value="detail.createdBy" />
              </el-descriptions-item>
              <el-descriptions-item label="创建时间">
                {{ formatDateTime(detail.createdAt) }}
              </el-descriptions-item>
              <el-descriptions-item label="更新人">
                <GadRefLabel kind="person" :value="detail.updatedBy" />
              </el-descriptions-item>
              <el-descriptions-item label="更新时间">
                {{ formatDateTime(detail.updatedAt) }}
              </el-descriptions-item>
            </el-descriptions>
          </el-tab-pane>

          <el-tab-pane :label="`版本记录（${sortedVersions.length}）`" name="versions">
            <el-empty
              v-if="sortedVersions.length === 0"
              :image-size="72"
              description="暂无版本记录"
            />
            <el-table v-else :data="sortedVersions" border stripe row-key="id">
              <el-table-column type="expand">
                <template #default="{ row }">
                  <div class="version-expand">
                    <div class="version-expand__block">
                      <h4>变更前快照</h4>
                      <pre>{{ prettySnapshot(row.beforeSnapshot) }}</pre>
                    </div>
                    <div class="version-expand__block">
                      <h4>变更后快照</h4>
                      <pre>{{ prettySnapshot(row.afterSnapshot) }}</pre>
                    </div>
                    <p v-if="row.reviewComment" class="version-expand__comment">
                      审核意见：{{ row.reviewComment }}
                    </p>
                  </div>
                </template>
              </el-table-column>
              <el-table-column label="版本" width="70" align="center">
                <template #default="{ row }">
                  v{{ row.versionNo ?? '—' }}
                </template>
              </el-table-column>
              <el-table-column label="变更类型" width="90">
                <template #default="{ row }">
                  {{ contractChangeTypeLabel(row.changeType) }}
                </template>
              </el-table-column>
              <el-table-column
                label="变更原因"
                min-width="160"
                prop="changeReason"
                show-overflow-tooltip
              />
              <el-table-column label="提交人" width="150" prop="submitterId" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="person" :value="row.submitterId" /></template></el-table-column>
              <el-table-column label="提交时间" width="165">
                <template #default="{ row }">
                  {{ formatDateTime(row.submittedAt) }}
                </template>
              </el-table-column>
              <el-table-column label="审核结果" width="100">
                <template #default="{ row }">
                  <el-tag
                    v-if="row.reviewResult"
                    size="small"
                    :type="contractReviewResultTagType(row.reviewResult)"
                  >
                    {{ contractReviewResultLabel(row.reviewResult) }}
                  </el-tag>
                  <span v-else>—</span>
                </template>
              </el-table-column>
              <el-table-column label="审核人" width="150" prop="reviewerId" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="person" :value="row.reviewerId" /></template></el-table-column>
              <el-table-column label="审核时间" width="165">
                <template #default="{ row }">
                  {{ formatDateTime(row.reviewedAt) }}
                </template>
              </el-table-column>
            </el-table>
          </el-tab-pane>
        </el-tabs>
      </template>

      <el-empty v-else-if="!loading" :image-size="72" description="合同不存在" />
    </div>

    <template #footer>
      <div class="contract-detail__footer">
        <span v-if="detail && !canEdit" class="contract-detail__reason">
          当前状态或操作人身份不允许编辑
        </span>
        <div class="contract-detail__buttons">
          <el-button @click="emit('update:modelValue', false)">关 闭</el-button>
          <el-button
            v-hasPermi="['gad:base:contract:edit']"
            type="primary"
            :disabled="!canEdit"
            @click="openEdit"
          >
            编 辑
          </el-button>
        </div>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.contract-detail {
  min-height: 200px;
}

.contract-detail__head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.contract-detail__name {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.contract-detail__sub {
  margin: 4px 0 12px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.contract-detail__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.contract-detail__reason {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.contract-detail__buttons {
  display: flex;
  gap: 8px;
}

.version-expand {
  padding: 8px 16px;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.version-expand__block h4 {
  margin: 0 0 6px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.version-expand__block pre {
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

.version-expand__comment {
  grid-column: 1 / -1;
  margin: 0;
  font-size: 12px;
  color: var(--el-text-color-regular);
}
</style>
