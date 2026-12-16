<script setup lang="ts" name="Change">
/**
 * HRM 人事异动（审批 / 执行双轨）
 *
 * - 新增落 DRAFT + PENDING；「审批」PUT /approve/{id}（DRAFT/PENDING → APPROVED）
 * - 「执行」PUT /execute/{id}：后端消费 afterSnapshot 落库并回写 executeStatus；
 *   执行返回后再查一次单据，executeStatus=FAILED 时用 ElMessageBox.alert 展示 executeRemark
 * - afterSnapshot 为 JSON 文本：TRANSFER/PROMOTION/DEMOTION 必填，且必须先通过 JSON 解析
 */
import { ElMessageBox } from 'element-plus'
import type { FormInstance, FormRules } from 'element-plus'
import type { Change, ChangeQuery, ChangeSaveDTO } from '@/types/api/hrm'
import { addChange, approveChange, executeChange, getChange, listChange } from '@/api/hrm/person/change'
import EmployeeSelect from '../../common/components/EmployeeSelect.vue'
import EmploymentSelect from '../../common/components/EmploymentSelect.vue'
import { useEmployeeName } from '../../common/useEmployeeName'

const { proxy } = getCurrentInstance() as any
const { ensureEmployeeNames, employeeNameOf } = useEmployeeName()

const CHANGE_TYPES = [
  { value: 'TRANSFER', label: '调岗' },
  { value: 'PROMOTION', label: '晋升' },
  { value: 'DEMOTION', label: '降职' },
  { value: 'TERMINATION', label: '离职' },
  { value: 'OTHER', label: '其他' }
]
const APPROVAL_STATUSES = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'PENDING', label: '待审批' },
  { value: 'APPROVED', label: '已审批' },
  { value: 'REJECTED', label: '已驳回' }
]
const EXECUTE_STATUSES = [
  { value: 'PENDING', label: '待执行' },
  { value: 'EXECUTED', label: '已执行' },
  { value: 'FAILED', label: '执行失败' }
]

const changeTypeLabel = (v?: string) => CHANGE_TYPES.find((t) => t.value === v)?.label || v || '-'
const approvalStatusLabel = (v?: string) => APPROVAL_STATUSES.find((t) => t.value === v)?.label || v || '-'
const executeStatusLabel = (v?: string) => EXECUTE_STATUSES.find((t) => t.value === v)?.label || v || '-'
const approvalTagType = (v?: string) =>
  v === 'APPROVED' ? 'success' : v === 'REJECTED' ? 'danger' : v === 'PENDING' ? 'warning' : 'info'
const executeTagType = (v?: string) => (v === 'EXECUTED' ? 'success' : v === 'FAILED' ? 'danger' : 'info')

const list = ref<Change[]>([])
const loading = ref(false)
const total = ref(0)
const queryRef = ref<FormInstance>()
const query = reactive<ChangeQuery>({
  pageNum: 1,
  pageSize: 10,
  employeeId: undefined,
  changeType: undefined,
  approvalStatus: undefined,
  executeStatus: undefined
})

function getList() {
  loading.value = true
  listChange(query)
    .then((res) => {
      list.value = res.rows || []
      total.value = res.total || 0
      ensureEmployeeNames(list.value.map((row: Change) => row.employeeId))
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

/* ==================== 新增 ==================== */

const dialogVisible = ref(false)
const submitting = ref(false)
const formRef = ref<FormInstance>()

const form = reactive({
  employeeId: null as string | null,
  employmentId: null as string | null,
  changeType: 'TRANSFER',
  effectiveDate: '',
  reason: '',
  afterSnapshot: ''
})

const SNAPSHOT_REQUIRED_TYPES = ['TRANSFER', 'PROMOTION', 'DEMOTION']

const snapshotValidator = (_rule: any, value: string, callback: (err?: Error) => void) => {
  const required = SNAPSHOT_REQUIRED_TYPES.includes(form.changeType)
  if (required && !value) {
    callback(new Error('该异动类型必须填写目标快照（afterSnapshot JSON，须含 assignment 节点）'))
    return
  }
  if (value) {
    try {
      JSON.parse(value)
    } catch {
      callback(new Error('目标快照不是合法的 JSON'))
      return
    }
  }
  callback()
}

const rules: FormRules = {
  employeeId: [{ required: true, message: '员工不能为空', trigger: 'change' }],
  changeType: [{ required: true, message: '异动类型不能为空', trigger: 'change' }],
  effectiveDate: [{ required: true, message: '生效日期不能为空', trigger: 'change' }],
  reason: [{ max: 1000, message: '异动原因长度不能超过1000个字符', trigger: 'blur' }],
  afterSnapshot: [{ validator: snapshotValidator, trigger: 'blur' }]
}

function today(): string {
  const d = new Date()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

function resetForm() {
  form.employeeId = null
  form.employmentId = null
  form.changeType = 'TRANSFER'
  form.effectiveDate = today()
  form.reason = ''
  form.afterSnapshot = ''
  proxy.resetForm('formRef')
}

function openCreate() {
  resetForm()
  dialogVisible.value = true
}

function handleChangeTypeChange() {
  formRef.value?.validateField('afterSnapshot').catch(() => {})
}

function submitForm() {
  formRef.value?.validate((valid: boolean) => {
    if (!valid) return
    submitting.value = true
    const payload: ChangeSaveDTO = {
      employeeId: form.employeeId as string,
      employmentId: form.employmentId || null,
      changeType: form.changeType,
      effectiveDate: form.effectiveDate,
      reason: form.reason || null,
      afterSnapshot: form.afterSnapshot || null
    }
    addChange(payload)
      .then(() => {
        proxy.$modal.msgSuccess('异动单已创建（待审批）')
        dialogVisible.value = false
        getList()
      })
      .finally(() => {
        submitting.value = false
      })
  })
}

/* ==================== 审批 / 执行 ==================== */

function handleApprove(row: Change) {
  ElMessageBox.confirm(`确认审批通过异动单「${row.changeNo}」？`, '审批异动单', {
    type: 'warning',
    confirmButtonText: '确定',
    cancelButtonText: '取消'
  })
    .then(() => approveChange(row.id))
    .then(() => {
      proxy.$modal.msgSuccess('异动单已审批通过')
      getList()
    })
    .catch(() => {})
}

function handleExecute(row: Change) {
  ElMessageBox.confirm(
    `确认执行异动单「${row.changeNo}」？执行将按目标快照落库（${changeTypeLabel(row.changeType)}）。`,
    '执行异动单',
    { type: 'warning', confirmButtonText: '确定', cancelButtonText: '取消' }
  )
    .then(() => executeChange(row.id))
    .then(() => getChange(row.id))
    .then((res: any) => {
      const current = res.data
      if (current && current.executeStatus === 'FAILED') {
        ElMessageBox.alert(current.executeRemark || '执行失败（未返回失败原因）', '异动执行失败', {
          type: 'error',
          confirmButtonText: '知道了'
        })
      } else {
        proxy.$modal.msgSuccess('异动单已执行')
      }
      getList()
    })
    .catch(() => {})
}

onMounted(getList)
</script>

<template>
  <div class="app-container">
    <el-card shadow="never">
      <el-form ref="queryRef" :model="query" :inline="true">
        <el-form-item label="员工" prop="employeeId">
          <div style="width: 220px">
            <EmployeeSelect v-model="query.employeeId" placeholder="搜索员工" />
          </div>
        </el-form-item>
        <el-form-item label="异动类型" prop="changeType">
          <el-select v-model="query.changeType" placeholder="全部" clearable style="width: 120px">
            <el-option v-for="t in CHANGE_TYPES" :key="t.value" :label="t.label" :value="t.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="审批状态" prop="approvalStatus">
          <el-select v-model="query.approvalStatus" placeholder="全部" clearable style="width: 120px">
            <el-option v-for="t in APPROVAL_STATUSES" :key="t.value" :label="t.label" :value="t.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="执行状态" prop="executeStatus">
          <el-select v-model="query.executeStatus" placeholder="全部" clearable style="width: 120px">
            <el-option v-for="t in EXECUTE_STATUSES" :key="t.value" :label="t.label" :value="t.value" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
          <el-button icon="Refresh" @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>

      <el-row :gutter="10" class="mb8">
        <el-col :span="1.5">
          <el-button type="primary" plain icon="Plus" v-hasPermi="['hrm:employee-change:add']" @click="openCreate">新增异动单</el-button>
        </el-col>
      </el-row>

      <el-table v-loading="loading" :data="list" border size="small">
        <el-table-column type="expand">
          <template #default="{ row }">
            <div class="hrm-change-detail">
              <el-descriptions :column="1" border size="small">
                <el-descriptions-item label="异动原因">{{ row.reason || '-' }}</el-descriptions-item>
                <el-descriptions-item label="变更前快照">
                  <pre class="hrm-snapshot">{{ row.beforeSnapshot || '-' }}</pre>
                </el-descriptions-item>
                <el-descriptions-item label="目标快照（afterSnapshot）">
                  <pre class="hrm-snapshot">{{ row.afterSnapshot || '-' }}</pre>
                </el-descriptions-item>
                <el-descriptions-item label="执行备注">{{ row.executeRemark || '-' }}</el-descriptions-item>
                <el-descriptions-item label="审批人/时间">
                  {{ row.approvedBy || '-' }} / {{ row.approvedTime || '-' }}
                </el-descriptions-item>
              </el-descriptions>
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="changeNo" label="异动编号" width="160" show-overflow-tooltip />
        <el-table-column label="员工" min-width="110" show-overflow-tooltip>
          <template #default="{ row }">{{ employeeNameOf(row.employeeId) }}</template>
        </el-table-column>
        <el-table-column label="异动类型" width="90" align="center">
          <template #default="{ row }">{{ changeTypeLabel(row.changeType) }}</template>
        </el-table-column>
        <el-table-column prop="effectiveDate" label="生效日期" width="110" align="center" />
        <el-table-column label="审批状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag size="small" :type="approvalTagType(row.approvalStatus)">
              {{ approvalStatusLabel(row.approvalStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="执行状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag size="small" :type="executeTagType(row.executeStatus)">
              {{ executeStatusLabel(row.executeStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="150" fixed="right" align="center">
          <template #default="{ row }">
            <el-button
              v-if="row.approvalStatus === 'DRAFT' || row.approvalStatus === 'PENDING'"
              link
              type="primary"
              icon="CircleCheck"
              v-hasPermi="['hrm:employee-change:approve']"
              @click="handleApprove(row)"
            >审批</el-button>
            <el-button
              v-if="row.approvalStatus === 'APPROVED' && (row.executeStatus === 'PENDING' || row.executeStatus === 'FAILED')"
              link
              type="success"
              icon="VideoPlay"
              v-hasPermi="['hrm:employee-change:execute']"
              @click="handleExecute(row)"
            >执行</el-button>
          </template>
        </el-table-column>
      </el-table>

      <el-pagination
        v-show="total > 0"
        v-model:current-page="query.pageNum"
        v-model:page-size="query.pageSize"
        :total="total"
        :page-sizes="[10, 20, 50]"
        layout="total, sizes, prev, pager, next"
        class="hrm-pagination"
        @size-change="handleQuery"
        @current-change="getList"
      />
    </el-card>

    <el-dialog v-model="dialogVisible" title="新增人事异动单" width="640px" append-to-body>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
        <el-row>
          <el-col :span="12">
            <el-form-item label="员工" prop="employeeId">
              <EmployeeSelect v-model="form.employeeId" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="用工关系">
              <EmploymentSelect v-model="form.employmentId" :employee-id="form.employeeId" placeholder="可选" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="异动类型" prop="changeType">
              <el-select v-model="form.changeType" style="width: 100%" @change="handleChangeTypeChange">
                <el-option v-for="t in CHANGE_TYPES" :key="t.value" :label="t.label" :value="t.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="生效日期" prop="effectiveDate">
              <el-date-picker v-model="form.effectiveDate" type="date" placeholder="生效日期" value-format="YYYY-MM-DD" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="异动原因" prop="reason">
              <el-input v-model="form.reason" type="textarea" :rows="2" placeholder="异动原因" maxlength="1000" show-word-limit />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="目标快照" prop="afterSnapshot">
              <el-input
                v-model="form.afterSnapshot"
                type="textarea"
                :rows="5"
                placeholder='JSON 文本，如 {"assignment":{"orgId":"...","positionId":"...","assignmentType":"PRIMARY","startDate":"2026-12-15"}}'
              />
              <div class="hrm-form-tip">调岗/晋升/降职必须填写；任职节点须含 orgId/positionId/assignmentType/startDate</div>
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
      <template #footer>
        <el-button type="primary" :loading="submitting" @click="submitForm">确 定</el-button>
        <el-button @click="dialogVisible = false">取 消</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.hrm-pagination {
  margin-top: 14px;
  justify-content: flex-end;
}
.hrm-change-detail {
  padding: 8px 16px 12px;
}
.hrm-snapshot {
  margin: 0;
  white-space: pre-wrap;
  word-break: break-all;
  font-size: 12px;
}
.hrm-form-tip {
  width: 100%;
  font-size: 12px;
  line-height: 1.5;
  color: var(--erp-text-3, #909399);
}
</style>
