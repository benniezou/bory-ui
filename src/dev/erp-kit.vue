<script setup lang="ts" name="ErpKitPreview">
import { ElMessage } from 'element-plus'
import { Moon, Sunny } from '@element-plus/icons-vue'
import ErpQueryListPage from '@/components/Erp/ErpQueryListPage.vue'
import ErpMasterDetailLayout from '@/components/Erp/ErpMasterDetailLayout.vue'
import ErpEditableTable from '@/components/Erp/ErpEditableTable.vue'
import MaterialSelectorDialog from '@/components/Erp/MaterialSelectorDialog.vue'
import ErpAuditTimeline from '@/components/Erp/ErpAuditTimeline.vue'
import ErpRoleDashboard from '@/components/Erp/ErpRoleDashboard.vue'
import { applyFontSize } from '@/utils/fontSize'
import useSettingsStore from '@/store/modules/settings'
import useAppStore from '@/store/modules/app'
import type { ErpListColumn, ErpFilterField, ErpListRow } from '@/components/Erp/types/query-list'
import type { ErpHeaderField } from '@/components/Erp/types/master-detail'
import type {
  ErpDetailRow,
  ErpEditableColumn,
  ErpMaterialItem,
  ErpMaterialPageResult,
  ErpMaterialQuery,
  ErpBatchStockQuery,
  ErpBatchStockResult
} from '@/components/Erp/types/editable-table'
import type { ErpApprovalNode, ErpAuditLogItem } from '@/components/Erp/types/audit-timeline'
import type {
  ErpDashboardPayload,
  ErpDeliveryAlertItem,
  ErpQuickActionItem,
  ErpStockAlertItem,
  ErpTodoItem
} from '@/components/Erp/types/role-dashboard'

const settingsStore = useSettingsStore()
const fontTier = ref<'large' | 'default' | 'small'>('default')

function toggleTheme(): void {
  settingsStore.toggleTheme()
}

function changeFontTier(tier: 'large' | 'default' | 'small'): void {
  fontTier.value = tier
  applyFontSize(tier)
}

const MOCK_MATERIALS: ErpMaterialItem[] = [
  { id: '60', materialCode: 'MAT-0001', materialName: '伺服电机', spec: '1.5kW / 220V', unit: '台', baseUnitId: '1', availableStock: 12, defaultPrice: 1250 },
  { id: '61', materialCode: 'MAT-0002', materialName: '减速机', spec: 'RV-40', unit: '台', baseUnitId: '1', availableStock: 3, defaultPrice: 860 },
  { id: '62', materialCode: 'MAT-0003', materialName: '铝合金型材', spec: '4040 / 6m', unit: '根', baseUnitId: '2', availableStock: 48, defaultPrice: 95 }
]

async function mockFetchMaterials(query: ErpMaterialQuery): Promise<ErpMaterialPageResult> {
  const kw = (query.keyword ?? '').trim().toLowerCase()
  const filtered = MOCK_MATERIALS.filter((m) =>
    !kw || m.materialCode.toLowerCase().includes(kw) || m.materialName.toLowerCase().includes(kw)
  )
  const start = (query.pageNum - 1) * query.pageSize
  return { list: filtered.slice(start, start + query.pageSize), total: filtered.length }
}

async function mockFetchBatchStock(_query: ErpBatchStockQuery): Promise<ErpBatchStockResult> {
  return MOCK_MATERIALS.map((m) => ({
    materialId: m.id,
    materialCode: m.materialCode,
    availableStock: m.availableStock,
    warehouseName: '主仓'
  }))
}

interface MockOrder extends ErpListRow {
  poNo: string
  supplierName: string
  orderDate: string
  deliveryDate: string
  totalAmount: number
  auditStatus: string
  poStatus: string
}

const mockRows: MockOrder[] = [
  { id: '1', poNo: 'PO202612050001', supplierName: '苏州精密机械有限公司', orderDate: '2026-12-01', deliveryDate: '2026-12-15', totalAmount: 128000, auditStatus: '2', poStatus: '1' },
  { id: '2', poNo: 'PO202612050002', supplierName: '宁波自动化元件厂', orderDate: '2026-12-03', deliveryDate: '2026-12-20', totalAmount: 46350.5, auditStatus: '1', poStatus: '0' }
]

const mockFilterFields: ErpFilterField[] = [
  { prop: 'poNo', label: '订单号', type: 'text', primary: true, width: 180 },
  {
    prop: 'auditStatus',
    label: '审批状态',
    type: 'select',
    primary: true,
    width: 130,
    options: [
      { label: '草稿', value: '0' },
      { label: '待审批', value: '1' },
      { label: '已审批', value: '2' }
    ]
  },
  { prop: 'orderDate', label: '下单日期', type: 'daterange', width: 240 }
]

const mockColumns: ErpListColumn[] = [
  { prop: 'poNo', label: '订单号', type: 'docNo', width: 190 },
  { prop: 'supplierName', label: '供应商', minWidth: 200 },
  { prop: 'orderDate', label: '下单日期', type: 'date', width: 110 },
  { prop: 'deliveryDate', label: '约定交货', type: 'date', width: 110 },
  { prop: 'totalAmount', label: '含税金额', type: 'money', width: 130, summary: 'sum' },
  {
    prop: 'auditStatus',
    label: '审批状态',
    type: 'status',
    width: 110,
    align: 'center',
    statusMap: {
      '0': { label: '草稿', theme: 'draft' },
      '1': { label: '待审批', theme: 'pending' },
      '2': { label: '已审批', theme: 'approved' }
    }
  },
  { prop: 'poStatus', label: '执行状态', type: 'text', width: 110 }
]

const detailForm = ref<Record<string, any>>({
  supplierId: '1',
  orderDate: '2026-12-05',
  deliveryDate: '2026-12-20',
  currency: 'CNY',
  taxRate: 13,
  paymentDays: 30,
  remark: 'DEV 预览数据'
})

const headerFields: ErpHeaderField[] = [
  {
    prop: 'supplierId',
    label: '供应商',
    type: 'select',
    required: true,
    options: [
      { label: '苏州精密机械有限公司', value: '1' },
      { label: '宁波自动化元件厂', value: '2' }
    ]
  },
  { prop: 'orderDate', label: '下单日期', type: 'date', required: true },
  { prop: 'deliveryDate', label: '约定交货', type: 'date', required: true },
  { prop: 'currency', label: '结算币种', type: 'text' },
  { prop: 'taxRate', label: '默认税率%', type: 'number', precision: 2 },
  { prop: 'paymentDays', label: '账期(天)', type: 'number', precision: 0 },
  { prop: 'remark', label: '备注', type: 'textarea', span: 2, rows: 1 }
]

const lines = ref<ErpDetailRow[]>([
  { _rowId: 'row_1', materialCode: 'MAT-0001', materialName: '伺服电机', spec: '1.5kW / 220V', unit: '台', availableStock: 12, quantity: 2, unitPrice: 1250, amount: 2500 },
  { _rowId: 'row_2', materialCode: 'MAT-0002', materialName: '减速机', spec: 'RV-40', unit: '台', availableStock: 3, quantity: 1, unitPrice: 860, amount: 860 }
])

const lineColumns: ErpEditableColumn[] = [
  { prop: 'materialCode', label: '物料', type: 'material', minWidth: 240, required: true },
  { prop: 'spec', label: '规格型号', minWidth: 150, editable: false },
  { prop: 'quantity', label: '数量', type: 'number', width: 110, precision: 2, required: true },
  { prop: 'unitPrice', label: '单价', type: 'number', width: 110, precision: 2 },
  { prop: 'amount', label: '金额', width: 120, summary: 'sum' }
]

const materialDialogVisible = ref(false)

const approvalNodes: ErpApprovalNode[] = [
  { nodeId: 'n1', nodeName: '采购主管', stepOrder: 1, status: 'approved', approverName: '张伟', approverRole: '采购经理', actionTime: '2026-12-05 09:20', durationText: '1小时' },
  { nodeId: 'n2', nodeName: '财务审核', stepOrder: 2, status: 'pending', approverName: '李娜', approverRole: '财务主管' },
  { nodeId: 'n3', nodeName: '总经理', stepOrder: 3, status: 'waiting' }
]

const auditLogs: ErpAuditLogItem[] = [
  {
    id: 'l1',
    category: 'create',
    actionTitle: '创建单据',
    operatorName: '王强',
    operatorRole: '采购员',
    operateTime: '2026-12-05 08:40',
    sourceChannel: 'Web',
    remark: '根据采购申请创建采购订单'
  },
  {
    id: 'l2',
    category: 'update',
    actionTitle: '修改单价',
    operatorName: '王强',
    operatorRole: '采购员',
    operateTime: '2026-12-05 09:02',
    fieldChanges: [
      { fieldProp: 'unitPrice', fieldLabel: '含税单价', oldValue: 1200, newValue: 1250, isNumeric: true, precision: 2, prefix: '¥' }
    ]
  },
  {
    id: 'l3',
    category: 'approve',
    actionTitle: '审批通过',
    operatorName: '张伟',
    operatorRole: '采购经理',
    operateTime: '2026-12-05 09:20',
    remark: '同意采购'
  }
]

const quickActions: ErpQuickActionItem[] = [
  { key: 'qa1', label: '新建采购订单', docTypeCode: 'PO', roles: ['supply_chain'], buttonType: 'primary', shortcut: 'Alt+N' },
  { key: 'qa2', label: '库存查询', docTypeCode: 'STOCK', roles: ['supply_chain', 'warehouse_qc'] }
]

const dashboardData: ErpDashboardPayload = {
  kpis: [
    { key: 'todo', label: '待我审批', value: 6, unit: '单', trend: '+2', trendType: 'up', theme: 'warning' },
    { key: 'overdue', label: '逾期交期', value: 3, unit: '单', trend: '-1', trendType: 'down', theme: 'danger' },
    { key: 'stock', label: '库存预警', value: 12, unit: '项', trend: '持平', trendType: 'flat', theme: 'primary' },
    { key: 'amount', label: '本月采购额', value: '128.6', unit: '万', trend: '+8.2%', trendType: 'up', theme: 'success' }
  ],
  todos: [
    { id: 't1', docType: '采购订单', docTypeCode: 'PO', docNo: 'PO202612050001', summary: '伺服电机紧急采购', applicant: '王强', createTime: '2026-12-05 08:40', amount: 128000, urgent: true, waitingHours: 5 },
    { id: 't2', docType: '采购订单', docTypeCode: 'PO', docNo: 'PO202612050002', summary: '自动化元件补库', applicant: '赵敏', createTime: '2026-12-05 10:10', amount: 46350.5, waitingHours: 2 }
  ],
  stockAlerts: [
    { id: 's1', materialCode: 'MAT-0001', materialName: '伺服电机', warehouseName: '主仓', availableStock: 3, safetyStock: 10, shortageQty: 7, unit: '台' }
  ],
  deliveryAlerts: [
    { id: 'd1', docNo: 'PO202612050001', partnerName: '苏州精密机械有限公司', direction: 'inbound', deliveryDate: '2026-12-06', remainDays: 1, progressPct: 40, riskLevel: 'urgent' }
  ]
}

onBeforeUnmount(() => applyFontSize(useAppStore().size))
</script>

<template>
  <div class="erp-kit-page">
    <div class="kit-topbar">
      <div class="kit-title-group">
        <span class="kit-title">ERP 组件预览</span>
        <span class="kit-subtitle">DEV only · /dev/erp-kit</span>
      </div>
      <div class="kit-actions">
        <el-button-group size="small">
          <el-button :type="fontTier === 'large' ? 'primary' : 'default'" @click="changeFontTier('large')">较大</el-button>
          <el-button :type="fontTier === 'default' ? 'primary' : 'default'" @click="changeFontTier('default')">默认</el-button>
          <el-button :type="fontTier === 'small' ? 'primary' : 'default'" @click="changeFontTier('small')">稍小</el-button>
        </el-button-group>
        <el-button size="small" :icon="settingsStore.isDark ? Sunny : Moon" @click="toggleTheme">
          {{ settingsStore.isDark ? '浅色' : '深色' }}
        </el-button>
      </div>
    </div>

    <section class="kit-section">
      <h3 class="kit-section-title">1. 查询列表页壳（DataTable + Pagination）</h3>
      <ErpQueryListPage
        title="采购订单"
        storage-key="dev-erp-kit-list"
        :filter-fields="mockFilterFields"
        :columns="mockColumns"
        :rows="mockRows"
        :total-count="mockRows.length"
        :show-action-column="false"
        :open-drawer-on-doc-click="false"
        @doc-click="(row: MockOrder) => ElMessage.info(`打开单据：${row.poNo}`)"
      />
    </section>

    <section class="kit-section">
      <h3 class="kit-section-title">2. 全页主从布局 + 可编辑明细</h3>
      <ErpMasterDetailLayout
        v-model="detailForm"
        doc-title="采购订单"
        doc-no="PO202612050001"
        status="draft"
        :header-fields="headerFields"
        :show-nav-pager="false"
        :show-approve="false"
        :show-print="false"
        header-section-title="订单主信息"
        detail-section-title="订单明细"
        @back="ElMessage.info('返回列表')"
        @save="ElMessage.success('保存草稿（预览）')"
      >
        <template #detail>
          <ErpEditableTable
            v-model="lines"
            :columns="lineColumns"
            :fetch-materials="mockFetchMaterials"
            :fetch-batch-stock="mockFetchBatchStock"
            :material-category-options="[]"
            height="360"
          />
        </template>
      </ErpMasterDetailLayout>
    </section>

    <section class="kit-section">
      <h3 class="kit-section-title">3. 物料选择弹窗</h3>
      <el-button type="primary" plain @click="materialDialogVisible = true">打开物料选择器</el-button>
      <MaterialSelectorDialog
        v-model="materialDialogVisible"
        :fetch-materials="mockFetchMaterials"
        :show-stock="true"
        @confirm="(items: ErpMaterialItem[]) => ElMessage.success(`已选择 ${items.length} 条物料`)"
      />
    </section>

    <section class="kit-section">
      <h3 class="kit-section-title">4. 审批进度 + 操作审计</h3>
      <ErpAuditTimeline :approval-nodes="approvalNodes" :audit-logs="auditLogs" />
    </section>

    <section class="kit-section">
      <h3 class="kit-section-title">5. 角色工作台</h3>
      <ErpRoleDashboard
        :quick-actions="quickActions"
        :dashboard-data="dashboardData"
        @quick-create="(action: ErpQuickActionItem) => ElMessage.info(`快速新建：${action.label}`)"
        @todo-open="(row: ErpTodoItem) => ElMessage.info(`打开待办：${row.docNo}`)"
        @todo-approve="(row: ErpTodoItem) => ElMessage.success(`审批：${row.docNo}`)"
        @stock-replenish="(row: ErpStockAlertItem) => ElMessage.info(`补货：${row.materialCode}`)"
        @delivery-open="(row: ErpDeliveryAlertItem) => ElMessage.info(`打开交期：${row.docNo}`)"
      />
    </section>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/tokens.scss' as t;

.erp-kit-page { min-height: 100vh; padding: 10px 12px 24px; background: var(--erp-page-bg); }
.kit-topbar {
  display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; margin-bottom: 10px; padding: 8px 12px;
  background: var(--erp-surface); border: 1px solid var(--erp-border); border-radius: t.$radius-sm;
  .kit-title-group { display: flex; align-items: baseline; gap: 8px; }
  .kit-title { font-size: calc(var(--erp-font-base) + 3px); font-weight: 700; color: var(--erp-heading); }
  .kit-subtitle { font-size: t.$font-xs; color: var(--erp-text-3); }
  .kit-actions { display: flex; align-items: center; gap: 8px; }
}
.kit-section { margin-bottom: 14px; }
.kit-section-title { margin: 0 0 6px; font-size: t.$font-sm; font-weight: 700; color: var(--erp-text-2); }
</style>
