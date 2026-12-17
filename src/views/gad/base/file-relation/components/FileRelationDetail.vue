<script setup lang="ts">
import {
  coverLabel,
  fileRelationStatusLabel,
  fileRelationStatusTagType,
  formatFileSize,
  type FileRelationVO
} from '@/types/gad/base/file-relation'
import { formatDateTime } from '@/utils/gad/common/display'

/**
 * 附件关联详情抽屉（只读）。
 */
defineProps<{
  modelValue: boolean
  detail: FileRelationVO | null
  loading?: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [visible: boolean]
}>()
</script>

<template>
  <el-drawer
    :model-value="modelValue"
    title="附件关联详情"
    size="720px"
    append-to-body
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div v-loading="loading" class="fr-detail">
      <template v-if="detail">
        <div class="fr-detail__head">
          <h3 class="fr-detail__name">{{ detail.fileName }}</h3>
          <el-tag :type="fileRelationStatusTagType(detail.relationStatus)" size="small">
            {{ fileRelationStatusLabel(detail.relationStatus) }}
          </el-tag>
        </div>
        <p class="fr-detail__sub">
          {{ detail.businessDomain }} / {{ detail.businessType }} / {{ detail.businessId }}
        </p>

        <el-descriptions :column="2" border size="small">
          <el-descriptions-item label="关联ID">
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
          <el-descriptions-item label="文件ID">
            {{ detail.fileId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="附件分类">
            {{ detail.fileCategory || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="文件名称">
            {{ detail.fileName || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="文件扩展名">
            {{ detail.fileExtension || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="MIME 类型">
            {{ detail.mimeType || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="文件大小">
            <template v-if="detail.fileSize !== null && detail.fileSize !== undefined && detail.fileSize !== ''">
              {{ formatFileSize(detail.fileSize) }}（{{ detail.fileSize }} 字节）
            </template>
            <template v-else>—</template>
          </el-descriptions-item>
          <el-descriptions-item label="附件版本">
            {{ detail.fileVersion !== null && detail.fileVersion !== undefined ? `v${detail.fileVersion}` : '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="是否封面">
            {{ coverLabel(detail.isCover) }}
          </el-descriptions-item>
          <el-descriptions-item label="关联状态">
            {{ fileRelationStatusLabel(detail.relationStatus) }}
          </el-descriptions-item>
          <el-descriptions-item label="上传人 ID">
            {{ detail.createdBy || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="关联时间">
            {{ formatDateTime(detail.createdAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="修改人 ID">
            {{ detail.updatedBy || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="修改时间">
            {{ formatDateTime(detail.updatedAt) }}
          </el-descriptions-item>
        </el-descriptions>
      </template>

      <el-empty v-else-if="!loading" :image-size="72" description="附件关联不存在或不属于当前公司" />
    </div>

    <template #footer>
      <div class="fr-detail__footer">
        <el-button @click="emit('update:modelValue', false)">关 闭</el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.fr-detail {
  min-height: 180px;
}

.fr-detail__head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.fr-detail__name {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  word-break: break-all;
}

.fr-detail__sub {
  margin: 4px 0 12px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  word-break: break-all;
}

.fr-detail__footer {
  display: flex;
  justify-content: flex-end;
}
</style>
