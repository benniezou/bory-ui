<script setup lang="ts" name="HrmEmployee">
/**
 * HRM 员工管理（列表 + 新增/编辑 + 详情跳转）
 *
 * - 人员类别创建后冻结（编辑态只读）；employeeNo 由服务端按类别取号
 * - 证件号仅表单录入明文（idNo），列表只展示 idNoMasked；编辑时留空表示不修改证件信息
 * - 用户冻结规则：HRM 人员无账号，本页不存在任何账号列/账号输入
 * - 详情跳转 employee/detail.vue（隐藏路由 /hrm/employee-detail?id=）
 */
import { ElMessageBox } from 'element-plus'
import type { FormInstance, FormRules } from 'element-plus'
import type { HrmEmployeeQuery, HrmEmployeeSaveDTO, HrmEmployeeVo } from '@/types/api/hrm'
import { addEmployee, delEmployee, listEmployee, updateEmployee } from '@/api/hrm/employee'

const { proxy } = getCurrentInstance() as any
const router = useRouter()

const PERSON_CATEGORIES = [
  { value: 'EMPLOYEE', label: '正式员工' },
  { value: 'LABOR', label: '劳务人员' }
]
const GENDERS = [
  { value: 'MALE', label: '男' },
  { value: 'FEMALE', label: '女' },
  { value: 'OTHER', label: '其他' }
]

const personCategoryLabel = (v?: string) => PERSON_CATEGORIES.find((c) => c.value === v)?.label || v || '-'
const genderLabel = (v?: string | null) => GENDERS.find((g) => g.value === v)?.label || v || '-'

const list = ref<HrmEmployeeVo[]>([])
const loading = ref(false)
const total = ref(0)
const queryRef = ref<FormInstance>()
const query = reactive<HrmEmployeeQuery>({
  pageNum: 1,
  pageSize: 10,
  employeeNo: undefined,
  employeeName: undefined,
  personCategory: undefined,
  employeeStatus: undefined
})

function getList() {
  loading.value = true
  listEmployee(query)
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

function goDetail(row: HrmEmployeeVo) {
  router.push({ path: '/hrm/employee-detail', query: { id: row.id } })
}

/* ==================== 新增 / 编辑 ==================== */

const dialogVisible = ref(false)
const dialogMode = ref<'create' | 'edit'>('create')
const submitting = ref(false)
const formRef = ref<FormInstance>()

const form = reactive({
  id: undefined as string | undefined,
  employeeName: '',
  personCategory: 'EMPLOYEE' as 'EMPLOYEE' | 'LABOR',
  gender: null as string | null,
  birthday: null as string | null,
  mobile: '',
  email: '',
  idType: '',
  idNo: '',
  nationality: '',
  remark: ''
})

const rules: FormRules = {
  employeeName: [
    { required: true, message: '姓名不能为空', trigger: 'blur' },
    { max: 100, message: '姓名长度不能超过100个字符', trigger: 'blur' }
  ],
  personCategory: [{ required: true, message: '人员类别不能为空', trigger: 'change' }],
  mobile: [{ max: 30, message: '手机号长度不能超过30个字符', trigger: 'blur' }],
  email: [
    { type: 'email', message: '邮箱格式不正确', trigger: 'blur' },
    { max: 100, message: '邮箱长度不能超过100个字符', trigger: 'blur' }
  ],
  idType: [{ max: 20, message: '证件类型长度不能超过20个字符', trigger: 'blur' }],
  idNo: [{ max: 512, message: '证件号长度不能超过512个字符', trigger: 'blur' }],
  nationality: [{ max: 50, message: '国籍长度不能超过50个字符', trigger: 'blur' }],
  remark: [{ max: 500, message: '备注长度不能超过500个字符', trigger: 'blur' }]
}

const dialogTitle = computed(() => (dialogMode.value === 'create' ? '新增员工' : '编辑员工'))

function resetForm() {
  form.id = undefined
  form.employeeName = ''
  form.personCategory = 'EMPLOYEE'
  form.gender = null
  form.birthday = null
  form.mobile = ''
  form.email = ''
  form.idType = ''
  form.idNo = ''
  form.nationality = ''
  form.remark = ''
  proxy.resetForm('formRef')
}

function openCreate() {
  dialogMode.value = 'create'
  resetForm()
  dialogVisible.value = true
}

function openEdit(row: HrmEmployeeVo) {
  dialogMode.value = 'edit'
  resetForm()
  form.id = row.id
  form.employeeName = row.employeeName
  form.personCategory = row.personCategory
  form.gender = row.gender
  form.birthday = row.birthday
  form.mobile = row.mobile || ''
  form.email = row.email || ''
  form.idType = row.idType || ''
  form.nationality = row.nationality || ''
  form.remark = row.remark || ''
  dialogVisible.value = true
}

function submitForm() {
  formRef.value?.validate((valid: boolean) => {
    if (!valid) return
    submitting.value = true
    const payload: HrmEmployeeSaveDTO = {
      id: form.id,
      employeeName: form.employeeName.trim(),
      personCategory: form.personCategory,
      gender: form.gender || null,
      birthday: form.birthday || null,
      mobile: form.mobile || null,
      email: form.email || null,
      idType: form.idType || null,
      // 编辑时留空 = 不修改证件相关列（后端 update 仅当非空且变化才重算 HMAC）
      idNo: form.idNo ? form.idNo.trim() : null,
      nationality: form.nationality || null,
      remark: form.remark || null
    }
    const action = dialogMode.value === 'create' ? addEmployee(payload) : updateEmployee(payload)
    action
      .then(() => {
        proxy.$modal.msgSuccess(dialogMode.value === 'create' ? '员工已新增' : '员工已更新')
        dialogVisible.value = false
        getList()
      })
      .finally(() => {
        submitting.value = false
      })
  })
}

function handleDelete(row: HrmEmployeeVo) {
  ElMessageBox.confirm(`确认删除员工「${row.employeeName}」？存在在职用工关系时后端将拒绝删除。`, '删除员工', {
    type: 'warning',
    confirmButtonText: '确定',
    cancelButtonText: '取消'
  })
    .then(() => delEmployee(row.id))
    .then(() => {
      proxy.$modal.msgSuccess('员工已删除')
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
        <el-form-item label="工号" prop="employeeNo">
          <el-input v-model="query.employeeNo" placeholder="工号" clearable style="width: 140px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="姓名" prop="employeeName">
          <el-input v-model="query.employeeName" placeholder="姓名" clearable style="width: 140px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="人员类别" prop="personCategory">
          <el-select v-model="query.personCategory" placeholder="全部" clearable style="width: 130px">
            <el-option v-for="c in PERSON_CATEGORIES" :key="c.value" :label="c.label" :value="c.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="状态" prop="employeeStatus">
          <el-select v-model="query.employeeStatus" placeholder="全部" clearable style="width: 120px">
            <el-option label="在职" value="ACTIVE" />
            <el-option label="离职" value="INACTIVE" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
          <el-button icon="Refresh" @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>

      <el-row :gutter="10" class="mb8">
        <el-col :span="1.5">
          <el-button type="primary" plain icon="Plus" v-hasPermi="['hrm:employee:add']" @click="openCreate">新增</el-button>
        </el-col>
      </el-row>

      <el-table v-loading="loading" :data="list" border size="small">
        <el-table-column prop="employeeNo" label="工号" width="120" />
        <el-table-column prop="employeeName" label="姓名" min-width="110" show-overflow-tooltip />
        <el-table-column label="人员类别" width="100" align="center">
          <template #default="{ row }">{{ personCategoryLabel(row.personCategory) }}</template>
        </el-table-column>
        <el-table-column label="性别" width="70" align="center">
          <template #default="{ row }">{{ genderLabel(row.gender) }}</template>
        </el-table-column>
        <el-table-column prop="mobile" label="手机号" width="130" show-overflow-tooltip />
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag size="small" :type="row.employeeStatus === 'ACTIVE' ? 'success' : 'info'">
              {{ row.employeeStatus === 'ACTIVE' ? '在职' : '离职' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="200" fixed="right" align="center">
          <template #default="{ row }">
            <el-button link type="primary" icon="View" @click="goDetail(row)">详情</el-button>
            <el-button link type="primary" icon="Edit" v-hasPermi="['hrm:employee:edit']" @click="openEdit(row)">修改</el-button>
            <el-button link type="danger" icon="Delete" v-hasPermi="['hrm:employee:remove']" @click="handleDelete(row)">删除</el-button>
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
      <el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
        <el-row>
          <el-col :span="12">
            <el-form-item label="姓名" prop="employeeName">
              <el-input v-model="form.employeeName" placeholder="请输入姓名" maxlength="100" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="人员类别" prop="personCategory">
              <!-- 人员类别创建后冻结（EmployeeServiceImpl.update 强制写回原值） -->
              <el-radio-group v-model="form.personCategory" :disabled="dialogMode === 'edit'">
                <el-radio v-for="c in PERSON_CATEGORIES" :key="c.value" :value="c.value">{{ c.label }}</el-radio>
              </el-radio-group>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="性别">
              <el-select v-model="form.gender" placeholder="请选择" clearable style="width: 100%">
                <el-option v-for="g in GENDERS" :key="g.value" :label="g.label" :value="g.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="出生日期">
              <el-date-picker
                v-model="form.birthday"
                type="date"
                placeholder="出生日期"
                value-format="YYYY-MM-DD"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="手机号" prop="mobile">
              <el-input v-model="form.mobile" placeholder="手机号" maxlength="30" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="邮箱" prop="email">
              <el-input v-model="form.email" placeholder="邮箱" maxlength="100" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="证件类型" prop="idType">
              <el-input v-model="form.idType" placeholder="如 ID_CARD / PASSPORT" maxlength="20" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="证件号" prop="idNo">
              <el-input
                v-model="form.idNo"
                :placeholder="dialogMode === 'edit' ? '留空表示不修改证件信息' : '请输入证件号（明文，服务端加密存储）'"
                maxlength="512"
                show-password
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="国籍" prop="nationality">
              <el-input v-model="form.nationality" placeholder="国籍" maxlength="50" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="备注" prop="remark">
              <el-input v-model="form.remark" type="textarea" :rows="2" placeholder="备注" maxlength="500" show-word-limit />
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
</style>
