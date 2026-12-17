<script setup lang="ts" name="PmcDemand">
/**
 * PMC 需求池页
 *
 * - 单据状态口径：DRAFT→OPEN（提交）、任意未终结→CLOSED（关闭）、DRAFT→删除；
 *   PLANNING/PLANNED 由 MPS 侧写入，本页只读展示，故不提供通用改状态入口
 * - 新建/修改走「头 + 内嵌明细行」对话框：明细行物料用通用 MaterialSelectorDialog 带出快照，
 *   行号与物料快照由后端重排/回填；SALES_ORDER 来源单据只能改头字段
 * - 「从销售订单导入」弹选择对话框（可搜索分页 + 多选），确认后一次导入并按
 *   新增单数/新增行数/跳过行数回显结果
 */
import type { PmcDemand, PmcDemandSaveParams, PmcProjectOption, PmcSalesOrderLine } from '@/types/api/pmc/demand'
import type { AjaxResult } from '@/types/api/common'
import type { ErpMaterialItem } from '@/components/Erp/types/editable-table'
import {
  addDemand,
  closeDemand,
  delDemand,
  getDemand,
  importFromSalesLines,
  listDemand,
  listImportableSalesLines,
  listProjects,
  submitDemand,
  updateDemand,
} from '@/api/pmc/demand'
import MaterialSelectorDialog from '@/components/Erp/MaterialSelectorDialog.vue'
import { createMaterialFetcher } from '@/components/Erp/adapters/materialStock'

const { proxy } = getCurrentInstance()
const { erp_pmc_demand_source, erp_pmc_demand_status, erp_pmc_demand_line_status } = useDict(
  'erp_pmc_demand_source',
  'erp_pmc_demand_status',
  'erp_pmc_demand_line_status'
)

/** 物料选择器取数适配器（复用 Erp 通用组件与物料主数据 api） */
const materialFetcher = createMaterialFetcher()

const loading = ref(false)
const showSearch = ref(true)
const list = ref<PmcDemand[]>([])
const total = ref(0)
const ids = ref<string[]>([])
const selectedRows = ref<PmcDemand[]>([])
const multiple = ref(true)

/** 查询区：交期区间单独放，避免污染 queryParams 的重置 */
const queryParams = reactive<Record<string, any>>({
  pageNum: 1,
  pageSize: 10,
  demandNo: undefined,
  sourceType: undefined,
  status: undefined,
  priority: undefined,
})
const dateRange = ref<string[]>([])

/** 优先级 1-9（1 最高），后端无字典，直接数字渲染 */
const priorityOptions = Array.from({ length: 9 }, (_, i) => i + 1)

/** 新建/编辑/查看对话框 */
type FormMode = 'create' | 'edit' | 'view'
const formVisible = ref(false)
const formMode = ref<FormMode>('create')
const formTitle = ref('新建需求单')
const submitting = ref(false)
const form = reactive<PmcDemandSaveParams & { demandNo?: string; status?: string; sourceDocNo?: string }>({})

const formRules = {
  sourceType: [{ required: true, message: '请选择需求来源', trigger: 'change' }],
  sourceDocId: [{ required: true, message: '请选择所属项目', trigger: 'change' }],
}

/** 对话框内嵌明细行（行号/快照列由后端重排与回填） */
interface DemandLineRow {
  materialId?: string
  materialCode?: string
  materialName?: string
  specModel?: string
  baseUom?: string
  demandQty?: number
  requiredDate?: string
  remark?: string
  lineNo?: number
  lineStatus?: string
}
const lineRows = ref<DemandLineRow[]>([])

/** 项目下拉（PROJECT 来源） */
const projectOptions = ref<PmcProjectOption[]>([])
const projectLoading = ref(false)

/** 行编辑是否可用：查看态与销售来源单据（只能改头字段）不可用 */
const linesEditable = computed(() => {
  if (formMode.value === 'view') return false
  if (formMode.value === 'create') return true
  return form.sourceType !== 'SALES_ORDER'
})

/** 新建可选来源：排除 SALES_ORDER（销售来源走导入）；编辑/查看用全量字典以正确回显标签 */
const editableSourceOptions = computed(() =>
  formMode.value === 'create'
    ? (erp_pmc_demand_source.value || []).filter((d: any) => d.value !== 'SALES_ORDER')
    : erp_pmc_demand_source.value || []
)

/** 工具栏提交/关闭要求恰好选中一条 */
const singleRow = computed(() => (selectedRows.value.length === 1 ? selectedRows.value[0] : undefined))

function fmtQty(v?: number): string {
  return v == null ? '-' : Number(v).toLocaleString('zh-CN', { maximumFractionDigits: 6 })
}

function getList() {
  loading.value = true
  listDemand({
    ...queryParams,
    requiredFrom: dateRange.value?.[0] || undefined,
    requiredTo: dateRange.value?.[1] || undefined,
  })
    .then((res) => {
      list.value = (res.rows ?? []) as unknown as PmcDemand[]
      total.value = res.total ?? 0
    })
    .finally(() => {
      loading.value = false
    })
}

function handleQuery() {
  queryParams.pageNum = 1
  getList()
}

function resetQuery() {
  formRefReset('demandQueryRef')
  dateRange.value = []
  handleQuery()
}

function formRefReset(name: string) {
  proxy?.$refs[name]?.resetFields()
}

function handleSelectionChange(selection: PmcDemand[]) {
  selectedRows.value = selection
  ids.value = selection.map((item) => item.id!)
  multiple.value = !selection.length
}

function resetForm() {
  form.id = undefined
  form.demandNo = undefined
  form.status = undefined
  form.sourceDocNo = undefined
  form.sourceType = undefined
  form.sourceDocId = undefined
  form.priority = undefined
  form.remark = undefined
  lineRows.value = []
}

function openCreate() {
  resetForm()
  formMode.value = 'create'
  formTitle.value = '新建需求单'
  formVisible.value = true
  loadProjects()
}

function fillForm(data: PmcDemand) {
  form.id = data.id
  form.demandNo = data.demandNo
  form.status = data.status
  form.sourceDocNo = data.sourceDocNo
  form.sourceType = data.sourceType
  form.sourceDocId = data.sourceDocId
  form.priority = data.priority
  form.remark = data.remark
  lineRows.value = (data.lines || []).map((l) => ({
    materialId: l.materialId,
    materialCode: l.materialCode,
    materialName: l.materialName,
    specModel: l.specModel,
    baseUom: l.baseUom,
    demandQty: l.demandQty,
    requiredDate: l.requiredDate,
    remark: l.remark,
    lineNo: l.lineNo,
    lineStatus: l.lineStatus,
  }))
}

function openEdit(row: PmcDemand) {
  resetForm()
  formMode.value = 'edit'
  formTitle.value = '修改需求单'
  formVisible.value = true
  loadProjects()
  getDemand(row.id!).then((res) => {
    fillForm((res.data || {}) as PmcDemand)
  })
}

function openView(row: PmcDemand) {
  resetForm()
  formMode.value = 'view'
  formTitle.value = '需求单详情'
  formVisible.value = true
  getDemand(row.id!).then((res) => {
    fillForm((res.data || {}) as PmcDemand)
  })
}

function loadProjects(keyword?: string) {
  projectLoading.value = true
  listProjects(keyword)
    .then((res) => {
      projectOptions.value = res.data || []
    })
    .finally(() => {
      projectLoading.value = false
    })
}

/** 物料选择对话框（多选带入，按 materialId 去重） */
const materialDialogVisible = ref(false)
const materialTargetIndex = ref(-1)

function openMaterialPicker(index: number) {
  materialTargetIndex.value = index
  materialDialogVisible.value = true
}

function onMaterialsPicked(items: ErpMaterialItem[]) {
  const toRow = (m: ErpMaterialItem): DemandLineRow => ({
    materialId: String(m.id),
    materialCode: m.materialCode,
    materialName: m.materialName,
    specModel: m.spec,
    baseUom: m.unit ?? m.baseUnitName,
    demandQty: undefined,
    requiredDate: undefined,
    remark: undefined,
  })
  if (materialTargetIndex.value >= 0) {
    // 指定行换物料：覆盖该行快照，数量/交期保留
    const target = lineRows.value[materialTargetIndex.value]
    if (target && items.length > 0) Object.assign(target, toRow(items[0]))
    materialTargetIndex.value = -1
    return
  }
  const existing = new Set(lineRows.value.map((l: DemandLineRow) => l.materialId))
  let appended = 0
  for (const m of items) {
    const id = String(m.id)
    if (existing.has(id)) continue
    existing.add(id)
    lineRows.value.push(toRow(m))
    appended += 1
  }
  if (appended === 0 && items.length > 0) {
    proxy?.$modal.msgWarning('所选物料已全部存在于明细行中')
  }
}

function addBlankLine() {
  lineRows.value.push({})
}

function removeLine(index: number) {
  lineRows.value.splice(index, 1)
}

function validateLines(): string | null {
  // 销售来源修改只提交头字段，不校验行
  if (formMode.value === 'edit' && form.sourceType === 'SALES_ORDER') return null
  if (lineRows.value.length === 0) return '请至少录入一条需求明细'
  for (let i = 0; i < lineRows.value.length; i++) {
    const l = lineRows.value[i]
    if (!l.materialId) return `第 ${i + 1} 行：请选择物料`
    if (l.demandQty == null || Number(l.demandQty) <= 0) return `第 ${i + 1} 行：需求数量须大于 0`
    if (!l.requiredDate) return `第 ${i + 1} 行：请选择需求交期`
  }
  return null
}

function buildPayload(): PmcDemandSaveParams {
  if (formMode.value === 'edit' && form.sourceType === 'SALES_ORDER') {
    // 销售来源仅改头字段
    return { id: form.id, priority: form.priority, remark: form.remark }
  }
  return {
    id: form.id,
    sourceType: form.sourceType,
    sourceDocId: form.sourceType === 'PROJECT' ? form.sourceDocId : undefined,
    priority: form.priority,
    remark: form.remark,
    lines: lineRows.value.map((l: DemandLineRow) => ({
      materialId: l.materialId,
      demandQty: l.demandQty,
      requiredDate: l.requiredDate,
      remark: l.remark,
    })),
  }
}

function submitForm() {
  proxy?.$refs['demandFormRef']?.validate?.((valid: boolean) => {
    if (!valid) return
    const err = validateLines()
    if (err) {
      proxy?.$modal.msgWarning(err)
      return
    }
    submitting.value = true
    const payload = buildPayload()
    const req = payload.id ? updateDemand(payload) : addDemand(payload)
    req
      .then(() => {
        proxy?.$modal.msgSuccess(payload.id ? '保存成功' : '新建成功')
        formVisible.value = false
        getList()
      })
      .finally(() => {
        submitting.value = false
      })
  })
}

function handleSubmit(row: PmcDemand) {
  proxy?.$modal
    .confirm(`是否确认提交需求单「${row.demandNo}」？提交后进入待计划状态（OPEN），不可再回草稿。`)
    .then(() => submitDemand(row.id!))
    .then(() => {
      proxy?.$modal.msgSuccess('提交成功')
      getList()
    })
    .catch(() => {})
}

function handleClose(row: PmcDemand) {
  proxy?.$modal
    .confirm(`是否确认关闭需求单「${row.demandNo}」？头与行将置为已关闭；已被 MPS 分配的单据会被拒绝，请走计划变更。`)
    .then(() => closeDemand(row.id!))
    .then(() => {
      proxy?.$modal.msgSuccess('关闭成功')
      getList()
    })
    .catch(() => {})
}

function handleDelete(row?: PmcDemand) {
  const targetIds = row?.id ? [row.id] : ids.value
  if (!targetIds.length) {
    proxy?.$modal.msgWarning('请先选择要删除的需求单')
    return
  }
  proxy?.$modal
    .confirm(`是否确认删除选中的 ${targetIds.length} 张需求单？仅草稿可删除。`)
    .then(() => delDemand(targetIds))
    .then(() => {
      proxy?.$modal.msgSuccess('删除成功')
      getList()
    })
    .catch(() => {})
}

/** 销售订单导入对话框 */
const importVisible = ref(false)
const importLoading = ref(false)
const importing = ref(false)
const importList = ref<PmcSalesOrderLine[]>([])
const importTotal = ref(0)
const importSelection = ref<PmcSalesOrderLine[]>([])
const importQuery = reactive<Record<string, any>>({
  pageNum: 1,
  pageSize: 10,
  orderNo: undefined,
  customerName: undefined,
  materialKeyword: undefined,
})
const importDateRange = ref<string[]>([])
const importPriority = ref<number>()
const importRemark = ref<string>()

const importNetQtySum = computed(() => importSelection.value.reduce((sum: number, l: PmcSalesOrderLine) => sum + Number(l.netQty ?? 0), 0))

function openImport() {
  importVisible.value = true
  importSelection.value = []
  importPriority.value = undefined
  importRemark.value = undefined
  importDateRange.value = []
  Object.assign(importQuery, { pageNum: 1, orderNo: undefined, customerName: undefined, materialKeyword: undefined })
  getImportList()
}

function getImportList() {
  importLoading.value = true
  listImportableSalesLines({
    ...importQuery,
    requiredFrom: importDateRange.value?.[0] || undefined,
    requiredTo: importDateRange.value?.[1] || undefined,
  })
    .then((res) => {
      importList.value = (res.rows ?? []) as unknown as PmcSalesOrderLine[]
      importTotal.value = res.total ?? 0
    })
    .finally(() => {
      importLoading.value = false
    })
}

function handleImportQuery() {
  importQuery.pageNum = 1
  getImportList()
}

function handleImportSelection(selection: PmcSalesOrderLine[]) {
  importSelection.value = selection
}

function confirmImport() {
  const lineIds = importSelection.value.map((l: PmcSalesOrderLine) => l.lineId!).filter(Boolean)
  if (!lineIds.length) {
    proxy?.$modal.msgWarning('请先勾选要导入的销售订单行')
    return
  }
  importing.value = true
  importFromSalesLines({ lineIds, priority: importPriority.value, remark: importRemark.value })
    .then((res: AjaxResult<{ docCount: number; lineCount: number; skippedLineCount: number }>) => {
      const r = res.data
      if (r) {
        proxy?.$modal.msgSuccess(
          `导入完成：新增需求单 ${r.docCount} 张，新增明细行 ${r.lineCount} 条，跳过重复行 ${r.skippedLineCount} 条`
        )
      } else {
        proxy?.$modal.msgSuccess('导入完成')
      }
      importVisible.value = false
      getList()
    })
    .finally(() => {
      importing.value = false
    })
}

getList()
</script>

<template>
  <div class="app-container">
    <!-- 查询区 -->
    <el-form :model="queryParams" ref="demandQueryRef" :inline="true" v-show="showSearch" label-width="80px">
      <el-form-item label="需求单号" prop="demandNo">
        <el-input v-model="queryParams.demandNo" placeholder="请输入需求单号" clearable style="width: 180px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="需求来源" prop="sourceType">
        <el-select v-model="queryParams.sourceType" placeholder="全部来源" clearable style="width: 150px">
          <el-option v-for="item in erp_pmc_demand_source" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="状态" prop="status">
        <el-select v-model="queryParams.status" placeholder="全部状态" clearable style="width: 130px">
          <el-option v-for="item in erp_pmc_demand_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="优先级" prop="priority">
        <el-select v-model="queryParams.priority" placeholder="全部优先级" clearable style="width: 120px">
          <el-option v-for="p in priorityOptions" :key="p" :label="String(p)" :value="p" />
        </el-select>
      </el-form-item>
      <el-form-item label="需求交期">
        <el-date-picker
          v-model="dateRange"
          type="daterange"
          value-format="YYYY-MM-DD"
          range-separator="至"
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

    <!-- 工具栏 -->
    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Plus" @click="openCreate" v-hasPermi="['pmc:demand:add']">新建</el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button type="success" plain icon="Upload" @click="openImport" v-hasPermi="['pmc:demand:import']">从销售订单导入</el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button
          type="warning"
          plain
          icon="Promotion"
          :disabled="!singleRow || singleRow.status !== 'DRAFT'"
          @click="handleSubmit(singleRow!)"
          v-hasPermi="['pmc:demand:edit']"
        >
          提交
        </el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button
          type="info"
          plain
          icon="CircleClose"
          :disabled="!singleRow || singleRow.status === 'CLOSED'"
          @click="handleClose(singleRow!)"
          v-hasPermi="['pmc:demand:close']"
        >
          关闭
        </el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button type="danger" plain icon="Delete" :disabled="multiple" @click="handleDelete()" v-hasPermi="['pmc:demand:remove']">
          删除
        </el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList"></right-toolbar>
    </el-row>

    <!-- 列表 -->
    <el-table v-loading="loading" :data="list" border @selection-change="handleSelectionChange">
      <el-table-column type="selection" width="50" align="center" />
      <el-table-column label="需求单号" prop="demandNo" width="160">
        <template #default="scope">
          <el-button link type="primary" @click="openView(scope.row)" v-hasPermi="['pmc:demand:query']">{{ scope.row.demandNo }}</el-button>
        </template>
      </el-table-column>
      <el-table-column label="需求来源" width="110" align="center">
        <template #default="scope">
          <dict-tag :options="erp_pmc_demand_source" :value="scope.row.sourceType" />
        </template>
      </el-table-column>
      <el-table-column label="状态" width="110" align="center">
        <template #default="scope">
          <dict-tag :options="erp_pmc_demand_status" :value="scope.row.status" />
        </template>
      </el-table-column>
      <el-table-column label="优先级" prop="priority" width="80" align="center" />
      <el-table-column label="需求交期" prop="requiredDate" width="110" align="center" />
      <el-table-column label="行数" prop="lineCount" width="70" align="center" />
      <el-table-column label="合计数量" width="120" align="right">
        <template #default="scope">{{ fmtQty(scope.row.totalQty) }}</template>
      </el-table-column>
      <el-table-column label="来源单据" prop="sourceDocNo" min-width="150" show-overflow-tooltip />
      <el-table-column label="备注" prop="remark" min-width="140" show-overflow-tooltip />
      <el-table-column label="创建时间" prop="gmtCreate" width="160" align="center" />
      <el-table-column label="操作" align="center" width="300" fixed="right" class-name="small-padding fixed-width">
        <template #default="scope">
          <el-button
            link
            type="warning"
            icon="Promotion"
            :disabled="scope.row.status !== 'DRAFT'"
            @click="handleSubmit(scope.row)"
            v-hasPermi="['pmc:demand:edit']"
          >
            提交
          </el-button>
          <el-button
            link
            type="info"
            icon="CircleClose"
            :disabled="scope.row.status === 'CLOSED'"
            @click="handleClose(scope.row)"
            v-hasPermi="['pmc:demand:close']"
          >
            关闭
          </el-button>
          <el-button
            link
            type="primary"
            icon="Edit"
            :disabled="!['DRAFT', 'OPEN'].includes(scope.row.status)"
            @click="openEdit(scope.row)"
            v-hasPermi="['pmc:demand:edit']"
          >
            修改
          </el-button>
          <el-button link type="danger" icon="Delete" :disabled="scope.row.status !== 'DRAFT'" @click="handleDelete(scope.row)" v-hasPermi="['pmc:demand:remove']">
            删除
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination v-show="total > 0" :total="total" v-model:page="queryParams.pageNum" v-model:limit="queryParams.pageSize" @pagination="getList" />

    <!-- 新建/修改/详情对话框 -->
    <el-dialog :title="formTitle" v-model="formVisible" :width="formMode === 'view' ? '900px' : '860px'" append-to-body destroy-on-close>
      <el-form :model="form" ref="demandFormRef" :rules="formMode === 'view' ? {} : formRules" label-width="90px">
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="需求单号">
              <el-input :model-value="form.demandNo || '保存后自动生成'" disabled />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="状态">
              <dict-tag v-if="form.status" :options="erp_pmc_demand_status" :value="form.status" />
              <span v-else>-</span>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="需求来源" prop="sourceType">
              <el-select v-model="form.sourceType" placeholder="请选择来源" :disabled="formMode !== 'create'" style="width: 100%">
                <el-option v-for="item in editableSourceOptions" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item v-if="form.sourceType === 'PROJECT' && formMode !== 'view'" label="所属项目" prop="sourceDocId">
              <el-select
                v-model="form.sourceDocId"
                placeholder="输入项目编号/名称搜索"
                filterable
                remote
                clearable
                :remote-method="loadProjects"
                :loading="projectLoading"
                style="width: 100%"
              >
                <el-option
                  v-for="p in projectOptions"
                  :key="p.id"
                  :label="`${p.projectNo || ''} ${p.projectName || ''}`"
                  :value="p.id!"
                />
              </el-select>
            </el-form-item>
            <el-form-item v-else-if="formMode === 'view'" label="来源单据">
              <span>{{ form.sourceDocNo || '-' }}</span>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="优先级" prop="priority">
              <el-select v-model="form.priority" placeholder="默认 5（1 最高）" clearable :disabled="formMode === 'view'" style="width: 100%">
                <el-option v-for="p in priorityOptions" :key="p" :label="String(p)" :value="p" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="备注" prop="remark">
              <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="500" show-word-limit placeholder="选填" :disabled="formMode === 'view'" />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>

      <el-divider content-position="left">
        需求明细
        <el-tag v-if="formMode === 'edit' && form.sourceType === 'SALES_ORDER'" type="info" size="small" style="margin-left: 8px">
          销售来源单据仅可修改头字段
        </el-tag>
      </el-divider>

      <div v-if="linesEditable" class="mb8">
        <el-button type="primary" plain icon="Goods" size="small" @click="openMaterialPicker(-1)">选择物料</el-button>
        <el-button plain icon="Plus" size="small" @click="addBlankLine">添加空行</el-button>
      </div>

      <el-table :data="lineRows" border size="small" max-height="320">
        <el-table-column label="行号" prop="lineNo" width="60" align="center">
          <template #default="scope">{{ scope.row.lineNo ?? (scope.$index + 1) * 10 }}</template>
        </el-table-column>
        <el-table-column label="物料" min-width="220">
          <template #default="scope">
            <el-input v-if="!scope.row.materialId && linesEditable" placeholder="点击右侧按钮选择物料" disabled />
            <span v-else>{{ scope.row.materialCode }} {{ scope.row.materialName }}</span>
            <span v-if="scope.row.specModel" class="demand-spec">{{ scope.row.specModel }}</span>
          </template>
        </el-table-column>
        <el-table-column label="单位" prop="baseUom" width="70" align="center" />
        <el-table-column label="需求数量" width="150" align="center">
          <template #default="scope">
            <el-input-number
              v-if="linesEditable"
              v-model="scope.row.demandQty"
              :min="0"
              :precision="6"
              :controls="false"
              placeholder="数量"
              style="width: 100%"
            />
            <span v-else>{{ fmtQty(scope.row.demandQty) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="需求交期" width="160" align="center">
          <template #default="scope">
            <el-date-picker
              v-if="linesEditable"
              v-model="scope.row.requiredDate"
              type="date"
              value-format="YYYY-MM-DD"
              placeholder="交期"
              style="width: 100%"
            />
            <span v-else>{{ scope.row.requiredDate || '-' }}</span>
          </template>
        </el-table-column>
        <el-table-column v-if="formMode === 'view'" label="行状态" width="100" align="center">
          <template #default="scope">
            <dict-tag :options="erp_pmc_demand_line_status" :value="scope.row.lineStatus" />
          </template>
        </el-table-column>
        <el-table-column label="行备注" min-width="140">
          <template #default="scope">
            <el-input v-if="linesEditable" v-model="scope.row.remark" maxlength="500" placeholder="选填" />
            <span v-else>{{ scope.row.remark || '-' }}</span>
          </template>
        </el-table-column>
        <el-table-column v-if="linesEditable" label="操作" width="140" align="center">
          <template #default="scope">
            <el-button link type="primary" icon="Goods" @click="openMaterialPicker(scope.$index)">换物料</el-button>
            <el-button link type="danger" icon="Delete" @click="removeLine(scope.$index)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>

      <template #footer>
        <el-button @click="formVisible = false">{{ formMode === 'view' ? '关 闭' : '取 消' }}</el-button>
        <el-button v-if="formMode !== 'view'" type="primary" :loading="submitting" @click="submitForm">确 定</el-button>
      </template>
    </el-dialog>

    <!-- 物料选择对话框（复用通用组件） -->
    <material-selector-dialog
      v-model="materialDialogVisible"
      :fetch-materials="materialFetcher"
      :multiple="materialTargetIndex < 0"
      :show-stock="false"
      @confirm="onMaterialsPicked"
    />

    <!-- 从销售订单导入对话框 -->
    <el-dialog title="从销售订单导入需求" v-model="importVisible" width="1080px" append-to-body>
      <el-form :model="importQuery" :inline="true" label-width="70px">
        <el-form-item label="订单号">
          <el-input v-model="importQuery.orderNo" placeholder="销售订单号" clearable style="width: 160px" @keyup.enter="handleImportQuery" />
        </el-form-item>
        <el-form-item label="客户">
          <el-input v-model="importQuery.customerName" placeholder="客户名称" clearable style="width: 160px" @keyup.enter="handleImportQuery" />
        </el-form-item>
        <el-form-item label="物料">
          <el-input v-model="importQuery.materialKeyword" placeholder="编码/名称" clearable style="width: 160px" @keyup.enter="handleImportQuery" />
        </el-form-item>
        <el-form-item label="需求交期">
          <el-date-picker
            v-model="importDateRange"
            type="daterange"
            value-format="YYYY-MM-DD"
            range-separator="至"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            style="width: 240px"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" icon="Search" @click="handleImportQuery">搜索</el-button>
        </el-form-item>
      </el-form>

      <el-table v-loading="importLoading" :data="importList" border size="small" max-height="380" @selection-change="handleImportSelection">
        <el-table-column type="selection" width="50" align="center" />
        <el-table-column label="订单号" prop="orderNo" width="150" show-overflow-tooltip />
        <el-table-column label="订单日期" prop="orderDate" width="105" align="center" />
        <el-table-column label="客户" prop="customerName" min-width="140" show-overflow-tooltip />
        <el-table-column label="行号" prop="lineNo" width="60" align="center" />
        <el-table-column label="物料编码" prop="materialCode" width="130" show-overflow-tooltip />
        <el-table-column label="物料名称" prop="materialName" min-width="140" show-overflow-tooltip />
        <el-table-column label="规格型号" prop="specModel" min-width="110" show-overflow-tooltip />
        <el-table-column label="单位" prop="baseUom" width="60" align="center" />
        <el-table-column label="订单数量" width="100" align="right">
          <template #default="scope">{{ fmtQty(scope.row.orderQty) }}</template>
        </el-table-column>
        <el-table-column label="已交付" width="100" align="right">
          <template #default="scope">{{ fmtQty(scope.row.deliveredQty) }}</template>
        </el-table-column>
        <el-table-column label="净待交付量" width="110" align="right">
          <template #default="scope">
            <span style="font-weight: 600">{{ fmtQty(scope.row.netQty) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="需求交期" prop="requiredDate" width="105" align="center" />
      </el-table>

      <pagination
        v-show="importTotal > 0"
        :total="importTotal"
        v-model:page="importQuery.pageNum"
        v-model:limit="importQuery.pageSize"
        @pagination="getImportList"
      />

      <el-form :inline="true" label-width="90px" class="mt8">
        <el-form-item label="统一优先级">
          <el-select v-model="importPriority" placeholder="默认 5（1 最高）" clearable style="width: 160px">
            <el-option v-for="p in priorityOptions" :key="p" :label="String(p)" :value="p" />
          </el-select>
        </el-form-item>
        <el-form-item label="单据备注">
          <el-input v-model="importRemark" placeholder="写入每张生成的需求单" maxlength="500" style="width: 260px" />
        </el-form-item>
      </el-form>

      <template #footer>
        <div class="import-footer">
          <span class="import-summary">
            已选 <strong>{{ importSelection.length }}</strong> 行，净待交付量合计 {{ fmtQty(importNetQtySum) }}
          </span>
          <div>
            <el-button @click="importVisible = false">取 消</el-button>
            <el-button type="primary" :loading="importing" :disabled="!importSelection.length" @click="confirmImport">导入</el-button>
          </div>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.demand-spec {
  margin-left: 6px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.import-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.import-summary {
  color: var(--el-text-color-regular);
}
</style>
