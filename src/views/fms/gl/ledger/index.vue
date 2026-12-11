<script setup lang="ts" name="FmsLedger">
/**
 * 明细账
 *
 * - 按期间/科目/币种/凭证号/凭证日期过滤；科目过滤含下级科目（后端展开子树）
 * - 仅已过账凭证会写入明细账；本页合计仅统计当前页
 */
import type { ErpFilterField, ErpListColumn, ErpListQueryParams } from '@/components/Erp/types/query-list'
import type { MdCurrency } from '@/types/api/exchangeRate'
import type { FmGlLedger, FmGlLedgerQuery, FmGlPeriod } from '@/types/api/fms/gl'
import ErpQueryListPage from '@/components/Erp/ErpQueryListPage.vue'
import { listCurrencyOptions } from '@/api/exchangeRate'
import { listLedger, listPeriod, listSubject } from '@/api/fms/gl'

const loading = ref(false)
const list = ref<FmGlLedger[]>([])
const total = ref(0)
const periods = ref<FmGlPeriod[]>([])
const subjects = ref<{ id?: string; subjectCode?: string; subjectName?: string }[]>([])
const currencyOptions = ref<MdCurrency[]>([])
const query = reactive<FmGlLedgerQuery>({ pageNum: 1, pageSize: 20 })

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

const filterFields = computed<ErpFilterField[]>(() => [
  { prop: 'periodId', label: '会计期间', type: 'select', primary: true, width: 140, options: periodOptions.value },
  { prop: 'subjectId', label: '科目', type: 'select', primary: true, width: 220, options: subjectOptions.value },
  { prop: 'currencyCode', label: '币种', type: 'select', primary: true, width: 110, options: currencySelectOptions.value },
  { prop: 'voucherNo', label: '凭证号', type: 'text', width: 180 },
  { prop: 'dateRange', label: '凭证日期', type: 'daterange', width: 260 }
])

const columns: ErpListColumn[] = [
  { prop: 'voucherDate', label: '凭证日期', type: 'date', width: 110 },
  { prop: 'voucherNo', label: '凭证号', width: 180 },
  { prop: 'periodName', label: '期间', width: 90, align: 'center' },
  { prop: 'subjectCode', label: '科目编码', width: 120 },
  { prop: 'subjectName', label: '科目名称', minWidth: 160 },
  { prop: 'summary', label: '摘要', minWidth: 200 },
  { prop: 'currencyCode', label: '币种', width: 80, align: 'center' },
  { prop: 'debitAmount', label: '借方发生', type: 'money', width: 130, precision: 2, summary: 'sum' },
  { prop: 'creditAmount', label: '贷方发生', type: 'money', width: 130, precision: 2, summary: 'sum' },
  { prop: 'localDebitAmount', label: '本位币借', type: 'money', width: 130, precision: 2, summary: 'sum' },
  { prop: 'localCreditAmount', label: '本位币贷', type: 'money', width: 130, precision: 2, summary: 'sum' }
]

function getList(): void {
  loading.value = true
  listLedger(query)
    .then((res) => {
      list.value = res.rows
      total.value = res.total
    })
    .finally(() => {
      loading.value = false
    })
}

function loadReferences(): void {
  Promise.all([listPeriod(), listSubject(false), listCurrencyOptions()])
    .then(([periodRes, subjectRes, currencyRes]) => {
      periods.value = periodRes.data ?? []
      subjects.value = subjectRes.data ?? []
      currencyOptions.value = currencyRes.data ?? []
    })
    .catch(() => {})
}

function handleQueryChange(params: ErpListQueryParams): void {
  query.pageNum = Number(params.pageNum ?? 1)
  query.pageSize = Number(params.pageSize ?? 20)
  query.periodId = (params.periodId as string) || undefined
  query.subjectId = (params.subjectId as string) || undefined
  query.currencyCode = (params.currencyCode as string) || undefined
  query.voucherNo = (params.voucherNo as string) || undefined
  query.beginDate = (params.dateRangeStart as string) || undefined
  query.endDate = (params.dateRangeEnd as string) || undefined
  getList()
}

loadReferences()
getList()
</script>

<template>
  <div class="app-container">
    <ErpQueryListPage
      title="明细账"
      storage-key="fms-ledger-list"
      :filter-fields="filterFields"
      :columns="columns"
      :rows="list"
      :total-count="total"
      :loading="loading"
      :show-selection="false"
      :show-action-column="false"
      :show-summary="true"
      :open-drawer-on-doc-click="false"
      @query-change="handleQueryChange"
    />
  </div>
</template>
