<script setup lang="ts" name="ToolingLife">
/**
 * 寿命管理页（design §7.3 / §11）
 *
 * - 台账：按模具/变动类型/日期范围筛选，服务端按 create_time 倒序
 * - 预警：默认只返回 WARNING/ALARM/CRITICAL，服务端按 CRITICAL→ALARM→WARNING、寿命率降序
 * - 调整（AdjustDialog）：累计寿命调整与设计寿命修改共用 tooling:life:adjust
 * - 放行（ReleaseDialog）：LOCKED 模具累加额度，足额后解锁为 AVAILABLE
 */
import type { Mold } from '@/types/api/mes/tooling/mold/mold'
import type { MoldLifeRecordQuery, MoldLifeRecordVO, MoldWarningQuery } from '@/types/api/mes/tooling/lifecycle/life'
import {
  MOLD_LIFE_CHANGE_LABELS,
  MOLD_SOURCE_TYPE_LABELS,
  MOLD_WARNING_LEVEL_LABELS,
  moldWarningLevelTagType,
} from '@/types/api/mes/tooling/mold/mold'
import { listMold } from '@/api/mes/tooling/mold/mold'
import { listLifeRecords, listLifeWarnings } from '@/api/mes/tooling/lifecycle/life'
import AdjustLifeDialog from './components/AdjustDialog.vue'
import ReleaseLifeDialog from './components/ReleaseDialog.vue'

const { proxy } = getCurrentInstance()
const { erp_mold_status, erp_mold_life_method } = useDict('erp_mold_status', 'erp_mold_life_method')

const activeTab = ref('records')
const showSearch = ref(true)

/** 台账 */
const recordLoading = ref(false)
const recordList = ref<MoldLifeRecordVO[]>([])
const recordTotal = ref(0)
const recordDateRange = ref<string[]>([])
const recordQuery = reactive<MoldLifeRecordQuery>({
  pageNum: 1,
  pageSize: 10,
  moldId: undefined,
  changeType: undefined,
  beginTime: undefined,
  endTime: undefined,
})

/** 预警 */
const warningLoading = ref(false)
const warningLoaded = ref(false)
const warningList = ref<Mold[]>([])
const warningTotal = ref(0)
const warningQuery = reactive<MoldWarningQuery>({
  pageNum: 1,
  pageSize: 10,
  keyword: undefined,
  lifeWarningLevel: undefined,
})

/** 台账查询的模具下拉（远程搜索） */
const queryMoldOptions = ref<Mold[]>([])
const loadingQueryMolds = ref(false)

const adjustDialogRef = ref()
const releaseDialogRef = ref()

const changeTypeOptions = Object.entries(MOLD_LIFE_CHANGE_LABELS).map(([value, label]) => ({ value, label }))
const warningLevelOptions = Object.entries(MOLD_WARNING_LEVEL_LABELS)
  .filter(([value]) => value !== 'NONE')
  .map(([value, label]) => ({ value, label }))

function getRecords() {
  recordQuery.beginTime = recordDateRange.value?.[0] || undefined
  recordQuery.endTime = recordDateRange.value?.[1] || undefined
  recordLoading.value = true
  listLifeRecords(recordQuery)
    .then((res) => {
      recordList.value = res.rows || []
      recordTotal.value = res.total || 0
    })
    .finally(() => {
      recordLoading.value = false
    })
}

function getWarnings() {
  warningLoading.value = true
  listLifeWarnings(warningQuery)
    .then((res) => {
      warningList.value = res.rows || []
      warningTotal.value = res.total || 0
      warningLoaded.value = true
    })
    .finally(() => {
      warningLoading.value = false
    })
}

function handleRecordQuery() {
  recordQuery.pageNum = 1
  getRecords()
}

function resetRecordQuery() {
  proxy?.resetForm('recordQueryRef')
  recordDateRange.value = []
  handleRecordQuery()
}

function handleWarningQuery() {
  warningQuery.pageNum = 1
  getWarnings()
}

function resetWarningQuery() {
  proxy?.resetForm('warningQueryRef')
  handleWarningQuery()
}

function handleTabChange(name: string | number) {
  if (name === 'warnings' && !warningLoaded.value) {
    getWarnings()
  }
}

/** 台账查询的模具远程搜索；保留当前已选项，避免选择器回退为雪花 ID */
function searchQueryMolds(keyword?: string) {
  loadingQueryMolds.value = true
  listMold({ keyword: keyword?.trim() || undefined, pageNum: 1, pageSize: 30 })
    .then((res) => {
      // listMold 响应声明为 TableDataInfo<Mold[]>（仓内历史写法），运行时 rows 为 Mold[]，需展平一层
      const rows = (res.rows || []) as unknown as Mold[]
      const selected = queryMoldOptions.value.find((item: Mold) => item.id === recordQuery.moldId)
      queryMoldOptions.value =
        selected && !rows.some((item: Mold) => item.id === selected.id) ? [selected, ...rows] : rows
    })
    .catch(() => {})
    .finally(() => {
      loadingQueryMolds.value = false
    })
}

function handleAdjust() {
  adjustDialogRef.value.open()
}

function handleRowAdjust(row: Mold) {
  adjustDialogRef.value.open(row)
}

function handleRelease(row: Mold) {
  releaseDialogRef.value.open(row)
}

/** 调整/设计寿命修改会同时影响台账与预警：按当前 tab 刷新并标记另一侧 */
function handleAdjustSuccess() {
  if (activeTab.value === 'records') {
    getRecords()
  } else {
    getWarnings()
  }
}

function handleReleaseSuccess() {
  getWarnings()
}

function changeTypeLabel(value?: string): string {
  return (value && MOLD_LIFE_CHANGE_LABELS[value]) || value || '-'
}

function changeTypeTagType(value?: string): 'success' | 'info' | 'warning' | 'danger' {
  if (value === 'USAGE') return 'danger'
  if (value === 'ADJUST') return 'warning'
  if (value === 'REVERSAL') return 'success'
  return 'info'
}

function sourceLabel(value?: string): string {
  return (value && MOLD_SOURCE_TYPE_LABELS[value]) || value || '-'
}

function warningLevelLabel(value?: string): string {
  return (value && MOLD_WARNING_LEVEL_LABELS[value]) || '正常'
}

/** 变化量正数=累计寿命增加（红），负数=回退（绿） */
function changeQtyColor(value?: number | string): string {
  const qty = Number(value ?? 0)
  if (qty > 0) return 'var(--el-color-danger)'
  if (qty < 0) return 'var(--el-color-success)'
  return ''
}

function signedNum(value?: number | string): string {
  if (value === null || value === undefined || value === '') return '-'
  const qty = Number(value)
  const text = qty.toLocaleString('zh-CN', { maximumFractionDigits: 3 })
  return qty > 0 ? `+${text}` : text
}

function num(value?: number | string): string {
  if (value === null || value === undefined || value === '') return '-'
  return Number(value).toLocaleString('zh-CN', { maximumFractionDigits: 3 })
}

function lifeRate(row: Mold): number {
  const rate = Number(row.lifeRate ?? 0)
  return Math.min(Math.max(rate, 0), 100)
}

function lifeProgressColor(rate?: number): string {
  const value = Number(rate ?? 0)
  if (value >= 100) return '#f56c6c'
  if (value >= 85) return '#e6a23c'
  return '#67c23a'
}

function lifeRateFormat(percentage: number): string {
  return `${percentage.toFixed(1)}%`
}

getRecords()
searchQueryMolds()
</script>

<template>
  <div class="app-container">
    <el-tabs v-model="activeTab" @tab-change="handleTabChange">
      <el-tab-pane label="寿命台账" name="records">
        <el-form v-show="showSearch" ref="recordQueryRef" :model="recordQuery" :inline="true" label-width="82px">
          <el-form-item label="模具" prop="moldId">
            <el-select
              v-model="recordQuery.moldId"
              filterable
              remote
              clearable
              :remote-method="searchQueryMolds"
              :loading="loadingQueryMolds"
              placeholder="输入编号/名称搜索"
              style="width: 220px"
            >
              <el-option
                v-for="item in queryMoldOptions"
                :key="item.id"
                :label="`${item.moldCode} ${item.moldName || ''}`"
                :value="item.id!"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="变动类型" prop="changeType">
            <el-select v-model="recordQuery.changeType" placeholder="全部类型" clearable style="width: 140px">
              <el-option v-for="item in changeTypeOptions" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="时间范围">
            <el-date-picker
              v-model="recordDateRange"
              type="daterange"
              value-format="YYYY-MM-DD"
              range-separator="至"
              start-placeholder="开始日期"
              end-placeholder="结束日期"
              unlink-panels
              style="width: 260px"
            />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" icon="Search" @click="handleRecordQuery">搜索</el-button>
            <el-button icon="Refresh" @click="resetRecordQuery">重置</el-button>
          </el-form-item>
        </el-form>

        <el-row :gutter="10" class="mb8">
          <el-col :span="1.5">
            <el-button type="primary" plain icon="EditPen" @click="handleAdjust" v-hasPermi="['tooling:life:adjust']">
              调整寿命
            </el-button>
          </el-col>
          <right-toolbar v-model:showSearch="showSearch" @queryTable="getRecords"></right-toolbar>
        </el-row>

        <el-table v-loading="recordLoading" :data="recordList">
          <el-table-column label="模具编号" prop="moldCode" width="150" />
          <el-table-column label="模具名称" prop="moldName" min-width="160" show-overflow-tooltip />
          <el-table-column label="变动类型" width="110" align="center">
            <template #default="scope">
              <el-tag size="small" :type="changeTypeTagType(scope.row.changeType)">
                {{ changeTypeLabel(scope.row.changeType) }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="变化量" width="110" align="right">
            <template #default="scope">
              <span :style="{ color: changeQtyColor(scope.row.changeQty), fontWeight: 600 }">
                {{ signedNum(scope.row.changeQty) }}
              </span>
            </template>
          </el-table-column>
          <el-table-column label="变化前" width="110" align="right">
            <template #default="scope">{{ num(scope.row.beforeLife) }}</template>
          </el-table-column>
          <el-table-column label="变化后" width="110" align="right">
            <template #default="scope">{{ num(scope.row.afterLife) }}</template>
          </el-table-column>
          <el-table-column label="寿命方式" width="100" align="center">
            <template #default="scope">
              <dict-tag :options="erp_mold_life_method" :value="scope.row.lifeMethod" />
            </template>
          </el-table-column>
          <el-table-column label="来源" width="90" align="center">
            <template #default="scope">
              <el-tag size="small" type="info">{{ sourceLabel(scope.row.sourceType) }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="来源单号" min-width="170" show-overflow-tooltip>
            <template #default="scope">{{ scope.row.sourceRef || '-' }}</template>
          </el-table-column>
          <el-table-column label="原因" prop="reason" min-width="200" show-overflow-tooltip />
          <el-table-column label="操作人" prop="createBy" width="110" />
          <el-table-column label="时间" prop="createTime" width="160" align="center" />
        </el-table>

        <pagination
          v-show="recordTotal > 0"
          :total="recordTotal"
          v-model:page="recordQuery.pageNum"
          v-model:limit="recordQuery.pageSize"
          @pagination="getRecords"
        />
      </el-tab-pane>

      <el-tab-pane label="预警模具" name="warnings">
        <el-form v-show="showSearch" ref="warningQueryRef" :model="warningQuery" :inline="true" label-width="82px">
          <el-form-item label="关键字" prop="keyword">
            <el-input
              v-model="warningQuery.keyword"
              placeholder="编号/名称模糊查询"
              clearable
              style="width: 200px"
              @keyup.enter="handleWarningQuery"
            />
          </el-form-item>
          <el-form-item label="预警等级" prop="lifeWarningLevel">
            <el-select v-model="warningQuery.lifeWarningLevel" placeholder="全部等级" clearable style="width: 140px">
              <el-option
                v-for="item in warningLevelOptions"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item>
            <el-button type="primary" icon="Search" @click="handleWarningQuery">搜索</el-button>
            <el-button icon="Refresh" @click="resetWarningQuery">重置</el-button>
          </el-form-item>
        </el-form>

        <el-row :gutter="10" class="mb8">
          <el-col :span="12">
            <span class="tab-tip">
              预警任务每小时刷新等级；对超寿命但未锁定的可用/维修模具自动锁定，锁定后可在此放行解锁。
            </span>
          </el-col>
          <right-toolbar v-model:showSearch="showSearch" @queryTable="getWarnings"></right-toolbar>
        </el-row>

        <el-table v-loading="warningLoading" :data="warningList">
          <el-table-column label="模具编号" prop="moldCode" width="150" />
          <el-table-column label="模具名称" prop="moldName" min-width="160" show-overflow-tooltip />
          <el-table-column label="类型" prop="typeCode" width="100" align="center" />
          <el-table-column label="状态" width="110" align="center">
            <template #default="scope">
              <dict-tag :options="erp_mold_status" :value="scope.row.status" />
            </template>
          </el-table-column>
          <el-table-column label="累计 / 设计" width="150" align="center">
            <template #default="scope">
              <span>{{ num(scope.row.currentLife) }} / {{ num(scope.row.designLife) }} {{ scope.row.lifeUnit || '' }}</span>
            </template>
          </el-table-column>
          <el-table-column label="寿命率" width="150" align="center">
            <template #default="scope">
              <el-progress
                :percentage="lifeRate(scope.row)"
                :color="lifeProgressColor(scope.row.lifeRate)"
                :stroke-width="8"
                :format="lifeRateFormat"
              />
            </template>
          </el-table-column>
          <el-table-column label="预警等级" width="100" align="center">
            <template #default="scope">
              <el-tag size="small" :type="moldWarningLevelTagType(scope.row.lifeWarningLevel)">
                {{ warningLevelLabel(scope.row.lifeWarningLevel) }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="剩余寿命" width="110" align="right">
            <template #default="scope">{{ num(scope.row.remainingLife) }}</template>
          </el-table-column>
          <el-table-column label="放行额度" width="110" align="right">
            <template #default="scope">{{ num(scope.row.lifeReleaseQty) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="150" align="center" fixed="right">
            <template #default="scope">
              <el-button link type="primary" @click="handleRowAdjust(scope.row)" v-hasPermi="['tooling:life:adjust']">
                调整
              </el-button>
              <el-button
                v-if="scope.row.status === 'LOCKED'"
                link
                type="warning"
                @click="handleRelease(scope.row)"
                v-hasPermi="['tooling:mold:release']"
              >
                放行
              </el-button>
            </template>
          </el-table-column>
        </el-table>

        <pagination
          v-show="warningTotal > 0"
          :total="warningTotal"
          v-model:page="warningQuery.pageNum"
          v-model:limit="warningQuery.pageSize"
          @pagination="getWarnings"
        />
      </el-tab-pane>
    </el-tabs>

    <AdjustLifeDialog ref="adjustDialogRef" @success="handleAdjustSuccess" />
    <ReleaseLifeDialog ref="releaseDialogRef" @success="handleReleaseSuccess" />
  </div>
</template>

<style scoped>
.tab-tip {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 32px;
}
</style>
