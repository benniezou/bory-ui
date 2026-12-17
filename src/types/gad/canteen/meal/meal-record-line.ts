export interface CanteenMealRecordLineQuery {
  pageNum: number
  pageSize: number
  companyId?: string
  mealRecordId?: string
  dishId?: string
  keyword?: string
}

export interface CanteenMealRecordLineVO {
  id: string
  mealRecordId: string
  lineNo?: string | null
  dishId?: string | null
  dishCodeSnapshot?: string | null
  dishNameSnapshot?: string | null
  quantity?: string | null
  unitPrice?: string | null
  grossAmount?: string | null
  subsidyAmount?: string | null
  payableAmount?: string | null
  currencyCode?: string | null
  createdAt?: string | null
}

export interface CanteenMealRecordLineRequestPayload {
  lineNo?: number | null
  dishId?: string | null
  dishCodeSnapshot?: string | null
  dishNameSnapshot?: string | null
  quantity: number
  unitPrice?: number | null
  grossAmount: number
  subsidyAmount?: number | null
  payableAmount?: number | null
  currencyCode?: string | null
}

export interface CanteenMealRecordLineReplacePayload {
  companyId: string
  mealRecordId: string
  items: CanteenMealRecordLineRequestPayload[]
  reason?: string | null
  changeReason?: string | null
}
