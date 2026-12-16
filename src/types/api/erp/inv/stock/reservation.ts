import type { BaseEntity, PageDomain } from '../../../common'

/** 库存预占明细（表 inv_reservation） */
export interface InventoryReservation extends BaseEntity {
  id?: string
  /** 预占单号：编码中心 STOCK_RESERVATION 发号 */
  reservationNo?: string
  /** 来源单据类型（SALES_ORDER/PRODUCTION_ORDER/MANUAL） */
  sourceDocType?: string
  /** 来源单据主ID */
  sourceDocId?: string
  /** 来源单据号快照 */
  sourceDocNo?: string
  /** 来源单据行ID */
  sourceLineId?: string
  /** 关联库存余额ID（inv_balance.id） */
  balanceId?: string
  /** 物料ID（material.id） */
  materialId?: string
  /** 物料编码快照 */
  materialCode?: string
  /** 仓库ID（site.id） */
  warehouseSiteId?: string
  /** 库区ID（site.id） */
  zoneSiteId?: string
  /** 库位ID（site.id） */
  locationSiteId?: string
  /** 批次号 */
  lotNo?: string
  /** 库存状态：字典 erp_inv_stock_status */
  stockStatus?: string
  /** 预占数量（基本单位） */
  reservedQty?: number
  /** 已核销出库数量 */
  fulfilledQty?: number
  /** 预占状态：字典 erp_inv_reservation_status（ACTIVE/PARTIAL/FULFILLED/RELEASED） */
  status?: string
  delFlag?: string
}

/** 预占查询参数 */
export interface ReservationQueryParams extends PageDomain {
  /** 预占单号（模糊） */
  reservationNo?: string
  /** 来源单据号（模糊） */
  sourceDocNo?: string
  /** 来源单据类型 */
  sourceDocType?: string
  /** 预占状态 */
  status?: string
  /** 物料ID */
  materialId?: string
  /** 仓库ID */
  warehouseSiteId?: string
  /** 余额行ID（库存页按行查看时传） */
  balanceId?: string
}

/** 建立预占命令（对应后端 ReserveCommand） */
export interface ReserveCommand {
  /** 来源单据类型：SALES_ORDER / PRODUCTION_ORDER / MANUAL */
  sourceDocType?: string
  /** 来源单据主ID（手工预占可为空） */
  sourceDocId?: string
  /** 来源单据号（必填，幂等与追溯用） */
  sourceDocNo?: string
  /** 来源单据行ID（可空） */
  sourceLineId?: string
  /** 账面余额行ID（inv_balance.id） */
  balanceId?: string
  /** 预占数量（基本单位，必须大于 0） */
  reservedQty?: number
  /** 备注 */
  remark?: string
}
