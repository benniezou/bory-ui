export type ErpFilterFieldType = 'text' | 'number' | 'select' | 'date' | 'daterange';

export interface ErpFilterOption { label: string; value: string | number | boolean; }

export interface ErpFilterField {
  prop: string;
  label: string;
  type?: ErpFilterFieldType;
  primary?: boolean;
  placeholder?: string;
  options?: ErpFilterOption[];
  width?: number | string;
}

export type ErpListColumnType = 'text' | 'docNo' | 'status' | 'number' | 'money' | 'date';

export interface ErpStatusTagConfig {
  label: string;
  theme: 'draft' | 'pending' | 'approved' | 'completed' | 'danger';
}

export interface ErpListColumn {
  prop: string;
  label: string;
  type?: ErpListColumnType;
  isDocNo?: boolean;
  width?: number | string;
  minWidth?: number | string;
  align?: 'left' | 'center' | 'right';
  fixed?: 'left' | 'right' | false;
  visible?: boolean;
  sortable?: boolean | 'custom';
  precision?: number;
  prefix?: string;
  summary?: 'sum' | 'none';
  statusMap?: Record<string, ErpStatusTagConfig>;
}

export interface ErpListRow { id?: string | number; docNo?: string; [key: string]: unknown; }

export interface ErpListQueryParams {
  pageNum: number;
  pageSize: number;
  sortField?: string;
  sortOrder?: 'ascending' | 'descending' | null;
  [key: string]: unknown;
}

export interface ErpListPageResponse<T = ErpListRow> { list: T[]; total: number; }
