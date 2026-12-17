<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'

import type { GadFileAccess, GadFileInfo, GadId } from '@/types/gad/common/file'
import { normalizeGadError } from '@/utils/gad/error-normalizer'

/**
 * GAD 附件预览（GAD-FE-04.4.4）。
 *
 * 预览必须使用后端授权地址或 Blob，不在前端拼对象存储永久地址。
 * 图片/PDF 可直接内嵌；Office 文件只有文件服务明确返回可预览地址时才内嵌，
 * 否则只提供下载，不假装前端能解析 docx/xlsx。
 */
const props = withDefaults(
  defineProps<{
    modelValue: boolean
    file?: GadFileInfo | null
    access?: GadFileAccess | null
    previewLoader?: (fileId: GadId) => Promise<GadFileAccess>
    loading?: boolean
    error?: string | null
  }>(),
  {
    file: null,
    access: null,
    loading: false,
    error: null
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  download: [file: GadFileInfo]
}>()

const localAccess = ref<GadFileAccess | null>(null)
const localLoading = ref(false)
const localError = ref<string | null>(null)
const objectUrl = ref('')
let previewSequence = 0

const displayAccess = computed(() => props.access ?? localAccess.value)
const isLoading = computed(() => props.loading || localLoading.value)
const errorText = computed(() => props.error ?? localError.value)
const effectiveUrl = computed(() => displayAccess.value?.url ?? objectUrl.value)
const fileName = computed(() => props.file?.originalName ?? displayAccess.value?.fileName ?? '')

const canEmbed = computed(() => {
  if (effectiveUrl.value === '' || !props.file) return false
  if (props.file.status === 'EXPIRED') return false
  if (props.file.category === 'IMAGE' || props.file.category === 'PDF') return true
  if (
    (props.file.category === 'DOCUMENT' || props.file.category === 'SPREADSHEET') &&
    props.file.previewAvailable
  ) {
    return true
  }
  return false
})

const canDownload = computed(
  () => props.file !== null && props.file.status !== 'EXPIRED'
)

const unsupportedText = computed(() => {
  if (props.file === null) return '没有可预览的文件'
  if (props.file.category === 'DOCUMENT' || props.file.category === 'SPREADSHEET') {
    return 'Office 文件需要文件服务返回授权预览地址；当前只能下载后查看'
  }
  return '该文件类型不支持在线预览，请下载后查看'
})

function releaseObjectUrl(): void {
  if (objectUrl.value !== '') {
    URL.revokeObjectURL(objectUrl.value)
    objectUrl.value = ''
  }
}

function syncObjectUrl(value: GadFileAccess | null): void {
  releaseObjectUrl()
  if (value?.blob) {
    objectUrl.value = URL.createObjectURL(value.blob)
  }
}

watch(displayAccess, syncObjectUrl, { immediate: true })

async function loadPreview(): Promise<void> {
  if (props.access || props.file === null || props.previewLoader === undefined) return
  const sequence = ++previewSequence
  localLoading.value = true
  localError.value = null
  try {
    const access = await props.previewLoader(props.file.fileId)
    if (sequence !== previewSequence) return
    localAccess.value = access
  } catch (error) {
    if (sequence !== previewSequence) return
    localError.value = normalizeGadError(error).message || '预览地址加载失败'
  } finally {
    if (sequence === previewSequence) {
      localLoading.value = false
    }
  }
}

watch(
  () => props.modelValue,
  (visible: boolean) => {
    if (!visible) {
      previewSequence++
      localLoading.value = false
      return
    }
    localAccess.value = null
    localError.value = null
    if (props.access !== null) {
      syncObjectUrl(props.access)
    } else {
      void loadPreview()
    }
  }
)

watch(
  () => props.file?.fileId,
  () => {
    localAccess.value = null
    localError.value = null
    if (!props.modelValue) return
    if (props.access !== null) {
      syncObjectUrl(props.access)
    } else {
      void loadPreview()
    }
  }
)

onBeforeUnmount(() => {
  releaseObjectUrl()
})

function close(): void {
  emit('update:modelValue', false)
}

function handleVisibleChange(value: boolean): void {
  emit('update:modelValue', value)
}

function handleDownload(): void {
  if (props.file) emit('download', props.file)
}
</script>

<template>
  <el-dialog
    :model-value="modelValue"
    :title="fileName === '' ? '附件预览' : `预览：${fileName}`"
    width="min(920px, 92vw)"
    append-to-body
    destroy-on-close
    @update:model-value="handleVisibleChange"
    @closed="releaseObjectUrl"
  >
    <div v-if="isLoading" class="gad-file-preview__state">预览地址加载中…</div>
    <div v-else-if="errorText" class="gad-file-preview__state is-error">{{ errorText }}</div>
    <div v-else-if="canEmbed" class="gad-file-preview__content">
      <img
        v-if="file?.category === 'IMAGE'"
        class="gad-file-preview__image"
        :src="effectiveUrl"
        :alt="fileName"
      />
      <iframe
        v-else
        class="gad-file-preview__frame"
        :src="effectiveUrl"
        :title="fileName"
      />
    </div>
    <el-empty v-else :image-size="72" :description="unsupportedText" />

    <template #footer>
      <el-button @click="close">关闭</el-button>
      <el-button type="primary" :disabled="!canDownload" @click="handleDownload">
        下载
      </el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.gad-file-preview__state {
  padding: 32px 0;
  text-align: center;
  color: var(--el-text-color-secondary);
}

.gad-file-preview__state.is-error {
  color: var(--el-color-danger);
}

.gad-file-preview__content {
  display: flex;
  justify-content: center;
  max-height: 68vh;
  overflow: auto;
}

.gad-file-preview__image {
  max-width: 100%;
  max-height: 68vh;
  object-fit: contain;
}

.gad-file-preview__frame {
  width: 100%;
  height: 68vh;
  border: 0;
}
</style>
