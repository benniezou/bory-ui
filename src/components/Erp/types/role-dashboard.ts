export type ErpRoleKey = 'supply_chain' | 'production' | 'warehouse_qc' | 'executive';

export interface ErpRoleOption { key: ErpRoleKey; label: string; badge?: string; }

export interface ErpKpiMetric {
  key: string;
  label: string;
  value: string | number;
  unit?: string;
  trend?: string;
  trendType?: 'up' | 'down' | 'flat';
  theme?: 'primary' | 'success' | 'warning' | 'danger' | 'neutral';
}

export interface ErpTodoItem {
  id: string | number;
  docType: string;
  docTypeCode: string;
  docNo: string;
  summary: string;
  applicant: string;
  createTime: string;
  amount?: number;
  urgent?: boolean;
  waitingHours?: number;
}

export interface ErpStockAlertItem {
  id: string | number;
  materialCode: string;
  materialName: string;
  spec?: string;
  warehouseName: string;
  availableStock: number;
  safetyStock: number;
  shortageQty: number;
  unit?: string;
}

export interface ErpDeliveryAlertItem {
  id: string | number;
  docNo: string;
  partnerName: string;
  direction: 'outbound' | 'inbound';
  deliveryDate: string;
  remainDays: number;
  progressPct: number;
  riskLevel: 'overdue' | 'urgent' | 'normal';
}

export interface ErpQuickActionItem {
  key: string;
  label: string;
  docTypeCode: string;
  roles: ErpRoleKey[];
  buttonType?: 'primary' | 'success' | 'warning' | 'info' | 'default';
  shortcut?: string;
}

export interface ErpDashboardPayload {
  kpis: ErpKpiMetric[];
  todos: ErpTodoItem[];
  stockAlerts: ErpStockAlertItem[];
  deliveryAlerts: ErpDeliveryAlertItem[];
}
