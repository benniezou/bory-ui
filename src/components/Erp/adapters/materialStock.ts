import { listMaterial } from '@/api/plm/material/info';
import { pageStock } from '@/api/erp/inv/stock/stock';
import type { Material, MaterialQueryParams } from '@/types/api/plm/material/info';
import type { InventoryBalance, StockQueryParams } from '@/types/api/erp/inv/stock/stock';
import type {
  ErpBatchStockItem,
  ErpBatchStockQuery,
  ErpBatchStockResult,
  ErpMaterialItem,
  ErpMaterialPageResult,
  ErpMaterialQuery
} from '@/components/Erp/types/editable-table';

/**
 * 物料分页适配器：
 * - 项目 Material 接口无可用库存/默认价，这里显式给 0 / undefined，由表格按仓库再取库存；
 * - 关键字启发式：纯编码字符按 materialCode 查，其余（中文/混合）按 materialName 查；
 * - baseUnitId 后端声明为 number | string（雪花ID以字符串下发），统一 String() 归一，
 *   以满足 ErpMaterialItem.baseUnitId?: string 契约。
 *
 * 注：项目 API 声明 TableDataInfo<Material[]>（rows 被推成 Material[][]），实际运行时为扁平行数组，
 * 与 src/views/tooling/* 一致，这里用 `as unknown as Material[]` 收敛为元素数组。
 */
export function createMaterialFetcher() {
  return async (query: ErpMaterialQuery): Promise<ErpMaterialPageResult> => {
    const params: MaterialQueryParams = {
      pageNum: query.pageNum,
      pageSize: query.pageSize
    };
    const keyword = (query.keyword ?? '').trim();
    if (keyword) {
      if (/^[A-Za-z0-9._-]+$/.test(keyword)) params.materialCode = keyword;
      else params.materialName = keyword;
    }
    if (query.categoryId) params.categoryId = query.categoryId;

    const res = await listMaterial(params);
    const rows = (res.rows || []) as unknown as Material[];
    const list: ErpMaterialItem[] = rows.map((m) => ({
      id: m.id ?? '',
      materialCode: m.materialCode ?? '',
      materialName: m.materialName ?? '',
      spec: m.specModel,
      unit: m.baseUnitName,
      baseUnitId: m.baseUnitId == null ? undefined : String(m.baseUnitId),
      baseUnitName: m.baseUnitName,
      availableStock: 0
    }));
    return { list, total: res.total ?? 0 };
  };
}

/**
 * 批量库存适配器：
 * 库存分页接口不支持按物料集合过滤，这里按 500 条/页扫描后在客户端按物料聚合。
 * 最多扫描 20 页（10000 行），避免极端情况下无限翻页；超出部分不计入可用量。
 */
export function createBatchStockFetcher() {
  return async (query: ErpBatchStockQuery): Promise<ErpBatchStockResult> => {
    const codeSet = new Set(query.materialCodes);
    const idSet = new Set(query.materialIds.map((id) => String(id)));
    const aggregated = new Map<string, ErpBatchStockItem>();
    const pageSize = 500;
    let pageNum = 1;
    let total = 0;

    do {
      const params: StockQueryParams = {
        pageNum,
        pageSize,
        warehouseSiteId: query.warehouseSiteId,
        onlyInStock: true
      };
      const res = await pageStock(params);
      const rows = (res.rows || []) as unknown as InventoryBalance[];
      total = res.total ?? 0;

      for (const row of rows) {
        const idMatched = row.materialId !== undefined && idSet.has(String(row.materialId));
        const codeMatched = row.materialCode !== undefined && codeSet.has(row.materialCode);
        if (!idMatched && !codeMatched) continue;

        const key = String(row.materialId ?? row.materialCode ?? '');
        const current = aggregated.get(key);
        const available = Number(row.availableQty ?? 0);
        if (current) {
          current.availableStock += available;
        } else {
          aggregated.set(key, {
            materialId: row.materialId,
            materialCode: row.materialCode,
            availableStock: available,
            warehouseName: row.warehouseName
          });
        }
      }
      pageNum += 1;
    } while ((pageNum - 1) * pageSize < total && pageNum <= 20);

    return Array.from(aggregated.values());
  };
}
