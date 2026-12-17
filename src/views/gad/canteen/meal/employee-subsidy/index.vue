<script setup name="GadCanteenEmployeeSubsidy" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  changeCanteenEmployeeSubsidyStatus,
  confirmCanteenEmployeeSubsidy,
  createCanteenEmployeeSubsidy,
  getCanteenEmployeeSubsidy,
  listCanteenEmployeeSubsidies,
  updateCanteenEmployeeSubsidy
} from '@/api/gad/canteen/meal/employee-subsidy'
import {
  CANTEEN_EMPLOYEE_SUBSIDY_SOURCE_OPTIONS,
  CANTEEN_EMPLOYEE_SUBSIDY_STATUS_OPTIONS,
  employeeSubsidySourceLabel,
  employeeSubsidyStatusLabel,
  employeeSubsidyStatusTagType,
  employeeSubsidyStatusTransitions,
  type CanteenEmployeeSubsidySourceType,
  type CanteenEmployeeSubsidyStatus,
  type CanteenEmployeeSubsidyVO
} from '@/types/gad/canteen/meal/employee-subsidy'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-07 员工餐厅补贴资格页（菜单组件 gad/canteen/meal/employee-subsidy/index）。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:canteen:employee-subsidy:list',
  query: 'gad:canteen:employee-subsidy:query',
  add: 'gad:canteen:employee-subsidy:add',
  edit: 'gad:canteen:employee-subsidy:edit',
  confirm: 'gad:canteen:employee-subsidy:confirm',
  status: 'gad:canteen:employee-subsidy:status'
} as const

function hasPermission(code: string): boolean {
  return checkPermi([code])
}

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

function isNumericId(value: string): boolean {
  return /^\d+$/.test(value)
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<CanteenEmployeeSubsidyVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  employeeId: '',
  subsidyRuleId: '',
  subsidyStatus: '',
  sourceType: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const employeeId = query.employeeId.trim()
  if (employeeId !== '' && !isNumericId(employeeId)) {
    ElMessage.warning('员工ID必须为数字')
    return
  }
  const subsidyRuleId = query.subsidyRuleId.trim()
  if (subsidyRuleId !== '' && !isNumericId(subsidyRuleId)) {
    ElMessage.warning('补贴标准ID必须为数字')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listCanteenEmployeeSubsidies({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      keyword: query.keyword.trim() || undefined,
      employeeId: employeeId || undefined,
      subsidyRuleId: subsidyRuleId || undefined,
      subsidyStatus: query.subsidyStatus || undefined,
      sourceType: query.sourceType || undefined
    })
    if (seq !== listRequestSeq) return
    rows.value = result.rows
    total.value = result.total
  } catch (error) {
    if (seq !== listRequestSeq) return
    rows.value = []
    total.value = 0
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === listRequestSeq) loading.value = false
  }
}

function handleQuery(): void {
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.keyword = ''
  query.employeeId = ''
  query.subsidyRuleId = ''
  query.subsidyStatus = ''
  query.sourceType = ''
  query.pageNum = 1
  void getList()
}

function handlePageChange(page: number): void {
  query.pageNum = page
  void getList()
}

function handleSizeChange(size: number): void {
  query.pageSize = size
  query.pageNum = 1
  void getList()
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<CanteenEmployeeSubsidyVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getCanteenEmployeeSubsidy(detailId.value, companyKey.value)
    if (seq !== detailRequestSeq) return
    detail.value = result
  } catch (error) {
    if (seq !== detailRequestSeq) return
    detail.value = null
    ElMessage.error(errorMessage(error))
    detailVisible.value = false
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

async function openDetail(row: CanteenEmployeeSubsidyVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看补贴资格详情的权限')
    return
  }
  detailId.value = row.id
  detail.value = null
  detailVisible.value = true
  await loadDetail()
}

function handleDetailVisibleChange(value: boolean): void {
  detailVisible.value = value
  if (!value) {
    detailRequestSeq += 1
    detailLoading.value = false
    detail.value = null
  }
}

// ---------------------------------------------------------------- 新建 / 编辑

interface SubsidyFormModel {
  employeeId: string
  employeeName: string
  subsidyRuleId: string
  validFrom: string
  validTo: string
  sourceType: CanteenEmployeeSubsidySourceType
  confirmedBy: string
  changeReason: string
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const currentId = ref('')
const formLoading = ref(false)
const formSubmitting = ref(false)
const formRef = ref<FormInstance>()

const form = reactive<SubsidyFormModel>({
  employeeId: '',
  employeeName: '',
  subsidyRuleId: '',
  validFrom: '',
  validTo: '',
  sourceType: 'MANUAL',
  confirmedBy: '',
  changeReason: ''
})

const rules = reactive<FormRules>({
  employeeId: [
    { required: true, message: '请输入员工ID', trigger: 'blur' },
    {
      validator: (_rule, value, callback) => {
        if (value !== undefined && value !== null && !isNumericId(String(value))) {
          callback(new Error('员工ID必须为数字'))
          return
        }
        callback()
      },
      trigger: 'blur'
    }
  ],
  employeeName: [
    { required: true, message: '请输入员工姓名', trigger: 'blur' },
    { max: 128, message: '姓名长度不能超过 128 个字符', trigger: 'blur' }
  ],
  subsidyRuleId: [
    { required: true, message: '请输入补贴标准ID', trigger: 'blur' },
    {
      validator: (_rule, value, callback) => {
        if (value !== undefined && value !== null && !isNumericId(String(value))) {
          callback(new Error('补贴标准ID必须为数字'))
          return
        }
        callback()
      },
      trigger: 'blur'
    }
  ],
  validFrom: [{ required: true, message: '请选择资格开始日期', trigger: 'change' }],
  validTo: [
    {
      validator: (_rule, value, callback) => {
        if (value && form.validFrom && String(value) < form.validFrom) {
          callback(new Error('资格结束日期不能早于开始日期'))
          return
        }
        callback()
      },
      trigger: 'change'
    }
  ],
  sourceType: [{ required: true, message: '请选择来源类型', trigger: 'change' }],
  confirmedBy: [
    {
      validator: (_rule, value, callback) => {
        if (formMode.value !== 'create') {
          callback()
          return
        }
        if (form.sourceType !== 'MANUAL' && (!value || String(value).trim() === '')) {
          callback(new Error('非手工来源必须填写确认人留痕'))
          return
        }
        if (value && String(value).trim() !== '' && !isNumericId(String(value).trim())) {
          callback(new Error('确认人ID必须为数字'))
          return
        }
        callback()
      },
      trigger: 'blur'
    }
  ]
})

function resetForm(): void {
  form.employeeId = ''
  form.employeeName = ''
  form.subsidyRuleId = ''
  form.validFrom = ''
  form.validTo = ''
  form.sourceType = 'MANUAL'
  form.confirmedBy = ''
  form.changeReason = ''
  formRef.value?.clearValidate()
}

function fillForm(data: CanteenEmployeeSubsidyVO): void {
  form.employeeId = data.employeeId ?? ''
  form.employeeName = data.employeeName ?? ''
  form.subsidyRuleId = data.subsidyRuleId ?? ''
  form.validFrom = data.validFrom ?? ''
  form.validTo = data.validTo ?? ''
  form.sourceType = (data.sourceType as CanteenEmployeeSubsidySourceType) || 'MANUAL'
  form.confirmedBy = ''
  form.changeReason = ''
  formRef.value?.clearValidate()
}

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增补贴资格权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法新增补贴资格')
    return
  }
  formMode.value = 'create'
  currentId.value = ''
  resetForm()
  formVisible.value = true
}

async function openEdit(row: CanteenEmployeeSubsidyVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑补贴资格权限')
    return
  }
  if (row.subsidyStatus !== 'ACTIVE' && row.subsidyStatus !== 'SUSPENDED') {
    ElMessage.warning('已失效或作废的员工补贴资格不允许修改')
    return
  }
  formMode.value = 'edit'
  currentId.value = row.id
  resetForm()
  fillForm(row)
  formVisible.value = true
  formLoading.value = true
  try {
    const result = await getCanteenEmployeeSubsidy(row.id, companyKey.value)
    if (formMode.value === 'edit' && currentId.value === row.id) {
      fillForm(result)
    }
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formLoading.value = false
  }
}

async function submitForm(): Promise<void> {
  if (!formRef.value) return
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法保存补贴资格')
    return
  }
  formSubmitting.value = true
  try {
    if (formMode.value === 'create') {
      await createCanteenEmployeeSubsidy({
        companyId: companyKey.value,
        employeeId: form.employeeId.trim(),
        employeeName: form.employeeName.trim(),
        subsidyRuleId: form.subsidyRuleId.trim(),
        validFrom: form.validFrom,
        validTo: form.validTo || null,
        sourceType: form.sourceType,
        confirmedBy: form.confirmedBy.trim() || null,
        changeReason: form.changeReason.trim() || null
      })
      ElMessage.success('员工补贴资格已创建')
    } else {
      await updateCanteenEmployeeSubsidy(currentId.value, {
        companyId: companyKey.value,
        employeeId: form.employeeId.trim(),
        employeeName: form.employeeName.trim(),
        subsidyRuleId: form.subsidyRuleId.trim(),
        validFrom: form.validFrom,
        validTo: form.validTo || null,
        sourceType: form.sourceType,
        changeReason: form.changeReason.trim() || null
      })
      ElMessage.success('员工补贴资格已更新')
    }
    formVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 确认

const confirmVisible = ref(false)
const confirmSubmitting = ref(false)
const confirmRow = ref<CanteenEmployeeSubsidyVO | null>(null)
const confirmReason = ref('')

function openConfirm(row: CanteenEmployeeSubsidyVO): void {
  if (!hasPermission(PERM.confirm)) {
    ElMessage.warning('当前用户没有确认补贴资格权限')
    return
  }
  if (row.subsidyStatus === 'EXPIRED' || row.subsidyStatus === 'REVOKED') {
    ElMessage.warning('已失效或作废的员工补贴资格不允许确认')
    return
  }
  if (row.confirmedBy || row.confirmedAt) {
    ElMessage.warning('员工补贴资格已确认')
    return
  }
  confirmRow.value = row
  confirmReason.value = ''
  confirmVisible.value = true
}

async function submitConfirm(): Promise<void> {
  if (!confirmRow.value) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法确认')
    return
  }
  confirmSubmitting.value = true
  try {
    await confirmCanteenEmployeeSubsidy(confirmRow.value.id, {
      companyId: companyKey.value,
      reason: confirmReason.value.trim() || undefined
    })
    ElMessage.success('员工补贴资格已确认')
    confirmVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    confirmSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 状态变更

const statusVisible = ref(false)
const statusSubmitting = ref(false)
const statusRow = ref<CanteenEmployeeSubsidyVO | null>(null)
const statusTargets = ref<CanteenEmployeeSubsidyStatus[]>([])
const statusForm = reactive<{ targetStatus: CanteenEmployeeSubsidyStatus | ''; reason: string }>({
  targetStatus: '',
  reason: ''
})

function openStatus(row: CanteenEmployeeSubsidyVO): void {
  if (!hasPermission(PERM.status)) {
    ElMessage.warning('当前用户没有变更补贴资格状态的权限')
    return
  }
  const targets = employeeSubsidyStatusTransitions(row.subsidyStatus)
  if (targets.length === 0) {
    ElMessage.warning('当前状态不允许变更')
    return
  }
  statusRow.value = row
  statusTargets.value = targets
  statusForm.targetStatus = targets[0]
  statusForm.reason = ''
  statusVisible.value = true
}

async function submitStatus(): Promise<void> {
  if (!statusRow.value) return
  if (statusForm.targetStatus === '') {
    ElMessage.warning('请选择目标状态')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法变更状态')
    return
  }
  statusSubmitting.value = true
  try {
    await changeCanteenEmployeeSubsidyStatus(statusRow.value.id, {
      companyId: companyKey.value,
      targetStatus: statusForm.targetStatus,
      reason: statusForm.reason.trim() || undefined
    })
    ElMessage.success('补贴资格状态已变更')
    statusVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    statusSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  formVisible.value = false
  detailVisible.value = false
  confirmVisible.value = false
  statusVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
  rows.value = []
  total.value = 0
  query.pageNum = 1
  if (value !== '') {
    void getList()
  }
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="canteen-page app-container">

    <el-card shadow="never" class="canteen-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="80"
            placeholder="员工姓名/关键字"
            style="width: 170px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="员工">
          <GadRefInput v-model="query.employeeId" kind="employee" :company-id="companyKey" clearable placeholder="请选择员工" style="width: 140px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="补贴标准ID">
          <el-input
            v-model="query.subsidyRuleId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 140px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.subsidyStatus" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in CANTEEN_EMPLOYEE_SUBSIDY_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="来源">
          <el-select v-model="query.sourceType" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in CANTEEN_EMPLOYEE_SUBSIDY_SOURCE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" @click="handleQuery">查询</el-button>
          <el-button @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never">
      <template #header>
        <div class="canteen-page__toolbar">
          <span class="canteen-page__title">员工补贴资格</span>
          <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
            新增补贴资格
          </el-button>
        </div>
      </template>

      <el-table v-loading="loading" :data="rows" border stripe row-key="id" empty-text="暂无补贴资格">
        <el-table-column label="员工" prop="employeeId" width="110" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="employee" :value="row.employeeId" :company-id="companyKey" /></template></el-table-column>
        <el-table-column label="员工姓名" prop="employeeName" min-width="120" show-overflow-tooltip />
        <el-table-column label="补贴标准ID" prop="subsidyRuleId" width="120" show-overflow-tooltip />
        <el-table-column label="开始日期" prop="validFrom" width="120" />
        <el-table-column label="结束日期" width="120">
          <template #default="{ row }">
            {{ row.validTo || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="employeeSubsidyStatusTagType(row.subsidyStatus)" size="small">
              {{ employeeSubsidyStatusLabel(row.subsidyStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="来源" width="100" align="center">
          <template #default="{ row }">
            {{ employeeSubsidySourceLabel(row.sourceType) }}
          </template>
        </el-table-column>
        <el-table-column label="确认人" width="110">
          <template #default="{ row }">
            <GadRefLabel kind="person" :value="row.confirmedBy" :company-id="companyKey" />
          </template>
        </el-table-column>
        <el-table-column label="确认时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.confirmedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="更新时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.updatedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="260" fixed="right">
          <template #default="{ row }">
            <el-button
              v-if="hasPermission(PERM.query)"
              link
              type="primary"
              size="small"
              @click="openDetail(row)"
            >
              查看
            </el-button>
            <el-button
              v-if="hasPermission(PERM.edit) && (row.subsidyStatus === 'ACTIVE' || row.subsidyStatus === 'SUSPENDED')"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.confirm) && !row.confirmedBy && !row.confirmedAt && row.subsidyStatus !== 'EXPIRED' && row.subsidyStatus !== 'REVOKED'"
              link
              type="success"
              size="small"
              @click="openConfirm(row)"
            >
              确认
            </el-button>
            <el-button
              v-if="hasPermission(PERM.status) && employeeSubsidyStatusTransitions(row.subsidyStatus).length > 0"
              link
              type="warning"
              size="small"
              @click="openStatus(row)"
            >
              状态变更
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="canteen-page__pagination">
        <el-pagination
          :current-page="query.pageNum"
          :page-size="query.pageSize"
          :total="total"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next, jumper"
          @size-change="handleSizeChange"
          @current-change="handlePageChange"
        />
      </div>
    </el-card>

    <el-dialog
      v-model="formVisible"
      :title="formMode === 'create' ? '新增补贴资格' : '编辑补贴资格'"
      width="680px"
      :close-on-click-modal="false"
      destroy-on-close
    >
      <el-form ref="formRef" v-loading="formLoading" :model="form" :rules="rules" label-width="110px">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="员工" prop="employeeId">
              <GadRefInput v-model="form.employeeId" kind="employee" :company-id="companyKey" clearable placeholder="请选择员工" :disabled="formMode === 'edit'" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="员工姓名" prop="employeeName">
              <el-input v-model="form.employeeName" maxlength="128" placeholder="员工姓名" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="补贴标准ID" prop="subsidyRuleId">
              <el-input
                v-model="form.subsidyRuleId"
                maxlength="19"
                :disabled="formMode === 'edit'"
                placeholder="数字ID"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="来源类型" prop="sourceType">
              <el-select v-model="form.sourceType" :disabled="formMode === 'edit'" style="width: 100%">
                <el-option
                  v-for="item in CANTEEN_EMPLOYEE_SUBSIDY_SOURCE_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="开始日期" prop="validFrom">
              <el-date-picker
                v-model="form.validFrom"
                type="date"
                value-format="YYYY-MM-DD"
                placeholder="资格开始日期"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="结束日期" prop="validTo">
              <el-date-picker
                v-model="form.validTo"
                type="date"
                value-format="YYYY-MM-DD"
                placeholder="选填"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col v-if="formMode === 'create'" :span="12">
            <el-form-item label="确认人" prop="confirmedBy">
              <GadRefInput v-model="form.confirmedBy" kind="user" :company-id="companyKey" clearable placeholder="请选择确认人" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="变更原因">
              <el-input
                v-model="form.changeReason"
                type="textarea"
                :rows="2"
                maxlength="1000"
                show-word-limit
                placeholder="选填"
              />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
      <template #footer>
        <el-button @click="formVisible = false">取消</el-button>
        <el-button type="primary" :loading="formSubmitting" @click="submitForm">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="confirmVisible" title="确认补贴资格" width="460px" destroy-on-close>
      <el-form label-width="90px">
        <el-form-item label="员工">
          <span v-if="confirmRow?.employeeName">{{ confirmRow.employeeName }}</span>
          <GadRefLabel v-else kind="employee" :value="confirmRow?.employeeId" :company-id="companyKey" />
        </el-form-item>
        <el-form-item label="确认原因">
          <el-input
            v-model="confirmReason"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="选填"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="confirmVisible = false">取消</el-button>
        <el-button type="primary" :loading="confirmSubmitting" @click="submitConfirm">确定</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="statusVisible" title="补贴资格状态变更" width="460px" destroy-on-close>
      <el-form label-width="90px">
        <el-form-item label="当前状态">
          <el-tag :type="employeeSubsidyStatusTagType(statusRow?.subsidyStatus)" size="small">
            {{ employeeSubsidyStatusLabel(statusRow?.subsidyStatus) }}
          </el-tag>
        </el-form-item>
        <el-form-item label="目标状态" required>
          <el-select v-model="statusForm.targetStatus" style="width: 100%">
            <el-option
              v-for="item in statusTargets"
              :key="item"
              :label="employeeSubsidyStatusLabel(item)"
              :value="item"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="变更原因">
          <el-input
            v-model="statusForm.reason"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="选填"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="statusVisible = false">取消</el-button>
        <el-button type="primary" :loading="statusSubmitting" @click="submitStatus">确定</el-button>
      </template>
    </el-dialog>

    <el-drawer
      :model-value="detailVisible"
      title="补贴资格详情"
      size="600px"
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="资格ID">{{ detail.id }}</el-descriptions-item>
          <el-descriptions-item label="员工"><GadRefLabel kind="employee" :value="detail.employeeId" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="员工姓名">{{ detail.employeeName }}</el-descriptions-item>
          <el-descriptions-item label="补贴标准ID">{{ detail.subsidyRuleId }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="employeeSubsidyStatusTagType(detail.subsidyStatus)" size="small">
              {{ employeeSubsidyStatusLabel(detail.subsidyStatus) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="开始日期">{{ detail.validFrom || '—' }}</el-descriptions-item>
          <el-descriptions-item label="结束日期">{{ detail.validTo || '—' }}</el-descriptions-item>
          <el-descriptions-item label="来源类型">{{ employeeSubsidySourceLabel(detail.sourceType) }}</el-descriptions-item>
          <el-descriptions-item label="确认人"><GadRefLabel kind="person" :value="detail.confirmedBy" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="确认时间">{{ formatDateTime(detail.confirmedAt) }}</el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
          <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
        </el-descriptions>
        <el-empty v-else description="暂无详情" />
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.canteen-page__alert {
  margin-bottom: 12px;
}

.canteen-page__filter {
  margin-bottom: 12px;
}

.canteen-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.canteen-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.canteen-page__title {
  font-size: 15px;
  font-weight: 600;
}

.canteen-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
</style>
