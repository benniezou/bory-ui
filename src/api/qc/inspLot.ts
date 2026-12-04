import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  QcInspLot,
  QcInspLotQueryParams,
  QcInspLotStats,
  QcJudgeSubmitDTO,
  QcLotDetailVO,
} from '@/types/api/qc/inspLot'

/** 查询检验批分页列表 */
export function listInspLot(query: QcInspLotQueryParams): Promise<TableDataInfo<QcInspLot[]>> {
  return request({ url: '/qc/insp-lot/list', method: 'get', params: query })
}

/** 查询检验批顶部统计 */
export function getInspLotStats(): Promise<AjaxResult<QcInspLotStats>> {
  return request({ url: '/qc/insp-lot/stats', method: 'get' })
}

/** 查询检验批详情（主档 + 库存桥接 + 项目/实测结果） */
export function getInspLotDetail(id: string): Promise<AjaxResult<QcLotDetailVO>> {
  return request({ url: '/qc/insp-lot/' + id, method: 'get' })
}

/** 提交检验判定（同事务完成库存放行/冻结与 NCR 生成） */
export function completeJudge(data: QcJudgeSubmitDTO): Promise<AjaxResult> {
  return request({ url: '/qc/insp-lot/complete-judge', method: 'post', data })
}

/** 取消检验批（库存保持 IQC_PENDING，仅待检/检验中可取消） */
export function cancelInspLot(id: string): Promise<AjaxResult> {
  return request({ url: '/qc/insp-lot/' + id + '/cancel', method: 'post' })
}
