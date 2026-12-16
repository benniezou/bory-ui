<template>
  <div class="app-container number-log">
    <!-- 统计卡片 -->
    <el-row :gutter="10" class="stat-row">
      <el-col :span="6" v-for="stat in statCards" :key="stat.label">
        <el-card shadow="never" class="stat-card">
          <div class="stat-label">{{ stat.label }}</div>
          <div class="stat-value">{{ stat.value }}</div>
        </el-card>
      </el-col>
    </el-row>

    <!-- 查询区 -->
    <el-form :model="queryParams" ref="queryRef" :inline="true" class="compact-form">
      <el-form-item label="业务类型" prop="businessType">
        <el-input v-model="queryParams.businessType" placeholder="如 PURCHASE_ORDER" clearable style="width: 180px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="规则标识" prop="ruleCode">
        <el-input v-model="queryParams.ruleCode" placeholder="如 PURCHASE_ORDER" clearable style="width: 180px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="业务编码" prop="businessCode">
        <el-input v-model="queryParams.businessCode" placeholder="编码结果" clearable style="width: 200px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="生成时间">
        <el-date-picker v-model="dateRange" type="daterange" value-format="YYYY-MM-DD"
                        start-placeholder="开始日期" end-placeholder="结束日期" style="width: 240px" />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <!-- 日志表格 -->
    <el-table v-loading="loading" :data="logList" border size="small">
      <el-table-column label="生成时间" prop="gmtCreate" width="160" align="center" />
      <el-table-column label="业务类型" prop="businessType" min-width="150" show-overflow-tooltip />
      <el-table-column label="业务编码" prop="businessCode" min-width="200" show-overflow-tooltip>
        <template #default="scope">
          <span class="mono">{{ scope.row.businessCode }}</span>
        </template>
      </el-table-column>
      <el-table-column label="规则" width="180" show-overflow-tooltip>
        <template #default="scope">{{ scope.row.ruleCode }} V{{ scope.row.ruleVersion }}</template>
      </el-table-column>
      <el-table-column label="流水值" prop="sequenceValue" width="90" align="right" />
      <el-table-column label="周期" prop="periodKey" width="100" align="center" />
      <el-table-column label="业务ID" prop="businessId" width="180" show-overflow-tooltip />
      <el-table-column label="上下文快照" prop="contextSnapshot" min-width="180" show-overflow-tooltip />
    </el-table>

    <pagination v-show="total > 0" :total="total" v-model:page="queryParams.pageNum"
                v-model:limit="queryParams.pageSize" @pagination="getList" />
  </div>
</template>

<script setup lang="ts" name="NumberLog">
import { getLogStatistics, listLog } from '@/api/system/number/number'
import type { NumberLogQueryParams, NumberLogStat, NumberLog } from '@/types'

const loading = ref<boolean>(false)
const logList = ref<NumberLog[]>([])
const total = ref<number>(0)
const dateRange = ref<string[] | null>([])
const statistics = ref<NumberLogStat[]>([])

const queryParams = reactive<NumberLogQueryParams>({
  pageNum: 1,
  pageSize: 20,
  businessType: undefined,
  ruleCode: undefined,
  businessCode: undefined,
  beginTime: undefined,
  endTime: undefined
})

const statCards = computed(() => {
  const totalCount = statistics.value.reduce((sum: number, item: NumberLogStat) => sum + Number(item.total || 0), 0)
  const bizCount = new Set(statistics.value.map((item: NumberLogStat) => item.businessType)).size
  const maxRow = statistics.value.slice().sort((a: NumberLogStat, b: NumberLogStat) => Number(b.total) - Number(a.total))[0]
  return [
    { label: '生成总数', value: totalCount },
    { label: '业务类型数', value: bizCount },
    { label: '最多业务', value: maxRow ? `${maxRow.businessType}` : '-' },
    { label: '最多数量', value: maxRow ? maxRow.total : '-' }
  ]
})

/** 后端按 create_time 与字符串比较，结束日期补到当天 23:59:59，避免漏掉当天记录 */
function buildTimeParams() {
  if (dateRange.value && dateRange.value.length === 2) {
    queryParams.beginTime = `${dateRange.value[0]} 00:00:00`
    queryParams.endTime = `${dateRange.value[1]} 23:59:59`
  } else {
    queryParams.beginTime = undefined
    queryParams.endTime = undefined
  }
}

function getList() {
  loading.value = true
  buildTimeParams()
  listLog(queryParams).then(response => {
    logList.value = response.rows
    total.value = response.total
  }).finally(() => { loading.value = false })
}

function getStatistics() {
  getLogStatistics().then(response => {
    statistics.value = response.data || []
  })
}

function handleQuery() {
  queryParams.pageNum = 1
  getList()
}

function resetQuery() {
  queryParams.businessType = undefined
  queryParams.ruleCode = undefined
  queryParams.businessCode = undefined
  queryParams.beginTime = undefined
  queryParams.endTime = undefined
  dateRange.value = []
  handleQuery()
}

onMounted(() => {
  getStatistics()
  getList()
})
</script>

<style scoped>
.stat-row { margin-bottom: 10px; }
.stat-card { text-align: center; }
.stat-label { color: var(--el-text-color-secondary); font-size: 12px; }
.stat-value { font-size: 20px; font-weight: 700; margin-top: 4px; }
.compact-form :deep(.el-form-item) { margin-bottom: 8px; }
.mono { font-family: var(--el-font-family-mono, monospace); }
</style>
