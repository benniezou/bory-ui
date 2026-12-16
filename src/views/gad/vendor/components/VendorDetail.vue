<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import { getVendor } from '@/api/gad/vendor/vendor'
import type {
  VendorContactInfo,
  VendorDetail,
  VendorDetailView
} from '@/types/gad/vendor/vendor'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import {
  VENDOR_ACTION_PERMISSIONS,
  canRunVendorAction,
  vendorActionDisabledReason,
  vendorStatusLabel,
  vendorStatusTagType
} from '../vendor-page'
import VendorBlockerCard from './VendorBlockerCard.vue'
import VendorContactInfoPanel from './VendorContactInfo.vue'
import VendorContractList from './VendorContractList.vue'
import VendorHistory from './VendorHistory.vue'
import VendorStatusHistory from './VendorStatusHistory.vue'
import VendorSupplierInfo from './VendorSupplierInfo.vue'

/**
 * 行政服务商详情（GAD-FE-04.4.7.5）。
 *
 * 边界：
 * - 只读聚合：供应商主档、关联合同都由各自模块维护，这里不改写；
 * - 附件没有持久化（`gad_service_provider` 无附件列/关系表），
 *   `attachmentServiceAvailable` 为假时不提供任何上传或预览入口，
 *   绝不用「刷新详情」冒充预览；
 * - 编辑按钮由后端 `availableActions` + 权限码共同决定，不看单个字符串。
 */
const props = defineProps<{
  modelValue: boolean
  companyId: string
  vendorId?: string
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'edit', id: string): void
  (e: 'refresh'): void
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value)
})

const loading = ref(false)
const loadError = ref('')
const detail = ref<VendorDetailView>()

let requestSeq = 0

/** 主表三列联系人 → 展示模型；职位/启用状态后端未提供，保持 undefined */
function buildContactInfo(source: VendorDetail): VendorContactInfo | undefined {
  const hasValue =
    (source.contactName ?? '') !== '' ||
    (source.contactPhone ?? '') !== '' ||
    (source.contactEmail ?? '') !== ''
  if (!hasValue) return undefined
  return {
    contactName: source.contactName,
    mobile: source.contactPhone,
    telephone: source.contactPhone,
    email: source.contactEmail,
    active: undefined
  }
}

function toDetailView(source: VendorDetail): VendorDetailView {
  return {
    ...source,
    primaryContact: buildContactInfo(source)
  }
}

async function loadDetail(): Promise<void> {
  const id = props.vendorId
  if (!id || props.companyId === '') return

  const seq = requestSeq + 1
  requestSeq = seq
  loading.value = true
  loadError.value = ''

  try {
    const result = await getVendor(id, props.companyId)
    if (seq !== requestSeq) return
    detail.value = toDetailView(result)
  } catch (error) {
    if (seq !== requestSeq) return
    detail.value = undefined
    loadError.value = normalizeError(error).message
  } finally {
    if (seq === requestSeq) loading.value = false
  }
}

const statusText = computed(() => vendorStatusLabel(detail.value?.status))
const statusTagType = computed(() => vendorStatusTagType(detail.value?.status))

const editPermission = VENDOR_ACTION_PERMISSIONS.EDIT ?? ''

const canEdit = computed(() => {
  const current = detail.value
  if (!current) return false
  return canRunVendorAction({
    actionCode: 'EDIT',
    permission: editPermission,
    hasPermission: checkPermi([editPermission]),
    availableActions: current.availableActions ?? [],
    loading: loading.value,
    status: current.status
  })
})

const editDisabledReason = computed(() => {
  const current = detail.value
  if (!current) return '详情未加载'
  return vendorActionDisabledReason({
    actionCode: 'EDIT',
    permission: editPermission,
    hasPermission: checkPermi([editPermission]),
    availableActions: current.availableActions ?? [],
    status: current.status
  })
})

/** 附件服务是否可用；后端没给就按不可用处理，不显示入口 */
const attachmentEnabled = computed(() => detail.value?.attachmentServiceAvailable === true)

function handleEdit(): void {
  const id = props.vendorId
  if (!id || !canEdit.value) return
  emit('edit', id)
}

function handleClosed(): void {
  emit('refresh')
}

watch(
  () => [props.modelValue, props.vendorId, props.companyId] as const,
  ([isVisible]: [boolean, string | undefined, string]) => {
    if (!isVisible) {
      requestSeq += 1
      detail.value = undefined
      loadError.value = ''
      return
    }
    void loadDetail()
  },
  { immediate: true }
)
</script>

<template>
  <el-drawer
    v-model="visible"
    title="行政服务商详情"
    size="900px"
    destroy-on-close
    @closed="handleClosed"
  >
    <div v-loading="loading" class="provider-detail">
      <el-empty v-if="!loading && loadError !== ''" :image-size="72" :description="loadError">
        <el-button size="small" @click="loadDetail">重试</el-button>
      </el-empty>

      <el-empty
        v-else-if="!loading && !detail"
        :image-size="72"
        description="暂无服务商详情"
      />

      <template v-else-if="detail">
        <el-card shadow="never" class="provider-detail__card">
          <template #header>
            <div class="provider-detail__header">
              <div>
                <strong class="provider-detail__name">{{ detail.providerName }}</strong>
                <div class="provider-detail__code">{{ detail.providerCode }}</div>
              </div>
              <el-tag :type="statusTagType" size="small">{{ statusText }}</el-tag>
            </div>
          </template>

          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="所属公司">
              {{ detail.companyName || detail.companyId }}
            </el-descriptions-item>
            <el-descriptions-item label="供应商">
              {{ detail.supplierName || (detail.supplierId ? `供应商 ${detail.supplierId}` : '—') }}
            </el-descriptions-item>
            <el-descriptions-item label="服务商分类">
              {{ detail.serviceCategoryName || detail.serviceCategory || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="联系电话">
              {{ detail.contactPhone || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="联系邮箱">
              {{ detail.contactEmail || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="更新时间">
              {{ formatDateTime(detail.updatedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="服务区域">
              {{ detail.serviceArea || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="服务范围">
              {{ detail.serviceScope || '—' }}
            </el-descriptions-item>
            <el-descriptions-item v-if="detail.qualificationNote" label="资质说明" :span="2">
              {{ detail.qualificationNote }}
            </el-descriptions-item>
            <el-descriptions-item v-if="detail.remark" label="备注" :span="2">
              {{ detail.remark }}
            </el-descriptions-item>
          </el-descriptions>
        </el-card>

        <VendorBlockerCard :blockers="detail.blockers" />

        <VendorSupplierInfo
          :data="detail.supplierReference"
          :supplier-id="detail.supplierId"
        />

        <VendorContactInfoPanel :data="detail.primaryContact" />

        <el-card shadow="never" class="provider-detail__card">
          <template #header>
            <div class="provider-detail__header">
              <strong>附件</strong>
              <el-tag type="info" size="small">未接入文件服务</el-tag>
            </div>
          </template>

          <el-alert
            v-if="!attachmentEnabled"
            type="info"
            :closable="false"
            show-icon
            title="服务商档案暂无附件持久化能力（表内无附件列与附件关系表），上传与预览入口在本期不提供。"
          />

          <el-empty v-else-if="(detail.attachments?.length ?? 0) === 0" :image-size="56" description="暂无附件" />

          <div v-else>
            <div v-for="file in detail.attachments" :key="file.fileId" class="provider-detail__attachment">
              <span>{{ file.fileName }}</span>
              <span class="provider-detail__attachment-meta">{{ file.fileSize }} B</span>
            </div>
            <p class="provider-detail__hint">
              附件预览需接入统一文件服务的授权预览地址，本期不提供占位按钮。
            </p>
          </div>
        </el-card>

        <VendorContractList
          :vendor-id="detail.id"
          :company-id="detail.companyId"
        />

        <VendorStatusHistory
          :vendor-id="detail.id"
          :company-id="detail.companyId"
        />

        <VendorHistory :vendor-id="detail.id" :company-id="detail.companyId" />
      </template>
    </div>

    <template #footer>
      <div class="provider-detail__footer">
        <el-button @click="visible = false">关闭</el-button>
        <el-tooltip :content="editDisabledReason" :disabled="canEdit" placement="top">
          <span>
            <el-button type="primary" :disabled="!canEdit" @click="handleEdit">
              编辑档案
            </el-button>
          </span>
        </el-tooltip>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.provider-detail {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: 200px;
}

.provider-detail__card {
  margin-bottom: 0;
}

.provider-detail__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.provider-detail__name {
  font-size: 15px;
}

.provider-detail__code {
  margin-top: 4px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.provider-detail__attachment {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 0;
  border-bottom: 1px solid var(--el-border-color-lighter);
  font-size: 13px;
}

.provider-detail__attachment-meta {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.provider-detail__hint {
  margin: 8px 0 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.provider-detail__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
