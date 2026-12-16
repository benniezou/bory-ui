import request from '@/utils/request'

import { normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type { Id } from '@/types/gad/common/selector'

/**
 * GAD 行政字典 API（后端 `SupplyDictController`，基路径 `/gad/supply/dict`）。
 *
 * 行政域字典权威来源是 `gad_dict_type / gad_dict_item`（GAD 物品不复用 ERP 字典），
 * 所以单位一类的下拉必须走本接口，不能用 `/system/dict/data/type/**`。
 * 后端只放开白名单字典编码，未列入的会直接报错。
 */

const BASE_URL = '/gad/supply/dict'

export interface GadDictOption {
  /** 字典项编码，落库值 */
  value: string
  /** 字典项名称，展示值 */
  label: string
  isDefault: boolean
  sortOrder: number | null
  extraValue: string | null
}

function toBoolean(value: unknown): boolean {
  return value === 1 || value === true || value === '1'
}

export async function listGadDictItems(dictCode: string, companyId?: Id): Promise<GadDictOption[]> {
  const response = await request({
    url: `${BASE_URL}/${dictCode}/items`,
    method: 'get',
    params: companyId && String(companyId).trim() !== '' ? { companyId } : undefined
  })
  return normalizeRows<Record<string, unknown>>(unwrapResponse<unknown>(response)).map((row) => ({
    value: String(row.itemCode ?? ''),
    label: String(row.itemName ?? row.itemCode ?? ''),
    isDefault: toBoolean(row.isDefault),
    sortOrder: row.sortOrder === null || row.sortOrder === undefined ? null : Number(row.sortOrder),
    extraValue: row.extraValue === null || row.extraValue === undefined ? null : String(row.extraValue)
  }))
}
