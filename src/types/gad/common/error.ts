import type { BusinessBlocker } from './api'

/**
 * 前端统一错误形状。
 *
 * `originalError` 只用于开发排查，不展示给用户；用户只看 message 与 blockers。
 */
export interface AppError {
  code: string
  message: string
  traceId?: string
  httpStatus?: number
  blockers: BusinessBlocker[]
  originalError?: unknown
}
