<script setup lang="ts" name="ProjectIssue">
/**
 * 项目问题管理
 *
 * - 状态机（服务端校验）：OPEN → IN_PROGRESS → RESOLVED → CLOSED，OPEN/IN_PROGRESS → CANCELLED，
 *   CLOSED/CANCELLED 为终态；RESOLVED 由服务端写实际解决日期，CLOSED 写关闭人
 * - 「状态流转」与「关闭」共用 pm:issue:close 权限（库内只种了这一条变更权限，见控制器注释）
 * - 仅 OPEN/CANCELLED 可删除；CLOSED/CANCELLED 不可编辑
 * - 列表只返回 projectId/ownerUserId，项目名与责任人姓名在前端按档案解析，解析失败回退展示ID
 * - 状态动作按钮按 issueTransitions（与服务端 ISSUE_TRANSITIONS 对齐）动态渲染，避免提交非法流转
 */
import type { ProjectIssue, ProjectIssueForm, ProjectIssueQuery } from '@/types/api/plm/issue'
import type { User } from '@/types/api/system/access/user'
import { addIssue, changeIssueStatus, delIssue, getIssue, listIssue, updateIssue } from '@/api/plm/issue'
import { listProject } from '@/api/plm/project'
import { listUser } from '@/api/system/access/user'
import ProjectSelect from '@/views/plm/shared/ProjectSelect.vue'
import { useRoute } from 'vue-router'

const { proxy } = getCurrentInstance() as any
const route = useRoute()
const initialProjectId = typeof route.query.projectId === 'string' ? route.query.projectId : undefined
const { erp_pm_issue_type, erp_pm_issue_status, erp_pm_issue_severity } = useDict(
  'erp_pm_issue_type',
  'erp_pm_issue_status',
  'erp_pm_issue_severity',
)

const loading = ref(false)
const showSearch = ref(true)
const list = ref<ProjectIssue[]>([])
const total = ref(0)

const query = reactive<ProjectIssueQuery>({
  pageNum: 1,
  pageSize: 10,
  projectId: initialProjectId,
  issueNo: undefined,
  title: undefined,
  issueType: undefined,
  severity: undefined,
  status: undefined,
  ownerUserId: undefined,
})

/** 列表只返回 projectId，加载项目名映射用于展示（超出 500 条时回退显示ID） */
const projectNames = ref<Record<string, string>>({})
/** 责任人下拉与姓名映射 */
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

function getList() {
  loading.value = true
  listIssue({ ...query })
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

interface IssueActionMeta {
  label: string
  type: ActionType
  icon: string
  hint: string
}

const issueActions: Record<string, IssueActionMeta> = {
  IN_PROGRESS: {
    label: '开始处理',
    type: 'primary',
    icon: 'VideoPlay',
    hint: '问题进入处理中，仍可编辑；可继续流转为已解决或取消。',
  },
  RESOLVED: {
    label: '标记解决',
    type: 'success',
    icon: 'CircleCheck',
    hint: '标记解决后服务端写入实际解决日期（当天）；之后仅可关闭。',
  },
  CLOSED: {
    label: '关闭',
    type: 'info',
    icon: 'Lock',
    hint: '关闭后记录关闭人，问题进入终态，不可再流转或编辑。',
  },
  CANCELLED: {
    label: '取消',
    type: 'danger',
    icon: 'CircleClose',
    hint: '取消后问题进入终态，不可编辑，仅允许删除。',
  },
}

/** 与服务端 ISSUE_TRANSITIONS 对齐 */
const issueTransitions: Record<string, string[]> = {
  OPEN: ['IN_PROGRESS', 'CANCELLED'],
  IN_PROGRESS: ['RESOLVED', 'CANCELLED'],
  RESOLVED: ['CLOSED'],
}

function actionsOf(status?: string): string[] {
  if (!status) return []
  return issueTransitions[status] || []
}

/** 已关闭/已取消不可编辑（服务端同口径） */
function canEdit(row: ProjectIssue): boolean {
  return row.status !== 'CLOSED' && row.status !== 'CANCELLED'
}

/** 仅待处理/已取消可删除（服务端同口径） */
function canDelete(row: ProjectIssue): boolean {
  return row.status === 'OPEN' || row.status === 'CANCELLED'
}

// ===== 状态流转弹窗 =====
const statusVisible = ref(false)
const statusSubmitting = ref(false)
const statusTarget = ref('')
const statusRow = ref<ProjectIssue>({})
const statusRemark = ref('')

const statusMeta = computed<IssueActionMeta | undefined>(() => issueActions[statusTarget.value])
const statusTitle = computed(() => (statusMeta.value ? `${statusMeta.value.label}问题` : '问题状态流转'))

function openStatus(row: ProjectIssue, target: string) {
  statusRow.value = row
  statusTarget.value = target
  statusRemark.value = ''
  statusVisible.value = true
}

function submitStatus() {
  if (!statusRow.value.id || !statusTarget.value) return
  statusSubmitting.value = true
  changeIssueStatus(statusRow.value.id, {
    status: statusTarget.value,
    remark: statusRemark.value?.trim() || undefined,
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
const formTitle = ref('新增问题')

const form = reactive<ProjectIssueForm>({
  id: undefined,
  version: undefined,
  projectId: undefined,
  issueType: undefined,
  severity: undefined,
  title: undefined,
  description: undefined,
  impactScope: undefined,
  temporaryAction: undefined,
  rootCause: undefined,
  solution: undefined,
  ownerUserId: undefined,
  planResolveDate: undefined,
  remark: undefined,
})

const formRules = {
  projectId: [{ required: true, message: '请选择所属项目', trigger: 'change' }],
  issueType: [{ required: true, message: '请选择问题类型', trigger: 'change' }],
  severity: [{ required: true, message: '请选择严重程度', trigger: 'change' }],
  title: [{ required: true, message: '问题标题不能为空', trigger: 'blur' }],
  description: [{ required: true, message: '问题描述不能为空', trigger: 'blur' }],
  ownerUserId: [{ required: true, message: '请选择问题责任人', trigger: 'change' }],
}

function resetFormModel() {
  Object.assign(form, {
    id: undefined,
    version: undefined,
    projectId: undefined,
    issueType: undefined,
    severity: undefined,
    title: undefined,
    description: undefined,
    impactScope: undefined,
    temporaryAction: undefined,
    rootCause: undefined,
    solution: undefined,
    ownerUserId: undefined,
    planResolveDate: undefined,
    remark: undefined,
  })
}

function handleAdd() {
  resetFormModel()
  formTitle.value = '新增问题'
  formVisible.value = true
  nextTick(() => formRef.value?.clearValidate())
}

function handleUpdate(row: ProjectIssue) {
  resetFormModel()
  formTitle.value = `编辑问题（${row.issueNo || '-'}）`
  formVisible.value = true
  nextTick(() => formRef.value?.clearValidate())
  getIssue(row.id!).then((res) => {
    const data = res.data || {}
    Object.assign(form, {
      id: data.id,
      version: data.version,
      projectId: data.projectId,
      issueType: data.issueType,
      severity: data.severity,
      title: data.title,
      description: data.description,
      impactScope: data.impactScope,
      temporaryAction: data.temporaryAction,
      rootCause: data.rootCause,
      solution: data.solution,
      ownerUserId: data.ownerUserId,
      planResolveDate: data.planResolveDate,
      remark: data.remark,
    })
  })
}

function submitForm() {
  formRef.value
    .validate()
    .catch(() => false)
    .then((valid: boolean) => {
      if (!valid) return
      formSubmitting.value = true
      const payload: ProjectIssueForm = {
        id: form.id,
        version: form.version,
        projectId: form.projectId,
        issueType: form.issueType,
        severity: form.severity,
        title: form.title?.trim(),
        description: form.description?.trim(),
        impactScope: form.impactScope?.trim() || undefined,
        temporaryAction: form.temporaryAction?.trim() || undefined,
        rootCause: form.rootCause?.trim() || undefined,
        solution: form.solution?.trim() || undefined,
        ownerUserId: form.ownerUserId,
        planResolveDate: form.planResolveDate || undefined,
        remark: form.remark?.trim() || undefined,
      }
      const request = payload.id ? updateIssue(payload) : addIssue(payload)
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
function handleDelete(row: ProjectIssue) {
  proxy?.$modal
    .confirm(`是否确认删除问题「${row.title || row.issueNo}」？仅待处理/已取消的问题允许删除。`)
    .then(() => delIssue(row.id!))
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
      <el-form-item label="问题编号" prop="issueNo">
        <el-input
          v-model="query.issueNo"
          placeholder="编号关键字"
          clearable
          style="width: 150px"
          @keyup.enter="handleQuery"
        />
      </el-form-item>
      <el-form-item label="标题" prop="title">
        <el-input
          v-model="query.title"
          placeholder="标题关键字"
          clearable
          style="width: 160px"
          @keyup.enter="handleQuery"
        />
      </el-form-item>
      <el-form-item label="类型" prop="issueType">
        <el-select v-model="query.issueType" placeholder="全部" clearable style="width: 120px">
          <el-option v-for="item in erp_pm_issue_type" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="严重程度" prop="severity">
        <el-select v-model="query.severity" placeholder="全部" clearable style="width: 120px">
          <el-option v-for="item in erp_pm_issue_severity" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="状态" prop="status">
        <el-select v-model="query.status" placeholder="全部" clearable style="width: 120px">
          <el-option v-for="item in erp_pm_issue_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="责任人" prop="ownerUserId">
        <el-select v-model="query.ownerUserId" filterable clearable placeholder="全部" style="width: 150px">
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
        <el-button v-hasPermi="['pm:issue:add']" type="primary" plain icon="Plus" @click="handleAdd">新增问题</el-button>
      </el-col>
      <right-toolbar v-model:show-search="showSearch" @query-table="getList" />
    </el-row>

    <el-table v-loading="loading" :data="list" border>
      <el-table-column label="问题编号" prop="issueNo" width="150" show-overflow-tooltip />
      <el-table-column label="项目" min-width="180" show-overflow-tooltip>
        <template #default="scope">{{ projectLabel(scope.row.projectId) }}</template>
      </el-table-column>
      <el-table-column label="类型" width="90" align="center">
        <template #default="scope">
          <dict-tag :options="erp_pm_issue_type" :value="scope.row.issueType" />
        </template>
      </el-table-column>
      <el-table-column label="严重程度" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="erp_pm_issue_severity" :value="scope.row.severity" />
        </template>
      </el-table-column>
      <el-table-column label="问题标题" prop="title" min-width="200" show-overflow-tooltip />
      <el-table-column label="责任人" width="100" align="center">
        <template #default="scope">{{ userName(scope.row.ownerUserId) }}</template>
      </el-table-column>
      <el-table-column label="计划解决" prop="planResolveDate" width="110" align="center">
        <template #default="scope">{{ scope.row.planResolveDate || '-' }}</template>
      </el-table-column>
      <el-table-column label="实际解决" prop="actualResolveDate" width="110" align="center">
        <template #default="scope">{{ scope.row.actualResolveDate || '-' }}</template>
      </el-table-column>
      <el-table-column label="状态" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="erp_pm_issue_status" :value="scope.row.status" />
        </template>
      </el-table-column>
      <el-table-column label="更新者" width="100" align="center">
        <template #default="scope">{{ scope.row.updateByName || '-' }}</template>
      </el-table-column>
      <el-table-column label="操作" width="290" align="center" fixed="right">
        <template #default="scope">
          <el-button
            v-if="canEdit(scope.row)"
            v-hasPermi="['pm:issue:edit']"
            link
            type="primary"
            @click="handleUpdate(scope.row)"
          >编辑</el-button>
          <el-button
            v-for="target in actionsOf(scope.row.status)"
            :key="target"
            v-hasPermi="['pm:issue:close']"
            link
            :type="issueActions[target].type"
            :icon="issueActions[target].icon"
            @click="openStatus(scope.row, target)"
          >{{ issueActions[target].label }}</el-button>
          <el-button
            v-if="canDelete(scope.row)"
            v-hasPermi="['pm:issue:remove']"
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

    <!-- 状态流转 / 关闭 -->
    <el-dialog v-model="statusVisible" :title="statusTitle" width="540px" append-to-body>
      <el-descriptions :column="1" size="small" border class="summary">
        <el-descriptions-item label="问题">{{ statusRow.issueNo || '-' }} {{ statusRow.title || '' }}</el-descriptions-item>
        <el-descriptions-item label="当前状态">
          <dict-tag :options="erp_pm_issue_status" :value="statusRow.status" />
        </el-descriptions-item>
        <el-descriptions-item label="目标状态">
          <dict-tag :options="erp_pm_issue_status" :value="statusTarget" />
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
      <el-form label-width="70px">
        <el-form-item label="备注">
          <el-input
            v-model="statusRemark"
            type="textarea"
            :rows="3"
            maxlength="500"
            show-word-limit
            placeholder="可选，随状态一并写入问题备注"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="statusVisible = false">取消</el-button>
        <el-button type="primary" :loading="statusSubmitting" @click="submitStatus">确定</el-button>
      </template>
    </el-dialog>

    <!-- 新增 / 编辑问题 -->
    <el-dialog v-model="formVisible" :title="formTitle" width="820px" append-to-body>
      <el-form ref="formRef" :model="form" :rules="formRules" label-width="100px">
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="所属项目" prop="projectId">
              <ProjectSelect v-model="form.projectId" :disabled="!!form.id" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="问题类型" prop="issueType">
              <el-select v-model="form.issueType" placeholder="请选择问题类型" style="width: 100%">
                <el-option v-for="item in erp_pm_issue_type" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="严重程度" prop="severity">
              <el-select v-model="form.severity" placeholder="请选择严重程度" style="width: 100%">
                <el-option
                  v-for="item in erp_pm_issue_severity"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="责任人" prop="ownerUserId">
              <el-select v-model="form.ownerUserId" filterable clearable placeholder="请选择问题责任人" style="width: 100%">
                <el-option
                  v-for="item in userOptions"
                  :key="item.userId"
                  :label="item.cnName || item.userName"
                  :value="String(item.userId)"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="问题标题" prop="title">
              <el-input v-model="form.title" placeholder="请输入问题标题" maxlength="200" show-word-limit />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="问题描述" prop="description">
              <el-input v-model="form.description" type="textarea" :rows="3" placeholder="请描述问题现象与影响" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="计划解决" prop="planResolveDate">
              <el-date-picker
                v-model="form.planResolveDate"
                type="date"
                value-format="YYYY-MM-DD"
                placeholder="计划解决日期"
                style="width: 100%"
              />
              <div v-if="form.id" class="form-tip">留空表示保持原计划日期不变</div>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="影响范围" prop="impactScope">
              <el-input v-model="form.impactScope" placeholder="可选，如影响 A 线交付" maxlength="500" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="临时措施" prop="temporaryAction">
              <el-input v-model="form.temporaryAction" type="textarea" :rows="2" placeholder="可选，遏制问题的临时措施" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="根因分析" prop="rootCause">
              <el-input v-model="form.rootCause" type="textarea" :rows="2" placeholder="可选，问题根因" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="解决方案" prop="solution">
              <el-input v-model="form.solution" type="textarea" :rows="2" placeholder="可选，最终解决方案" />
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
          title="已关闭/已取消的问题不允许编辑；状态流转请在列表的操作列使用动作按钮。"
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

.form-tip {
  font-size: 12px;
  color: #909399;
  line-height: 1.5;
}
</style>
