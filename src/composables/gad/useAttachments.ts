import { computed, ref } from 'vue'

import { gadFileApi, type GadFileApi } from '@/api/gad/common/file-upload'
import type {
  GadAttachmentBindResult,
  GadFileCategory,
  GadFileInfo,
  GadFileUploadResult,
  GadId
} from '@/types/gad/common/file'

export class GadAttachmentBindError extends Error {
  readonly businessId: GadId
  readonly boundFileIds: GadId[]
  readonly failedFileIds: GadId[]

  constructor(businessId: GadId, result: GadAttachmentBindResult) {
    super(`有 ${result.failedFileIds.length} 个附件绑定失败`)
    this.name = 'GadAttachmentBindError'
    this.businessId = businessId
    this.boundFileIds = [...result.boundFileIds]
    this.failedFileIds = [...result.failedFileIds]
  }
}

function extensionOf(name: string): string {
  const index = name.lastIndexOf('.')
  return index >= 0 ? name.slice(index + 1).toLowerCase() : ''
}

function categoryOf(name: string, mimeType: string): GadFileCategory {
  const extension = extensionOf(name)
  if (mimeType.startsWith('image/')) return 'IMAGE'
  if (mimeType === 'application/pdf' || extension === 'pdf') return 'PDF'
  if (['doc', 'docx', 'rtf', 'txt'].includes(extension)) return 'DOCUMENT'
  if (['xls', 'xlsx', 'csv'].includes(extension)) return 'SPREADSHEET'
  return 'OTHER'
}

function toFileInfo(file: File, result: GadFileUploadResult): GadFileInfo {
  const category = categoryOf(file.name, file.type)
  return {
    fileId: result.fileId,
    fileName: result.fileName || file.name,
    originalName: result.originalName || file.name,
    extension: extensionOf(result.originalName || file.name),
    mimeType: file.type || 'application/octet-stream',
    fileSize: file.size,
    category,
    status: 'TEMPORARY',
    // Office 在线预览需要文件服务返回授权预览地址；前端不能自己拼公网地址。
    previewAvailable: category === 'IMAGE' || category === 'PDF',
    uploadedAt: new Date().toISOString()
  }
}

/**
 * GAD 附件管理（GAD-FE-04.4.4）。
 *
 * 关键约束：
 * - 上传成功只得到临时文件，业务单据保存成功后才绑定；
 * - 绑定部分失败必须抛 `GadAttachmentBindError`，不能显示全部成功；
 * - 只清理当前 composable 持有的临时文件，不碰其他业务/其他用户的附件；
 * - 组件卸载不等于业务取消，因此这里不在 onScopeDispose 自动删除临时文件。
 */
export function useAttachments(api: GadFileApi = gadFileApi) {
  const files = ref<GadFileInfo[]>([])
  const temporaryIds = ref<GadId[]>([])
  const uploadingCount = ref(0)
  const binding = ref(false)
  const cleanupFailedIds = ref<GadId[]>([])

  const fileIds = computed(() => files.value.map((item: GadFileInfo) => item.fileId))
  const uploading = computed(() => uploadingCount.value > 0)
  const hasTemporaryFiles = computed(() => temporaryIds.value.length > 0)

  function setFiles(value: GadFileInfo[]): void {
    files.value = [...value]
  }

  async function upload(file: File): Promise<GadFileUploadResult> {
    uploadingCount.value += 1
    try {
      const result = await api.upload(file)
      if (!temporaryIds.value.includes(result.fileId)) {
        temporaryIds.value = [...temporaryIds.value, result.fileId]
      }
      if (!files.value.some((item: GadFileInfo) => item.fileId === result.fileId)) {
        files.value = [...files.value, toFileInfo(file, result)]
      }
      return result
    } finally {
      uploadingCount.value = Math.max(0, uploadingCount.value - 1)
    }
  }

  async function bind(
    businessType: string,
    businessId: GadId
  ): Promise<GadAttachmentBindResult | null> {
    if (businessType.trim() === '') {
      throw new Error('业务类型不能为空')
    }
    if (businessId === '') {
      throw new Error('业务单据ID不能为空')
    }
    if (temporaryIds.value.length === 0) {
      return null
    }

    binding.value = true
    try {
      const requestedIds = [...temporaryIds.value]
      const result = await api.bind({
        businessType,
        businessId,
        fileIds: requestedIds
      })

      const boundIds = new Set(result.boundFileIds)
      temporaryIds.value = temporaryIds.value.filter((id: GadId) => !boundIds.has(id))
      files.value = files.value.map((item: GadFileInfo) =>
        boundIds.has(item.fileId) ? { ...item, status: 'BOUND' } : item
      )

      if (result.failedFileIds.length > 0) {
        throw new GadAttachmentBindError(businessId, result)
      }
      return result
    } finally {
      binding.value = false
    }
  }

  /**
   * 只删除当前页面上传、尚未绑定的临时文件。
   * 已绑定附件必须走业务解绑/删除流程，不能从这里直接删。
   */
  async function removeTemporary(fileId: GadId): Promise<boolean> {
    if (!temporaryIds.value.includes(fileId)) {
      return false
    }
    await api.deleteTemporary(fileId)
    temporaryIds.value = temporaryIds.value.filter((id: GadId) => id !== fileId)
    files.value = files.value.filter((item: GadFileInfo) => item.fileId !== fileId)
    return true
  }

  /**
   * 取消业务时清理本页面临时附件；失败时保留在列表里，等待重试或服务端过期回收。
   */
  async function cleanupTemporary(): Promise<GadId[]> {
    const ids = [...temporaryIds.value]
    const failed: GadId[] = []

    for (const fileId of ids) {
      try {
        await api.deleteTemporary(fileId)
        temporaryIds.value = temporaryIds.value.filter((id: GadId) => id !== fileId)
        files.value = files.value.filter((item: GadFileInfo) => item.fileId !== fileId)
      } catch {
        failed.push(fileId)
      }
    }

    cleanupFailedIds.value = failed
    return failed
  }

  return {
    files,
    fileIds,
    temporaryIds,
    uploading,
    uploadingCount,
    binding,
    hasTemporaryFiles,
    cleanupFailedIds,
    upload,
    bind,
    setFiles,
    removeTemporary,
    cleanupTemporary
  }
}
