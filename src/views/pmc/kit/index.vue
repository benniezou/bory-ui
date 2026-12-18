<script setup lang="ts" name="PmcKit">
/**
 * PMC 齐套检查
 *
 * - 多工单齐套：按优先级把共享供应分给工单用料行，只算不调（不锁库存、不改工单状态）
 * - POST /pmc/kit/run 同步执行，body {scopeType: ALL/SITE/SCHEDULE, scopeRefId, checkType}；
 *   SITE 选车间（site-selector），SCHEDULE 选排程计划（只读调 /pmc/schedule/list）
 * - 两类检查：SIMULATION 模拟齐套（全部在执行工单）与 RELEASE 下达复核（只圈草稿工单，
 *   下达动作仍由生产模块执行），列表按字典回显类型
 * - 后端列表过滤仅支持单号/状态/时间区间，范围维度不支持服务端过滤，故查询区不提供范围条件
 * - 头表无耗时字段（check_time 为时点、gmt_create 为建档时间），列表不展示耗时
 * - 明细行的供应来源 items / 预计齐套日 earliestCoverDate 由后端从 remark 还原，可能为空
 */
import type {
  PmcKitCheck,
  PmcKitCheckLine,
  PmcKitCheckQuery,
  PmcKitLineQuery,
  PmcKitRunForm,
  PmcKitRunResult,
  PmcSchedulePlanOption,
} from '@/types/api/pmc/kit'
import { getKitCheck, listKitCheck, listKitLines, listSchedulePlanOption, runKitCheck } from '@/api/pmc/kit'

const { proxy } = getCurrentInstance() as any
const { erp_pmc_kit_check_status, erp_pmc_kit_check_type, erp_pmc_kit_line_status, erp_pmc_kit_scope } = useDict(
  'erp_pmc_kit_check_status',
  'erp_pmc_kit_check_type',
  'erp_pmc_kit_line_status',
  'erp_pmc_kit_scope',
)

// ===== 查询与列表 =====
const loading = ref(false)
const showSearch = ref(true)
const list = ref<PmcKitCheck[]>([])
const total = ref(0)
const dateRange = ref<string[]>([])

const query = reactive<PmcKitCheckQuery>({
  pageNum: 1,
  pageSize: 10,
  checkNo: undefined,
  status: undefined,
})

function getList() {
  loading.value = true
  const params: PmcKitCheckQuery = { ...query }
  if (dateRange.value && dateRange.value.length === 2) {
    params.beginTime = dateRange.value[0]
    params.endTime = dateRange.value[1]
  }
  listKitCheck(params)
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

/** 数字占位：null/undefined 显示 - 而不是 NaN */
function countText(value?: number | null): string {
  return value == null ? '-' : String(value)
}

// ===== 执行齐套检查（模拟齐套 / 下达复核） =====
const runVisible = ref(false)
const runSubmitting = ref(false)
const runForm = reactive<{ scopeType: string; scopeRefId?: string; checkType: 'SIMULATION' | 'RELEASE' }>({
  scopeType: 'ALL',
  scopeRefId: undefined,
  checkType: 'SIMULATION',
})
/** 检查完成后的回显统计（null 表示尚未提交成功） */
const runResult = ref<PmcKitRunResult | null>(null)
const isRelease = computed(() => runForm.checkType === 'RELEASE')

// 排程计划下拉（只读调用 /pmc/schedule/list；无权限或失败时留空，不阻断其它范围执行）
const planOptions = ref<PmcSchedulePlanOption[]>([])
let planOptionsLoaded = false

function loadPlanOptions() {
  if (planOptionsLoaded) return
  listSchedulePlanOption()
    .then((res) => {
      planOptions.value = res.rows || []
      planOptionsLoaded = true
    })
    .catch(() => {
      planOptions.value = []
    })
}

function openRun(checkType: 'SIMULATION' | 'RELEASE' = 'SIMULATION') {
  runForm.scopeType = 'ALL'
  runForm.scopeRefId = undefined
  runForm.checkType = checkType
  runResult.value = null
  runVisible.value = true
  loadPlanOptions()
}

function onRunScopeTypeChange(value: any) {
  runForm.scopeType = value as PmcKitRunForm['scopeType']
  runForm.scopeRefId = undefined
  if (runForm.scopeType === 'SCHEDULE') loadPlanOptions()
}

const runScopeTip = computed(() => {
  const target = isRelease.value ? '草稿工单' : '待下达工单'
  if (runForm.scopeType === 'ALL') return `检查全部${target}`
  if (runForm.scopeType === 'SITE') return `只检查所选车间下的${target}`
  return `只检查所选排程计划关联的${target}`
})

function submitRun() {
  if (runForm.scopeType !== 'ALL' && !runForm.scopeRefId) {
    proxy?.$modal.msgWarning(runForm.scopeType === 'SITE' ? '请选择车间' : '请选择排程计划')
    return
  }
  runSubmitting.value = true
  runKitCheck({
    scopeType: runForm.scopeType as PmcKitRunForm['scopeType'],
    scopeRefId: runForm.scopeRefId || undefined,
    checkType: runForm.checkType,
  })
    .then((res) => {
      runResult.value = res.data || {}
      getList()
    })
    .finally(() => {
      runSubmitting.value = false
    })
}

// ===== 检查单详情（头部指标 + 缺料明细子表） =====
const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<PmcKitCheck>({})
const lineLoading = ref(false)
const lineList = ref<PmcKitCheckLine[]>([])
const lineTotal = ref(0)
const lineQuery = reactive<PmcKitLineQuery>({ pageNum: 1, pageSize: 10, lineStatus: undefined, materialKeyword: undefined })

function openDetail(row: PmcKitCheck) {
  if (!row.id) return
  detail.value = {}
  lineList.value = []
  lineTotal.value = 0
  lineQuery.pageNum = 1
  lineQuery.lineStatus = undefined
  lineQuery.materialKeyword = undefined
  detailVisible.value = true
  detailLoading.value = true
  getKitCheck(row.id)
    .then((res) => {
      detail.value = res.data || {}
      getLines()
    })
    .finally(() => {
      detailLoading.value = false
    })
}

function getLines() {
  if (!detail.value.id) return
  lineLoading.value = true
  listKitLines(detail.value.id, { ...lineQuery })
    .then((res) => {
      lineList.value = res.rows || []
      lineTotal.value = res.total || 0
    })
    .finally(() => {
      lineLoading.value = false
    })
}

function handleLineQuery() {
  lineQuery.pageNum = 1
  getLines()
}

/** 缺口>0 整行数值标红 */
function shortageClass({ row }: { row: PmcKitCheckLine }): string {
  return Number(row.shortageQty) > 0 ? 'kit-line-shortage' : ''
}

/** 建议动作为前端按行结果推导的提示文案，非后端字段 */
function suggestAction(row: PmcKitCheckLine): string {
  if (Number(row.shortageQty) <= 0) return '可齐套，可正常下达'
  if (row.earliestCoverDate) return `关注 ${row.earliestCoverDate} 到货供应，必要时催料或调整开工顺序`
  return '当前供应总量不足，建议补采购/外协或调整计划'
}

getList()
</script>

<template>
  <div class="app-container">
    <el-form ref="queryRef" v-show="showSearch" :model="query" inline>
      <el-form-item label="检查单号" prop="checkNo">
        <el-input v-model="query.checkNo" placeholder="单号模糊" clearable style="width: 180px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="状态" prop="status">
        <el-select v-model="query.status" placeholder="全部" clearable style="width: 140px">
          <el-option v-for="item in erp_pmc_kit_check_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="检查日期">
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
      <el-col :span="1.5">
        <el-button v-hasPermi="['pmc:kit:run']" type="primary" plain icon="Finished" @click="openRun('SIMULATION')">执行齐套模拟</el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button v-hasPermi="['pmc:kit:run']" type="success" plain icon="Checked" @click="openRun('RELEASE')">下达复核</el-button>
      </el-col>
      <right-toolbar v-model:show-search="showSearch" @query-table="getList" />
    </el-row>

    <el-table v-loading="loading" :data="list" border @row-dblclick="openDetail">
      <el-table-column label="检查单号" prop="checkNo" width="160" show-overflow-tooltip />
      <el-table-column label="检查类型" width="110" align="center">
        <template #default="scope">
          <dict-tag :options="erp_pmc_kit_check_type" :value="scope.row.checkType" />
        </template>
      </el-table-column>
      <el-table-column label="检查范围" min-width="150" show-overflow-tooltip>
        <template #default="scope">
          <dict-tag :options="erp_pmc_kit_scope" :value="scope.row.scopeType" />
          <span v-if="scope.row.scopeRefNo" class="scope-ref">{{ scope.row.scopeRefNo }}</span>
        </template>
      </el-table-column>
      <el-table-column label="工单数" prop="orderCount" width="80" align="center">
        <template #default="scope">{{ countText(scope.row.orderCount) }}</template>
      </el-table-column>
      <el-table-column label="可齐套" prop="kittedCount" width="80" align="center">
        <template #default="scope">{{ countText(scope.row.kittedCount) }}</template>
      </el-table-column>
      <el-table-column label="缺料工单" prop="shortageCount" width="90" align="center">
        <template #default="scope">
          <span :class="Number(scope.row.shortageCount) > 0 ? 'text-danger' : ''">{{ countText(scope.row.shortageCount) }}</span>
        </template>
      </el-table-column>
      <el-table-column label="缺料物料" prop="shortageMaterialCount" width="90" align="center">
        <template #default="scope">{{ countText(scope.row.shortageMaterialCount) }}</template>
      </el-table-column>
      <el-table-column label="状态" width="90" align="center">
        <template #default="scope">
          <dict-tag :options="erp_pmc_kit_check_status" :value="scope.row.status" />
        </template>
      </el-table-column>
      <el-table-column label="检查时间" prop="checkTime" width="165" align="center">
        <template #default="scope">{{ scope.row.checkTime || '-' }}</template>
      </el-table-column>
      <el-table-column label="操作" width="90" align="center" fixed="right">
        <template #default="scope">
          <el-button v-hasPermi="['pmc:kit:query']" link type="primary" @click="openDetail(scope.row)">详情</el-button>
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

    <!-- 执行齐套检查（模拟齐套 / 下达复核） -->
    <el-dialog
      v-model="runVisible"
      :title="isRelease ? '执行下达复核' : '执行齐套模拟'"
      width="520px"
      append-to-body
      :close-on-click-modal="!runSubmitting"
    >
      <template v-if="!runResult">
        <el-form label-width="90px">
          <el-form-item label="检查范围">
            <el-radio-group v-model="runForm.scopeType" @change="onRunScopeTypeChange">
              <el-radio v-for="item in erp_pmc_kit_scope" :key="item.value" :value="item.value">{{ item.label }}</el-radio>
            </el-radio-group>
          </el-form-item>
          <el-form-item v-if="runForm.scopeType === 'SITE'" label="车间">
            <site-selector v-model="runForm.scopeRefId" domain-code="PRODUCTION" usage-code="PRODUCTION" placeholder="请选择车间/产线" />
          </el-form-item>
          <el-form-item v-if="runForm.scopeType === 'SCHEDULE'" label="排程计划">
            <el-select v-model="runForm.scopeRefId" placeholder="请选择排程计划" filterable style="width: 100%">
              <el-option
                v-for="plan in planOptions"
                :key="plan.id"
                :label="[plan.planNo, plan.planName].filter(Boolean).join(' - ')"
                :value="plan.id!"
              />
            </el-select>
          </el-form-item>
        </el-form>
        <div class="run-tip">
          {{ runScopeTip }}。{{ isRelease ? '只圈草稿工单，下达动作仍由生产模块执行' : '模拟只算不调' }}：不锁库存、不改工单状态。
        </div>
      </template>
      <template v-else>
        <el-result icon="success" :title="`${isRelease ? '复核' : '模拟'}完成：${runResult.checkNo || '-'}`">
          <template #sub-title>
            <span>
              共{{ isRelease ? '复核' : '检查' }} {{ countText(runResult.orderCount) }} 张工单，可齐套 {{ countText(runResult.kittedCount) }}，
              缺料 {{ countText(runResult.shortageCount) }}（缺料物料 {{ countText(runResult.shortageMaterialCount) }} 种，
              明细 {{ countText(runResult.lineCount) }} 行）
            </span>
          </template>
        </el-result>
      </template>
      <template #footer>
        <template v-if="!runResult">
          <el-button type="primary" :loading="runSubmitting" @click="submitRun">{{ isRelease ? '开始复核' : '开始模拟' }}</el-button>
          <el-button :disabled="runSubmitting" @click="runVisible = false">取 消</el-button>
        </template>
        <template v-else>
          <el-button type="primary" @click="runVisible = false">完 成</el-button>
          <el-button @click="openRun(runForm.checkType)">再查一次</el-button>
        </template>
      </template>
    </el-dialog>

    <!-- 检查单详情 -->
    <el-dialog v-model="detailVisible" title="齐套检查详情" width="1080px" append-to-body>
      <div v-loading="detailLoading">
        <el-descriptions :column="4" size="small" border>
          <el-descriptions-item label="检查单号">{{ detail.checkNo || '-' }}</el-descriptions-item>
          <el-descriptions-item label="检查类型">
            <dict-tag :options="erp_pmc_kit_check_type" :value="detail.checkType" />
          </el-descriptions-item>
          <el-descriptions-item label="检查范围">
            <dict-tag :options="erp_pmc_kit_scope" :value="detail.scopeType" />
            <span v-if="detail.scopeRefNo" class="scope-ref">{{ detail.scopeRefNo }}</span>
          </el-descriptions-item>
          <el-descriptions-item label="状态">
            <dict-tag :options="erp_pmc_kit_check_status" :value="detail.status" />
          </el-descriptions-item>
          <el-descriptions-item label="工单数">{{ countText(detail.orderCount) }}</el-descriptions-item>
          <el-descriptions-item label="可齐套">{{ countText(detail.kittedCount) }}</el-descriptions-item>
          <el-descriptions-item label="缺料工单">{{ countText(detail.shortageCount) }}</el-descriptions-item>
          <el-descriptions-item label="缺料物料种类">{{ countText(detail.shortageMaterialCount) }}</el-descriptions-item>
          <el-descriptions-item label="明细行数">{{ countText(detail.totalLineCount) }}</el-descriptions-item>
          <el-descriptions-item label="缺料行数">{{ countText(detail.shortageLineCount) }}</el-descriptions-item>
          <el-descriptions-item label="检查时间">{{ detail.checkTime || '-' }}</el-descriptions-item>
          <el-descriptions-item label="检查人">{{ detail.createBy || '-' }}</el-descriptions-item>
          <el-descriptions-item v-if="detail.errorMessage" label="失败原因" :span="4">
            <span class="text-danger">{{ detail.errorMessage }}</span>
          </el-descriptions-item>
        </el-descriptions>

        <el-form class="line-filter" inline>
          <el-form-item label="行状态">
            <el-select v-model="lineQuery.lineStatus" placeholder="全部" clearable style="width: 130px" @change="handleLineQuery">
              <el-option v-for="item in erp_pmc_kit_line_status" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="物料">
            <el-input
              v-model="lineQuery.materialKeyword"
              placeholder="编码/名称模糊"
              clearable
              style="width: 180px"
              @keyup.enter="handleLineQuery"
            />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" icon="Search" @click="handleLineQuery">搜索</el-button>
          </el-form-item>
        </el-form>

        <el-table v-loading="lineLoading" :data="lineList" border size="small" :row-class-name="shortageClass">
          <el-table-column label="行号" prop="lineNo" width="60" align="center" />
          <el-table-column label="生产工单" prop="productionOrderNo" width="140" show-overflow-tooltip />
          <el-table-column label="物料编码" prop="materialCode" width="120" show-overflow-tooltip />
          <el-table-column label="物料名称" prop="materialName" min-width="140" show-overflow-tooltip />
          <el-table-column label="待领量" prop="requiredQty" width="90" align="right">
            <template #default="scope">{{ countText(scope.row.requiredQty) }}</template>
          </el-table-column>
          <el-table-column label="分配量" prop="allocatedQty" width="90" align="right">
            <template #default="scope">{{ countText(scope.row.allocatedQty) }}</template>
          </el-table-column>
          <el-table-column label="缺口" prop="shortageQty" width="90" align="right">
            <template #default="scope">
              <span :class="Number(scope.row.shortageQty) > 0 ? 'text-danger' : ''">{{ countText(scope.row.shortageQty) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="单位" prop="baseUom" width="70" align="center">
            <template #default="scope">{{ scope.row.baseUom || '-' }}</template>
          </el-table-column>
          <el-table-column label="需求日期" prop="requiredDate" width="105" align="center">
            <template #default="scope">{{ scope.row.requiredDate || '-' }}</template>
          </el-table-column>
          <el-table-column label="最早齐套日" prop="earliestCoverDate" width="105" align="center">
            <template #default="scope">{{ scope.row.earliestCoverDate || '-' }}</template>
          </el-table-column>
          <el-table-column label="行状态" width="90" align="center">
            <template #default="scope">
              <dict-tag :options="erp_pmc_kit_line_status" :value="scope.row.lineStatus" />
            </template>
          </el-table-column>
          <el-table-column label="建议动作" min-width="200" show-overflow-tooltip>
            <template #default="scope">{{ suggestAction(scope.row) }}</template>
          </el-table-column>
        </el-table>

        <pagination
          v-show="lineTotal > 0"
          v-model:page="lineQuery.pageNum"
          v-model:limit="lineQuery.pageSize"
          :total="lineTotal"
          @pagination="getLines"
        />
      </div>
      <template #footer>
        <el-button @click="detailVisible = false">关 闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.scope-ref {
  margin-left: 6px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.run-tip {
  margin-top: 4px;
  padding: 8px 10px;
  border-radius: 4px;
  background: var(--el-fill-color-light);
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.text-danger {
  color: var(--el-color-danger);
  font-weight: 600;
}
:deep(.kit-line-shortage) {
  --el-table-tr-bg-color: var(--el-color-danger-light-9);
}
.line-filter {
  margin-top: 12px;
}
</style>
