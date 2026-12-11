<script setup lang="ts" name="QmsInspectionTask">
/**
 * 检验任务
 *
 * - 任务创建时按适用范围匹配已发布检验方案，快照检验项目与抽样参数
 * - 开始检验自动创建执行单（同任务复检为新一轮 attemptNo）
 */
import type { QmsInspectionTask, QmsTaskCreateDTO, QmsTaskDetail, QmsTaskQueryParams } from '@/types/api/qms'
import { addTask, assignTask, cancelTask, getTask, listTask } from '@/api/qms/task'
import { startOrder } from '@/api/qms/order'
import { listMaterialOptions } from '@/api/material/info'
import type { MaterialOption } from '@/types/api/material/info'
import { listUser } from '@/api/system/user'
import type { SysUser } from '@/types/api/system/user'

const router = useRouter()
const route = useRoute()
const { proxy } = getCurrentInstance()
const {
  qms_inspection_type,
  qms_task_status,
  qms_priority,
  qms_source_type,
  qms_judgement_type,
  qms_order_status,
  qms_overall_result
} = useDict(
  'qms_inspection_type',
  'qms_task_status',
  'qms_priority',
  'qms_source_type',
  'qms_judgement_type',
  'qms_order_status',
  'qms_overall_result'
)

const list = ref<QmsInspectionTask[]>([])
const loading = ref(false)
const total = ref(0)
const showSearch = ref(true)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  taskNo: undefined,
  inspectionType: undefined,
  taskStatus: undefined,
  materialCodeSnapshot: undefined,
  batchNo: undefined,
  priority: undefined
} as QmsTaskQueryParams)

/* ---------- 新建任务 ---------- */
const createVisible = ref(false)
const createForm = reactive<QmsTaskCreateDTO>({
  inspectionType: 'IQC',
  sourceType: 'MANUAL',
  lotQty: 1,
  autoHoldOnFail: true
})
const createRules = {
  inspectionType: [{ required: true, message: '请选择检验类型', trigger: 'change' }],
  materialId: [{ required: true, message: '请选择物料', trigger: 'change' }],
  lotQty: [{ required: true, message: '请输入批量', trigger: 'blur' }]
}

const materialOptions = ref<MaterialOption[]>([])
const materialLoading = ref(false)
function searchMaterials(keyword: string) {
  materialLoading.value = true
  listMaterialOptions({ materialCode: keyword || undefined })
    .then((res) => {
      materialOptions.value = res.data || []
    })
    .finally(() => {
      materialLoading.value = false
    })
}
function onMaterialChange(id: string | undefined) {
  const material = materialOptions.value.find((m: MaterialOption) => m.id === id)
  createForm.materialCodeSnapshot = material?.materialCode
  createForm.materialNameSnapshot = material?.materialName
}

function openCreate() {
  Object.assign(createForm, {
    inspectionType: 'IQC',
    sourceType: 'MANUAL',
    sourceId: undefined,
    sourceNoSnapshot: undefined,
    materialId: undefined,
    materialCodeSnapshot: undefined,
    materialNameSnapshot: undefined,
    batchNo: undefined,
    lotQty: 1,
    planId: undefined,
    priority: 'NORMAL',
    plannedAt: undefined,
    dueAt: undefined,
    autoHoldOnFail: true
  })
  createVisible.value = true
  if (materialOptions.value.length === 0) {
    searchMaterials('')
  }
}

const createRef = ref()
function submitCreate() {
  createRef.value.validate((valid: boolean) => {
    if (!valid) return
    addTask(createForm).then(() => {
      proxy.$modal.msgSuccess('任务已创建')
      createVisible.value = false
      getList()
    })
  })
}

/* ---------- 详情抽屉 ---------- */
const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<QmsTaskDetail>()

function openDetail(row: QmsInspectionTask) {
  detailVisible.value = true
  detailLoading.value = true
  getTask(row.id!).then((res) => {
    detail.value = res.data
    detailLoading.value = false
  }).catch(() => {
    detailLoading.value = false
  })
}

/* ---------- 开始检验 ---------- */
function handleStart(row: QmsInspectionTask) {
  startOrder(row.id!).then((res) => {
    proxy.$modal.msgSuccess('已创建检验执行单')
    detailVisible.value = false
    getList()
    router.push({ path: '/qms/inspection/order', query: { orderId: String(res.data) } })
  })
}

function startFromDetail() {
  if (detail.value?.task.id) handleStart(detail.value.task)
}

/* ---------- 指派 ---------- */
const assignVisible = ref(false)
const assignForm = reactive({ task: undefined as QmsInspectionTask | undefined, assigneeId: undefined as string | undefined })
const userOptions = ref<SysUser[]>([])

function openAssign(row: QmsInspectionTask) {
  assignForm.task = row
  assignForm.assigneeId = row.assignedTo
  assignVisible.value = true
  if (userOptions.value.length === 0) {
    listUser({ pageNum: 1, pageSize: 500, status: '0' }).then((res) => {
      userOptions.value = res.rows
    })
  }
}

function submitAssign() {
  if (!assignForm.assigneeId) {
    proxy.$modal.msgWarning('请选择检验员')
    return
  }
  assignTask(assignForm.task!.id!, assignForm.assigneeId).then(() => {
    proxy.$modal.msgSuccess('已指派')
    assignVisible.value = false
    getList()
  })
}

/* ---------- 取消 ---------- */
function handleCancel(row: QmsInspectionTask) {
  proxy.$prompt('请输入取消原因', '取消检验任务', { inputPattern: /\S+/, inputErrorMessage: '原因不能为空' })
    .then(({ value }: { value: string }) => cancelTask(row.id!, value))
    .then(() => {
      proxy.$modal.msgSuccess('任务已取消')
      getList()
    })
    .catch(() => {})
}

function getList() {
  loading.value = true
  listTask(query)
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

function canStart(row: QmsInspectionTask): boolean {
  return row.taskStatus === 'PENDING' || row.taskStatus === 'ASSIGNED' || row.taskStatus === 'IN_PROGRESS'
}

getList()
if (route.query.taskId) {
  openDetail({ id: String(route.query.taskId) })
}
</script>

<template>
  <div class="app-container">
    <el-form ref="queryRef" :model="query" :inline="true" v-show="showSearch" class="qm-search">
      <el-form-item label="任务号" prop="taskNo">
        <el-input v-model="query.taskNo" placeholder="任务号" clearable style="width: 160px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="检验类型" prop="inspectionType">
        <el-select v-model="query.inspectionType" placeholder="全部" clearable style="width: 120px">
          <el-option v-for="d in qms_inspection_type" :key="d.value" :label="d.label" :value="d.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="状态" prop="taskStatus">
        <el-select v-model="query.taskStatus" placeholder="全部" clearable style="width: 120px">
          <el-option v-for="d in qms_task_status" :key="d.value" :label="d.label" :value="d.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="物料编码" prop="materialCodeSnapshot">
        <el-input v-model="query.materialCodeSnapshot" placeholder="物料编码" clearable style="width: 140px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="批次号" prop="batchNo">
        <el-input v-model="query.batchNo" placeholder="批次号" clearable style="width: 140px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="优先级" prop="priority">
        <el-select v-model="query.priority" placeholder="全部" clearable style="width: 100px">
          <el-option v-for="d in qms_priority" :key="d.value" :label="d.label" :value="d.value" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Plus" v-hasPermi="['qms:task:add']" @click="openCreate">新建任务</el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList" />
    </el-row>

    <el-table v-loading="loading" :data="list" border size="small">
      <el-table-column prop="taskNo" label="任务号" min-width="155" show-overflow-tooltip />
      <el-table-column label="类型" width="80" align="center">
        <template #default="{ row }">
          <dict-tag :options="qms_inspection_type" :value="row.inspectionType" />
        </template>
      </el-table-column>
      <el-table-column label="物料" min-width="170" show-overflow-tooltip>
        <template #default="{ row }">
          <div>{{ row.materialCodeSnapshot || '-' }}</div>
          <div class="qm-sub">{{ row.materialNameSnapshot }}</div>
        </template>
      </el-table-column>
      <el-table-column prop="batchNo" label="批次号" min-width="120" show-overflow-tooltip />
      <el-table-column prop="lotQty" label="批量" width="90" align="right" />
      <el-table-column label="来源" width="110">
        <template #default="{ row }">
          <dict-tag :options="qms_source_type" :value="row.sourceType" />
        </template>
      </el-table-column>
      <el-table-column label="优先级" width="85" align="center">
        <template #default="{ row }">
          <dict-tag :options="qms_priority" :value="row.priority" />
        </template>
      </el-table-column>
      <el-table-column label="状态" width="95" align="center">
        <template #default="{ row }">
          <dict-tag :options="qms_task_status" :value="row.taskStatus" />
        </template>
      </el-table-column>
      <el-table-column prop="dueAt" label="到期时间" width="155" />
      <el-table-column label="操作" width="200" fixed="right" align="center">
        <template #default="{ row }">
          <el-button link type="primary" icon="View" @click="openDetail(row)">详情</el-button>
          <el-button
            v-if="canStart(row)"
            link
            type="success"
            icon="VideoPlay"
            v-hasPermi="['qms:order:start']"
            @click="handleStart(row)"
          >开始检验</el-button>
          <el-dropdown v-if="row.taskStatus !== 'COMPLETED' && row.taskStatus !== 'CANCELLED'" trigger="click" class="qm-more">
            <el-button link type="primary" icon="MoreFilled" />
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item v-hasPermi="['qms:task:assign']" icon="User" @click="openAssign(row)">指派检验员</el-dropdown-item>
                <el-dropdown-item v-hasPermi="['qms:task:cancel']" icon="CircleClose" @click="handleCancel(row)">取消任务</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </template>
      </el-table-column>
    </el-table>

    <pagination v-show="total > 0" v-model:page="query.pageNum" v-model:limit="query.pageSize" :total="total" @pagination="getList" />

    <!-- 新建任务 -->
    <el-dialog v-model="createVisible" title="新建检验任务" width="720px" append-to-body>
      <el-form ref="createRef" :model="createForm" :rules="createRules" label-width="100px">
        <el-row :gutter="16">
          <el-col :span="8">
            <el-form-item label="检验类型" prop="inspectionType">
              <el-select v-model="createForm.inspectionType" style="width: 100%">
                <el-option v-for="d in qms_inspection_type" :key="d.value" :label="d.label" :value="d.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="来源类型">
              <el-select v-model="createForm.sourceType" style="width: 100%">
                <el-option v-for="d in qms_source_type" :key="d.value" :label="d.label" :value="d.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="优先级">
              <el-select v-model="createForm.priority" style="width: 100%">
                <el-option v-for="d in qms_priority" :key="d.value" :label="d.label" :value="d.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="16">
            <el-form-item label="物料" prop="materialId">
              <el-select
                v-model="createForm.materialId"
                filterable
                remote
                clearable
                :remote-method="searchMaterials"
                :loading="materialLoading"
                placeholder="按编码/名称搜索物料"
                style="width: 100%"
                @change="onMaterialChange"
              >
                <el-option
                  v-for="m in materialOptions"
                  :key="m.id"
                  :label="`${m.materialCode || ''} ${m.materialName || ''}`"
                  :value="m.id!"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="批次号">
              <el-input v-model="createForm.batchNo" placeholder="批次号" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="批量" prop="lotQty">
              <el-input-number v-model="createForm.lotQty" :min="0.001" :precision="3" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="计划时间">
              <el-date-picker v-model="createForm.plannedAt" type="datetime" value-format="YYYY-MM-DD HH:mm:ss" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="到期时间">
              <el-date-picker v-model="createForm.dueAt" type="datetime" value-format="YYYY-MM-DD HH:mm:ss" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="不合格自动冻结">
              <el-switch v-model="createForm.autoHoldOnFail" />
              <span class="qm-sub" style="margin-left: 8px">判定 FAIL 时自动生成 NCR 并冻结</span>
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">取 消</el-button>
        <el-button type="primary" @click="submitCreate">创 建</el-button>
      </template>
    </el-dialog>

    <!-- 详情 -->
    <el-drawer v-model="detailVisible" title="检验任务详情" size="62%" append-to-body>
      <div v-loading="detailLoading">
        <template v-if="detail">
          <el-descriptions :column="3" border size="small">
            <el-descriptions-item label="任务号">{{ detail.task.taskNo }}</el-descriptions-item>
            <el-descriptions-item label="检验类型">
              <dict-tag :options="qms_inspection_type" :value="detail.task.inspectionType" />
            </el-descriptions-item>
            <el-descriptions-item label="状态">
              <dict-tag :options="qms_task_status" :value="detail.task.taskStatus" />
            </el-descriptions-item>
            <el-descriptions-item label="物料">{{ detail.task.materialCodeSnapshot }} {{ detail.task.materialNameSnapshot }}</el-descriptions-item>
            <el-descriptions-item label="批次">{{ detail.task.batchNo || '-' }}</el-descriptions-item>
            <el-descriptions-item label="批量">{{ detail.task.lotQty }}</el-descriptions-item>
            <el-descriptions-item label="计划时间">{{ detail.task.plannedAt || '-' }}</el-descriptions-item>
            <el-descriptions-item label="到期时间">{{ detail.task.dueAt || '-' }}</el-descriptions-item>
            <el-descriptions-item label="指派">{{ detail.task.assignedTo || '未指派' }}</el-descriptions-item>
          </el-descriptions>

          <div class="qm-section-title">检验项目快照（{{ detail.items.length }}）</div>
          <el-table :data="detail.items" border size="small" max-height="320">
            <el-table-column prop="sortNo" label="序" width="50" align="center" />
            <el-table-column prop="itemCodeSnapshot" label="项目编码" width="120" />
            <el-table-column prop="itemNameSnapshot" label="项目名称" min-width="140" />
            <el-table-column label="判定" width="90">
              <template #default="{ row }">
                <dict-tag :options="qms_judgement_type" :value="row.judgementType" />
              </template>
            </el-table-column>
            <el-table-column prop="standardText" label="标准" min-width="140" show-overflow-tooltip />
            <el-table-column prop="sampleQty" label="样本数" width="70" align="right" />
            <el-table-column prop="acceptQty" label="Ac" width="60" align="right" />
            <el-table-column prop="rejectQty" label="Re" width="60" align="right" />
          </el-table>

          <div class="qm-section-title">执行单记录（{{ detail.orders.length }}）</div>
          <el-table :data="detail.orders" border size="small">
            <el-table-column prop="inspectionNo" label="执行单号" min-width="150" />
            <el-table-column prop="attemptNo" label="轮次" width="60" align="center" />
            <el-table-column label="状态" width="100">
              <template #default="{ row }">
                <dict-tag :options="qms_order_status" :value="row.orderStatus" />
              </template>
            </el-table-column>
            <el-table-column label="结果" width="90">
              <template #default="{ row }">
                <dict-tag :options="qms_overall_result" :value="row.overallResult" />
              </template>
            </el-table-column>
            <el-table-column prop="inspectedQty" label="检验数" width="90" align="right" />
            <el-table-column prop="failQty" label="不合格数" width="90" align="right" />
            <el-table-column prop="confirmedAt" label="判定时间" width="155" />
          </el-table>

          <div class="qm-drawer-actions">
            <el-button v-if="canStart(detail.task)" type="primary" @click="startFromDetail">开始检验</el-button>
            <el-button @click="openAssign(detail.task)">指派</el-button>
          </div>
        </template>
      </div>
    </el-drawer>

    <!-- 指派 -->
    <el-dialog v-model="assignVisible" title="指派检验员" width="420px" append-to-body>
      <el-select v-model="assignForm.assigneeId" filterable placeholder="选择检验员" style="width: 100%">
        <el-option
          v-for="u in userOptions"
          :key="u.userId"
          :label="`${u.nickName || u.userName} (${u.userName})`"
          :value="u.userId!"
        />
      </el-select>
      <template #footer>
        <el-button @click="assignVisible = false">取 消</el-button>
        <el-button type="primary" @click="submitAssign">确 定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.qm-sub {
  font-size: 12px;
  color: var(--erp-text-4);
  line-height: 1.4;
}
.qm-section-title {
  margin: 18px 0 10px;
  font-weight: 600;
  color: var(--erp-text-1);
}
.qm-drawer-actions {
  margin-top: 18px;
  display: flex;
  gap: 8px;
}
.qm-more {
  margin-left: 8px;
  vertical-align: middle;
}
</style>
