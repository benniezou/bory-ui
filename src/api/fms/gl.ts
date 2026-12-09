import type { AjaxResult } from '@/types'
import type {
  ClosePrecheckResult,
  FmGlBalance,
  FmGlCloseLog,
  FmGlLedger,
  FmGlLedgerQuery,
  FmGlPeriod,
  FmGlSubject,
  FmGlSubjectAuxRule,
  SubjectAuxRulePayload
} from '@/types/api/fms/gl'
import type { TableDataInfo } from '@/types'
import request from '@/utils/request'

/* ---------------- 会计科目 ---------------- */

export function subjectTree(enabledOnly = true): Promise<AjaxResult<FmGlSubject[]>> {
  return request({ url: '/fms/gl/subject/tree', method: 'get', params: { enabledOnly } })
}

export function listSubject(enabledOnly = false): Promise<AjaxResult<FmGlSubject[]>> {
  return request({ url: '/fms/gl/subject/list', method: 'get', params: { enabledOnly } })
}

export function getSubject(id: string): Promise<AjaxResult<FmGlSubject>> {
  return request({ url: '/fms/gl/subject/' + id, method: 'get' })
}

export function addSubject(data: FmGlSubject): Promise<AjaxResult<string>> {
  return request({ url: '/fms/gl/subject', method: 'post', data })
}

export function updateSubject(data: FmGlSubject): Promise<AjaxResult> {
  return request({ url: '/fms/gl/subject', method: 'put', data })
}

export function changeSubjectEnabled(id: string, enabled: number): Promise<AjaxResult> {
  return request({ url: `/fms/gl/subject/${id}/enabled/${enabled}`, method: 'put' })
}

export function delSubject(id: string): Promise<AjaxResult> {
  return request({ url: '/fms/gl/subject/' + id, method: 'delete' })
}

export function getSubjectAuxRules(id: string): Promise<AjaxResult<FmGlSubjectAuxRule[]>> {
  return request({ url: `/fms/gl/subject/${id}/aux-rules`, method: 'get' })
}

export function saveSubjectAuxRules(id: string, rules: SubjectAuxRulePayload[]): Promise<AjaxResult> {
  return request({ url: `/fms/gl/subject/${id}/aux-rules`, method: 'post', data: { rules } })
}

/* ---------------- 会计期间 ---------------- */

export function listPeriod(fiscalYear?: number): Promise<AjaxResult<FmGlPeriod[]>> {
  return request({ url: '/fms/gl/period/list', method: 'get', params: { fiscalYear } })
}

export function pagePeriod(query: { pageNum?: number; pageSize?: number; fiscalYear?: number; periodStatus?: string }): Promise<TableDataInfo<FmGlPeriod[]>> {
  return request({ url: '/fms/gl/period/page', method: 'get', params: query })
}

export function generatePeriod(fiscalYear: number): Promise<AjaxResult<number[]>> {
  return request({ url: '/fms/gl/period/generate', method: 'post', data: { fiscalYear } })
}

/* ---------------- 明细账 / 余额 ---------------- */

export function listLedger(query: FmGlLedgerQuery): Promise<TableDataInfo<FmGlLedger[]>> {
  return request({ url: '/fms/gl/ledger/list', method: 'get', params: query })
}

export function listBalance(params: {
  periodId: string
  subjectId?: string
  currencyCode?: string
  onlyNonZero?: boolean
}): Promise<AjaxResult<FmGlBalance[]>> {
  return request({ url: '/fms/gl/balance/list', method: 'get', params })
}

export function recalcBalance(periodId: string): Promise<AjaxResult> {
  return request({ url: `/fms/gl/balance/recalc/${periodId}`, method: 'post' })
}

/* ---------------- 结账 ---------------- */

export function precheckClose(periodId: string): Promise<AjaxResult<ClosePrecheckResult>> {
  return request({ url: `/fms/gl/close/precheck/${periodId}`, method: 'get' })
}

export function executeClose(periodId: string, reason?: string): Promise<AjaxResult> {
  return request({ url: '/fms/gl/close/execute', method: 'post', data: { periodId, reason } })
}

export function reopenClose(periodId: string, reason?: string): Promise<AjaxResult> {
  return request({ url: '/fms/gl/close/reopen', method: 'post', data: { periodId, reason } })
}

export function listCloseLogs(periodId?: string): Promise<AjaxResult<FmGlCloseLog[]>> {
  return request({ url: '/fms/gl/close/logs', method: 'get', params: { periodId } })
}
