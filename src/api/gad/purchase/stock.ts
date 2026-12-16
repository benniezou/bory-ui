import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type {
  StockBalance,
  StockBalancePage,
  StockBalanceQueryParams,
  StockTransaction,
  StockTransactionPage,
  StockTransactionQueryParams
} from '@/types/gad/purchase/stock'

/**
 * GAD-02.2.8 库存余额/流水只读 API（后端 `SupplyStockLedgerController`）。
 *
 * 纯查询无写操作；company_id 必传（服务端强制谓词）；
 * 余额支持按物品聚合（aggregateByItem）与白名单排序（available/onHand/updatedAt + asc/desc）。
 */

const BASE_URL = '/gad/supply/stock'

function requireCompany(companyId?: string): string {
  const value = String(companyId ?? '').trim()
  if (value === '') {
    throw new Error('缺少公司上下文，库存台账必须按公司隔离查询')
  }
  return value
}

export async function listStockBalances(query: StockBalanceQueryParams): Promise<StockBalancePage> {
  const response = await request({
    url: `${BASE_URL}/balance/list`,
    method: 'get',
    params: { ...query, companyId: requireCompany(query.companyId) }
  })
  return normalizePage<StockBalance>(unwrapResponse<unknown>(response))
}

export async function listStockTransactions(
  query: StockTransactionQueryParams
): Promise<StockTransactionPage> {
  const response = await request({
    url: `${BASE_URL}/transaction/list`,
    method: 'get',
    params: { ...query, companyId: requireCompany(query.companyId) }
  })
  return normalizePage<StockTransaction>(unwrapResponse<unknown>(response))
}
