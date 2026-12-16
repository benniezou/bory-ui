<script setup lang="ts" name="ProjectCost">
/**
 * 项目成本台账
 *
 * - 成本只允许挂在可编辑项目上；汇率与本位币金额由服务端按业务日期命中汇率档案后冻结快照，前端不提交 fxRate
 * - 弹窗内「折算本位币金额」= 金额 × 汇率（保留 4 位）仅作预览，最终以服务端计算为准
 * - 状态机：DRAFT 草稿 → CONFIRMED 已确认 / VOID 已作废；仅草稿可编辑/删除（后端同样拦截），草稿与已确认可作废且原因必填
 * - 来源类型 V1 后端强制 MANUAL，表单只读展示
 * - 日期区间查询参数为 beginDate/endDate（后端按 cost_date 过滤）
 * - 后端 CostController 未提供导出端点，故不放置导出按钮
 */
import type { ProjectCost, ProjectCostQuery } from '@/types/api/plm/cost'
import type { Project } from '@/types/api/plm/project'
import { addCost, confirmCost, delCost, listCost, updateCost, voidCost } from '@/api/plm/cost'
import { listProject } from '@/api/plm/project'
import { checkPermi } from '@/utils/permission'
import ProjectSelect from '@/views/plm/shared/ProjectSelect.vue'
import { useRoute } from 'vue-router'

const { proxy } = getCurrentInstance() as any
const route = useRoute()
const initialProjectId = typeof route.query.projectId === 'string' ? route.query.projectId : undefined
const { erp_pm_cost_category, erp_pm_cost_status, erp_pm_cost_source_type } = useDict(
  'erp_pm_cost_category',
  'erp_pm_cost_status',
  'erp_pm_cost_source_type',
)

const currencyOptions = ['CNY', 'USD', 'EUR', 'HKD', 'JPY', 'GBP'].map((value) => ({ label: value, value }))

/** V1 仅支持手工录入，下拉只保留 MANUAL（字典未初始化时兜底） */
const manualSourceOptions = computed(() => {
  const options = (erp_pm_cost_source_type.value || []).filter((item: any) => item.value === 'MANUAL')
  return options.length > 0 ? options : [{ label: '手工录入', value: 'MANUAL' }]
})

/**
 * 成本记录不返回项目名称快照，按项目档案批量解析 projectId → 「编号 - 名称」（只解析一次）
 * 无 pm:project:list 权限或解析失败时回退展示项目ID，错误提示统一交给全局拦截器
 */
const projectNames = reactive<Record<string, string>>({})
let projectNamesRequested = false

function loadProjectNames() {
  if (projectNamesRequested || !checkPermi(['pm:project:list'])) return
  projectNamesRequested = true
  listProject({ pageNum: 1, pageSize: 500 })
    .then((res) => {
      (res.rows || []).forEach((item: Project) => {
        if (item.id) projectNames[item.id] = [item.projectNo, item.projectName].filter(Boolean).join(' - ')
      })
    })
    .catch(() => {
      // 辅助信息解析失败不影响台账主流程，允许下次刷新重试
      projectNamesRequested = false
    })
}

function projectLabel(projectId?: string): string {
  if (!projectId) return '-'
  return projectNames[projectId] || projectId
}

function money(value?: number, scale = 2): string {
  return value == null ? '-' : Number(value).toFixed(scale)
}

function rateText(value?: number): string {
  return value == null ? '-' : String(value)
}

/** 成本发生日期不允许未来（后端同口径校验） */
function disabledFutureDate(date: Date): boolean {
  return date.getTime() > Date.now()
}

// ===== 查询与列表 =====
const loading = ref(false)
const showSearch = ref(true)
const list = ref<ProjectCost[]>([])
const total = ref(0)
const dateRange = ref<string[]>([])

const query = reactive<ProjectCostQuery>({
  pageNum: 1,
  pageSize: 10,
  projectId: initialProjectId,
  costNo: undefined,
  costCategory: undefined,
  approvalStatus: undefined,
  currency: undefined,
  beginDate: undefined,
  endDate: undefined,
})

function getList() {
  loading.value = true
  query.beginDate = dateRange.value?.[0] || undefined
  query.endDate = dateRange.value?.[1] || undefined
  listCost({ ...query })
    .then((res) => {
      list.value = res.rows || []
      total.value = res.total || 0
      loadProjectNames()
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
  dateRange.value = []
  proxy?.resetForm('queryRef')
  handleQuery()
}

// ===== 新建/编辑弹窗 =====
const formVisible = ref(false)
const formSubmitting = ref(false)
const formRef = ref()
const formMode = ref<'add' | 'edit'>('add')
/** 编辑态项目只读展示（后端 update 不处理 projectId，成本挂载项目创建后不可更换） */
const editProjectLabel = ref('')
const editVersion = ref<number>()

const form = reactive({
  id: undefined as string | undefined,
  projectId: undefined as string | undefined,
  costCategory: undefined as string | undefined,
  description: '',
  amount: undefined as number | undefined,
  currency: 'CNY',
  fxRate: 1 as number | undefined,
  costDate: undefined as string | undefined,
  costSourceType: 'MANUAL' as string | undefined,
  remark: '',
})

const rules = {
  projectId: [{ required: true, message: '请选择项目', trigger: 'change' }],
  costCategory: [{ required: true, message: '请选择成本类别', trigger: 'change' }],
  description: [{ required: true, message: '请输入费用描述', trigger: 'blur' }],
  amount: [{ required: true, message: '请输入金额', trigger: 'blur' }],
  currency: [{ required: true, message: '请选择币种', trigger: 'change' }],
  costDate: [{ required: true, message: '请选择发生日期', trigger: 'change' }],
}

/** 折算本位币金额前端预览（金额 × 汇率，保留 4 位），提交以服务端计算为准 */
const baseAmountPreview = computed(() => {
  if (form.amount == null || form.fxRate == null) return '-'
  return (Number(form.amount) * Number(form.fxRate)).toFixed(4)
})

function handleAdd() {
  formMode.value = 'add'
  editProjectLabel.value = ''
  editVersion.value = undefined
  Object.assign(form, {
    id: undefined,
    projectId: undefined,
    costCategory: undefined,
    description: '',
    amount: undefined,
    currency: 'CNY',
    fxRate: 1,
    costDate: undefined,
    costSourceType: 'MANUAL',
    remark: '',
  })
  formVisible.value = true
  nextTick(() => formRef.value?.clearValidate())
}

function handleEdit(row: ProjectCost) {
  if (!checkPermi(['pm:cost:edit'])) return
  formMode.value = 'edit'
  editProjectLabel.value = projectLabel(row.projectId)
  editVersion.value = row.version
  Object.assign(form, {
    id: row.id,
    projectId: row.projectId,
    costCategory: row.costCategory,
    description: row.description || '',
    amount: row.amount,
    currency: row.currency || 'CNY',
    fxRate: row.fxRate,
    costDate: row.costDate,
    costSourceType: row.costSourceType || 'MANUAL',
    remark: row.remark || '',
  })
  formVisible.value = true
  nextTick(() => formRef.value?.clearValidate())
}

function submitForm() {
  formRef.value
    .validate()
    .catch(() => false)
    .then((valid: boolean) => {
      if (!valid) return
      formSubmitting.value = true
      const payload: ProjectCost = {
        costCategory: form.costCategory,
        description: form.description?.trim(),
        amount: form.amount,
        currency: form.currency,
        costDate: form.costDate,
        remark: form.remark?.trim(),
      }
      const request =
        formMode.value === 'add'
          ? addCost({ ...payload, projectId: form.projectId, costSourceType: 'MANUAL' })
          : updateCost({ ...payload, id: form.id, version: editVersion.value })
      request
        .then(() => {
          proxy?.$modal.msgSuccess(formMode.value === 'add' ? '新增成本成功' : '修改成本成功')
          formVisible.value = false
          getList()
        })
        .finally(() => {
          formSubmitting.value = false
        })
    })
}

// ===== 确认 / 作废 / 删除 =====
function handleConfirm(row: ProjectCost) {
  proxy?.$modal
    .confirm(`是否确认成本「${row.costNo}」？确认后不可再编辑或删除，如需撤销请作废。`)
    .then(() => confirmCost(row.id!))
    .then(() => {
      proxy?.$modal.msgSuccess('成本已确认')
      getList()
    })
    .catch(() => {})
}

const voidVisible = ref(false)
const voidSubmitting = ref(false)
const voidFormRef = ref()
const voidTarget = ref<ProjectCost>({})
const voidForm = reactive({ reason: '' })
const voidRules = {
  reason: [{ required: true, message: '作废原因不能为空', trigger: 'blur' }],
}

function handleVoid(row: ProjectCost) {
  if (!checkPermi(['pm:cost:void'])) return
  voidTarget.value = row
  voidForm.reason = ''
  voidVisible.value = true
  nextTick(() => voidFormRef.value?.clearValidate())
}

function submitVoid() {
  voidFormRef.value
    .validate()
    .catch(() => false)
    .then((valid: boolean) => {
      if (!valid) return
      voidSubmitting.value = true
      voidCost(voidTarget.value.id!, voidForm.reason.trim())
        .then(() => {
          proxy?.$modal.msgSuccess('成本已作废')
          voidVisible.value = false
          getList()
        })
        .finally(() => {
          voidSubmitting.value = false
        })
    })
}

function handleDelete(row: ProjectCost) {
  proxy?.$modal
    .confirm(`是否删除草稿成本「${row.costNo}」？`)
    .then(() => delCost(row.id!))
    .then(() => {
      proxy?.$modal.msgSuccess('已删除成本记录')
      getList()
    })
    .catch(() => {})
}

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
      <el-form-item label="成本编号" prop="costNo">
        <el-input
          v-model="query.costNo"
          placeholder="请输入成本编号"
          clearable
          style="width: 160px"
          @keyup.enter="handleQuery"
        />
      </el-form-item>
      <el-form-item label="成本类别" prop="costCategory">
        <el-select v-model="query.costCategory" placeholder="全部" clearable style="width: 130px">
          <el-option v-for="item in erp_pm_cost_category" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="审核状态" prop="approvalStatus">
        <el-select v-model="query.approvalStatus" placeholder="全部" clearable style="width: 120px">
          <el-option v-for="item in erp_pm_cost_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="币种" prop="currency">
        <el-select v-model="query.currency" placeholder="全部" clearable style="width: 110px">
          <el-option v-for="item in currencyOptions" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="发生日期">
        <el-date-picker
          v-model="dateRange"
          type="daterange"
          value-format="YYYY-MM-DD"
          range-separator="-"
          start-placeholder="开始日期"
          end-placeholder="结束日期"
          style="width: 240px"
        />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button v-hasPermi="['pm:cost:add']" type="primary" plain icon="Plus" @click="handleAdd">新建成本</el-button>
      </el-col>
      <right-toolbar v-model:show-search="showSearch" @query-table="getList" />
    </el-row>

    <el-table v-loading="loading" :data="list" border>
      <el-table-column label="成本编号" prop="costNo" width="150" />
      <el-table-column label="项目" min-width="180" show-overflow-tooltip>
        <template #default="scope">{{ projectLabel(scope.row.projectId) }}</template>
      </el-table-column>
      <el-table-column label="类别" width="90" align="center">
        <template #default="scope">
          <dict-tag :options="erp_pm_cost_category" :value="scope.row.costCategory" />
        </template>
      </el-table-column>
      <el-table-column label="来源类型" width="110" align="center">
        <template #default="scope">
          <dict-tag :options="erp_pm_cost_source_type" :value="scope.row.costSourceType" />
        </template>
      </el-table-column>
      <el-table-column label="金额" width="120" align="right">
        <template #default="scope">{{ money(scope.row.amount) }}</template>
      </el-table-column>
      <el-table-column label="币种" prop="currency" width="80" align="center" />
      <el-table-column label="汇率" width="100" align="right">
        <template #default="scope">{{ rateText(scope.row.fxRate) }}</template>
      </el-table-column>
      <el-table-column label="本位币金额" width="130" align="right">
        <template #default="scope">{{ money(scope.row.baseAmount, 4) }}</template>
      </el-table-column>
      <el-table-column label="发生日期" prop="costDate" width="110" align="center" />
      <el-table-column label="状态" width="90" align="center">
        <template #default="scope">
          <dict-tag :options="erp_pm_cost_status" :value="scope.row.approvalStatus" />
        </template>
      </el-table-column>
      <el-table-column label="备注" prop="remark" min-width="140" show-overflow-tooltip />
      <el-table-column label="操作" width="210" align="center" fixed="right">
        <template #default="scope">
          <el-button
            v-if="scope.row.approvalStatus === 'DRAFT'"
            v-hasPermi="['pm:cost:edit']"
            link
            type="primary"
            @click="handleEdit(scope.row)"
          >编辑</el-button>
          <el-button
            v-if="scope.row.approvalStatus === 'DRAFT'"
            v-hasPermi="['pm:cost:confirm']"
            link
            type="success"
            @click="handleConfirm(scope.row)"
          >确认</el-button>
          <el-button
            v-if="scope.row.approvalStatus === 'DRAFT' || scope.row.approvalStatus === 'CONFIRMED'"
            v-hasPermi="['pm:cost:void']"
            link
            type="warning"
            @click="handleVoid(scope.row)"
          >作废</el-button>
          <el-button
            v-if="scope.row.approvalStatus === 'DRAFT'"
            v-hasPermi="['pm:cost:remove']"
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

    <!-- 新建/编辑弹窗 -->
    <el-dialog
      v-model="formVisible"
      :title="formMode === 'add' ? '新建项目成本' : '编辑项目成本'"
      width="640px"
      append-to-body
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
        <el-form-item label="项目" prop="projectId">
          <ProjectSelect v-if="formMode === 'add'" v-model="form.projectId" />
          <el-input v-else :model-value="editProjectLabel" disabled />
        </el-form-item>
        <el-form-item label="成本类别" prop="costCategory">
          <el-select v-model="form.costCategory" placeholder="请选择成本类别" style="width: 100%">
            <el-option v-for="item in erp_pm_cost_category" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="费用描述" prop="description">
          <el-input
            v-model="form.description"
            type="textarea"
            :rows="2"
            maxlength="500"
            show-word-limit
            placeholder="请填写费用说明"
          />
        </el-form-item>
        <el-form-item label="金额" prop="amount">
          <el-input-number
            v-model="form.amount"
            :min="0"
            :precision="4"
            :controls="false"
            placeholder="原币金额"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="币种" prop="currency">
          <el-select v-model="form.currency" placeholder="请选择币种" style="width: 100%">
            <el-option v-for="item in currencyOptions" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="汇率（预览）">
          <el-input-number
            v-model="form.fxRate"
            :min="0"
            :precision="6"
            :controls="false"
            placeholder="折算本位币汇率"
            style="width: 100%"
          />
          <div class="form-tip">仅用于下方折算预览，不随表单提交；服务端按发生日期命中的汇率档案冻结快照</div>
        </el-form-item>
        <el-form-item label="折算本位币金额">
          <el-input :model-value="baseAmountPreview" disabled />
          <div class="form-tip">前端预览仅供参考，保存后以服务端计算的 base_amount 为准</div>
        </el-form-item>
        <el-form-item label="发生日期" prop="costDate">
          <el-date-picker
            v-model="form.costDate"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="请选择成本发生日期"
            :disabled-date="disabledFutureDate"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="来源类型">
          <el-select v-model="form.costSourceType" disabled style="width: 100%">
            <el-option v-for="item in manualSourceOptions" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
          <div class="form-tip">V1 仅支持手工录入成本（MANUAL）</div>
        </el-form-item>
        <el-form-item label="备注" prop="remark">
          <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="500" show-word-limit placeholder="可选" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="formVisible = false">取消</el-button>
        <el-button type="primary" :loading="formSubmitting" @click="submitForm">确定</el-button>
      </template>
    </el-dialog>

    <!-- 作废弹窗 -->
    <el-dialog v-model="voidVisible" title="作废成本" width="520px" append-to-body>
      <el-descriptions :column="1" size="small" border class="summary">
        <el-descriptions-item label="成本编号">{{ voidTarget.costNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="金额">
          {{ money(voidTarget.amount) }} {{ voidTarget.currency || '' }}
        </el-descriptions-item>
        <el-descriptions-item label="当前状态">
          <dict-tag :options="erp_pm_cost_status" :value="voidTarget.approvalStatus" />
        </el-descriptions-item>
      </el-descriptions>
      <el-form ref="voidFormRef" :model="voidForm" :rules="voidRules" label-width="90px">
        <el-form-item label="作废原因" prop="reason">
          <el-input
            v-model="voidForm.reason"
            type="textarea"
            :rows="3"
            maxlength="500"
            show-word-limit
            placeholder="必填，将写入成本备注"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="voidVisible = false">取消</el-button>
        <el-button type="danger" :loading="voidSubmitting" @click="submitVoid">确认作废</el-button>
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
