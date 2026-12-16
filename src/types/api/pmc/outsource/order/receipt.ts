import type { BaseEntity } from '../../../common'
import type { OsOrderDetail } from './order'

/** 收货单（表 os_receipt） */
export interface OsReceipt extends BaseEntity {
  id?: string
  /** 收货单号（编码规则 OS_RECEIPT） */
  receiptNo?: string
  orderId?: string
  supplierId?: string
  warehouseId?: string
  receiptDate?: string
  /** 收货状态：字典 erp_os_receipt_status */
  receiptStatus?: string
  confirmedBy?: string
  confirmedTime?: string
  delFlag?: string
}

/** 收货单行（表 os_receipt_detail） */
export interface OsReceiptDetail extends BaseEntity {
  id?: string
  receiptId?: string
  lineNo?: number
  orderDetailId?: string
  orderOperationId?: string
  materialId?: string
  materialCode?: string
  materialName?: string
  specModel?: string
  unitId?: string
  unitName?: string
  qty?: number
  qualifiedQty?: number
  rejectedQty?: number
  scrapQty?: number
  lotNo?: string
  locationSiteId?: string
  backflushStatus?: string
  qcRequired?: string
  qcRecordId?: string
}

/** 收货行保存体（OsReceiptLineDTO） */
export interface OsReceiptLine {
  lineNo?: number
  orderDetailId: string
  orderOperationId?: string
  locationSiteId: string
  lotNo?: string
  qty: number
}

/** 收货保存体（OsReceiptSaveDTO） */
export interface OsReceiptForm {
  id?: string
  orderId: string
  receiptDate: string
  remark?: string
  lines: OsReceiptLine[]
}

/** 质检记录（表 os_qc_record） */
export interface OsQcRecord extends BaseEntity {
  id?: string
  /** 质检单号（编码规则 OS_QC） */
  qcNo?: string
  receiptId?: string
  receiptDetailId?: string
  orderId?: string
  orderDetailId?: string
  baselineId?: string
  materialId?: string
  materialCode?: string
  materialName?: string
  inspectionQty?: number
  qualifiedQty?: number
  rejectedQty?: number
  scrapQty?: number
  /** 责任方：字典 erp_os_duty_party */
  dutyParty?: string
  /** 处置方式：字典 erp_os_dispose_method */
  disposeMethod?: string
  /** 质检结果：字典 erp_os_qc_result */
  qcResult?: string
  inspectBy?: string
  inspectTime?: string
}

/** 质检判定入参（OsQcJudgeDTO） */
export interface OsQcJudgeForm {
  qualifiedQty: number
  rejectedQty: number
  /** 报废量由处置方式派生，提交时传派生值 */
  scrapQty: number
  /** 不良时必填（REWORK/CONCESSION/SCRAP 场景） */
  dutyParty?: string
  /** 不良时必填（REWORK/CONCESSION/SCRAP） */
  disposeMethod?: string
  remark?: string
}

/** 收货详情（OsReceiptDetailVO） */
export interface OsReceiptDetailVO {
  receipt?: OsReceipt
  details?: OsReceiptDetail[]
  qcRecords?: OsQcRecord[]
}

/** 质检详情（OsQcRecordDetailVO） */
export interface OsQcRecordDetailVO {
  record?: OsQcRecord
  receipt?: OsReceipt
  receiptDetail?: OsReceiptDetail
  orderDetail?: OsOrderDetail
}
