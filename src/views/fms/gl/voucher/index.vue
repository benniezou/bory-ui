<script setup lang="ts" name="FmsVoucher">
/**
 * 会计凭证列表
 *
 * - 生命周期：DRAFT 草稿 → REVIEWED 已审核 → POSTED 已过账 → REVERSED 已红冲
 * - 行内动作按状态开放：编辑/删除仅草稿；审核草稿；弃审/过账已审核；冲销已过账（需填原因）
 * - 凭证号点击/详情按钮打开详情抽屉（凭证头 + 分录 + 辅助核算）
 */
import type { ErpFilterField, ErpListColumn, ErpListQueryParams } from '@/components/Erp/types/query-list'
import type { FmGlPeriod, FmGlVoucher, FmGlVoucherQuery, VoucherDetail } from '@/types/api/fms/gl'
import ErpQueryListPage from '@/components/Erp/ErpQueryListPage.vue'
import { useErpHotkeys } from '@/composables/useErpHotkeys'
import { checkPermi } from '@/utils/permission'
import { listPeriod } from '@/api/fms/gl'
import {
  delVoucher,
  getVoucher,
  listVoucher,
  postVoucher,
  reverseVoucher,
  reviewVoucher,
  unreviewVoucher
} from '@/api/fms/voucher'

const { proxy } = getCurrentInstance()!
const router = useRouter()

const VOUCHER_TYPE_OPTIONS = [
  { label: '记账凭证', value: 'GENERAL' },
  { label: '收款凭证', value: 'RECEIPT' },
  { label: '付款凭证', value: 'PAYMENT' },
  { label: '转账凭证', value: 'TRANSFER' }
]

const STATUS_OPTIONS = [
  { label: '草稿', value: 'DRAFT' },
  { label: '已审核', value: 'REVIEWED' },
  { label: '已过账', value: 'POSTED' },
  { label: '已红冲', value: 'REVERSED' }
]

const STATUS_MAP: Record<string, { label: string; theme: 'draft' | 'pending' | 'approved' | 'completed' | 'danger' }> = {
  DRAFT: { label: '草稿', theme: 'draft' },
  REVIEWED: { label: '已审核', theme: 'approved' },
  POSTED: { label: '已过账', theme: 'completed' },
  REVERSED: { label: '已红冲', theme: 'danger' }
}

const loading = ref(false)
const list = ref<FmGlVoucher[]>([])
const total = ref(0)
const periods = ref<FmGlPeriod[]>([])
const query = reactive<FmGlVoucherQuery>({ pageNum: 1, pageSize: 20 })

const drawerVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<VoucherDetail>()

const periodOptions = computed(() =>
  periods.value.map((period: FmGlPeriod) => ({
    label: `${period.fiscalYear}-${String(period.periodNo).padStart(2, '0')}`,
    value: String(period.id)
  }))
)

const filterFields = computed<ErpFilterField[]>(() => [
  { prop: 'voucherNo', label: '凭证号', type: 'text', primary: true, width: 180 },
  { prop: 'periodId', label: '会计期间', type: 'select', primary: true, width: 140, options: periodOptions.value },
  { prop: 'status', label: '状态', type: 'select', primary: true, width: 120, options: STATUS_OPTIONS },
  { prop: 'voucherType', label: '凭证类型', type: 'select', options: VOUCHER_TYPE_OPTIONS },
  { prop: 'dateRange', label: '凭证日期', type: 'daterange', width: 260 }
])

const columns: ErpListColumn[] = [
  { prop: 'voucherNo', label: '凭证号', type: 'docNo', width: 190 },
  { prop: 'voucherDate', label: '凭证日期', type: 'date', width: 110 },
  { prop: 'periodName', label: '期间', width: 90, align: 'center' },
  { prop: 'voucherType', label: '类型', width: 100, align: 'center' },
  { prop: 'summary', label: '摘要', minWidth: 220 },
  { prop: 'totalDebit', label: '借方合计', type: 'money', width: 130, precision: 2 },
  { prop: 'totalCredit', label: '贷方合计', type: 'money', width: 130, precision: 2 },
  { prop: 'lineCount', label: '分录数', width: 80, align: 'center' },
  { prop: 'status', label: '状态', type: 'status', width: 100, align: 'center', statusMap: STATUS_MAP }
]

function voucherTypeLabel(value?: string): string {
  return VOUCHER_TYPE_OPTIONS.find((item) => item.value === value)?.label ?? (value || '—')
}

function fmtAmount(value?: number): string {
  if (value === undefined || value === null) return '—'
  return Number(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function fmtDateTime(value?: string): string {
  return value ? String(value).replace('T', ' ').slice(0, 19) : '—'
}

function getList(): void {
  loading.value = true
  listVoucher(query)
    .then((res) => {
      list.value = res.rows
      total.value = res.total
    })
    .finally(() => {
      loading.value = false
    })
}

function loadPeriods(): void {
  listPeriod()
    .then((res) => {
      periods.value = res.data ?? []
    })
    .catch(() => {})
}

function handleQueryChange(params: ErpListQueryParams): void {
  query.pageNum = Number(params.pageNum ?? 1)
  query.pageSize = Number(params.pageSize ?? 20)
  query.voucherNo = (params.voucherNo as string) || undefined
  query.periodId = (params.periodId as string) || undefined
  query.status = (params.status as string) || undefined
  query.voucherType = (params.voucherType as string) || undefined
  query.beginDate = (params.dateRangeStart as string) || undefined
  query.endDate = (params.dateRangeEnd as string) || undefined
  getList()
}

function handleAdd(): void {
  router.push('/fms/voucher-edit')
}

function handleEdit(row: FmGlVoucher): void {
  router.push(`/fms/voucher-edit/${row.id}`)
}

function openDetail(row: FmGlVoucher): void {
  drawerVisible.value = true
  detailLoading.value = true
  getVoucher(row.id!)
    .then((res) => {
      detail.value = res.data
    })
    .finally(() => {
      detailLoading.value = false
    })
}

function handleReview(row: FmGlVoucher): void {
  proxy.$modal
    .confirm(`是否确认审核凭证「${row.voucherNo}」？审核后不可修改，可继续过账。`)
    .then(() => reviewVoucher(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('审核成功')
      getList()
    })
    .catch(() => {})
}

function handleUnreview(row: FmGlVoucher): void {
  proxy.$modal
    .confirm(`是否确认弃审凭证「${row.voucherNo}」？弃审后回到草稿状态。`)
    .then(() => unreviewVoucher(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('弃审成功')
      getList()
    })
    .catch(() => {})
}

function handlePost(row: FmGlVoucher): void {
  proxy.$modal
    .confirm(`是否确认过账凭证「${row.voucherNo}」？过账后将写入明细账与科目余额。`)
    .then(() => postVoucher(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('过账成功')
      getList()
    })
    .catch(() => {})
}

function handleReverse(row: FmGlVoucher): void {
  proxy.$prompt('请输入冲销原因', `红字冲销 - ${row.voucherNo}`, {
    confirmButtonText: '冲销',
    cancelButtonText: '取消',
    inputPlaceholder: '如：录错科目'
  })
    .then(({ value }: { value: string }) => reverseVoucher(row.id!, value))
    .then((res: any) => {
      proxy.$modal.msgSuccess(`冲销成功，红字凭证已生成${res?.data ? `（ID ${res.data}）` : ''}`)
      getList()
    })
    .catch(() => {})
}

function handleDelete(row: FmGlVoucher): void {
  proxy.$modal
    .confirm(`是否确认删除草稿凭证「${row.voucherNo}」？`)
    .then(() => delVoucher(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('删除成功')
      getList()
    })
    .catch(() => {})
}

loadPeriods()
getList()

let skipFirstActivate = true
onActivated(() => {
  if (skipFirstActivate) {
    skipFirstActivate = false
    return
  }
  getList()
})

useErpHotkeys({
  onNew: () => handleAdd(),
  canNew: () => checkPermi(['fms:voucher:add'])
})
</script>

<template>
  <div class="app-container">
    <ErpQueryListPage
      title="会计凭证"
      storage-key="fms-voucher-list"
      :filter-fields="filterFields"
      :columns="columns"
      :rows="list"
      :total-count="total"
      :loading="loading"
      :show-selection="false"
      :show-action-column="true"
      :action-column-width="300"
      :show-summary="false"
      :open-drawer-on-doc-click="false"
      drawer-title="凭证详情"
      :doc-no-field="'voucherNo'"
      @query-change="handleQueryChange"
      @doc-click="openDetail"
    >
      <template #toolbar-right>
        <el-button type="primary" plain icon="Plus" v-hasPermi="['fms:voucher:add']" @click="handleAdd">新增凭证</el-button>
      </template>

      <template #col-voucherType="{ row }">
        {{ voucherTypeLabel(row.voucherType) }}
      </template>

      <template #row-actions="{ row }">
        <el-button link type="primary" icon="View" @click="openDetail(row)">详情</el-button>
        <el-button
          v-if="row.status === 'DRAFT'"
          link
          type="primary"
          icon="Edit"
          v-hasPermi="['fms:voucher:edit']"
          @click="handleEdit(row)"
        >
          编辑
        </el-button>
        <el-button
          v-if="row.status === 'DRAFT'"
          link
          type="success"
          icon="Select"
          v-hasPermi="['fms:voucher:review']"
          @click="handleReview(row)"
        >
          审核
        </el-button>
        <el-button
          v-if="row.status === 'REVIEWED'"
          link
          type="warning"
          icon="RefreshLeft"
          v-hasPermi="['fms:voucher:review']"
          @click="handleUnreview(row)"
        >
          弃审
        </el-button>
        <el-button
          v-if="row.status === 'REVIEWED'"
          link
          type="success"
          icon="Finished"
          v-hasPermi="['fms:voucher:post']"
          @click="handlePost(row)"
        >
          过账
        </el-button>
        <el-button
          v-if="row.status === 'POSTED'"
          link
          type="danger"
          icon="Pointer"
          v-hasPermi="['fms:voucher:reverse']"
          @click="handleReverse(row)"
        >
          冲销
        </el-button>
        <el-button
          v-if="row.status === 'DRAFT'"
          link
          type="danger"
          icon="Delete"
          v-hasPermi="['fms:voucher:remove']"
          @click="handleDelete(row)"
        >
          删除
        </el-button>
      </template>
    </ErpQueryListPage>

    <el-drawer v-model="drawerVisible" title="凭证详情" size="72%" append-to-body destroy-on-close>
      <div v-loading="detailLoading" class="voucher-detail">
        <el-descriptions v-if="detail" :column="4" border size="small">
          <el-descriptions-item label="凭证号">{{ detail.voucher?.voucherNo ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="凭证日期">{{ detail.voucher?.voucherDate ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="会计期间">{{ detail.voucher?.periodName ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            {{ STATUS_MAP[detail.voucher?.status ?? '']?.label ?? detail.voucher?.status ?? '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="凭证类型">{{ voucherTypeLabel(detail.voucher?.voucherType) }}</el-descriptions-item>
          <el-descriptions-item label="借方合计"><span class="tabular-nums">{{ fmtAmount(detail.voucher?.totalDebit) }}</span></el-descriptions-item>
          <el-descriptions-item label="贷方合计"><span class="tabular-nums">{{ fmtAmount(detail.voucher?.totalCredit) }}</span></el-descriptions-item>
          <el-descriptions-item label="审核时间">{{ fmtDateTime(detail.voucher?.reviewedAt) }}</el-descriptions-item>
          <el-descriptions-item label="摘要" :span="4">{{ detail.voucher?.summary ?? '—' }}</el-descriptions-item>
        </el-descriptions>

        <el-table v-if="detail" :data="detail.lines" size="small" border style="margin-top: 12px">
          <el-table-column prop="lineNo" label="行号" width="60" align="center" />
          <el-table-column label="科目" min-width="200">
            <template #default="{ row }">{{ row.subjectCode }} {{ row.subjectName }}</template>
          </el-table-column>
          <el-table-column prop="summary" label="摘要" min-width="180" show-overflow-tooltip />
          <el-table-column prop="currencyCode" label="币种" width="80" align="center" />
          <el-table-column prop="exchangeRate" label="汇率" width="90" align="right" />
          <el-table-column label="借方金额" width="130" align="right">
            <template #default="{ row }"><span class="tabular-nums">{{ fmtAmount(row.debitAmount) }}</span></template>
          </el-table-column>
          <el-table-column label="贷方金额" width="130" align="right">
            <template #default="{ row }"><span class="tabular-nums">{{ fmtAmount(row.creditAmount) }}</span></template>
          </el-table-column>
          <el-table-column label="辅助核算" min-width="180">
            <template #default="{ row }">
              <span v-if="!row.auxList || row.auxList.length === 0">—</span>
              <div v-for="aux in row.auxList" :key="aux.id ?? aux.auxiliaryTypeId">
                {{ aux.typeName ?? aux.auxiliaryTypeId }}：{{ aux.auxiliaryNameSnapshot }}
              </div>
            </template>
          </el-table-column>
        </el-table>
      </div>
    </el-drawer>
  </div>
</template>

<style scoped lang="scss">
.voucher-detail { padding: 4px 8px 16px; }
</style>
