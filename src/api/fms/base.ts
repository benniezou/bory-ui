import type { AjaxResult, TableDataInfo } from '@/types'
import type {
  AccountingPolicy,
  AccountingPolicyQuery,
  AuxiliaryItem,
  AuxiliaryItemQuery,
  AuxiliaryType,
  CashFlowItem,
  CashFlowItemQuery,
  TaxCode,
  TaxCodeQuery
} from '@/types/api/fms/base'
import request from '@/utils/request'

/* ---------------- 税码档案 ---------------- */

export function listTaxCode(query: TaxCodeQuery): Promise<TableDataInfo<TaxCode[]>> {
  return request({ url: '/fms/base/tax/list', method: 'get', params: query })
}

export function listEnabledTaxCode(): Promise<AjaxResult<TaxCode[]>> {
  return request({ url: '/fms/base/tax/enabled', method: 'get' })
}

export function getTaxCode(id: string): Promise<AjaxResult<TaxCode>> {
  return request({ url: '/fms/base/tax/' + id, method: 'get' })
}

export function addTaxCode(data: TaxCode): Promise<AjaxResult<string>> {
  return request({ url: '/fms/base/tax', method: 'post', data })
}

export function updateTaxCode(data: TaxCode): Promise<AjaxResult> {
  return request({ url: '/fms/base/tax', method: 'put', data })
}

export function delTaxCode(id: string): Promise<AjaxResult> {
  return request({ url: '/fms/base/tax/' + id, method: 'delete' })
}

/* ---------------- 辅助核算 ---------------- */

export function listAuxiliaryTypes(): Promise<AjaxResult<AuxiliaryType[]>> {
  return request({ url: '/fms/base/auxiliary/types', method: 'get' })
}

export function addAuxiliaryType(data: AuxiliaryType): Promise<AjaxResult<string>> {
  return request({ url: '/fms/base/auxiliary/types', method: 'post', data })
}

export function updateAuxiliaryType(data: AuxiliaryType): Promise<AjaxResult> {
  return request({ url: '/fms/base/auxiliary/types', method: 'put', data })
}

export function delAuxiliaryType(id: string): Promise<AjaxResult> {
  return request({ url: '/fms/base/auxiliary/types/' + id, method: 'delete' })
}

export function listAuxiliaryItem(query: AuxiliaryItemQuery): Promise<TableDataInfo<AuxiliaryItem[]>> {
  return request({ url: '/fms/base/auxiliary/items', method: 'get', params: query })
}

export function listAuxiliaryItemByType(typeId: string): Promise<AjaxResult<AuxiliaryItem[]>> {
  return request({ url: '/fms/base/auxiliary/items/type/' + typeId, method: 'get' })
}

export function addAuxiliaryItem(data: AuxiliaryItem): Promise<AjaxResult<string>> {
  return request({ url: '/fms/base/auxiliary/items', method: 'post', data })
}

export function updateAuxiliaryItem(data: AuxiliaryItem): Promise<AjaxResult> {
  return request({ url: '/fms/base/auxiliary/items', method: 'put', data })
}

export function delAuxiliaryItem(id: string): Promise<AjaxResult> {
  return request({ url: '/fms/base/auxiliary/items/' + id, method: 'delete' })
}

/* ---------------- 现金流量项目 ---------------- */

export function listCashFlowItem(query: CashFlowItemQuery): Promise<TableDataInfo<CashFlowItem[]>> {
  return request({ url: '/fms/base/cashflow/list', method: 'get', params: query })
}

export function listEnabledCashFlowItem(): Promise<AjaxResult<CashFlowItem[]>> {
  return request({ url: '/fms/base/cashflow/enabled', method: 'get' })
}

export function addCashFlowItem(data: CashFlowItem): Promise<AjaxResult<string>> {
  return request({ url: '/fms/base/cashflow', method: 'post', data })
}

export function updateCashFlowItem(data: CashFlowItem): Promise<AjaxResult> {
  return request({ url: '/fms/base/cashflow', method: 'put', data })
}

export function delCashFlowItem(id: string): Promise<AjaxResult> {
  return request({ url: '/fms/base/cashflow/' + id, method: 'delete' })
}

/* ---------------- 核算政策 ---------------- */

export function listAccountingPolicy(query: AccountingPolicyQuery): Promise<TableDataInfo<AccountingPolicy[]>> {
  return request({ url: '/fms/base/policy/list', method: 'get', params: query })
}

export function listEnabledAccountingPolicy(): Promise<AjaxResult<AccountingPolicy[]>> {
  return request({ url: '/fms/base/policy/enabled', method: 'get' })
}

export function addAccountingPolicy(data: AccountingPolicy): Promise<AjaxResult<string>> {
  return request({ url: '/fms/base/policy', method: 'post', data })
}

export function updateAccountingPolicy(data: AccountingPolicy): Promise<AjaxResult> {
  return request({ url: '/fms/base/policy', method: 'put', data })
}

export function delAccountingPolicy(id: string): Promise<AjaxResult> {
  return request({ url: '/fms/base/policy/' + id, method: 'delete' })
}
