<script setup lang="ts" name="ProjectChange">
/**
 * 项目变更管理
 *
 * - 状态机（服务端校验）：DRAFT → SUBMITTED/CANCELLED，SUBMITTED → APPROVED/REJECTED/CANCELLED，
 *   REJECTED → DRAFT/CANCELLED；APPROVED/CANCELLED 为终态
 * - 仅 DRAFT/REJECTED 可编辑，仅 DRAFT/CANCELLED 可删除；APPROVED 时服务端只写 effectiveAt，不回写项目
 * - 库内没有 pm:change:* 权限种子，按后端裁定读写复用 pm:project:query / pm:project:edit
 * - 变更前后数据（beforeData/afterData）为 JSON 文本，提交前做一次合法性校验，避免服务端整体回滚
 * - 库内无 impact_scope 列，影响分析统一写入 impactAnalysis
 * - effectiveAt 为 LocalDateTime 且无 @JsonFormat，下发为 ISO（含 T），表格展示与回填前统一归一化
 */
import type { ProjectChange, ProjectChangeForm, ProjectChangeQuery } from '@/types/api/plm/change'
import type { User } from '@/types/api/system/access/user'
import { addChange, changeChangeStatus, delChange, getChange, listChange, updateChange } from '@/api/plm/change'
import { listProject } from '@/api/plm/project'
import { listUser } from '@/api/system/access/user'
import ProjectSelect from '@/views/plm/shared/ProjectSelect.vue'
import { useRoute } from 'vue-router'

const { proxy } = getCurrentInstance() as any
const route = useRoute()
const initialProjectId = typeof route.query.projectId === 'string' ? route.query.projectId : undefined
const { erp_pm_change_type, erp_pm_change_status } = useDict('erp_pm_change_type', 'erp_pm_change_status')

const loading = ref(false)
const showSearch = ref(true)
const list = ref<ProjectChange[]>([])
const total = ref(0)

const query = reactive<ProjectChangeQuery>({
  pageNum: 1,
  pageSize: 10,
  projectId: initialProjectId,
  changeNo: undefined,
  changeType: undefined,
  approvalStatus: undefined,
  applicantUserId: undefined,
})

/** 列表只返回 projectId/applicantUserId/reviewerUserId，姓名在前端按档案解析，失败回退展示ID */
const projectNames = ref<Record<string, string>>({})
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
  listUser({ pageNum: 1, pageSize: 200, status: '0' }).then((res) => {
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

/** LocalDateTime 归一化：ISO（含 T/毫秒）→ yyyy-MM-dd HH:mm:ss */
function normalizeDateTime(value?: string): string | undefined {
  if (!value) return undefined
  return String(value).replace('T', ' ').replace(/\.\d+$/, '').slice(0, 19)
}

function dateTimeLabel(value?: string): string {
  return normalizeDateTime(value) || '-'
}

function getList() {
  loading.value = true
  listChange({ ...query })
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

// ===== 状态动作（按当前状态渲染合法目标状态） =====
type ActionType = 'primary' | 'success' | 'warning' | 'danger' | 'info'

interface ChangeActionMeta {
  label: string
  type: ActionType
  icon: string
  hint: string
}

const changeActions: Record<string, ChangeActionMeta> = {
  SUBMITTED: {
    label: '提交审批',
    type: 'primary',
    icon: 'Promotion',
    hint: '提交后进入待审批，草稿的编辑与删除会被锁定。',
  },
  APPROVED: {
    label: '批准',
    type: 'success',
    icon: 'CircleCheck',
    hint: '批准仅记录生效时间与审核人，不回写项目进度/预算数据。',
  },
  REJECTED: {
    label: '驳回',
    type: 'danger',
    icon: 'CloseBold',
    hint: '驳回后可修改变更内容再次提交，或退回草稿。',
  },
  CANCELLED: {
    label: '取消',
    type: 'danger',
    icon: 'CircleClose',
    hint: '取消后变更进入终态，不可编辑，仅允许删除。',
  },
  DRAFT: {
    label: '退回草稿',
    type: 'warning',
    icon: 'RefreshLeft',
    hint: '退回草稿后可继续修改并重新提交审批。',
  },
}

/** 与服务端 CHANGE_TRANSITIONS 对齐 */
const changeTransitions: Record<string, string[]> = {
  DRAFT: ['SUBMITTED', 'CANCELLED'],
  SUBMITTED: ['APPROVED', 'REJECTED', 'CANCELLED'],
  REJECTED: ['DRAFT', 'CANCELLED'],
}

function actionsOf(approvalStatus?: string): string[] {
  if (!approvalStatus) return []
  return changeTransitions[approvalStatus] || []
}

/** 仅草稿/已驳回可编辑（服务端同口径） */
function canEdit(row: ProjectChange): boolean {
  return row.approvalStatus === 'DRAFT' || row.approvalStatus === 'REJECTED'
}

/** 仅草稿/已取消可删除（服务端同口径） */
function canDelete(row: ProjectChange): boolean {
  return row.approvalStatus === 'DRAFT' || row.approvalStatus === 'CANCELLED'
}

/** 审批类动作才展示审核意见提示 */
function needReviewRemark(target: string): boolean {
  return target === 'APPROVED' || target === 'REJECTED'
}

// ===== 状态流转 / 审批弹窗 =====
const statusVisible = ref(false)
const statusSubmitting = ref(false)
const statusTarget = ref('')
const statusRow = ref<ProjectChange>({})
const statusRemark = ref('')

const statusMeta = computed<ChangeActionMeta | undefined>(() => changeActions[statusTarget.value])
const statusTitle = computed(() => {
  if (statusTarget.value === 'APPROVED' || statusTarget.value === 'REJECTED') return '变更审批'
  return statusMeta.value ? `变更${statusMeta.value.label}` : '变更状态流转'
})

function openStatus(row: ProjectChange, target: string) {
  statusRow.value = row
  statusTarget.value = target
  statusRemark.value = ''
  statusVisible.value = true
}

function submitStatus() {
  if (!statusRow.value.id || !statusTarget.value) return
  statusSubmitting.value = true
  changeChangeStatus(statusRow.value.id, {
    approvalStatus: statusTarget.value,
    reviewRemark: statusRemark.value?.trim() || undefined,
  })
    .then(() => {
      proxy?.$modal.msgSuccess('状态更新成功')
      statusVisible.value = false
      getList()
    })
    .finally(() => {
      statusSubmitting.value = false
    })
}

// ===== 新增 / 编辑弹窗 =====
const formVisible = ref(false)
const formSubmitting = ref(false)
const formRef = ref()
const formTitle = ref('新增变更')

const form = reactive<ProjectChangeForm>({
  id: undefined,
  version: undefined,
  projectId: undefined,
  changeType: undefined,
  changeReason: undefined,
  beforeData: undefined,
  afterData: undefined,
  impactAnalysis: undefined,
  reviewerUserId: undefined,
  effectiveAt: undefined,
  relatedRequirementId: undefined,
  relatedBomVersionId: undefined,
  relatedBudgetId: undefined,
  remark: undefined,
})

const formRules = {
  projectId: [{ required: true, message: '请选择所属项目', trigger: 'change' }],
  changeType: [{ required: true, message: '请选择变更类型', trigger: 'change' }],
  changeReason: [{ required: true, message: '变更原因不能为空', trigger: 'blur' }],
}

function resetFormModel() {
  Object.assign(form, {
    id: undefined,
    version: undefined,
    projectId: undefined,
    changeType: undefined,
    changeReason: undefined,
    beforeData: undefined,
    afterData: undefined,
    impactAnalysis: undefined,
    reviewerUserId: undefined,
    effectiveAt: undefined,
    relatedRequirementId: undefined,
    relatedBomVersionId: undefined,
    relatedBudgetId: undefined,
    remark: undefined,
  })
}

function handleAdd() {
  resetFormModel()
  formTitle.value = '新增变更'
  formVisible.value = true
  nextTick(() => formRef.value?.clearValidate())
}

function handleUpdate(row: ProjectChange) {
  resetFormModel()
  formTitle.value = `编辑变更（${row.changeNo || '-'}）`
  formVisible.value = true
  nextTick(() => formRef.value?.clearValidate())
  getChange(row.id!).then((res) => {
    const data = res.data || {}
    Object.assign(form, {
      id: data.id,
      version: data.version,
      projectId: data.projectId,
      changeType: data.changeType,
      changeReason: data.changeReason,
      beforeData: data.beforeData,
      afterData: data.afterData,
      impactAnalysis: data.impactAnalysis,
      reviewerUserId: data.reviewerUserId,
      effectiveAt: normalizeDateTime(data.effectiveAt),
      relatedRequirementId: data.relatedRequirementId,
      relatedBomVersionId: data.relatedBomVersionId,
      relatedBudgetId: data.relatedBudgetId,
      remark: data.remark,
    })
  })
}

/** 快照必须是合法 JSON 文本；空串按无快照处理（库列为 json 类型） */
function normalizeJson(text: string | undefined, label: string): string | undefined {
  const value = text?.trim()
  if (!value) return undefined
  try {
    JSON.parse(value)
  } catch (e) {
    throw new Error(`${label}不是合法 JSON`)
  }
  return value
}

function submitForm() {
  formRef.value
    .validate()
    .catch(() => false)
    .then((valid: boolean) => {
      if (!valid) return
      let beforeData: string | undefined
      let afterData: string | undefined
      try {
        beforeData = normalizeJson(form.beforeData, '变更前数据快照')
        afterData = normalizeJson(form.afterData, '变更后数据快照')
      } catch (e: any) {
        proxy?.$modal.msgError(e?.message || '数据快照不是合法 JSON')
        return
      }
      formSubmitting.value = true
      const payload: ProjectChangeForm = {
        id: form.id,
        version: form.version,
        projectId: form.projectId,
        changeType: form.changeType,
        changeReason: form.changeReason?.trim(),
        beforeData,
        afterData,
        impactAnalysis: form.impactAnalysis?.trim() || undefined,
        reviewerUserId: form.reviewerUserId || undefined,
        effectiveAt: form.effectiveAt || undefined,
        relatedRequirementId: form.relatedRequirementId?.trim() || undefined,
        relatedBomVersionId: form.relatedBomVersionId?.trim() || undefined,
        relatedBudgetId: form.relatedBudgetId?.trim() || undefined,
        remark: form.remark?.trim() || undefined,
      }
      const request = payload.id ? updateChange(payload) : addChange(payload)
      request
        .then(() => {
          proxy?.$modal.msgSuccess(payload.id ? '修改成功' : '新增成功')
          formVisible.value = false
          getList()
        })
        .finally(() => {
          formSubmitting.value = false
        })
    })
}

// ===== 删除 =====
function handleDelete(row: ProjectChange) {
  proxy?.$modal
    .confirm(`是否确认删除变更「${row.changeNo}」？仅草稿/已取消的变更允许删除。`)
    .then(() => delChange(row.id!))
    .then(() => {
      proxy?.$modal.msgSuccess('删除成功')
      getList()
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
        <div style="width: 220px">
          <ProjectSelect v-model="query.projectId" placeholder="按项目名称搜索" />
        </div>
      </el-form-item>
      <el-form-item label="变更编号" prop="changeNo">
        <el-input
          v-model="query.changeNo"
          placeholder="编号关键字"
          clearable
          style="width: 150px"
          @keyup.enter="handleQuery"
        />
      </el-form-item>
      <el-form-item label="变更类型" prop="changeType">
        <el-select v-model="query.changeType" placeholder="全部" clearable style="width: 120px">
          <el-option v-for="item in erp_pm_change_type" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="审批状态" prop="approvalStatus">
        <el-select v-model="query.approvalStatus" placeholder="全部" clearable style="width: 120px">
          <el-option v-for="item in erp_pm_change_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="申请人" prop="applicantUserId">
        <el-select v-model="query.applicantUserId" filterable clearable placeholder="全部" style="width: 150px">
          <el-option
            v-for="item in userOptions"
            :key="item.userId"
            :label="item.cnName || item.userName"
            :value="String(item.userId)"
          />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button v-hasPermi="['pm:project:edit']" type="primary" plain icon="Plus" @click="handleAdd">新增变更</el-button>
      </el-col>
      <right-toolbar v-model:show-search="showSearch" @query-table="getList" />
    </el-row>

    <el-table v-loading="loading" :data="list" border>
      <el-table-column label="变更编号" prop="changeNo" width="150" show-overflow-tooltip />
      <el-table-column label="项目" min-width="180" show-overflow-tooltip>
        <template #default="scope">{{ projectLabel(scope.row.projectId) }}</template>
      </el-table-column>
      <el-table-column label="变更类型" width="90" align="center">
        <template #default="scope">
          <dict-tag :options="erp_pm_change_type" :value="scope.row.changeType" />
        </template>
      </el-table-column>
      <el-table-column label="变更原因" prop="changeReason" min-width="180" show-overflow-tooltip />
      <el-table-column label="影响分析" prop="impactAnalysis" min-width="180" show-overflow-tooltip>
        <template #default="scope">{{ scope.row.impactAnalysis || '-' }}</template>
      </el-table-column>
      <el-table-column label="申请人" width="100" align="center">
        <template #default="scope">{{ userName(scope.row.applicantUserId) }}</template>
      </el-table-column>
      <el-table-column label="审核人" width="100" align="center">
        <template #default="scope">{{ userName(scope.row.reviewerUserId) }}</template>
      </el-table-column>
      <el-table-column label="审批状态" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="erp_pm_change_status" :value="scope.row.approvalStatus" />
        </template>
      </el-table-column>
      <el-table-column label="生效时间" width="160" align="center">
        <template #default="scope">{{ dateTimeLabel(scope.row.effectiveAt) }}</template>
      </el-table-column>
      <el-table-column label="审核意见" prop="reviewRemark" min-width="150" show-overflow-tooltip>
        <template #default="scope">{{ scope.row.reviewRemark || '-' }}</template>
      </el-table-column>
      <el-table-column label="更新者" width="100" align="center">
        <template #default="scope">{{ scope.row.updateByName || '-' }}</template>
      </el-table-column>
      <el-table-column label="操作" width="290" align="center" fixed="right">
        <template #default="scope">
          <el-button
            v-if="canEdit(scope.row)"
            v-hasPermi="['pm:project:edit']"
            link
            type="primary"
            @click="handleUpdate(scope.row)"
          >编辑</el-button>
          <el-button
            v-for="target in actionsOf(scope.row.approvalStatus)"
            :key="target"
            v-hasPermi="['pm:project:edit']"
            link
            :type="changeActions[target].type"
            :icon="changeActions[target].icon"
            @click="openStatus(scope.row, target)"
          >{{ changeActions[target].label }}</el-button>
          <el-button
            v-if="canDelete(scope.row)"
            v-hasPermi="['pm:project:edit']"
            link
            type="danger"
            @click="handleDelete(scope.row)"
          >删除</el-button>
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

    <!-- 状态流转 / 审批 -->
    <el-dialog v-model="statusVisible" :title="statusTitle" width="540px" append-to-body>
      <el-descriptions :column="1" size="small" border class="summary">
        <el-descriptions-item label="变更">{{ statusRow.changeNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="当前状态">
          <dict-tag :options="erp_pm_change_status" :value="statusRow.approvalStatus" />
        </el-descriptions-item>
        <el-descriptions-item label="目标状态">
          <dict-tag :options="erp_pm_change_status" :value="statusTarget" />
        </el-descriptions-item>
      </el-descriptions>
      <el-alert
        v-if="statusMeta"
        type="info"
        :closable="false"
        show-icon
        :title="statusMeta.hint"
        style="margin-bottom: 12px"
      />
      <el-form label-width="80px">
        <el-form-item label="审核意见">
          <el-input
            v-model="statusRemark"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            :placeholder="needReviewRemark(statusTarget) ? '可选，填写批准/驳回意见' : '可选，随状态一并写入变更记录'"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="statusVisible = false">取消</el-button>
        <el-button type="primary" :loading="statusSubmitting" @click="submitStatus">确定</el-button>
      </template>
    </el-dialog>

    <!-- 新增 / 编辑变更 -->
    <el-dialog v-model="formVisible" :title="formTitle" width="860px" append-to-body>
      <el-form ref="formRef" :model="form" :rules="formRules" label-width="110px">
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="所属项目" prop="projectId">
              <ProjectSelect v-model="form.projectId" :disabled="!!form.id" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="变更类型" prop="changeType">
              <el-select v-model="form.changeType" placeholder="请选择变更类型" style="width: 100%">
                <el-option v-for="item in erp_pm_change_type" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="变更原因" prop="changeReason">
              <el-input v-model="form.changeReason" type="textarea" :rows="2" placeholder="请说明变更原因与背景" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="影响分析" prop="impactAnalysis">
              <el-input
                v-model="form.impactAnalysis"
                type="textarea"
                :rows="2"
                placeholder="可选，对交期、成本、品质和交付的影响分析"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="审核人" prop="reviewerUserId">
              <el-select v-model="form.reviewerUserId" filterable clearable placeholder="可选" style="width: 100%">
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
            <el-form-item label="计划生效时间" prop="effectiveAt">
              <el-date-picker
                v-model="form.effectiveAt"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                placeholder="可选，批准时为空则取当前时间"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="变更前数据" prop="beforeData">
              <el-input
                v-model="form.beforeData"
                type="textarea"
                :rows="3"
                placeholder='可选，JSON 文本，如 {"planEndDate":"2026-12-31"}'
              />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="变更后数据" prop="afterData">
              <el-input
                v-model="form.afterData"
                type="textarea"
                :rows="3"
                placeholder='可选，JSON 文本，如 {"planEndDate":"2027-01-15"}'
              />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="关联需求ID" prop="relatedRequirementId">
              <el-input v-model="form.relatedRequirementId" placeholder="可选" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="关联BOM版本" prop="relatedBomVersionId">
              <el-input v-model="form.relatedBomVersionId" placeholder="可选" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="关联预算ID" prop="relatedBudgetId">
              <el-input v-model="form.relatedBudgetId" placeholder="可选" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="备注" prop="remark">
              <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="500" show-word-limit placeholder="可选" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-alert
          v-if="form.id"
          type="info"
          :closable="false"
          show-icon
          title="仅草稿/已驳回的变更允许修改；审批与生效请使用列表中的动作按钮。"
        />
      </el-form>
      <template #footer>
        <el-button @click="formVisible = false">取消</el-button>
        <el-button type="primary" :loading="formSubmitting" @click="submitForm">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.summary {
  margin-bottom: 14px;
}
</style>
