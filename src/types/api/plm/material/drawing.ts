import type { BaseEntity, PageDomain } from '../../common'

/** 物料图纸档案（表 material_drawing） */
export interface MaterialDrawing extends BaseEntity {
  /** 主键（后端 Long 序列化为字符串，避免精度丢失） */
  id?: string
  /** 关联物料主表ID */
  materialId?: string
  /** 图纸编号：同一物料下按该编号归组 */
  drawingNo?: string
  /** 图纸名称 */
  drawingName?: string
  /** 图纸类型：1二维工程图 2三维模型图 3装配图 4规格书/检具图 */
  drawingType?: string
  /** 图纸版本（如 A0、A1、V1.0） */
  drawingVersion?: string
  /** 是否当前生效版本："0" 否 / "1" 是 */
  isCurrent?: string
  /** 状态：0草稿 1生效 2已作废/归档 */
  status?: string
  /** 生效日期 yyyy-MM-dd */
  effectiveDate?: string
  /** 原始文件名 */
  fileName?: string
  /** 文件扩展名（小写，不含点） */
  fileExt?: string
  /** 文件大小（字节，后端 Long 序列化为字符串） */
  fileSize?: string
  /** 存储方式：LOCAL/MINIO/OSS/S3 */
  storageType?: string
  /** 存储桶/根目录标识 */
  bucketName?: string
  /** 对象存储路径/Key 或相对路径 */
  fileKey?: string
  /** 文件MD5 */
  fileMd5?: string
}

/** 图纸列表查询参数 */
export interface MaterialDrawingQueryParams extends PageDomain {
  /** 物料ID（必填，按物料归属查询） */
  materialId?: string
  /** 图纸编号（模糊） */
  drawingNo?: string
  /** 图纸名称（模糊） */
  drawingName?: string
  /** 图纸类型 */
  drawingType?: string
  /** 状态 */
  status?: string
}
