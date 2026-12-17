/**
 * GAD-07 员工餐厅：营业日统计快照接口（/gad/canteen/daily-statistics，无幂等头要求）。
 */
import request from '@/utils/request'

import type { PageResult } from '@/types/gad/common/api'
import type {
  CanteenDailyStatisticsDimensionQuery,
  CanteenDailyStatisticsGeneratePayload,
  CanteenDailyStatisticsQuery,
  CanteenDailyStatisticsVO
} from '@/types/gad/canteen/finance/daily-statistics'
import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'

const BASE_URL = '/gad/canteen/daily-statistics'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId: Id | null | undefined): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，无法访问营业日统计接口')
  }
  return value
}

function optionalId(value: Id | null | undefined): string | undefined {
  if (value === null || value === undefined) return undefined
  const text = String(value).trim()
  return text === '' ? undefined : text
}

function trimOrNull(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

export async function listCanteenDailyStatistics(
  query: CanteenDailyStatisticsQuery
): Promise<PageResult<CanteenDailyStatisticsVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      canteenId: optionalId(query.canteenId),
      statisticsDate: query.statisticsDate?.trim() || undefined,
      mealPeriodId: optionalId(query.mealPeriodId)
    }
  })
  return normalizePage<CanteenDailyStatisticsVO>(unwrapResponse(response))
}

export async function getCanteenDailyStatistics(
  id: Id,
  companyId: Id
): Promise<CanteenDailyStatisticsVO> {
  const resolvedCompanyId = requireCompany(companyId)
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: resolvedCompanyId }
  })
  return unwrapResponse<CanteenDailyStatisticsVO>(response)
}

export async function getCanteenDailyStatisticsByDimension(
  query: CanteenDailyStatisticsDimensionQuery
): Promise<CanteenDailyStatisticsVO | null> {
  const companyId = requireCompany(query.companyId)
  const canteenId = optionalId(query.canteenId)
  if (canteenId === undefined) {
    throw new Error('餐厅ID不能为空')
  }
  const statisticsDate = (query.statisticsDate ?? '').trim()
  if (statisticsDate === '') {
    throw new Error('统计日期不能为空')
  }
  const response = await request({
    url: `${BASE_URL}/by-dimension`,
    method: 'get',
    params: {
      companyId,
      canteenId,
      statisticsDate,
      mealPeriodId: optionalId(query.mealPeriodId)
    }
  })
  const result = unwrapResponse<CanteenDailyStatisticsVO | null>(response)
  return result ?? null
}

export async function generateCanteenDailyStatistics(
  payload: CanteenDailyStatisticsGeneratePayload
): Promise<CanteenDailyStatisticsVO> {
  const companyId = requireCompany(payload.companyId)
  const canteenId = optionalId(payload.canteenId)
  if (canteenId === undefined) {
    throw new Error('餐厅ID不能为空')
  }
  const response = await request({
    url: `${BASE_URL}/generate`,
    method: 'post',
    data: {
      companyId,
      canteenId,
      statisticsDate: trimOrNull(payload.statisticsDate),
      mealPeriodId: optionalId(payload.mealPeriodId) ?? null,
      reason: trimOrNull(payload.reason)
    }
  })
  return unwrapResponse<CanteenDailyStatisticsVO>(response)
}

export async function generateAllCanteenDailyStatistics(
  payload: CanteenDailyStatisticsGeneratePayload
): Promise<CanteenDailyStatisticsVO[]> {
  const companyId = requireCompany(payload.companyId)
  const canteenId = optionalId(payload.canteenId)
  const mealPeriodId = optionalId(payload.mealPeriodId)
  if (mealPeriodId !== undefined && canteenId === undefined) {
    throw new Error('批量生成统计快照指定餐次时必须指定餐厅ID')
  }
  const response = await request({
    url: `${BASE_URL}/generate-all`,
    method: 'post',
    data: {
      companyId,
      canteenId: canteenId ?? null,
      statisticsDate: trimOrNull(payload.statisticsDate),
      mealPeriodId: mealPeriodId ?? null,
      reason: trimOrNull(payload.reason)
    }
  })
  const result = unwrapResponse<CanteenDailyStatisticsVO[] | null>(response)
  return result ?? []
}
