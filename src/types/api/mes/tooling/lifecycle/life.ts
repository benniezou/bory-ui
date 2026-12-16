import type { PageDomain } from '../../../common'
import type { MoldLifeRecord } from '../mold/mold'

/** 寿命台账列表行（后端 MoldLifeRecordVO：台账 + 模具编号/名称快照） */
export interface MoldLifeRecordVO extends MoldLifeRecord {
  moldCode?: string
  moldName?: string
}

/** 寿命台账查询（模具/变动类型/日期范围；日期格式 yyyy-MM-dd） */
export interface MoldLifeRecordQuery extends PageDomain {
  moldId?: string
  changeType?: string
  beginTime?: string
  endTime?: string
}

/** 寿命预警查询（默认只返回 WARNING/ALARM/CRITICAL） */
export interface MoldWarningQuery extends PageDomain {
  /** 关键字（模具编号 OR 名称模糊） */
  keyword?: string
  lifeWarningLevel?: string
}

/** 人工调整累计寿命入参（对应后端 AdjustLifeDTO） */
export interface AdjustLifeForm {
  moldId: string
  /** 调整数量：正=增加累计寿命，负=修正高估，不能为 0 */
  changeQty: number
  /** 调整原因（必填，写入 ADJUST 台账） */
  reason: string
}

/** 修改设计寿命入参（对应后端 ChangeDesignLifeDTO） */
export interface ChangeDesignLifeForm {
  moldId: string
  /** 新设计寿命（> 0，重算剩余寿命/寿命率/提醒值） */
  designLife: number
  /** 修改原因（必填，写入状态日志留痕） */
  reason: string
}

/** 超寿命放行入参（对应后端 ReleaseLifeDTO） */
export interface ReleaseLifeForm {
  /** 本次放行数量（> 0，累加到 life_release_qty） */
  qty: number
  /** 放行原因（必填，与审批人一并写入状态日志） */
  reason: string
}
