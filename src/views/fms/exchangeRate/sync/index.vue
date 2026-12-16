<script setup lang="ts" name="MdExchangeRateSync">
/**
 * 汇率同步记录
 *
 * - 定时任务每天 09:00 自动同步（exchange-rate.sync-cron 可配），本页支持手工触发
 * - 同批次防重：后端 Redis 分布式锁 + 库级 RUNNING 兜底（超 15 分钟自动关闭）
 * - 批次三态：SUCCESS 全部成功 / PARTIAL 部分失败 / FAILED 整批失败
 * - running=true 时前端禁用「立即同步」，并对批次列表短轮询刷新
 */
import type { ExchangeRateSyncQuery, MdExchangeRateSync, MdExchangeRateSyncDetail, SyncStatusVO } from '@/types/api/fms/exchangeRate'
import {
  syncResultLabel,
  syncResultTagType,
  syncStatusLabel,
  syncStatusTagType,
} from '@/types/api/fms/exchangeRate'
import { getSyncStatus, listSyncBatch, listSyncDetails, triggerSync } from '@/api/fms/exchangeRate'

const { proxy } = getCurrentInstance() as any

const statusOptions = [
  { label: '同步中', value: 'RUNNING' },
  { label: '成功', value: 'SUCCESS' },
  { label: '部分成功', value: 'PARTIAL' },
  { label: '失败', value: 'FAILED' },
]

// ===== 状态快照 =====
const statusLoading = ref(false)
const status = ref<SyncStatusVO>({})
const syncing = ref(false)
let pollTimer: ReturnType<typeof setInterval> | null = null

function getStatus() {
  statusLoading.value = true
  getSyncStatus()
    .then((res) => {
      status.value = res.data || {}
      syncPolling()
    })
    .finally(() => {
      statusLoading.value = false
    })
}

/** RUNNING 期间每 3 秒轮询批次列表，结束后自动停止 */
function syncPolling() {
  if (status.value.running) {
    if (!pollTimer) {
      pollTimer = setInterval(() => {
        getStatus()
        getList()
      }, 3000)
    }
  } else if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
    getList()
  }
}

onUnmounted(() => {
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
})

// ===== 批次分页 =====
const loading = ref(false)
const showSearch = ref(true)
const list = ref<MdExchangeRateSync[]>([])
const total = ref(0)
const dateRange = ref<string[]>([])

const query = reactive<ExchangeRateSyncQuery>({
  pageNum: 1,
  pageSize: 10,
  providerCode: undefined,
  syncStatus: undefined,
  startDate: undefined,
  endDate: undefined,
})

function getList() {
  loading.value = true
  query.startDate = dateRange.value?.[0] || undefined
  query.endDate = dateRange.value?.[1] || undefined
  listSyncBatch({ ...query })
    .then((res) => {
      list.value = res.rows || []
      total.value = res.total || 0
    })
    .finally(() => {
      loading.value = false
    })
}

function handleQuery() {
  query.pageNum = 1
  getList()
}

function resetQuery() {
  dateRange.value = []
  proxy?.resetForm('queryRef')
  handleQuery()
}

/** 手工触发同步 */
function handleSync() {
  proxy?.$modal
    .confirm('确认立即从 ' + (status.value.providerCode || '当前数据源') + ' 拉取最新汇率？', '提示', {
      type: 'warning',
    })
    .then(() => {
      syncing.value = true
      triggerSync()
        .then(() => {
          proxy?.$modal.msgSuccess('同步任务已启动')
          getStatus()
          handleQuery()
        })
        .finally(() => {
          syncing.value = false
        })
    })
    .catch(() => {})
}

// ===== 明细抽屉 =====
const detailVisible = ref(false)
const detailLoading = ref(false)
const detailBatch = ref<MdExchangeRateSync>({})
const details = ref<MdExchangeRateSyncDetail[]>([])

function handleDetail(row: MdExchangeRateSync) {
  detailBatch.value = row
  details.value = []
  detailVisible.value = true
  detailLoading.value = true
  listSyncDetails(row.id!)
    .then((res) => {
      details.value = res.data || []
    })
    .finally(() => {
      detailLoading.value = false
    })
}

getStatus()
getList()
</script>

<template>
  <div class="app-container">
    <!-- 状态汇总 -->
    <el-card v-loading="statusLoading" class="status-card" shadow="never">
      <div class="status-row">
        <el-descriptions :column="4" size="small">
          <el-descriptions-item label="当前数据源">
            {{ status.providerCode || '-' }}
          </el-descriptions-item>
          <el-descriptions-item label="启用币种数">
            {{ status.currencyCount ?? '-' }} 个（不含 CNY）
          </el-descriptions-item>
          <el-descriptions-item label="最近批次状态">
            <el-tag v-if="status.latestBatch" :type="syncStatusTagType(status.latestBatch.syncStatus)" size="small">
              {{ syncStatusLabel(status.latestBatch.syncStatus) }}
            </el-tag>
            <span v-else>-</span>
          </el-descriptions-item>
          <el-descriptions-item label="最近成功时间">
            {{ status.lastSuccess?.endTime || status.lastSuccess?.startTime || '-' }}
          </el-descriptions-item>
        </el-descriptions>
        <el-button
          v-hasPermi="['md:exchangeRate:sync']"
          type="primary"
          icon="Refresh"
          :loading="syncing || !!status.running"
          :disabled="!!status.running"
          @click="handleSync"
        >
          {{ status.running ? '同步中…' : '立即同步' }}
        </el-button>
      </div>
    </el-card>

    <el-form ref="queryRef" v-show="showSearch" :model="query" inline>
      <el-form-item label="数据源" prop="providerCode">
        <el-input v-model="query.providerCode" placeholder="如 FRANKFURTER" clearable style="width: 160px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="状态" prop="syncStatus">
        <el-select v-model="query.syncStatus" placeholder="全部" clearable style="width: 130px">
          <el-option v-for="item in statusOptions" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="同步日期">
        <el-date-picker
          v-model="dateRange"
          type="daterange"
          value-format="YYYY-MM-DD"
          range-separator="-"
          start-placeholder="开始日期"
          end-placeholder="结束日期"
          style="width: 240px"
        />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        title="定时同步每天 09:00 自动执行；手工触发受分布式锁保护，同一时刻仅允许一个批次运行。"
        style="flex: 1"
      />
      <right-toolbar v-model:show-search="showSearch" @query-table="getList" />
    </el-row>

    <el-table v-loading="loading" :data="list" border>
      <el-table-column label="批次号" prop="batchNo" width="180" show-overflow-tooltip />
      <el-table-column label="状态" width="100" align="center">
        <template #default="scope">
          <el-tag :type="syncStatusTagType(scope.row.syncStatus)" size="small">
            {{ syncStatusLabel(scope.row.syncStatus) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="同步日期" prop="syncDate" width="105" align="center" />
      <el-table-column label="数据源" prop="providerCode" width="120" align="center" />
      <el-table-column label="总数" prop="totalCount" width="70" align="center" />
      <el-table-column label="成功" prop="successCount" width="70" align="center" />
      <el-table-column label="失败" width="80" align="center">
        <template #default="scope">
          <span :class="{ 'failure-text': scope.row.failureCount > 0 }">{{ scope.row.failureCount ?? 0 }}</span>
        </template>
      </el-table-column>
      <el-table-column label="开始时间" prop="startTime" width="165" align="center" />
      <el-table-column label="结束时间" prop="endTime" width="165" align="center" />
      <el-table-column label="错误信息" prop="errorMessage" min-width="160" show-overflow-tooltip />
      <el-table-column label="操作" width="80" align="center" fixed="right">
        <template #default="scope">
          <el-button v-hasPermi="['md:exchangeRate:syncLog']" link type="primary" @click="handleDetail(scope.row)">
            明细
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination
      v-show="total > 0"
      v-model:page="query.pageNum"
      v-model:limit="query.pageSize"
      :total="total"
      @pagination="getList"
    />

    <!-- 批次明细抽屉 -->
    <el-drawer v-model="detailVisible" :title="'批次明细 - ' + (detailBatch.batchNo || '')" size="60%">
      <el-descriptions :column="3" size="small" border class="summary">
        <el-descriptions-item label="状态">
          <el-tag :type="syncStatusTagType(detailBatch.syncStatus)" size="small">
            {{ syncStatusLabel(detailBatch.syncStatus) }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="同步日期">{{ detailBatch.syncDate || '-' }}</el-descriptions-item>
        <el-descriptions-item label="数据源">{{ detailBatch.providerCode || '-' }}</el-descriptions-item>
      </el-descriptions>
      <el-table v-loading="detailLoading" :data="details" border size="small">
        <el-table-column label="币种" prop="currencyCode" width="80" align="center" />
        <el-table-column label="结果" width="110" align="center">
          <template #default="scope">
            <el-tag :type="syncResultTagType(scope.row.resultStatus)" size="small">
              {{ syncResultLabel(scope.row.resultStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="API 原始汇率" width="130" align="right">
          <template #default="scope">
            {{ scope.row.sourceRate != null ? Number(scope.row.sourceRate).toFixed(6) : '-' }}
          </template>
        </el-table-column>
        <el-table-column label="标准化汇率" width="130" align="right">
          <template #default="scope">
            {{ scope.row.normalizedRate != null ? Number(scope.row.normalizedRate).toFixed(6) : '-' }}
          </template>
        </el-table-column>
        <el-table-column label="生效日期" prop="effectiveDate" width="105" align="center" />
        <el-table-column label="失败原因" prop="errorMessage" min-width="180" show-overflow-tooltip />
      </el-table>
      <el-empty v-if="!detailLoading && details.length === 0" description="该批次暂无明细" :image-size="60" />
    </el-drawer>
  </div>
</template>

<style scoped>
.status-card {
  margin-bottom: 12px;
}

.status-row {
  display: flex;
  align-items: center;
  gap: 16px;
}

.status-row :deep(.el-descriptions) {
  flex: 1;
}

.summary {
  margin-bottom: 12px;
}

.failure-text {
  color: var(--el-color-danger);
  font-weight: 600;
}
</style>
