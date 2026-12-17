<script setup lang="ts" name="FmsDashboard">
/**
 * 财务工作台
 *
 * - 顶部选择会计期间（默认当前日期所在期间，否则取最近一期），右侧展示期间/结账状态
 * - 统计卡数据来自 /fms/workbench/summary：凭证状态计数、本期借贷发生额、科目数量
 * - 快捷入口跳转凭证新增/查询与期末结账
 */
import type { GlPeriod, DashboardSummary } from '@/types/api/fms/gl'
import { getWorkbenchSummary } from '@/api/fms/workbench/dashboard'
import { listPeriod } from '@/api/fms/gl'
import { parseTime } from '@/utils/ruoyi'

const router = useRouter()

const loading = ref(false)
const periods = ref<GlPeriod[]>([])
const selectedPeriodId = ref<string>()
const summary = ref<DashboardSummary>()

const PERIOD_STATUS_LABEL: Record<string, string> = {
  OPEN: '打开',
  CLOSING: '结账中',
  CLOSED: '已结账'
}

const CLOSE_STATUS_LABEL: Record<string, string> = {
  PENDING: '未结账',
  BLOCKED: '检查未通过',
  READY: '可结账',
  CLOSED: '已结账'
}

const periodOptions = computed(() =>
  periods.value.map((period: GlPeriod) => ({
    label: `${period.fiscalYear}年${String(period.periodNo).padStart(2, '0')}期`,
    value: String(period.id)
  }))
)

const currentPeriod = computed(() => periods.value.find((period: GlPeriod) => String(period.id) === selectedPeriodId.value))

function formatAmount(value?: number | null): string {
  const num = Number(value ?? 0)
  return num.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function formatDate(value?: string | null): string {
  return value ? String(value).slice(0, 10) : '—'
}

function periodStatusTheme(status?: string): string {
  if (status === 'OPEN') return 'is-ok'
  if (status === 'CLOSING') return 'is-warn'
  return 'is-mute'
}

function loadSummary(): void {
  loading.value = true
  getWorkbenchSummary(selectedPeriodId.value)
    .then((res) => {
      summary.value = res.data
    })
    .finally(() => {
      loading.value = false
    })
}

function loadPeriods(): void {
  listPeriod()
    .then((res) => {
      periods.value = (res.data ?? [])
        .slice()
        .sort((a, b) => (Number(b.fiscalYear) * 100 + Number(b.periodNo)) - (Number(a.fiscalYear) * 100 + Number(a.periodNo)))
      if (!selectedPeriodId.value && periods.value.length > 0) {
        const today = parseTime(new Date(), '{y}-{m}-{d}') as string
        const hit = periods.value.find((period: GlPeriod) => period.startDate && period.endDate
          && String(period.startDate).slice(0, 10) <= today && today <= String(period.endDate).slice(0, 10))
        const fallback = periods.value.find((period: GlPeriod) => period.periodStatus === 'OPEN') ?? periods.value[0]
        selectedPeriodId.value = String((hit ?? fallback).id)
      }
      loadSummary()
    })
    .catch(() => {
      loading.value = false
    })
}

function handlePeriodChange(): void {
  loadSummary()
}

loadPeriods()
</script>

<template>
  <div class="app-container fms-dashboard" v-loading="loading">
    <section class="dash-toolbar">
      <div class="toolbar-title">
        <span class="dash-title">财务工作台</span>
        <span v-if="currentPeriod" class="toolbar-sub">
          {{ formatDate(currentPeriod.startDate) }} ~ {{ formatDate(currentPeriod.endDate) }}
        </span>
      </div>
      <div class="toolbar-actions">
        <el-select v-model="selectedPeriodId" placeholder="选择会计期间" style="width: 180px" @change="handlePeriodChange">
          <el-option v-for="opt in periodOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
        </el-select>
        <el-button icon="Refresh" @click="loadSummary">刷新</el-button>
        <el-button type="primary" icon="Plus" v-hasPermi="['fms:voucher:add']" @click="router.push('/fms/voucher-edit')">
          新增凭证
        </el-button>
      </div>
    </section>

    <section class="dash-status">
      <div class="status-item">
        <span class="status-label">会计期间</span>
        <span class="status-value">{{ summary?.periodName ?? '—' }}</span>
      </div>
      <div class="status-item">
        <span class="status-label">期间状态</span>
        <span class="status-badge" :class="periodStatusTheme(summary?.periodStatus)">
          {{ PERIOD_STATUS_LABEL[summary?.periodStatus ?? ''] ?? '—' }}
        </span>
      </div>
      <div class="status-item">
        <span class="status-label">结账状态</span>
        <span class="status-badge" :class="summary?.closeStatus === 'CLOSED' ? 'is-ok' : 'is-mute'">
          {{ CLOSE_STATUS_LABEL[summary?.closeStatus ?? ''] ?? (summary?.closeStatus ?? '—') }}
        </span>
      </div>
      <div class="status-item">
        <span class="status-label">科目数</span>
        <span class="status-value tabular-nums">{{ summary?.enabledSubjectCount ?? 0 }} / {{ summary?.subjectCount ?? 0 }}</span>
      </div>
    </section>

    <section class="dash-stats">
      <div class="stat-card">
        <span class="stat-label">草稿凭证</span>
        <span class="stat-value tabular-nums">{{ summary?.draftCount ?? 0 }}</span>
        <span class="stat-hint">待审核</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">已审核凭证</span>
        <span class="stat-value tabular-nums">{{ summary?.reviewedCount ?? 0 }}</span>
        <span class="stat-hint">待过账</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">已过账凭证</span>
        <span class="stat-value tabular-nums">{{ summary?.postedCount ?? 0 }}</span>
        <span class="stat-hint">本期生效</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">已红冲凭证</span>
        <span class="stat-value tabular-nums">{{ summary?.reversedCount ?? 0 }}</span>
        <span class="stat-hint">被冲销</span>
      </div>
    </section>

    <section class="dash-amounts">
      <div class="amount-card">
        <span class="amount-label">本期借方发生额</span>
        <span class="amount-value tabular-nums money-bold">{{ formatAmount(summary?.periodDebit) }}</span>
      </div>
      <div class="amount-card">
        <span class="amount-label">本期贷方发生额</span>
        <span class="amount-value tabular-nums money-bold">{{ formatAmount(summary?.periodCredit) }}</span>
      </div>
      <div class="amount-card">
        <span class="amount-label">借贷差额</span>
        <span class="amount-value tabular-nums money-bold">
          {{ formatAmount(Number(summary?.periodDebit ?? 0) - Number(summary?.periodCredit ?? 0)) }}
        </span>
      </div>
    </section>

    <section class="dash-links">
      <span class="links-title">快捷入口</span>
      <div class="links-grid">
        <el-button v-hasPermi="['fms:voucher:list']" @click="router.push('/fms/gl/voucher')">凭证查询</el-button>
        <el-button v-hasPermi="['fms:ledger:list']" @click="router.push('/fms/gl/ledger')">明细账</el-button>
        <el-button v-hasPermi="['fms:balance:list']" @click="router.push('/fms/gl/balance')">科目余额</el-button>
        <el-button v-hasPermi="['fms:close:list']" @click="router.push('/fms/gl/close')">期末结账</el-button>
        <el-button v-hasPermi="['fms:subject:list']" @click="router.push('/fms/gl/subject')">会计科目</el-button>
        <el-button v-hasPermi="['fms:period:list']" @click="router.push('/fms/gl/period')">会计期间</el-button>
      </div>
    </section>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/tokens.scss' as t;

.fms-dashboard { display: flex; flex-direction: column; gap: 10px; background-color: var(--erp-page-bg); }

.dash-toolbar, .dash-status, .dash-stats, .dash-amounts, .dash-links {
  background-color: var(--erp-surface);
  border: 1px solid var(--erp-border);
  border-radius: t.$radius-sm;
}

.dash-toolbar {
  display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; padding: 10px 14px;
  .toolbar-title { display: flex; align-items: baseline; gap: 10px; }
  .dash-title { font-size: 16px; font-weight: 700; color: var(--erp-heading); }
  .toolbar-sub { font-size: t.$font-sm; color: var(--erp-text-3); }
  .toolbar-actions { display: flex; align-items: center; gap: 8px; }
}

.dash-status {
  display: flex; flex-wrap: wrap; gap: 28px; padding: 10px 14px;
  .status-item { display: flex; align-items: center; gap: 8px; }
  .status-label { font-size: t.$font-sm; color: var(--erp-text-3); }
  .status-value { font-size: t.$font-sm; font-weight: 600; color: var(--erp-heading); }
}

.status-badge {
  display: inline-block; padding: 0 8px; height: 20px; line-height: 20px; border-radius: t.$radius-sm; font-size: t.$font-xs;
  &.is-ok { background: #e8f5e9; color: #1b7a32; }
  &.is-warn { background: #fff7e6; color: #9a6414; }
  &.is-mute { background: var(--erp-surface-2); color: var(--erp-text-3); }
}

.dash-stats {
  display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0; padding: 0; overflow: hidden;
  .stat-card {
    display: flex; flex-direction: column; gap: 2px; padding: 12px 16px;
    border-right: 1px solid var(--erp-border-light);
    &:last-child { border-right: none; }
  }
  .stat-label { font-size: t.$font-sm; color: var(--erp-text-3); }
  .stat-value { font-size: 22px; font-weight: 700; color: var(--erp-heading); line-height: 1.3; }
  .stat-hint { font-size: t.$font-xs; color: var(--erp-text-muted); }
}

.dash-amounts {
  display: grid; grid-template-columns: repeat(3, minmax(0, 1fr));
  .amount-card {
    display: flex; flex-direction: column; gap: 2px; padding: 12px 16px;
    border-right: 1px solid var(--erp-border-light);
    &:last-child { border-right: none; }
  }
  .amount-label { font-size: t.$font-sm; color: var(--erp-text-3); }
  .amount-value { font-size: 18px; font-weight: 700; color: var(--erp-heading); }
}

.dash-links {
  padding: 10px 14px;
  .links-title { font-size: t.$font-sm; font-weight: 700; color: var(--erp-heading); }
  .links-grid { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
}
</style>
