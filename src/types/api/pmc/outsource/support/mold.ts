import type { BaseEntity } from '../../../common'

/** 模具流转单（表 os_mold_transfer） */
export interface OsMoldTransfer extends BaseEntity {
  id?: string
  /** 流转单号（编码规则 OS_MOLD_TRANSFER） */
  transferNo?: string
  orderId?: string
  orderMoldId?: string
  assetId?: string
  /** 流转类型：字典 erp_os_mold_transfer_type（OUT/RETURN） */
  transferType?: string
  transferDate?: string
  /** 流转前累计模次 */
  shotsBefore?: number
  /** 流转后累计模次 */
  shotsAfter?: number
  receiver?: string
  handleBy?: string
}

/** 模具借出入参（OsMoldTransferDTO） */
export interface OsMoldTransferForm {
  orderMoldId: string
  transferDate: string
  receiver: string
}
