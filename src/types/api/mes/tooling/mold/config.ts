import type { BaseEntity } from '../../../common'

/** 模具类型配置（表 mold_type_config） */
export interface MoldTypeConfig extends BaseEntity {
  id?: string
  /** 类型编码：INJECTION/STAMPING/DIE_CASTING/OTHER_MOLD/FIXTURE（种子固定，不可改） */
  typeCode?: string
  /** 类型名称（种子固定，不可改） */
  typeName?: string
  /** 默认寿命方式：COUNTER/OUTPUT_QTY */
  lifeMethod?: string
  /** 允许的寿命方式，库中为逗号串（列表接口原样返回，type-options 拆成数组） */
  allowedLifeMethods?: string
  /** 默认寿命单位 */
  lifeUnit?: string
  /** 提醒比例(%) */
  warningRate?: number
  /** 预警比例(%) */
  alarmRate?: number
  /** 高风险比例(%) */
  criticalRate?: number
  /** 是否启用：1 启用 / 0 停用 */
  enabled?: number
  /** 排序号 */
  sortNo?: number
}

/** 模具类型下拉选项（type-options，allowedLifeMethods 已拆为数组） */
export interface MoldTypeOption {
  typeCode: string
  typeName: string
  defaultLifeMethod: string
  allowedLifeMethods: string[]
  lifeUnit: string
  warningRate: number
  alarmRate: number
  criticalRate: number
  sortNo: number
}
