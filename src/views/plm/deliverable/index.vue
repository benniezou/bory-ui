<script setup lang="ts" name="ProjectDeliverable">
/**
 * 项目交付物
 *
 * - 交付状态只能经「审核 / 交付」动作推进：新增固定 PLANNED（服务端强制）
 * - 审核 POST /pm/deliverable/{id}/review：通过 APPROVED / 驳回 REJECTED（驳回原因前端必填）
 * - 交付 POST /pm/deliverable/{id}/deliver：仅审核状态 APPROVED 且未交付/未验收时可用，
 *   服务端写 DELIVERED 与实际交付时间；终态 DELIVERED/ACCEPTED 不可删除
 * - 所属阶段复用阶段台账 GET /pm/phase/project/{projectId}，须与交付物同项目
 */
import type {
  ProjectDeliverable,
  ProjectDeliverableDeliverForm,
  ProjectDeliverableForm,
  ProjectDeliverableQuery,
  ProjectDeliverableReviewForm,
  ProjectPhaseOption,
} from '@/types/api/plm/deliverable'
import {
  addDeliverable,
  delDeliverable,
  deliverDeliverable,
  listDeliverable,
  listProjectPhase,
  reviewDeliverable,
  updateDeliverable,
} from '@/api/plm/deliverable'
import { listProject } from '@/api/plm/project'
import { listUser } from '@/api/system/access/user'
import type { User } from '@/types/api/system/access/user'
import ProjectSelect from '@/views/plm/shared/ProjectSelect.vue'
import { useRoute } from 'vue-router'

const { proxy } = getCurrentInstance() as any
const route = useRoute()
const initialProjectId = typeof route.query.projectId === 'string' ? route.query.projectId : undefined
const {
  erp_pm_deliverable_type,
  erp_pm_deliverable_review_status,
  erp_pm_delivery_status,
} = useDict('erp_pm_deliverable_type', 'erp_pm_deliverable_review_status', 'erp_pm_delivery_status')

const loading = ref(false)
const showSearch = ref(true)
const list = ref<ProjectDeliverable[]>([])
const total = ref(0)
const selectedIds = ref<string[]>([])

const query = reactive<ProjectDeliverableQuery>({
  pageNum: 1,
  pageSize: 10,
  projectId: initialProjectId,
  deliverableType: undefined,
  reviewStatus: undefined,
  deliveryStatus: undefined,
  deliverableCode: undefined,
  deliverableName: undefined,
})

/** 项目名映射与责任人映射（列表仅返回ID） */
const projectNames = ref<Record<string, string>>({})
const userOptions = ref<any[]>([])

/** 阶段选项缓存：projectId -> 阶段列表（用于列表阶段名映射与表单选择） */
const phaseCache = reactive<Record<string, ProjectPhaseOption[]>>({})
const phaseLoading = reactive<Record<string, boolean>>({})
/** 查询栏阶段下拉（依赖已选项目） */
const queryPhaseOptions = ref<ProjectPhaseOption[]>([])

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

/** 加载并缓存项目阶段（同项目只请求一次） */
function ensurePhases(projectId?: string): Promise<ProjectPhaseOption[]> {
  if (!projectId) return Promise.resolve([])
  if (phaseCache[projectId]) return Promise.resolve(phaseCache[projectId])
  if (phaseLoading[projectId]) return Promise.resolve([])
  phaseLoading[projectId] = true
  return listProjectPhase(projectId)
    .then((res) => {
      phaseCache[projectId] = res.data || []
      return phaseCache[projectId]
    })
    .catch(() => [])
    .finally(() => {
      phaseLoading[projectId] = false
    })
}

function phaseLabel(row: ProjectDeliverable): string {
  if (!row.phaseId) return '-'
  const options = row.projectId ? phaseCache[row.projectId] : undefined
  const hit = options?.find((item: ProjectPhaseOption) => item.id === row.phaseId)
  return hit ? [hit.phaseCode, hit.phaseName].filter(Boolean).join(' - ') || hit.phaseName || row.phaseId : row.phaseId
}

/** 切换项目时清空阶段过滤并加载该项目的阶段 */
watch(
  () => query.projectId,
  (projectId: string | undefined, oldProjectId: string | undefined) => {
    if (projectId === oldProjectId) return
    query.phaseId = undefined
    queryPhaseOptions.value = []
    ensurePhases(projectId).then((options) => {
      queryPhaseOptions.value = options
    })
  },
)

/** 终态交付状态：已交付 / 已验收（不可删除、不可再次交付） */
function isDeliveryFinal(deliveryStatus?: string): boolean {
  return deliveryStatus === 'DELIVERED' || deliveryStatus === 'ACCEPTED'
}

function getList() {
  loading.value = true
  listDeliverable({ ...query })
    .then((res) => {
      list.value = res.rows || []
      total.value = res.total || 0
      // 阶段名映射：为当前页涉及的少量项目补齐阶段缓存
      const projectIds = Array.from(
        new Set(list.value.map((item: ProjectDeliverable) => item.projectId).filter(Boolean) as string[]),
      ).slice(0, 10)
      projectIds.forEach((projectId) => {
        ensurePhases(projectId)
      })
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

function handleSelectionChange(rows: ProjectDeliverable[]) {
  selectedIds.value = rows.map((item) => item.id!).filter(Boolean)
}

// ===== 新增 / 编辑 =====
const formVisible = ref(false)
const formSubmitting = ref(false)
const formRef = ref()
const formTitle = ref('新增交付物')
const formPhaseOptions = ref<ProjectPhaseOption[]>([])

const form = reactive<ProjectDeliverableForm>({
  id: undefined,
  version: undefined,
  projectId: undefined,
  phaseId: undefined,
  deliverableName: undefined,
  deliverableType: 'DOCUMENT',
  fileId: undefined,
  versionNo: undefined,
  ownerUserId: undefined,
  remark: undefined,
})

/** 可选正整数ID校验（fileId 等跨模块引用，留空不校验） */
function optionalPositiveIdValidator(_rule: any, value: string, callback: (error?: Error) => void) {
  if (!value) {
    callback()
    return
  }
  if (!/^\d+$/.test(value) || Number(value) <= 0) {
    callback(new Error('必须为正整数ID'))
    return
  }
  callback()
}

const formRules = {
  projectId: [{ required: true, message: '请选择项目', trigger: 'change' }],
  deliverableName: [{ required: true, message: '交付物名称不能为空', trigger: 'blur' }],
  deliverableType: [{ required: true, message: '请选择交付物类型', trigger: 'change' }],
  fileId: [{ validator: optionalPositiveIdValidator, trigger: 'blur' }],
}

function resetFormModel() {
  Object.assign(form, {
    id: undefined,
    version: undefined,
    projectId: undefined,
    phaseId: undefined,
    deliverableName: undefined,
    deliverableType: 'DOCUMENT',
    fileId: undefined,
    versionNo: undefined,
    ownerUserId: undefined,
    remark: undefined,
  })
  formPhaseOptions.value = []
}

/** 新增模式下切换项目：清空阶段并加载该项目的阶段选项（编辑时项目不可改） */
function onFormProjectChange(projectId?: string) {
  if (!form.id) form.phaseId = undefined
  formPhaseOptions.value = []
  ensurePhases(projectId).then((options) => {
    formPhaseOptions.value = options
  })
}

function handleAdd() {
  resetFormModel()
  formTitle.value = '新增交付物'
  formVisible.value = true
  nextTick(() => formRef.value?.clearValidate())
}

function handleUpdate(row: ProjectDeliverable) {
  resetFormModel()
  Object.assign(form, {
    id: row.id,
    version: row.version,
    projectId: row.projectId,
    phaseId: row.phaseId,
    deliverableName: row.deliverableName,
    deliverableType: row.deliverableType || 'DOCUMENT',
    fileId: row.fileId,
    versionNo: row.versionNo,
    ownerUserId: row.ownerUserId,
    remark: row.remark,
  })
  ensurePhases(row.projectId).then((options) => {
    formPhaseOptions.value = options
  })
  formTitle.value = `编辑交付物（${row.deliverableCode || ''}）`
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
      await updateDeliverable({ ...form })
      proxy?.$modal.msgSuccess('修改成功')
    } else {
      await addDeliverable({ ...form })
      proxy?.$modal.msgSuccess('新增成功，交付状态为「已计划」')
    }
    formVisible.value = false
    getList()
  } finally {
    formSubmitting.value = false
  }
}

// ===== 审核 =====
const reviewVisible = ref(false)
const reviewSubmitting = ref(false)
const reviewRef = ref()
const reviewTarget = ref<ProjectDeliverable>({})

const reviewForm = reactive<ProjectDeliverableReviewForm>({
  version: undefined,
  reviewStatus: 'APPROVED',
  remark: undefined,
})

const reviewRules = computed(() => ({
  reviewStatus: [{ required: true, message: '请选择审核结论', trigger: 'change' }],
  remark:
    reviewForm.reviewStatus === 'REJECTED'
      ? [{ required: true, message: '驳回原因不能为空', trigger: 'blur' }]
      : [],
}))

function handleReview(row: ProjectDeliverable) {
  reviewTarget.value = row
  Object.assign(reviewForm, {
    version: row.version,
    reviewStatus: 'APPROVED',
    remark: undefined,
  })
  reviewVisible.value = true
  nextTick(() => reviewRef.value?.clearValidate())
}

async function submitReview() {
  const valid = await reviewRef.value
    .validate()
    .then(() => true)
    .catch(() => false)
  if (!valid) return
  reviewSubmitting.value = true
  try {
    await reviewDeliverable(reviewTarget.value.id!, { ...reviewForm })
    proxy?.$modal.msgSuccess(reviewForm.reviewStatus === 'APPROVED' ? '审核通过' : '已驳回')
    reviewVisible.value = false
    getList()
  } finally {
    reviewSubmitting.value = false
  }
}

// ===== 交付 =====
function handleDeliver(row: ProjectDeliverable) {
  proxy?.$modal
    .prompt(`确认交付「${row.deliverableName || row.deliverableCode}」？可填写交付说明（可选）`)
    .then((res: any) => {
      const data: ProjectDeliverableDeliverForm = {
        version: row.version,
        remark: res?.value || undefined,
      }
      return deliverDeliverable(row.id!, data).then(() => {
        proxy?.$modal.msgSuccess('交付成功')
        getList()
      })
    })
    .catch(() => {})
}

// ===== 删除 =====
function handleDelete(row?: ProjectDeliverable) {
  const ids = row?.id ? [row.id] : selectedIds.value
  if (!ids.length) {
    proxy?.$modal.msgWarning('请选择要删除的交付物')
    return
  }
  proxy?.$modal
    .confirm(`是否确认删除选中的 ${ids.length} 条交付物？已交付/已验收的交付物不允许删除。`)
    .then(() => delDeliverable(ids))
    .then(() => {
      proxy?.$modal.msgSuccess('删除成功')
      getList()
    })
    .catch(() => {})
}

loadProjectNames()
loadUsers()
if (initialProjectId) {
  ensurePhases(initialProjectId).then((options) => {
    queryPhaseOptions.value = options
  })
}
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
      <el-form-item label="阶段" prop="phaseId">
        <el-select
          v-model="query.phaseId"
          placeholder="全部"
          clearable
          filterable
          :disabled="!query.projectId"
          style="width: 170px"
        >
          <el-option
            v-for="item in queryPhaseOptions"
            :key="item.id"
            :label="[item.phaseCode, item.phaseName].filter(Boolean).join(' - ')"
            :value="item.id!"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="类型" prop="deliverableType">
        <el-select v-model="query.deliverableType" placeholder="全部" clearable style="width: 120px">
          <el-option v-for="item in erp_pm_deliverable_type" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="审核状态" prop="reviewStatus">
        <el-select v-model="query.reviewStatus" placeholder="全部" clearable style="width: 130px">
          <el-option
            v-for="item in erp_pm_deliverable_review_status"
            :key="item.value"
            :label="item.label"
            :value="item.value"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="交付状态" prop="deliveryStatus">
        <el-select v-model="query.deliveryStatus" placeholder="全部" clearable style="width: 130px">
          <el-option v-for="item in erp_pm_delivery_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="编号" prop="deliverableCode">
        <el-input v-model="query.deliverableCode" placeholder="编号关键字" clearable style="width: 160px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="名称" prop="deliverableName">
        <el-input v-model="query.deliverableName" placeholder="名称关键字" clearable style="width: 160px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button v-hasPermi="['pm:deliverable:add']" type="primary" plain icon="Plus" @click="handleAdd">新增交付物</el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button
          v-hasPermi="['pm:deliverable:remove']"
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
      <el-table-column label="交付物编号" prop="deliverableCode" width="150" show-overflow-tooltip />
      <el-table-column label="交付物名称" prop="deliverableName" min-width="170" show-overflow-tooltip />
      <el-table-column label="类型" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="erp_pm_deliverable_type" :value="scope.row.deliverableType" />
        </template>
      </el-table-column>
      <el-table-column label="所属阶段" min-width="160" show-overflow-tooltip>
        <template #default="scope">{{ phaseLabel(scope.row) }}</template>
      </el-table-column>
      <el-table-column label="业务版本" prop="versionNo" width="100" align="center">
        <template #default="scope">{{ scope.row.versionNo || '-' }}</template>
      </el-table-column>
      <el-table-column label="所属项目" min-width="180" show-overflow-tooltip>
        <template #default="scope">{{ projectLabel(scope.row.projectId) }}</template>
      </el-table-column>
      <el-table-column label="责任人" width="100" align="center">
        <template #default="scope">{{ userName(scope.row.ownerUserId) }}</template>
      </el-table-column>
      <el-table-column label="审核状态" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="erp_pm_deliverable_review_status" :value="scope.row.reviewStatus" />
        </template>
      </el-table-column>
      <el-table-column label="交付状态" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="erp_pm_delivery_status" :value="scope.row.deliveryStatus" />
        </template>
      </el-table-column>
      <el-table-column label="交付时间" prop="deliveredAt" width="160" align="center">
        <template #default="scope">{{ scope.row.deliveredAt || '-' }}</template>
      </el-table-column>
      <el-table-column label="备注" prop="remark" min-width="140" show-overflow-tooltip>
        <template #default="scope">{{ scope.row.remark || '-' }}</template>
      </el-table-column>
      <el-table-column label="操作" width="230" align="center" fixed="right">
        <template #default="scope">
          <el-button
            v-if="!isDeliveryFinal(scope.row.deliveryStatus)"
            v-hasPermi="['pm:deliverable:review']"
            link
            type="primary"
            @click="handleReview(scope.row)"
          >审核</el-button>
          <el-button
            v-if="scope.row.reviewStatus === 'APPROVED' && !isDeliveryFinal(scope.row.deliveryStatus)"
            v-hasPermi="['pm:deliverable:deliver']"
            link
            type="success"
            @click="handleDeliver(scope.row)"
          >交付</el-button>
          <el-button v-hasPermi="['pm:deliverable:edit']" link type="primary" @click="handleUpdate(scope.row)">编辑</el-button>
          <el-button
            v-if="!isDeliveryFinal(scope.row.deliveryStatus)"
            v-hasPermi="['pm:deliverable:remove']"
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

    <!-- 新增 / 编辑交付物 -->
    <el-dialog v-model="formVisible" :title="formTitle" width="680px" append-to-body>
      <el-alert
        v-if="!form.id"
        type="info"
        :closable="false"
        show-icon
        title="新增交付物的交付状态固定为「已计划」，审核与交付请使用列表中的动作按钮推进。"
        style="margin-bottom: 12px"
      />
      <el-form ref="formRef" :model="form" :rules="formRules" label-width="110px">
        <el-form-item label="所属项目" prop="projectId">
          <ProjectSelect v-model="form.projectId" :disabled="!!form.id" @update:model-value="onFormProjectChange" />
        </el-form-item>
        <el-form-item label="所属阶段" prop="phaseId">
          <el-select
            v-model="form.phaseId"
            placeholder="可选（须属于同一项目）"
            clearable
            filterable
            :disabled="!form.projectId"
            style="width: 100%"
          >
            <el-option
              v-for="item in formPhaseOptions"
              :key="item.id"
              :label="[item.phaseCode, item.phaseName].filter(Boolean).join(' - ')"
              :value="item.id!"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="交付物名称" prop="deliverableName">
          <el-input v-model="form.deliverableName" placeholder="请输入交付物名称" maxlength="150" />
        </el-form-item>
        <el-form-item label="交付物类型" prop="deliverableType">
          <el-select v-model="form.deliverableType" placeholder="请选择类型" style="width: 100%">
            <el-option v-for="item in erp_pm_deliverable_type" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="业务版本" prop="versionNo">
          <el-input v-model="form.versionNo" placeholder="可选，如 A / 1.0" maxlength="30" />
        </el-form-item>
        <el-form-item label="责任人" prop="ownerUserId">
          <el-select v-model="form.ownerUserId" filterable clearable placeholder="可选" style="width: 100%">
            <el-option
              v-for="item in userOptions"
              :key="item.userId"
              :label="item.cnName || item.userName"
              :value="String(item.userId)"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="文件ID" prop="fileId">
          <el-input v-model="form.fileId" placeholder="可选，项目文件中心文件ID（正整数）" maxlength="20" />
        </el-form-item>
        <el-form-item label="备注" prop="remark">
          <el-input v-model="form.remark" type="textarea" :rows="2" placeholder="可选" maxlength="500" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="formVisible = false">取消</el-button>
        <el-button type="primary" :loading="formSubmitting" @click="submitForm">确定</el-button>
      </template>
    </el-dialog>

    <!-- 交付物审核 -->
    <el-dialog v-model="reviewVisible" title="交付物审核" width="520px" append-to-body>
      <el-form ref="reviewRef" :model="reviewForm" :rules="reviewRules" label-width="100px">
        <el-form-item label="交付物">
          <el-input :model-value="`${reviewTarget.deliverableCode || ''} ${reviewTarget.deliverableName || ''}`" disabled />
        </el-form-item>
        <el-form-item label="审核结论" prop="reviewStatus">
          <el-radio-group v-model="reviewForm.reviewStatus">
            <el-radio value="APPROVED">通过</el-radio>
            <el-radio value="REJECTED">驳回</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="审核意见" prop="remark">
          <el-input
            v-model="reviewForm.remark"
            type="textarea"
            :rows="3"
            :placeholder="reviewForm.reviewStatus === 'REJECTED' ? '驳回原因必填' : '可选，写入交付物备注'"
            maxlength="500"
          />
        </el-form-item>
        <el-alert
          type="info"
          :closable="false"
          show-icon
          title="审核通过且交付状态未终态时，列表出现「交付」按钮；交付后服务端写实际交付时间。"
        />
      </el-form>
      <template #footer>
        <el-button @click="reviewVisible = false">取消</el-button>
        <el-button type="primary" :loading="reviewSubmitting" @click="submitReview">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.query-select-wrap {
  display: inline-block;
  width: 220px;
}
</style>
