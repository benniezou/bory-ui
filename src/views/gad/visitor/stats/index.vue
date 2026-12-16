<script setup name="GadVisitorStats" lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import { getVisitorStats } from '@/api/gad/visitor/stats'
import type { VisitorStatsCountKey, VisitorStatsVO } from '@/types/gad/visitor/stats'
import { APPOINTMENT_STATUS_LABELS, VISITOR_CATEGORY_LABELS } from '@/types/gad/visitor/stats'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-05 访客管理 - 访客统计页（菜单目录 stats）。
 *
 * 权限：无 `gad:visitor:stats:view` 时仅显示 el-empty 无权限提示；
 * 数据：GET /gad/visitor/stats/overview（query: companyId + dateFrom/dateTo yyyy-MM-dd 可选，
 *       缺省由后端按近 30 天口径返回），所有计数均为 string，展示直接使用不做数值换算。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const STATS_VIEW_PERM = 'gad:visitor:stats:view'

const canView = computed(() => checkPermi([STATS_VIEW_PERM]))

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

function statText(value: unknown): string {
  if (value === null || value === undefined) return '—'
  const text = String(value).trim()
  return text === '' ? '—' : text
}

// ---------------------------------------------------------------- KPI 指标

interface KpiDef {
  key: VisitorStatsCountKey
  label: string
}

const KPI_DEFS: KpiDef[] = [
  { key: 'totalVisitors', label: '访客总数' },
  { key: 'appointmentCount', label: '来访单数' },
  { key: 'checkinCount', label: '入访登记数' },
  { key: 'onSiteCount', label: '当前在厂' },
  { key: 'pendingReviewCount', label: '待审核' },
  { key: 'overdueCount', label: '超时未离厂' },
  { key: 'activeRestrictionCount', label: '生效限制名单' },
  { key: 'openExceptionCount', label: '未关闭异常' },
  { key: 'activePassCount', label: '有效通行证' }
]

// ---------------------------------------------------------------- 查询与加载

const loading = ref(false)
const stats = ref<VisitorStatsVO | null>(null)
const dateRange = ref<[string, string] | null>(null)
let statsRequestSeq = 0

function kpiValue(key: VisitorStatsCountKey): string {
  const current = stats.value
  return statText(current ? current[key] : undefined)
}

async function loadStats(): Promise<void> {
  if (!canView.value) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法查询访客统计')
    return
  }
  const seq = statsRequestSeq + 1
  statsRequestSeq = seq
  loading.value = true
  try {
    const result = await getVisitorStats({
      companyId: companyKey.value,
      dateFrom: dateRange.value?.[0],
      dateTo: dateRange.value?.[1]
    })
    if (seq !== statsRequestSeq) return
    stats.value = result
  } catch (error) {
    if (seq !== statsRequestSeq) return
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === statsRequestSeq) loading.value = false
  }
}

// ---------------------------------------------------------------- 分布表

interface DistributionRow {
  code: string
  label: string
  count: string
}

const appointmentRows = computed<DistributionRow[]>(() => {
  const counts = stats.value?.appointmentStatusCounts
  if (!counts) return []
  return Object.entries(counts).map(([code, count]) => ({
    code,
    label: APPOINTMENT_STATUS_LABELS[code] ?? code,
    count: statText(count)
  }))
})

const visitorCategoryRows = computed<DistributionRow[]>(() => {
  const counts = stats.value?.visitorCategoryCounts
  if (!counts) return []
  return Object.entries(counts).map(([code, count]) => ({
    code,
    label: VISITOR_CATEGORY_LABELS[code] ?? code,
    count: statText(count)
  }))
})

// ---------------------------------------------------------------- 生命周期

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  if (canView.value) void loadStats()
})

onMounted(() => {
  if (canView.value) void loadStats()
})
</script>

<template>
  <div class="app-container gad-visitor-stats">
    <!-- 无权限 -->
    <el-card v-if="!canView" shadow="never" class="vs__card">
      <el-empty description="暂无权限查看访客统计（需授权 gad:visitor:stats:view）" />
    </el-card>

    <template v-else>
      <el-alert
        v-if="companyKey === ''"
        type="error"
        :closable="false"
        show-icon
        class="vs__alert"
        title="缺少公司上下文（companyId），访客统计不可查询"
      />

      <el-card shadow="never" class="vs__card">
        <el-form :inline="true" class="vs__filters" @submit.prevent>
          <el-form-item label="统计区间">
            <el-date-picker
              v-model="dateRange"
              type="daterange"
              value-format="YYYY-MM-DD"
              range-separator="至"
              start-placeholder="开始日期"
              end-placeholder="结束日期"
              clearable
              style="width: 260px"
            />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" icon="Refresh" :loading="loading" @click="loadStats">刷新</el-button>
          </el-form-item>
          <el-form-item v-if="stats && stats.dateFrom && stats.dateTo">
            <span class="vs__range-hint">统计口径：{{ stats.dateFrom }} ~ {{ stats.dateTo }}</span>
          </el-form-item>
          <el-form-item v-else>
            <span class="vs__range-hint">未选区间时按近 30 天统计</span>
          </el-form-item>
        </el-form>
      </el-card>

      <div v-loading="loading" class="vs__body">
        <!-- KPI 卡片区 -->
        <el-row :gutter="12" class="vs__kpis">
          <el-col v-for="def in KPI_DEFS" :key="def.key" :xs="24" :sm="12" :md="8">
            <el-card shadow="hover" class="vs__kpi-card">
              <div class="vs__kpi-label">{{ def.label }}</div>
              <div class="vs__kpi-value">{{ kpiValue(def.key) }}</div>
            </el-card>
          </el-col>
        </el-row>

        <!-- 分布区 -->
        <el-row :gutter="12">
          <el-col :xs="24" :md="12">
            <el-card shadow="never" class="vs__card">
              <template #header>
                <span class="vs__card-title">来访单状态分布</span>
              </template>
              <el-table v-if="appointmentRows.length > 0" :data="appointmentRows" border size="small">
                <el-table-column prop="label" label="状态" min-width="140" />
                <el-table-column prop="count" label="数量" width="140" align="right" />
              </el-table>
              <div v-else class="vs__empty-value">—</div>
            </el-card>
          </el-col>
          <el-col :xs="24" :md="12">
            <el-card shadow="never" class="vs__card">
              <template #header>
                <span class="vs__card-title">访客类别分布</span>
              </template>
              <el-table v-if="visitorCategoryRows.length > 0" :data="visitorCategoryRows" border size="small">
                <el-table-column prop="label" label="访客类别" min-width="140" />
                <el-table-column prop="count" label="数量" width="140" align="right" />
              </el-table>
              <div v-else class="vs__empty-value">—</div>
            </el-card>
          </el-col>
        </el-row>
      </div>
    </template>
  </div>
</template>

<style scoped>
.gad-visitor-stats {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.vs__alert {
  margin-bottom: 4px;
}

.vs__card {
  margin-bottom: 10px;
}

.vs__filters {
  margin-bottom: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
}

.vs__range-hint {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.vs__body {
  min-height: 120px;
}

.vs__kpis {
  margin-bottom: 2px;
}

.vs__kpi-card {
  margin-bottom: 10px;
}

.vs__kpi-label {
  color: var(--el-text-color-secondary);
  font-size: 13px;
  line-height: 20px;
}

.vs__kpi-value {
  margin-top: 4px;
  font-size: 24px;
  font-weight: 600;
  line-height: 32px;
  color: var(--el-text-color-primary);
  font-variant-numeric: tabular-nums;
}

.vs__card-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.vs__empty-value {
  padding: 24px 0;
  text-align: center;
  color: var(--el-text-color-secondary);
  font-size: 14px;
}
</style>
