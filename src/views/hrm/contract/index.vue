<script setup lang="ts" name="HrmContract">
/**
 * HRM 劳动合同
 *
 * - contractNo 服务端取号（"HT"+雪花ID）；员工/用工关系/合同类型修改时冻结
 * - 合同状态服务端白名单：DRAFT/SIGNED/ACTIVE/EXPIRED/TERMINATED（默认 DRAFT）
 */
import { ElMessageBox } from 'element-plus'
import type { FormInstance, FormRules } from 'element-plus'
import type { HrmContract, HrmContractQuery, HrmContractSaveDTO, HrmContractUpdateDTO } from '@/types/api/hrm'
import { addContract, delContract, listContract, updateContract } from '@/api/hrm/contract'
import EmployeeSelect from '../components/EmployeeSelect.vue'
import EmploymentSelect from '../components/EmploymentSelect.vue'

const { proxy } = getCurrentInstance() as any

const CONTRACT_STATUSES = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'SIGNED', label: '已签署' },
  { value: 'ACTIVE', label: '生效中' },
  { value: 'EXPIRED', label: '已到期' },
  { value: 'TERMINATED', label: '已终止' }
]
const SIGNING_PARTY_TYPES = [
  { value: 'PERSON', label: '个人' },
  { value: 'SUPPLIER', label: '供应商' }
]

const contractStatusLabel = (v?: string | null) => CONTRACT_STATUSES.find((s) => s.value === v)?.label || v || '-'
const signingPartyTypeLabel = (v?: string | null) => SIGNING_PARTY_TYPES.find((s) => s.value === v)?.label || v || '-'

const list = ref<HrmContract[]>([])
const loading = ref(false)
const total = ref(0)
const queryRef = ref<FormInstance>()
const query = reactive<HrmContractQuery>({
  pageNum: 1,
  pageSize: 10,
  employeeId: undefined,
  employmentId: undefined,
  contractType: undefined,
  contractStatus: undefined
})

function getList() {
  loading.value = true
  listContract(query)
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
  contractType: '',
  signingPartyType: 'PERSON',
  signingPartyId: '',
  startDate: '',
  endDate: null as string | null,
  signedDate: null as string | null,
  contractStatus: 'DRAFT',
  renewalRemindDays: null as number | null
})

const rules: FormRules = {
  employeeId: [{ required: true, message: '员工不能为空', trigger: 'change' }],
  employmentId: [{ required: true, message: '用工关系不能为空', trigger: 'change' }],
  contractType: [
    { required: true, message: '合同类型不能为空', trigger: 'blur' },
    { max: 30, message: '合同类型长度不能超过30个字符', trigger: 'blur' }
  ],
  signingPartyType: [{ required: true, message: '签署方类型不能为空', trigger: 'change' }],
  startDate: [{ required: true, message: '开始日期不能为空', trigger: 'change' }]
}

const dialogTitle = computed(() => (dialogMode.value === 'create' ? '新增劳动合同' : '编辑劳动合同'))

/**
 * 结束日期提示：编辑态后端 update 为稀疏补丁（null endDate 被忽略），
 * 实际无法清空结束日期，避免「留空=长期」误导。
 */
const endDatePlaceholder = computed(() =>
  dialogMode.value === 'create' ? '留空表示长期有效' : '不填=不修改；清空结束日期 V1 不支持'
)

function resetForm() {
  form.id = undefined
  form.employeeId = null
  form.employmentId = null
  form.contractType = ''
  form.signingPartyType = 'PERSON'
  form.signingPartyId = ''
  form.startDate = ''
  form.endDate = null
  form.signedDate = null
  form.contractStatus = 'DRAFT'
  form.renewalRemindDays = null
  proxy.resetForm('formRef')
}

function openCreate() {
  dialogMode.value = 'create'
  resetForm()
  dialogVisible.value = true
}

function openEdit(row: HrmContract) {
  dialogMode.value = 'edit'
  resetForm()
  form.id = row.id
  form.employeeId = row.employeeId
  form.employmentId = row.employmentId
  form.contractType = row.contractType
  form.signingPartyType = row.signingPartyType
  form.signingPartyId = row.signingPartyId || ''
  form.startDate = row.startDate
  form.endDate = row.endDate
  form.signedDate = row.signedDate
  form.contractStatus = row.contractStatus
  form.renewalRemindDays = row.renewalRemindDays
  dialogVisible.value = true
}

function submitForm() {
  formRef.value?.validate((valid: boolean) => {
    if (!valid) return
    submitting.value = true
    if (dialogMode.value === 'create') {
      const payload: HrmContractSaveDTO = {
        employeeId: form.employeeId as string,
        employmentId: form.employmentId as string,
        contractType: form.contractType.trim(),
        signingPartyType: form.signingPartyType,
        signingPartyId: form.signingPartyId || null,
        startDate: form.startDate,
        endDate: form.endDate || null,
        signedDate: form.signedDate || null,
        contractStatus: form.contractStatus,
        renewalRemindDays: form.renewalRemindDays
      }
      addContract(payload).then(onSaved).finally(() => (submitting.value = false))
    } else {
      const payload: HrmContractUpdateDTO = {
        id: form.id as string,
        startDate: form.startDate,
        endDate: form.endDate || null,
        signedDate: form.signedDate || null,
        contractStatus: form.contractStatus,
        signingPartyType: form.signingPartyType,
        signingPartyId: form.signingPartyId || null,
        renewalRemindDays: form.renewalRemindDays
      }
      updateContract(payload).then(onSaved).finally(() => (submitting.value = false))
    }
  })
}

function onSaved() {
  proxy.$modal.msgSuccess(dialogMode.value === 'create' ? '合同已新增' : '合同已更新')
  dialogVisible.value = false
  getList()
}

function handleDelete(row: HrmContract) {
  ElMessageBox.confirm(`确认删除合同「${row.contractNo}」？删除后不可恢复。`, '删除劳动合同', {
    type: 'warning',
    confirmButtonText: '确定',
    cancelButtonText: '取消'
  })
    .then(() => delContract(row.id))
    .then(() => {
      proxy.$modal.msgSuccess('合同已删除')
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
        <el-form-item label="用工关系" prop="employmentId">
          <div style="width: 200px">
            <EmploymentSelect v-model="query.employmentId" :employee-id="query.employeeId" placeholder="全部" employment-status="" />
          </div>
        </el-form-item>
        <el-form-item label="合同类型" prop="contractType">
          <el-input v-model="query.contractType" placeholder="合同类型" clearable style="width: 140px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="状态" prop="contractStatus">
          <el-select v-model="query.contractStatus" placeholder="全部" clearable style="width: 120px">
            <el-option v-for="s in CONTRACT_STATUSES" :key="s.value" :label="s.label" :value="s.value" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
          <el-button icon="Refresh" @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>

      <el-row :gutter="10" class="mb8">
        <el-col :span="1.5">
          <el-button type="primary" plain icon="Plus" v-hasPermi="['hrm:employee-contract:add']" @click="openCreate">新增</el-button>
        </el-col>
      </el-row>

      <el-table v-loading="loading" :data="list" border size="small">
        <el-table-column prop="contractNo" label="合同编号" width="170" show-overflow-tooltip />
        <el-table-column prop="employeeId" label="员工ID" min-width="130" show-overflow-tooltip />
        <el-table-column prop="employmentId" label="用工关系ID" min-width="130" show-overflow-tooltip />
        <el-table-column prop="contractType" label="合同类型" width="130" show-overflow-tooltip />
        <el-table-column prop="startDate" label="开始日期" width="110" align="center" />
        <el-table-column prop="endDate" label="结束日期" width="110" align="center">
          <template #default="{ row }">{{ row.endDate || '长期' }}</template>
        </el-table-column>
        <el-table-column label="状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag size="small" :type="row.contractStatus === 'ACTIVE' ? 'success' : row.contractStatus === 'DRAFT' ? 'info' : 'warning'">
              {{ contractStatusLabel(row.contractStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="140" fixed="right" align="center">
          <template #default="{ row }">
            <el-button link type="primary" icon="Edit" v-hasPermi="['hrm:employee-contract:edit']" @click="openEdit(row)">修改</el-button>
            <el-button link type="danger" icon="Delete" v-hasPermi="['hrm:employee-contract:remove']" @click="handleDelete(row)">删除</el-button>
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

    <el-dialog v-model="dialogVisible" :title="dialogTitle" width="680px" append-to-body>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="110px">
        <el-row>
          <el-col :span="12">
            <el-form-item label="员工" prop="employeeId">
              <EmployeeSelect v-model="form.employeeId" :disabled="dialogMode === 'edit'" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="用工关系" prop="employmentId">
              <EmploymentSelect v-model="form.employmentId" :employee-id="form.employeeId" :disabled="dialogMode === 'edit'" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="合同类型" prop="contractType">
              <el-input
                v-model="form.contractType"
                placeholder="如 LABOR_CONTRACT / SERVICE_AGREEMENT"
                maxlength="30"
                :disabled="dialogMode === 'edit'"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="签署方类型" prop="signingPartyType">
              <el-select v-model="form.signingPartyType" style="width: 100%">
                <el-option v-for="s in SIGNING_PARTY_TYPES" :key="s.value" :label="s.label" :value="s.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="签署方ID">
              <el-input v-model="form.signingPartyId" placeholder="签署方ID（个人/供应商）" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="合同状态">
              <el-select v-model="form.contractStatus" style="width: 100%">
                <el-option v-for="s in CONTRACT_STATUSES" :key="s.value" :label="s.label" :value="s.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="开始日期" prop="startDate">
              <el-date-picker v-model="form.startDate" type="date" placeholder="开始日期（含）" value-format="YYYY-MM-DD" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="结束日期">
              <el-date-picker v-model="form.endDate" type="date" :placeholder="endDatePlaceholder" value-format="YYYY-MM-DD" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="签署日期">
              <el-date-picker v-model="form.signedDate" type="date" placeholder="签署日期" value-format="YYYY-MM-DD" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="到期提醒天数">
              <el-input-number v-model="form.renewalRemindDays" controls-position="right" :min="0" style="width: 100%" />
            </el-form-item>
          </el-col>
        </el-row>
        <div v-if="dialogMode === 'edit'" class="hrm-form-tip">合同编号/员工/用工关系/合同类型创建后冻结，仅可修改日期、状态与签署方信息。</div>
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
