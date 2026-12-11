<script setup lang="ts">
import { computed, ref } from 'vue';
import { Check, Close, Clock, EditPen, RefreshLeft, DocumentAdd, Operation, Search } from '@element-plus/icons-vue';
import type {
  ErpApprovalNode, ErpApprovalNodeStatus, ErpAuditActionCategory, ErpAuditLogItem, ErpFieldChangeItem
} from './types/audit-timeline';

interface Props {
  approvalNodes?: ErpApprovalNode[];
  auditLogs?: ErpAuditLogItem[];
  mode?: 'both' | 'approval' | 'audit';
  defaultExpandChanges?: boolean;
  showFilter?: boolean;
  approvalTitle?: string;
  auditTitle?: string;
}

const props = withDefaults(defineProps<Props>(), {
  approvalNodes: () => [],
  auditLogs: () => [],
  mode: 'both',
  defaultExpandChanges: true,
  showFilter: true,
  approvalTitle: '审批流节点进度',
  auditTitle: '操作审计与字段变更记录'
});

const emit = defineEmits<{
  (e: 'node-click', node: ErpApprovalNode): void;
  (e: 'log-click', log: ErpAuditLogItem): void;
}>();

const selectedCategory = ref<'all' | ErpAuditActionCategory>('all');
const searchKeyword = ref('');
const collapsedLogIds = ref<Set<string | number>>(new Set());

const CATEGORY_OPTIONS: Array<{ value: 'all' | ErpAuditActionCategory; label: string }> = [
  { value: 'all', label: '全部操作' },
  { value: 'approve', label: '审批通过' },
  { value: 'reject', label: '驳回/退回' },
  { value: 'update', label: '字段修改' },
  { value: 'create', label: '创建单据' },
  { value: 'unapprove', label: '反审核/撤回' },
  { value: 'status', label: '状态变更' }
];

const APPROVAL_STATUS_META: Record<ErpApprovalNodeStatus, { label: string; className: string }> = {
  approved: { label: '已通过', className: 'is-approved' },
  pending: { label: '审批中', className: 'is-pending' },
  rejected: { label: '已驳回', className: 'is-rejected' },
  skipped: { label: '已跳过', className: 'is-skipped' },
  waiting: { label: '未到达', className: 'is-waiting' }
};

const filteredAuditLogs = computed<ErpAuditLogItem[]>(() => {
  const kw = searchKeyword.value.trim().toLowerCase();
  return props.auditLogs.filter((item: ErpAuditLogItem) => {
    if (selectedCategory.value !== 'all' && item.category !== selectedCategory.value) return false;
    if (!kw) return true;
    const inBasic = item.actionTitle.toLowerCase().includes(kw) || item.operatorName.toLowerCase().includes(kw) || (item.remark ?? '').toLowerCase().includes(kw);
    const inChanges = (item.fieldChanges ?? []).some((fc: ErpFieldChangeItem) => fc.fieldLabel.toLowerCase().includes(kw) || String(fc.oldValue ?? '').toLowerCase().includes(kw) || String(fc.newValue ?? '').toLowerCase().includes(kw));
    return inBasic || inChanges;
  });
});

const isLogChangesExpanded = (logId: string | number): boolean =>
  props.defaultExpandChanges ? !collapsedLogIds.value.has(logId) : collapsedLogIds.value.has(logId);

const toggleLogChanges = (logId: string | number): void => {
  const next = new Set(collapsedLogIds.value);
  if (next.has(logId)) next.delete(logId);
  else next.add(logId);
  collapsedLogIds.value = next;
};

const formatChangeValue = (val: string | number | boolean | null | undefined, change: ErpFieldChangeItem): string => {
  if (val === null || val === undefined || val === '') return '(空)';
  if (typeof val === 'boolean') return val ? '是' : '否';
  if (change.isNumeric) {
    const num = Number(val);
    if (Number.isFinite(num)) {
      const prec = change.precision ?? 2;
      return `${change.prefix ?? ''}${num.toLocaleString('zh-CN', { minimumFractionDigits: prec, maximumFractionDigits: prec })}`;
    }
  }
  return `${change.prefix ?? ''}${String(val)}`;
};

const getCategoryTagClass = (cat: ErpAuditActionCategory): string => {
  if (cat === 'approve') return 'cat-approve';
  if (cat === 'reject' || cat === 'unapprove') return 'cat-reject';
  if (cat === 'update') return 'cat-update';
  if (cat === 'create') return 'cat-create';
  return 'cat-system';
};
</script>

<template>
  <div class="erp-audit-timeline">
    <section v-if="(mode === 'both' || mode === 'approval') && approvalNodes.length > 0" class="audit-section-card">
      <div class="section-header">
        <span class="section-title">{{ approvalTitle }}</span>
        <span class="section-count tabular-nums">{{ approvalNodes.length }} 个节点</span>
      </div>
      <div class="approval-flow-strip">
        <div v-for="(node, idx) in approvalNodes" :key="node.nodeId" class="approval-node-card" :class="APPROVAL_STATUS_META[node.status]?.className" @click="emit('node-click', node)">
          <div class="node-top-row">
            <div class="node-left">
              <span class="node-step-badge tabular-nums">{{ node.stepOrder ?? (Number(idx) + 1) }}</span>
              <span class="node-name">{{ node.nodeName }}</span>
            </div>
            <span class="node-status-pill">{{ APPROVAL_STATUS_META[node.status]?.label }}</span>
          </div>
          <div class="node-meta-row">
            <span>{{ node.approverName || '待指定审批人' }}<template v-if="node.approverRole"> · {{ node.approverRole }}</template></span>
            <span v-if="node.durationText" class="node-duration tabular-nums"><el-icon><Clock /></el-icon>{{ node.durationText }}</span>
          </div>
          <div v-if="node.actionTime" class="node-time tabular-nums">{{ node.actionTime }}</div>
          <div v-if="node.comment" class="node-comment" :title="node.comment">批注：{{ node.comment }}</div>
        </div>
      </div>
    </section>

    <section v-if="mode === 'both' || mode === 'audit'" class="audit-section-card">
      <div class="section-header">
        <div class="header-left">
          <span class="section-title">{{ auditTitle }}</span>
          <span class="section-count tabular-nums">{{ filteredAuditLogs.length }} 条记录</span>
        </div>
        <div v-if="showFilter" class="filter-controls">
          <el-select v-model="selectedCategory" size="small" style="width: 126px">
            <el-option v-for="opt in CATEGORY_OPTIONS" :key="opt.value" :label="opt.label" :value="opt.value" />
          </el-select>
          <el-input v-model="searchKeyword" size="small" clearable placeholder="搜操作人/字段/值" :prefix-icon="Search" style="width: 168px" />
        </div>
      </div>

      <div v-if="filteredAuditLogs.length === 0" class="empty-audit-box">暂无符合条件的操作审计记录</div>

      <div v-else class="timeline-list">
        <div v-for="log in filteredAuditLogs" :key="log.id" class="timeline-item" @click="emit('log-click', log)">
          <div class="timeline-axis">
            <span class="axis-dot" :class="getCategoryTagClass(log.category)">
              <el-icon v-if="log.category === 'approve'"><Check /></el-icon>
              <el-icon v-else-if="log.category === 'reject'"><Close /></el-icon>
              <el-icon v-else-if="log.category === 'update'"><EditPen /></el-icon>
              <el-icon v-else-if="log.category === 'create'"><DocumentAdd /></el-icon>
              <el-icon v-else-if="log.category === 'unapprove'"><RefreshLeft /></el-icon>
              <el-icon v-else><Operation /></el-icon>
            </span>
            <span class="axis-line" />
          </div>

          <div class="timeline-content">
            <div class="log-header-line">
              <div class="log-title-group">
                <span class="log-cat-badge" :class="getCategoryTagClass(log.category)">{{ log.actionTitle }}</span>
                <span class="log-operator">{{ log.operatorName }}<span v-if="log.operatorRole" class="operator-role">({{ log.operatorRole }})</span></span>
                <span v-if="log.sourceChannel" class="source-tag">{{ log.sourceChannel }}</span>
              </div>
              <div class="log-right-meta">
                <button v-if="log.fieldChanges && log.fieldChanges.length > 0" type="button" class="toggle-diff-btn" @click.stop="toggleLogChanges(log.id)">
                  {{ isLogChangesExpanded(log.id) ? '收起变更' : `查看变更 (${log.fieldChanges.length})` }}
                </button>
                <span class="log-time tabular-nums">{{ log.operateTime }}</span>
              </div>
            </div>
            <div v-if="log.remark" class="log-remark">{{ log.remark }}</div>

            <div v-if="log.fieldChanges && log.fieldChanges.length > 0 && isLogChangesExpanded(log.id)" class="field-diff-table">
              <div class="diff-thead">
                <span class="col-field">变更字段</span><span class="col-old">变更前 (旧值)</span><span class="col-arrow">→</span><span class="col-new">变更后 (新值)</span>
              </div>
              <div v-for="(chg, cIdx) in log.fieldChanges" :key="`${log.id}_${chg.fieldProp}_${cIdx}`" class="diff-row">
                <span class="col-field field-name">{{ chg.fieldLabel }}</span>
                <span class="col-old old-val" :class="{ 'tabular-nums': chg.isNumeric }">{{ formatChangeValue(chg.oldValue, chg) }}</span>
                <span class="col-arrow">→</span>
                <span class="col-new new-val" :class="{ 'tabular-nums': chg.isNumeric }">{{ formatChangeValue(chg.newValue, chg) }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/tokens.scss' as t;

.erp-audit-timeline { display: flex; flex-direction: column; gap: 8px; }
.audit-section-card { background: var(--erp-surface); border: 1px solid var(--erp-border); border-radius: t.$radius-sm; }
.section-header {
  display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; min-height: 32px; padding: 4px 10px;
  background: var(--erp-surface-2); border-bottom: 1px solid var(--erp-border-light);
  .header-left, .filter-controls { display: flex; align-items: center; gap: 8px; }
  .section-title { font-size: t.$font-sm; font-weight: 700; color: var(--erp-heading); }
  .section-count { font-size: t.$font-xs; color: var(--erp-text-3); }
}
.approval-flow-strip { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 8px; padding: 10px; }
.approval-node-card {
  border: 1px solid var(--erp-border); border-left-width: 3px; border-radius: t.$radius-sm; padding: 7px 9px; background: var(--erp-surface); cursor: pointer;
  &.is-approved { border-left-color: var(--erp-success); .node-status-pill { color: var(--erp-success); background: var(--erp-success-bg); border-color: var(--erp-success-border); } }
  &.is-pending { border-left-color: var(--erp-warning); background: var(--erp-warning-bg); .node-status-pill { color: var(--erp-warning); background: var(--erp-warning-bg); border-color: var(--erp-warning-border); } }
  &.is-rejected { border-left-color: var(--erp-danger); .node-status-pill { color: var(--erp-danger); background: var(--erp-danger-bg); border-color: var(--erp-danger-border); } }
  &.is-skipped, &.is-waiting { border-left-color: var(--erp-border-strong); .node-status-pill { color: var(--erp-text-2); background: var(--erp-surface-3); border-color: var(--erp-border); } }
  .node-top-row, .node-meta-row { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 4px; }
  .node-left { display: flex; align-items: center; gap: 6px; }
  .node-step-badge { display: inline-flex; align-items: center; justify-content: center; width: 17px; height: 17px; font-size: 10px; font-weight: 700; border-radius: t.$radius-sm; background: var(--erp-surface-3); color: var(--erp-text-2); }
  .node-name { font-size: t.$font-sm; font-weight: 700; color: var(--erp-text-1); }
  .node-status-pill { font-size: 10px; font-weight: 600; padding: 0 5px; line-height: 16px; border-radius: t.$radius-sm; border: 1px solid transparent; }
  .node-meta-row { font-size: t.$font-xs; color: var(--erp-text-2); }
  .node-time { font-size: t.$font-xs; color: var(--erp-text-3); }
  .node-comment { margin-top: 4px; padding-top: 4px; border-top: 1px dashed var(--erp-border-light); font-size: t.$font-xs; color: var(--erp-text-2); }
}
.empty-audit-box { padding: 20px; text-align: center; font-size: t.$font-sm; color: var(--erp-text-3); }
.timeline-list { padding: 10px 12px; }
.timeline-item { display: flex; gap: 10px; cursor: pointer; &:last-child .axis-line { display: none; } }
.timeline-axis {
  display: flex; flex-direction: column; align-items: center; width: 22px; flex-shrink: 0;
  .axis-dot {
    display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; border-radius: t.$radius-sm;
    color: var(--erp-on-accent); font-size: t.$font-xs; background: var(--erp-text-3);
    &.cat-approve { background: var(--erp-success); }
    &.cat-reject { background: var(--erp-danger); }
    &.cat-update { background: t.$accent-600; }
    &.cat-create { background: var(--erp-success); }
  }
  .axis-line { flex: 1; width: 1px; min-height: 14px; background: var(--erp-border); margin: 3px 0; }
}
.timeline-content { flex: 1; padding-bottom: 12px; min-width: 0; }
.log-header-line {
  display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px;
  .log-title-group, .log-right-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
  .log-cat-badge {
    font-size: t.$font-xs; font-weight: 700; padding: 1px 6px; border-radius: t.$radius-sm; border: 1px solid transparent;
    &.cat-approve { color: var(--erp-success); background: var(--erp-success-bg); border-color: var(--erp-success-border); }
    &.cat-reject { color: var(--erp-danger); background: var(--erp-danger-bg); border-color: var(--erp-danger-border); }
    &.cat-update { color: var(--erp-info); background: var(--erp-info-bg); border-color: var(--erp-info-border); }
    &.cat-create { color: var(--erp-success); background: var(--erp-success-bg); border-color: var(--erp-success-border); }
  }
  .log-operator { font-size: t.$font-sm; font-weight: 600; color: var(--erp-text-1); .operator-role { font-weight: 400; color: var(--erp-text-3); } }
  .source-tag { font-size: 10px; padding: 0 4px; line-height: 16px; color: var(--erp-text-2); background: var(--erp-surface-3); border-radius: t.$radius-sm; }
  .toggle-diff-btn { border: none; background: transparent; color: var(--erp-accent); font-size: t.$font-xs; font-weight: 600; cursor: pointer; padding: 0; }
  .log-time { font-size: t.$font-xs; color: var(--erp-text-3); }
}
.log-remark { margin-top: 4px; font-size: t.$font-sm; color: var(--erp-text-2); }
.field-diff-table {
  margin-top: 6px; border: 1px solid var(--erp-border-light); border-radius: t.$radius-sm; overflow: hidden; font-size: t.$font-xs;
  .diff-thead, .diff-row { display: grid; grid-template-columns: 130px minmax(90px, 1fr) 24px minmax(90px, 1fr); align-items: center; gap: 6px; padding: 4px 8px; }
  .diff-thead { background: var(--erp-surface-2); border-bottom: 1px solid var(--erp-border-light); font-weight: 600; color: var(--erp-text-2); }
  .diff-row { background: var(--erp-surface); border-bottom: 1px solid var(--erp-border-light); &:last-child { border-bottom: none; } }
  .field-name { font-weight: 600; color: var(--erp-text-1); }
  .col-arrow { text-align: center; color: var(--erp-text-3); font-weight: 700; }
  .old-val { color: var(--erp-danger); background: var(--erp-danger-bg); padding: 1px 5px; border-radius: t.$radius-sm; text-decoration: line-through; }
  .new-val { color: var(--erp-success); background: var(--erp-success-bg); padding: 1px 5px; border-radius: t.$radius-sm; font-weight: 600; }
}
.tabular-nums { font-variant-numeric: tabular-nums; }
</style>
