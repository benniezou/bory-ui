<script lang="ts">
// 模块级常量：withDefaults 的默认值工厂在编译期会被提升到模块作用域，
// 不能引用 <script setup> 内局部声明的变量（@vue/compiler-sfc 3.5 硬性校验）
import type { ErpQuickActionItem, ErpRoleOption } from './types/role-dashboard';

const DEFAULT_ROLES: ErpRoleOption[] = [
  { key: 'supply_chain', label: '供应链与采购', badge: 'SCM' },
  { key: 'production', label: '生产计划与车间', badge: 'MRP/MES' },
  { key: 'warehouse_qc', label: '仓储与质检', badge: 'WMS/QC' },
  { key: 'executive', label: '运营管理总览', badge: 'OPS' }
];

const DEFAULT_QUICK_ACTIONS: ErpQuickActionItem[] = [
  { key: 'create_po', label: '新建采购订单', docTypeCode: 'PO', roles: ['supply_chain', 'executive'], buttonType: 'primary', shortcut: 'Alt+1' },
  { key: 'create_so', label: '新建销售订单', docTypeCode: 'SO', roles: ['supply_chain', 'executive'], buttonType: 'default', shortcut: 'Alt+2' },
  { key: 'create_pr', label: '请购需求申请', docTypeCode: 'PR', roles: ['supply_chain', 'production'], buttonType: 'default' },
  { key: 'create_wo', label: '新建生产工单', docTypeCode: 'WO', roles: ['production', 'executive'], buttonType: 'primary', shortcut: 'Alt+1' },
  { key: 'create_issue', label: '生产领料单', docTypeCode: 'MAT_ISSUE', roles: ['production', 'warehouse_qc'], buttonType: 'default' },
  { key: 'create_os', label: '委外加工单', docTypeCode: 'OS_ORDER', roles: ['supply_chain', 'production'], buttonType: 'default' },
  { key: 'create_in', label: '采购/完工入库', docTypeCode: 'INV_IN', roles: ['warehouse_qc', 'executive'], buttonType: 'primary', shortcut: 'Alt+1' },
  { key: 'create_out', label: '销售发货出库', docTypeCode: 'INV_OUT', roles: ['warehouse_qc', 'supply_chain'], buttonType: 'default' },
  { key: 'create_qc', label: '来料/成品报检', docTypeCode: 'QC_INSP', roles: ['warehouse_qc', 'production'], buttonType: 'default' }
];
</script>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { ElMessage } from 'element-plus';
import { Plus, Refresh, WarningFilled, Clock, Check, Right, Box, Van, Stamp } from '@element-plus/icons-vue';
import type {
  ErpDashboardPayload, ErpDeliveryAlertItem, ErpKpiMetric, ErpRoleKey, ErpStockAlertItem, ErpTodoItem
} from './types/role-dashboard';

interface Props {
  modelValue?: ErpRoleKey;
  roles?: ErpRoleOption[];
  storageKey?: string;
  quickActions?: ErpQuickActionItem[];
  fetchDashboardData?: (role: ErpRoleKey) => Promise<ErpDashboardPayload>;
  dashboardData?: ErpDashboardPayload;
  loading?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  modelValue: 'supply_chain',
  roles: () => DEFAULT_ROLES,
  storageKey: 'erp_dashboard_active_role',
  quickActions: () => DEFAULT_QUICK_ACTIONS,
  fetchDashboardData: undefined,
  dashboardData: undefined,
  loading: false
});

const emit = defineEmits<{
  (e: 'update:modelValue', role: ErpRoleKey): void;
  (e: 'role-change', role: ErpRoleKey): void;
  (e: 'quick-create', action: ErpQuickActionItem): void;
  (e: 'todo-open', item: ErpTodoItem): void;
  (e: 'todo-approve', item: ErpTodoItem): void;
  (e: 'stock-replenish', item: ErpStockAlertItem): void;
  (e: 'delivery-open', item: ErpDeliveryAlertItem): void;
}>();

const activeRole = ref<ErpRoleKey>(props.modelValue);
const internalLoading = ref(false);
const activeTodoCategory = ref<string>('ALL');
const alertTab = ref<'stock' | 'delivery'>('stock');
const internalPayload = ref<ErpDashboardPayload>({ kpis: [], todos: [], stockAlerts: [], deliveryAlerts: [] });

const isLoading = computed(() => props.loading || internalLoading.value);
const currentPayload = computed<ErpDashboardPayload>(() => {
  if (props.fetchDashboardData) return internalPayload.value;
  if (props.dashboardData) return props.dashboardData;
  return buildFallbackMockByRole(activeRole.value);
});

const currentRoleObj = computed(() => props.roles.find((r: ErpRoleOption) => r.key === activeRole.value) ?? props.roles[0]);
const visibleQuickActions = computed(() => props.quickActions.filter((act: ErpQuickActionItem) => act.roles.includes(activeRole.value)));

const todoCategories = computed(() => {
  const map = new Map<string, { code: string; label: string; count: number }>();
  for (const item of currentPayload.value.todos) {
    const existing = map.get(item.docTypeCode);
    if (existing) existing.count += 1;
    else map.set(item.docTypeCode, { code: item.docTypeCode, label: item.docType, count: 1 });
  }
  return Array.from(map.values());
});

const filteredTodos = computed(() =>
  activeTodoCategory.value === 'ALL' ? currentPayload.value.todos : currentPayload.value.todos.filter((t: ErpTodoItem) => t.docTypeCode === activeTodoCategory.value)
);

const overdueOrUrgentDeliveryCount = computed(() =>
  currentPayload.value.deliveryAlerts.filter((d: ErpDeliveryAlertItem) => d.riskLevel === 'overdue' || d.riskLevel === 'urgent').length
);

function buildFallbackMockByRole(role: ErpRoleKey): ErpDashboardPayload {
  const roleKpiMap: Record<ErpRoleKey, ErpKpiMetric[]> = {
    supply_chain: [
      { key: 'open_po', label: '执行中采购单', value: 28, unit: '单', trend: '+4', trendType: 'up', theme: 'primary' },
      { key: 'pending_ap', label: '待审供应链单据', value: 11, unit: '单', trend: '-3', trendType: 'down', theme: 'warning' },
      { key: 'stock_warn', label: '安全库存预警物料', value: 6, unit: '项', trend: '+2', trendType: 'up', theme: 'danger' },
      { key: 'on_time_rate', label: '本月准时交付率', value: '96.4', unit: '%', trend: '+1.2%', trendType: 'up', theme: 'success' }
    ],
    production: [
      { key: 'active_wo', label: '在制生产工单', value: 19, unit: '张', trend: '+2', trendType: 'up', theme: 'primary' },
      { key: 'wo_finish_rate', label: '工单计划达成率', value: '92.8', unit: '%', trend: '-0.8%', trendType: 'down', theme: 'warning' },
      { key: 'mat_shortage', label: '缺料待齐套工单', value: 4, unit: '张', trend: '+1', trendType: 'up', theme: 'danger' },
      { key: 'oee', label: '产线综合效率 OEE', value: '84.5', unit: '%', trend: '+2.1%', trendType: 'up', theme: 'success' }
    ],
    warehouse_qc: [
      { key: 'today_in', label: '今日待入库单', value: 14, unit: '单', trend: '+5', trendType: 'up', theme: 'primary' },
      { key: 'today_out', label: '今日待出库单', value: 17, unit: '单', trend: '+3', trendType: 'up', theme: 'warning' },
      { key: 'ncr_open', label: '质检不合格待处理', value: 3, unit: '批', trend: '持平', trendType: 'flat', theme: 'danger' },
      { key: 'inv_acc', label: '账实准确率', value: '99.7', unit: '%', trend: '+0.1%', trendType: 'up', theme: 'success' }
    ],
    executive: [
      { key: 'month_sales', label: '本月已审核订单额', value: '1,284,500', unit: '元', trend: '+12.6%', trendType: 'up', theme: 'primary' },
      { key: 'pending_total', label: '全流程待审批单据', value: 18, unit: '单', trend: '-4', trendType: 'down', theme: 'warning' },
      { key: 'risk_alerts', label: '库存/交期高风险项', value: 7, unit: '项', trend: '+1', trendType: 'up', theme: 'danger' },
      { key: 'otif', label: '订单按期足额交付率', value: '95.8', unit: '%', trend: '+0.9%', trendType: 'up', theme: 'success' }
    ]
  };
  return {
    kpis: roleKpiMap[role],
    todos: [
      { id: 101, docType: '采购订单', docTypeCode: 'PO', docNo: 'PO-20261205-019', summary: '星瑞机电 · 伺服电机与连接器补货', applicant: '张采购', createTime: '2026-12-05 09:15', amount: 68400, urgent: true, waitingHours: 4.5 },
      { id: 102, docType: '生产工单', docTypeCode: 'WO', docNo: 'WO-20261205-007', summary: '控制柜总成装配 · 计划产量 120 套', applicant: '李计划', createTime: '2026-12-05 08:40', urgent: true, waitingHours: 5.2 }
    ],
    stockAlerts: [
      { id: 201, materialCode: 'MAT-3004', materialName: '24V 导轨开关电源', spec: '150W MeanWell', warehouseName: '电子仓-01', availableStock: 18, safetyStock: 80, shortageQty: 62, unit: 'PCS' }
    ],
    deliveryAlerts: [
      { id: 301, docNo: 'SO-20261128-041', partnerName: '星瑞机电有限公司', direction: 'outbound', deliveryDate: '2026-12-04', remainDays: -1, progressPct: 75, riskLevel: 'overdue' }
    ]
  };
}

const loadDashboard = async (role: ErpRoleKey): Promise<void> => {
  if (!props.fetchDashboardData) return;
  internalLoading.value = true;
  try { internalPayload.value = await props.fetchDashboardData(role); } catch { ElMessage.error('加载角色工作台数据失败'); } finally { internalLoading.value = false; }
};

const handleRoleSelect = (role: ErpRoleKey): void => {
  activeRole.value = role; activeTodoCategory.value = 'ALL';
  emit('update:modelValue', role); emit('role-change', role);
  if (props.storageKey) { try { localStorage.setItem(props.storageKey, role); } catch {} }
  loadDashboard(role);
};

const formatMoney = (val?: number): string =>
  val === undefined || val === null ? '-' : `¥${Number(val).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

watch(() => props.modelValue, (val: ErpRoleKey) => { if (val && val !== activeRole.value) { activeRole.value = val; loadDashboard(val); } });
onMounted(() => {
  if (props.storageKey) { try { const saved = localStorage.getItem(props.storageKey) as ErpRoleKey | null; if (saved && props.roles.some((r: ErpRoleOption) => r.key === saved)) activeRole.value = saved; } catch {} }
  loadDashboard(activeRole.value);
});
</script>

<template>
  <div v-loading="isLoading" class="erp-role-dashboard">
    <section class="dashboard-top-bar">
      <div class="role-switcher-group">
        <span class="role-label">当前工作台角色：</span>
        <div class="role-pills">
          <button v-for="r in roles" :key="r.key" type="button" class="role-pill-btn" :class="{ 'is-active': activeRole === r.key }" @click="handleRoleSelect(r.key)">
            <span>{{ r.label }}</span><span v-if="r.badge" class="role-badge">{{ r.badge }}</span>
          </button>
        </div>
      </div>
      <el-button size="small" :icon="Refresh" @click="loadDashboard(activeRole)">刷新数据</el-button>
    </section>

    <section class="erp-panel quick-create-panel">
      <div class="panel-header">
        <div class="panel-title-wrap"><span class="panel-title">高频快捷开单</span><span class="panel-subtitle">（{{ currentRoleObj?.label }}常用单据）</span></div>
        <slot name="quick-actions-extra" :role="activeRole" />
      </div>
      <div class="quick-actions-grid">
        <button v-for="act in visibleQuickActions" :key="act.key" type="button" class="quick-action-card" :class="`is-${act.buttonType ?? 'default'}`" @click="emit('quick-create', act)">
          <el-icon><Plus /></el-icon><span>{{ act.label }}</span><span v-if="act.shortcut" class="qa-shortcut font-mono-code">{{ act.shortcut }}</span>
        </button>
      </div>
    </section>

    <section class="kpi-grid">
      <div v-for="kpi in currentPayload.kpis" :key="kpi.key" class="kpi-card" :class="`theme-${kpi.theme ?? 'primary'}`">
        <div class="kpi-top"><span class="kpi-label">{{ kpi.label }}</span><span v-if="kpi.trend" class="kpi-trend tabular-nums" :class="`trend-${kpi.trendType ?? 'flat'}`">{{ kpi.trend }}</span></div>
        <div class="kpi-value-row"><span class="kpi-value tabular-nums">{{ kpi.value }}</span><span v-if="kpi.unit" class="kpi-unit">{{ kpi.unit }}</span></div>
      </div>
    </section>

    <section class="main-workspace-grid">
      <div class="erp-panel">
        <div class="panel-header">
          <div class="panel-title-wrap"><el-icon class="todo-icon"><Stamp /></el-icon><span class="panel-title">待办单据审批</span><span class="count-chip tabular-nums">{{ filteredTodos.length }}</span></div>
          <div class="todo-filter-tabs">
            <button type="button" class="mini-tab" :class="{ 'is-active': activeTodoCategory === 'ALL' }" @click="activeTodoCategory = 'ALL'">全部 ({{ currentPayload.todos.length }})</button>
            <button v-for="cat in todoCategories" :key="cat.code" type="button" class="mini-tab" :class="{ 'is-active': activeTodoCategory === cat.code }" @click="activeTodoCategory = cat.code">{{ cat.label }} ({{ cat.count }})</button>
          </div>
        </div>
        <el-table :data="filteredTodos" border stripe size="small">
          <el-table-column prop="docType" label="单据类型" width="96" />
          <el-table-column prop="docNo" label="单据编号" width="150"><template #default="{ row }"><button type="button" class="doc-link font-mono-code" @click="emit('todo-open', row)">{{ row.docNo }}</button></template></el-table-column>
          <el-table-column prop="summary" label="业务摘要" min-width="180" show-overflow-tooltip><template #default="{ row }"><span v-if="row.urgent" class="urgent-tag">急</span><span>{{ row.summary }}</span></template></el-table-column>
          <el-table-column prop="amount" label="金额" width="115" align="right"><template #default="{ row }"><span class="tabular-nums">{{ formatMoney(row.amount) }}</span></template></el-table-column>
          <el-table-column label="审批操作" width="110" align="center" fixed="right">
            <template #default="{ row }">
              <el-button link type="primary" size="small" :icon="Check" @click="emit('todo-approve', row)">审批</el-button>
              <el-button link size="small" @click="emit('todo-open', row)">查看</el-button>
            </template>
          </el-table-column>
        </el-table>
      </div>

      <div class="erp-panel">
        <div class="panel-header">
          <div class="panel-title-wrap"><el-icon class="alert-icon"><WarningFilled /></el-icon><span class="panel-title">风险与异常预警</span></div>
          <div class="alert-switch-group">
            <button type="button" class="alert-tab-btn" :class="{ 'is-active': alertTab === 'stock' }" @click="alertTab = 'stock'"><el-icon><Box /></el-icon><span>安全库存 ({{ currentPayload.stockAlerts.length }})</span></button>
            <button type="button" class="alert-tab-btn" :class="{ 'is-active': alertTab === 'delivery' }" @click="alertTab = 'delivery'"><el-icon><Van /></el-icon><span>交期预警 ({{ overdueOrUrgentDeliveryCount }})</span></button>
          </div>
        </div>
        <el-table v-if="alertTab === 'stock'" :data="currentPayload.stockAlerts" border stripe size="small">
          <el-table-column prop="materialCode" label="物料编码" width="118"><template #default="{ row }"><span class="font-mono-code">{{ row.materialCode }}</span></template></el-table-column>
          <el-table-column prop="materialName" label="物料名称" min-width="145" show-overflow-tooltip />
          <el-table-column prop="availableStock" label="可用库存" width="92" align="right" />
          <el-table-column prop="safetyStock" label="安全库存" width="92" align="right" />
          <el-table-column prop="shortageQty" label="缺口" width="84" align="right"><template #default="{ row }"><span class="tabular-nums shortage-badge">-{{ row.shortageQty }}</span></template></el-table-column>
          <el-table-column label="补料" width="76" align="center" fixed="right"><template #default="{ row }"><el-button link type="primary" size="small" @click="emit('stock-replenish', row)">补货<el-icon class="el-icon--right"><Right /></el-icon></el-button></template></el-table-column>
        </el-table>
        <el-table v-else :data="currentPayload.deliveryAlerts" border stripe size="small">
          <el-table-column prop="docNo" label="单据编号" width="142"><template #default="{ row }"><button type="button" class="doc-link font-mono-code" @click="emit('delivery-open', row)">{{ row.docNo }}</button></template></el-table-column>
          <el-table-column prop="partnerName" label="客户/供应商" min-width="145" show-overflow-tooltip />
          <el-table-column prop="deliveryDate" label="交期" width="102" />
          <el-table-column prop="remainDays" label="剩余/超期" width="96" align="right"><template #default="{ row }"><span class="delivery-day-tag tabular-nums" :class="`is-${row.riskLevel}`"><el-icon><Clock /></el-icon>{{ row.remainDays < 0 ? `超期 ${Math.abs(row.remainDays)}d` : `剩 ${row.remainDays}d` }}</span></template></el-table-column>
          <el-table-column prop="progressPct" label="进度" width="110"><template #default="{ row }"><el-progress :percentage="Number(row.progressPct ?? 0)" :stroke-width="8" :status="row.riskLevel === 'overdue' ? 'exception' : undefined" /></template></el-table-column>
        </el-table>
      </div>
    </section>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/tokens.scss' as t;

.erp-role-dashboard { display: flex; flex-direction: column; gap: 8px; background-color: var(--erp-page-bg); }
.dashboard-top-bar {
  display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; padding: 6px 10px; background: var(--erp-surface); border: 1px solid var(--erp-border); border-radius: t.$radius-sm;
  .role-switcher-group, .role-pills { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
  .role-label { font-size: t.$font-sm; font-weight: 600; color: var(--erp-text-2); }
  .role-pill-btn {
    display: inline-flex; align-items: center; gap: 5px; height: 26px; padding: 0 10px; font-size: t.$font-sm; color: var(--erp-text-2); background: var(--erp-surface-2); border: 1px solid var(--erp-border); border-radius: t.$radius-sm; cursor: pointer;
    &.is-active { background: t.$accent-600; border-color: t.$accent-600; color: var(--erp-on-accent); font-weight: 600; .role-badge { background: var(--erp-on-accent); color: t.$accent-600; } }
  }
  .role-badge { font-size: 10px; padding: 0 4px; line-height: 15px; border-radius: t.$radius-sm; background: var(--erp-surface-3); color: var(--erp-text-2); }
}
.erp-panel { background: var(--erp-surface); border: 1px solid var(--erp-border); border-radius: t.$radius-sm; }
.panel-header {
  display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; min-height: 32px; padding: 4px 10px; background: var(--erp-surface-2); border-bottom: 1px solid var(--erp-border-light);
  .panel-title-wrap { display: inline-flex; align-items: center; gap: 6px; }
  .todo-icon { color: var(--erp-accent); }
  .alert-icon { color: var(--erp-danger); }
  .panel-title { font-size: t.$font-sm; font-weight: 700; color: var(--erp-heading); }
  .panel-subtitle { font-size: t.$font-xs; color: var(--erp-text-3); }
  .count-chip { display: inline-flex; align-items: center; justify-content: center; min-width: 18px; height: 18px; padding: 0 5px; font-size: t.$font-xs; font-weight: 700; color: var(--erp-info); background: var(--erp-info-bg); border: 1px solid var(--erp-info-border); border-radius: t.$radius-sm; }
}
.quick-actions-grid { display: flex; flex-wrap: wrap; gap: 8px; padding: 8px 10px; }
.quick-action-card {
  display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 10px; font-size: t.$font-sm; border-radius: t.$radius-sm; border: 1px solid var(--erp-border); background: var(--erp-surface); color: var(--erp-text-1); cursor: pointer;
  &.is-primary { background: t.$accent-600; border-color: t.$accent-600; color: var(--erp-on-accent); font-weight: 600; .qa-shortcut { background: var(--erp-on-accent); color: t.$accent-600; } }
  .qa-shortcut { font-size: 10px; padding: 0 4px; line-height: 15px; border-radius: t.$radius-sm; background: var(--erp-surface-3); color: var(--erp-text-3); }
}
.kpi-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
.kpi-card {
  background: var(--erp-surface); border: 1px solid var(--erp-border); border-top: 3px solid var(--erp-accent); border-radius: t.$radius-sm; padding: 8px 12px;
  &.theme-success { border-top-color: var(--erp-success); } &.theme-warning { border-top-color: var(--erp-warning); } &.theme-danger { border-top-color: var(--erp-danger); }
  .kpi-top { display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px; }
  .kpi-label { font-size: t.$font-xs; font-weight: 600; color: var(--erp-text-3); }
  .kpi-trend {
    font-size: t.$font-xs; font-weight: 600; padding: 0 5px; border-radius: t.$radius-sm;
    &.trend-up { color: var(--erp-success); background: var(--erp-success-bg); }
    &.trend-down { color: var(--erp-warning); background: var(--erp-warning-bg); }
    &.trend-flat { color: var(--erp-text-2); background: var(--erp-surface-3); }
  }
  .kpi-value-row { display: flex; align-items: baseline; gap: 4px; }
  .kpi-value { font-size: 20px; font-weight: 700; line-height: 24px; color: var(--erp-heading); }
  .kpi-unit { font-size: t.$font-xs; color: var(--erp-text-3); }
}
.main-workspace-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.todo-filter-tabs, .alert-switch-group { display: inline-flex; align-items: center; gap: 4px; }
.mini-tab, .alert-tab-btn {
  display: inline-flex; align-items: center; gap: 4px; height: 22px; padding: 0 7px; font-size: t.$font-xs; color: var(--erp-text-2); background: var(--erp-surface); border: 1px solid var(--erp-border); border-radius: t.$radius-sm; cursor: pointer;
  &.is-active { background: var(--erp-info-bg); border-color: var(--erp-accent); color: var(--erp-accent); font-weight: 600; }
}
.doc-link { padding: 0; border: none; background: transparent; color: var(--erp-accent); font-size: t.$font-sm; font-weight: 600; text-decoration: underline; cursor: pointer; }
.urgent-tag { display: inline-block; margin-right: 4px; padding: 0 4px; font-size: 10px; font-weight: 700; line-height: 15px; color: var(--erp-on-accent); background: var(--erp-danger); border-radius: t.$radius-sm; }
.shortage-badge { display: inline-block; padding: 0 5px; font-size: t.$font-xs; font-weight: 700; color: var(--erp-danger); background: var(--erp-danger-bg); border: 1px solid var(--erp-danger-border); border-radius: t.$radius-sm; }
.delivery-day-tag {
  display: inline-flex; align-items: center; gap: 2px; padding: 0 5px; font-size: t.$font-xs; font-weight: 600; border-radius: t.$radius-sm;
  &.is-overdue { color: var(--erp-danger); background: var(--erp-danger-bg); border: 1px solid var(--erp-danger-border); }
  &.is-urgent { color: var(--erp-warning); background: var(--erp-warning-bg); border: 1px solid var(--erp-warning-border); }
  &.is-normal { color: var(--erp-success); background: var(--erp-success-bg); border: 1px solid var(--erp-success-border); }
}
.font-mono-code { font-family: t.$font-mono; }
.tabular-nums { font-variant-numeric: tabular-nums; }
</style>
