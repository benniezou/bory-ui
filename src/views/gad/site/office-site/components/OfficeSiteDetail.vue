<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import AttachmentList from '@/components/gad/common/upload/AttachmentList.vue'
import { listOfficeSiteHistories } from '@/api/gad/site/office-site'
import type {
  OfficeSiteDetail,
  OfficeSiteHistoryItem,
  OfficeSiteStatus
} from '@/types/gad/site/office-site'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

/**
 * 办公场所详情抽屉。
 *
 * 只展示后端返回的字段；附件、创建人姓名等未接入的数据显示「—」或明确说明，不伪造。
 * 历史是追加式接口，本组件不提供任何编辑/删除入口。
 */
const props = defineProps<{
  modelValue: boolean
  detail: OfficeSiteDetail | null
  loading?: boolean
  companyId: string
}>()

const emit = defineEmits<{
  'update:modelValue': [visible: boolean]
  edit: [row: OfficeSiteDetail]
}>()

const activeTab = ref('base')
const historyRows = ref<OfficeSiteHistoryItem[]>([])
const historyTotal = ref(0)
const historyPageNum = ref(1)
const historyPageSize = ref(10)
const historyLoading = ref(false)
const historyError = ref('')

const statusLabels: Record<OfficeSiteStatus, string> = {
  DRAFT: '草稿',
  ACTIVE: '启用',
  SUSPENDED: '暂停',
  CLOSED: '关闭'
}

const statusTypes: Record<OfficeSiteStatus, 'info' | 'success' | 'warning' | 'danger'> = {
  DRAFT: 'info',
  ACTIVE: 'success',
  SUSPENDED: 'warning',
  CLOSED: 'danger'
}

const historyLabels: Record<string, string> = {
  CREATED: '创建',
  UPDATED: '修改',
  ACTIVATED: '启用',
  SUSPENDED: '暂停',
  CLOSED: '关闭'
}

const historyTypes: Record<string, 'info' | 'success' | 'warning' | 'danger'> = {
  CREATED: 'info',
  UPDATED: 'info',
  ACTIVATED: 'success',
  SUSPENDED: 'warning',
  CLOSED: 'danger'
}

function statusLabel(status?: string | null): string {
  return status && status in statusLabels ? statusLabels[status as OfficeSiteStatus] : status || '—'
}

function statusType(status?: string | null): 'info' | 'success' | 'warning' | 'danger' {
  return status && status in statusTypes ? statusTypes[status as OfficeSiteStatus] : 'info'
}

function historyLabel(type: string): string {
  return historyLabels[type] ?? type
}

function historyType(type: string): 'info' | 'success' | 'warning' | 'danger' {
  return historyTypes[type] ?? 'info'
}

function formatDateTime(value?: string | null): string {
  if (!value) return '—'
  return value.replace('T', ' ').replace(/(\+|Z).*$/, '').slice(0, 19)
}

const canEdit = computed(
  () =>
    props.detail !== null &&
    props.detail.status !== 'CLOSED' &&
    (props.detail.availableActions ?? []).includes('EDIT')
)

watch(
  () => props.modelValue,
  (visible: boolean) => {
    if (visible) {
      activeTab.value = 'base'
      historyPageNum.value = 1
    }
  }
)

watch(
  () => props.detail?.id,
  () => {
    historyRows.value = []
    historyTotal.value = 0
    historyPageNum.value = 1
    if (props.modelValue && activeTab.value === 'history') void loadHistory()
  }
)

watch(activeTab, (tab: string) => {
  if (tab === 'history' && historyRows.value.length === 0) void loadHistory()
})

async function loadHistory(): Promise<void> {
  if (!props.detail) return
  historyLoading.value = true
  historyError.value = ''
  try {
    const result = await listOfficeSiteHistories(props.detail.id, props.companyId, {
      pageNum: historyPageNum.value,
      pageSize: historyPageSize.value
    })
    historyRows.value = result.rows
    historyTotal.value = result.total
  } catch (error) {
    historyRows.value = []
    historyTotal.value = 0
    historyError.value = normalizeError(error).message
    ElMessage.error(historyError.value)
  } finally {
    historyLoading.value = false
  }
}

function onHistoryPage(page: number): void {
  historyPageNum.value = page
  void loadHistory()
}

function onHistorySize(pageSize: number): void {
  historyPageSize.value = pageSize
  historyPageNum.value = 1
  void loadHistory()
}

function openEdit(): void {
  if (!props.detail || !canEdit.value) return
  emit('edit', props.detail)
}
</script>

<template>
  <el-drawer
    :model-value="modelValue"
    title="办公场所详情"
    size="720px"
    append-to-body
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div v-loading="loading" class="detail">
      <template v-if="detail">
        <div class="detail__head">
          <h3 class="detail__name">{{ detail.officeLocationName }}</h3>
          <el-tag :type="statusType(detail.status)" size="small">
            {{ statusLabel(detail.status) }}
          </el-tag>
        </div>
        <p class="detail__code">
          {{ detail.officeLocationCode }} · {{ detail.companyName || `公司 ${detail.companyId}` }}
        </p>

        <el-tabs v-model="activeTab">
          <el-tab-pane label="基本信息" name="base">
            <el-descriptions :column="2" border size="small">
              <el-descriptions-item label="场所编号">
                {{ detail.officeLocationCode }}
              </el-descriptions-item>
              <el-descriptions-item label="场所名称">
                {{ detail.officeLocationName }}
              </el-descriptions-item>
              <el-descriptions-item label="所属公司">
                {{ detail.companyName || detail.companyId }}
              </el-descriptions-item>
              <el-descriptions-item label="场所用途">
                {{ detail.purposeName || detail.purposeCode }}
              </el-descriptions-item>
              <el-descriptions-item label="关联地点" :span="2">
                {{ detail.locationName || `地点 ${detail.locationId}` }}
                <span class="detail__hint">（md_location 主键 {{ detail.locationId }}）</span>
              </el-descriptions-item>
              <el-descriptions-item label="场所类型">
                {{ detail.siteType || '—' }}
              </el-descriptions-item>
              <el-descriptions-item label="详细地址">
                {{ detail.addressDetail || '—' }}
              </el-descriptions-item>
              <el-descriptions-item label="场所联系人">
                {{ detail.contactEmployeeId ? `员工 ${detail.contactEmployeeId}` : '—' }}
              </el-descriptions-item>
              <el-descriptions-item label="联系电话">
                {{ detail.contactPhone || '—' }}
              </el-descriptions-item>
              <el-descriptions-item label="生效日期">
                {{ detail.effectiveDate || '—' }}
              </el-descriptions-item>
              <el-descriptions-item label="版本号">
                {{ detail.version ?? '—' }}
              </el-descriptions-item>
              <el-descriptions-item label="创建时间">
                {{ formatDateTime(detail.createdAt) }}
              </el-descriptions-item>
              <el-descriptions-item label="最近修改">
                {{ formatDateTime(detail.updatedAt) }}
              </el-descriptions-item>
              <el-descriptions-item v-if="detail.suspendedAt" label="暂停时间">
                {{ formatDateTime(detail.suspendedAt) }}
              </el-descriptions-item>
              <el-descriptions-item v-if="detail.closedAt" label="关闭时间">
                {{ formatDateTime(detail.closedAt) }}
              </el-descriptions-item>
              <el-descriptions-item v-if="detail.statusReason" label="状态原因" :span="2">
                {{ detail.statusReason }}
              </el-descriptions-item>
              <el-descriptions-item label="场所说明" :span="2">
                {{ detail.description || '—' }}
              </el-descriptions-item>
              <el-descriptions-item label="备注" :span="2">
                {{ detail.remark || '—' }}
              </el-descriptions-item>
            </el-descriptions>
          </el-tab-pane>

          <el-tab-pane label="操作历史" name="history">
            <div v-loading="historyLoading" class="history">
              <el-empty
                v-if="!historyLoading && historyRows.length === 0 && historyError === ''"
                :image-size="72"
                description="暂无操作历史"
              />
              <el-empty
                v-else-if="!historyLoading && historyError !== ''"
                :image-size="72"
                :description="historyError"
              >
                <el-button size="small" @click="loadHistory">重试</el-button>
              </el-empty>

              <el-timeline v-else>
                <el-timeline-item
                  v-for="item in historyRows"
                  :key="item.id"
                  :timestamp="formatDateTime(item.operatedAt)"
                  placement="top"
                  :type="historyType(item.historyType)"
                >
                  <div class="history__card">
                    <div class="history__heading">
                      <el-tag size="small" :type="historyType(item.historyType)">
                        {{ historyLabel(item.historyType) }}
                      </el-tag>
                      <span class="history__operator">
                        {{ item.operatorName || `用户 ${item.operatorId}` }}
                      </span>
                      <span v-if="item.changeSummary" class="history__summary">
                        {{ item.changeSummary }}
                      </span>
                    </div>
                    <p v-if="item.beforeStatus || item.afterStatus" class="history__line">
                      状态：{{ statusLabel(item.beforeStatus) }} → {{ statusLabel(item.afterStatus) }}
                    </p>
                    <p v-if="item.reason" class="history__line">原因：{{ item.reason }}</p>
                  </div>
                </el-timeline-item>
              </el-timeline>

              <div v-if="historyTotal > 0" class="history__pagination">
                <el-pagination
                  :current-page="historyPageNum"
                  :page-size="historyPageSize"
                  :total="historyTotal"
                  :page-sizes="[10, 20, 50]"
                  layout="total, sizes, prev, pager, next"
                  small
                  @current-change="onHistoryPage"
                  @size-change="onHistorySize"
                />
              </div>
            </div>
          </el-tab-pane>

          <el-tab-pane label="附件资料" name="files">
            <AttachmentList
              :files="[]"
              :previewable="false"
              :downloadable="false"
              empty-description="文件服务尚未接入，接入后在此统一上传与预览"
            />
          </el-tab-pane>
        </el-tabs>
      </template>

      <el-empty v-else-if="!loading" :image-size="72" description="档案不存在或不属于当前公司" />
    </div>

    <template #footer>
      <div class="detail__footer">
        <span v-if="detail && !canEdit" class="detail__reason">
          当前状态或后端可用动作不允许编辑
        </span>
        <div class="detail__buttons">
          <el-button @click="emit('update:modelValue', false)">关 闭</el-button>
          <el-button
            v-hasPermi="['gad:base:place:edit']"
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
.detail {
  min-height: 200px;
}

.detail__head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.detail__name {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.detail__code {
  margin: 4px 0 12px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.detail__hint {
  color: var(--el-text-color-placeholder);
  font-size: 12px;
}

.detail__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.detail__reason {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.detail__buttons {
  display: flex;
  gap: 8px;
}

.history__card {
  padding: 8px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
}

.history__heading {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.history__operator,
.history__summary {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.history__line {
  margin: 6px 0 0;
  font-size: 12px;
  color: var(--el-text-color-regular);
}

.history__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
</style>
