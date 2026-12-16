<script setup lang="ts" name="ProjectPrototype">
/**
 * 试制品质（样品试制 + 品质检验批次关联）
 *
 * - 试制编号与轮次由服务端生成（轮次 = 项目已有最大轮次 + 1），新增后测试状态固定 PENDING
 * - 新增未传 BOM 版本时服务端取项目生效BOM关联，因此项目需先在「研发管理」关联BOM
 * - 测试状态只能通过 POST /pm/prototype/{id}/test-status 推进（取值 erp_pm_prototype_test_status）
 * - 品质检验批次关联在同一页面弹窗管理：GET /pm/prototype/qa、POST /qa、DELETE /qa/{id}
 * - 删除试制时服务端级联软删其品质检验批次关联
 */
import type {
  ProjectPrototype,
  ProjectPrototypeForm,
  ProjectPrototypeQuery,
  ProjectPrototypeTestStatusForm,
  ProjectQaLink,
  ProjectQaLinkForm,
} from '@/types/api/plm/prototype'
import {
  addPrototype,
  addQaLink,
  delPrototype,
  delQaLink,
  listQaLink,
  listPrototype,
  updatePrototype,
  updatePrototypeTestStatus,
} from '@/api/plm/prototype'
import { listProject } from '@/api/plm/project'
import ProjectSelect from '@/views/plm/shared/ProjectSelect.vue'

const { proxy } = getCurrentInstance() as any
const { erp_pm_prototype_test_status, erp_pm_customer_feedback_status, erp_pm_qa_link_type } = useDict(
  'erp_pm_prototype_test_status',
  'erp_pm_customer_feedback_status',
  'erp_pm_qa_link_type',
)

const loading = ref(false)
const showSearch = ref(true)
const list = ref<ProjectPrototype[]>([])
const total = ref(0)
const selectedIds = ref<string[]>([])

const query = reactive<ProjectPrototypeQuery>({
  pageNum: 1,
  pageSize: 10,
  projectId: undefined,
  testStatus: undefined,
  customerFeedbackStatus: undefined,
  prototypeNo: undefined,
})

/** 列表只返回 projectId，加载项目名映射用于展示 */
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

function fmtQty(value?: number | string): string {
  if (value === null || value === undefined || value === '') return '-'
  return Number(value).toFixed(4)
}

function getList() {
  loading.value = true
  listPrototype({ ...query })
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

function handleSelectionChange(rows: ProjectPrototype[]) {
  selectedIds.value = rows.map((item) => item.id!).filter(Boolean)
}

// ===== 新增 / 编辑 =====
const formVisible = ref(false)
const formSubmitting = ref(false)
const formRef = ref()
const formTitle = ref('新增试制')
const editingBom = ref<{ bomId?: string; bomVersionId?: string }>({})

const form = reactive<ProjectPrototypeForm>({
  id: undefined,
  version: undefined,
  projectId: undefined,
  plannedQty: undefined,
  actualQty: undefined,
  plannedDate: undefined,
  actualDate: undefined,
  customerFeedbackStatus: 'PENDING',
  resultSummary: undefined,
  remark: undefined,
})

function plannedQtyValidator(_rule: any, value: number | undefined, callback: (error?: Error) => void) {
  if (value === null || value === undefined) {
    callback(new Error('计划样品数量不能为空'))
    return
  }
  if (Number(value) <= 0) {
    callback(new Error('计划样品数量必须大于 0'))
    return
  }
  callback()
}

const formRules = {
  projectId: [{ required: true, message: '请选择项目', trigger: 'change' }],
  plannedQty: [{ required: true, validator: plannedQtyValidator, trigger: 'change' }],
}

function resetFormModel() {
  Object.assign(form, {
    id: undefined,
    version: undefined,
    projectId: undefined,
    plannedQty: undefined,
    actualQty: undefined,
    plannedDate: undefined,
    actualDate: undefined,
    customerFeedbackStatus: 'PENDING',
    resultSummary: undefined,
    remark: undefined,
  })
  editingBom.value = {}
}

function handleAdd() {
  resetFormModel()
  formTitle.value = '新增试制'
  formVisible.value = true
  nextTick(() => formRef.value?.clearValidate())
}

function handleUpdate(row: ProjectPrototype) {
  resetFormModel()
  Object.assign(form, {
    id: row.id,
    version: row.version,
    projectId: row.projectId,
    plannedQty: row.plannedQty,
    actualQty: row.actualQty,
    plannedDate: row.plannedDate,
    actualDate: row.actualDate,
    customerFeedbackStatus: row.customerFeedbackStatus || 'PENDING',
    resultSummary: row.resultSummary,
    remark: row.remark,
  })
  editingBom.value = { bomId: row.bomId, bomVersionId: row.bomVersionId }
  formTitle.value = `编辑试制（${row.prototypeNo || ''} R${row.prototypeRound ?? 1}）`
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
      await updatePrototype({ ...form })
      proxy?.$modal.msgSuccess('修改成功')
    } else {
      await addPrototype({ ...form })
      proxy?.$modal.msgSuccess('新增成功')
    }
    formVisible.value = false
    getList()
  } finally {
    formSubmitting.value = false
  }
}

// ===== 测试状态推进 =====
const testVisible = ref(false)
const testSubmitting = ref(false)
const testRef = ref()
const testTarget = ref<ProjectPrototype>({})

const testForm = reactive<ProjectPrototypeTestStatusForm>({
  version: undefined,
  testStatus: undefined,
  remark: undefined,
})

const testRules = {
  testStatus: [{ required: true, message: '请选择测试状态', trigger: 'change' }],
}

function handleTestStatus(row: ProjectPrototype) {
  testTarget.value = row
  Object.assign(testForm, {
    version: row.version,
    testStatus: row.testStatus,
    remark: undefined,
  })
  testVisible.value = true
  nextTick(() => testRef.value?.clearValidate())
}

async function submitTestStatus() {
  const valid = await testRef.value
    .validate()
    .then(() => true)
    .catch(() => false)
  if (!valid) return
  testSubmitting.value = true
  try {
    await updatePrototypeTestStatus(testTarget.value.id!, { ...testForm })
    proxy?.$modal.msgSuccess('测试状态已更新')
    testVisible.value = false
    getList()
  } finally {
    testSubmitting.value = false
  }
}

// ===== 品质检验批次关联 =====
const qaVisible = ref(false)
const qaLoading = ref(false)
const qaSubmitting = ref(false)
const qaRef = ref()
const qaTarget = ref<ProjectPrototype>({})
const qaList = ref<ProjectQaLink[]>([])

const qaForm = reactive<ProjectQaLinkForm>({
  projectId: undefined,
  prototypeId: undefined,
  inspLotId: undefined,
  linkType: 'IQC',
  remark: undefined,
})

function inspLotValidator(_rule: any, value: string, callback: (error?: Error) => void) {
  if (!value) {
    callback(new Error('品质检验批次ID不能为空'))
    return
  }
  if (!/^\d+$/.test(value) || Number(value) <= 0) {
    callback(new Error('必须为正整数ID'))
    return
  }
  callback()
}

const qaRules = {
  inspLotId: [{ required: true, validator: inspLotValidator, trigger: 'blur' }],
}

function loadQaList() {
  if (!qaTarget.value.projectId) return
  qaLoading.value = true
  listQaLink(qaTarget.value.projectId, qaTarget.value.id)
    .then((res) => {
      qaList.value = res.data || []
    })
    .finally(() => {
      qaLoading.value = false
    })
}

function handleQa(row: ProjectPrototype) {
  qaTarget.value = row
  Object.assign(qaForm, {
    projectId: row.projectId,
    prototypeId: row.id,
    inspLotId: undefined,
    linkType: 'IQC',
    remark: undefined,
  })
  qaVisible.value = true
  loadQaList()
  nextTick(() => qaRef.value?.clearValidate())
}

async function submitQa() {
  const valid = await qaRef.value
    .validate()
    .then(() => true)
    .catch(() => false)
  if (!valid) return
  qaSubmitting.value = true
  try {
    await addQaLink({ ...qaForm })
    proxy?.$modal.msgSuccess('关联成功')
    qaForm.inspLotId = undefined
    qaForm.remark = undefined
    loadQaList()
  } finally {
    qaSubmitting.value = false
  }
}

function handleQaRemove(row: ProjectQaLink) {
  proxy?.$modal
    .confirm(`是否解除与品质检验批次 ${row.inspLotId} 的关联？`)
    .then(() => delQaLink(row.id!))
    .then(() => {
      proxy?.$modal.msgSuccess('已解除关联')
      loadQaList()
    })
    .catch(() => {})
}

// ===== 删除试制 =====
function handleDelete(row?: ProjectPrototype) {
  const ids = row?.id ? [row.id] : selectedIds.value
  if (!ids.length) {
    proxy?.$modal.msgWarning('请选择要删除的试制记录')
    return
  }
  proxy?.$modal
    .confirm(`是否确认删除选中的 ${ids.length} 条试制记录？其品质检验批次关联将一并解除。`)
    .then(() => delPrototype(ids))
    .then(() => {
      proxy?.$modal.msgSuccess('删除成功')
      getList()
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
      <el-form-item label="测试状态" prop="testStatus">
        <el-select v-model="query.testStatus" placeholder="全部" clearable style="width: 130px">
          <el-option v-for="item in erp_pm_prototype_test_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="客户反馈" prop="customerFeedbackStatus">
        <el-select v-model="query.customerFeedbackStatus" placeholder="全部" clearable style="width: 130px">
          <el-option v-for="item in erp_pm_customer_feedback_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="试制编号" prop="prototypeNo">
        <el-input v-model="query.prototypeNo" placeholder="编号关键字" clearable style="width: 160px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button v-hasPermi="['pm:prototype:add']" type="primary" plain icon="Plus" @click="handleAdd">新增试制</el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button
          v-hasPermi="['pm:prototype:remove']"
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
      <el-table-column label="试制编号" prop="prototypeNo" width="150" show-overflow-tooltip />
      <el-table-column label="轮次" width="80" align="center">
        <template #default="scope">
          <el-tag size="small" type="info">R{{ scope.row.prototypeRound ?? 1 }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="所属项目" min-width="180" show-overflow-tooltip>
        <template #default="scope">{{ projectLabel(scope.row.projectId) }}</template>
      </el-table-column>
      <el-table-column label="BOM版本ID" width="120" align="center">
        <template #default="scope">{{ scope.row.bomVersionId || '-' }}</template>
      </el-table-column>
      <el-table-column label="计划数量" width="110" align="right">
        <template #default="scope">{{ fmtQty(scope.row.plannedQty) }}</template>
      </el-table-column>
      <el-table-column label="实际数量" width="110" align="right">
        <template #default="scope">{{ fmtQty(scope.row.actualQty) }}</template>
      </el-table-column>
      <el-table-column label="计划完成" prop="plannedDate" width="110" align="center">
        <template #default="scope">{{ scope.row.plannedDate || '-' }}</template>
      </el-table-column>
      <el-table-column label="实际完成" prop="actualDate" width="110" align="center">
        <template #default="scope">{{ scope.row.actualDate || '-' }}</template>
      </el-table-column>
      <el-table-column label="测试状态" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="erp_pm_prototype_test_status" :value="scope.row.testStatus" />
        </template>
      </el-table-column>
      <el-table-column label="客户反馈" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="erp_pm_customer_feedback_status" :value="scope.row.customerFeedbackStatus" />
        </template>
      </el-table-column>
      <el-table-column label="结果摘要" prop="resultSummary" min-width="160" show-overflow-tooltip>
        <template #default="scope">{{ scope.row.resultSummary || '-' }}</template>
      </el-table-column>
      <el-table-column label="更新者" prop="updateByName" width="100" align="center">
        <template #default="scope">{{ scope.row.updateByName || '-' }}</template>
      </el-table-column>
      <el-table-column label="操作" width="260" align="center" fixed="right">
        <template #default="scope">
          <el-button v-hasPermi="['pm:prototype:edit']" link type="primary" @click="handleUpdate(scope.row)">编辑</el-button>
          <el-button v-hasPermi="['pm:prototype:edit']" link type="primary" @click="handleTestStatus(scope.row)">测试状态</el-button>
          <el-button v-hasPermi="['pm:prototype:query']" link type="warning" @click="handleQa(scope.row)">品质关联</el-button>
          <el-button v-hasPermi="['pm:prototype:remove']" link type="danger" @click="handleDelete(scope.row)">删除</el-button>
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

    <!-- 新增 / 编辑试制 -->
    <el-dialog v-model="formVisible" :title="formTitle" width="640px" append-to-body>
      <el-alert
        v-if="!form.id"
        type="info"
        :closable="false"
        show-icon
        title="新增时服务端自动取项目生效BOM关联作为试制BOM版本，项目需已在研发管理关联BOM。"
        style="margin-bottom: 12px"
      />
      <el-form ref="formRef" :model="form" :rules="formRules" label-width="110px">
        <el-form-item label="所属项目" prop="projectId">
          <ProjectSelect v-model="form.projectId" :disabled="!!form.id" />
        </el-form-item>
        <el-form-item v-if="form.id" label="BOM版本">
          <el-input :model-value="editingBom.bomVersionId || '-'" disabled>
            <template #append>主档 {{ editingBom.bomId || '-' }}</template>
          </el-input>
        </el-form-item>
        <el-form-item label="计划样品数量" prop="plannedQty">
          <el-input-number
            v-model="form.plannedQty"
            :min="0.0001"
            :precision="4"
            :controls="false"
            placeholder="必填，大于 0"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="实际完成数量" prop="actualQty">
          <el-input-number
            v-model="form.actualQty"
            :min="0"
            :precision="4"
            :controls="false"
            placeholder="可选"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="计划完成日期" prop="plannedDate">
          <el-date-picker v-model="form.plannedDate" type="date" value-format="YYYY-MM-DD" placeholder="可选" style="width: 100%" />
        </el-form-item>
        <el-form-item label="实际完成日期" prop="actualDate">
          <el-date-picker v-model="form.actualDate" type="date" value-format="YYYY-MM-DD" placeholder="可选" style="width: 100%" />
        </el-form-item>
        <el-form-item label="客户反馈状态" prop="customerFeedbackStatus">
          <el-select v-model="form.customerFeedbackStatus" placeholder="请选择" clearable style="width: 100%">
            <el-option
              v-for="item in erp_pm_customer_feedback_status"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="结果摘要" prop="resultSummary">
          <el-input v-model="form.resultSummary" type="textarea" :rows="3" placeholder="可选" />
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

    <!-- 测试状态推进 -->
    <el-dialog v-model="testVisible" title="推进测试状态" width="520px" append-to-body>
      <el-form ref="testRef" :model="testForm" :rules="testRules" label-width="100px">
        <el-form-item label="试制记录">
          <el-input :model-value="`${testTarget.prototypeNo || ''} R${testTarget.prototypeRound ?? 1}`" disabled />
        </el-form-item>
        <el-form-item label="当前状态">
          <dict-tag :options="erp_pm_prototype_test_status" :value="testTarget.testStatus" />
        </el-form-item>
        <el-form-item label="目标状态" prop="testStatus">
          <el-select v-model="testForm.testStatus" placeholder="请选择测试状态" style="width: 100%">
            <el-option v-for="item in erp_pm_prototype_test_status" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="备注" prop="remark">
          <el-input v-model="testForm.remark" type="textarea" :rows="2" placeholder="可选，写入试制备注" maxlength="500" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="testVisible = false">取消</el-button>
        <el-button type="primary" :loading="testSubmitting" @click="submitTestStatus">确定</el-button>
      </template>
    </el-dialog>

    <!-- 品质检验批次关联 -->
    <el-dialog v-model="qaVisible" title="品质检验批次关联" width="760px" append-to-body>
      <el-descriptions :column="2" size="small" border class="qa-summary">
        <el-descriptions-item label="试制记录">
          {{ qaTarget.prototypeNo || '-' }} R{{ qaTarget.prototypeRound ?? 1 }}
        </el-descriptions-item>
        <el-descriptions-item label="所属项目">{{ projectLabel(qaTarget.projectId) }}</el-descriptions-item>
      </el-descriptions>
      <el-form ref="qaRef" :model="qaForm" :rules="qaRules" inline class="qa-form">
        <el-form-item label="检验批次ID" prop="inspLotId">
          <el-input v-model="qaForm.inspLotId" placeholder="正整数" style="width: 150px" maxlength="20" />
        </el-form-item>
        <el-form-item label="关联类型" prop="linkType">
          <el-select v-model="qaForm.linkType" placeholder="请选择" style="width: 130px">
            <el-option v-for="item in erp_pm_qa_link_type" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="备注" prop="remark">
          <el-input v-model="qaForm.remark" placeholder="可选" style="width: 150px" maxlength="500" />
        </el-form-item>
        <el-form-item>
          <el-button v-hasPermi="['pm:prototype:add']" type="primary" :loading="qaSubmitting" @click="submitQa">关联</el-button>
        </el-form-item>
      </el-form>
      <el-table v-loading="qaLoading" :data="qaList" border size="small">
        <el-table-column label="检验批次ID" prop="inspLotId" width="150" align="center" />
        <el-table-column label="关联类型" width="120" align="center">
          <template #default="scope">
            <dict-tag :options="erp_pm_qa_link_type" :value="scope.row.linkType" />
          </template>
        </el-table-column>
        <el-table-column label="关联时间" prop="linkedAt" width="170" align="center">
          <template #default="scope">{{ scope.row.linkedAt || '-' }}</template>
        </el-table-column>
        <el-table-column label="备注" prop="remark" min-width="160" show-overflow-tooltip>
          <template #default="scope">{{ scope.row.remark || '-' }}</template>
        </el-table-column>
        <el-table-column label="操作" width="90" align="center">
          <template #default="scope">
            <el-button v-hasPermi="['pm:prototype:remove']" link type="danger" @click="handleQaRemove(scope.row)">解除</el-button>
          </template>
        </el-table-column>
      </el-table>
      <template #footer>
        <el-button @click="qaVisible = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.query-select-wrap {
  display: inline-block;
  width: 220px;
}

.qa-summary {
  margin-bottom: 12px;
}

.qa-form {
  margin-bottom: 8px;
}
</style>
