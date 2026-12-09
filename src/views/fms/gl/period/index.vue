<script setup lang="ts" name="FmsPeriod">
/**
 * 会计期间
 *
 * - 按年度查询（一次最多 12 期），首次使用需先生成年度期间
 * - 生成接口幂等：已存在的月份自动跳过
 * - 期间状态：OPEN 打开 / CLOSING 结账中 / CLOSED 已结账；结账状态来自结账检查单
 */
import type { FmGlPeriod } from '@/types/api/fms/gl'
import { generatePeriod, listPeriod } from '@/api/fms/gl'

const { proxy } = getCurrentInstance()!

const currentYear = new Date().getFullYear()
const yearOptions = Array.from({ length: 9 }, (_, index) => currentYear - 4 + index)

const loading = ref(false)
const fiscalYear = ref<number>(currentYear)
const periods = ref<FmGlPeriod[]>([])

const generateVisible = ref(false)
const generateYear = ref<number>(currentYear)
const generating = ref(false)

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

function openGenerate(): void {
  generateYear.value = fiscalYear.value
  generateVisible.value = true
}

function handleGenerate(): void {
  if (!generateYear.value) {
    proxy.$modal.msgWarning('请选择会计年度')
    return
  }
  generating.value = true
  generatePeriod(generateYear.value)
    .then((res) => {
      const count = (res.data ?? []).length
      proxy.$modal.msgSuccess(count > 0 ? `已生成 ${count} 个会计期间` : '该年度期间已全部存在，无需生成')
      generateVisible.value = false
      fiscalYear.value = generateYear.value
      loadPeriods()
    })
    .finally(() => {
      generating.value = false
    })
}

loadPeriods()
</script>

<template>
  <div class="app-container fms-period">
    <section class="period-card">
      <div class="period-toolbar">
        <span class="toolbar-title">会计期间</span>
        <div class="toolbar-actions">
          <el-select v-model="fiscalYear" style="width: 130px" @change="loadPeriods">
            <el-option v-for="year in yearOptions" :key="year" :label="`${year} 年`" :value="year" />
          </el-select>
          <el-button icon="Search" @click="loadPeriods">查询</el-button>
          <el-button type="primary" plain icon="Plus" v-hasPermi="['fms:period:generate']" @click="openGenerate">生成期间</el-button>
        </div>
      </div>

      <el-table v-loading="loading" :data="periods" size="small" row-key="id">
        <el-table-column prop="fiscalYear" label="年度" width="90" align="center" />
        <el-table-column label="期间" width="90" align="center">
          <template #default="{ row }">{{ String(row.periodNo).padStart(2, '0') }} 期</template>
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
          <template #default="{ row }">{{ row.closedAt ? String(row.closedAt).replace('T', ' ').slice(0, 19) : '—' }}</template>
        </el-table-column>
        <el-table-column prop="remark" label="备注" min-width="140" show-overflow-tooltip />
      </el-table>
    </section>

    <el-dialog v-model="generateVisible" title="生成会计期间" width="420px" append-to-body destroy-on-close>
      <el-form label-width="90px">
        <el-form-item label="会计年度" required>
          <el-select v-model="generateYear" style="width: 100%">
            <el-option v-for="year in yearOptions" :key="year" :label="`${year} 年`" :value="year" />
          </el-select>
        </el-form-item>
      </el-form>
      <el-alert type="info" :closable="false" show-icon title="将按自然月生成 1-12 期，已存在的月份自动跳过" />
      <template #footer>
        <el-button @click="generateVisible = false">取消</el-button>
        <el-button type="primary" :loading="generating" @click="handleGenerate">生成</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/tokens.scss' as t;

.fms-period { background-color: var(--erp-page-bg); }

.period-card {
  background-color: var(--erp-surface);
  border: 1px solid var(--erp-border);
  border-radius: t.$radius-sm;
  padding: 8px 10px;
}

.period-toolbar {
  display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; margin-bottom: 8px;
  .toolbar-title { font-size: t.$font-base; font-weight: 700; color: var(--erp-heading); }
  .toolbar-actions { display: flex; align-items: center; gap: 8px; }
}
</style>
