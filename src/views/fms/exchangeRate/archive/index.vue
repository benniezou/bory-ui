<script setup lang="ts" name="MdExchangeRateArchive">
/**
 * 汇率档案
 *
 * - 追加式存档：每次同步新增一行，历史永久保留，不覆盖（V1.0 不开放手工修改）
 * - 方向：1 单位外币 = N 人民币（CNY 为本位币，不建档）
 * - 汇率显示 6 位小数，存储 DECIMAL(20,10)，标准化公式 R_CNY(X)=rates[CNY]/rates[X]
 * - 顶部卡片展示各币种最新存量汇率（is_latest=1），下方分页查询全部历史
 */
import type { ExchangeRateQuery, ExchangeRateVO } from '@/types/api/fms/exchangeRate'
import { rateTypeLabel } from '@/types/api/fms/exchangeRate'
import { listExchangeRate, listLatestExchangeRate } from '@/api/fms/exchangeRate'

const { proxy } = getCurrentInstance() as any
const { erp_exchange_rate_type } = useDict('erp_exchange_rate_type')

const loading = ref(false)
const showSearch = ref(true)
const list = ref<ExchangeRateVO[]>([])
const total = ref(0)
const dateRange = ref<string[]>([])

const query = reactive<ExchangeRateQuery>({
  pageNum: 1,
  pageSize: 10,
  currencyCode: undefined,
  rateType: undefined,
  providerCode: undefined,
  startDate: undefined,
  endDate: undefined,
})

/** 汇率统一按 6 位小数展示；空值回退 '-' */
function formatRate(value?: number | string | null): string {
  if (value === null || value === undefined || value === '') return '-'
  const num = Number(value)
  if (Number.isNaN(num)) return '-'
  return num.toFixed(6)
}

// ===== 最新汇率卡片 =====
const latestLoading = ref(false)
const latestList = ref<ExchangeRateVO[]>([])

function getLatest() {
  latestLoading.value = true
  listLatestExchangeRate({ rateType: 'DAILY' })
    .then((res) => {
      latestList.value = res.data || []
    })
    .finally(() => {
      latestLoading.value = false
    })
}

// ===== 档案分页 =====
function getList() {
  loading.value = true
  query.startDate = dateRange.value?.[0] || undefined
  query.endDate = dateRange.value?.[1] || undefined
  listExchangeRate({ ...query })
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

/** 点击最新汇率卡片 → 下钻查看该币种历史 */
function handleDrillDown(row: ExchangeRateVO) {
  query.currencyCode = row.currencyCode
  handleQuery()
}

getLatest()
getList()
</script>

<template>
  <div class="app-container">
    <!-- 最新存量汇率 -->
    <el-card class="latest-card" shadow="never">
      <template #header>
        <div class="card-header">
          <span>各币种最新汇率（1 外币 = N 人民币）</span>
          <el-button link type="primary" icon="Refresh" @click="getLatest">刷新</el-button>
        </div>
      </template>
      <div v-loading="latestLoading" class="latest-grid">
        <div
          v-for="item in latestList"
          :key="item.currencyCode"
          class="latest-item"
          @click="handleDrillDown(item)"
        >
          <div class="latest-code">
            {{ item.currencyCode }}
            <span class="latest-name">{{ item.currencyNameCn }}</span>
          </div>
          <div class="latest-rate">{{ formatRate(item.exchangeRate) }}</div>
          <div class="latest-date">{{ item.effectiveDate }} · {{ item.providerCode }}</div>
        </div>
        <el-empty v-if="!latestLoading && latestList.length === 0" description="暂无汇率数据，请到「汇率同步」页触发同步" :image-size="60" />
      </div>
    </el-card>

    <!-- 档案查询 -->
    <el-form ref="queryRef" v-show="showSearch" :model="query" inline class="query-form">
      <el-form-item label="币种" prop="currencyCode">
        <el-input v-model="query.currencyCode" placeholder="如 USD" clearable style="width: 110px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="汇率类型" prop="rateType">
        <el-select v-model="query.rateType" placeholder="全部" clearable style="width: 130px">
          <el-option
            v-for="dict in erp_exchange_rate_type"
            :key="dict.value"
            :label="dict.label"
            :value="dict.value"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="数据源" prop="providerCode">
        <el-input v-model="query.providerCode" placeholder="如 FRANKFURTER" clearable style="width: 160px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="生效日期">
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
        title="汇率档案为追加式历史存档，每次同步新增一行、不覆盖旧记录；V1.0 不开放手工修改。"
        style="flex: 1"
      />
      <right-toolbar v-model:show-search="showSearch" @query-table="getList" />
    </el-row>

    <el-table v-loading="loading" :data="list" border>
      <el-table-column label="币种" width="90" align="center">
        <template #default="scope">
          {{ scope.row.currencyCode }}
        </template>
      </el-table-column>
      <el-table-column label="币种名称" prop="currencyNameCn" width="110" />
      <el-table-column label="汇率(6位小数)" width="140" align="right">
        <template #default="scope">
          <span class="rate-text">{{ formatRate(scope.row.exchangeRate) }}</span>
        </template>
      </el-table-column>
      <el-table-column label="类型" width="110" align="center">
        <template #default="scope">{{ rateTypeLabel(scope.row.rateType) }}</template>
      </el-table-column>
      <el-table-column label="生效日期" prop="effectiveDate" width="110" align="center" />
      <el-table-column label="数据源" prop="providerCode" width="130" align="center" />
      <el-table-column label="API 原始汇率" width="130" align="right">
        <template #default="scope">
          {{ scope.row.sourceRate != null ? Number(scope.row.sourceRate).toFixed(6) : '-' }}
          <span class="source-base">/{{ scope.row.sourceBaseCurrency }}</span>
        </template>
      </el-table-column>
      <el-table-column label="获取时间" prop="fetchedAt" width="165" align="center" />
      <el-table-column label="最新" width="70" align="center">
        <template #default="scope">
          <el-tag v-if="scope.row.isLatest === 1" type="success" size="small">最新</el-tag>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column label="创建时间" prop="createTime" width="165" align="center" />
    </el-table>

    <pagination
      v-show="total > 0"
      v-model:page="query.pageNum"
      v-model:limit="query.pageSize"
      :total="total"
      @pagination="getList"
    />
  </div>
</template>

<style scoped>
.latest-card {
  margin-bottom: 12px;
}

.card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.latest-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 10px;
  min-height: 60px;
}

.latest-item {
  border: 1px solid #ebeef5;
  border-radius: 6px;
  padding: 10px 12px;
  cursor: pointer;
  transition: border-color 0.2s, box-shadow 0.2s;
}

.latest-item:hover {
  border-color: var(--el-color-primary);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
}

.latest-code {
  font-size: 13px;
  color: #606266;
  font-weight: 600;
}

.latest-name {
  font-weight: 400;
  color: #909399;
  font-size: 12px;
  margin-left: 4px;
}

.latest-rate {
  font-size: 18px;
  font-weight: 600;
  color: var(--el-color-primary);
  margin: 4px 0 2px;
  font-variant-numeric: tabular-nums;
}

.latest-date {
  font-size: 12px;
  color: #909399;
}

.query-form {
  margin-top: 4px;
}

.rate-text {
  font-variant-numeric: tabular-nums;
  font-weight: 600;
}

.source-base {
  color: #909399;
  font-size: 12px;
}
</style>
