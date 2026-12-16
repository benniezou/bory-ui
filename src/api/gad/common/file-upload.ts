import request from '@/utils/request'

import type {
  AttachmentBindRequest,
  AttachmentBindResult,
  FileAccess,
  FileInfo,
  FileUploadResult,
  Id
} from '@/types/gad/common/file'
import { unwrapResponse } from '@/utils/gad/common/response'

/**
 * GAD 文件服务适配层（GAD-FE-04.4.4）。
 *
 * 当前 `03-代码/backend` 没有文件 Controller，因此默认导出的是一个显式失败的实现，
 * 不会拿设计文档里的 `/api/gad/v1/common/files/*` 冒充已存在接口。
 *
 * 等 BORY 文件服务确认后，用 `createFileApi(baseUrl)` 注入真实前缀即可；
 * baseUrl 由接入方给出，不在本文件写死。
 */
export interface FileApi {
  upload: (file: File, signal?: AbortSignal) => Promise<FileUploadResult>
  getInfo: (fileId: Id) => Promise<FileInfo>
  bind: (data: AttachmentBindRequest) => Promise<AttachmentBindResult>
  unbind: (data: AttachmentBindRequest) => Promise<void>
  download: (fileId: Id) => Promise<FileAccess>
  preview: (fileId: Id) => Promise<FileAccess>
  deleteTemporary: (fileId: Id) => Promise<void>
}

export class FileServiceUnavailableError extends Error {
  constructor() {
    super('BORY 文件服务尚未接入，当前不能上传、绑定、下载或预览附件')
    this.name = 'FileServiceUnavailableError'
  }
}

function rejectUnavailable(): never {
  throw new FileServiceUnavailableError()
}

export const unavailableFileApi: FileApi = {
  upload: async () => rejectUnavailable(),
  getInfo: async () => rejectUnavailable(),
  bind: async () => rejectUnavailable(),
  unbind: async () => rejectUnavailable(),
  download: async () => rejectUnavailable(),
  preview: async () => rejectUnavailable(),
  deleteTemporary: async () => rejectUnavailable()
}

/** 未配置真实文件服务前的默认实现：明确失败，不产生假附件。 */
export const fileApi: FileApi = unavailableFileApi

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value !== '' ? value : undefined
}

async function readBlobAsJson(blob: Blob): Promise<unknown> {
  try {
    return JSON.parse(await blob.text())
  } catch {
    return null
  }
}

/**
 * 下载/预览可能是 Blob，也可能是 AjaxResult 里的短期 URL。
 * 先看 Blob 是否其实是 JSON，再按 URL / Blob 两种形态返回。
 */
async function resolveAccess(value: unknown): Promise<FileAccess> {
  if (value instanceof Blob) {
    if (value.type.includes('json')) {
      const parsed = await readBlobAsJson(value)
      if (parsed !== null) return resolveAccess(parsed)
    }
    return { blob: value, mimeType: value.type || undefined }
  }

  const unwrapped = unwrapResponse<unknown>(value)
  if (unwrapped instanceof Blob) {
    return resolveAccess(unwrapped)
  }
  if (typeof unwrapped === 'string') {
    return { url: unwrapped }
  }
  if (isRecord(unwrapped)) {
    const url = asString(
      unwrapped.url ??
        unwrapped.downloadUrl ??
        unwrapped.previewUrl ??
        unwrapped.path
    )
    const blob = unwrapped.blob instanceof Blob ? unwrapped.blob : undefined
    if (url === undefined && blob === undefined) {
      const message = asString(unwrapped.message ?? unwrapped.msg)
      if (message !== undefined) throw new Error(message)
    }
    return {
      url,
      blob,
      fileName: asString(unwrapped.fileName),
      mimeType: asString(unwrapped.mimeType),
      expiresAt: asString(unwrapped.expiresAt)
    }
  }
  throw new Error('文件服务返回了无法识别的下载/预览结果')
}

function requireUploadResult(value: unknown): FileUploadResult {
  if (!isRecord(value) || value.fileId === undefined) {
    throw new Error('上传响应缺少 fileId')
  }
  return value as unknown as FileUploadResult
}

function requireBindResult(value: unknown): AttachmentBindResult {
  if (
    !isRecord(value) ||
    !Array.isArray(value.boundFileIds) ||
    !Array.isArray(value.failedFileIds)
  ) {
    throw new Error('附件绑定响应缺少 boundFileIds / failedFileIds')
  }
  return value as unknown as AttachmentBindResult
}

/**
 * 按接入方确认的 baseUrl 创建真实文件服务客户端。
 * baseUrl 示例由接入方提供，本函数不假设具体路径。
 */
export function createFileApi(baseUrl: string): FileApi {
  const base = baseUrl.trim().replace(/\/+$/, '')
  if (base === '') {
    throw new Error('createFileApi 需要非空的 baseUrl')
  }

  return {
    async upload(file, signal) {
      const formData = new FormData()
      formData.append('file', file)
      const response = await request({
        url: `${base}/upload`,
        method: 'post',
        data: formData,
        signal
      })
      return requireUploadResult(unwrapResponse<unknown>(response))
    },

    async getInfo(fileId) {
      const response = await request({
        url: `${base}/${encodeURIComponent(fileId)}`,
        method: 'get'
      })
      return unwrapResponse<FileInfo>(response)
    },

    async bind(data) {
      const response = await request({
        url: `${base}/bind`,
        method: 'post',
        data
      })
      return requireBindResult(unwrapResponse<unknown>(response))
    },

    async unbind(data) {
      await request({
        url: `${base}/unbind`,
        method: 'post',
        data
      })
    },

    async download(fileId) {
      const response = await request({
        url: `${base}/${encodeURIComponent(fileId)}/download`,
        method: 'get',
        responseType: 'blob'
      })
      return resolveAccess(response)
    },

    async preview(fileId) {
      const response = await request({
        url: `${base}/${encodeURIComponent(fileId)}/preview`,
        method: 'get',
        responseType: 'blob'
      })
      return resolveAccess(response)
    },

    async deleteTemporary(fileId) {
      await request({
        url: `${base}/${encodeURIComponent(fileId)}/temporary`,
        method: 'delete'
      })
    }
  }
}
