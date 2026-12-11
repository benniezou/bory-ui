<script setup lang="ts" name="QmsStandardPatrol">
/**
 * 巡检规则与排程
 *
 * - 规则定义巡检间隔/首检偏移/宽限时间与生产对象
 * - 排程按（规则+生产对象+计划时间）幂等生成；派发到期后生成巡检检验任务，失败项标记 SKIPPED 并留原因
 */
import type { AjaxResult } from '@/types/api/common'
import type {
  QmsDispatchResult,
  QmsInspectionPlan,
  QmsPatrolGenerateDTO,
  QmsPatrolRule,
  QmsPatrolRuleQueryParams,
  QmsPatrolSchedule,
  QmsPatrolScheduleQueryParams
} from '@/types/api/qms'
import {
  addPatrolRule,
  delPatrolRule,
  dispatchDueSchedules,
  generatePatrolSchedules,
  listPatrolRule,
  listPatrolSchedule,
  skipSchedule,
  updatePatrolRule
} from '@/api/qms/patrol'
import { listPlan } from '@/api/qms/plan'

const { proxy } = getCurrentInstance()
const { qms_patrol_anchor, qms_patrol_status } = useDict('qms_patrol_anchor', 'qms_patrol_status')

const activeTab = ref('rule')

/* ==================== 规则 ==================== */
const ruleList = ref<QmsPatrolRule[]>([])
const ruleLoading = ref(false)
const ruleTotal = ref(0)
const ruleQuery = reactive({
  pageNum: 1,
  pageSize: 10,
  ruleCode: undefined,
  ruleName: undefined,
  enabled: undefined
} as QmsPatrolRuleQueryParams)

function getRuleList() {
  ruleLoading.value = true
  listPatrolRule(ruleQuery)
    .then((res) => {
      ruleList.value = res.rows
      ruleTotal.value = res.total
    })
    .finally(() => {
      ruleLoading.value = false
    })
}

function handleRuleQuery() {
  ruleQuery.pageNum = 1
  getRuleList()
}

const open = ref(false)
const ruleRef = ref()
const title = ref('')
const form = reactive<QmsPatrolRule>({ anchorType: 'PRODUCTION_START', intervalMinutes: 120, firstDueOffsetMin: 0, graceMinutes: 30, enabled: 1 })
const rules = {
  ruleCode: [{ required: true, message: '请输入规则编码', trigger: 'blur' }],
  ruleName: [{ required: true, message: '请输入规则名称', trigger: 'blur' }],
  inspectionPlanId: [{ required: true, message: '请选择巡检方案', trigger: 'change' }],
  intervalMinutes: [{ required: true, message: '请输入巡检间隔', trigger: 'blur' }]
}
const planOptions = ref<QmsInspectionPlan[]>([])

function loadPlans() {
  if (planOptions.value.length > 0) return
  listPlan({ pageNum: 1, pageSize: 200, status: 'PUBLISHED' } as any).then((res) => {
    planOptions.value = res.rows
  })
}

function reset() {
  Object.assign(form, {
    id: undefined,
    ruleCode: undefined,
    ruleName: undefined,
    inspectionPlanId: undefined,
    intervalMinutes: 120,
    anchorType: 'PRODUCTION_START',
    firstDueOffsetMin: 0,
    graceMinutes: 30,
    processId: undefined,
    equipmentId: undefined,
    enabled: 1,
    effectiveFrom: undefined,
    effectiveTo: undefined
  })
}

function handleAdd() {
  reset()
  loadPlans()
  title.value = '新增巡检规则'
  open.value = true
}

function handleUpdate(row: QmsPatrolRule) {
  reset()
  loadPlans()
  Object.assign(form, row)
  title.value = '修改巡检规则'
  open.value = true
}

function submitForm() {
  ruleRef.value.validate((valid: boolean) => {
    if (!valid) return
    const fn = form.id ? updatePatrolRule : addPatrolRule
    fn({ ...form }).then(() => {
      proxy.$modal.msgSuccess(form.id ? '修改成功' : '新增成功')
      open.value = false
      getRuleList()
    })
  })
}

function handleDelete(row: QmsPatrolRule) {
  proxy.$modal
    .confirm(`是否删除巡检规则「${row.ruleName}」？已有排程的规则不可删除。`)
    .then(() => delPatrolRule(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('删除成功')
      getRuleList()
    })
    .catch(() => {})
}

/* ==================== 排程 ==================== */
const scheduleList = ref<QmsPatrolSchedule[]>([])
const scheduleLoading = ref(false)
const scheduleTotal = ref(0)
const scheduleQuery = reactive({
  pageNum: 1,
  pageSize: 10,
  patrolRuleId: undefined,
  scheduleStatus: undefined
} as QmsPatrolScheduleQueryParams)

function getScheduleList() {
  scheduleLoading.value = true
  listPatrolSchedule(scheduleQuery)
    .then((res) => {
      scheduleList.value = res.rows
      scheduleTotal.value = res.total
    })
    .finally(() => {
      scheduleLoading.value = false
    })
}

const generateVisible = ref(false)
const generateForm = reactive<QmsPatrolGenerateDTO>({ ruleId: '', horizonHours: 24 })

function openGenerate() {
  generateForm.ruleId = ''
  generateForm.productionOrderId = undefined
  generateForm.productionOperationId = undefined
  generateForm.equipmentId = undefined
  generateForm.anchorAt = undefined
  generateForm.horizonHours = 24
  generateVisible.value = true
}

function submitGenerate() {
  if (!generateForm.ruleId) {
    proxy.$modal.msgWarning('请选择巡检规则')
    return
  }
  generatePatrolSchedules({ ...generateForm }).then(() => {
    proxy.$modal.msgSuccess('排程已生成')
    generateVisible.value = false
    getScheduleList()
  })
}

function handleDispatch() {
  proxy.$modal
    .confirm('将派发所有未生成任务且已到期的排程，是否继续？')
    .then(() => dispatchDueSchedules())
    .then((res: AjaxResult<QmsDispatchResult>) => {
      const d = res.data
      proxy.$modal.msgSuccess(`派发完成：生成 ${d?.dispatched ?? 0}，跳过 ${d?.skipped ?? 0}，过期 ${d?.overdue ?? 0}`)
      getScheduleList()
    })
    .catch(() => {})
}

function handleSkip(row: QmsPatrolSchedule) {
  proxy.$prompt('请输入跳过原因', '跳过排程', { inputPattern: /\S+/, inputErrorMessage: '原因不能为空' })
    .then(({ value }: { value: string }) => skipSchedule(row.id!, value))
    .then(() => {
      proxy.$modal.msgSuccess('已跳过')
      getScheduleList()
    })
    .catch(() => {})
}

function onTabChange() {
  if (activeTab.value === 'schedule') {
    getRuleList()
    getScheduleList()
  }
}

getRuleList()
getScheduleList()
</script>

<template>
  <div class="app-container">
    <el-tabs v-model="activeTab" @tab-change="onTabChange">
      <el-tab-pane label="巡检规则" name="rule">
        <el-form :model="ruleQuery" :inline="true">
          <el-form-item label="规则编码">
            <el-input v-model="ruleQuery.ruleCode" placeholder="规则编码" clearable style="width: 150px" @keyup.enter="handleRuleQuery" />
          </el-form-item>
          <el-form-item label="规则名称">
            <el-input v-model="ruleQuery.ruleName" placeholder="规则名称" clearable style="width: 150px" @keyup.enter="handleRuleQuery" />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" icon="Search" @click="handleRuleQuery">搜索</el-button>
          </el-form-item>
        </el-form>

        <el-row :gutter="10" class="mb8">
          <el-col :span="1.5">
            <el-button type="primary" plain icon="Plus" v-hasPermi="['qms:patrol:add']" @click="handleAdd">新增规则</el-button>
          </el-col>
        </el-row>

        <el-table v-loading="ruleLoading" :data="ruleList" border size="small">
          <el-table-column prop="ruleCode" label="规则编码" width="140" />
          <el-table-column prop="ruleName" label="规则名称" min-width="180" show-overflow-tooltip />
          <el-table-column label="巡检间隔(分)" width="110" align="right">
            <template #default="{ row }">{{ row.intervalMinutes }}</template>
          </el-table-column>
          <el-table-column label="首检偏移(分)" width="110" align="right">
            <template #default="{ row }">{{ row.firstDueOffsetMin }}</template>
          </el-table-column>
          <el-table-column label="宽限(分)" width="90" align="right">
            <template #default="{ row }">{{ row.graceMinutes }}</template>
          </el-table-column>
          <el-table-column label="锚点" width="120">
            <template #default="{ row }">
              <dict-tag :options="qms_patrol_anchor" :value="row.anchorType" />
            </template>
          </el-table-column>
          <el-table-column label="启用" width="70" align="center">
            <template #default="{ row }">
              <el-tag :type="row.enabled === 1 ? 'success' : 'info'">{{ row.enabled === 1 ? '启用' : '停用' }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="140" fixed="right" align="center">
            <template #default="{ row }">
              <el-button link type="primary" v-hasPermi="['qms:patrol:edit']" @click="handleUpdate(row)">修改</el-button>
              <el-button link type="danger" v-hasPermi="['qms:patrol:remove']" @click="handleDelete(row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>

        <pagination
          v-show="ruleTotal > 0"
          v-model:page="ruleQuery.pageNum"
          v-model:limit="ruleQuery.pageSize"
          :total="ruleTotal"
          @pagination="getRuleList"
        />
      </el-tab-pane>

      <el-tab-pane label="巡检排程" name="schedule">
        <el-form :model="scheduleQuery" :inline="true">
          <el-form-item label="规则">
            <el-select v-model="scheduleQuery.patrolRuleId" placeholder="全部" clearable style="width: 200px">
              <el-option v-for="r in ruleList" :key="r.id" :label="r.ruleName" :value="r.id!" />
            </el-select>
          </el-form-item>
          <el-form-item label="状态">
            <el-select v-model="scheduleQuery.scheduleStatus" placeholder="全部" clearable style="width: 130px">
              <el-option v-for="d in qms_patrol_status" :key="d.value" :label="d.label" :value="d.value" />
            </el-select>
          </el-form-item>
          <el-form-item>
            <el-button type="primary" icon="Search" @click="getScheduleList">搜索</el-button>
          </el-form-item>
        </el-form>

        <el-row :gutter="10" class="mb8">
          <el-col :span="1.5">
            <el-button type="primary" plain icon="Plus" v-hasPermi="['qms:patrol:add']" @click="openGenerate">生成排程</el-button>
          </el-col>
          <el-col :span="1.5">
            <el-button type="success" plain icon="Promotion" v-hasPermi="['qms:patrol:edit']" @click="handleDispatch">派发到期</el-button>
          </el-col>
        </el-row>

        <el-table v-loading="scheduleLoading" :data="scheduleList" border size="small">
          <el-table-column prop="scheduledAt" label="计划时间" width="155" />
          <el-table-column prop="dueAt" label="最迟完成" width="155" />
          <el-table-column label="状态" width="110" align="center">
            <template #default="{ row }">
              <dict-tag :options="qms_patrol_status" :value="row.scheduleStatus" />
            </template>
          </el-table-column>
          <el-table-column prop="inspectionTaskId" label="检验任务ID" width="170" show-overflow-tooltip />
          <el-table-column prop="generatedAt" label="生成时间" width="155" />
          <el-table-column prop="completedAt" label="完成时间" width="155" />
          <el-table-column prop="skipReason" label="跳过原因" min-width="160" show-overflow-tooltip />
          <el-table-column label="操作" width="90" fixed="right" align="center">
            <template #default="{ row }">
              <el-button
                v-if="row.scheduleStatus === 'PENDING' || row.scheduleStatus === 'OVERDUE'"
                link
                type="warning"
                v-hasPermi="['qms:patrol:edit']"
                @click="handleSkip(row)"
              >跳过</el-button>
            </template>
          </el-table-column>
        </el-table>

        <pagination
          v-show="scheduleTotal > 0"
          v-model:page="scheduleQuery.pageNum"
          v-model:limit="scheduleQuery.pageSize"
          :total="scheduleTotal"
          @pagination="getScheduleList"
        />
      </el-tab-pane>
    </el-tabs>

    <!-- 规则编辑 -->
    <el-dialog v-model="open" :title="title" width="680px" append-to-body>
      <el-form ref="ruleRef" :model="form" :rules="rules" label-width="110px">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="规则编码" prop="ruleCode">
              <el-input v-model="form.ruleCode" placeholder="如 PATROL-01" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="规则名称" prop="ruleName">
              <el-input v-model="form.ruleName" placeholder="规则名称" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="巡检方案" prop="inspectionPlanId">
              <el-select v-model="form.inspectionPlanId" filterable style="width: 100%">
                <el-option v-for="p in planOptions" :key="p.id" :label="`${p.planName} v${p.versionNo}`" :value="p.id!" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="锚点类型">
              <el-select v-model="form.anchorType" style="width: 100%">
                <el-option v-for="d in qms_patrol_anchor" :key="d.value" :label="d.label" :value="d.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="巡检间隔(分)" prop="intervalMinutes">
              <el-input-number v-model="form.intervalMinutes" :min="1" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="首检偏移(分)">
              <el-input-number v-model="form.firstDueOffsetMin" :min="0" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="宽限(分)">
              <el-input-number v-model="form.graceMinutes" :min="0" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="工序ID">
              <el-input v-model="form.processId" placeholder="可选" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="设备ID">
              <el-input v-model="form.equipmentId" placeholder="可选" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="生效日期">
              <el-date-picker v-model="form.effectiveFrom" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="失效日期">
              <el-date-picker v-model="form.effectiveTo" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="启用">
              <el-switch v-model="form.enabled" :active-value="1" :inactive-value="0" />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
      <template #footer>
        <el-button @click="open = false">取 消</el-button>
        <el-button type="primary" @click="submitForm">确 定</el-button>
      </template>
    </el-dialog>

    <!-- 生成排程 -->
    <el-dialog v-model="generateVisible" title="生成巡检排程" width="520px" append-to-body>
      <el-form :model="generateForm" label-width="120px">
        <el-form-item label="巡检规则" required>
          <el-select v-model="generateForm.ruleId" style="width: 100%">
            <el-option v-for="r in ruleList" :key="r.id" :label="`${r.ruleName}（${r.intervalMinutes}分）`" :value="r.id!" />
          </el-select>
        </el-form-item>
        <el-form-item label="生产工单ID">
          <el-input v-model="generateForm.productionOrderId" placeholder="可选" />
        </el-form-item>
        <el-form-item label="工序任务ID">
          <el-input v-model="generateForm.productionOperationId" placeholder="可选" />
        </el-form-item>
        <el-form-item label="设备ID">
          <el-input v-model="generateForm.equipmentId" placeholder="可选" />
        </el-form-item>
        <el-form-item label="锚点时间">
          <el-date-picker v-model="generateForm.anchorAt" type="datetime" value-format="YYYY-MM-DD HH:mm:ss" style="width: 100%" />
        </el-form-item>
        <el-form-item label="排程时长(小时)">
          <el-input-number v-model="generateForm.horizonHours" :min="1" style="width: 100%" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="generateVisible = false">取 消</el-button>
        <el-button type="primary" @click="submitGenerate">生 成</el-button>
      </template>
    </el-dialog>
  </div>
</template>
