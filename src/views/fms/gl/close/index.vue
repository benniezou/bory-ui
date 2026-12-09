<script setup lang="ts" name="FmsClose">
/**
 * 期末结账
 *
 * - 结账前先做检查：未过账凭证/借贷不平/上期未结账 等；本期仅启用 VOUCHER 检查，AR/AP/COST/CASH 项标记跳过
 * - 检查通过后才允许执行结账；反结账要求后续期间未结账
 * - 所有结账/反结账动作写入结账日志
 */
import type { ClosePrecheckResult, FmGlCloseLog, FmGlPeriod } from '@/types/api/fms/gl'
import { executeClose, listCloseLogs, listPeriod, precheckClose, reopenClose } from '@/api/fms/gl'

const { proxy } = getCurrentInstance()!

const currentYear = new Date().getFullYear()
const yearOptions = Array.from({ length: 9 }, (_, index) => currentYear - 4 + index)

const loading = ref(false)
const fiscalYear = ref<number>(currentYear)
const periods = ref<FmGlPeriod[]>([])

const precheckVisible = ref(false)
const precheckLoading = ref(false)
const executing = ref(false)
const precheckPeriod = ref<FmGlPeriod>()
const precheckResult = ref<ClosePrecheckResult>()
const closeReason = ref('')

const logVisible = ref(false)
const logLoading = ref(false)
const logs = ref<FmGlCloseLog[]>([])
const logPeriod = ref<FmGlPeriod>()

const PERIOD_STATUS: Record<string, { label: string; type: 'success' | 'warning' | 'info' }> = {
  OPEN: { label: '打开', type: 'success' },
  CLOSING: { label: '结账中', type: 'warning' },
  CLOSED: { label: '已结账', type: 'info' }
}

const CLOSE_STATUS: Record<string, { label: string; type: 'success' | 'warning' | 'info' | 'danger' }> = {
  PENDING: { label: '未结账', type: 'info' },
  BLOCKED: { label: '检查未通过', type: 'danger' },
  READY: { label: '可结账', type: 'warning' },
  CLOSED: { label: '已结账', type: 'success' }
}

function periodLabel(period?: FmGlPeriod): string {
  if (!period) return ''
  return `${period.fiscalYear}-${String(period.periodNo).padStart(2, '0')}`
}

function loadPeriods(): void {
  loading.value = true
  listPeriod(fiscalYear.value)
    .then((res) => {
      periods.value = res.data ?? []
    })
    .finally(() => {
      loading.value = false
    })
}

function openPrecheck(period: FmGlPeriod): void {
  precheckPeriod.value = period
  precheckResult.value = undefined
  closeReason.value = ''
  precheckVisible.value = true
  runPrecheck(period)
}

function runPrecheck(period: FmGlPeriod): void {
  precheckLoading.value = true
  precheckClose(period.id!)
    .then((res) => {
      precheckResult.value = res.data
    })
    .finally(() => {
      precheckLoading.value = false
    })
}

function handleExecute(): void {
  if (!precheckPeriod.value || !precheckResult.value?.ready) return
  executing.value = true
  executeClose(precheckPeriod.value.id!, closeReason.value || undefined)
    .then(() => {
      proxy.$modal.msgSuccess('结账成功')
      precheckVisible.value = false
      loadPeriods()
    })
    .finally(() => {
      executing.value = false
    })
}

function handleReopen(period: FmGlPeriod): void {
  proxy.$prompt('请输入反结账原因', `反结账 - ${periodLabel(period)}`, {
    confirmButtonText: '反结账',
    cancelButtonText: '取消',
    inputPattern: /\S+/,
    inputErrorMessage: '原因不能为空'
  })
    .then(({ value }: { value: string }) => reopenClose(period.id!, value))
    .then(() => {
      proxy.$modal.msgSuccess('反结账成功')
      loadPeriods()
    })
    .catch(() => {})
}

function openLogs(period: FmGlPeriod): void {
  logPeriod.value = period
  logVisible.value = true
  logLoading.value = true
  listCloseLogs(period.id!)
    .then((res) => {
      logs.value = res.data ?? []
    })
    .finally(() => {
      logLoading.value = false
    })
}

function fmtDateTime(value?: string): string {
  return value ? String(value).replace('T', ' ').slice(0, 19) : '—'
}

loadPeriods()
</script>

<template>
  <div class="app-container fms-close">
    <section class="close-card">
      <div class="close-toolbar">
        <span class="toolbar-title">期末结账</span>
        <div class="toolbar-actions">
          <el-select v-model="fiscalYear" style="width: 130px" @change="loadPeriods">
            <el-option v-for="year in yearOptions" :key="year" :label="`${year} 年`" :value="year" />
          </el-select>
          <el-button icon="Refresh" @click="loadPeriods">刷新</el-button>
        </div>
      </div>

      <el-table v-loading="loading" :data="periods" size="small" row-key="id">
        <el-table-column label="期间" width="100" align="center">
          <template #default="{ row }">{{ periodLabel(row) }}</template>
        </el-table-column>
        <el-table-column prop="startDate" label="开始日期" width="120" />
        <el-table-column prop="endDate" label="结束日期" width="120" />
        <el-table-column label="期间状态" width="110" align="center">
          <template #default="{ row }">
            <el-tag size="small" :type="PERIOD_STATUS[row.periodStatus]?.type ?? 'info'">
              {{ PERIOD_STATUS[row.periodStatus]?.label ?? (row.periodStatus || '—') }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="结账状态" width="120" align="center">
          <template #default="{ row }">
            <el-tag size="small" :type="CLOSE_STATUS[row.closeStatus]?.type ?? 'info'">
              {{ CLOSE_STATUS[row.closeStatus]?.label ?? (row.closeStatus || '未结账') }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="closedAt" label="结账时间" min-width="160">
          <template #default="{ row }">{{ fmtDateTime(row.closedAt) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="240" align="center" fixed="right">
          <template #default="{ row }">
            <el-button
              v-if="row.periodStatus !== 'CLOSED'"
              link
              type="primary"
              v-hasPermi="['fms:close:precheck']"
              @click="openPrecheck(row)"
            >
              结账检查
            </el-button>
            <el-button
              v-if="row.periodStatus === 'CLOSED'"
              link
              type="warning"
              v-hasPermi="['fms:close:reopen']"
              @click="handleReopen(row)"
            >
              反结账
            </el-button>
            <el-button link type="primary" v-hasPermi="['fms:close:list']" @click="openLogs(row)">结账日志</el-button>
          </template>
        </el-table-column>
      </el-table>
    </section>

    <el-dialog
      v-model="precheckVisible"
      :title="`结账检查 - ${periodLabel(precheckPeriod)}`"
      width="720px"
      append-to-body
      destroy-on-close
    >
      <div v-loading="precheckLoading">
        <el-alert
          v-if="precheckResult"
          :type="precheckResult.ready ? 'success' : 'warning'"
          :closable="false"
          show-icon
          :title="precheckResult.ready ? '检查通过，可以执行结账' : '存在未通过项，暂不能结账'"
          style="margin-bottom: 10px"
        />
        <el-table :data="precheckResult?.items ?? []" size="small" border>
          <el-table-column prop="code" label="检查项" width="180" />
          <el-table-column prop="label" label="说明" min-width="180" />
          <el-table-column label="结果" width="100" align="center">
            <template #default="{ row }">
              <el-tag v-if="row.skipped" size="small" type="info">跳过</el-tag>
              <el-tag v-else size="small" :type="row.passed ? 'success' : 'danger'">{{ row.passed ? '通过' : '未通过' }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="detail" label="明细" min-width="200" show-overflow-tooltip />
        </el-table>
        <el-form label-width="90px" style="margin-top: 12px">
          <el-form-item label="结账说明">
            <el-input v-model="closeReason" maxlength="200" placeholder="可选，写入结账日志" />
          </el-form-item>
        </el-form>
      </div>
      <template #footer>
        <el-button @click="precheckVisible = false">取消</el-button>
        <el-button v-if="precheckPeriod" icon="Refresh" @click="runPrecheck(precheckPeriod)">重新检查</el-button>
        <el-button
          type="primary"
          :loading="executing"
          :disabled="!precheckResult?.ready"
          v-hasPermi="['fms:close:execute']"
          @click="handleExecute"
        >
          执行结账
        </el-button>
      </template>
    </el-dialog>

    <el-drawer v-model="logVisible" :title="`结账日志 - ${periodLabel(logPeriod)}`" size="600px" append-to-body destroy-on-close>
      <el-table v-loading="logLoading" :data="logs" size="small">
        <el-table-column label="动作" width="100" align="center">
          <template #default="{ row }">
            <el-tag size="small" :type="row.actionType === 'CLOSE' ? 'success' : 'warning'">
              {{ row.actionType === 'CLOSE' ? '结账' : '反结账' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="actionReason" label="原因/说明" min-width="180" show-overflow-tooltip />
        <el-table-column prop="operatorId" label="操作人ID" width="110" />
        <el-table-column label="时间" width="160">
          <template #default="{ row }">{{ fmtDateTime(row.actionAt) }}</template>
        </el-table-column>
      </el-table>
    </el-drawer>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/tokens.scss' as t;

.fms-close { background-color: var(--erp-page-bg); }

.close-card {
  background-color: var(--erp-surface);
  border: 1px solid var(--erp-border);
  border-radius: t.$radius-sm;
  padding: 8px 10px;
}

.close-toolbar {
  display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; margin-bottom: 8px;
  .toolbar-title { font-size: t.$font-base; font-weight: 700; color: var(--erp-heading); }
  .toolbar-actions { display: flex; align-items: center; gap: 8px; }
}
</style>
