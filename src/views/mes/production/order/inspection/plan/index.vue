<script setup lang="ts" name="ProductionInspPlan">
/**
 * 生产巡检计划页
 *
 * - 计划定义巡检对象、检验标准与时间规则；启用后 Quartz 每分钟滚动生成未来 24h 任务
 * - 启用/停用只影响后续任务生成，已生成任务继续执行
 * - 排程预览按当前规则展开未来 N 小时执行时间点，未保存的计划不可预览
 * - 历史抽屉回溯每次新建/编辑/启停的完整配置快照
 */
import type { ProdInspPlan, ProdInspPlanHistory } from '@/types/api/mes/production/order/inspection'
import {
  changeInspPlanStatus,
  delInspPlan,
  listInspPlan,
  listInspPlanHistory,
  previewInspPlanSchedule,
} from '@/api/mes/production/order/inspection'
import PlanFormDialog from './PlanFormDialog.vue'

const { proxy } = getCurrentInstance()
const { prod_insp_plan_status, prod_insp_target_type } = useDict('prod_insp_plan_status', 'prod_insp_target_type')

const loading = ref(false)
const showSearch = ref(true)
const list = ref<ProdInspPlan[]>([])
const total = ref(0)
const ids = ref<string[]>([])
const multiple = ref(true)

const formRef = ref<InstanceType<typeof PlanFormDialog>>()

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  planCode: undefined,
  planName: undefined,
  planStatus: undefined,
  targetType: undefined,
} as Record<string, any>)

const historyVisible = ref(false)
const historyLoading = ref(false)
const historyList = ref<ProdInspPlanHistory[]>([])
const historyPlan = ref<ProdInspPlan | null>(null)

const previewVisible = ref(false)
const previewLoading = ref(false)
const previewHours = ref(24)
const previewTimes = ref<string[]>([])
const previewPlan = ref<ProdInspPlan | null>(null)

function getList() {
  loading.value = true
  listInspPlan(query)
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
  handleQuery()
}

function handleSelectionChange(selection: ProdInspPlan[]) {
  ids.value = selection.map((item) => item.id!) as string[]
  multiple.value = !selection.length
}

function handleAdd() {
  formRef.value?.open()
}

function handleUpdate(row: ProdInspPlan) {
  formRef.value?.open(row.id)
}

function handleDelete(row?: ProdInspPlan) {
  const targetIds = row?.id ? [row.id] : ids.value
  if (!targetIds.length) {
    proxy.$modal.msgWarning('请先选择要删除的巡检计划')
    return
  }
  proxy.$modal
    .confirm(`是否确认删除选中的 ${targetIds.length} 条巡检计划？启用中的计划需先停用。`)
    .then(() => delInspPlan(targetIds))
    .then(() => {
      proxy.$modal.msgSuccess('删除成功')
      getList()
    })
    .catch(() => {})
}

function handleToggleStatus(row: ProdInspPlan) {
  const enable = row.planStatus !== 'ENABLED'
  const action = enable ? '启用' : '停用'
  const tip = enable
    ? '启用后将立即生成未来 24 小时巡检任务，并由定时任务持续滚动生成。'
    : '停用后不再生成新任务，已生成的任务仍可继续执行。'
  proxy.$modal
    .confirm(`是否确认${action}计划「${row.planName}」？${tip}`)
    .then(() => changeInspPlanStatus(row.id!, enable ? 'ENABLED' : 'DISABLED'))
    .then(() => {
      proxy.$modal.msgSuccess(`${action}成功`)
      getList()
    })
    .catch(() => {})
}

function handleHistory(row: ProdInspPlan) {
  historyPlan.value = row
  historyVisible.value = true
  historyLoading.value = true
  historyList.value = []
  listInspPlanHistory(row.id!)
    .then((res) => {
      historyList.value = res.data || []
    })
    .finally(() => {
      historyLoading.value = false
    })
}

function handlePreview(row: ProdInspPlan) {
  previewPlan.value = row
  previewVisible.value = true
  loadPreview(row.id!)
}

function loadPreview(id: string) {
  previewLoading.value = true
  previewTimes.value = []
  previewInspPlanSchedule(id, previewHours.value)
    .then((res) => {
      previewTimes.value = res.data || []
    })
    .finally(() => {
      previewLoading.value = false
    })
}

function parseJsonArray(text?: string): string[] {
  if (!text) return []
  try {
    const value = JSON.parse(text)
    return Array.isArray(value) ? value.map((item) => String(item)) : []
  } catch (e) {
    return []
  }
}

const unitLabels: Record<string, string> = { MINUTE: '分钟', HOUR: '小时', DAY: '天' }
const shiftLabels: Record<string, string> = { EARLY: '早班', MIDDLE: '中班', NIGHT: '晚班' }

/** 时间规则摘要 */
function formatRule(row: ProdInspPlan): string {
  if (row.ruleType === 'INTERVAL') {
    return `每 ${row.intervalValue ?? '-'} ${unitLabels[row.intervalUnit || 'HOUR'] || row.intervalUnit || ''}`
  }
  if (row.ruleType === 'FIXED_TIME') {
    const times = parseJsonArray(row.fixedTimes)
    return times.length ? `每日 ${times.join('、')}` : '每日（未配置时间点）'
  }
  if (row.ruleType === 'SHIFT') {
    const shifts = parseJsonArray(row.shiftCodes)
    return shifts.length ? `班次 ${shifts.map((code) => shiftLabels[code] || code).join('、')}` : '班次（未配置）'
  }
  return '-'
}

const changeTypeLabels: Record<string, string> = {
  CREATE: '新建',
  UPDATE: '编辑',
  ENABLE: '启用',
  DISABLE: '停用',
}

const changeTypeTagTypes: Record<string, string> = {
  CREATE: 'primary',
  UPDATE: 'warning',
  ENABLE: 'success',
  DISABLE: 'info',
}

getList()
</script>

<template>
  <div class="app-container">
    <el-form :model="query" ref="queryRef" :inline="true" v-show="showSearch" label-width="80px">
      <el-form-item label="计划编号" prop="planCode">
        <el-input v-model="query.planCode" placeholder="请输入计划编号" clearable style="width: 180px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="计划名称" prop="planName">
        <el-input v-model="query.planName" placeholder="请输入计划名称" clearable style="width: 180px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="对象类型" prop="targetType">
        <el-select v-model="query.targetType" placeholder="全部" clearable style="width: 130px">
          <el-option v-for="item in prod_insp_target_type" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="状态" prop="planStatus">
        <el-select v-model="query.planStatus" placeholder="全部状态" clearable style="width: 130px">
          <el-option v-for="item in prod_insp_plan_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Plus" @click="handleAdd" v-hasPermi="['production:inspPlan:add']">新建计划</el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button
          type="danger"
          plain
          icon="Delete"
          :disabled="multiple"
          @click="handleDelete()"
          v-hasPermi="['production:inspPlan:remove']"
        >
          删除
        </el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList"></right-toolbar>
    </el-row>

    <el-table v-loading="loading" :data="list" border @selection-change="handleSelectionChange">
      <el-table-column type="selection" width="50" align="center" />
      <el-table-column label="计划编号" prop="planCode" width="180" />
      <el-table-column label="计划名称" prop="planName" min-width="160" show-overflow-tooltip />
      <el-table-column label="对象类型" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="prod_insp_target_type" :value="scope.row.targetType" />
        </template>
      </el-table-column>
      <el-table-column label="巡检对象" min-width="170" show-overflow-tooltip>
        <template #default="scope">{{ scope.row.targetCode }}｜{{ scope.row.targetName }}</template>
      </el-table-column>
      <el-table-column label="检验标准" prop="baselineName" min-width="150" show-overflow-tooltip />
      <el-table-column label="时间规则" min-width="170" show-overflow-tooltip>
        <template #default="scope">{{ formatRule(scope.row) }}</template>
      </el-table-column>
      <el-table-column label="状态" width="90" align="center">
        <template #default="scope">
          <dict-tag :options="prod_insp_plan_status" :value="scope.row.planStatus" />
        </template>
      </el-table-column>
      <el-table-column label="负责人" prop="ownerName" width="100" align="center" />
      <el-table-column label="下次执行" prop="nextScheduledAt" width="160" align="center">
        <template #default="scope">{{ scope.row.nextScheduledAt || '-' }}</template>
      </el-table-column>
      <el-table-column label="操作" align="center" width="320" fixed="right" class-name="small-padding fixed-width">
        <template #default="scope">
          <el-button link type="primary" icon="Edit" @click="handleUpdate(scope.row)" v-hasPermi="['production:inspPlan:edit']">编辑</el-button>
          <el-button
            link
            :type="scope.row.planStatus === 'ENABLED' ? 'warning' : 'success'"
            :icon="scope.row.planStatus === 'ENABLED' ? 'VideoPause' : 'VideoPlay'"
            @click="handleToggleStatus(scope.row)"
            v-hasPermi="['production:inspPlan:enable']"
          >
            {{ scope.row.planStatus === 'ENABLED' ? '停用' : '启用' }}
          </el-button>
          <el-button link type="primary" icon="Clock" @click="handlePreview(scope.row)">排程预览</el-button>
          <el-button link type="primary" icon="History" @click="handleHistory(scope.row)">历史</el-button>
          <el-button
            link
            type="danger"
            icon="Delete"
            :disabled="scope.row.planStatus === 'ENABLED'"
            @click="handleDelete(scope.row)"
            v-hasPermi="['production:inspPlan:remove']"
          >
            删除
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination v-show="total > 0" :total="total" v-model:page="query.pageNum" v-model:limit="query.pageSize" @pagination="getList" />

    <plan-form-dialog ref="formRef" @success="getList" />

    <el-dialog :title="`排程预览 - ${previewPlan?.planName || ''}`" v-model="previewVisible" width="520px" append-to-body>
      <el-radio-group v-model="previewHours" size="small" class="mb8" @change="previewPlan && loadPreview(previewPlan.id!)">
        <el-radio-button :label="24">24 小时</el-radio-button>
        <el-radio-button :label="72">3 天</el-radio-button>
        <el-radio-button :label="168">7 天</el-radio-button>
      </el-radio-group>
      <div v-loading="previewLoading" class="preview-body">
        <el-empty v-if="!previewTimes.length" description="窗口内没有待执行时间点" />
        <el-tag v-for="time in previewTimes" :key="time" class="preview-tag">{{ time }}</el-tag>
      </div>
      <template #footer>
        <el-button type="primary" @click="previewVisible = false">知道了</el-button>
      </template>
    </el-dialog>

    <el-dialog :title="`变更历史 - ${historyPlan?.planName || ''}`" v-model="historyVisible" width="760px" append-to-body>
      <el-table v-loading="historyLoading" :data="historyList" border>
        <el-table-column type="expand">
          <template #default="scope">
            <pre class="snapshot-json">{{ scope.row.snapshotJson }}</pre>
          </template>
        </el-table-column>
        <el-table-column label="版本" prop="versionNo" width="70" align="center" />
        <el-table-column label="动作" width="90" align="center">
          <template #default="scope">
            <el-tag :type="changeTypeTagTypes[scope.row.changeType] || 'info'">
              {{ changeTypeLabels[scope.row.changeType] || scope.row.changeType }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作人" prop="operatorBy" width="120" align="center" />
        <el-table-column label="操作时间" prop="gmtCreate" width="170" align="center" />
      </el-table>
      <template #footer>
        <el-button type="primary" @click="historyVisible = false">关 闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.preview-body {
  min-height: 120px;
}

.preview-tag {
  margin: 0 8px 8px 0;
}

.snapshot-json {
  margin: 0;
  padding: 8px 12px;
  background: var(--el-fill-color-light);
  border-radius: 4px;
  font-size: 12px;
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
