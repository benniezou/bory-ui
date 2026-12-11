<script setup lang="ts">
import { computed, ref } from 'vue';
import type { FormInstance, FormRules } from 'element-plus';
import {
  ArrowLeft, ArrowRight, Check, DocumentChecked, Printer, RefreshLeft, ArrowUp, ArrowDown
} from '@element-plus/icons-vue';
import type { ErpDocStatus, ErpHeaderField, ErpStatusStampConfig } from './types/master-detail';

export interface ErpMasterFormData { [key: string]: any; }

interface Props {
  docTitle?: string;
  docNo?: string;
  status?: ErpDocStatus;
  statusMap?: Partial<Record<ErpDocStatus, ErpStatusStampConfig>>;
  headerFields: ErpHeaderField[];
  extraRules?: FormRules;
  headerSectionTitle?: string;
  detailSectionTitle?: string;
  readonly?: boolean;
  saving?: boolean;
  submitting?: boolean;
  showNavPager?: boolean;
  hasPrev?: boolean;
  hasNext?: boolean;
  showSave?: boolean;
  showApprove?: boolean;
  showUnapprove?: boolean;
  showPrint?: boolean;
  stickyTop?: number;
}

const props = withDefaults(defineProps<Props>(), {
  docTitle: '业务单据',
  docNo: '',
  status: 'draft',
  statusMap: () => ({}),
  extraRules: () => ({}),
  headerSectionTitle: '单据主信息',
  detailSectionTitle: '单据明细',
  readonly: false,
  saving: false,
  submitting: false,
  showNavPager: true,
  hasPrev: true,
  hasNext: true,
  showSave: true,
  showApprove: true,
  showUnapprove: false,
  showPrint: true,
  stickyTop: 0
});

const modelValue = defineModel<ErpMasterFormData>({ required: true });

const emit = defineEmits<{
  (e: 'back'): void;
  (e: 'prev'): void;
  (e: 'next'): void;
  (e: 'save', formData: ErpMasterFormData): void;
  (e: 'approve', formData: ErpMasterFormData): void;
  (e: 'unapprove', formData: ErpMasterFormData): void;
  (e: 'print', formData: ErpMasterFormData): void;
  (e: 'field-change', payload: { prop: string; value: unknown; formData: ErpMasterFormData }): void;
}>();

const formRef = ref<FormInstance | null>(null);
const headerCollapsed = ref(false);

const DEFAULT_STATUS_MAP: Record<ErpDocStatus, ErpStatusStampConfig> = {
  draft: { label: '草稿', theme: 'draft' },
  pending: { label: '待审批', theme: 'pending' },
  approved: { label: '已审核', theme: 'approved' },
  completed: { label: '已完成', theme: 'completed' },
  rejected: { label: '已驳回', theme: 'danger' },
  cancelled: { label: '已作废', theme: 'danger' }
};

const currentStamp = computed<ErpStatusStampConfig>(() =>
  props.statusMap[props.status] ?? DEFAULT_STATUS_MAP[props.status as ErpDocStatus] ?? DEFAULT_STATUS_MAP.draft
);

const mergedRules = computed<FormRules>(() => {
  const rules: FormRules = { ...props.extraRules };
  for (const field of props.headerFields) {
    const fieldRules = field.rules ? (Array.isArray(field.rules) ? field.rules : [field.rules]) : [];
    if (!field.required && fieldRules.length === 0) continue;
    const existing = rules[field.prop];
    const existingRules = Array.isArray(existing) ? existing : existing ? [existing] : [];
    const requiredRule = field.required
      ? [{
          required: true,
          message: `请填写${field.label}`,
          trigger: field.type === 'select' || field.type === 'date' ? 'change' : 'blur'
        }]
      : [];
    rules[field.prop] = [...requiredRule, ...fieldRules, ...existingRules];
  }
  return rules;
});

const isFieldReadonly = (field: ErpHeaderField): boolean => props.readonly || Boolean(field.readonly);

const handleFieldUpdate = (prop: string, value: unknown): void => {
  modelValue.value = { ...modelValue.value, [prop]: value };
  emit('field-change', { prop, value, formData: modelValue.value });
};

const validateHeader = async (): Promise<boolean> => {
  if (!formRef.value) return true;
  try {
    await formRef.value.validate();
    return true;
  } catch {
    return false;
  }
};

const clearHeaderValidate = (): void => formRef.value?.clearValidate();

const onApproveClick = async (): Promise<void> => {
  if (!(await validateHeader())) return;
  emit('approve', modelValue.value);
};

defineExpose({ validateHeader, clearHeaderValidate, formRef });
</script>

<template>
  <div class="erp-master-detail-layout">
    <header class="erp-sticky-header" :style="{ top: `${stickyTop}px` }">
      <div class="header-left">
        <el-button size="small" :icon="ArrowLeft" @click="emit('back')">返回</el-button>
        <div class="doc-identity">
          <span class="doc-title">{{ docTitle }}</span>
          <span v-if="docNo" class="doc-no font-mono-code">{{ docNo }}</span>
          <span class="erp-status-pill" :class="`is-${currentStamp.theme}`">{{ currentStamp.label }}</span>
        </div>
        <div v-if="showNavPager" class="doc-pager">
          <el-button-group size="small">
            <el-button :icon="ArrowLeft" :disabled="!hasPrev" @click="emit('prev')">上一张</el-button>
            <el-button :disabled="!hasNext" @click="emit('next')">
              下一张<el-icon class="el-icon--right"><ArrowRight /></el-icon>
            </el-button>
          </el-button-group>
        </div>
      </div>

      <div class="header-right">
        <slot name="actions-before" />
        <el-button v-if="showSave && !readonly" size="small" :loading="saving" @click="emit('save', modelValue)">保存草稿</el-button>
        <el-button v-if="showApprove && !readonly" type="primary" size="small" :icon="Check" :loading="submitting" @click="onApproveClick">审核通过</el-button>
        <el-button v-if="showUnapprove && readonly" type="warning" plain size="small" :icon="RefreshLeft" @click="emit('unapprove', modelValue)">反审核</el-button>
        <el-button v-if="showPrint" size="small" :icon="Printer" @click="emit('print', modelValue)">打印</el-button>
        <slot name="actions" />
      </div>
    </header>

    <section class="erp-master-section">
      <div class="section-bar">
        <div class="section-title-group">
          <el-icon class="section-icon"><DocumentChecked /></el-icon>
          <span class="section-title">{{ headerSectionTitle }}</span>
          <slot name="header-extra" />
        </div>
        <el-button link size="small" @click="headerCollapsed = !headerCollapsed">
          {{ headerCollapsed ? '展开主表' : '收起主表' }}
          <el-icon class="el-icon--right"><component :is="headerCollapsed ? ArrowDown : ArrowUp" /></el-icon>
        </el-button>
      </div>

      <div v-show="!headerCollapsed" class="master-body-wrapper">
        <div class="erp-status-stamp" :class="`is-${currentStamp.theme}`" aria-hidden="true">
          <div class="stamp-inner"><span class="stamp-text">{{ currentStamp.label }}</span></div>
        </div>

        <el-form ref="formRef" v-enter-next :model="modelValue" :rules="mergedRules" label-width="92px" label-position="right" size="small" class="erp-compact-grid-form">
          <div v-for="field in headerFields" :key="field.prop" class="grid-cell" :style="{ gridColumn: `span ${Math.min(Math.max(field.span ?? 1, 1), 4)}` }">
            <el-form-item :prop="field.prop" :label="field.label" class="compact-form-item">
              <slot :name="`field-${field.prop}`" :field="field" :model="modelValue" :readonly="isFieldReadonly(field)" :update="(val: unknown) => handleFieldUpdate(field.prop, val)">
                <div v-if="isFieldReadonly(field)" class="readonly-field-box" :class="{ 'font-mono-code': field.mono }">{{ modelValue[field.prop] ?? '-' }}</div>
                <el-input-number v-else-if="field.type === 'number'" :model-value="Number(modelValue[field.prop] ?? 0)" :controls="false" :precision="field.precision ?? 2" class="w-full tabular-nums" @update:model-value="(val: unknown) => handleFieldUpdate(field.prop, val ?? 0)" />
                <el-select v-else-if="field.type === 'select'" :model-value="modelValue[field.prop]" filterable clearable class="w-full" @update:model-value="(val: unknown) => handleFieldUpdate(field.prop, val)">
                  <el-option v-for="opt in field.options ?? []" :key="String(opt.value)" :label="opt.label" :value="opt.value" :disabled="opt.disabled" />
                </el-select>
                <el-date-picker v-else-if="field.type === 'date' || field.type === 'datetime'" :model-value="modelValue[field.prop]" :type="field.type === 'datetime' ? 'datetime' : 'date'" :value-format="field.type === 'datetime' ? 'YYYY-MM-DD HH:mm:ss' : 'YYYY-MM-DD'" class="w-full" @update:model-value="(val: unknown) => handleFieldUpdate(field.prop, val)" />
                <el-input v-else-if="field.type === 'textarea'" :model-value="String(modelValue[field.prop] ?? '')" type="textarea" :rows="field.rows ?? 1" @update:model-value="(val: unknown) => handleFieldUpdate(field.prop, val)" />
                <el-switch v-else-if="field.type === 'switch'" :model-value="Boolean(modelValue[field.prop])" @update:model-value="(val: unknown) => handleFieldUpdate(field.prop, val)" />
                <el-input v-else :model-value="String(modelValue[field.prop] ?? '')" :class="{ 'font-mono-code': field.mono }" clearable @update:model-value="(val: unknown) => handleFieldUpdate(field.prop, val)" />
              </slot>
            </el-form-item>
          </div>
        </el-form>
      </div>
    </section>

    <section class="erp-detail-section">
      <div class="section-bar">
        <div class="section-title-group">
          <span class="section-title">{{ detailSectionTitle }}</span>
          <slot name="detail-extra" />
        </div>
        <slot name="detail-toolbar" />
      </div>
      <div class="detail-body-wrapper">
        <slot name="detail" :readonly="readonly" :model="modelValue" />
        <slot />
      </div>
    </section>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/tokens.scss' as t;

.erp-master-detail-layout { display: flex; flex-direction: column; gap: 8px; background-color: var(--erp-page-bg); min-height: 100%; }
.erp-sticky-header {
  position: sticky; z-index: 20; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px;
  min-height: 40px; padding: 5px 10px; background-color: var(--erp-surface); border: 1px solid var(--erp-border); border-radius: t.$radius-sm;
  box-shadow: var(--erp-shadow-sm);
  .header-left, .header-right, .doc-identity { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
  .doc-title { font-size: calc(var(--erp-font-base) + 1px); font-weight: 700; color: var(--erp-heading); }
  .doc-no { font-size: t.$font-sm; font-weight: 600; color: var(--erp-info); background-color: var(--erp-info-bg); border: 1px solid var(--erp-info-border); padding: 1px 6px; border-radius: t.$radius-sm; }
}
.erp-status-pill {
  display: inline-flex; align-items: center; height: 20px; padding: 0 7px; font-size: t.$font-xs; font-weight: 600; border-radius: t.$radius-sm; border: 1px solid transparent;
  &.is-draft { color: var(--erp-text-2); background-color: var(--erp-surface-3); border-color: var(--erp-border); }
  &.is-pending { color: var(--erp-warning); background-color: var(--erp-warning-bg); border-color: var(--erp-warning-border); }
  &.is-approved { color: var(--erp-info); background-color: var(--erp-info-bg); border-color: var(--erp-info-border); }
  &.is-completed { color: var(--erp-success); background-color: var(--erp-success-bg); border-color: var(--erp-success-border); }
  &.is-danger { color: var(--erp-danger); background-color: var(--erp-danger-bg); border-color: var(--erp-danger-border); }
}
.erp-master-section, .erp-detail-section { background-color: var(--erp-surface); border: 1px solid var(--erp-border); border-radius: t.$radius-sm; }
.section-bar {
  display: flex; align-items: center; justify-content: space-between; height: 30px; padding: 0 10px; background-color: var(--erp-surface-2); border-bottom: 1px solid var(--erp-border-light);
  .section-title-group { display: inline-flex; align-items: center; gap: 6px; }
  .section-icon { color: var(--erp-accent); font-size: 14px; }
  .section-title { font-size: t.$font-sm; font-weight: 700; color: var(--erp-heading); }
}
.master-body-wrapper { position: relative; padding: 10px 12px 6px; }
.erp-status-stamp {
  position: absolute; top: 8px; right: 24px; z-index: 5; pointer-events: none; transform: rotate(-14deg); opacity: 0.85; user-select: none;
  .stamp-inner { border: 2px solid currentColor; border-radius: t.$radius; padding: 2px 10px; outline: 1px dashed currentColor; outline-offset: -4px; }
  .stamp-text { font-size: 14px; font-weight: 800; letter-spacing: 2px; line-height: 22px; }
  &.is-draft { color: var(--erp-text-3); } &.is-pending { color: var(--erp-warning); } &.is-approved { color: var(--erp-info); } &.is-completed { color: var(--erp-success); } &.is-danger { color: var(--erp-danger); }
}
.erp-compact-grid-form { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px 12px; }
@media (max-width: 1200px) { .erp-compact-grid-form { grid-template-columns: repeat(2, minmax(0, 1fr)); } .grid-cell { grid-column: span 1 !important; } }
.compact-form-item { margin-bottom: 4px !important; }
.readonly-field-box { width: 100%; min-height: 24px; line-height: 22px; padding: 0 8px; font-size: t.$font-sm; color: var(--erp-text-2); background-color: var(--erp-surface-2); border: 1px solid var(--erp-border-light); border-radius: t.$radius-sm; }
.detail-body-wrapper { padding: 8px 10px 10px; }
.font-mono-code { font-family: t.$font-mono; }
.tabular-nums { font-variant-numeric: tabular-nums; }
.w-full { width: 100%; }
</style>
