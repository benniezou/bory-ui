import type { GadBusinessBlocker } from '@/types/gad/common/api'
import type { GadError } from '@/types/gad/common/error'

/**
 * 异常归一化（GAD-FE-04.4.1）。
 *
 * 输入可能是 Axios 错误、BORY `GadRequestError`、普通 Error，或后端 409 原始业务对象。
 * 输出只保留页面真正需要的 message / code / traceId / blockers，原始异常挂在 originalError。
 */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseStringArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined
  const rows = value.filter((item): item is string => typeof item === 'string')
  return rows.length > 0 ? rows : undefined
}

function parseBlockers(value: unknown): GadBusinessBlocker[] {
  if (!Array.isArray(value)) return []

  return value.flatMap((item): GadBusinessBlocker[] => {
    if (!isRecord(item)) return []
    const code = typeof item.code === 'string' && item.code.trim() !== ''
      ? item.code
      : 'GAD_BLOCKED'
    const message =
      typeof item.message === 'string' && item.message.trim() !== ''
        ? item.message
        : typeof item.description === 'string' && item.description.trim() !== ''
          ? item.description
          : '业务条件不满足'
    return [
      {
        code,
        message,
        description: typeof item.description === 'string' ? item.description : undefined,
        count: typeof item.count === 'number' ? item.count : undefined,
        businessType:
          typeof item.businessType === 'string' ? item.businessType : undefined,
        businessNo: typeof item.businessNo === 'string' ? item.businessNo : undefined,
        businessId: typeof item.businessId === 'string' ? item.businessId : undefined,
        relatedIds: parseStringArray(item.relatedIds),
        relatedNames: parseStringArray(item.relatedNames)
      }
    ]
  })
}

function firstRecord(...values: unknown[]): Record<string, unknown> {
  for (const value of values) {
    if (isRecord(value)) return value
  }
  return {}
}

export function normalizeGadError(error: unknown): GadError {
  const source = isRecord(error) ? error : {}
  const response = isRecord(source.response) ? source.response : {}
  const responseData = isRecord(response.data) ? response.data : {}
  const requestPayload = isRecord(source.payload) ? source.payload : {}

  // BORY 的 request 层可能抛 GadRequestError(payload)，也可能抛 AxiosError(response.data)。
  const payload = firstRecord(responseData, requestPayload, source)
  const nested = isRecord(payload.data) ? payload.data : {}

  const rawCode = payload.code ?? nested.code ?? source.code
  const code = typeof rawCode === 'string' || typeof rawCode === 'number'
    ? String(rawCode)
    : 'GAD_UNKNOWN_ERROR'

  const message =
    (typeof payload.message === 'string' && payload.message.trim() !== '' ? payload.message : '')
    || (typeof payload.msg === 'string' && payload.msg.trim() !== '' ? payload.msg : '')
    || (typeof nested.message === 'string' && nested.message.trim() !== '' ? nested.message : '')
    || (typeof source.message === 'string' && source.message.trim() !== '' ? source.message : '')
    || '操作失败，请稍后重试'

  const httpStatus =
    typeof response.status === 'number'
      ? response.status
      : typeof source.httpStatus === 'number'
        ? source.httpStatus
        : undefined

  const traceId =
    (typeof payload.traceId === 'string' && payload.traceId.trim() !== '' ? payload.traceId : '')
    || (typeof nested.traceId === 'string' && nested.traceId.trim() !== '' ? nested.traceId : '')
    || undefined

  return {
    code,
    message,
    traceId,
    httpStatus,
    blockers: parseBlockers(payload.blockers ?? nested.blockers ?? source.blockers),
    originalError: error
  }
}
