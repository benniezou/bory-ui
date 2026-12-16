import type { AjaxResult } from '@/types'
import request from '@/utils/request'
import type { MaterialOption } from '@/types/api/plm/material/info'
import type { Supplier } from '@/types/api/erp/supplier/info'
import type { PurchaseOrderOption } from '@/types/api/erp/purchase/order/order'

/** 采购计量单位选项（value = sys_dict_data.dict_code） */
export interface PurchaseUnitOption {
  value: string
  label: string
}

/** 物料选择器（仅启用，最多 50 条） */
export function listPurchaseMaterialOptions(query?: {
  materialCode?: string
  materialName?: string
}): Promise<AjaxResult<MaterialOption[]>> {
  return request({ url: '/purchase/option/material', method: 'get', params: query })
}

/** 供应商选择器（仅启用） */
export function listPurchaseSupplierOptions(): Promise<AjaxResult<Supplier[]>> {
  return request({ url: '/purchase/option/supplier', method: 'get' })
}

/** 订单选择器（仅已生效且未关闭，最多 50 条） */
export function listPurchaseOrderOptions(poNo?: string): Promise<AjaxResult<PurchaseOrderOption[]>> {
  return request({ url: '/purchase/option/order', method: 'get', params: { poNo } })
}

/** 计量单位选择器（字典 erp_material_unit 的 dict_code/dict_label） */
export function listPurchaseUnitOptions(): Promise<AjaxResult<PurchaseUnitOption[]>> {
  return request({ url: '/purchase/option/unit', method: 'get' })
}
