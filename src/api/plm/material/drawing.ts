import { saveAs } from 'file-saver'
import request from '@/utils/request'
import type { AjaxResult, TableDataInfo } from '@/types'
import type { MaterialDrawing, MaterialDrawingQueryParams } from '@/types/api/plm/material/drawing'

// ==================== 物料图纸档案 ====================

/** 查询某物料的图纸分页列表 */
export function listDrawing(query: MaterialDrawingQueryParams): Promise<TableDataInfo<MaterialDrawing[]>> {
  return request({ url: '/material/drawing/list', method: 'get', params: query })
}

/** 查询图纸详情 */
export function getDrawing(id: string): Promise<AjaxResult<MaterialDrawing>> {
  return request({ url: '/material/drawing/' + id, method: 'get' })
}

/**
 * 上传图纸：multipart 一次提交元数据 + 文件
 * - 必须覆盖全局 application/json 头，否则后端收不到 MultipartFile
 * - 大文件上传放宽超时到 2 分钟
 */
export function uploadDrawing(data: FormData): Promise<AjaxResult<MaterialDrawing>> {
  return request({
    url: '/material/drawing/upload',
    method: 'post',
    headers: { 'Content-Type': 'multipart/form-data', repeatSubmit: true },
    timeout: 120000,
    data
  })
}

/** 修改图纸元数据（图纸名称/类型/版本/生效日期/备注，文件与编号不可变更） */
export function updateDrawing(data: MaterialDrawing): Promise<AjaxResult> {
  return request({ url: '/material/drawing', method: 'put', data })
}

/** 设为当前生效版本（同物料同图纸号其它版本自动取消当前标记） */
export function setDrawingCurrent(id: string): Promise<AjaxResult> {
  return request({ url: `/material/drawing/${id}/current`, method: 'put' })
}

/** 作废版本（状态置为已作废并取消当前标记） */
export function obsoleteDrawing(id: string): Promise<AjaxResult> {
  return request({ url: `/material/drawing/${id}/obsolete`, method: 'put' })
}

/** 逻辑删除图纸（物理文件保留，便于审计追溯） */
export function delDrawing(id: string | string[]): Promise<AjaxResult> {
  return request({ url: '/material/drawing/' + id, method: 'delete' })
}

/** 下载图纸文件（后端以附件流返回，前端按原始文件名保存） */
export function downloadDrawing(id: string, fileName?: string) {
  return request({
    url: `/material/drawing/${id}/download`,
    method: 'get',
    responseType: 'blob',
    timeout: 120000
  }).then((data: any) => {
    saveAs(new Blob([data]), fileName || `drawing_${id}`)
  })
}
