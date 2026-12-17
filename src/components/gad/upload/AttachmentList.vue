<script setup lang="ts">
import { computed } from 'vue'

import GadAttachmentStatus from './AttachmentStatus.vue'
import type { GadFileInfo } from '@/types/gad/common/file'

/**
 * GAD 附件列表（GAD-FE-04.4.4）。
 *
 * 只展示服务端返回的状态，不根据文件名或前端上传结果推断“已绑定”。
 * 预览/下载/删除动作都只抛事件，权限和业务绑定由后端最终校验。
 */
const props = withDefaults(
  defineProps<{
    files?: GadFileInfo[]
    loading?: boolean
    disabled?: boolean
    previewable?: boolean
    downloadable?: boolean
    removable?: boolean
    emptyDescription?: string
  }>(),
  {
    files: () => [],
    loading: false,
    disabled: false,
    previewable: true,
    downloadable: true,
    removable: false,
    emptyDescription: '暂无附件'
  }
)

const emit = defineEmits<{
  preview: [file: GadFileInfo]
  download: [file: GadFileInfo]
  remove: [file: GadFileInfo]
}>()

const rows = computed(() => props.files)

function formatSize(size: number): string {
  if (size >= 1024 * 1024) return `${(size / 1024 / 1024).toFixed(1)} MB`
  if (size >= 1024) return `${Math.round(size / 1024)} KB`
  return `${size} B`
}

function formatTime(value?: string): string {
  if (!value) return '—'
  return value.replace('T', ' ').slice(0, 19)
}

function canPreview(file: GadFileInfo): boolean {
  return props.previewable && file.previewAvailable && file.status !== 'EXPIRED'
}

function canDownload(file: GadFileInfo): boolean {
  return props.downloadable && file.status !== 'EXPIRED'
}

function canRemove(file: GadFileInfo): boolean {
  return props.removable && (file.status === 'TEMPORARY' || file.status === 'FAILED')
}
</script>

<template>
  <el-table
    v-loading="loading"
    :data="rows"
    row-key="fileId"
    size="small"
    border
    :empty-text="emptyDescription"
  >
    <el-table-column prop="originalName" label="文件名" min-width="220" show-overflow-tooltip />
    <el-table-column label="类型" width="90">
      <template #default="{ row }">
        <span>{{ row.category }}</span>
      </template>
    </el-table-column>
    <el-table-column label="大小" width="100">
      <template #default="{ row }">{{ formatSize(row.fileSize) }}</template>
    </el-table-column>
    <el-table-column label="状态" width="100">
      <template #default="{ row }">
        <GadAttachmentStatus :status="row.status" />
      </template>
    </el-table-column>
    <el-table-column label="上传时间" width="170">
      <template #default="{ row }">{{ formatTime(row.uploadedAt) }}</template>
    </el-table-column>
    <el-table-column label="操作" width="180" fixed="right">
      <template #default="{ row }">
        <el-button
          v-if="previewable"
          link
          type="primary"
          size="small"
          :disabled="disabled || !canPreview(row)"
          @click="emit('preview', row)"
        >
          预览
        </el-button>
        <el-button
          v-if="downloadable"
          link
          type="primary"
          size="small"
          :disabled="disabled || !canDownload(row)"
          @click="emit('download', row)"
        >
          下载
        </el-button>
        <el-button
          v-if="removable"
          link
          type="danger"
          size="small"
          :disabled="disabled || !canRemove(row)"
          @click="emit('remove', row)"
        >
          移除
        </el-button>
      </template>
    </el-table-column>
  </el-table>
</template>
