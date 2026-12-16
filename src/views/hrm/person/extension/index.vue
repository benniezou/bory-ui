<script setup lang="ts" name="HrmEmployeeExtension">
/**
 * HRM 员工扩展信息
 *
 * 降级说明：后端仅提供按员工查询（GET /hrm/employee-extension/{employeeId}）与按员工 upsert 保存，
 * 无分页列表端点，因此本页采用「选员工 -> 展示单条记录」的形态，非标准列表页。
 *
 * bankAccountEncrypted 编辑留空 = 不修改：后端保存为整体覆盖语义（null 会清空），
 * 因此提交时若留空则回填原值。
 */
import type { FormInstance, FormRules } from 'element-plus'
import type { Extension, ExtensionSaveDTO } from '@/types/api/hrm'
import { getEmployeeExtension, saveEmployeeExtension } from '@/api/hrm/person/extension'
import { maskBankAccount } from '../../common/utils'
import EmployeeSelect from '../../common/components/EmployeeSelect.vue'

const { proxy } = getCurrentInstance() as any

const selectedEmployeeId = ref<string | null>(null)
const record = ref<Extension | null>(null)
const loading = ref(false)
const searched = ref(false)

function loadExtension() {
  if (!selectedEmployeeId.value) {
    proxy.$modal.msgWarning('请先选择员工')
    return
  }
  loading.value = true
  getEmployeeExtension(selectedEmployeeId.value)
    .then((res) => {
      record.value = res.data || null
      searched.value = true
    })
    .finally(() => {
      loading.value = false
    })
}

function handleQuery() {
  loadExtension()
}

function handleReset() {
  selectedEmployeeId.value = null
  record.value = null
  searched.value = false
}

/* ==================== 编辑（upsert） ==================== */

const dialogVisible = ref(false)
const submitting = ref(false)
const formRef = ref<FormInstance>()
const originalBankAccount = ref<string | null>(null)

const form = reactive({
  educationLevel: '',
  graduateSchool: '',
  major: '',
  address: '',
  emergencyContact: '',
  emergencyPhone: '',
  bankAccountEncrypted: '',
  bankName: '',
  remark: ''
})

const rules: FormRules = {
  emergencyPhone: [
    {
      pattern: /^[0-9+\-\s]{0,30}$/,
      message: '应急联系电话格式不正确',
      trigger: 'blur'
    }
  ],
  address: [{ max: 255, message: '地址长度不能超过255个字符', trigger: 'blur' }],
  graduateSchool: [{ max: 100, message: '毕业院校长度不能超过100个字符', trigger: 'blur' }],
  major: [{ max: 100, message: '专业长度不能超过100个字符', trigger: 'blur' }],
  remark: [{ max: 500, message: '备注长度不能超过500个字符', trigger: 'blur' }]
}

const bankHint = computed(() =>
  originalBankAccount.value
    ? '银行账号已存在，留空表示不修改；输入新值将整体覆盖。'
    : '当前未登记银行账号；V1 原样存储。'
)

function openEdit() {
  if (!selectedEmployeeId.value) return
  const data = record.value
  form.educationLevel = data?.educationLevel || ''
  form.graduateSchool = data?.graduateSchool || ''
  form.major = data?.major || ''
  form.address = data?.address || ''
  form.emergencyContact = data?.emergencyContact || ''
  form.emergencyPhone = data?.emergencyPhone || ''
  form.bankAccountEncrypted = ''
  form.bankName = data?.bankName || ''
  form.remark = data?.remark || ''
  originalBankAccount.value = data?.bankAccountEncrypted || null
  dialogVisible.value = true
}

function submitForm() {
  formRef.value?.validate((valid: boolean) => {
    if (!valid) return
    submitting.value = true
    // 留空 = 不修改：回填原值（后端为整体覆盖语义）
    const bank = form.bankAccountEncrypted.trim() ? form.bankAccountEncrypted.trim() : originalBankAccount.value
    const payload: ExtensionSaveDTO = {
      employeeId: selectedEmployeeId.value as string,
      educationLevel: form.educationLevel || null,
      graduateSchool: form.graduateSchool || null,
      major: form.major || null,
      address: form.address || null,
      emergencyContact: form.emergencyContact || null,
      emergencyPhone: form.emergencyPhone || null,
      bankAccountEncrypted: bank || null,
      bankName: form.bankName || null,
      remark: form.remark || null
    }
    saveEmployeeExtension(payload)
      .then(() => {
        proxy.$modal.msgSuccess('扩展信息已保存')
        dialogVisible.value = false
        loadExtension()
      })
      .finally(() => (submitting.value = false))
  })
}
</script>

<template>
  <div class="app-container">
    <el-card shadow="never">
      <el-form :inline="true">
        <el-form-item label="员工" required>
          <div style="width: 240px">
            <EmployeeSelect v-model="selectedEmployeeId" placeholder="搜索并选择员工" />
          </div>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" icon="Search" :loading="loading" @click="handleQuery">查询</el-button>
          <el-button icon="Refresh" @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>

      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="mb8"
        title="后端未提供扩展信息分页端点，本页为「按员工查询」形态；保存为按员工 upsert（不存在则创建）"
      />

      <el-row :gutter="10" class="mb8" v-if="selectedEmployeeId">
        <el-col :span="1.5">
          <el-button type="primary" plain icon="Edit" v-hasPermi="['hrm:employee-extension:edit']" @click="openEdit">
            {{ record ? '编辑扩展信息' : '登记扩展信息' }}
          </el-button>
        </el-col>
      </el-row>

      <el-empty v-if="searched && !record" description="该员工尚未登记扩展信息" />
      <el-descriptions v-else-if="record" :column="2" border size="small">
        <el-descriptions-item label="学历">{{ record.educationLevel || '-' }}</el-descriptions-item>
        <el-descriptions-item label="毕业院校">{{ record.graduateSchool || '-' }}</el-descriptions-item>
        <el-descriptions-item label="专业">{{ record.major || '-' }}</el-descriptions-item>
        <el-descriptions-item label="住址">{{ record.address || '-' }}</el-descriptions-item>
        <el-descriptions-item label="紧急联系人">{{ record.emergencyContact || '-' }}</el-descriptions-item>
        <el-descriptions-item label="紧急联系电话">{{ record.emergencyPhone || '-' }}</el-descriptions-item>
        <el-descriptions-item label="开户银行">{{ record.bankName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="银行账号">{{ maskBankAccount(record.bankAccountEncrypted) }}</el-descriptions-item>
        <el-descriptions-item label="备注" :span="2">{{ record.remark || '-' }}</el-descriptions-item>
      </el-descriptions>
      <el-empty v-else description="请选择员工后查询扩展信息" />
    </el-card>

    <el-dialog v-model="dialogVisible" title="保存扩展信息" width="640px" append-to-body>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="110px">
        <el-row>
          <el-col :span="12">
            <el-form-item label="学历">
              <el-input v-model="form.educationLevel" placeholder="学历" maxlength="30" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="毕业院校" prop="graduateSchool">
              <el-input v-model="form.graduateSchool" placeholder="毕业院校" maxlength="100" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="专业" prop="major">
              <el-input v-model="form.major" placeholder="专业" maxlength="100" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="住址" prop="address">
              <el-input v-model="form.address" placeholder="住址" maxlength="255" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="紧急联系人">
              <el-input v-model="form.emergencyContact" placeholder="紧急联系人" maxlength="50" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="紧急联系电话" prop="emergencyPhone">
              <el-input v-model="form.emergencyPhone" placeholder="紧急联系电话" maxlength="30" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="开户银行">
              <el-input v-model="form.bankName" placeholder="开户银行" maxlength="100" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="银行账号">
              <el-input
                v-model="form.bankAccountEncrypted"
                type="password"
                show-password
                placeholder="留空表示不修改"
                maxlength="64"
              />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="备注" prop="remark">
              <el-input v-model="form.remark" type="textarea" :rows="2" placeholder="备注" maxlength="500" show-word-limit />
            </el-form-item>
          </el-col>
        </el-row>
        <el-alert :title="bankHint" type="warning" :closable="false" show-icon />
      </el-form>
      <template #footer>
        <el-button type="primary" :loading="submitting" @click="submitForm">确 定</el-button>
        <el-button @click="dialogVisible = false">取 消</el-button>
      </template>
    </el-dialog>
  </div>
</template>
