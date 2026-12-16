<script setup lang="ts" name="ProjectRequirement">
/**
 * 项目需求管理
 *
 * - 一条需求编号对应多行版本记录：新增生成 V1，状态由服务端写入（默认 DRAFT）
 * - 状态变更只发生在「新增 / 修订」：「修订」(POST /pm/requirement/{id}/revise) 生成下一版本，
 *   旧版本由服务端置为 CLOSED，历史版本只读（编辑与修订按钮自动隐藏）
 * - 需求类型/优先级为空时服务端取字典默认值（FUNCTIONAL / NORMAL），前端预置默认值并提交
 * - 详情抽屉通过 RequirementDetailVO 展示当前版本 + 同编号完整版本链，可切换查看历史版本
 */
import type {
  ProjectRequirement,
  ProjectRequirementDetail,
  ProjectRequirementForm,
  ProjectRequirementQuery,
  ProjectRequirementReviseForm,
} from '@/types/api/plm/requirement'
import {
  addRequirement,
  delRequirement,
  getRequirement,
  listRequirement,
  reviseRequirement,
  updateRequirement,
} from '@/api/plm/requirement'
import { listProject } from '@/api/plm/project'
import ProjectSelect from '@/views/plm/shared/ProjectSelect.vue'
import { useRoute } from 'vue-router'

const { proxy } = getCurrentInstance() as any
const route = useRoute()
const initialProjectId = typeof route.query.projectId === 'string' ? route.query.projectId : undefined
const { erp_pm_requirement_type, erp_pm_requirement_status, erp_pm_requirement_source, erp_pm_priority } =
  useDict('erp_pm_requirement_type', 'erp_pm_requirement_status', 'erp_pm_requirement_source', 'erp_pm_priority')

const loading = ref(false)
const showSearch = ref(true)
const list = ref<ProjectRequirement[]>([])
const total = ref(0)
const selectedIds = ref<string[]>([])

const query = reactive<ProjectRequirementQuery>({
  pageNum: 1,
  pageSize: 10,
  projectId: initialProjectId,
  status: undefined,
  requirementType: undefined,
  sourceType: undefined,
  requirementNo: undefined,
  requirementName: undefined,
})

/** 列表只返回 projectId，加载项目名映射用于展示（超出 500 条时回退显示ID） */
const projectNames = ref<Record<string, string>>({})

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

function projectLabel(projectId?: string): string {
  if (!projectId) return '-'
  return projectNames.value[projectId] || projectId
}

function getList() {
  loading.value = true
  listRequirement({ ...query })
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

function handleSelectionChange(rows: ProjectRequirement[]) {
  selectedIds.value = rows.map((item) => item.id!).filter(Boolean)
}

/** 历史版本（服务端修订时置 CLOSED）：只读，禁止编辑/再次修订 */
function isHistory(status?: string): boolean {
  return status === 'CLOSED'
}

// ===== 新增 / 编辑弹窗 =====
const formVisible = ref(false)
const formSubmitting = ref(false)
const formRef = ref()
const formTitle = ref('新增需求')

const form = reactive<ProjectRequirementForm>({
  id: undefined,
  version: undefined,
  projectId: undefined,
  requirementType: 'FUNCTIONAL',
  requirementName: undefined,
  requirementDesc: undefined,
  targetValue: undefined,
  acceptanceCriteria: undefined,
  priority: 'NORMAL',
  sourceType: undefined,
  remark: undefined,
})

const formRules = {
  projectId: [{ required: true, message: '请选择项目', trigger: 'change' }],
  requirementType: [{ required: true, message: '请选择需求类型', trigger: 'change' }],
  requirementName: [{ required: true, message: '需求名称不能为空', trigger: 'blur' }],
  requirementDesc: [{ required: true, message: '需求内容不能为空', trigger: 'blur' }],
  acceptanceCriteria: [{ required: true, message: '验收标准不能为空', trigger: 'blur' }],
  priority: [{ required: true, message: '请选择优先级', trigger: 'change' }],
}

function resetFormModel() {
  Object.assign(form, {
    id: undefined,
    version: undefined,
    projectId: undefined,
    requirementType: 'FUNCTIONAL',
    requirementName: undefined,
    requirementDesc: undefined,
    targetValue: undefined,
    acceptanceCriteria: undefined,
    priority: 'NORMAL',
    sourceType: undefined,
    remark: undefined,
  })
}

function handleAdd() {
  resetFormModel()
  formTitle.value = '新增需求'
  formVisible.value = true
  nextTick(() => formRef.value?.clearValidate())
}

function handleUpdate(row: ProjectRequirement) {
  resetFormModel()
  Object.assign(form, {
    id: row.id,
    version: row.version,
    projectId: row.projectId,
    requirementType: row.requirementType || 'FUNCTIONAL',
    requirementName: row.requirementName,
    requirementDesc: row.requirementDesc,
    targetValue: row.targetValue,
    acceptanceCriteria: row.acceptanceCriteria,
    priority: row.priority || 'NORMAL',
    sourceType: row.sourceType,
    remark: row.remark,
  })
  formTitle.value = `编辑需求（V${row.versionNo ?? 1}）`
  formVisible.value = true
  nextTick(() => formRef.value?.clearValidate())
}

async function submitForm() {
  const valid = await formRef.value
    .validate()
    .then(() => true)
    .catch(() => false)
  if (!valid) return
  formSubmitting.value = true
  try {
    if (form.id) {
      await updateRequirement({ ...form })
      proxy?.$modal.msgSuccess('修改成功')
      formVisible.value = false
      getList()
    } else {
      const res = await addRequirement({ ...form })
      proxy?.$modal.msgSuccess('新增成功')
      formVisible.value = false
      getList()
      if (res?.data) openDetail(res.data)
    }
  } finally {
    formSubmitting.value = false
  }
}

// ===== 修订弹窗 =====
const reviseVisible = ref(false)
const reviseSubmitting = ref(false)
const reviseRef = ref()
const reviseTarget = ref<ProjectRequirement>({})

const reviseForm = reactive<ProjectRequirementReviseForm>({
  version: undefined,
  changeReason: undefined,
  requirementType: undefined,
  requirementName: undefined,
  requirementDesc: undefined,
  targetValue: undefined,
  acceptanceCriteria: undefined,
  priority: undefined,
  sourceType: undefined,
  remark: undefined,
})

const reviseRules = {
  changeReason: [{ required: true, message: '版本变更原因不能为空', trigger: 'blur' }],
  requirementName: [{ required: true, message: '需求名称不能为空', trigger: 'blur' }],
  requirementDesc: [{ required: true, message: '需求内容不能为空', trigger: 'blur' }],
  acceptanceCriteria: [{ required: true, message: '验收标准不能为空', trigger: 'blur' }],
}

function handleRevise(row: ProjectRequirement) {
  reviseTarget.value = row
  Object.assign(reviseForm, {
    version: row.version,
    changeReason: undefined,
    requirementType: row.requirementType || 'FUNCTIONAL',
    requirementName: row.requirementName,
    requirementDesc: row.requirementDesc,
    targetValue: row.targetValue,
    acceptanceCriteria: row.acceptanceCriteria,
    priority: row.priority || 'NORMAL',
    sourceType: row.sourceType,
    remark: row.remark,
  })
  reviseVisible.value = true
  nextTick(() => reviseRef.value?.clearValidate())
}

async function submitRevise() {
  const valid = await reviseRef.value
    .validate()
    .then(() => true)
    .catch(() => false)
  if (!valid) return
  reviseSubmitting.value = true
  try {
    const res = await reviseRequirement(reviseTarget.value.id!, { ...reviseForm })
    proxy?.$modal.msgSuccess('修订成功，已生成新版本（旧版本置为已关闭）')
    reviseVisible.value = false
    getList()
    if (res?.data) openDetail(res.data)
  } finally {
    reviseSubmitting.value = false
  }
}

// ===== 详情抽屉 =====
const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<ProjectRequirementDetail>({})
const activeVersion = ref<ProjectRequirement>({})

function openDetail(id: string) {
  detailVisible.value = true
  detailLoading.value = true
  detail.value = {}
  activeVersion.value = {}
  getRequirement(id)
    .then((res) => {
      detail.value = res.data || {}
      activeVersion.value = detail.value.requirement || {}
    })
    .finally(() => {
      detailLoading.value = false
    })
}

function reloadDetail() {
  if (activeVersion.value.id) openDetail(activeVersion.value.id)
}

function pickVersion(row: ProjectRequirement) {
  activeVersion.value = row
}

/** 仅最新版本（版本链倒序第一行）且未关闭时允许修订 */
const canRevise = computed(() => {
  if (!activeVersion.value.id || isHistory(activeVersion.value.status)) return false
  return detail.value.versions?.[0]?.id === activeVersion.value.id
})

function versionRowClass({ row }: { row: ProjectRequirement }) {
  return row.id === activeVersion.value.id ? 'current-version-row' : ''
}

// ===== 删除 =====
function handleDelete(row?: ProjectRequirement) {
  const ids = row?.id ? [row.id] : selectedIds.value
  if (!ids.length) {
    proxy?.$modal.msgWarning('请选择要删除的需求')
    return
  }
  proxy?.$modal
    .confirm(`是否确认删除选中的 ${ids.length} 条需求记录？`)
    .then(() => delRequirement(ids))
    .then(() => {
      proxy?.$modal.msgSuccess('删除成功')
      getList()
      if (detailVisible.value && ids.includes(activeVersion.value.id || '')) detailVisible.value = false
    })
    .catch(() => {})
}

loadProjectNames()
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
      <el-form-item label="状态" prop="status">
        <el-select v-model="query.status" placeholder="全部" clearable style="width: 130px">
          <el-option v-for="item in erp_pm_requirement_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="类型" prop="requirementType">
        <el-select v-model="query.requirementType" placeholder="全部" clearable style="width: 120px">
          <el-option v-for="item in erp_pm_requirement_type" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="来源" prop="sourceType">
        <el-select v-model="query.sourceType" placeholder="全部" clearable style="width: 120px">
          <el-option v-for="item in erp_pm_requirement_source" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="需求编号" prop="requirementNo">
        <el-input v-model="query.requirementNo" placeholder="编号关键字" clearable style="width: 160px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="需求名称" prop="requirementName">
        <el-input v-model="query.requirementName" placeholder="名称关键字" clearable style="width: 160px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button v-hasPermi="['pm:requirement:add']" type="primary" plain icon="Plus" @click="handleAdd">新增需求</el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button
          v-hasPermi="['pm:requirement:remove']"
          type="danger"
          plain
          icon="Delete"
          :disabled="!selectedIds.length"
          @click="handleDelete()"
        >批量删除</el-button>
      </el-col>
      <right-toolbar v-model:show-search="showSearch" @query-table="getList" />
    </el-row>

    <el-table v-loading="loading" :data="list" border @selection-change="handleSelectionChange">
      <el-table-column type="selection" width="50" align="center" />
      <el-table-column label="需求编号" prop="requirementNo" width="150" show-overflow-tooltip />
      <el-table-column label="需求名称" prop="requirementName" min-width="170" show-overflow-tooltip />
      <el-table-column label="版本" width="80" align="center">
        <template #default="scope">
          <el-tag size="small" type="info">V{{ scope.row.versionNo ?? 1 }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="类型" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="erp_pm_requirement_type" :value="scope.row.requirementType" />
        </template>
      </el-table-column>
      <el-table-column label="优先级" width="90" align="center">
        <template #default="scope">
          <dict-tag :options="erp_pm_priority" :value="scope.row.priority" />
        </template>
      </el-table-column>
      <el-table-column label="状态" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="erp_pm_requirement_status" :value="scope.row.status" />
        </template>
      </el-table-column>
      <el-table-column label="来源" width="90" align="center">
        <template #default="scope">
          <dict-tag :options="erp_pm_requirement_source" :value="scope.row.sourceType" />
        </template>
      </el-table-column>
      <el-table-column label="目标值/规格" prop="targetValue" min-width="140" show-overflow-tooltip />
      <el-table-column label="所属项目" min-width="180" show-overflow-tooltip>
        <template #default="scope">{{ projectLabel(scope.row.projectId) }}</template>
      </el-table-column>
      <el-table-column label="确认时间" prop="confirmedAt" width="160" align="center">
        <template #default="scope">{{ scope.row.confirmedAt || '-' }}</template>
      </el-table-column>
      <el-table-column label="更新者" prop="updateByName" width="100" align="center">
        <template #default="scope">{{ scope.row.updateByName || '-' }}</template>
      </el-table-column>
      <el-table-column label="操作" width="230" align="center" fixed="right">
        <template #default="scope">
          <el-button v-hasPermi="['pm:requirement:query']" link type="primary" @click="openDetail(scope.row.id)">详情</el-button>
          <el-button
            v-if="!isHistory(scope.row.status)"
            v-hasPermi="['pm:requirement:edit']"
            link
            type="primary"
            @click="handleUpdate(scope.row)"
          >编辑</el-button>
          <el-button
            v-if="!isHistory(scope.row.status)"
            v-hasPermi="['pm:requirement:add']"
            link
            type="warning"
            @click="handleRevise(scope.row)"
          >修订</el-button>
          <el-button v-hasPermi="['pm:requirement:remove']" link type="danger" @click="handleDelete(scope.row)">删除</el-button>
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

    <!-- 新增 / 编辑需求 -->
    <el-dialog v-model="formVisible" :title="formTitle" width="680px" append-to-body>
      <el-form ref="formRef" :model="form" :rules="formRules" label-width="100px">
        <el-form-item label="所属项目" prop="projectId">
          <ProjectSelect v-model="form.projectId" :disabled="!!form.id" />
        </el-form-item>
        <el-form-item label="需求类型" prop="requirementType">
          <el-select v-model="form.requirementType" placeholder="请选择需求类型" style="width: 100%">
            <el-option v-for="item in erp_pm_requirement_type" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="需求名称" prop="requirementName">
          <el-input v-model="form.requirementName" placeholder="请输入需求名称" maxlength="200" />
        </el-form-item>
        <el-form-item label="需求内容" prop="requirementDesc">
          <el-input v-model="form.requirementDesc" type="textarea" :rows="3" placeholder="请输入需求内容" />
        </el-form-item>
        <el-form-item label="目标值/规格" prop="targetValue">
          <el-input v-model="form.targetValue" placeholder="可选，如 ≥95dB / 5±0.1mm" maxlength="200" />
        </el-form-item>
        <el-form-item label="验收标准" prop="acceptanceCriteria">
          <el-input v-model="form.acceptanceCriteria" type="textarea" :rows="2" placeholder="请输入验收标准" />
        </el-form-item>
        <el-form-item label="优先级" prop="priority">
          <el-select v-model="form.priority" placeholder="请选择优先级" style="width: 100%">
            <el-option v-for="item in erp_pm_priority" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="需求来源" prop="sourceType">
          <el-select v-model="form.sourceType" placeholder="可选" clearable style="width: 100%">
            <el-option v-for="item in erp_pm_requirement_source" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="备注" prop="remark">
          <el-input v-model="form.remark" type="textarea" :rows="2" placeholder="可选" maxlength="500" />
        </el-form-item>
        <el-alert
          v-if="form.id"
          type="info"
          :closable="false"
          show-icon
          title="如需变更需求内容并保留历史，请使用「修订」生成新版本；此处仅修改当前版本。"
        />
      </el-form>
      <template #footer>
        <el-button @click="formVisible = false">取消</el-button>
        <el-button type="primary" :loading="formSubmitting" @click="submitForm">确定</el-button>
      </template>
    </el-dialog>

    <!-- 修订需求 -->
    <el-dialog v-model="reviseVisible" title="修订需求（生成新版本）" width="680px" append-to-body>
      <el-alert
        type="warning"
        :closable="false"
        show-icon
        title="提交后服务端生成同需求编号的下一版本，当前版本自动置为「已关闭」；未修改字段沿用旧版本值。"
        style="margin-bottom: 12px"
      />
      <el-form ref="reviseRef" :model="reviseForm" :rules="reviseRules" label-width="100px">
        <el-form-item label="需求编号">
          <el-input :model-value="reviseTarget.requirementNo" disabled />
        </el-form-item>
        <el-form-item label="当前版本">
          <el-input :model-value="`V${reviseTarget.versionNo ?? 1}`" disabled />
        </el-form-item>
        <el-form-item label="变更原因" prop="changeReason">
          <el-input v-model="reviseForm.changeReason" type="textarea" :rows="2" placeholder="请输入本次版本变更原因" maxlength="1000" />
        </el-form-item>
        <el-form-item label="需求类型" prop="requirementType">
          <el-select v-model="reviseForm.requirementType" placeholder="请选择需求类型" style="width: 100%">
            <el-option v-for="item in erp_pm_requirement_type" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="需求名称" prop="requirementName">
          <el-input v-model="reviseForm.requirementName" maxlength="200" />
        </el-form-item>
        <el-form-item label="需求内容" prop="requirementDesc">
          <el-input v-model="reviseForm.requirementDesc" type="textarea" :rows="3" />
        </el-form-item>
        <el-form-item label="目标值/规格" prop="targetValue">
          <el-input v-model="reviseForm.targetValue" maxlength="200" />
        </el-form-item>
        <el-form-item label="验收标准" prop="acceptanceCriteria">
          <el-input v-model="reviseForm.acceptanceCriteria" type="textarea" :rows="2" />
        </el-form-item>
        <el-form-item label="优先级" prop="priority">
          <el-select v-model="reviseForm.priority" placeholder="请选择优先级" style="width: 100%">
            <el-option v-for="item in erp_pm_priority" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="需求来源" prop="sourceType">
          <el-select v-model="reviseForm.sourceType" placeholder="可选" clearable style="width: 100%">
            <el-option v-for="item in erp_pm_requirement_source" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="备注" prop="remark">
          <el-input v-model="reviseForm.remark" type="textarea" :rows="2" maxlength="500" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="reviseVisible = false">取消</el-button>
        <el-button type="primary" :loading="reviseSubmitting" @click="submitRevise">确认修订</el-button>
      </template>
    </el-dialog>

    <!-- 需求详情（当前版本 + 版本链） -->
    <el-drawer v-model="detailVisible" title="需求详情" size="760px" append-to-body>
      <div v-loading="detailLoading">
        <el-descriptions :column="2" border size="small" class="detail-block">
          <el-descriptions-item label="需求编号">{{ activeVersion.requirementNo || '-' }}</el-descriptions-item>
          <el-descriptions-item label="版本号">V{{ activeVersion.versionNo ?? 1 }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <dict-tag :options="erp_pm_requirement_status" :value="activeVersion.status" />
          </el-descriptions-item>
          <el-descriptions-item label="所属项目">{{ projectLabel(activeVersion.projectId) }}</el-descriptions-item>
          <el-descriptions-item label="需求类型">
            <dict-tag :options="erp_pm_requirement_type" :value="activeVersion.requirementType" />
          </el-descriptions-item>
          <el-descriptions-item label="优先级">
            <dict-tag :options="erp_pm_priority" :value="activeVersion.priority" />
          </el-descriptions-item>
          <el-descriptions-item label="需求来源">
            <dict-tag :options="erp_pm_requirement_source" :value="activeVersion.sourceType" />
          </el-descriptions-item>
          <el-descriptions-item label="确认时间">{{ activeVersion.confirmedAt || '-' }}</el-descriptions-item>
          <el-descriptions-item label="需求名称" :span="2">{{ activeVersion.requirementName || '-' }}</el-descriptions-item>
          <el-descriptions-item label="需求内容" :span="2">
            <div class="pre-wrap">{{ activeVersion.requirementDesc || '-' }}</div>
          </el-descriptions-item>
          <el-descriptions-item label="目标值/规格" :span="2">{{ activeVersion.targetValue || '-' }}</el-descriptions-item>
          <el-descriptions-item label="验收标准" :span="2">
            <div class="pre-wrap">{{ activeVersion.acceptanceCriteria || '-' }}</div>
          </el-descriptions-item>
          <el-descriptions-item label="版本变更原因" :span="2">
            <div class="pre-wrap">{{ activeVersion.changeReason || '-' }}</div>
          </el-descriptions-item>
          <el-descriptions-item label="备注" :span="2">
            <div class="pre-wrap">{{ activeVersion.remark || '-' }}</div>
          </el-descriptions-item>
          <el-descriptions-item label="更新者">{{ activeVersion.updateByName || '-' }}</el-descriptions-item>
          <el-descriptions-item label="当前版本">
            <el-tag v-if="detail.versions?.[0]?.id === activeVersion.id" size="small" type="success">最新版本</el-tag>
            <span v-else>历史版本（只读）</span>
          </el-descriptions-item>
        </el-descriptions>

        <div class="detail-actions">
          <el-button v-if="canRevise" v-hasPermi="['pm:requirement:add']" type="warning" plain icon="EditPen" @click="handleRevise(activeVersion)">
            修订生成新版本
          </el-button>
          <el-button icon="Refresh" @click="reloadDetail">刷新</el-button>
        </div>

        <div class="section-title">版本链（共 {{ detail.versions?.length || 0 }} 个版本，按版本号倒序）</div>
        <el-table :data="detail.versions" border size="small" :row-class-name="versionRowClass">
          <el-table-column label="版本" prop="versionNo" width="70" align="center">
            <template #default="scope">V{{ scope.row.versionNo }}</template>
          </el-table-column>
          <el-table-column label="状态" width="100" align="center">
            <template #default="scope">
              <dict-tag :options="erp_pm_requirement_status" :value="scope.row.status" />
            </template>
          </el-table-column>
          <el-table-column label="需求名称" prop="requirementName" min-width="160" show-overflow-tooltip />
          <el-table-column label="变更原因" prop="changeReason" min-width="160" show-overflow-tooltip>
            <template #default="scope">{{ scope.row.changeReason || '-' }}</template>
          </el-table-column>
          <el-table-column label="确认时间" prop="confirmedAt" width="150" align="center">
            <template #default="scope">{{ scope.row.confirmedAt || '-' }}</template>
          </el-table-column>
          <el-table-column label="更新者" prop="updateByName" width="90" align="center">
            <template #default="scope">{{ scope.row.updateByName || '-' }}</template>
          </el-table-column>
          <el-table-column label="操作" width="80" align="center">
            <template #default="scope">
              <el-button link type="primary" @click="pickVersion(scope.row)">查看</el-button>
            </template>
          </el-table-column>
        </el-table>
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.detail-block {
  margin-bottom: 14px;
}

.query-select-wrap {
  display: inline-block;
  width: 220px;
}

.detail-actions {
  margin-bottom: 14px;
}

.section-title {
  font-weight: 600;
  margin-bottom: 8px;
}

.pre-wrap {
  white-space: pre-wrap;
  word-break: break-all;
}

:deep(.current-version-row) {
  background-color: var(--el-fill-color-light);
}
</style>
