import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type {
  CodeSequenceCreatePayload,
  CodeSequenceNextPayload,
  CodeSequenceNextVO,
  CodeSequenceQuery,
  CodeSequenceUpdatePayload,
  CodeSequenceVO
} from '@/types/gad/base/code-sequence'
import type { PageResult } from '@/types/gad/common/api'

/**
 * GAD-01 公共编码流水 API（`GadCodeSequenceController`，基路径 `/gad/base/code-sequence`）。
 *
 * - 流水范围 GLOBAL（集团级，companyId 必须为空）或 COMPANY（公司级，companyId 必填）；
 * - 修改仅允许调整 codePrefix/stepValue，并必须携带当前 versionNo 乐观锁；
 * - 生成下一编码走事务行锁、只增不减、不回收，编码为 codePrefix + currentValue；
 * - 后端控制器未声明 Idempotency-Key，写请求仅依赖统一防重复提交保护。
 */

const BASE_URL = '/gad/base/code-sequence'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，公司级编码流水必须指定公司ID')
  }
  return value
}

// ---------------------------------------------------------------- 查询

export async function listCodeSequences(
  query: CodeSequenceQuery
): Promise<PageResult<CodeSequenceVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      sequenceKey: query.sequenceKey?.trim() || undefined,
      sequenceScope: query.sequenceScope?.trim() || undefined,
      companyId: query.companyId?.trim() || undefined
    }
  })
  return normalizePage<CodeSequenceVO>(unwrapResponse<unknown>(response))
}

export async function getCodeSequence(id: Id): Promise<CodeSequenceVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get'
  })
  return unwrapResponse<CodeSequenceVO>(response)
}

// ---------------------------------------------------------------- 维护

export async function createCodeSequence(
  data: CodeSequenceCreatePayload
): Promise<CodeSequenceVO> {
  const scope = data.sequenceScope
  const companyId = scope === 'COMPANY' ? requireCompany(data.companyId) : null
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: {
      sequenceKey: data.sequenceKey.trim(),
      sequenceScope: scope,
      companyId,
      codePrefix: data.codePrefix.trim(),
      stepValue: data.stepValue,
      currentValue: data.currentValue
    }
  })
  return unwrapResponse<CodeSequenceVO>(response)
}

export async function updateCodeSequence(
  id: Id,
  data: CodeSequenceUpdatePayload
): Promise<CodeSequenceVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: {
      codePrefix: data.codePrefix.trim(),
      stepValue: data.stepValue,
      versionNo: data.versionNo
    }
  })
  return unwrapResponse<CodeSequenceVO>(response)
}

export async function nextCodeSequence(
  data: CodeSequenceNextPayload
): Promise<CodeSequenceNextVO> {
  const response = await request({
    url: `${BASE_URL}/next`,
    method: 'post',
    data: {
      sequenceKey: data.sequenceKey.trim(),
      sequenceScope: data.sequenceScope
    }
  })
  return unwrapResponse<CodeSequenceNextVO>(response)
}
