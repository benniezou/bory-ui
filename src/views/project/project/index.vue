<script setup lang="ts" name="ProjectList">
/**
 * 项目列表（项目档案）
 *
 * - 点击项目名称/编号进入项目工作台（/project/detail/:id），不使用编辑弹窗承载详情
 * - 支持项目编号/名称/状态/优先级/负责人与「我的项目」切换
 * - 项目编号由编码中心发号；编辑回传 version；状态动作与后端状态机一致
 */
import { ElMessageBox } from 'element-plus'
import { useRoute, useRouter } from 'vue-router'
import type { PmProject, PmProjectQuery } from '@/types/api/pm/project'
import type { MaterialOption } from '@/types/api/material/info'
import type { Customer } from '@/types/api/customer/info'
import {
  addProject,
  changeProjectStatus,
  delProject,
  listMyProject,
  listProject,
  updateProject,
} from '@/api/pm/project'
import { listMaterialOptions } from '@/api/material/info'
import { useUserOptions } from '../shared/useUserOptions'
import { dictLabel, isProjectDelayed, toDateText } from '../shared/utils'

const { proxy } = getCurrentInstance() as any
const router = useRouter()
const route = useRoute()
const { users, userName } = useUserOptions()
const {
  erp_pm_project_status,
  erp_pm_priority,
  erp_pm_project_source,
  erp_pm_closure_status,
  erp_pm_project_type,
  erp_pm_status_action,
} = useDict(
  'erp_pm_project_status',
  'erp_pm_priority',
  'erp_pm_project_source',
  'erp_pm_closure_status',
  'erp_pm_project_type',
  'erp_pm_status_action',
)

const loading = ref(false)
const list = ref<PmProject[]>([])
const total = ref(0)
const queryRef = ref()
const query = reactive<PmProjectQuery>({
  pageNum: 1,
  pageSize: 10,
  projectNo: undefined,
  projectName: undefined,
  status: undefined,
  priority: undefined,
  ownerUserId: undefined,
})
const myOnly = ref(false)

function getList() {
  loading.value = true
  const request = myOnly.value ? listMyProject : listProject
  request(query)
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
  proxy?.resetForm('queryRef')
  Object.assign(query, {
    pageNum: 1,
    pageSize: 10,
    projectNo: undefined,
    projectName: undefined,
    status: undefined,
    priority: undefined,
    ownerUserId: undefined,
  })
  myOnly.value = false
  getList()
}

/* ==================== 新增/编辑 ==================== */

const formVisible = ref(false)
const formSubmitting = ref(false)
const formRef = ref()
const form = reactive<PmProject>({})
const planRange = ref<[string, string] | undefined>()
const currencyOptions = ['CNY', 'USD', 'EUR', 'HKD', 'JPY', 'GBP'].map((value) => ({ label: value, value }))
const formRules = {
  projectName: [{ required: true, message: '项目名称不能为空', trigger: 'blur' }],
}

const productOptions = ref<MaterialOption[]>([])
const productLoading = ref(false)

function searchProducts(keyword?: string) {
  const text = keyword?.trim()
  productLoading.value = true
  const request = text
    ? [listMaterialOptions({ materialCode: text }), listMaterialOptions({ materialName: text })]
    : [listMaterialOptions()]
  Promise.all(request)
    .then((results) => {
      const map = new Map<string, MaterialOption>()
      results.forEach((res) => (res.data || []).forEach((item) => map.set(item.id!, item)))
      productOptions.value = Array.from(map.values())
    })
    .finally(() => {
      productLoading.value = false
    })
}

function handleCustomerChange(customer?: Customer) {
  form.customerCode = customer?.customerCode
  form.customerName = customer?.customerName
}

function handleProductChange(productId?: string) {
  const hit = productOptions.value.find((item: MaterialOption) => item.id === productId)
  form.productCode = hit?.materialCode
  form.productName = hit?.materialName
}

function resetProjectForm() {
  Object.assign(form, {
    id: undefined,
    projectNo: undefined,
    projectName: '',
    projectTypeCode: 'GENERAL',
    projectSource: undefined,
    customerId: undefined,
    customerCode: undefined,
    customerName: undefined,
    productId: undefined,
    productCode: undefined,
    productName: undefined,
    priority: 'NORMAL',
    ownerUserId: undefined,
    baseCurrency: 'CNY',
    planStartDate: undefined,
    planEndDate: undefined,
    description: undefined,
    version: undefined,
  })
  planRange.value = undefined
  searchProducts()
}

function openCreate() {
  resetProjectForm()
  formVisible.value = true
  nextTick(() => formRef.value?.clearValidate())
}

function openEdit(row: PmProject) {
  Object.assign(form, row)
  planRange.value = row.planStartDate && row.planEndDate ? [row.planStartDate, row.planEndDate] : undefined
  searchProducts()
  formVisible.value = true
  nextTick(() => formRef.value?.clearValidate())
}

function submitForm() {
  formRef.value
    .validate()
    .catch(() => false)
    .then((valid: boolean) => {
      if (!valid) return
      form.planStartDate = planRange.value?.[0]
      form.planEndDate = planRange.value?.[1]
      formSubmitting.value = true
      const payload: PmProject = { ...form }
      const request = payload.id ? updateProject(payload) : addProject(payload)
      request
        .then(() => {
          proxy?.$modal.msgSuccess(payload.id ? '项目已更新' : '项目已创建，编号由系统生成')
          formVisible.value = false
          getList()
        })
        .finally(() => {
          formSubmitting.value = false
        })
    })
}

/* ==================== 状态动作 / 删除 ==================== */

interface StatusAction {
  label: string
  value: string
  needReason?: boolean
}

function statusActions(status?: string): StatusAction[] {
  switch (status) {
    case 'DRAFT':
      return [
        { label: '启动项目', value: 'SUBMIT' },
        { label: '取消项目', value: 'CANCEL', needReason: true },
      ]
    case 'ACTIVE':
      return [
        { label: '暂停项目', value: 'PAUSE', needReason: true },
        { label: '取消项目', value: 'CANCEL', needReason: true },
      ]
    case 'ON_HOLD':
      return [
        { label: '恢复项目', value: 'RESUME' },
        { label: '取消项目', value: 'CANCEL', needReason: true },
      ]
    default:
      return []
  }
}

function handleStatusCommand(command: string, row: PmProject) {
  const action = statusActions(row.status).find((item) => item.value === command)
  if (!action) return
  const submit = (reason?: string) =>
    changeProjectStatus(row.id!, { action: action.value, reason }).then(() => {
      proxy?.$modal.msgSuccess(`${action.label}成功`)
      getList()
    })
  if (action.needReason) {
    ElMessageBox.prompt(`请输入${action.label}原因`, `${action.label} - ${row.projectNo || row.projectName || ''}`, {
      inputType: 'textarea',
      inputPlaceholder: '原因将写入项目状态履历',
      inputValidator: (value: string) => (value && value.trim() ? true : '原因不能为空'),
    })
      .then(({ value }: { value: string }) => submit(value))
      .catch(() => {})
  } else {
    proxy?.$modal
      .confirm(`是否确认${action.label}「${row.projectName || row.projectNo}」？`)
      .then(() => submit())
      .catch(() => {})
  }
}

function canDelete(row: PmProject): boolean {
  return row.status === 'DRAFT' || row.status === 'CANCELLED'
}

function handleDelete(row: PmProject) {
  proxy?.$modal
    .confirm(`是否确认删除项目「${row.projectName || row.projectNo}」？仅草稿且无下游数据可删除。`)
    .then(() => delProject(row.id!))
    .then(() => {
      proxy?.$modal.msgSuccess('删除成功')
      getList()
    })
    .catch(() => {})
}

function openWorkbench(row: PmProject) {
  router.push(`/project/detail/${row.id}`)
}

getList()
if (route.query.create === '1') {
  openCreate()
}
</script>

<template>
  <div class="app-container">
    <el-form ref="queryRef" :model="query" :inline="true" class="project-query">
      <el-form-item label="项目编号" prop="projectNo">
        <el-input v-model="query.projectNo" placeholder="项目编号" clearable style="width: 150px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="项目名称" prop="projectName">
        <el-input v-model="query.projectName" placeholder="项目名称" clearable style="width: 170px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="状态" prop="status">
        <el-select v-model="query.status" placeholder="全部状态" clearable style="width: 130px">
          <el-option v-for="item in erp_pm_project_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="优先级" prop="priority">
        <el-select v-model="query.priority" placeholder="全部" clearable style="width: 110px">
          <el-option v-for="item in erp_pm_priority" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="负责人" prop="ownerUserId">
        <el-select v-model="query.ownerUserId" placeholder="全部" filterable clearable style="width: 130px">
          <el-option
            v-for="item in users"
            :key="item.userId!"
            :label="item.cnName || item.userName || '-'"
            :value="String(item.userId)"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="我的项目">
        <el-switch v-model="myOnly" @change="handleQuery" />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" @click="handleQuery">查询</el-button>
        <el-button @click="resetQuery">重置</el-button>
        <el-button type="primary" plain @click="openCreate">新建项目</el-button>
      </el-form-item>
    </el-form>

    <el-table v-loading="loading" :data="list" size="small" border>
      <el-table-column label="项目编号" width="150">
        <template #default="{ row }">
          <el-link type="primary" :underline="false" class="erp-code" @click="openWorkbench(row)">{{ row.projectNo }}</el-link>
        </template>
      </el-table-column>
      <el-table-column label="项目名称" min-width="190" show-overflow-tooltip>
        <template #default="{ row }">
          <el-link type="primary" :underline="false" @click="openWorkbench(row)">{{ row.projectName }}</el-link>
          <el-tag v-if="isProjectDelayed(row)" type="danger" size="small" effect="plain" style="margin-left: 6px">延期</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="类型" width="100" align="center">
        <template #default="{ row }">{{ dictLabel(erp_pm_project_type, row.projectTypeCode) }}</template>
      </el-table-column>
      <el-table-column label="客户" min-width="140" show-overflow-tooltip>
        <template #default="{ row }">{{ row.customerName || row.customerCode || '-' }}</template>
      </el-table-column>
      <el-table-column label="负责人" width="90" align="center">
        <template #default="{ row }">{{ userName(row.ownerUserId) }}</template>
      </el-table-column>
      <el-table-column label="优先级" width="80" align="center">
        <template #default="{ row }">{{ dictLabel(erp_pm_priority, row.priority) }}</template>
      </el-table-column>
      <el-table-column label="状态" width="86" align="center">
        <template #default="{ row }">
          <el-tag size="small" effect="plain">{{ dictLabel(erp_pm_project_status, row.status) }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="进度" width="110" align="center">
        <template #default="{ row }">
          <el-progress :percentage="Number(row.progressPercent || 0)" :stroke-width="8" />
        </template>
      </el-table-column>
      <el-table-column label="计划结束" width="102" align="center">
        <template #default="{ row }">
          <span :class="{ 'text-danger': isProjectDelayed(row) }">{{ toDateText(row.planEndDate) }}</span>
        </template>
      </el-table-column>
      <el-table-column label="结项状态" width="96" align="center">
        <template #default="{ row }">{{ dictLabel(erp_pm_closure_status, row.closureStatus) }}</template>
      </el-table-column>
      <el-table-column label="操作" width="150" fixed="right" align="center">
        <template #default="{ row }">
          <el-button link type="primary" @click="openWorkbench(row)">工作台</el-button>
          <el-button link type="primary" @click="openEdit(row)">编辑</el-button>
          <el-dropdown
            v-if="statusActions(row.status).length > 0"
            trigger="click"
            @command="(cmd: string) => handleStatusCommand(cmd, row)"
          >
            <el-button link type="primary">状态</el-button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item v-for="item in statusActions(row.status)" :key="item.value" :command="item.value">
                  {{ item.label }}
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
          <el-button v-if="canDelete(row)" link type="danger" @click="handleDelete(row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>
    <el-empty v-if="!loading && list.length === 0" description="暂无项目" :image-size="70" />

    <pagination
      v-show="total > 0"
      v-model:page="query.pageNum"
      v-model:limit="query.pageSize"
      :total="total"
      @pagination="getList"
    />

    <el-dialog
      v-model="formVisible"
      :title="form.id ? '编辑项目' : '新建项目'"
      width="760px"
      append-to-body
      :close-on-click-modal="false"
    >
      <el-form ref="formRef" :model="form" :rules="formRules" label-width="96px">
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="项目编号">
              <el-input :model-value="form.id ? form.projectNo : '保存后由系统自动生成'" disabled />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="项目名称" prop="projectName">
              <el-input v-model="form.projectName" placeholder="请输入项目名称" maxlength="120" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="项目类型">
              <el-select v-model="form.projectTypeCode" placeholder="请选择项目类型" clearable style="width: 100%">
                <el-option v-for="item in erp_pm_project_type" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="项目来源">
              <el-select v-model="form.projectSource" placeholder="请选择项目来源" clearable style="width: 100%">
                <el-option v-for="item in erp_pm_project_source" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="优先级">
              <el-select v-model="form.priority" placeholder="请选择优先级" clearable style="width: 100%">
                <el-option v-for="item in erp_pm_priority" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="本位币">
              <el-select v-model="form.baseCurrency" style="width: 100%">
                <el-option v-for="item in currencyOptions" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="客户">
          <customer-selector v-model="form.customerId" placeholder="输入客户编码或名称搜索（可选）" @change="handleCustomerChange" />
          <div v-if="form.customerCode || form.customerName" class="form-tip">
            {{ [form.customerCode, form.customerName].filter(Boolean).join(' - ') }}
          </div>
        </el-form-item>
        <el-form-item label="产品物料">
          <el-select
            v-model="form.productId"
            filterable
            remote
            clearable
            :remote-method="searchProducts"
            :loading="productLoading"
            placeholder="输入物料编码/名称搜索（可选）"
            style="width: 100%"
            @change="handleProductChange"
          >
            <el-option
              v-for="item in productOptions"
              :key="item.id!"
              :label="[item.materialCode, item.materialName].filter(Boolean).join(' - ')"
              :value="item.id!"
            />
          </el-select>
          <div v-if="form.productCode || form.productName" class="form-tip">
            {{ [form.productCode, form.productName].filter(Boolean).join(' - ') }}
          </div>
        </el-form-item>
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="负责人">
              <el-select v-model="form.ownerUserId" placeholder="请选择项目负责人" filterable clearable style="width: 100%">
                <el-option
                  v-for="item in users"
                  :key="item.userId!"
                  :label="item.cnName || item.userName || '-'"
                  :value="String(item.userId)"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="计划起止">
              <el-date-picker
                v-model="planRange"
                type="daterange"
                value-format="YYYY-MM-DD"
                range-separator="-"
                start-placeholder="计划开始"
                end-placeholder="计划结束"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="项目描述">
          <el-input v-model="form.description" type="textarea" :rows="3" maxlength="500" show-word-limit placeholder="项目目标、范围等" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="formVisible = false">取消</el-button>
        <el-button type="primary" :loading="formSubmitting" @click="submitForm">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.project-query {
  padding: 8px 12px 0;
  background: #fff;
  border: 1px solid var(--el-border-color);
  margin-bottom: 10px;
}

.form-tip {
  font-size: 12px;
  color: #909399;
  line-height: 18px;
}

.text-danger {
  color: #dc2626;
}
</style>
