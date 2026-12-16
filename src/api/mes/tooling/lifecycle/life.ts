import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type { Mold, MoldLifeRecord } from '@/types/api/mes/tooling/mold/mold'
import type {
  AdjustLifeForm,
  ChangeDesignLifeForm,
  MoldLifeRecordQuery,
  MoldLifeRecordVO,
  MoldWarningQuery,
  ReleaseLifeForm,
} from '@/types/api/mes/tooling/lifecycle/life'

/** 查询寿命台账分页列表（模具/变动类型/日期范围，create_time 倒序） */
export function listLifeRecords(query: MoldLifeRecordQuery): Promise<TableDataInfo<MoldLifeRecordVO>> {
  return request({ url: '/tooling/life/records', method: 'get', params: query })
}

/** 人工调整累计寿命（正负均可；写 ADJUST 台账；不自动解锁） */
export function adjustLife(data: AdjustLifeForm): Promise<AjaxResult<MoldLifeRecord>> {
  return request({ url: '/tooling/life/adjust', method: 'post', data })
}

/** 修改设计寿命（重算剩余寿命/寿命率/提醒值并留痕；不改变状态） */
export function changeDesignLife(data: ChangeDesignLifeForm): Promise<AjaxResult<Mold>> {
  return request({ url: '/tooling/life/design-life', method: 'post', data })
}

/** 查询寿命预警列表（默认 WARNING/ALARM/CRITICAL，按等级与寿命率排序） */
export function listLifeWarnings(query: MoldWarningQuery): Promise<TableDataInfo<Mold>> {
  return request({ url: '/tooling/life/warnings', method: 'get', params: query })
}

/** 超寿命放行（qty>0 累加额度；LOCKED 且额度覆盖超寿命量时解锁为 AVAILABLE） */
export function releaseLife(moldId: string, data: ReleaseLifeForm): Promise<AjaxResult<Mold>> {
  return request({ url: `/tooling/mold/${moldId}/life-release`, method: 'post', data })
}
