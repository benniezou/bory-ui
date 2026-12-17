<script setup lang="ts" name="HrmEmployment">
/**
 * HRM 用工关系
 *
 * - employeeName 通过 getEmployee 按需解析（列表接口只返回 employeeId）
 * - employmentType / sourceType 创建后冻结（编辑态只读）；仅生效中（ACTIVE）记录可编辑
 * - AGENCY 来源：providerId 必填且必须与 settlementPartyId 一致（后端 DDL CHECK 同口径），
 *   表单在 AGENCY 时把结算对象锁定为 providerId
 * - 「结束用工」走 endEmployment（置 ENDED，不做物理删除），结束日期必须晚于开始日期
 */
import { ElMessageBox } from 'element-plus'
import type { FormInstance, FormRules } from 'element-plus'
import type { HrmEmployment, HrmEmploymentEndDTO, HrmEmploymentQuery, HrmEmploymentSaveDTO } from '@/types/api/hrm'
import { addEmployment, endEmployment, listEmployment, updateEmployment } from '@/api/hrm/employment'
import EmployeeSelect from '../components/EmployeeSelect.vue'
import { useEmployeeName } from '../useEmployeeName'

const { proxy } = getCurrentInstance() as any
const { ensureEmployeeNames, employeeNameOf } = useEmployeeName()

const EMPLOYMENT_TYPES = [
  { value: 'LABOR_CONTRACT', label: '劳动合同' },
  { value: 'SERVICE_AGREEMENT', label: '服务协议' },
  { value: 'DISPATCH', label: '派遣' },
  { value: 'OTHER', label: '其他' }
]
const SOURCE_TYPES = [
  { value: 'DIRECT', label: '直聘' },
  { value: 'AGENCY', label: '劳务代理' }
]
const SETTLEMENT_PARTY_TYPES = [
  { value: 'PERSON', label: '个人' },
  { value: 'SUPPLIER', label: '供应商' }
]

const employmentTypeLabel = (v?: string) => EMPLOYMENT_TYPES.find((t) => t.value === v)?.label || v || '-'
const sourceTypeLabel = (v?: string) => SOURCE_TYPES.find((t) => t.value === v)?.label || v || '-'
const settlementTypeLabel = (v?: string) => SETTLEMENT_PARTY_TYPES.find((t) => t.value === v)?.label || v || '-'

const list = ref<HrmEmployment[]>([])
const loading = ref(false)
const total = ref(0)
const queryRef = ref<FormInstance>()
const query = reactive<HrmEmploymentQuery>({
  pageNum: 1,
  pageSize: 10,
  employeeId: undefined,
  employmentType: undefined,
  sourceType: undefined,
  employmentStatus: undefined
})

function getList() {
  loading.value = true
  listEmployment(query)
    .then((res) => {
      list.value = res.rows || []
      total.value = res.total || 0
      ensureEmployeeNames(list.value.map((row: HrmEmployment) => row.employeeId))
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
  employmentType: 'LABOR_CONTRACT',
  sourceType: 'DIRECT',
  providerId: '',
  settlementPartyType: 'PERSON',
  settlementPartyId: '',
  startDate: '',
  endDate: null as string | null
})

const rules: FormRules = {
  employeeId: [{ required: true, message: '员工不能为空', trigger: 'change' }],
  employmentType: [{ required: true, message: '用工类型不能为空', trigger: 'change' }],
  sourceType: [{ required: true, message: '用工来源不能为空', trigger: 'change' }],
  settlementPartyType: [{ required: true, message: '结算对象类型不能为空', trigger: 'change' }],
  settlementPartyId: [{ required: true, message: '结算对象不能为空', trigger: 'blur' }],
  startDate: [{ required: true, message: '开始日期不能为空', trigger: 'change' }]
}

/** AGENCY ⇒ providerId 必填且 = settlementPartyId（后端 validateSettlement 同口径） */
const agencyProviderRules = computed<any[]>(() =>
  form.sourceType === 'AGENCY'
    ? [{ required: true, message: '代理来源必须填写劳务供应商ID', trigger: 'blur' }]
    : []
)

const dialogTitle = computed(() => (dialogMode.value === 'create' ? '新增用工关系' : '编辑用工关系'))

function today(): string {
  const d = new Date()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

function resetForm() {
  form.id = undefined
  form.employeeId = null
  form.employmentType = 'LABOR_CONTRACT'
  form.sourceType = 'DIRECT'
  form.providerId = ''
  form.settlementPartyType = 'PERSON'
  form.settlementPartyId = ''
  form.startDate = today()
  form.endDate = null
  proxy.resetForm('formRef')
}

function openCreate() {
  dialogMode.value = 'create'
  resetForm()
  dialogVisible.value = true
}

function openEdit(row: HrmEmployment) {
  dialogMode.value = 'edit'
  resetForm()
  form.id = row.id
  form.employeeId = row.employeeId
  form.employmentType = row.employmentType
  form.sourceType = row.sourceType
  form.providerId = row.providerId || ''
  form.settlementPartyType = row.settlementPartyType
  form.settlementPartyId = row.settlementPartyId
  form.startDate = row.startDate
  form.endDate = row.endDate
  dialogVisible.value = true
}

/** AGENCY 时结算对象与 providerId 强制一致 */
function syncSettlementParty() {
  if (form.sourceType === 'AGENCY') {
    form.settlementPartyId = form.providerId
  }
}

function submitForm() {
  formRef.value?.validate((valid: boolean) => {
    if (!valid) return
    if (form.sourceType === 'AGENCY' && form.providerId !== form.settlementPartyId) {
      proxy.$modal.msgWarning('劳务代理来源下，结算对象ID必须与劳务供应商ID一致')
      return
    }
    submitting.value = true
    const payload: HrmEmploymentSaveDTO = {
      id: form.id,
      employeeId: form.employeeId as string,
      employmentType: form.employmentType,
      sourceType: form.sourceType,
      providerId: form.providerId || null,
      settlementPartyType: form.settlementPartyType,
      settlementPartyId: form.settlementPartyId,
      startDate: form.startDate,
      endDate: form.endDate || null
    }
    const action = dialogMode.value === 'create' ? addEmployment(payload) : updateEmployment(payload)
    action
      .then(() => {
        proxy.$modal.msgSuccess(dialogMode.value === 'create' ? '用工关系已新增' : '用工关系已更新')
        dialogVisible.value = false
        getList()
      })
      .finally(() => {
        submitting.value = false
      })
  })
}

/* ==================== 结束用工 ==================== */

const endVisible = ref(false)
const ending = ref(false)
const endTarget = ref<HrmEmployment | null>(null)
const endForm = reactive<HrmEmploymentEndDTO>({ employmentId: '', endDate: '', reason: '' })
const endFormRef = ref<FormInstance>()
const endRules: FormRules = {
  endDate: [{ required: true, message: '结束日期不能为空', trigger: 'change' }]
}

function openEnd(row: HrmEmployment) {
  endTarget.value = row
  endForm.employmentId = row.id
  endForm.endDate = today()
  endForm.reason = ''
  endVisible.value = true
}

function submitEnd() {
  endFormRef.value?.validate((valid: boolean) => {
    if (!valid) return
    if (endTarget.value && endForm.endDate <= endTarget.value.startDate) {
      proxy.$modal.msgWarning('结束日期必须晚于开始日期')
      return
    }
    ending.value = true
    endEmployment({ ...endForm })
      .then(() => {
        proxy.$modal.msgSuccess('用工关系已结束')
        endVisible.value = false
        getList()
      })
      .finally(() => {
        ending.value = false
      })
  })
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
        <el-form-item label="用工类型" prop="employmentType">
          <el-select v-model="query.employmentType" placeholder="全部" clearable style="width: 140px">
            <el-option v-for="t in EMPLOYMENT_TYPES" :key="t.value" :label="t.label" :value="t.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="用工来源" prop="sourceType">
          <el-select v-model="query.sourceType" placeholder="全部" clearable style="width: 120px">
            <el-option v-for="t in SOURCE_TYPES" :key="t.value" :label="t.label" :value="t.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="状态" prop="employmentStatus">
          <el-select v-model="query.employmentStatus" placeholder="全部" clearable style="width: 120px">
            <el-option label="生效中" value="ACTIVE" />
            <el-option label="已结束" value="ENDED" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
          <el-button icon="Refresh" @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>

      <el-row :gutter="10" class="mb8">
        <el-col :span="1.5">
          <el-button type="primary" plain icon="Plus" v-hasPermi="['hrm:employment:add']" @click="openCreate">新增</el-button>
        </el-col>
      </el-row>

      <el-table v-loading="loading" :data="list" border size="small">
        <el-table-column prop="employmentNo" label="用工编号" width="140" />
        <el-table-column label="员工" min-width="120" show-overflow-tooltip>
          <template #default="{ row }">{{ employeeNameOf(row.employeeId) }}</template>
        </el-table-column>
        <el-table-column label="用工类型" width="110" align="center">
          <template #default="{ row }">{{ employmentTypeLabel(row.employmentType) }}</template>
        </el-table-column>
        <el-table-column label="用工来源" width="100" align="center">
          <template #default="{ row }">{{ sourceTypeLabel(row.sourceType) }}</template>
        </el-table-column>
        <el-table-column label="结算对象类型" width="110" align="center">
          <template #default="{ row }">{{ settlementTypeLabel(row.settlementPartyType) }}</template>
        </el-table-column>
        <el-table-column prop="settlementPartyId" label="结算对象ID" width="130" show-overflow-tooltip />
        <el-table-column prop="startDate" label="开始日期" width="110" align="center" />
        <el-table-column prop="endDate" label="结束日期" width="110" align="center">
          <template #default="{ row }">{{ row.endDate || '长期' }}</template>
        </el-table-column>
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag size="small" :type="row.employmentStatus === 'ACTIVE' ? 'success' : 'info'">
              {{ row.employmentStatus === 'ACTIVE' ? '生效中' : '已结束' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="150" fixed="right" align="center">
          <template #default="{ row }">
            <el-button
              v-if="row.employmentStatus === 'ACTIVE'"
              link
              type="primary"
              icon="Edit"
              v-hasPermi="['hrm:employment:edit']"
              @click="openEdit(row)"
            >修改</el-button>
            <el-button
              v-if="row.employmentStatus === 'ACTIVE'"
              link
              type="warning"
              icon="CircleClose"
              v-hasPermi="['hrm:employment:end']"
              @click="openEnd(row)"
            >结束用工</el-button>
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

    <!-- 新增 / 编辑 -->
    <el-dialog v-model="dialogVisible" :title="dialogTitle" width="640px" append-to-body>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="110px">
        <el-row>
          <el-col :span="12">
            <el-form-item label="员工" prop="employeeId">
              <EmployeeSelect v-model="form.employeeId" :disabled="dialogMode === 'edit'" employee-status="ACTIVE" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="用工类型" prop="employmentType">
              <!-- 创建后冻结（EmploymentServiceImpl.update 冻结列不进 SET） -->
              <el-select v-model="form.employmentType" style="width: 100%" :disabled="dialogMode === 'edit'">
                <el-option v-for="t in EMPLOYMENT_TYPES" :key="t.value" :label="t.label" :value="t.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="用工来源" prop="sourceType">
              <el-select v-model="form.sourceType" style="width: 100%" :disabled="dialogMode === 'edit'" @change="syncSettlementParty">
                <el-option v-for="t in SOURCE_TYPES" :key="t.value" :label="t.label" :value="t.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col v-if="form.sourceType === 'AGENCY'" :span="12">
            <el-form-item label="劳务供应商ID" prop="providerId" :rules="agencyProviderRules">
              <el-input v-model="form.providerId" placeholder="劳务供应商ID" :disabled="dialogMode === 'edit'" @input="syncSettlementParty" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="结算对象类型" prop="settlementPartyType">
              <el-select v-model="form.settlementPartyType" style="width: 100%">
                <el-option v-for="t in SETTLEMENT_PARTY_TYPES" :key="t.value" :label="t.label" :value="t.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="结算对象ID" prop="settlementPartyId">
              <el-input
                v-model="form.settlementPartyId"
                placeholder="结算对象ID"
                :disabled="form.sourceType === 'AGENCY'"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="开始日期" prop="startDate">
              <el-date-picker v-model="form.startDate" type="date" placeholder="开始日期（含）" value-format="YYYY-MM-DD" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="结束日期">
              <el-date-picker v-model="form.endDate" type="date" placeholder="留空表示长期有效" value-format="YYYY-MM-DD" style="width: 100%" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-alert
          v-if="form.sourceType === 'AGENCY'"
          type="info"
          :closable="false"
          show-icon
          title="劳务代理来源：结算对象ID与劳务供应商ID保持一致（结束用工请使用「结束用工」动作）"
        />
      </el-form>
      <template #footer>
        <el-button type="primary" :loading="submitting" @click="submitForm">确 定</el-button>
        <el-button @click="dialogVisible = false">取 消</el-button>
      </template>
    </el-dialog>

    <!-- 结束用工 -->
    <el-dialog v-model="endVisible" title="结束用工" width="480px" append-to-body>
      <el-form ref="endFormRef" :model="endForm" :rules="endRules" label-width="90px">
        <el-form-item label="用工编号">{{ endTarget?.employmentNo }}</el-form-item>
        <el-form-item label="开始日期">{{ endTarget?.startDate }}</el-form-item>
        <el-form-item label="结束日期" prop="endDate">
          <el-date-picker v-model="endForm.endDate" type="date" placeholder="结束日期（不含）" value-format="YYYY-MM-DD" style="width: 100%" />
        </el-form-item>
        <el-form-item label="结束原因">
          <el-input v-model="endForm.reason" type="textarea" :rows="2" placeholder="结束原因（可选）" maxlength="500" show-word-limit />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button type="warning" :loading="ending" @click="submitEnd">确认结束</el-button>
        <el-button @click="endVisible = false">取 消</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.hrm-pagination {
  margin-top: 14px;
  justify-content: flex-end;
}
</style>
