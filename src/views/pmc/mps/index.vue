<script setup lang="ts" name="PmcMps">
/**
 * PMC 主生产计划（MPS）页
 *
 * 一条主线：建计划（定展望期与期间粒度）→ 净需求运算 → 调行计划量 → 审核。
 * - 运算覆盖 DRAFT 计划的全部行，可重复执行（重算幂等）；审核后禁止再运算，改动走计划变更
 * - 明细行抽屉展示期间桶（毛需求/可用供应/净需求为运算时点快照，6 位小数展示），
 *   仅 DRAFT 行可改计划数量与备注；pegging 列回显本行挂钩的需求单号
 * - 审核前拉取明细行：存在净需求>0 的行时给二次确认，全部行计划量为 0 时提示将被后端拒绝
 */
import type { AjaxResult } from '@/types/api/common'
import type { PmcMpsCalcResult, PmcMpsLine, PmcMpsPlan } from '@/types/api/pmc/mps'
import {
  addMpsPlan,
  approveMpsPlan,
  calcMpsPlan,
  delMpsPlan,
  getMpsPlan,
  listMpsLines,
  listMpsPlan,
  updateMpsLine,
  updateMpsPlan,
} from '@/api/pmc/mps'

const { proxy } = getCurrentInstance()
const { erp_pmc_mps_period_type, erp_pmc_mps_plan_status, erp_pmc_mps_line_status } = useDict(
  'erp_pmc_mps_period_type',
  'erp_pmc_mps_plan_status',
  'erp_pmc_mps_line_status'
)

const loading = ref(false)
const showSearch = ref(true)
const list = ref<PmcMpsPlan[]>([])
const total = ref(0)
const ids = ref<string[]>([])
const multiple = ref(true)

const queryParams = reactive<Record<string, any>>({
  pageNum: 1,
  pageSize: 10,
  planNo: undefined,
  planName: undefined,
  status: undefined,
})

/** 数量展示：6 位小数 */
function fmt6(v?: number): string {
  return v == null ? '-' : Number(v).toFixed(6)
}

function getList() {
  loading.value = true
  listMpsPlan(queryParams)
    .then((res) => {
      list.value = (res.rows ?? []) as unknown as PmcMpsPlan[]
      total.value = res.total ?? 0
    })
    .finally(() => {
      loading.value = false
    })
}

function handleQuery() {
  queryParams.pageNum = 1
  getList()
}

function resetQuery() {
  proxy?.$refs['mpsQueryRef']?.resetFields()
  handleQuery()
}

function handleSelectionChange(selection: PmcMpsPlan[]) {
  ids.value = selection.map((item) => item.id!)
  multiple.value = !selection.length
}

/** 新建/编辑对话框：展望期用 daterange 一次选，天然保证 start<=end，提交前再兜底校验 */
const formVisible = ref(false)
const formTitle = ref('新建 MPS 计划')
const submitting = ref(false)
const form = reactive<PmcMpsPlan>({})
const horizonRange = ref<string[]>([])

const formRules = {
  planName: [{ required: true, message: '计划名称不能为空', trigger: 'blur' }],
  periodType: [{ required: true, message: '请选择期间类型', trigger: 'change' }],
}

function resetFormData() {
  form.id = undefined
  form.planNo = undefined
  form.planName = undefined
  form.periodType = undefined
  form.horizonStart = undefined
  form.horizonEnd = undefined
  form.status = undefined
  form.remark = undefined
  horizonRange.value = []
}

function handleAdd() {
  resetFormData()
  formTitle.value = '新建 MPS 计划'
  formVisible.value = true
}

function handleUpdate(row: PmcMpsPlan) {
  resetFormData()
  formTitle.value = '修改 MPS 计划'
  formVisible.value = true
  getMpsPlan(row.id!).then((res) => {
    const data = (res.data || {}) as PmcMpsPlan
    Object.assign(form, {
      id: data.id,
      planNo: data.planNo,
      planName: data.planName,
      periodType: data.periodType,
      horizonStart: data.horizonStart,
      horizonEnd: data.horizonEnd,
      status: data.status,
      remark: data.remark,
    })
    horizonRange.value = data.horizonStart && data.horizonEnd ? [data.horizonStart, data.horizonEnd] : []
  })
}

function submitForm() {
  proxy?.$refs['mpsFormRef']?.validate?.((valid: boolean) => {
    if (!valid) return
    const [horizonStart, horizonEnd] = horizonRange.value || []
    if (!horizonStart || !horizonEnd) {
      proxy?.$modal.msgError('请选择展望期起止日期')
      return
    }
    if (horizonEnd < horizonStart) {
      proxy?.$modal.msgError('展望期结束日期不能早于开始日期')
      return
    }
    submitting.value = true
    const payload: PmcMpsPlan = {
      id: form.id,
      planName: form.planName,
      periodType: form.periodType,
      horizonStart,
      horizonEnd,
      remark: form.remark,
    }
    const req = payload.id ? updateMpsPlan(payload) : addMpsPlan(payload)
    req
      .then(() => {
        proxy?.$modal.msgSuccess(payload.id ? '保存成功' : '新建成功')
        if (payload.id) notifyRecalc()
        formVisible.value = false
        getList()
      })
      .finally(() => {
        submitting.value = false
      })
  })
}

/** 改了期间口径必须重算，否则行数据的期间边界与计划头不一致 */
function notifyRecalc() {
  proxy?.$modal.msgWarning('期间口径已变更，请重新执行净需求运算')
}

/** 净需求运算：行级 loading，完成后弹出统计并刷新列表（抽屉打开时同步刷新行） */
const calcId = ref<string>()
const calcResult = ref<PmcMpsCalcResult | null>(null)
const calcResultVisible = ref(false)

function handleCalc(row: PmcMpsPlan) {
  proxy?.$modal
    .confirm(
      `是否对计划「${row.planNo}」执行净需求运算？将按期间切桶汇总需求池毛需求并扣减可用供应，覆盖该计划全部 DRAFT 行（可重复执行）。`
    )
    .then(() => {
      calcId.value = row.id
      return calcMpsPlan(row.id!)
    })
    .then((res: AjaxResult<PmcMpsCalcResult>) => {
      calcResult.value = res.data || null
      calcResultVisible.value = true
      proxy?.$modal.msgSuccess('净需求运算完成')
      getList()
      if (drawerVisible.value && drawerPlan.value?.id === row.id) {
        loadLines(row.id!)
      }
    })
    .finally(() => {
      calcId.value = undefined
    })
    .catch(() => {})
}

/** 明细行抽屉 */
const drawerVisible = ref(false)
const drawerLoading = ref(false)
const drawerPlan = ref<PmcMpsPlan | null>(null)
const lines = ref<PmcMpsLine[]>([])

function openLines(row: PmcMpsPlan) {
  drawerPlan.value = row
  drawerVisible.value = true
  loadLines(row.id!)
}

function loadLines(planId: string) {
  drawerLoading.value = true
  listMpsLines(planId)
    .then((res) => {
      lines.value = res.data || []
    })
    .finally(() => {
      drawerLoading.value = false
    })
}

/** 行内改 planQty/remark：仅 DRAFT 行，保存后回读 */
const savingLineId = ref<string>()

function lineEditable(row: PmcMpsLine): boolean {
  return row.lineStatus === 'DRAFT'
}

function saveLine(row: PmcMpsLine) {
  if (row.planQty != null && Number(row.planQty) < 0) {
    proxy?.$modal.msgError('计划数量不能为负')
    return
  }
  savingLineId.value = row.id
  updateMpsLine({ id: row.id!, planQty: row.planQty, remark: row.remark })
    .then(() => {
      proxy?.$modal.msgSuccess('保存成功')
      if (drawerPlan.value?.id) loadLines(drawerPlan.value.id)
    })
    .finally(() => {
      savingLineId.value = undefined
    })
}

/** 审核：先取行统计净需求>0 的行数做二次确认；取行失败（无查询权限）时降级为基础确认 */
function handleApprove(row: PmcMpsPlan) {
  listMpsLines(row.id!)
    .then((res) => {
      const rows = res.data || []
      const netPositive = rows.filter((l) => Number(l.netQty ?? 0) > 0).length
      const planPositive = rows.filter((l) => Number(l.planQty ?? 0) > 0).length
      if (rows.length > 0 && planPositive === 0) {
        proxy?.$modal.msgWarning('所有明细行的计划数量均为 0，后端将拒绝审核，请先调整计划数量或执行运算')
        return Promise.reject()
      }
      const extra = netPositive > 0 ? `该计划存在 ${netPositive} 条净需求大于 0 的明细行。` : ''
      return proxy?.$modal.confirm(
        `${extra}审核后计划与全部明细行转为 APPROVED，不可再运算，改动须走计划变更单，并将作为下游排程输入。是否确认审核「${row.planNo}」？`
      )
    })
    .then(() => approveMpsPlan(row.id!))
    .then(() => {
      proxy?.$modal.msgSuccess('审核成功')
      getList()
      if (drawerVisible.value && drawerPlan.value?.id === row.id) {
        loadLines(row.id!)
      }
    })
    .catch(() => {})
}

function handleDelete(row?: PmcMpsPlan) {
  const targetIds = row?.id ? [row.id] : ids.value
  if (!targetIds.length) {
    proxy?.$modal.msgWarning('请先选择要删除的计划')
    return
  }
  proxy?.$modal
    .confirm(`是否确认删除选中的 ${targetIds.length} 条 MPS 计划？仅草稿且无已排程/已建单行可删除，将连带清理明细行与 pegging 关系。`)
    .then(() => delMpsPlan(targetIds))
    .then(() => {
      proxy?.$modal.msgSuccess('删除成功')
      getList()
    })
    .catch(() => {})
}

/** 展望期展示 */
function formatHorizon(row: PmcMpsPlan): string {
  if (!row.horizonStart && !row.horizonEnd) return '-'
  return `${row.horizonStart || '…'} ~ ${row.horizonEnd || '…'}`
}

getList()
</script>

<template>
  <div class="app-container">
    <!-- 查询区 -->
    <el-form :model="queryParams" ref="mpsQueryRef" :inline="true" v-show="showSearch" label-width="70px">
      <el-form-item label="计划号" prop="planNo">
        <el-input v-model="queryParams.planNo" placeholder="请输入计划号" clearable style="width: 180px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="计划名称" prop="planName">
        <el-input v-model="queryParams.planName" placeholder="请输入计划名称" clearable style="width: 180px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="状态" prop="status">
        <el-select v-model="queryParams.status" placeholder="全部状态" clearable style="width: 130px">
          <el-option v-for="item in erp_pmc_mps_plan_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <!-- 工具栏 -->
    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Plus" @click="handleAdd" v-hasPermi="['pmc:mps:add']">新建计划</el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button type="danger" plain icon="Delete" :disabled="multiple" @click="handleDelete()" v-hasPermi="['pmc:mps:remove']">删除</el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList"></right-toolbar>
    </el-row>

    <!-- 计划列表 -->
    <el-table v-loading="loading" :data="list" border @selection-change="handleSelectionChange">
      <el-table-column type="selection" width="50" align="center" />
      <el-table-column label="计划号" prop="planNo" width="160">
        <template #default="scope">
          <el-button link type="primary" @click="openLines(scope.row)" v-hasPermi="['pmc:mps:query']">{{ scope.row.planNo }}</el-button>
        </template>
      </el-table-column>
      <el-table-column label="计划名称" prop="planName" min-width="180" show-overflow-tooltip />
      <el-table-column label="期间类型" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="erp_pmc_mps_period_type" :value="scope.row.periodType" />
        </template>
      </el-table-column>
      <el-table-column label="展望期" width="200" align="center">
        <template #default="scope">{{ formatHorizon(scope.row) }}</template>
      </el-table-column>
      <el-table-column label="状态" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="erp_pmc_mps_plan_status" :value="scope.row.status" />
        </template>
      </el-table-column>
      <el-table-column label="行数" prop="lineCount" width="70" align="center" />
      <el-table-column label="期间数" prop="periodCount" width="80" align="center" />
      <el-table-column label="净需求合计" width="130" align="right">
        <template #default="scope">{{ fmt6(scope.row.netQtyTotal) }}</template>
      </el-table-column>
      <el-table-column label="计划量合计" width="130" align="right">
        <template #default="scope">{{ fmt6(scope.row.planQtyTotal) }}</template>
      </el-table-column>
      <el-table-column label="审核人" prop="approvedBy" width="100" align="center">
        <template #default="scope">{{ scope.row.approvedBy || '-' }}</template>
      </el-table-column>
      <el-table-column label="审核时间" prop="approvedTime" width="160" align="center">
        <template #default="scope">{{ scope.row.approvedTime || '-' }}</template>
      </el-table-column>
      <el-table-column label="备注" prop="remark" min-width="140" show-overflow-tooltip />
      <el-table-column label="操作" align="center" width="330" fixed="right" class-name="small-padding fixed-width">
        <template #default="scope">
          <el-button
            link
            type="success"
            icon="Odometer"
            :loading="calcId === scope.row.id"
            :disabled="scope.row.status !== 'DRAFT' || !!calcId"
            @click="handleCalc(scope.row)"
            v-hasPermi="['pmc:mps:calc']"
          >
            运算
          </el-button>
          <el-button link type="primary" icon="List" @click="openLines(scope.row)" v-hasPermi="['pmc:mps:query']">明细</el-button>
          <el-button
            link
            type="primary"
            icon="Edit"
            :disabled="scope.row.status !== 'DRAFT'"
            @click="handleUpdate(scope.row)"
            v-hasPermi="['pmc:mps:edit']"
          >
            编辑
          </el-button>
          <el-button
            link
            type="warning"
            icon="Stamp"
            :disabled="scope.row.status !== 'DRAFT'"
            @click="handleApprove(scope.row)"
            v-hasPermi="['pmc:mps:approve']"
          >
            审核
          </el-button>
          <el-button link type="danger" icon="Delete" :disabled="scope.row.status !== 'DRAFT'" @click="handleDelete(scope.row)" v-hasPermi="['pmc:mps:remove']">
            删除
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination v-show="total > 0" :total="total" v-model:page="queryParams.pageNum" v-model:limit="queryParams.pageSize" @pagination="getList" />

    <!-- 新建/编辑对话框 -->
    <el-dialog :title="formTitle" v-model="formVisible" width="620px" append-to-body destroy-on-close>
      <el-form :model="form" ref="mpsFormRef" :rules="formRules" label-width="100px">
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="计划号">
              <el-input :model-value="form.planNo || '保存后自动生成'" disabled />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="状态">
              <dict-tag v-if="form.status" :options="erp_pmc_mps_plan_status" :value="form.status" />
              <span v-else>DRAFT（新建默认）</span>
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="计划名称" prop="planName">
              <el-input v-model="form.planName" placeholder="例如：2026 年 12 月主生产计划" maxlength="128" show-word-limit />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="期间类型" prop="periodType">
              <el-select v-model="form.periodType" placeholder="请选择" style="width: 100%">
                <el-option v-for="item in erp_pmc_mps_period_type" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="展望期" prop="horizon">
              <el-date-picker
                v-model="horizonRange"
                type="daterange"
                value-format="YYYY-MM-DD"
                range-separator="至"
                start-placeholder="开始日期"
                end-placeholder="结束日期"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="备注" prop="remark">
              <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="500" show-word-limit placeholder="选填" />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
      <template #footer>
        <el-button @click="formVisible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submitForm">确 定</el-button>
      </template>
    </el-dialog>

    <!-- 运算结果统计 -->
    <el-dialog title="净需求运算结果" v-model="calcResultVisible" width="560px" append-to-body>
      <el-descriptions :column="2" border>
        <el-descriptions-item label="计划号">{{ calcResult?.planNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="物料数">{{ calcResult?.materialCount ?? '-' }}</el-descriptions-item>
        <el-descriptions-item label="生成行数">{{ calcResult?.lineCount ?? '-' }}</el-descriptions-item>
        <el-descriptions-item label="期间数">{{ calcResult?.periodCount ?? '-' }}</el-descriptions-item>
        <el-descriptions-item label="毛需求合计">{{ fmt6(calcResult?.grossDemandQtyTotal) }}</el-descriptions-item>
        <el-descriptions-item label="可用供应合计">{{ fmt6(calcResult?.supplyQtyTotal) }}</el-descriptions-item>
        <el-descriptions-item label="净需求合计">{{ fmt6(calcResult?.netQtyTotal) }}</el-descriptions-item>
        <el-descriptions-item label="计划量合计">{{ fmt6(calcResult?.planQtyTotal) }}</el-descriptions-item>
        <el-descriptions-item label="参与需求行">{{ calcResult?.demandLineCount ?? '-' }}</el-descriptions-item>
        <el-descriptions-item label="跳过需求行">{{ calcResult?.skippedDemandLineCount ?? '-' }}</el-descriptions-item>
        <el-descriptions-item label="pegging 写入">{{ calcResult?.peggingCount ?? '-' }}</el-descriptions-item>
        <el-descriptions-item label="替换旧行">{{ calcResult?.replacedLineCount ?? '-' }}</el-descriptions-item>
      </el-descriptions>
      <template #footer>
        <el-button type="primary" @click="calcResultVisible = false">知道了</el-button>
      </template>
    </el-dialog>

    <!-- 明细行抽屉 -->
    <el-drawer v-model="drawerVisible" :title="`MPS 明细行 - ${drawerPlan?.planNo || ''}`" size="1080px" append-to-body>
      <el-descriptions :column="3" border size="small" class="mb8">
        <el-descriptions-item label="计划名称">{{ drawerPlan?.planName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="状态">
          <dict-tag :options="erp_pmc_mps_plan_status" :value="drawerPlan?.status" />
        </el-descriptions-item>
        <el-descriptions-item label="期间类型">
          <dict-tag :options="erp_pmc_mps_period_type" :value="drawerPlan?.periodType" />
        </el-descriptions-item>
        <el-descriptions-item label="展望期">{{ formatHorizon(drawerPlan || {}) }}</el-descriptions-item>
        <el-descriptions-item label="净需求合计">{{ fmt6(drawerPlan?.netQtyTotal) }}</el-descriptions-item>
        <el-descriptions-item label="计划量合计">{{ fmt6(drawerPlan?.planQtyTotal) }}</el-descriptions-item>
      </el-descriptions>

      <el-table v-loading="drawerLoading" :data="lines" border size="small" max-height="calc(100vh - 260px)">
        <el-table-column label="行号" prop="lineNo" width="60" align="center" />
        <el-table-column label="物料编码" prop="materialCode" width="130" show-overflow-tooltip />
        <el-table-column label="物料名称" prop="materialName" min-width="150" show-overflow-tooltip />
        <el-table-column label="规格型号" prop="specModel" min-width="110" show-overflow-tooltip />
        <el-table-column label="单位" prop="baseUom" width="60" align="center" />
        <el-table-column label="计划期间" width="190" align="center">
          <template #default="scope">{{ scope.row.periodStart }} ~ {{ scope.row.periodEnd }}</template>
        </el-table-column>
        <el-table-column label="毛需求" width="120" align="right">
          <template #default="scope">{{ fmt6(scope.row.grossDemandQty) }}</template>
        </el-table-column>
        <el-table-column label="可用供应" width="120" align="right">
          <template #default="scope">{{ fmt6(scope.row.supplyQty) }}</template>
        </el-table-column>
        <el-table-column label="净需求" width="120" align="right">
          <template #default="scope">
            <span :class="{ 'mps-net-positive': Number(scope.row.netQty ?? 0) > 0 }">{{ fmt6(scope.row.netQty) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="计划数量" width="170" align="center">
          <template #default="scope">
            <el-input-number
              v-if="lineEditable(scope.row)"
              v-model="scope.row.planQty"
              :min="0"
              :precision="6"
              :controls="false"
              style="width: 100%"
            />
            <span v-else>{{ fmt6(scope.row.planQty) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="最早交期" prop="requiredDate" width="105" align="center" />
        <el-table-column label="行状态" width="100" align="center">
          <template #default="scope">
            <dict-tag :options="erp_pmc_mps_line_status" :value="scope.row.lineStatus" />
          </template>
        </el-table-column>
        <el-table-column label="pegging 需求单" min-width="180">
          <template #default="scope">
            <el-tooltip v-if="(scope.row.demandNos || []).length" :content="scope.row.demandNos.join('、')" placement="top">
              <span>{{ scope.row.demandNos.slice(0, 2).join('、') }}{{ scope.row.demandNos.length > 2 ? ` 等 ${scope.row.demandNos.length} 单` : '' }}</span>
            </el-tooltip>
            <span v-else>-</span>
            <span v-if="scope.row.demandLineCount" class="mps-peg-count">({{ scope.row.demandLineCount }} 行)</span>
          </template>
        </el-table-column>
        <el-table-column label="备注" min-width="130">
          <template #default="scope">
            <el-input v-if="lineEditable(scope.row)" v-model="scope.row.remark" maxlength="500" placeholder="选填" />
            <span v-else>{{ scope.row.remark || '-' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="80" align="center" fixed="right">
          <template #default="scope">
            <el-button
              v-if="lineEditable(scope.row)"
              link
              type="primary"
              icon="Check"
              :loading="savingLineId === scope.row.id"
              @click="saveLine(scope.row)"
              v-hasPermi="['pmc:mps:edit']"
            >
              保存
            </el-button>
            <span v-else>-</span>
          </template>
        </el-table-column>
      </el-table>
    </el-drawer>
  </div>
</template>

<style scoped>
.mps-net-positive {
  font-weight: 600;
  color: var(--el-color-danger);
}
.mps-peg-count {
  margin-left: 4px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
</style>
