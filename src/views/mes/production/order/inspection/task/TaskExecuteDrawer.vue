<script setup lang="ts" name="ProdInspTaskExecuteDrawer">
/**
 * 巡检任务现场执行抽屉
 *
 * - 明细在任务生成时已按检验标准快照展开，现场只回填实测事实
 * - 单项判定由服务端按上下限/定性结果重算，前端仅做即时预览
 * - 暂存不动生命周期；提交拦截必检未检与不合格未描述，不合格联动生成 NCR
 * - 已完成/已取消任务只读展示
 */
import type { ProdInspTaskDetailVO, ProdInspTaskItem, ProdInspTaskSubmitDTO } from '@/types/api/mes/production/order/inspection'
import { getInspTask, saveInspTaskDraft, submitInspTask } from '@/api/mes/production/order/inspection'

const { proxy } = getCurrentInstance()
const { prod_insp_task_status, prod_insp_biz_result, prod_insp_qualitative_val, prod_insp_item_result, qms_defect_level } =
  useDict('prod_insp_task_status', 'prod_insp_biz_result', 'prod_insp_qualitative_val', 'prod_insp_item_result', 'qms_defect_level')

const emit = defineEmits<{ (e: 'success'): void }>()

const visible = ref(false)
const loading = ref(false)
const submitting = ref(false)
const taskId = ref<string>()
const detail = ref<ProdInspTaskDetailVO>({})
const rows = ref<ProdInspTaskItem[]>([])
const execRemark = ref<string>()
const defectLevel = ref('MAJOR')
const defectSummary = ref<string>()

const task = computed(() => detail.value.task || {})
const readonly = computed(() => {
  const status = task.value.taskStatus
  return status === 'COMPLETED' || status === 'CANCELLED'
})

function open(id: string) {
  taskId.value = id
  visible.value = true
  loadDetail()
}

function loadDetail() {
  if (!taskId.value) return
  loading.value = true
  getInspTask(taskId.value)
    .then((res) => {
      detail.value = res.data || {}
      rows.value = (res.data?.items || []).map((item) => ({ ...item }))
      execRemark.value = res.data?.task?.execRemark
      defectLevel.value = 'MAJOR'
      defectSummary.value = undefined
    })
    .finally(() => {
      loading.value = false
    })
}

/** 前端预览判定：与服务端口径一致（定量比上下限，定性 ABNORMAL=FAIL） */
function previewResult(item: ProdInspTaskItem): string {
  if (item.valueType === 'NUMERIC') {
    if (item.measuredVal === undefined || item.measuredVal === null) return 'UNCHECKED'
    if (item.upperLimit !== undefined && item.upperLimit !== null && Number(item.measuredVal) > Number(item.upperLimit)) return 'FAIL'
    if (item.lowerLimit !== undefined && item.lowerLimit !== null && Number(item.measuredVal) < Number(item.lowerLimit)) return 'FAIL'
    return 'PASS'
  }
  if (!item.qualitativeVal) return 'UNCHECKED'
  if (item.qualitativeVal === 'ABNORMAL') return 'FAIL'
  return item.qualitativeVal === 'NORMAL' || item.qualitativeVal === 'NA' ? 'PASS' : 'UNCHECKED'
}

const hasFail = computed(() => rows.value.some((item: ProdInspTaskItem) => previewResult(item) === 'FAIL'))

/** 标准区间展示 */
function formatStandard(item: ProdInspTaskItem): string {
  if (item.valueType === 'NUMERIC') {
    const lower = item.lowerLimit ?? '-∞'
    const upper = item.upperLimit ?? '+∞'
    return `${lower} ~ ${upper} ${item.unit || ''}`
  }
  return item.standardVal !== undefined && item.standardVal !== null ? String(item.standardVal) : '-'
}

function buildPayload(): ProdInspTaskSubmitDTO {
  return {
    items: rows.value.map((item: ProdInspTaskItem) => ({
      taskItemId: item.id,
      measuredVal: item.valueType === 'NUMERIC' ? item.measuredVal : undefined,
      qualitativeVal: item.valueType === 'NUMERIC' ? undefined : item.qualitativeVal,
      defectDesc: item.defectDesc,
      attachmentUrls: item.attachmentUrls,
    })),
    execRemark: execRemark.value,
    defectLevel: hasFail.value ? defectLevel.value : undefined,
    defectSummary: hasFail.value ? defectSummary.value : undefined,
  }
}

function handleDraft() {
  if (!taskId.value) return
  submitting.value = true
  saveInspTaskDraft(taskId.value, buildPayload())
    .then(() => {
      proxy.$modal.msgSuccess('暂存成功')
      emit('success')
      loadDetail()
    })
    .finally(() => {
      submitting.value = false
    })
}

function handleSubmit() {
  if (!taskId.value) return
  const unchecked = rows.value.filter((item: ProdInspTaskItem) => item.isMandatory === '1' && previewResult(item) === 'UNCHECKED')
  if (unchecked.length) {
    proxy.$modal.msgError(`必检项未填写：${unchecked.map((item: ProdInspTaskItem) => item.itemName).join('、')}`)
    return
  }
  const missingDesc = rows.value.filter((item: ProdInspTaskItem) => previewResult(item) === 'FAIL' && !item.defectDesc)
  if (missingDesc.length) {
    proxy.$modal.msgError(`不合格项必须填写异常描述：${missingDesc.map((item: ProdInspTaskItem) => item.itemName).join('、')}`)
    return
  }
  const tip = hasFail.value
    ? '存在不合格项，提交后将自动生成不合格品单（NCR）并关闭任务，是否继续？'
    : '提交后任务将关闭且不可修改，是否继续？'
  proxy.$modal
    .confirm(tip)
    .then(() => {
      submitting.value = true
      return submitInspTask(taskId.value!, buildPayload())
    })
    .then(() => {
      proxy.$modal.msgSuccess('提交成功')
      visible.value = false
      emit('success')
    })
    .catch(() => {})
    .finally(() => {
      submitting.value = false
    })
}

defineExpose({ open })
</script>

<template>
  <el-drawer :title="`巡检执行 - ${task.taskNo || ''}`" v-model="visible" size="72%" destroy-on-close>
    <div v-loading="loading">
      <el-descriptions :column="3" border size="small" class="mb16">
        <el-descriptions-item label="任务编号">{{ task.taskNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="来源计划">{{ task.planCode }}｜{{ task.planName }}</el-descriptions-item>
        <el-descriptions-item label="任务状态">
          <dict-tag :options="prod_insp_task_status" :value="task.taskStatus" />
          <el-tag v-if="task.isOverdue === '1'" type="danger" class="ml8">已逾期</el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="生产工单">{{ task.prodOrderNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="产品">{{ task.materialCode }}｜{{ task.materialName }}</el-descriptions-item>
        <el-descriptions-item label="检验标准">{{ detail.baselineName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="计划执行时间">{{ task.scheduledAt || '-' }}</el-descriptions-item>
        <el-descriptions-item label="最晚完成时间">{{ task.deadlineAt || '-' }}</el-descriptions-item>
        <el-descriptions-item label="执行人">{{ task.inspectorName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="业务结论">
          <dict-tag :options="prod_insp_biz_result" :value="task.bizResult" />
        </el-descriptions-item>
        <el-descriptions-item label="关联NCR">
          <span v-if="task.qcNcrNo" class="ncr-no">{{ task.qcNcrNo }}</span>
          <span v-else>-</span>
        </el-descriptions-item>
        <el-descriptions-item label="完成时间">{{ task.completedAt || '-' }}</el-descriptions-item>
      </el-descriptions>

      <el-table :data="rows" border size="small">
        <el-table-column label="检验项目" min-width="170">
          <template #default="scope">
            <div>{{ scope.row.itemCode }} {{ scope.row.itemName }}</div>
            <el-tag v-if="scope.row.isMandatory === '1'" size="small" type="warning">必检</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="标准范围" min-width="150" align="center">
          <template #default="scope">{{ formatStandard(scope.row) }}</template>
        </el-table-column>
        <el-table-column label="检测方法" prop="inspectionMethod" min-width="140" show-overflow-tooltip />
        <el-table-column label="实测值" min-width="150" align="center">
          <template #default="scope">
            <el-input-number
              v-if="scope.row.valueType === 'NUMERIC'"
              v-model="scope.row.measuredVal"
              :precision="3"
              :controls="false"
              size="small"
              :disabled="readonly"
              placeholder="实测数值"
              style="width: 100%"
            />
            <el-select v-else v-model="scope.row.qualitativeVal" size="small" :disabled="readonly" placeholder="选择结果" style="width: 100%">
              <el-option v-for="item in prod_insp_qualitative_val" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </template>
        </el-table-column>
        <el-table-column label="判定" width="90" align="center">
          <template #default="scope">
            <dict-tag :options="prod_insp_item_result" :value="readonly ? scope.row.itemResult : previewResult(scope.row)" />
          </template>
        </el-table-column>
        <el-table-column label="异常描述" min-width="180">
          <template #default="scope">
            <el-input
              v-model="scope.row.defectDesc"
              size="small"
              maxlength="500"
              :disabled="readonly"
              :placeholder="previewResult(scope.row) === 'FAIL' ? '不合格必填' : '选填'"
            />
          </template>
        </el-table-column>
        <el-table-column label="现场照片URL" min-width="150">
          <template #default="scope">
            <el-input v-model="scope.row.attachmentUrls" size="small" :disabled="readonly" placeholder="逗号分隔，选填" />
          </template>
        </el-table-column>
      </el-table>

      <el-form label-width="90px" class="mt16">
        <el-form-item label="现场备注">
          <el-input v-model="execRemark" type="textarea" :rows="2" maxlength="500" show-word-limit :disabled="readonly" placeholder="现场执行情况/异常总述" />
        </el-form-item>
        <el-form-item v-if="hasFail && !readonly" label="缺陷等级">
          <el-select v-model="defectLevel" style="width: 180px">
            <el-option v-for="item in qms_defect_level" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item v-if="hasFail && !readonly" label="不合格描述">
          <el-input v-model="defectSummary" type="textarea" :rows="2" maxlength="500" show-word-limit placeholder="空则按不合格项自动汇总" />
        </el-form-item>
      </el-form>
    </div>

    <template #footer>
      <el-button @click="visible = false">关 闭</el-button>
      <template v-if="!readonly">
        <el-button :loading="submitting" @click="handleDraft">暂 存</el-button>
        <el-button type="primary" :loading="submitting" @click="handleSubmit">提 交</el-button>
      </template>
    </template>
  </el-drawer>
</template>

<style scoped>
.mb16 {
  margin-bottom: 16px;
}

.mt16 {
  margin-top: 16px;
}

.ml8 {
  margin-left: 8px;
}

.ncr-no {
  font-family: var(--el-font-family-mono, monospace);
}
</style>
