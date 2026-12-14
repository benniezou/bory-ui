<script setup lang="ts" name="HrmTeamAssignment">
/**
 * HRM 班组派工
 *
 * - productionTeamId 仅逻辑引用生产模块班组（V1 无班组下拉，手工录入班组ID）
 * - 修改时员工/用工关系冻结，可改班组/起止日期/状态
 * - 删除为逻辑删除
 */
import { ElMessageBox } from 'element-plus'
import type { FormInstance, FormRules } from 'element-plus'
import type {
  HrmTeamAssignment,
  HrmTeamAssignmentQuery,
  HrmTeamAssignmentSaveDTO,
  HrmTeamAssignmentUpdateDTO
} from '@/types/api/hrm'
import { addTeamAssignment, delTeamAssignment, listTeamAssignment, updateTeamAssignment } from '@/api/hrm/teamAssignment'
import EmployeeSelect from '../components/EmployeeSelect.vue'
import EmploymentSelect from '../components/EmploymentSelect.vue'

const { proxy } = getCurrentInstance() as any

const ASSIGNMENT_TYPES = [
  { value: 'PRIMARY', label: '主岗' },
  { value: 'PART_TIME', label: '兼职' },
  { value: 'TEMPORARY', label: '临时' }
]
const ASSIGNMENT_STATUSES = [
  { value: 'ACTIVE', label: '生效中' },
  { value: 'CLOSED', label: '已结束' }
]

const typeLabel = (v?: string | null) => ASSIGNMENT_TYPES.find((t) => t.value === v)?.label || v || '-'
const statusLabel = (v?: string | null) => ASSIGNMENT_STATUSES.find((t) => t.value === v)?.label || v || '-'

const list = ref<HrmTeamAssignment[]>([])
const loading = ref(false)
const total = ref(0)
const queryRef = ref<FormInstance>()
const query = reactive<HrmTeamAssignmentQuery>({
  pageNum: 1,
  pageSize: 10,
  employeeId: undefined,
  productionTeamId: undefined,
  assignmentStatus: undefined
})

function getList() {
  loading.value = true
  listTeamAssignment(query)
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
  proxy.resetForm('queryRef')
  handleQuery()
}

/* ==================== 新增 / 编辑 ==================== */

const dialogVisible = ref(false)
const dialogMode = ref<'create' | 'edit'>('create')
const submitting = ref(false)
const formRef = ref<FormInstance>()

const form = reactive({
  id: undefined as string | undefined,
  employeeId: null as string | null,
  employmentId: null as string | null,
  productionTeamId: '',
  assignmentType: 'PRIMARY',
  startDate: '',
  endDate: '',
  assignmentStatus: 'ACTIVE',
  remark: ''
})

const rules: FormRules = {
  employeeId: [{ required: true, message: '员工不能为空', trigger: 'change' }],
  employmentId: [{ required: true, message: '用工关系不能为空', trigger: 'change' }],
  productionTeamId: [{ required: true, message: '班组不能为空', trigger: 'blur' }],
  startDate: [{ required: true, message: '开始日期不能为空', trigger: 'change' }],
  remark: [{ max: 500, message: '备注长度不能超过500个字符', trigger: 'blur' }]
}

const dialogTitle = computed(() => (dialogMode.value === 'create' ? '新增班组派工' : '修改班组派工'))

/**
 * 结束日期提示：编辑态后端 update 为稀疏补丁（null endDate 被忽略），
 * 实际无法清空结束日期，避免「留空=长期」误导。
 */
const endDatePlaceholder = computed(() =>
  dialogMode.value === 'create' ? '留空表示长期有效' : '不填=不修改；清空结束日期 V1 不支持'
)

// 新增时切换员工后需清空用工关系（编辑时员工冻结，不触发清空）
watch(
  () => form.employeeId,
  () => {
    if (dialogVisible.value && dialogMode.value === 'create') {
      form.employmentId = null
    }
  }
)

function resetForm() {
  form.id = undefined
  form.employeeId = null
  form.employmentId = null
  form.productionTeamId = ''
  form.assignmentType = 'PRIMARY'
  form.startDate = ''
  form.endDate = ''
  form.assignmentStatus = 'ACTIVE'
  form.remark = ''
  proxy.resetForm('formRef')
}

function openCreate() {
  dialogMode.value = 'create'
  resetForm()
  dialogVisible.value = true
}

function openEdit(row: HrmTeamAssignment) {
  dialogMode.value = 'edit'
  resetForm()
  form.id = row.id
  form.employeeId = row.employeeId
  form.employmentId = row.employmentId
  form.productionTeamId = row.productionTeamId
  form.assignmentType = row.assignmentType || 'PRIMARY'
  form.startDate = row.startDate || ''
  form.endDate = row.endDate || ''
  form.assignmentStatus = row.assignmentStatus || 'ACTIVE'
  form.remark = row.remark || ''
  dialogVisible.value = true
}

function submitForm() {
  formRef.value?.validate((valid: boolean) => {
    if (!valid) return
    if (form.endDate && form.startDate && form.endDate <= form.startDate) {
      proxy.$modal.msgWarning('结束日期必须晚于开始日期')
      return
    }
    submitting.value = true
    if (dialogMode.value === 'create') {
      const payload: HrmTeamAssignmentSaveDTO = {
        employeeId: form.employeeId as string,
        employmentId: form.employmentId as string,
        productionTeamId: form.productionTeamId.trim(),
        assignmentType: form.assignmentType,
        startDate: form.startDate,
        endDate: form.endDate || null,
        remark: form.remark || null
      }
      addTeamAssignment(payload).then(onSaved).finally(() => (submitting.value = false))
    } else {
      const payload: HrmTeamAssignmentUpdateDTO = {
        id: form.id as string,
        productionTeamId: form.productionTeamId.trim(),
        startDate: form.startDate,
        endDate: form.endDate || null,
        assignmentStatus: form.assignmentStatus
      }
      updateTeamAssignment(payload).then(onSaved).finally(() => (submitting.value = false))
    }
  })
}

function onSaved() {
  proxy.$modal.msgSuccess(dialogMode.value === 'create' ? '班组派工已新增' : '班组派工已更新')
  dialogVisible.value = false
  getList()
}

function handleDelete(row: HrmTeamAssignment) {
  ElMessageBox.confirm(`确认删除该班组派工记录？`, '删除班组派工', {
    type: 'warning',
    confirmButtonText: '确定',
    cancelButtonText: '取消'
  })
    .then(() => delTeamAssignment(row.id))
    .then(() => {
      proxy.$modal.msgSuccess('已删除')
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
        <el-form-item label="班组ID" prop="productionTeamId">
          <el-input v-model="query.productionTeamId" placeholder="生产班组ID" clearable style="width: 150px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="状态" prop="assignmentStatus">
          <el-select v-model="query.assignmentStatus" placeholder="全部" clearable style="width: 120px">
            <el-option v-for="s in ASSIGNMENT_STATUSES" :key="s.value" :label="s.label" :value="s.value" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
          <el-button icon="Refresh" @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>

      <el-row :gutter="10" class="mb8">
        <el-col :span="1.5">
          <el-button type="primary" plain icon="Plus" v-hasPermi="['hrm:employee-team-assignment:add']" @click="openCreate">新增派工</el-button>
        </el-col>
      </el-row>

      <el-table v-loading="loading" :data="list" border size="small">
        <el-table-column prop="employeeId" label="员工ID" width="130" show-overflow-tooltip />
        <el-table-column prop="employmentId" label="用工关系ID" width="130" show-overflow-tooltip />
        <el-table-column prop="productionTeamId" label="班组ID" width="130" show-overflow-tooltip />
        <el-table-column label="派工类型" width="100" align="center">
          <template #default="{ row }">{{ typeLabel(row.assignmentType) }}</template>
        </el-table-column>
        <el-table-column prop="startDate" label="开始日期" width="115" align="center" />
        <el-table-column label="结束日期" width="115" align="center">
          <template #default="{ row }">{{ row.endDate || '长期' }}</template>
        </el-table-column>
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="row.assignmentStatus === 'ACTIVE' ? 'success' : 'info'" size="small">{{ statusLabel(row.assignmentStatus) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="140" fixed="right" align="center">
          <template #default="{ row }">
            <el-button link type="primary" icon="Edit" v-hasPermi="['hrm:employee-team-assignment:edit']" @click="openEdit(row)">修改</el-button>
            <el-button link type="danger" icon="Delete" v-hasPermi="['hrm:employee-team-assignment:remove']" @click="handleDelete(row)">删除</el-button>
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

    <el-dialog v-model="dialogVisible" :title="dialogTitle" width="640px" append-to-body>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
        <el-row>
          <el-col :span="12">
            <el-form-item label="员工" prop="employeeId">
              <EmployeeSelect v-model="form.employeeId" :disabled="dialogMode === 'edit'" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="用工关系" prop="employmentId">
              <EmploymentSelect
                v-model="form.employmentId"
                :employee-id="form.employeeId || undefined"
                :employment-status="dialogMode === 'create' ? 'ACTIVE' : ''"
                :disabled="dialogMode === 'edit'"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="班组ID" prop="productionTeamId">
              <el-input v-model="form.productionTeamId" placeholder="生产模块班组ID" maxlength="64" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="派工类型">
              <el-select v-model="form.assignmentType" style="width: 100%" :disabled="dialogMode === 'edit'">
                <el-option v-for="t in ASSIGNMENT_TYPES" :key="t.value" :label="t.label" :value="t.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="开始日期" prop="startDate">
              <el-date-picker v-model="form.startDate" type="date" value-format="YYYY-MM-DD" placeholder="开始日期" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="结束日期">
              <el-date-picker v-model="form.endDate" type="date" :placeholder="endDatePlaceholder" value-format="YYYY-MM-DD" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="状态">
              <el-select v-model="form.assignmentStatus" style="width: 100%" :disabled="dialogMode === 'create'">
                <el-option v-for="s in ASSIGNMENT_STATUSES" :key="s.value" :label="s.label" :value="s.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="备注" prop="remark">
              <el-input v-model="form.remark" type="textarea" :rows="2" placeholder="备注" maxlength="500" show-word-limit :disabled="dialogMode === 'edit'" />
            </el-form-item>
          </el-col>
        </el-row>
        <div class="hrm-form-tip">productionTeamId 仅逻辑引用生产模块班组；修改时员工与用工关系冻结。</div>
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
.hrm-form-tip {
  font-size: 12px;
  color: var(--erp-text-3, #909399);
}
</style>
