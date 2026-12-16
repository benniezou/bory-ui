import type { BaseEntity } from '../../../common'
import type { OsOrderDetail, OsOrderMaterial } from './order'

/** 退补料单（表 os_material_return） */
export interface OsMaterialReturn extends BaseEntity {
  id?: string
  /** 退补料单号（编码规则 OS_RETURN） */
  returnNo?: string
  orderId?: string
  supplierId?: string
  /** 类型：字典 erp_os_return_type（REMAIN_RETURN/DEFECT_RETURN/REPLENISH_ISSUE） */
  returnType?: string
  warehouseId?: string
  outsideWarehouseId?: string
  returnDate?: string
  /** 状态：字典 erp_os_return_status */
  returnStatus?: string
  confirmedBy?: string
  confirmedTime?: string
  delFlag?: string
}

/** 退补料行（表 os_material_return_detail） */
export interface OsMaterialReturnDetail extends BaseEntity {
  id?: string
  returnId?: string
  lineNo?: number
  orderMaterialId?: string
  materialId?: string
  materialCode?: string
  materialName?: string
  specModel?: string
  warehouseSiteId?: string
  zoneSiteId?: string
  locationSiteId?: string
  lotNo?: string
  qty?: number
  unitCost?: number
  outsideTxnId?: string
}

/** 退补料行保存体（OsReturnLineDTO） */
export interface OsReturnLine {
  orderMaterialId?: string
  orderDetailId?: string
  materialId?: string
  materialCode?: string
  materialName?: string
  specModel?: string
  locationSiteId: string
  lotNo?: string
  qty: number
  remark?: string
}

/** 退补料保存体（OsReturnSaveDTO） */
export interface OsReturnForm {
  id?: string
  orderId: string
  returnType: string
  returnDate: string
  warehouseId?: string
  outsideWarehouseId?: string
  remark?: string
  lines: OsReturnLine[]
}

/** 退补料详情（OsMaterialReturnDetailVO） */
export interface OsMaterialReturnDetailVO {
  materialReturn?: OsMaterialReturn
  details?: OsMaterialReturnDetail[]
  orderMaterials?: OsOrderMaterial[]
  orderDetails?: OsOrderDetail[]
}
