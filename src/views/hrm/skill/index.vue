<script setup lang="ts" name="HrmSkill">
/**
 * HRM 员工技能
 *
 * - 核验状态（PENDING/VERIFIED/REJECTED）只能由「认证」动作变更（verifySkill 服务端盖章）
 * - skillCode 创建后冻结；列表仅展示服务端盖章的核验结果
 */
import { ElMessageBox } from 'element-plus'
import type { FormInstance, FormRules } from 'element-plus'
import type { HrmSkill, HrmSkillQuery, HrmSkillSaveDTO, HrmSkillUpdateDTO } from '@/types/api/hrm'
import { addSkill, delSkill, listSkill, updateSkill, verifySkill } from '@/api/hrm/skill'
import EmployeeSelect from '../components/EmployeeSelect.vue'

const { proxy } = getCurrentInstance() as any

const VERIFICATION_STATUSES = [
  { value: 'PENDING', label: '待核验' },
  { value: 'VERIFIED', label: '已核验' },
  { value: 'REJECTED', label: '已驳回' }
]

const verificationStatusLabel = (v?: string) => VERIFICATION_STATUSES.find((s) => s.value === v)?.label || v || '-'
const verificationTagType = (v?: string) => (v === 'VERIFIED' ? 'success' : v === 'REJECTED' ? 'danger' : 'warning')

const list = ref<HrmSkill[]>([])
const loading = ref(false)
const total = ref(0)
const queryRef = ref<FormInstance>()
const query = reactive<HrmSkillQuery>({
  pageNum: 1,
  pageSize: 10,
  employeeId: undefined,
  skillCode: undefined,
  verificationStatus: undefined
})

function getList() {
  loading.value = true
  listSkill(query)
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
  skillCode: '',
  skillName: '',
  skillLevel: '',
  certificateNo: '',
  issueDate: null as string | null,
  expiryDate: null as string | null
})

const rules: FormRules = {
  employeeId: [{ required: true, message: '员工不能为空', trigger: 'change' }],
  skillCode: [
    { required: true, message: '技能编码不能为空', trigger: 'blur' },
    { max: 32, message: '技能编码长度不能超过32个字符', trigger: 'blur' }
  ],
  skillName: [
    { required: true, message: '技能名称不能为空', trigger: 'blur' },
    { max: 100, message: '技能名称长度不能超过100个字符', trigger: 'blur' }
  ],
  skillLevel: [{ max: 20, message: '技能等级长度不能超过20个字符', trigger: 'blur' }],
  certificateNo: [{ max: 100, message: '证书编号长度不能超过100个字符', trigger: 'blur' }]
}

const dialogTitle = computed(() => (dialogMode.value === 'create' ? '新增员工技能' : '编辑员工技能'))

function resetForm() {
  form.id = undefined
  form.employeeId = null
  form.skillCode = ''
  form.skillName = ''
  form.skillLevel = ''
  form.certificateNo = ''
  form.issueDate = null
  form.expiryDate = null
  proxy.resetForm('formRef')
}

function openCreate() {
  dialogMode.value = 'create'
  resetForm()
  dialogVisible.value = true
}

function openEdit(row: HrmSkill) {
  dialogMode.value = 'edit'
  resetForm()
  form.id = row.id
  form.employeeId = row.employeeId
  form.skillCode = row.skillCode
  form.skillName = row.skillName
  form.skillLevel = row.skillLevel || ''
  form.certificateNo = row.certificateNo || ''
  form.issueDate = row.issueDate
  form.expiryDate = row.expiryDate
  dialogVisible.value = true
}

function submitForm() {
  formRef.value?.validate((valid: boolean) => {
    if (!valid) return
    submitting.value = true
    if (dialogMode.value === 'create') {
      const payload: HrmSkillSaveDTO = {
        employeeId: form.employeeId as string,
        skillCode: form.skillCode.trim(),
        skillName: form.skillName.trim(),
        skillLevel: form.skillLevel || null,
        certificateNo: form.certificateNo || null,
        issueDate: form.issueDate || null,
        expiryDate: form.expiryDate || null
      }
      addSkill(payload).then(onSaved).finally(() => (submitting.value = false))
    } else {
      const payload: HrmSkillUpdateDTO = {
        id: form.id as string,
        skillName: form.skillName.trim(),
        skillLevel: form.skillLevel || null,
        certificateNo: form.certificateNo || null,
        issueDate: form.issueDate || null,
        expiryDate: form.expiryDate || null
      }
      updateSkill(payload).then(onSaved).finally(() => (submitting.value = false))
    }
  })
}

function onSaved() {
  proxy.$modal.msgSuccess(dialogMode.value === 'create' ? '技能已新增（待核验）' : '技能已更新')
  dialogVisible.value = false
  getList()
}

/* ==================== 认证（核验） ==================== */

function handleVerify(row: HrmSkill) {
  ElMessageBox.confirm(`确认核验通过技能「${row.skillName}」？核验结果由服务端盖章，不可前端回改。`, '核验技能', {
    type: 'warning',
    confirmButtonText: '确认核验',
    cancelButtonText: '取消'
  })
    .then(() => verifySkill(row.id))
    .then(() => {
      proxy.$modal.msgSuccess('技能已核验')
      getList()
    })
    .catch(() => {})
}

function handleDelete(row: HrmSkill) {
  ElMessageBox.confirm(`确认删除技能「${row.skillName}」？删除后不可恢复。`, '删除技能', {
    type: 'warning',
    confirmButtonText: '确定',
    cancelButtonText: '取消'
  })
    .then(() => delSkill(row.id))
    .then(() => {
      proxy.$modal.msgSuccess('技能已删除')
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
        <el-form-item label="技能编码" prop="skillCode">
          <el-input v-model="query.skillCode" placeholder="技能编码" clearable style="width: 150px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="核验状态" prop="verificationStatus">
          <el-select v-model="query.verificationStatus" placeholder="全部" clearable style="width: 120px">
            <el-option v-for="s in VERIFICATION_STATUSES" :key="s.value" :label="s.label" :value="s.value" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
          <el-button icon="Refresh" @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>

      <el-row :gutter="10" class="mb8">
        <el-col :span="1.5">
          <el-button type="primary" plain icon="Plus" v-hasPermi="['hrm:employee-skill:add']" @click="openCreate">新增</el-button>
        </el-col>
      </el-row>

      <el-table v-loading="loading" :data="list" border size="small">
        <el-table-column prop="employeeId" label="员工ID" min-width="130" show-overflow-tooltip />
        <el-table-column prop="skillCode" label="技能编码" width="120" show-overflow-tooltip />
        <el-table-column prop="skillName" label="技能名称" min-width="130" show-overflow-tooltip />
        <el-table-column prop="skillLevel" label="技能等级" width="90" align="center" />
        <el-table-column prop="certificateNo" label="证书编号" min-width="130" show-overflow-tooltip />
        <el-table-column prop="expiryDate" label="到期日期" width="110" align="center">
          <template #default="{ row }">{{ row.expiryDate || '-' }}</template>
        </el-table-column>
        <el-table-column label="核验状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag size="small" :type="verificationTagType(row.verificationStatus)">
              {{ verificationStatusLabel(row.verificationStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="190" fixed="right" align="center">
          <template #default="{ row }">
            <el-button
              v-if="row.verificationStatus === 'PENDING'"
              link
              type="success"
              icon="Stamp"
              v-hasPermi="['hrm:employee-skill:verify']"
              @click="handleVerify(row)"
            >认证</el-button>
            <el-button link type="primary" icon="Edit" v-hasPermi="['hrm:employee-skill:edit']" @click="openEdit(row)">修改</el-button>
            <el-button link type="danger" icon="Delete" v-hasPermi="['hrm:employee-skill:remove']" @click="handleDelete(row)">删除</el-button>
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

    <el-dialog v-model="dialogVisible" :title="dialogTitle" width="620px" append-to-body>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
        <el-row>
          <el-col :span="12">
            <el-form-item label="员工" prop="employeeId">
              <EmployeeSelect v-model="form.employeeId" :disabled="dialogMode === 'edit'" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="技能编码" prop="skillCode">
              <el-input v-model="form.skillCode" placeholder="技能编码" maxlength="32" :disabled="dialogMode === 'edit'" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="技能名称" prop="skillName">
              <el-input v-model="form.skillName" placeholder="技能名称" maxlength="100" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="技能等级" prop="skillLevel">
              <el-input v-model="form.skillLevel" placeholder="技能等级（如 L1/L2）" maxlength="20" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="证书编号" prop="certificateNo">
              <el-input v-model="form.certificateNo" placeholder="证书编号" maxlength="100" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="发证日期">
              <el-date-picker v-model="form.issueDate" type="date" placeholder="发证日期" value-format="YYYY-MM-DD" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="到期日期">
              <el-date-picker v-model="form.expiryDate" type="date" placeholder="到期日期" value-format="YYYY-MM-DD" style="width: 100%" />
            </el-form-item>
          </el-col>
        </el-row>
        <div class="hrm-form-tip">核验状态由「认证」动作（服务端盖章）变更，不在表单编辑范围内。</div>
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
