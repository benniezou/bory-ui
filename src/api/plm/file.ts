import { ElMessage } from 'element-plus'
import request from '@/utils/request'
import { blobValidate } from '@/utils/ruoyi'
import type { AjaxResult, TableDataInfo } from '@/types'
import type {
  ProjectFileAccessLog,
  ProjectFileAccessLogQuery,
  ProjectFileDetail,
  ProjectFileFolder,
  ProjectFileFolderForm,
  ProjectFileObject,
  ProjectFilePermission,
  ProjectFilePermissionForm,
  ProjectFileQuery,
  ProjectFileRelation,
  ProjectFileRelationForm,
  ProjectFileRelationQuery,
  ProjectFileScanResultForm,
  ProjectFileVersion,
} from '@/types/api/plm/file'

// ==================== 目录 ====================

/** 项目目录树（列表平铺，前端按 parentFolderId 组树） */
export function listFileFolderTree(projectId: string): Promise<AjaxResult<ProjectFileFolder[]>> {
  return request({ url: '/pm/file/folder/tree', method: 'get', params: { projectId } })
}

/** 新建目录（同级同名由服务端拦截） */
export function addFileFolder(data: ProjectFileFolderForm): Promise<AjaxResult<ProjectFileFolder>> {
  return request({ url: '/pm/file/folder', method: 'post', data })
}

/** 重命名目录（仅目录名称生效，后端会同步后代路径） */
export function updateFileFolder(id: string, data: ProjectFileFolderForm): Promise<AjaxResult> {
  return request({ url: '/pm/file/folder/' + id, method: 'put', data })
}

/** 删除目录（存在子目录或文件时后端拒绝） */
export function delFileFolder(id: string): Promise<AjaxResult> {
  return request({ url: '/pm/file/folder/' + id, method: 'delete' })
}

// ==================== 文件对象 / 版本 ====================

/** 文件分页列表（projectId/folderId/fileName/fileStatus/scanStatus） */
export function listFile(query: ProjectFileQuery): Promise<TableDataInfo<ProjectFileObject>> {
  return request({ url: '/pm/file/list', method: 'get', params: query })
}

/** 文件详情（元数据 + 全部版本，版本倒序） */
export function getFileMeta(id: string): Promise<AjaxResult<ProjectFileDetail>> {
  return request({ url: '/pm/file/' + id + '/meta', method: 'get' })
}

/** 上传文件（multipart：projectId/folderId/remark/file；大文件放宽到 2 分钟） */
export function uploadFile(data: FormData): Promise<AjaxResult<ProjectFileObject>> {
  return request({
    url: '/pm/file/upload',
    method: 'post',
    data,
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 120000,
  })
}

/** 上传新版本（multipart：remark/file；文件对象回到待扫描） */
export function uploadFileVersion(id: string, data: FormData): Promise<AjaxResult<ProjectFileVersion>> {
  return request({
    url: '/pm/file/' + id + '/version',
    method: 'post',
    data,
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 120000,
  })
}

/** 回写安全扫描结果（仅 CLEAN/INFECTED/ERROR/SKIPPED 可人工回写） */
export function updateFileScanResult(id: string, data: ProjectFileScanResultForm): Promise<AjaxResult<ProjectFileObject>> {
  return request({ url: '/pm/file/' + id + '/scan-result', method: 'post', data })
}

/**
 * 下载文件
 * - 响应拦截器只透传 blob 体，Content-Disposition 不可见；
 *   文件名回退到调用方传入的 originalName（列表行的 fileName）
 * - 未通过安全扫描时后端以 JSON 返回，blob 分支不会走全局提示，这里补一次错误提示
 */
export function downloadFile(id: string, fileName?: string): Promise<void> {
  return request({
    url: '/pm/file/' + id + '/download',
    method: 'get',
    responseType: 'blob',
    timeout: 120000,
  }).then(async (data: any) => {
    if (!blobValidate(data)) {
      const rspObj = JSON.parse(await data.text())
      ElMessage.error(rspObj.msg || '文件下载失败')
      return
    }
    const url = URL.createObjectURL(new Blob([data]))
    const link = document.createElement('a')
    link.href = url
    link.download = fileName || 'file_' + id
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  })
}

/** 批量删除文件（逻辑删除，物理文件保留作审计证据） */
export function delFile(ids: string | string[]): Promise<AjaxResult> {
  return request({ url: '/pm/file/' + ids, method: 'delete' })
}

// ==================== 授权 ====================

/** 项目文件授权列表（按授权时间倒序） */
export function listFilePermission(projectId: string): Promise<AjaxResult<ProjectFilePermission[]>> {
  return request({ url: '/pm/file/permission/list', method: 'get', params: { projectId } })
}

/** 新增授权（重复授权由服务端拦截） */
export function addFilePermission(data: ProjectFilePermissionForm): Promise<AjaxResult<string>> {
  return request({ url: '/pm/file/permission', method: 'post', data })
}

/** 撤销授权 */
export function delFilePermission(id: string): Promise<AjaxResult> {
  return request({ url: '/pm/file/permission/' + id, method: 'delete' })
}

// ==================== 业务关联 ====================

/** 文件业务关联列表（projectId/objectType/objectId 均可选） */
export function listFileRelation(query: ProjectFileRelationQuery): Promise<AjaxResult<ProjectFileRelation[]>> {
  return request({ url: '/pm/file/relation/list', method: 'get', params: query })
}

/** 新增业务关联 */
export function addFileRelation(fileId: string, data: ProjectFileRelationForm): Promise<AjaxResult<string>> {
  return request({ url: '/pm/file/' + fileId + '/relation', method: 'post', data })
}

/** 解除业务关联 */
export function delFileRelation(id: string): Promise<AjaxResult> {
  return request({ url: '/pm/file/relation/' + id, method: 'delete' })
}

// ==================== 访问审计 ====================

/** 访问日志分页（下载成功/失败均落审计） */
export function listFileAccessLog(query: ProjectFileAccessLogQuery): Promise<TableDataInfo<ProjectFileAccessLog>> {
  return request({ url: '/pm/file/access-log/list', method: 'get', params: query })
}
