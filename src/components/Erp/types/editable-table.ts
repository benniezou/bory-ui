export type ErpCellFieldType = 'text' | 'number' | 'select' | 'date' | 'material';

export interface ErpSelectOption {
  label: string;
  value: string | number;
  extra?: Record<string, unknown>;
}

export interface ErpMaterialItem {
  id: string | number;
  materialCode: string;
  materialName: string;
  spec?: string;
  unit?: string;
  /** 基本计量单位 ID（物料主档 baseUnitId） */
  baseUnitId?: string;
  /** 基本计量单位名称（物料主档 baseUnitName） */
  baseUnitName?: string;
  categoryName?: string;
  warehouseName?: string;
  availableStock: number;
  defaultPrice?: number;
  [key: string]: unknown;
}

export interface ErpMaterialQuery {
  pageNum: number;
  pageSize: number;
  keyword?: string;
  categoryId?: string;
  warehouseSiteId?: string;
}

export interface ErpMaterialPageResult {
  list: ErpMaterialItem[];
  total: number;
}

export interface ErpBatchStockQuery {
  warehouseSiteId?: string;
  materialCodes: string[];
  materialIds: Array<string | number>;
}

export interface ErpBatchStockItem {
  materialId?: string | number;
  materialCode?: string;
  availableStock: number;
  warehouseName?: string;
}

export type ErpBatchStockResult =
  | ErpBatchStockItem[]
  | Record<string, number | { availableStock: number; warehouseName?: string }>;

export interface ErpEditableColumn {
  prop: string;
  label: string;
  width?: number | string;
  minWidth?: number | string;
  align?: 'left' | 'center' | 'right';
  editable?: boolean;
  type?: ErpCellFieldType;
  required?: boolean;
  precision?: number;
  min?: number;
  options?: ErpSelectOption[];
  summary?: 'sum' | 'none';
  summaryPrefix?: string;
}

export interface ErpDetailRow {
  _rowId: string;
  materialId?: string | number;
  materialCode?: string;
  materialName?: string;
  spec?: string;
  unit?: string;
  unitId?: string;
  unitName?: string;
  availableStock?: number;
  quantity?: number;
  unitPrice?: number;
  amount?: number;
  [key: string]: unknown;
}
