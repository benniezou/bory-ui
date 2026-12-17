<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage, type UploadRawFile } from 'element-plus'

import GadAttachmentStatus from './AttachmentStatus.vue'
import type { GadFileUploadResult } from '@/types/gad/common/file'
import { mergeUploadResults, removeUploadResult } from '@/utils/gad/file-model'
import { normalizeGadError } from '@/utils/gad/error-normalizer'

/**
 * GAD 附件上传组件（GAD-FE-04.4.4）。
 *
 * 两种用法：
 * 1. 不传 uploader：只做前端校验，抛出 `upload` 事件，由父页面调用统一文件服务；
 * 2. 传 uploader：组件内部执行上传、维护上传中任务，成功后通过 v-model 回传临时文件。
 *
 * 无论哪种方式，真正的文件名/MIME/大小校验都在后端，前端检查只是提前拦截。
 */
const props = withDefaults(
  defineProps<{
    modelValue?: GadFileUploadResult[]
    uploader?: (file: File, signal?: AbortSignal) => Promise<GadFileUploadResult>
    disabled?: boolean
    maxCount?: number
    maxFileSize?: number
    accept?: string
    multiple?: boolean
  }>(),
  {
    modelValue: () => [],
    disabled: false,
    maxCount: 10,
    maxFileSize: 20 * 1024 * 1024,
    accept: '.pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg',
    multiple: true
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: GadFileUploadResult[]]
  upload: [file: File]
  remove: [fileId: string]
  error: [error: unknown]
}>()

interface UploadTask {
  key: number
  fileName: string
  controller: AbortController
}

const tasks = ref<UploadTask[]>([])
/**
 * 已经上传成功、但父组件 v-model 尚未回写的临时结果。
 * 并发上传时只用 props.modelValue 拼接会互相覆盖，pending 保证不丢结果。
 */
const pendingResults = ref<GadFileUploadResult[]>([])
let taskKey = 0

const displayFiles = computed(() =>
  mergeUploadResults(props.modelValue, pendingResults.value)
)
const fileCount = computed(() => displayFiles.value.length)
const uploading = computed(() => tasks.value.length > 0)
const reachedLimit = computed(
  () => fileCount.value + tasks.value.length >= props.maxCount
)
const uploadDisabled = computed(() => props.disabled || reachedLimit.value)

watch(
  () => props.modelValue,
  (value: GadFileUploadResult[]) => {
    if (value.length === 0) {
      pendingResults.value = []
      return
    }
    const acceptedIds = new Set(value.map((item: GadFileUploadResult) => item.fileId))
    pendingResults.value = pendingResults.value.filter(
      (item: GadFileUploadResult) => !acceptedIds.has(item.fileId)
    )
  },
  { deep: true }
)

function formatSize(size: number): string {
  if (size >= 1024 * 1024) return `${(size / 1024 / 1024).toFixed(1)} MB`
  if (size >= 1024) return `${Math.round(size / 1024)} KB`
  return `${size} B`
}

async function startUpload(file: File): Promise<void> {
  const key = ++taskKey
  const controller = new AbortController()
  tasks.value = [...tasks.value, { key, fileName: file.name, controller }]

  try {
    const result = await props.uploader?.(file, controller.signal)
    if (result === undefined) return
    if (controller.signal.aborted) return
    pendingResults.value = mergeUploadResults(pendingResults.value, [result])
    emit(
      'update:modelValue',
      mergeUploadResults(props.modelValue, pendingResults.value)
    )
  } catch (error) {
    if (controller.signal.aborted) return
    ElMessage.error(normalizeGadError(error).message || '附件上传失败')
    emit('error', error)
  } finally {
    tasks.value = tasks.value.filter((item: UploadTask) => item.key !== key)
  }
}

function beforeUpload(file: UploadRawFile): boolean {
  if (reachedLimit.value) {
    ElMessage.warning('附件数量已达到上限')
    return false
  }
  if (file.size > props.maxFileSize) {
    ElMessage.warning(`文件大小超过 ${formatSize(props.maxFileSize)} 限制`)
    return false
  }

  if (props.uploader) {
    void startUpload(file)
  } else {
    emit('upload', file)
  }
  return false
}

function cancelUpload(task: UploadTask): void {
  task.controller.abort()
  tasks.value = tasks.value.filter((item: UploadTask) => item.key !== task.key)
}

function removeFile(fileId: string): void {
  pendingResults.value = removeUploadResult(pendingResults.value, fileId)
  emit('update:modelValue', removeUploadResult(displayFiles.value, fileId))
  emit('remove', fileId)
}
</script>

<template>
  <div class="gad-file-upload">
    <el-upload
      :show-file-list="false"
      :disabled="uploadDisabled"
      :accept="accept"
      :multiple="multiple"
      :limit="Math.max(0, maxCount - fileCount)"
      :before-upload="beforeUpload"
    >
      <el-button type="primary" plain :disabled="uploadDisabled">
        上传附件
      </el-button>
    </el-upload>

    <p class="gad-file-upload__tip">
      最多 {{ maxCount }} 个文件，单个文件不超过 {{ formatSize(maxFileSize) }}
    </p>

    <div v-if="uploading" class="gad-file-upload__tasks">
      <div v-for="task in tasks" :key="task.key" class="gad-file-upload__task">
        <span class="gad-file-upload__name">{{ task.fileName }}</span>
        <el-tag type="primary" effect="plain" size="small">上传中</el-tag>
        <el-button link type="danger" size="small" @click="cancelUpload(task)">
          取消
        </el-button>
      </div>
    </div>

    <div v-for="item in displayFiles" :key="item.fileId" class="gad-file-upload__item">
      <span class="gad-file-upload__name">{{ item.originalName }}</span>
      <GadAttachmentStatus status="TEMPORARY" />
      <el-button link type="danger" size="small" @click="removeFile(item.fileId)">
        移除
      </el-button>
    </div>
  </div>
</template>

<style scoped>
.gad-file-upload {
  width: 100%;
}

.gad-file-upload__tip {
  margin: 4px 0 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--el-text-color-secondary);
}

.gad-file-upload__tasks,
.gad-file-upload__item {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 28px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.gad-file-upload__task {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
}

.gad-file-upload__name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
