<script setup lang="ts" name="PmRd">
/**
 * 研发管理（研发扩展档 + 项目BOM关联）
 *
 * - 一个项目仅一条研发扩展档（服务端唯一约束），列表按创建时间倒序；详情抽屉按项目聚合展示
 * - BOM 关联：POST /pm/rd/bom/link 首次直接生效；已存在生效关联时视为替换，
 *   changeReason 必填，服务端在同一事务内软删旧关联、写BOM履历、插入新生效关联
 * - 解除关联：DELETE /pm/rd/bom/{projectId}，服务端写一条「取消BOM关联」履历
 * - BOM 主档ID / 版本ID 服务端仅校验正整数（不跨模块校验），故以数字ID录入，避免猜测主档口径
 */
import type { ProjectBomLinkForm, ProjectRdDetail, ProjectRdProfile, ProjectRdProfileForm, ProjectRdQuery } from '@/types/api/plm/rd'
import {
  addRdProfile,
  delRdProfile,
  getRdDetail,
  linkBom,
  listRdProfile,
  unlinkBom,
  updateRdProfile,
} from '@/api/plm/rd'
import { listProject } from '@/api/plm/project'
import { listUser } from '@/api/system/access/user'
import type { User } from '@/types/api/system/access/user'
import ProjectSelect from '@/views/plm/shared/ProjectSelect.vue'

const { proxy } = getCurrentInstance() as any
const { erp_pm_bom_relation_status, erp_pm_customer_feedback_status } = useDict(
  'erp_pm_bom_relation_status',
  'erp_pm_customer_feedback_status',
)

const loading = ref(false)
const showSearch = ref(true)
const list = ref<ProjectRdProfile[]>([])
const total = ref(0)

const query = reactive<ProjectRdQuery>({
  pageNum: 1,
  pageSize: 10,
  projectId: undefined,
  customerRequestNo: undefined,
  targetProductModel: undefined,
})

/** 列表只返回 projectId，加载项目名映射用于展示 */
const projectNames = ref<Record<string, string>>({})
/** 研发负责人下拉与姓名映射 */
const userOptions = ref<any[]>([])

function loadProjectNames() {
  listProject({ pageNum: 1, pageSize: 500 })
    .then((res) => {
      const map: Record<string, string> = {}
      ;(res.rows || []).forEach((item) => {
        if (item.id) map[item.id] = [item.projectNo, item.projectName].filter(Boolean).join(' - ')
      })
      projectNames.value = map
    })
}

function loadUsers() {
  listUser({ pageNum: 1, pageSize: 100, status: '0' }).then((res) => {
    userOptions.value = res.rows || []
  })
}

function projectLabel(projectId?: string): string {
  if (!projectId) return '-'
  return projectNames.value[projectId] || projectId
}

function userName(userId?: string): string {
  if (!userId) return '-'
  const hit = userOptions.value.find((item: User) => String(item.userId) === String(userId))
  return hit ? hit.cnName || hit.userName : userId
}

function fmtQty(value?: number | string): string {
  if (value === null || value === undefined || value === '') return '-'
  return Number(value).toFixed(4)
}

function getList() {
  loading.value = true
  listRdProfile({ ...query })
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
  handleQuery()
}

// ===== 新增 / 编辑研发档案 =====
const formVisible = ref(false)
const formSubmitting = ref(false)
const formRef = ref()
const formTitle = ref('新增研发档案')
/** 新增时检测到项目已有档案的提示（服务端同样会拒绝重复新增） */
const duplicateProfile = ref(false)

const form = reactive<ProjectRdProfileForm>({
  id: undefined,
  version: undefined,
  projectId: undefined,
  customerRequestNo: undefined,
  customerProductModel: undefined,
  targetProductModel: undefined,
  targetSampleQty: undefined,
  targetSampleDate: undefined,
  targetMassDate: undefined,
  targetUnitPrice: undefined,
  targetCurrency: undefined,
  productSpecSummary: undefined,
  technicalRequirement: undefined,
  testRequirement: undefined,
  certificationRequirement: undefined,
  rdLeaderUserId: undefined,
  customerApprovalStatus: 'PENDING',
  remark: undefined,
})

const formRules = {
  projectId: [{ required: true, message: '请选择项目', trigger: 'change' }],
}

function resetFormModel() {
  Object.assign(form, {
    id: undefined,
    version: undefined,
    projectId: undefined,
    customerRequestNo: undefined,
    customerProductModel: undefined,
    targetProductModel: undefined,
    targetSampleQty: undefined,
    targetSampleDate: undefined,
    targetMassDate: undefined,
    targetUnitPrice: undefined,
    targetCurrency: undefined,
    productSpecSummary: undefined,
    technicalRequirement: undefined,
    testRequirement: undefined,
    certificationRequirement: undefined,
    rdLeaderUserId: undefined,
    customerApprovalStatus: 'PENDING',
    remark: undefined,
  })
  duplicateProfile.value = false
}

function handleAdd() {
  resetFormModel()
  formTitle.value = '新增研发档案'
  formVisible.value = true
  nextTick(() => formRef.value?.clearValidate())
}

function handleUpdate(row: ProjectRdProfile) {
  resetFormModel()
  Object.assign(form, {
    id: row.id,
    version: row.version,
    projectId: row.projectId,
    customerRequestNo: row.customerRequestNo,
    customerProductModel: row.customerProductModel,
    targetProductModel: row.targetProductModel,
    targetSampleQty: row.targetSampleQty,
    targetSampleDate: row.targetSampleDate,
    targetMassDate: row.targetMassDate,
    targetUnitPrice: row.targetUnitPrice,
    targetCurrency: row.targetCurrency,
    productSpecSummary: row.productSpecSummary,
    technicalRequirement: row.technicalRequirement,
    testRequirement: row.testRequirement,
    certificationRequirement: row.certificationRequirement,
    rdLeaderUserId: row.rdLeaderUserId,
    customerApprovalStatus: row.customerApprovalStatus || 'PENDING',
    remark: row.remark,
  })
  formTitle.value = '编辑研发档案'
  formVisible.value = true
  nextTick(() => formRef.value?.clearValidate())
}

/** 新增模式下探测项目是否已有档案，尽早提示（失败不阻断） */
watch(
  () => form.projectId,
  (projectId: string | undefined) => {
    duplicateProfile.value = false
    if (!formVisible.value || form.id || !projectId) return
    getRdDetail(projectId)
      .then((res) => {
        duplicateProfile.value = !!res.data?.profile
      })
      .catch(() => {
        duplicateProfile.value = false
      })
  },
)

async function submitForm() {
  const valid = await formRef.value
    .validate()
    .then(() => true)
    .catch(() => false)
  if (!valid || duplicateProfile.value) return
  formSubmitting.value = true
  try {
    if (form.id) {
      await updateRdProfile({ ...form })
      proxy?.$modal.msgSuccess('修改成功')
    } else {
      await addRdProfile({ ...form })
      proxy?.$modal.msgSuccess('新增成功')
    }
    formVisible.value = false
    getList()
    if (form.projectId && detailVisible.value && detailProjectId.value === form.projectId) loadDetail(form.projectId)
  } finally {
    formSubmitting.value = false
  }
}

// ===== 详情抽屉（档案 + 生效BOM关联 + BOM履历） =====
const detailVisible = ref(false)
const detailLoading = ref(false)
const detailProjectId = ref<string>()
const detail = ref<ProjectRdDetail>({})

function openDetail(row: ProjectRdProfile) {
  detailProjectId.value = row.projectId
  loadDetail(row.projectId!)
}

function loadDetail(projectId: string) {
  detailVisible.value = true
  detailLoading.value = true
  getRdDetail(projectId)
    .then((res) => {
      detail.value = res.data || {}
    })
    .finally(() => {
      detailLoading.value = false
    })
}

// ===== BOM 关联 / 替换 =====
const bomVisible = ref(false)
const bomSubmitting = ref(false)
const bomRef = ref()
const bomProjectId = ref<string>()
const bomProjectLabel = ref('')
const bomExisting = ref(false)

const bomForm = reactive<ProjectBomLinkForm>({
  projectId: undefined,
  bomId: undefined,
  bomVersionId: undefined,
  changeNo: undefined,
  changeReason: undefined,
  remark: undefined,
})

function positiveIdValidator(_rule: any, value: string, callback: (error?: Error) => void) {
  if (!value) {
    callback(new Error('不能为空'))
    return
  }
  if (!/^\d+$/.test(value) || Number(value) <= 0) {
    callback(new Error('必须为正整数ID'))
    return
  }
  callback()
}

const bomRules = computed(() => ({
  bomId: [{ required: true, validator: positiveIdValidator, trigger: 'blur' }],
  bomVersionId: [{ required: true, validator: positiveIdValidator, trigger: 'blur' }],
  changeReason: bomExisting.value
    ? [{ required: true, message: '替换BOM版本必须填写变更原因', trigger: 'blur' }]
    : [],
}))

function openBomLink(row: ProjectRdProfile) {
  bomProjectId.value = row.projectId
  bomProjectLabel.value = projectLabel(row.projectId)
  bomExisting.value = false
  Object.assign(bomForm, {
    projectId: row.projectId,
    bomId: undefined,
    bomVersionId: undefined,
    changeNo: undefined,
    changeReason: undefined,
    remark: undefined,
  })
  bomVisible.value = true
  // 先取当前生效关联，用于判断本次是首次关联还是替换
  getRdDetail(row.projectId!)
    .then((res) => {
      const link = res.data?.bomLink
      bomExisting.value = !!link
      if (link) {
        bomForm.bomId = link.bomId
        bomForm.bomVersionId = link.bomVersionId
      }
    })
    .catch(() => {})
  nextTick(() => bomRef.value?.clearValidate())
}

async function submitBomLink() {
  const valid = await bomRef.value
    .validate()
    .then(() => true)
    .catch(() => false)
  if (!valid) return
  bomSubmitting.value = true
  try {
    await linkBom({ ...bomForm, projectId: bomProjectId.value })
    proxy?.$modal.msgSuccess(bomExisting.value ? 'BOM替换成功，已写入BOM履历' : 'BOM关联成功')
    bomVisible.value = false
    getList()
    if (detailVisible.value && detailProjectId.value === bomProjectId.value) loadDetail(bomProjectId.value!)
  } finally {
    bomSubmitting.value = false
  }
}

function handleUnlink(row: ProjectRdProfile) {
  proxy?.$modal
    .confirm(
      `是否解除项目「${projectLabel(row.projectId)}」的BOM关联？服务端将写一条「取消BOM关联」履历，试制新增将无法自动取用BOM版本。`,
    )
    .then(() => unlinkBom(row.projectId!))
    .then(() => {
      proxy?.$modal.msgSuccess('已解除BOM关联')
      getList()
      if (detailVisible.value && detailProjectId.value === row.projectId) loadDetail(row.projectId!)
    })
    .catch(() => {})
}

// ===== 删除研发档案 =====
function handleDelete(row: ProjectRdProfile) {
  proxy?.$modal
    .confirm(`是否确认删除项目「${projectLabel(row.projectId)}」的研发档案？`)
    .then(() => delRdProfile(row.projectId!))
    .then(() => {
      proxy?.$modal.msgSuccess('删除成功')
      getList()
      if (detailVisible.value && detailProjectId.value === row.projectId) detailVisible.value = false
    })
    .catch(() => {})
}

loadProjectNames()
loadUsers()
getList()
</script>

<template>
  <div class="app-container">
    <el-form ref="queryRef" v-show="showSearch" :model="query" inline>
      <el-form-item label="项目" prop="projectId">
        <span class="query-select-wrap">
          <ProjectSelect v-model="query.projectId" />
        </span>
      </el-form-item>
      <el-form-item label="客户需求编号" prop="customerRequestNo">
        <el-input v-model="query.customerRequestNo" placeholder="关键字" clearable style="width: 160px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="目标型号" prop="targetProductModel">
        <el-input v-model="query.targetProductModel" placeholder="关键字" clearable style="width: 160px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button v-hasPermi="['pm:rd:add']" type="primary" plain icon="Plus" @click="handleAdd">新增研发档案</el-button>
      </el-col>
      <right-toolbar v-model:show-search="showSearch" @query-table="getList" />
    </el-row>

    <el-table v-loading="loading" :data="list" border>
      <el-table-column label="所属项目" min-width="190" show-overflow-tooltip>
        <template #default="scope">{{ projectLabel(scope.row.projectId) }}</template>
      </el-table-column>
      <el-table-column label="客户需求编号" prop="customerRequestNo" width="150" show-overflow-tooltip>
        <template #default="scope">{{ scope.row.customerRequestNo || '-' }}</template>
      </el-table-column>
      <el-table-column label="客户产品型号" prop="customerProductModel" width="150" show-overflow-tooltip>
        <template #default="scope">{{ scope.row.customerProductModel || '-' }}</template>
      </el-table-column>
      <el-table-column label="内部目标型号" prop="targetProductModel" width="150" show-overflow-tooltip>
        <template #default="scope">{{ scope.row.targetProductModel || '-' }}</template>
      </el-table-column>
      <el-table-column label="目标样品数量" width="120" align="right">
        <template #default="scope">{{ fmtQty(scope.row.targetSampleQty) }}</template>
      </el-table-column>
      <el-table-column label="目标样品日期" prop="targetSampleDate" width="120" align="center">
        <template #default="scope">{{ scope.row.targetSampleDate || '-' }}</template>
      </el-table-column>
      <el-table-column label="目标量产日期" prop="targetMassDate" width="120" align="center">
        <template #default="scope">{{ scope.row.targetMassDate || '-' }}</template>
      </el-table-column>
      <el-table-column label="目标单价" width="120" align="right">
        <template #default="scope">
          <span v-if="scope.row.targetUnitPrice !== null && scope.row.targetUnitPrice !== undefined">
            {{ fmtQty(scope.row.targetUnitPrice) }} {{ scope.row.targetCurrency || '' }}
          </span>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column label="研发负责人" width="110" align="center">
        <template #default="scope">{{ userName(scope.row.rdLeaderUserId) }}</template>
      </el-table-column>
      <el-table-column label="客户确认" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="erp_pm_customer_feedback_status" :value="scope.row.customerApprovalStatus" />
        </template>
      </el-table-column>
      <el-table-column label="更新者" prop="updateByName" width="100" align="center">
        <template #default="scope">{{ scope.row.updateByName || '-' }}</template>
      </el-table-column>
      <el-table-column label="操作" width="230" align="center" fixed="right">
        <template #default="scope">
          <el-button v-hasPermi="['pm:rd:query']" link type="primary" @click="openDetail(scope.row)">详情</el-button>
          <el-button v-hasPermi="['pm:rd:edit']" link type="primary" @click="handleUpdate(scope.row)">编辑</el-button>
          <el-button v-hasPermi="['pm:rd:bom']" link type="warning" @click="openBomLink(scope.row)">BOM维护</el-button>
          <el-button v-hasPermi="['pm:rd:remove']" link type="danger" @click="handleDelete(scope.row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination
      v-show="total > 0"
      v-model:page="query.pageNum"
      v-model:limit="query.pageSize"
      :total="total"
      @pagination="getList"
    />

    <!-- 新增 / 编辑研发档案 -->
    <el-dialog v-model="formVisible" :title="formTitle" width="780px" append-to-body>
      <el-alert
        v-if="duplicateProfile"
        type="error"
        :closable="false"
        show-icon
        title="该项目已存在研发档案（一个项目仅一条），请关闭后使用列表中的「编辑」。"
        style="margin-bottom: 12px"
      />
      <el-form ref="formRef" :model="form" :rules="formRules" label-width="110px">
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="所属项目" prop="projectId">
              <ProjectSelect v-model="form.projectId" :disabled="!!form.id" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="客户需求编号" prop="customerRequestNo">
              <el-input v-model="form.customerRequestNo" placeholder="可选" maxlength="80" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="客户产品型号" prop="customerProductModel">
              <el-input v-model="form.customerProductModel" placeholder="可选" maxlength="100" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="内部目标型号" prop="targetProductModel">
              <el-input v-model="form.targetProductModel" placeholder="可选" maxlength="100" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="目标样品数量" prop="targetSampleQty">
              <el-input-number
                v-model="form.targetSampleQty"
                :min="0"
                :precision="4"
                :controls="false"
                placeholder="可选"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="目标样品日期" prop="targetSampleDate">
              <el-date-picker
                v-model="form.targetSampleDate"
                type="date"
                value-format="YYYY-MM-DD"
                placeholder="可选"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="目标量产日期" prop="targetMassDate">
              <el-date-picker
                v-model="form.targetMassDate"
                type="date"
                value-format="YYYY-MM-DD"
                placeholder="可选"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="目标单价" prop="targetUnitPrice">
              <el-input-number
                v-model="form.targetUnitPrice"
                :min="0"
                :precision="4"
                :controls="false"
                placeholder="可选（非实际成本）"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="目标币种" prop="targetCurrency">
              <el-input v-model="form.targetCurrency" placeholder="可选，如 CNY" maxlength="10" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="研发负责人" prop="rdLeaderUserId">
              <el-select v-model="form.rdLeaderUserId" filterable clearable placeholder="可选" style="width: 100%">
                <el-option
                  v-for="item in userOptions"
                  :key="item.userId"
                  :label="item.cnName || item.userName"
                  :value="String(item.userId)"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="客户确认状态" prop="customerApprovalStatus">
              <el-select v-model="form.customerApprovalStatus" placeholder="请选择" clearable style="width: 100%">
                <el-option
                  v-for="item in erp_pm_customer_feedback_status"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="产品规格摘要" prop="productSpecSummary">
              <el-input v-model="form.productSpecSummary" type="textarea" :rows="2" placeholder="可选" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="技术要求" prop="technicalRequirement">
              <el-input v-model="form.technicalRequirement" type="textarea" :rows="2" placeholder="可选" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="测试要求" prop="testRequirement">
              <el-input v-model="form.testRequirement" type="textarea" :rows="2" placeholder="可选" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="认证要求" prop="certificationRequirement">
              <el-input v-model="form.certificationRequirement" type="textarea" :rows="2" placeholder="可选" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="备注" prop="remark">
              <el-input v-model="form.remark" type="textarea" :rows="2" placeholder="可选" maxlength="500" />
            </el-form-item>
          </el-col>
        </el-row>
        <div v-if="form.targetSampleDate || form.targetMassDate" class="form-tip">日期为自然日口径（yyyy-MM-dd）；编辑时清空日期不会提交为空。</div>
      </el-form>
      <template #footer>
        <el-button @click="formVisible = false">取消</el-button>
        <el-button type="primary" :loading="formSubmitting" :disabled="duplicateProfile" @click="submitForm">确定</el-button>
      </template>
    </el-dialog>

    <!-- BOM 关联 / 替换 -->
    <el-dialog v-model="bomVisible" title="项目BOM关联" width="620px" append-to-body>
      <el-alert
        type="warning"
        :closable="false"
        show-icon
        :title="
          bomExisting
            ? '该项目已存在生效BOM关联，本次提交将视为「替换」：必须填写变更原因，服务端会写入BOM履历。'
            : '首次关联直接生效。BOM主档ID与BOM版本ID由服务端仅校验正整数，请从BOM台账获取准确ID。'
        "
        style="margin-bottom: 12px"
      />
      <el-form ref="bomRef" :model="bomForm" :rules="bomRules" label-width="110px">
        <el-form-item label="项目">
          <el-input :model-value="bomProjectLabel" disabled />
        </el-form-item>
        <el-form-item label="BOM主档ID" prop="bomId">
          <el-input v-model="bomForm.bomId" placeholder="唯一BOM主档ID（正整数）" maxlength="20" />
        </el-form-item>
        <el-form-item label="BOM版本ID" prop="bomVersionId">
          <el-input v-model="bomForm.bomVersionId" placeholder="使用BOM版本ID（正整数）" maxlength="20" />
        </el-form-item>
        <el-form-item label="关联变更单号" prop="changeNo">
          <el-input v-model="bomForm.changeNo" placeholder="可选，关联项目变更单号" maxlength="40" />
        </el-form-item>
        <el-form-item label="变更原因" prop="changeReason">
          <el-input
            v-model="bomForm.changeReason"
            type="textarea"
            :rows="2"
            :placeholder="bomExisting ? '替换BOM版本必填' : '可选'"
            maxlength="1000"
          />
        </el-form-item>
        <el-form-item label="备注" prop="remark">
          <el-input v-model="bomForm.remark" type="textarea" :rows="2" placeholder="可选" maxlength="500" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="bomVisible = false">取消</el-button>
        <el-button type="primary" :loading="bomSubmitting" @click="submitBomLink">确定</el-button>
      </template>
    </el-dialog>

    <!-- 研发概览抽屉：档案 + 生效BOM关联 + BOM履历 -->
    <el-drawer v-model="detailVisible" title="研发概览" size="780px" append-to-body>
      <div v-loading="detailLoading">
        <template v-if="detail.profile">
          <div class="section-title">研发扩展档</div>
          <el-descriptions :column="2" border size="small" class="detail-block">
            <el-descriptions-item label="所属项目">{{ projectLabel(detail.profile.projectId) }}</el-descriptions-item>
            <el-descriptions-item label="客户需求编号">{{ detail.profile.customerRequestNo || '-' }}</el-descriptions-item>
            <el-descriptions-item label="客户产品型号">{{ detail.profile.customerProductModel || '-' }}</el-descriptions-item>
            <el-descriptions-item label="内部目标型号">{{ detail.profile.targetProductModel || '-' }}</el-descriptions-item>
            <el-descriptions-item label="目标样品数量">{{ fmtQty(detail.profile.targetSampleQty) }}</el-descriptions-item>
            <el-descriptions-item label="目标单价">
              <span v-if="detail.profile.targetUnitPrice !== null && detail.profile.targetUnitPrice !== undefined">
                {{ fmtQty(detail.profile.targetUnitPrice) }} {{ detail.profile.targetCurrency || '' }}
              </span>
              <span v-else>-</span>
            </el-descriptions-item>
            <el-descriptions-item label="目标样品日期">{{ detail.profile.targetSampleDate || '-' }}</el-descriptions-item>
            <el-descriptions-item label="目标量产日期">{{ detail.profile.targetMassDate || '-' }}</el-descriptions-item>
            <el-descriptions-item label="研发负责人">{{ userName(detail.profile.rdLeaderUserId) }}</el-descriptions-item>
            <el-descriptions-item label="客户确认状态">
              <dict-tag :options="erp_pm_customer_feedback_status" :value="detail.profile.customerApprovalStatus" />
            </el-descriptions-item>
            <el-descriptions-item label="产品规格摘要" :span="2">
              <div class="pre-wrap">{{ detail.profile.productSpecSummary || '-' }}</div>
            </el-descriptions-item>
            <el-descriptions-item label="技术要求" :span="2">
              <div class="pre-wrap">{{ detail.profile.technicalRequirement || '-' }}</div>
            </el-descriptions-item>
            <el-descriptions-item label="测试要求" :span="2">
              <div class="pre-wrap">{{ detail.profile.testRequirement || '-' }}</div>
            </el-descriptions-item>
            <el-descriptions-item label="认证要求" :span="2">
              <div class="pre-wrap">{{ detail.profile.certificationRequirement || '-' }}</div>
            </el-descriptions-item>
            <el-descriptions-item label="备注" :span="2">
              <div class="pre-wrap">{{ detail.profile.remark || '-' }}</div>
            </el-descriptions-item>
            <el-descriptions-item label="更新者">{{ detail.profile.updateByName || '-' }}</el-descriptions-item>
          </el-descriptions>
        </template>
        <el-empty v-else description="该项目尚未建立研发档案" :image-size="80" />

        <div class="section-title">当前生效BOM关联</div>
        <el-descriptions v-if="detail.bomLink" :column="2" border size="small" class="detail-block">
          <el-descriptions-item label="BOM主档ID">{{ detail.bomLink.bomId || '-' }}</el-descriptions-item>
          <el-descriptions-item label="BOM版本ID">{{ detail.bomLink.bomVersionId || '-' }}</el-descriptions-item>
          <el-descriptions-item label="关联状态">
            <dict-tag :options="erp_pm_bom_relation_status" :value="detail.bomLink.relationStatus" />
          </el-descriptions-item>
          <el-descriptions-item label="关联时间">{{ detail.bomLink.linkedAt || '-' }}</el-descriptions-item>
        </el-descriptions>
        <el-empty v-else description="项目当前未关联BOM（试制新增将无法自动取用BOM版本）" :image-size="60" />

        <div class="detail-actions">
          <el-button
            v-if="detail.profile"
            v-hasPermi="['pm:rd:bom']"
            type="primary"
            plain
            icon="Link"
            @click="openBomLink(detail.profile)"
          >{{ detail.bomLink ? '替换BOM版本' : '关联BOM' }}</el-button>
          <el-button
            v-if="detail.profile && detail.bomLink"
            v-hasPermi="['pm:rd:bom']"
            type="danger"
            plain
            icon="Link"
            @click="handleUnlink(detail.profile)"
          >解除关联</el-button>
          <el-button icon="Refresh" @click="detailProjectId && loadDetail(detailProjectId)">刷新</el-button>
        </div>

        <div class="section-title">BOM变更履历（{{ detail.bomHistories?.length || 0 }} 条）</div>
        <el-table :data="detail.bomHistories" border size="small">
          <el-table-column label="变更时间" prop="changedAt" width="160" align="center">
            <template #default="scope">{{ scope.row.changedAt || '-' }}</template>
          </el-table-column>
          <el-table-column label="变更前版本" width="110" align="center">
            <template #default="scope">{{ scope.row.fromBomVersionId || '-' }}</template>
          </el-table-column>
          <el-table-column label="变更后版本" width="110" align="center">
            <template #default="scope">{{ scope.row.toBomVersionId || '-' }}</template>
          </el-table-column>
          <el-table-column label="变更单号" prop="changeNo" width="130" show-overflow-tooltip>
            <template #default="scope">{{ scope.row.changeNo || '-' }}</template>
          </el-table-column>
          <el-table-column label="变更原因" prop="changeReason" min-width="180" show-overflow-tooltip>
            <template #default="scope">{{ scope.row.changeReason || '-' }}</template>
          </el-table-column>
          <el-table-column label="变更人" width="90" align="center">
            <template #default="scope">{{ userName(scope.row.changedBy) }}</template>
          </el-table-column>
        </el-table>
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.section-title {
  font-weight: 600;
  margin: 14px 0 8px;
}

.query-select-wrap {
  display: inline-block;
  width: 220px;
}

.detail-block {
  margin-bottom: 10px;
}

.detail-actions {
  margin: 12px 0 4px;
}

.pre-wrap {
  white-space: pre-wrap;
  word-break: break-all;
}

.form-tip {
  font-size: 12px;
  color: #909399;
  line-height: 1.5;
}
</style>
