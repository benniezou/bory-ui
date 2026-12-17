import type { GadFileUploadResult } from '@/types/gad/common/file'

/**
 * 附件上传结果的纯合并函数（GAD-FE-04.4.6.4 修复）。
 *
 * 旧组件每次上传成功都执行 `[...props.modelValue, result]`。
 * 同时上传两个文件时，两个回调读到的 `props.modelValue` 可能都是空数组，
 * 后完成的那个会覆盖先完成的，表现为「上传成功但 v-model 不完整/不更新」。
 *
 * 这里按 fileId 去重合并，组件再用 pending 结果补齐父组件尚未回写的部分。
 */
export function mergeUploadResults(
  current: readonly GadFileUploadResult[],
  incoming: readonly GadFileUploadResult[]
): GadFileUploadResult[] {
  const result: GadFileUploadResult[] = []
  const index = new Map<string, number>()

  for (const item of current) {
    if (item.fileId.trim() === '' || index.has(item.fileId)) continue
    index.set(item.fileId, result.length)
    result.push(item)
  }

  for (const item of incoming) {
    if (item.fileId.trim() === '') continue
    const existing = index.get(item.fileId)
    if (existing === undefined) {
      index.set(item.fileId, result.length)
      result.push(item)
    } else {
      result[existing] = item
    }
  }

  return result
}

export function removeUploadResult(
  current: readonly GadFileUploadResult[],
  fileId: string
): GadFileUploadResult[] {
  return current.filter((item) => item.fileId !== fileId)
}
