<script setup lang="ts">
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, ref, watch } from 'vue'

import AttachmentList from '@/components/gad/common/upload/AttachmentList.vue'
import { hasOfficeLocationAction } from '@/api/gad/site/office-location.mappers'
import type { OfficeLocationDetail } from '@/types/gad/site/office-location'
import OfficeLocationHistory from './OfficeLocationHistory.vue'
import OfficeLocationStatusHistory from './OfficeLocationStatusHistory.vue'
import {
  formatOfficeLocationDateTime,
  officeLocationStatusLabel,
  officeLocationStatusTagType
} from '../office-location-view'

/**
 * 办公场所详情抽屉（GAD-FE-04.4.6.5）。
 *
 * 只读视图，编辑走独立表单，避免「看着看着顺手改了一笔」。
 * 四个页签：
 * 1. 基本信息：完全来自详情接口，不伪造责任人姓名、创建人姓名；
 * 2. 附件资料：有 Files 服务才展示上传/下载，没有就明确说明缺口；
 * 3. 操作历史：交给 OfficeLocationHistory，自己不做分页和请求；
 * 4. 状态历史：交给 OfficeLocationStatusHistory，单独接口 + 精确/近似标注。
 *
 * 本组件与历史相关的状态已全部下沉到子组件，自身不再持有 historyRows/statusRows，
 * 也不再出现「一个页签两份空状态」的重复渲染。
 */
const props = defineProps<{
  modelValue: boolean
  detail: OfficeLocationDetail | null
  loading?: boolean
  companyId: string
}>()

const emit = defineEmits<{
  'update:modelValue': [visible: boolean]
  edit: [row: OfficeLocationDetail]
}>()

const activeTab = ref('base')

const attachmentEnabled = computed(() => props.detail?.attachmentServiceAvailable === true)

const attachments = computed(() => props.detail?.attachments ?? [])

const attachmentEmptyText = computed(() => {
  if (attachmentEnabled.value) return '暂无附件'
  return '文件服务未接入，本页不提供上传或绑定入口'
})

const canEdit = computed(
  () =>
    props.detail !== null
    && props.detail.status !== 'CLOSED'
    && hasOfficeLocationAction(props.detail.availableActions, 'EDIT')
)

const editBlockedReason = computed(() => {
  if (!props.detail) return ''
  if (props.detail.status === 'CLOSED') return '档案已关闭，关闭后不可恢复'
  if (!hasOfficeLocationAction(props.detail.availableActions, 'EDIT')) {
    return '后端未下发编辑动作'
  }
  return ''
})

function onVisibleChange(visible: boolean): void {
  emit('update:modelValue', visible)
}

function openEdit(): void {
  if (!props.detail || !canEdit.value) return
  emit('edit', props.detail)
}

// 切档案时回到第一个页签；历史子组件靠 props 变化自行重置并重新拉取
watch(
  () => [props.modelValue, props.detail?.id],
  ([visible]: [boolean, string | undefined]) => {
    if (visible) activeTab.value = 'base'
  }
)
</script>

<template>
  <el-drawer
    :model-value="modelValue"
    title="办公场所详情"
    size="760px"
    append-to-body
    @update:model-value="onVisibleChange"
  >
    <div v-loading="loading" class="detail">
      <template v-if="detail">
        <div class="detail__head">
          <h3 class="detail__name">{{ detail.officeLocationName }}</h3>
          <el-tag :type="officeLocationStatusTagType(detail.status)" size="small">
            {{ officeLocationStatusLabel(detail.status) }}
          </el-tag>
        </div>
        <p class="detail__code">
          {{ detail.officeLocationNo }}
        </p>

        <el-tabs v-model="activeTab">
          <el-tab-pane label="基本信息" name="base">
            <el-descriptions :column="2" border size="small">
              <el-descriptions-item label="场所编号">
                {{ detail.officeLocationNo }}
              </el-descriptions-item>
              <el-descriptions-item label="场所名称">
                {{ detail.officeLocationName }}
              </el-descriptions-item>
              <el-descriptions-item label="场所用途">
                {{ detail.purposeName || detail.purposeCode }}
              </el-descriptions-item>
              <el-descriptions-item label="关联地点" :span="2">
                <template v-if="detail.locationName">{{ detail.locationName }}</template>
<GadRefLabel v-else kind="location" :value="detail.locationId" />
              </el-descriptions-item>
              <el-descriptions-item label="场所类型">
                {{ detail.siteType || '—' }}
              </el-descriptions-item>
              <el-descriptions-item label="详细地址">
                {{ detail.addressDescription || '—' }}
              </el-descriptions-item>
              <el-descriptions-item label="责任人">
                <template v-if="detail.responsibleEmployeeName">{{ detail.responsibleEmployeeName }}</template>
<GadRefLabel v-else kind="employee" :value="detail.responsibleEmployeeId" />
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
                {{ formatOfficeLocationDateTime(detail.createdAt) }}
              </el-descriptions-item>
              <el-descriptions-item label="最近修改">
                {{ formatOfficeLocationDateTime(detail.updatedAt) }}
              </el-descriptions-item>
              <el-descriptions-item v-if="detail.suspendedAt" label="暂停时间">
                {{ formatOfficeLocationDateTime(detail.suspendedAt) }}
              </el-descriptions-item>
              <el-descriptions-item v-if="detail.closedAt" label="关闭时间">
                {{ formatOfficeLocationDateTime(detail.closedAt) }}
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

          <el-tab-pane label="附件资料" name="files">
            <el-alert
              v-if="!attachmentEnabled"
              type="warning"
              :closable="false"
              show-icon
              title="文件服务尚未接入"
              description="后端没有办公场所附件关系接口，本页不提供假上传、假绑定或假下载入口。"
              class="detail__alert"
            />
            <AttachmentList
              :files="attachments"
              :previewable="attachmentEnabled"
              :downloadable="attachmentEnabled"
              :empty-description="attachmentEmptyText"
            />
          </el-tab-pane>

          <el-tab-pane label="操作历史" name="history">
            <OfficeLocationHistory
              v-if="activeTab === 'history'"
              :office-location-id="detail.id"
              :company-id="companyId"
            />
          </el-tab-pane>

          <el-tab-pane label="状态历史" name="status-history">
            <OfficeLocationStatusHistory
              v-if="activeTab === 'status-history'"
              :office-location-id="detail.id"
              :company-id="companyId"
            />
          </el-tab-pane>
        </el-tabs>
      </template>

      <el-empty v-else-if="!loading" :image-size="72" description="档案不存在" />
    </div>

    <template #footer>
      <div class="detail__footer">
        <span v-if="editBlockedReason" class="detail__reason">{{ editBlockedReason }}</span>
        <div class="detail__buttons">
          <el-button @click="onVisibleChange(false)">关 闭</el-button>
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

.detail__alert {
  margin-bottom: 12px;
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
</style>
