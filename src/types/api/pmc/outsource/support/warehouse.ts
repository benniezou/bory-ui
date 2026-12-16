import type { BaseEntity } from '../../../common'

/** 外协仓映射（表 os_outside_warehouse） */
export interface OsOutsideWarehouse extends BaseEntity {
  id?: string
  supplierId?: string
  supplierName?: string
  /** 外协仓地点 ID（site，用途 WAREHOUSE） */
  warehouseSiteId?: string
  warehouseName?: string
  /** 状态：ENABLED/DISABLED */
  status?: string
  delFlag?: string
}

/** 外协仓保存体（OsOutsideWarehouseSaveDTO） */
export interface OsOutsideWarehouseForm {
  supplierId: string
  warehouseSiteId: string
  status?: string
  remark?: string
}
