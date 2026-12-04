<script setup lang="ts" name="ProductionMrpSuggestion">
/**
 * MRP 生产建议页
 *
 * - 建议由全量运算对制造件（MAKE + 有默认已发布 BOM）的净需求逐行产出，状态 OPEN
 * - 勾选 OPEN 建议合单下推：按「物料 + BOM 层级 + 需求周桶 + 父工单」合并建草稿工单，
 *   子工单自动挂在父工单下；一条建议只允许下推一次（uk_pomr_suggestion 兜底）
 * - 建单后建议置 CONVERTED 退出扣减，由工单剩余产出接管供应；
 *   默认建 DRAFT（用料不进本轮 MRP 需求），勾选「立即下达」才锁料并进入需求池
 * - 忽略仅 OPEN 可行，忽略后该建议不再参与供应扣减
 */
import type {
  MrpProductionSuggestion,
  MrpPushPayload,
  MrpPushResult,
} from '@/types/api/production/mrpSuggestion'
import {
  ignoreProductionSuggestion,
  listProductionSuggestion,
  pushProductionSuggestion,
} from '@/api/production/mrpSuggestion'
import { listMrpRun } from '@/api/production/mrpPlan'

const { proxy } = getCurrentInstance()
const route = useRoute()
const { erp_mrp_status } = useDict('erp_mrp_status')

const list = ref<MrpProductionSuggestion[]>([])
const loading = ref(false)
const showSearch = ref(true)
const total = ref(0)
const selection = ref<MrpProductionSuggestion[]>([])

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  suggestionNo: undefined,
  materialCode: undefined,
  rootMoNo: undefined,
  status: 'OPEN',
  planRunId: (route.query.planRunId as string) || undefined,
} as Record<string, any>)

function isOpen(row: MrpProductionSuggestion) {
  return row.status === 'OPEN'
}

/** BOM 层级展示：空值按手工/顶层处理 */
function levelLabel(level?: number) {
  return level === null || level === undefined ? '-' : String(level)
}

function getList() {
  loading.value = true
  listProductionSuggestion(query)
    .then((res) => {
      list.value = res.rows
      total.value = res.total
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
  proxy.resetForm('queryRef')
  query.status = 'OPEN'
  query.planRunId = undefined
  handleQuery()
}

function clearPlanRunFilter() {
  query.planRunId = undefined
  handleQuery()
}

function handleSelectionChange(rows: MrpProductionSuggestion[]) {
  selection.value = rows
}

function handleIgnore(row: MrpProductionSuggestion) {
  proxy.$modal
    .confirm(
      `是否确认忽略建议「${row.suggestionNo}」（${row.materialCode} 建议 ${row.suggestedQty} ${row.baseUom || ''}）？忽略后不再参与供应扣减。`
    )
    .then(() => ignoreProductionSuggestion(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('已忽略')
      getList()
    })
    .catch(() => {})
}

/* ---------------- 下推弹窗 ---------------- */

const pushVisible = ref(false)
const pushSubmitting = ref(false)
const pushResult = ref<MrpPushResult | null>(null)
const resultVisible = ref(false)
const pushForm = reactive({
  autoRelease: false,
  planStartDate: undefined as string | undefined,
  remark: undefined as string | undefined,
})

const selectedQty = computed(() =>
  selection.value.reduce((sum: number, row: MrpProductionSuggestion) => sum + Number(row.suggestedQty || 0), 0)
)

function handlePush() {
  if (!selection.value.length) {
    proxy.$modal.msgWarning('请先勾选待下推的生产建议')
    return
  }
  const nonOpen = selection.value.filter((row: MrpProductionSuggestion) => !isOpen(row))
  if (nonOpen.length) {
    proxy.$modal.msgWarning('仅 OPEN 状态的建议可以下推，请重新勾选')
    return
  }
  pushForm.autoRelease = false
  pushForm.planStartDate = undefined
  pushForm.remark = undefined
  pushVisible.value = true
}

function submitPush() {
  const payload: MrpPushPayload = {
    suggestionIds: selection.value.map((row: MrpProductionSuggestion) => row.id!),
    autoRelease: pushForm.autoRelease,
    planStartDate: pushForm.planStartDate || undefined,
    remark: pushForm.remark || undefined,
  }
  pushSubmitting.value = true
  pushProductionSuggestion(payload)
    .then((res) => {
      pushVisible.value = false
      pushResult.value = res.data || {}
      resultVisible.value = true
      proxy.$modal.msgSuccess(`已生成 ${res.data?.orderCount ?? 0} 张工单`)
      selection.value = []
      getList()
    })
    .finally(() => {
      pushSubmitting.value = false
    })
}

/* ---------------- 批次下拉（按批次过滤时展示批次号） ---------------- */

type RunOption = { runNo: string; label: string }

const runOptions = ref<RunOption[]>([])

function loadRuns() {
  listMrpRun({ pageNum: 1, pageSize: 100, status: 'SUCCESS' })
    .then((res) => {
      runOptions.value = (res.rows || []).map((run: Record<string, any>) => ({
        runNo: run.id,
        label: `${run.runNo}（${run.startTime || '-'}）`,
      }))
    })
    .catch(() => {})
}

getList()
loadRuns()
</script>

<template>
  <div class="app-container">
    <el-alert
      v-if="query.planRunId"
      type="info"
      :closable="false"
      show-icon
      class="mb8"
      title="当前仅显示指定运算批次产生的生产建议"
    >
      <template #default>
        批次：{{ runOptions.find((item: RunOption) => item.runNo === query.planRunId)?.label || query.planRunId }}
        <el-button link type="primary" @click="clearPlanRunFilter">查看全部建议</el-button>
      </template>
    </el-alert>

    <el-form :model="query" ref="queryRef" :inline="true" v-show="showSearch" label-width="80px">
      <el-form-item label="建议号" prop="suggestionNo">
        <el-input v-model="query.suggestionNo" placeholder="请输入建议号" clearable style="width: 180px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="物料编码" prop="materialCode">
        <el-input v-model="query.materialCode" placeholder="请输入物料编码" clearable style="width: 160px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="根工单" prop="rootMoNo">
        <el-input v-model="query.rootMoNo" placeholder="请输入来源根工单号" clearable style="width: 170px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="状态" prop="status">
        <el-select v-model="query.status" placeholder="全部状态" clearable style="width: 130px">
          <el-option v-for="item in erp_mrp_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="2.5">
        <el-button
          type="primary"
          plain
          icon="Promotion"
          :disabled="!selection.length"
          @click="handlePush"
          v-hasPermi="['production:mrp:ps:push']"
        >
          下推工单{{ selection.length ? `（${selection.length}）` : '' }}
        </el-button>
      </el-col>
      <el-col :span="4" v-if="selection.length">
        <span class="push-hint">合计建议数量 {{ selectedQty }}</span>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList"></right-toolbar>
    </el-row>

    <el-table v-loading="loading" :data="list" border @selection-change="handleSelectionChange">
      <el-table-column type="selection" width="50" align="center" :selectable="isOpen" />
      <el-table-column label="建议号" prop="suggestionNo" width="170" />
      <el-table-column label="物料编码" prop="materialCode" width="140" />
      <el-table-column label="物料名称" prop="materialName" min-width="160" show-overflow-tooltip />
      <el-table-column label="层级" width="70" align="center">
        <template #default="scope">{{ levelLabel(scope.row.bomLevel) }}</template>
      </el-table-column>
      <el-table-column label="单位" prop="baseUom" width="70" align="center" />
      <el-table-column label="毛需求" prop="grossReqQty" width="100" align="right" />
      <el-table-column label="净需求" prop="netQty" width="100" align="right" />
      <el-table-column label="建议数量" prop="suggestedQty" width="110" align="right">
        <template #default="scope">
          <span class="mrp-suggest">{{ scope.row.suggestedQty }}</span>
        </template>
      </el-table-column>
      <el-table-column label="需求日期" prop="requiredDate" width="120" align="center" />
      <el-table-column label="提前期" prop="leadTimeDays" width="80" align="center" />
      <el-table-column label="根工单" prop="rootMoNo" width="160">
        <template #default="scope">{{ scope.row.rootMoNo || '-' }}</template>
      </el-table-column>
      <el-table-column label="生产车间" prop="workshopSiteName" width="140" show-overflow-tooltip />
      <el-table-column label="状态" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="erp_mrp_status" :value="scope.row.status" />
        </template>
      </el-table-column>
      <el-table-column label="已下推工单" prop="productionOrderNo" width="160">
        <template #default="scope">{{ scope.row.productionOrderNo || '-' }}</template>
      </el-table-column>
      <el-table-column label="操作" align="center" width="100" fixed="right" class-name="small-padding fixed-width">
        <template #default="scope">
          <el-button
            v-if="isOpen(scope.row)"
            link
            type="danger"
            icon="CircleClose"
            @click="handleIgnore(scope.row)"
            v-hasPermi="['production:mrp:ps:ignore']"
          >
            忽略
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination v-show="total > 0" :total="total" v-model:page="query.pageNum" v-model:limit="query.pageSize" @pagination="getList" />

    <!-- 下推弹窗 -->
    <el-dialog title="下推生产建议生成工单" v-model="pushVisible" width="560px" append-to-body>
      <el-alert
        type="warning"
        :closable="false"
        show-icon
        class="mb8"
        title="下推按「物料 + BOM 层级 + 需求周桶 + 父工单」合单：同一周同物料的多条建议会合并成一张工单，子工单自动挂到父工单下。"
      />
      <el-form :model="pushForm" label-width="100px">
        <el-form-item label="建议数量">
          <span>{{ selection.length }} 条 / 合计 {{ selectedQty }}</span>
        </el-form-item>
        <el-form-item label="立即下达">
          <el-switch v-model="pushForm.autoRelease" />
          <div class="form-tip">
            不立即下达时生成的工单为草稿，其用料不会进入本轮 MRP 需求池，需下达后才参与运算
          </div>
        </el-form-item>
        <el-form-item label="计划开工日期">
          <el-date-picker
            v-model="pushForm.planStartDate"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="留空按需求日期减提前期推算"
            style="width: 220px"
          />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="pushForm.remark" type="textarea" :rows="2" maxlength="500" placeholder="留空按建议号自动汇总" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="pushVisible = false">取 消</el-button>
        <el-button type="primary" :loading="pushSubmitting" @click="submitPush">确 定</el-button>
      </template>
    </el-dialog>

    <!-- 下推结果 -->
    <el-dialog title="下推结果" v-model="resultVisible" width="760px" append-to-body>
      <el-descriptions :column="2" border class="mb8">
        <el-descriptions-item label="生成工单">{{ pushResult?.orderCount ?? 0 }} 张</el-descriptions-item>
        <el-descriptions-item label="转换建议">{{ pushResult?.suggestionCount ?? 0 }} 条</el-descriptions-item>
      </el-descriptions>
      <el-table :data="pushResult?.orders || []" border size="small" max-height="360">
        <el-table-column label="工单号" prop="orderNo" width="170" />
        <el-table-column label="产品编码" prop="productCode" width="130" />
        <el-table-column label="层级" prop="bomLevel" width="70" align="center" />
        <el-table-column label="计划数量" prop="planQty" width="100" align="right" />
        <el-table-column label="计划完工" prop="planEndDate" width="110" align="center" />
        <el-table-column label="父工单" prop="parentOrderNo" width="160">
          <template #default="scope">{{ scope.row.parentOrderNo || '-' }}</template>
        </el-table-column>
        <el-table-column label="合并建议" min-width="200" show-overflow-tooltip>
          <template #default="scope">{{ (scope.row.suggestionNos || []).join(' / ') }}</template>
        </el-table-column>
      </el-table>
      <template #footer>
        <el-button type="primary" @click="resultVisible = false">知道了</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.mrp-suggest {
  color: var(--el-color-primary);
  font-weight: 600;
}

.push-hint {
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

.form-tip {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.5;
}
</style>
