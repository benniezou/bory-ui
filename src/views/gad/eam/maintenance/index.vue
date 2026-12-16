<script setup lang="ts" name="EamMaintenance">
/**
 * 设备保养任务
 *
 * - 状态机：SCHEDULED（计划中）→ EXECUTING（执行中）→ COMPLETED（已完工）
 *   开始执行时设备置「保养中」，完工后按资产保管人恢复在用/闲置；同设备任务串行（服务端校验）
 * - 逾期为服务端瞬态字段（未完工且计划日期早于今天，当天不算），列表用 danger 标签提示
 * - 保养级别走 erp_eam_maintenance_level 字典；状态字典在 sql/ 无种子，按 DDL 枚举使用静态选项
 * - 编辑仅限未完工任务且后端白名单只接受 级别/计划日期/执行人/作业清单/备注，设备与标准工时创建后不可改
 * - 删除仅限计划中任务（服务端同样校验）
 * - 查询计划日期区间参数为 beginPlanDate/endPlanDate（与后端实体字段对齐，不用 params.beginTime/endTime 惯例）
 */
import { checkPermi } from '@/utils/permission'
import type { Equipment } from '@/types/api/gad/eam/equipment/equipment'
import type { MaintenanceCompleteForm, MaintenanceQuery, MaintenanceTask } from '@/types/api/gad/eam/maintenance/maintenance'
import { listEquipment } from '@/api/gad/eam/equipment/equipment'
import {
  addMaintenance,
  completeMaintenance,
  delMaintenance,
  listMaintenance,
  startMaintenance,
  updateMaintenance,
} from '@/api/gad/eam/maintenance/maintenance'

const { proxy } = getCurrentInstance() as any
const { erp_eam_maintenance_level } = useDict('erp_eam_maintenance_level')

const statusOptions = [
  { label: '计划中', value: 'SCHEDULED', elTagType: 'info' },
  { label: '执行中', value: 'EXECUTING', elTagType: 'warning' },
  { label: '已完工', value: 'COMPLETED', elTagType: 'success' },
]

const loading = ref(false)
const showSearch = ref(true)
const list = ref<MaintenanceTask[]>([])
const total = ref(0)
const dateRange = ref<string[]>([])

const query = reactive<MaintenanceQuery>({
  pageNum: 1,
  pageSize: 10,
  taskNo: undefined,
  equipId: undefined,
  level: undefined,
  status: undefined,
  beginPlanDate: undefined,
  endPlanDate: undefined,
})

/**
 * 设备远程搜索（查询栏与新建表单各一份实例，选项互不干扰）
 * 选中行快照：远程搜索在再次展开下拉时会重置选项集，提交/回显不能依赖 options 反查
 */
function useEquipSearch() {
  const options = ref<Equipment[]>([])
  const equipLoading = ref(false)
  const selected = ref<Equipment>()
  let seq = 0

  function search(keyword: string) {
    const cur = ++seq
    equipLoading.value = true
    listEquipment({ equipCode: keyword?.trim() || undefined, pageSize: 50 })
      .then((res) => {
        if (cur !== seq) return
        options.value = res.rows || []
      })
      .finally(() => {
        if (cur === seq) equipLoading.value = false
      })
  }

  function onChange(id?: string) {
    selected.value = id ? options.value.find((item: Equipment) => item.id === id) : undefined
  }

  /** 选项渲染列表：搜索重置结果集后，仍保留当前选中设备用于回显 label */
  const displayOptions = computed(() => {
    if (!selected.value || options.value.some((item: Equipment) => item.id === selected.value!.id)) {
      return options.value
    }
    return [selected.value, ...options.value]
  })

  function reset() {
    selected.value = undefined
  }

  return { displayOptions, equipLoading, selected, search, onChange, reset }
}

const queryEquip = useEquipSearch()
const formEquip = useEquipSearch()

function statusLabel(status?: string): string {
  return statusOptions.find((item) => item.value === status)?.label || status || '-'
}

function statusTagType(status?: string): 'success' | 'warning' | 'info' {
  const found = statusOptions.find((item) => item.value === status)
  return (found?.elTagType as 'success' | 'warning' | 'info') || 'info'
}

/** 时间展示归一化：兼容 ISO 形态（T...含毫秒），空值显示 '-' */
function formatTime(value?: string): string {
  if (!value) return '-'
  return String(value).replace('T', ' ').replace(/\.\d+$/, '')
}

function hoursText(value?: number): string {
  return value == null ? '-' : Number(value).toFixed(2)
}

function getList() {
  loading.value = true
  query.beginPlanDate = dateRange.value?.[0] || undefined
  query.endPlanDate = dateRange.value?.[1] || undefined
  listMaintenance({ ...query })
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
  queryEquip.reset()
  proxy?.resetForm('queryRef')
  handleQuery()
}

// ===== 新建/编辑弹窗 =====
const formVisible = ref(false)
const formSubmitting = ref(false)
const formRef = ref()
const formMode = ref<'add' | 'edit'>('add')
/** 编辑态设备只读展示（后端 update 不处理 equipId，设备创建后不可更换） */
const editEquipLabel = ref('')

const form = reactive({
  id: undefined as string | undefined,
  equipId: undefined as string | undefined,
  level: undefined as string | undefined,
  planDate: undefined as string | undefined,
  executor: '',
  workHours: undefined as number | undefined,
  checklistSummary: '',
})

const rules = {
  equipId: [{ required: true, message: '请选择设备', trigger: 'change' }],
  level: [{ required: true, message: '请选择保养级别', trigger: 'change' }],
  planDate: [{ required: true, message: '请选择计划日期', trigger: 'change' }],
}

function handleAdd() {
  formMode.value = 'add'
  Object.assign(form, {
    id: undefined,
    equipId: undefined,
    level: undefined,
    planDate: undefined,
    executor: '',
    workHours: undefined,
    checklistSummary: '',
  })
  formEquip.reset()
  formVisible.value = true
  formEquip.search('')
  nextTick(() => formRef.value?.clearValidate())
}

function handleEdit(row: MaintenanceTask) {
  if (!checkPermi(['eam:maintenance:edit'])) return
  formMode.value = 'edit'
  editEquipLabel.value = [row.equipCode, row.equipName].filter(Boolean).join(' - ') || '-'
  Object.assign(form, {
    id: row.id,
    equipId: row.equipId,
    level: row.level,
    planDate: row.planDate,
    executor: row.executor || '',
    workHours: row.workHours,
    checklistSummary: row.checklistSummary || '',
  })
  formEquip.reset()
  formVisible.value = true
  nextTick(() => formRef.value?.clearValidate())
}

function submitForm() {
  formRef.value
    .validate()
    .catch(() => false)
    .then((valid: boolean) => {
      if (!valid) return
      formSubmitting.value = true
      const isEdit = formMode.value === 'edit'
      const payload: MaintenanceTask = {
        level: form.level,
        planDate: form.planDate,
        // 编辑态空串代表"显式清空"（undefined 会被 JSON 丢弃，后端 NOT_NULL 策略不会写列）
        executor: isEdit ? form.executor.trim() : form.executor?.trim() || undefined,
        checklistSummary: isEdit ? form.checklistSummary.trim() : form.checklistSummary?.trim() || undefined,
      }
      const request =
        formMode.value === 'add'
          ? addMaintenance({ ...payload, equipId: form.equipId, workHours: form.workHours })
          : updateMaintenance({ ...payload, id: form.id })
      request
        .then(() => {
          proxy?.$modal.msgSuccess(formMode.value === 'add' ? '新建保养任务成功' : '修改保养任务成功')
          formVisible.value = false
          getList()
        })
        .finally(() => {
          formSubmitting.value = false
        })
    })
}

// ===== 完工弹窗 =====
const completeVisible = ref(false)
const completeSubmitting = ref(false)
const completeTarget = ref<MaintenanceTask>({})
const completeForm = reactive({
  actualFinishTime: undefined as string | undefined,
  workHours: undefined as number | undefined,
  remark: '',
})

function handleComplete(row: MaintenanceTask) {
  completeTarget.value = row
  Object.assign(completeForm, {
    actualFinishTime: undefined,
    workHours: row.workHours,
    remark: '',
  })
  completeVisible.value = true
}

function submitComplete() {
  completeSubmitting.value = true
  const data: MaintenanceCompleteForm = {
    actualFinishTime: completeForm.actualFinishTime || undefined,
    workHours: completeForm.workHours,
    remark: completeForm.remark?.trim() || undefined,
  }
  completeMaintenance(completeTarget.value.id!, data)
    .then(() => {
      proxy?.$modal.msgSuccess('保养任务已完工，设备状态已恢复')
      completeVisible.value = false
      getList()
    })
    .finally(() => {
      completeSubmitting.value = false
    })
}

// ===== 开始执行 / 删除 =====
function handleStart(row: MaintenanceTask) {
  proxy?.$modal
    .confirm(`是否开始执行保养任务「${row.taskNo}」？开始后设备将置为保养中。`)
    .then(() => startMaintenance(row.id!))
    .then(() => {
      proxy?.$modal.msgSuccess('已开始执行保养')
      getList()
    })
    .catch(() => {})
}

function handleDelete(row: MaintenanceTask) {
  proxy?.$modal
    .confirm(`是否删除计划中的保养任务「${row.taskNo}」？`)
    .then(() => delMaintenance(row.id!))
    .then(() => {
      proxy?.$modal.msgSuccess('已删除保养任务')
      getList()
    })
    .catch(() => {})
}

getList()
</script>

<template>
  <div class="app-container">
    <el-form ref="queryRef" v-show="showSearch" :model="query" inline>
      <el-form-item label="任务号" prop="taskNo">
        <el-input v-model="query.taskNo" placeholder="请输入任务号" clearable style="width: 180px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="设备" prop="equipId">
        <el-select
          v-model="query.equipId"
          filterable
          remote
          clearable
          :remote-method="queryEquip.search"
          :loading="queryEquip.equipLoading.value"
          placeholder="按设备编码搜索"
          style="width: 220px"
          @change="queryEquip.onChange"
        >
          <el-option
            v-for="item in queryEquip.displayOptions.value"
            :key="item.id!"
            :label="`${item.equipCode} - ${item.assetName}`"
            :value="item.id!"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="级别" prop="level">
        <el-select v-model="query.level" placeholder="全部" clearable style="width: 130px">
          <el-option v-for="item in erp_eam_maintenance_level" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="状态" prop="status">
        <el-select v-model="query.status" placeholder="全部" clearable style="width: 120px">
          <el-option v-for="item in statusOptions" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="计划日期">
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
        <el-button v-hasPermi="['eam:maintenance:add']" type="primary" plain icon="Plus" @click="handleAdd">新增</el-button>
      </el-col>
      <right-toolbar v-model:show-search="showSearch" @query-table="getList" />
    </el-row>

    <el-table v-loading="loading" :data="list" border>
      <el-table-column label="任务号" prop="taskNo" width="150" />
      <el-table-column label="设备编号" prop="equipCode" width="120" />
      <el-table-column label="设备名称" prop="equipName" min-width="140" show-overflow-tooltip />
      <el-table-column label="级别" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="erp_eam_maintenance_level" :value="scope.row.level" />
        </template>
      </el-table-column>
      <el-table-column label="计划日期" prop="planDate" width="110" align="center" />
      <el-table-column label="执行人" prop="executor" width="90" />
      <el-table-column label="状态" width="140" align="center">
        <template #default="scope">
          <el-tag size="small" :type="statusTagType(scope.row.status)">{{ statusLabel(scope.row.status) }}</el-tag>
          <el-tag v-if="scope.row.overdue" size="small" type="danger" style="margin-left: 4px">逾期</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="工时(h)" width="90" align="right">
        <template #default="scope">{{ hoursText(scope.row.workHours) }}</template>
      </el-table-column>
      <el-table-column label="作业内容" prop="checklistSummary" min-width="180" show-overflow-tooltip />
      <el-table-column label="完工时间" width="165" align="center">
        <template #default="scope">{{ formatTime(scope.row.actualFinishTime) }}</template>
      </el-table-column>
      <el-table-column label="操作" width="200" align="center" fixed="right">
        <template #default="scope">
          <el-button
            v-if="scope.row.status === 'SCHEDULED'"
            v-hasPermi="['eam:maintenance:start']"
            link
            type="primary"
            @click="handleStart(scope.row)"
          >开始执行</el-button>
          <el-button
            v-if="scope.row.status === 'EXECUTING'"
            v-hasPermi="['eam:maintenance:complete']"
            link
            type="success"
            @click="handleComplete(scope.row)"
          >完工</el-button>
          <el-button
            v-if="scope.row.status !== 'COMPLETED'"
            v-hasPermi="['eam:maintenance:edit']"
            link
            type="primary"
            @click="handleEdit(scope.row)"
          >编辑</el-button>
          <el-button
            v-if="scope.row.status === 'SCHEDULED'"
            v-hasPermi="['eam:maintenance:remove']"
            link
            type="danger"
            @click="handleDelete(scope.row)"
          >删除</el-button>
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

    <!-- 新建/编辑弹窗 -->
    <el-dialog
      v-model="formVisible"
      :title="formMode === 'add' ? '新增保养任务' : '编辑保养任务'"
      width="620px"
      append-to-body
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
        <el-form-item label="设备" prop="equipId">
          <el-select
            v-if="formMode === 'add'"
            v-model="form.equipId"
            filterable
            remote
            :remote-method="formEquip.search"
            :loading="formEquip.equipLoading.value"
            placeholder="按设备编码搜索"
            style="width: 100%"
            @change="formEquip.onChange"
          >
            <el-option
              v-for="item in formEquip.displayOptions.value"
              :key="item.id!"
              :label="`${item.equipCode} - ${item.assetName} - ${item.workshop || ''}`"
              :value="item.id!"
            />
          </el-select>
          <el-input v-else :model-value="editEquipLabel" disabled />
        </el-form-item>
        <el-form-item label="保养级别" prop="level">
          <el-select v-model="form.level" placeholder="请选择保养级别" style="width: 100%">
            <el-option v-for="item in erp_eam_maintenance_level" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="计划日期" prop="planDate">
          <el-date-picker v-model="form.planDate" type="date" value-format="YYYY-MM-DD" placeholder="请选择计划日期" style="width: 100%" />
        </el-form-item>
        <el-form-item label="执行人" prop="executor">
          <el-input v-model="form.executor" placeholder="可选" maxlength="64" />
        </el-form-item>
        <el-form-item label="标准工时" prop="workHours">
          <el-input-number
            v-model="form.workHours"
            :min="0"
            :max="9999.99"
            :precision="2"
            :controls="false"
            :disabled="formMode === 'edit'"
            placeholder="单位：小时"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="作业清单" prop="checklistSummary">
          <el-input v-model="form.checklistSummary" type="textarea" :rows="4" maxlength="1000" placeholder="保养作业标准与项目清单" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="formVisible = false">取消</el-button>
        <el-button type="primary" :loading="formSubmitting" @click="submitForm">确定</el-button>
      </template>
    </el-dialog>

    <!-- 完工弹窗 -->
    <el-dialog v-model="completeVisible" title="保养完工" width="560px" append-to-body>
      <el-descriptions :column="1" size="small" border class="summary">
        <el-descriptions-item label="任务号">{{ completeTarget.taskNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="设备">{{ completeTarget.equipCode }} {{ completeTarget.equipName }}</el-descriptions-item>
        <el-descriptions-item label="计划日期">{{ completeTarget.planDate || '-' }}</el-descriptions-item>
      </el-descriptions>
      <el-form :model="completeForm" label-width="100px">
        <el-form-item label="实际完工时间">
          <el-date-picker
            v-model="completeForm.actualFinishTime"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="不填则取当前时间"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="实际工时">
          <el-input-number
            v-model="completeForm.workHours"
            :min="0"
            :max="9999.99"
            :precision="2"
            :controls="false"
            placeholder="单位：小时，不填保留原工时"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="completeForm.remark" type="textarea" :rows="3" maxlength="500" placeholder="可选" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="completeVisible = false">取消</el-button>
        <el-button type="primary" :loading="completeSubmitting" @click="submitComplete">确认完工</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.summary {
  margin-bottom: 14px;
}
</style>
