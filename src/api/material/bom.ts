import request from '@/utils/request'
import type { AjaxResult, TableDataInfo } from '@/types'
import type {
  BomCycleCheckPayload,
  BomEcnLog,
  BomExpandQuery,
  BomTreeNode,
  BomUpgradePayload,
  BomWhereUsedQuery,
  BomWhereUsedRow,
  GrossRequirementRow,
  MaterialBom,
  MaterialBomQueryParams,
} from '@/types/api/material/bom'

// ==================== BOM 主表（草稿维护） ====================

/** 查询 BOM 版本台账分页列表 */
export function listBom(query: MaterialBomQueryParams): Promise<TableDataInfo<MaterialBom[]>> {
  return request({ url: '/material/bom/list', method: 'get', params: query })
}

/** 查询 BOM 详情（含子件明细与替代料） */
export function getBom(id: string): Promise<AjaxResult<MaterialBom>> {
  return request({ url: '/material/bom/' + id, method: 'get' })
}

/** 新增 BOM 草稿（单号由编码中心发号，状态固定草稿） */
export function addBom(data: MaterialBom): Promise<AjaxResult> {
  return request({ url: '/material/bom', method: 'post', data })
}

/** 修改 BOM 草稿（编码、成品料号、状态不可变更） */
export function updateBom(data: MaterialBom): Promise<AjaxResult> {
  return request({ url: '/material/bom', method: 'put', data })
}

/** 删除 BOM 草稿（仅草稿允许删除，子件与替代料物理清理） */
export function delBom(id: string | string[]): Promise<AjaxResult> {
  return request({ url: '/material/bom/' + id, method: 'delete' })
}

// ==================== 引擎（只读试算，不落库） ====================

/** 多级 BOM 树形递归展开（基于已发布+默认版本，虚拟件穿透） */
export function expandBomTree(query: BomExpandQuery): Promise<AjaxResult<BomTreeNode>> {
  return request({ url: '/material/bom/engine/tree', method: 'get', params: query })
}

/** 物料毛需求汇总计算（虚拟件自动穿透，仅统计最底层实际领料物料） */
export function calculateBomRequirements(query: BomExpandQuery): Promise<TableDataInfo<GrossRequirementRow[]>> {
  return request({ url: '/material/bom/engine/requirements', method: 'get', params: query })
}

/** 物料反查（where-used）：哪些 BOM 明细引用了该物料，行内带 BOM 版本与成品物料信息 */
export function listBomWhereUsed(query: BomWhereUsedQuery): Promise<AjaxResult<BomWhereUsedRow[]>> {
  return request({ url: '/material/bom/engine/where-used', method: 'get', params: query })
}

/** 循环引用校验（保存前预检，不落库；bomId 必填，新建草稿后才有 ID） */
export function checkBomCycle(data: BomCycleCheckPayload): Promise<AjaxResult> {
  return request({ url: '/material/bom/engine/check-cycle', method: 'post', data })
}

// ==================== 生命周期（明细/升版/发布/ECN） ====================

/** 受控保存草稿子件明细（整表替换，提交空列表表示清空） */
export function saveBomItems(data: BomCycleCheckPayload): Promise<AjaxResult> {
  return request({ url: '/material/bom/lifecycle/save-items', method: 'post', data })
}

/** 复制升版：生成新草稿、复制子件与替代料，并创建待审 ECN；返回新BOM主键 */
export function upgradeBom(data: BomUpgradePayload): Promise<AjaxResult<string>> {
  return request({ url: '/material/bom/lifecycle/upgrade', method: 'post', data })
}

/** 发布生效：成品物料行锁内归档旧默认版本并激活当前版本 */
export function publishBom(bomId: string): Promise<AjaxResult> {
  return request({ url: '/material/bom/lifecycle/publish/' + bomId, method: 'post' })
}

/** 查询成品物料的 ECN 工程变更历史 */
export function listBomEcnLogs(parentMaterialId: string): Promise<AjaxResult<BomEcnLog[]>> {
  return request({ url: '/material/bom/lifecycle/ecn/' + parentMaterialId, method: 'get' })
}
