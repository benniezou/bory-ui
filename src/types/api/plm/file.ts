import type { BaseEntity, PageDomain } from '../common'

/**
 * 项目管理-文件中心类型（后端 /pm/file）
 *
 * - Long 主键/外键经全局 Jackson 序列化为字符串，统一用 string 避免雪花ID精度丢失
 * - 字典：erp_pm_file_scan_status / erp_pm_file_status / erp_pm_file_folder_type /
 *   erp_pm_file_target_type / erp_pm_file_resource_type / erp_pm_file_object_type /
 *   erp_pm_file_relation_type / erp_pm_file_access_action / erp_pm_file_access_result
 */

/** 项目文件目录（表 pm_file_folder） */
export interface ProjectFileFolder extends BaseEntity {
  id?: string
  projectId?: string
  /** 父目录ID，空表示项目根目录 */
  parentFolderId?: string
  folderName?: string
  /** 目录路径，如 /需求文档/初稿 */
  folderPath?: string
  /** 字典 erp_pm_file_folder_type：PROJECT/TASK/DELIVERABLE/TEMP，空默认 PROJECT */
  folderType?: string
  sortOrder?: number
  updateByName?: string
  isDeleted?: number
  version?: number
  /** 前端组树临时字段（非接口字段） */
  children?: ProjectFileFolder[]
}

/** 文件目录新建/重命名表单（FileFolderDTO） */
export interface ProjectFileFolderForm {
  projectId?: string
  parentFolderId?: string
  folderName?: string
  folderType?: string
  sortOrder?: number
  remark?: string
}

/** 文件对象（表 pm_file_object，当前版本指针） */
export interface ProjectFileObject extends BaseEntity {
  id?: string
  projectId?: string
  folderId?: string
  fileName?: string
  fileExt?: string
  mimeType?: string
  /** 文件大小字节（Long 序列化为字符串） */
  fileSize?: string
  /** 当前版本ID，版本序号需查 {id}/meta */
  currentVersionId?: string
  /** 存储提供方：LOCAL */
  storageProvider?: string
  /** 存储Key：/profile/pm-file/{projectId}/yyyy/MM/dd/{uuid}.{ext} */
  storageKey?: string
  /** SHA-256 摘要（64 位） */
  sha256?: string
  /** 字典 erp_pm_file_scan_status：PENDING/CLEAN/INFECTED/ERROR/SKIPPED */
  scanStatus?: string
  /** 字典 erp_pm_file_status：UPLOADED/AVAILABLE/LOCKED/ARCHIVED */
  fileStatus?: string
  uploadedBy?: string
  uploadedAt?: string
  updateByName?: string
  isDeleted?: number
  version?: number
}

/** 文件版本（表 pm_file_version，只追加不覆盖） */
export interface ProjectFileVersion extends BaseEntity {
  id?: string
  fileId?: string
  versionNo?: number
  storageKey?: string
  fileSize?: string
  sha256?: string
  mimeType?: string
  versionRemark?: string
  uploadedBy?: string
  uploadedAt?: string
  /** 字典 erp_pm_file_scan_status */
  scanStatus?: string
  updateByName?: string
  isDeleted?: number
  version?: number
}

/** 文件详情（{id}/meta：对象 + 全部版本，versionNo 倒序） */
export interface ProjectFileDetail {
  file?: ProjectFileObject
  versions?: ProjectFileVersion[]
}

/** 上传表单（multipart：projectId/folderId/remark/file；对象类型/ID 用于上传后补建关联） */
export interface ProjectFileUploadForm {
  projectId?: string
  folderId?: string
  remark?: string
  file?: File
  /** 可选：上传成功后按 ATTACHMENT 关系挂到业务对象 */
  objectType?: string
  objectId?: string
}

/** 上传新版本表单（multipart：remark/file） */
export interface ProjectFileVersionForm {
  remark?: string
  file?: File
}

/** 扫描结果回写表单（FileScanResultDTO；PENDING 由系统置位，不可人工回写） */
export interface ProjectFileScanResultForm {
  /** CLEAN/INFECTED/ERROR/SKIPPED */
  scanStatus?: string
  remark?: string
}

/** 文件权限码（后端固定 VIEW/DOWNLOAD/EDIT/MANAGE） */
export type ProjectFilePermissionCode = 'VIEW' | 'DOWNLOAD' | 'EDIT' | 'MANAGE'

/** 文件授权（表 pm_file_permission） */
export interface ProjectFilePermission extends BaseEntity {
  id?: string
  projectId?: string
  /** 授权对象类型：USER/DEPT/ROLE（字典 erp_pm_file_target_type） */
  targetType?: string
  targetId?: string
  /** 资源类型：FILE/FOLDER（字典 erp_pm_file_resource_type，VERSION 后端不支持） */
  resourceType?: string
  resourceId?: string
  /** VIEW/DOWNLOAD/EDIT/MANAGE */
  permissionCode?: string
  grantedBy?: string
  grantedAt?: string
  /** 授权有效期，空表示长期有效 */
  expiresAt?: string
  updateByName?: string
  version?: number
  isDeleted?: number
}

/** 文件授权表单（FilePermissionDTO） */
export interface ProjectFilePermissionForm {
  projectId?: string
  targetType?: string
  targetId?: string
  resourceType?: string
  resourceId?: string
  permissionCode?: string
  expiresAt?: string
  remark?: string
}

/** 文件业务关联（表 pm_file_relation） */
export interface ProjectFileRelation extends BaseEntity {
  id?: string
  projectId?: string
  fileId?: string
  /** 字典 erp_pm_file_object_type */
  objectType?: string
  objectId?: string
  /** 字典 erp_pm_file_relation_type：ATTACHMENT/REFERENCE/DELIVERABLE */
  relationType?: string
  /** 是否主文件：0否 1是 */
  isPrimary?: number
  linkedBy?: string
  linkedAt?: string
  updateByName?: string
  version?: number
  isDeleted?: number
}

/** 文件业务关联表单（FileRelationDTO） */
export interface ProjectFileRelationForm {
  projectId?: string
  objectType?: string
  objectId?: string
  relationType?: string
  isPrimary?: number
  remark?: string
}

/** 文件访问审计（表 pm_file_access_log） */
export interface ProjectFileAccessLog extends BaseEntity {
  id?: string
  projectId?: string
  fileId?: string
  fileVersionId?: string
  /** 字典 erp_pm_file_access_action：DOWNLOAD 等 */
  actionCode?: string
  operatorUserId?: string
  operatedAt?: string
  /** 字典 erp_pm_file_access_result：SUCCESS/DENIED/NOT_FOUND/ERROR */
  resultCode?: string
  ipAddress?: string
  traceId?: string
  updateByName?: string
  isDeleted?: number
  version?: number
}

/**
 * 文件分页查询（对齐控制器 ProjectFileObject 实体过滤字段）
 * 注意：控制器按 fileName 模糊匹配、fileStatus/scanStatus 精确匹配，folderId 为空表示不限目录
 */
export interface ProjectFileQuery extends PageDomain {
  projectId?: string
  folderId?: string
  /** 文件名模糊（后端实体字段） */
  fileName?: string
  /** 字典 erp_pm_file_status */
  fileStatus?: string
  /** 字典 erp_pm_file_scan_status */
  scanStatus?: string
  /** 页面关键字别名，提交前映射到 fileName */
  keyword?: string
}

/** 文件关联查询（relation/list，全部参数可选） */
export interface ProjectFileRelationQuery {
  projectId?: string
  objectType?: string
  objectId?: string
}

/** 访问日志分页查询（access-log/list） */
export interface ProjectFileAccessLogQuery extends PageDomain {
  projectId?: string
  fileId?: string
}
