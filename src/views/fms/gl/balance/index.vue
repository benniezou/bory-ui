<script setup lang="ts" name="FmsBalance">
/**
 * 科目余额
 *
 * - 期间必选；只显示有余额科目可切换；科目过滤含下级
 * - 净值法展示：期初借/贷、本期借/贷、期末借/贷
 * - 重算按期间从明细账聚合（后端幂等）
 */
import type { MdCurrency } from '@/types/api/exchangeRate'
import type { FmGlBalance, FmGlPeriod } from '@/types/api/fms/gl'
import { listCurrencyOptions } from '@/api/exchangeRate'
import { listBalance, listPeriod, listSubject, recalcBalance } from '@/api/fms/gl'
import { parseTime } from '@/utils/ruoyi'

const { proxy } = getCurrentInstance()!

const loading = ref(false)
const recalcLoading = ref(false)
const rows = ref<FmGlBalance[]>([])
const periods = ref<FmGlPeriod[]>([])
const subjects = ref<{ id?: string; subjectCode?: string; subjectName?: string }[]>([])
const currencyOptions = ref<MdCurrency[]>([])

const filter = reactive<{ periodId?: string; subjectId?: string; currencyCode?: string; onlyNonZero: boolean }>({
  periodId: undefined,
  subjectId: undefined,
  currencyCode: undefined,
  onlyNonZero: true
})

const periodOptions = computed(() =>
  periods.value.map((period: FmGlPeriod) => ({
    label: `${period.fiscalYear}-${String(period.periodNo).padStart(2, '0')}`,
    value: String(period.id)
  }))
)

const subjectOptions = computed(() =>
  subjects.value.map((subject: { id?: string; subjectCode?: string; subjectName?: string }) => ({
    label: `${subject.subjectCode} ${subject.subjectName}`,
    value: String(subject.id)
  }))
)

const currencySelectOptions = computed(() => currencyOptions.value.map((item: MdCurrency) => ({ label: item.currencyCode, value: item.currencyCode })))

function fmtAmount(value?: number): string {
  if (value === undefined || value === null) return '—'
  return Number(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function loadReferences(): void {
  Promise.all([listPeriod(), listSubject(false), listCurrencyOptions()])
    .then(([periodRes, subjectRes, currencyRes]) => {
      periods.value = periodRes.data ?? []
      subjects.value = subjectRes.data ?? []
      currencyOptions.value = currencyRes.data ?? []
      if (!filter.periodId && periods.value.length > 0) {
        const today = parseTime(new Date(), '{y}-{m}-{d}') as string
        const hit = periods.value.find((period: FmGlPeriod) => period.startDate && period.endDate
          && String(period.startDate).slice(0, 10) <= today && today <= String(period.endDate).slice(0, 10))
        filter.periodId = String((hit ?? periods.value[0]).id)
      }
      loadBalance()
    })
    .catch(() => {})
}

function loadBalance(): void {
  if (!filter.periodId) {
    proxy.$modal.msgWarning('请选择会计期间')
    return
  }
  loading.value = true
  listBalance({
    periodId: filter.periodId,
    subjectId: filter.subjectId || undefined,
    currencyCode: filter.currencyCode || undefined,
    onlyNonZero: filter.onlyNonZero
  })
    .then((res) => {
      rows.value = res.data ?? []
    })
    .finally(() => {
      loading.value = false
    })
}

function handleRecalc(): void {
  if (!filter.periodId) {
    proxy.$modal.msgWarning('请选择会计期间')
    return
  }
  proxy.$modal
    .confirm('是否按明细账重算当前期间的科目余额？重算会覆盖该期间已有余额数据。')
    .then(() => {
      recalcLoading.value = true
      return recalcBalance(filter.periodId!)
    })
    .then(() => {
      proxy.$modal.msgSuccess('重算完成')
      loadBalance()
    })
    .catch(() => {})
    .finally(() => {
      recalcLoading.value = false
    })
}

loadReferences()
</script>

<template>
  <div class="app-container fms-balance">
    <section class="balance-card">
      <div class="balance-toolbar">
        <span class="toolbar-title">科目余额</span>
        <div class="toolbar-actions">
          <el-select v-model="filter.periodId" placeholder="会计期间" style="width: 140px" @change="loadBalance">
            <el-option v-for="opt in periodOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
          </el-select>
          <el-select v-model="filter.subjectId" placeholder="全部科目" clearable filterable style="width: 220px" @change="loadBalance">
            <el-option v-for="opt in subjectOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
          </el-select>
          <el-select v-model="filter.currencyCode" placeholder="全部币种" clearable style="width: 120px" @change="loadBalance">
            <el-option v-for="opt in currencySelectOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
          </el-select>
          <el-checkbox v-model="filter.onlyNonZero" @change="loadBalance">仅非零余额</el-checkbox>
          <el-button icon="Search" @click="loadBalance">查询</el-button>
          <el-button type="warning" plain icon="RefreshRight" :loading="recalcLoading" v-hasPermi="['fms:balance:recalc']" @click="handleRecalc">
            重算余额
          </el-button>
        </div>
      </div>

      <el-table v-loading="loading" :data="rows" size="small" row-key="id">
        <el-table-column prop="subjectCode" label="科目编码" width="120" />
        <el-table-column prop="subjectName" label="科目名称" min-width="180" show-overflow-tooltip />
        <el-table-column prop="currencyCode" label="币种" width="80" align="center" />
        <el-table-column label="期初借方" width="130" align="right">
          <template #default="{ row }"><span class="tabular-nums">{{ fmtAmount(row.openingDebit) }}</span></template>
        </el-table-column>
        <el-table-column label="期初贷方" width="130" align="right">
          <template #default="{ row }"><span class="tabular-nums">{{ fmtAmount(row.openingCredit) }}</span></template>
        </el-table-column>
        <el-table-column label="本期借方" width="130" align="right">
          <template #default="{ row }"><span class="tabular-nums">{{ fmtAmount(row.periodDebit) }}</span></template>
        </el-table-column>
        <el-table-column label="本期贷方" width="130" align="right">
          <template #default="{ row }"><span class="tabular-nums">{{ fmtAmount(row.periodCredit) }}</span></template>
        </el-table-column>
        <el-table-column label="期末借方" width="130" align="right">
          <template #default="{ row }"><span class="tabular-nums money-bold">{{ fmtAmount(row.endingDebit) }}</span></template>
        </el-table-column>
        <el-table-column label="期末贷方" width="130" align="right">
          <template #default="{ row }"><span class="tabular-nums money-bold">{{ fmtAmount(row.endingCredit) }}</span></template>
        </el-table-column>
      </el-table>
      <div class="balance-total">共 {{ rows.length }} 行</div>
    </section>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/tokens.scss' as t;

.fms-balance { background-color: var(--erp-page-bg); }

.balance-card {
  background-color: var(--erp-surface);
  border: 1px solid var(--erp-border);
  border-radius: t.$radius-sm;
  padding: 8px 10px;
}

.balance-toolbar {
  display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; margin-bottom: 8px;
  .toolbar-title { font-size: t.$font-base; font-weight: 700; color: var(--erp-heading); }
  .toolbar-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
}

.balance-total { margin-top: 6px; font-size: t.$font-sm; color: var(--erp-text-3); text-align: right; }
</style>
