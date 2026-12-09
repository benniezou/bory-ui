import type { AjaxResult, TableDataInfo } from '@/types'
import type {
  FmAccountingPolicy,
  FmAccountingPolicyQuery,
  FmAuxiliaryItem,
  FmAuxiliaryItemQuery,
  FmAuxiliaryType,
  FmCashFlowItem,
  FmCashFlowItemQuery,
  FmTaxCode,
  FmTaxCodeQuery
} from '@/types/api/fms/base'
import request from '@/utils/request'

/* ---------------- 税码档案 ---------------- */

export function listTaxCode(query: FmTaxCodeQuery): Promise<TableDataInfo<FmTaxCode[]>> {
  return request({ url: '/fms/base/tax/list', method: 'get', params: query })
}

export function listEnabledTaxCode(): Promise<AjaxResult<FmTaxCode[]>> {
  return request({ url: '/fms/base/tax/enabled', method: 'get' })
}

export function getTaxCode(id: string): Promise<AjaxResult<FmTaxCode>> {
  return request({ url: '/fms/base/tax/' + id, method: 'get' })
}

export function addTaxCode(data: FmTaxCode): Promise<AjaxResult<string>> {
  return request({ url: '/fms/base/tax', method: 'post', data })
}

export function updateTaxCode(data: FmTaxCode): Promise<AjaxResult> {
  return request({ url: '/fms/base/tax', method: 'put', data })
}

export function delTaxCode(id: string): Promise<AjaxResult> {
  return request({ url: '/fms/base/tax/' + id, method: 'delete' })
}

/* ---------------- 辅助核算 ---------------- */

export function listAuxiliaryTypes(): Promise<AjaxResult<FmAuxiliaryType[]>> {
  return request({ url: '/fms/base/auxiliary/types', method: 'get' })
}

export function addAuxiliaryType(data: FmAuxiliaryType): Promise<AjaxResult<string>> {
  return request({ url: '/fms/base/auxiliary/types', method: 'post', data })
}

export function updateAuxiliaryType(data: FmAuxiliaryType): Promise<AjaxResult> {
  return request({ url: '/fms/base/auxiliary/types', method: 'put', data })
}

export function delAuxiliaryType(id: string): Promise<AjaxResult> {
  return request({ url: '/fms/base/auxiliary/types/' + id, method: 'delete' })
}

export function listAuxiliaryItem(query: FmAuxiliaryItemQuery): Promise<TableDataInfo<FmAuxiliaryItem[]>> {
  return request({ url: '/fms/base/auxiliary/items', method: 'get', params: query })
}

export function listAuxiliaryItemByType(typeId: string): Promise<AjaxResult<FmAuxiliaryItem[]>> {
  return request({ url: '/fms/base/auxiliary/items/type/' + typeId, method: 'get' })
}

export function addAuxiliaryItem(data: FmAuxiliaryItem): Promise<AjaxResult<string>> {
  return request({ url: '/fms/base/auxiliary/items', method: 'post', data })
}

export function updateAuxiliaryItem(data: FmAuxiliaryItem): Promise<AjaxResult> {
  return request({ url: '/fms/base/auxiliary/items', method: 'put', data })
}

export function delAuxiliaryItem(id: string): Promise<AjaxResult> {
  return request({ url: '/fms/base/auxiliary/items/' + id, method: 'delete' })
}

/* ---------------- 现金流量项目 ---------------- */

export function listCashFlowItem(query: FmCashFlowItemQuery): Promise<TableDataInfo<FmCashFlowItem[]>> {
  return request({ url: '/fms/base/cashflow/list', method: 'get', params: query })
}

export function listEnabledCashFlowItem(): Promise<AjaxResult<FmCashFlowItem[]>> {
  return request({ url: '/fms/base/cashflow/enabled', method: 'get' })
}

export function addCashFlowItem(data: FmCashFlowItem): Promise<AjaxResult<string>> {
  return request({ url: '/fms/base/cashflow', method: 'post', data })
}

export function updateCashFlowItem(data: FmCashFlowItem): Promise<AjaxResult> {
  return request({ url: '/fms/base/cashflow', method: 'put', data })
}

export function delCashFlowItem(id: string): Promise<AjaxResult> {
  return request({ url: '/fms/base/cashflow/' + id, method: 'delete' })
}

/* ---------------- 核算政策 ---------------- */

export function listAccountingPolicy(query: FmAccountingPolicyQuery): Promise<TableDataInfo<FmAccountingPolicy[]>> {
  return request({ url: '/fms/base/policy/list', method: 'get', params: query })
}

export function listEnabledAccountingPolicy(): Promise<AjaxResult<FmAccountingPolicy[]>> {
  return request({ url: '/fms/base/policy/enabled', method: 'get' })
}

export function addAccountingPolicy(data: FmAccountingPolicy): Promise<AjaxResult<string>> {
  return request({ url: '/fms/base/policy', method: 'post', data })
}

export function updateAccountingPolicy(data: FmAccountingPolicy): Promise<AjaxResult> {
  return request({ url: '/fms/base/policy', method: 'put', data })
}

export function delAccountingPolicy(id: string): Promise<AjaxResult> {
  return request({ url: '/fms/base/policy/' + id, method: 'delete' })
}
