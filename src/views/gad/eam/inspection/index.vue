<script setup lang="ts" name="EamInspection">
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
/**
 * 点检管理（模板 / 检查项库 / 记录）
 *
 * - 模板：明细引用检查项库（itemId），模板级可覆盖标准值/上下限/必填
 * - 检查项库：点检项目主数据，模板与执行抽屉共用
 * - 记录：按设备执行点检（异常自动报修），查询条件含设备与日期区间
 */
import type {
  InspectionItem,
  InspectionItemQuery,
  InspectionRecord,
  InspectionRecordBundle,
  InspectionRecordQuery,
  InspectionTemplate,
  InspectionTemplateQuery,
} from '@/types/api/gad/eam/inspection/inspection'
import {
  addItem,
  delItem,
  delTemplate,
  getItem,
  getRecord,
  listItem,
  listRecord,
  listTemplate,
  updateItem,
} from '@/api/gad/eam/inspection/inspection'
import TemplateDialog from './components/TemplateDialog.vue'
import InspectionExecuteDrawer from './components/InspectionExecuteDrawer.vue'

const { proxy } = getCurrentInstance() as any

const activeTab = ref('template')
const templateDialogRef = ref()
const executeDrawerRef = ref()

const businessTypeOptions = [
  { label: '生产设备', value: 'EQUIPMENT' },
  { label: '服务器', value: 'SERVER' },
  { label: '电脑', value: 'COMPUTER' },
  { label: '监控', value: 'SURVEILLANCE' },
]
const inspectionTypeOptions = [
  { label: '每班', value: 'SHIFT' },
  { label: '每日', value: 'DAILY' },
  { label: '每周', value: 'WEEKLY' },
  { label: '每月', value: 'MONTHLY' },
]
const checkMethodOptions = [
  { label: '目视', value: 'VISUAL' },
  { label: '仪表测量', value: 'INSTRUMENT' },
  { label: '系统指令', value: 'SYSTEM_CMD' },
  { label: '手动测试', value: 'MANUAL_TEST' },
]
const itemCategoryOptions = [
  { label: '外观', value: 'APPEARANCE' },
  { label: '电气', value: 'ELECTRICAL' },
  { label: '温湿度', value: 'TEMPERATURE' },
  { label: '网络', value: 'NETWORK' },
  { label: '安全', value: 'SAFETY' },
]

function optionLabel(options: { label: string; value: string }[], value?: string): string {
  if (!value) return '-'
  return options.find((item) => item.value === value)?.label || value
}
const businessTypeLabel = (value?: string) => optionLabel(businessTypeOptions, value)
const inspectionTypeLabel = (value?: string) => optionLabel(inspectionTypeOptions, value)
const checkMethodLabel = (value?: string) => optionLabel(checkMethodOptions, value)
const itemCategoryLabel = (value?: string) => optionLabel(itemCategoryOptions, value)

function templateStatusLabel(status?: string): string {
  return status === '1' ? '停用' : '正常'
}
function templateStatusTag(status?: string): 'success' | 'info' {
  return status === '1' ? 'info' : 'success'
}

// ---------- 模板 Tab ----------
const templateLoading = ref(false)
const showTemplateSearch = ref(true)
const templateList = ref<InspectionTemplate[]>([])
const templateTotal = ref(0)

const templateQuery = reactive<InspectionTemplateQuery>({
  pageNum: 1,
  pageSize: 10,
  templateCode: undefined,
  templateName: undefined,
  businessType: undefined,
  status: undefined,
})

function getTemplateList() {
  templateLoading.value = true
  listTemplate(templateQuery)
    .then((res) => {
      templateList.value = res.rows || []
      templateTotal.value = res.total || 0
    })
    .finally(() => {
      templateLoading.value = false
    })
}

function handleTemplateQuery() {
  templateQuery.pageNum = 1
  getTemplateList()
}

function resetTemplateQuery() {
  proxy?.resetForm('templateQueryRef')
  handleTemplateQuery()
}

function handleTemplateAdd() {
  templateDialogRef.value.open()
}

function handleTemplateEdit(row: InspectionTemplate) {
  templateDialogRef.value.open(row.id)
}

function handleTemplateDelete(row: InspectionTemplate) {
  proxy?.$modal
    .confirm(`是否确认删除点检模板「${row.templateCode} ${row.templateName}」？已被点检记录引用的模板仅允许停用。`)
    .then(() => delTemplate(row.id!))
    .then(() => {
      proxy?.$modal.msgSuccess('删除成功')
      getTemplateList()
    })
    .catch(() => {})
}

// ---------- 检查项库 Tab ----------
const itemLoading = ref(false)
const showItemSearch = ref(true)
const itemList = ref<InspectionItem[]>([])
const itemTotal = ref(0)
const itemDialogVisible = ref(false)
const itemSubmitting = ref(false)
const itemLoadingDetail = ref(false)
const itemFormRef = ref()
const isItemEdit = ref(false)

const itemQuery = reactive<InspectionItemQuery>({
  pageNum: 1,
  pageSize: 10,
  itemCode: undefined,
  itemName: undefined,
  status: undefined,
})

const itemForm = reactive<InspectionItem>({
  id: undefined,
  itemCode: '',
  itemName: '',
  itemCategory: undefined,
  checkMethod: 'VISUAL',
  standardValue: '',
  minValue: undefined,
  maxValue: undefined,
  unit: '',
  requiredFlag: 1,
  status: 1,
  version: undefined,
})

const itemRules = {
  itemCode: [{ required: true, message: '项目编码不能为空', trigger: 'blur' }],
  itemName: [{ required: true, message: '项目名称不能为空', trigger: 'blur' }],
  checkMethod: [{ required: true, message: '请选择检查方式', trigger: 'change' }],
}

function getItemList() {
  itemLoading.value = true
  listItem(itemQuery)
    .then((res) => {
      itemList.value = res.rows || []
      itemTotal.value = res.total || 0
    })
    .finally(() => {
      itemLoading.value = false
    })
}

function handleItemQuery() {
  itemQuery.pageNum = 1
  getItemList()
}

function resetItemQuery() {
  proxy?.resetForm('itemQueryRef')
  handleItemQuery()
}

function resetItemForm() {
  Object.assign(itemForm, {
    id: undefined,
    itemCode: '',
    itemName: '',
    itemCategory: undefined,
    checkMethod: 'VISUAL',
    standardValue: '',
    minValue: undefined,
    maxValue: undefined,
    unit: '',
    requiredFlag: 1,
    status: 1,
    version: undefined,
  })
}

function handleItemAdd() {
  isItemEdit.value = false
  resetItemForm()
  itemDialogVisible.value = true
  nextTick(() => itemFormRef.value?.clearValidate())
}

function handleItemEdit(row: InspectionItem) {
  isItemEdit.value = true
  resetItemForm()
  itemDialogVisible.value = true
  itemLoadingDetail.value = true
  getItem(row.id!)
    .then((res) => {
      const data = res.data
      if (data) Object.assign(itemForm, data)
    })
    .finally(() => {
      itemLoadingDetail.value = false
    })
}

function submitItemForm() {
  itemFormRef.value
    ?.validate()
    .catch(() => false)
    .then((valid: boolean) => {
      if (!valid) return
      if (itemForm.minValue != null && itemForm.maxValue != null && Number(itemForm.minValue) > Number(itemForm.maxValue)) {
        proxy?.$modal.msgWarning('数值下限不能大于上限')
        return
      }
      itemSubmitting.value = true
      const payload: InspectionItem = {
        id: itemForm.id,
        itemCode: itemForm.itemCode?.trim(),
        itemName: itemForm.itemName?.trim(),
        itemCategory: itemForm.itemCategory,
        checkMethod: itemForm.checkMethod,
        standardValue: itemForm.standardValue,
        minValue: itemForm.minValue,
        maxValue: itemForm.maxValue,
        unit: itemForm.unit,
        requiredFlag: itemForm.requiredFlag,
        status: itemForm.status,
        version: itemForm.version,
      }
      const action = isItemEdit.value ? updateItem(payload) : addItem(payload)
      action
        .then(() => {
          proxy?.$modal.msgSuccess(isItemEdit.value ? '修改成功' : '新增成功')
          itemDialogVisible.value = false
          getItemList()
        })
        .finally(() => {
          itemSubmitting.value = false
        })
    })
}

function handleItemDelete(row: InspectionItem) {
  proxy?.$modal
    .confirm(`是否确认删除点检项目「${row.itemCode} ${row.itemName}」？被模板引用的项目删除后模板将缺失该检查项。`)
    .then(() => delItem(row.id!))
    .then(() => {
      proxy?.$modal.msgSuccess('删除成功')
      getItemList()
    })
    .catch(() => {})
}

// ---------- 记录 Tab ----------
const recordLoading = ref(false)
const showRecordSearch = ref(true)
const recordList = ref<InspectionRecord[]>([])
const recordTotal = ref(0)
const recordDateRange = ref<string[]>([])
const detailVisible = ref(false)
const detail = ref<InspectionRecordBundle>({ record: {}, details: [] })
const detailLoading = ref(false)

const recordQuery = reactive<InspectionRecordQuery>({
  pageNum: 1,
  pageSize: 10,
  inspectionNo: undefined,
  equipCode: undefined,
  equipName: undefined,
  inspectionResult: undefined,
})

function getRecordList() {
  recordLoading.value = true
  listRecord(proxy?.addDateRange({ ...recordQuery }, recordDateRange.value))
    .then((res) => {
      recordList.value = res.rows || []
      recordTotal.value = res.total || 0
    })
    .finally(() => {
      recordLoading.value = false
    })
}

function handleRecordQuery() {
  recordQuery.pageNum = 1
  getRecordList()
}

function resetRecordQuery() {
  recordDateRange.value = []
  proxy?.resetForm('recordQueryRef')
  handleRecordQuery()
}

function handleExecute() {
  executeDrawerRef.value.open()
}

function handleRecordRefresh() {
  getRecordList()
}

function handleRecordDetail(row: InspectionRecord) {
  detailVisible.value = true
  detail.value = { record: row, details: [] }
  detailLoading.value = true
  getRecord(row.id!)
    .then((res) => {
      detail.value = res.data || { record: row, details: [] }
    })
    .finally(() => {
      detailLoading.value = false
    })
}

function resultTagType(result?: string): 'success' | 'danger' {
  return result === 'ABNORMAL' ? 'danger' : 'success'
}
function resultLabel(result?: string): string {
  return result === 'ABNORMAL' ? '异常' : '正常'
}
function rowResultLabel(result?: string): string {
  return result === 'ABNORMAL' ? '异常' : '正常'
}
function rowResultTagType(result?: string): 'success' | 'danger' {
  return result === 'ABNORMAL' ? 'danger' : 'success'
}

getTemplateList()
getItemList()
getRecordList()
</script>

<template>
  <div class="app-container">
    <el-tabs v-model="activeTab" type="border-card">
      <el-tab-pane label="点检模板" name="template">
        <el-form v-show="showTemplateSearch" ref="templateQueryRef" :model="templateQuery" :inline="true" label-width="82px">
          <el-form-item label="模板编码" prop="templateCode">
            <el-input v-model="templateQuery.templateCode" placeholder="请输入模板编码" clearable style="width: 170px" @keyup.enter="handleTemplateQuery" />
          </el-form-item>
          <el-form-item label="模板名称" prop="templateName">
            <el-input v-model="templateQuery.templateName" placeholder="请输入模板名称" clearable style="width: 170px" @keyup.enter="handleTemplateQuery" />
          </el-form-item>
          <el-form-item label="业务类型" prop="businessType">
            <el-select v-model="templateQuery.businessType" placeholder="全部类型" clearable style="width: 140px">
              <el-option v-for="item in businessTypeOptions" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="状态" prop="status">
            <el-select v-model="templateQuery.status" placeholder="全部状态" clearable style="width: 120px">
              <el-option label="正常" value="0" />
              <el-option label="停用" value="1" />
            </el-select>
          </el-form-item>
          <el-form-item>
            <el-button type="primary" icon="Search" @click="handleTemplateQuery">搜索</el-button>
            <el-button icon="Refresh" @click="resetTemplateQuery">重置</el-button>
          </el-form-item>
        </el-form>

        <el-row :gutter="10" class="mb8">
          <el-col :span="1.5">
            <el-button type="primary" plain icon="Plus" @click="handleTemplateAdd" v-hasPermi="['eam:inspectionTemplate:add']">新增模板</el-button>
          </el-col>
          <right-toolbar v-model:showSearch="showTemplateSearch" @queryTable="getTemplateList"></right-toolbar>
        </el-row>

        <el-table v-loading="templateLoading" :data="templateList" @row-dblclick="handleTemplateEdit">
          <el-table-column label="模板编码" prop="templateCode" width="160" />
          <el-table-column label="模板名称" prop="templateName" min-width="180" show-overflow-tooltip />
          <el-table-column label="业务类型" width="110" align="center">
            <template #default="scope">{{ businessTypeLabel(scope.row.businessType) }}</template>
          </el-table-column>
          <el-table-column label="点检类型" width="100" align="center">
            <template #default="scope">{{ inspectionTypeLabel(scope.row.inspectionType) }}</template>
          </el-table-column>
          <el-table-column label="版本" prop="templateVersion" width="70" align="center" />
          <el-table-column label="状态" width="90" align="center">
            <template #default="scope">
              <el-tag :type="templateStatusTag(scope.row.status)" size="small">{{ templateStatusLabel(scope.row.status) }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="说明" prop="description" min-width="150" show-overflow-tooltip />
          <el-table-column label="更新人" prop="updateByName" width="110" />
          <el-table-column label="操作" align="center" width="160" fixed="right" class-name="small-padding fixed-width">
            <template #default="scope">
              <el-button link type="primary" icon="Edit" @click="handleTemplateEdit(scope.row)" v-hasPermi="['eam:inspectionTemplate:edit']">修改</el-button>
              <el-button link type="danger" icon="Delete" @click="handleTemplateDelete(scope.row)" v-hasPermi="['eam:inspectionTemplate:remove']">删除</el-button>
            </template>
          </el-table-column>
        </el-table>

        <pagination
          v-show="templateTotal > 0"
          :total="templateTotal"
          v-model:page="templateQuery.pageNum"
          v-model:limit="templateQuery.pageSize"
          @pagination="getTemplateList"
        />
      </el-tab-pane>

      <el-tab-pane label="检查项库" name="item">
        <el-form v-show="showItemSearch" ref="itemQueryRef" :model="itemQuery" :inline="true" label-width="82px">
          <el-form-item label="项目编码" prop="itemCode">
            <el-input v-model="itemQuery.itemCode" placeholder="请输入项目编码" clearable style="width: 170px" @keyup.enter="handleItemQuery" />
          </el-form-item>
          <el-form-item label="项目名称" prop="itemName">
            <el-input v-model="itemQuery.itemName" placeholder="请输入项目名称" clearable style="width: 170px" @keyup.enter="handleItemQuery" />
          </el-form-item>
          <el-form-item label="状态" prop="status">
            <el-select v-model="itemQuery.status" placeholder="全部状态" clearable style="width: 120px">
              <el-option label="启用" :value="1" />
              <el-option label="停用" :value="0" />
            </el-select>
          </el-form-item>
          <el-form-item>
            <el-button type="primary" icon="Search" @click="handleItemQuery">搜索</el-button>
            <el-button icon="Refresh" @click="resetItemQuery">重置</el-button>
          </el-form-item>
        </el-form>

        <el-row :gutter="10" class="mb8">
          <el-col :span="1.5">
            <el-button type="primary" plain icon="Plus" @click="handleItemAdd" v-hasPermi="['eam:inspectionItem:add']">新增项目</el-button>
          </el-col>
          <right-toolbar v-model:showSearch="showItemSearch" @queryTable="getItemList"></right-toolbar>
        </el-row>

        <el-table v-loading="itemLoading" :data="itemList">
          <el-table-column label="项目编码" prop="itemCode" width="150" />
          <el-table-column label="项目名称" prop="itemName" min-width="160" show-overflow-tooltip />
          <el-table-column label="项目分类" width="100" align="center">
            <template #default="scope">{{ itemCategoryLabel(scope.row.itemCategory) }}</template>
          </el-table-column>
          <el-table-column label="检查方式" width="110" align="center">
            <template #default="scope">{{ checkMethodLabel(scope.row.checkMethod) }}</template>
          </el-table-column>
          <el-table-column label="标准值" prop="standardValue" min-width="120" show-overflow-tooltip />
          <el-table-column label="数值范围" width="150" align="center">
            <template #default="scope">
              <span v-if="scope.row.minValue != null || scope.row.maxValue != null">
                {{ scope.row.minValue ?? '-' }} ~ {{ scope.row.maxValue ?? '-' }} {{ scope.row.unit || '' }}
              </span>
              <span v-else class="muted">-</span>
            </template>
          </el-table-column>
          <el-table-column label="默认必检" width="90" align="center">
            <template #default="scope">{{ scope.row.requiredFlag === 0 ? '否' : '是' }}</template>
          </el-table-column>
          <el-table-column label="状态" width="80" align="center">
            <template #default="scope">
              <el-tag :type="scope.row.status === 1 ? 'success' : 'info'" size="small">{{ scope.row.status === 1 ? '启用' : '停用' }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="更新人" prop="updateByName" width="110" />
          <el-table-column label="操作" align="center" width="160" fixed="right" class-name="small-padding fixed-width">
            <template #default="scope">
              <el-button link type="primary" icon="Edit" @click="handleItemEdit(scope.row)" v-hasPermi="['eam:inspectionItem:edit']">修改</el-button>
              <el-button link type="danger" icon="Delete" @click="handleItemDelete(scope.row)" v-hasPermi="['eam:inspectionItem:remove']">删除</el-button>
            </template>
          </el-table-column>
        </el-table>

        <pagination
          v-show="itemTotal > 0"
          :total="itemTotal"
          v-model:page="itemQuery.pageNum"
          v-model:limit="itemQuery.pageSize"
          @pagination="getItemList"
        />
      </el-tab-pane>

      <el-tab-pane label="点检记录" name="record">
        <el-form v-show="showRecordSearch" ref="recordQueryRef" :model="recordQuery" :inline="true" label-width="82px">
          <el-form-item label="点检单号" prop="inspectionNo">
            <el-input v-model="recordQuery.inspectionNo" placeholder="请输入点检单号" clearable style="width: 170px" @keyup.enter="handleRecordQuery" />
          </el-form-item>
          <el-form-item label="设备编码" prop="equipCode">
            <el-input v-model="recordQuery.equipCode" placeholder="请输入设备编码" clearable style="width: 150px" @keyup.enter="handleRecordQuery" />
          </el-form-item>
          <el-form-item label="设备名称" prop="equipName">
            <el-input v-model="recordQuery.equipName" placeholder="请输入设备名称" clearable style="width: 150px" @keyup.enter="handleRecordQuery" />
          </el-form-item>
          <el-form-item label="点检结论" prop="inspectionResult">
            <el-select v-model="recordQuery.inspectionResult" placeholder="全部结论" clearable style="width: 120px">
              <el-option label="正常" value="PASS" />
              <el-option label="异常" value="ABNORMAL" />
            </el-select>
          </el-form-item>
          <el-form-item label="点检日期">
            <el-date-picker
              v-model="recordDateRange"
              type="daterange"
              value-format="YYYY-MM-DD"
              range-separator="-"
              start-placeholder="开始日期"
              end-placeholder="结束日期"
              style="width: 240px"
            />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" icon="Search" @click="handleRecordQuery">搜索</el-button>
            <el-button icon="Refresh" @click="resetRecordQuery">重置</el-button>
          </el-form-item>
        </el-form>

        <el-row :gutter="10" class="mb8">
          <el-col :span="1.5">
            <el-button type="primary" plain icon="Finished" @click="handleExecute" v-hasPermi="['eam:inspectionRecord:add']">执行点检</el-button>
          </el-col>
          <right-toolbar v-model:showSearch="showRecordSearch" @queryTable="getRecordList"></right-toolbar>
        </el-row>

        <el-table v-loading="recordLoading" :data="recordList">
          <el-table-column label="点检单号" prop="inspectionNo" width="165" />
          <el-table-column label="设备编码" prop="equipCode" width="140">
            <template #default="scope">{{ scope.row.equipCode || '-' }}</template>
          </el-table-column>
          <el-table-column label="设备名称" prop="equipName" min-width="160" show-overflow-tooltip>
            <template #default="scope">{{ scope.row.equipName || '-' }}</template>
          </el-table-column>
          <el-table-column label="业务类型" width="100" align="center">
            <template #default="scope">{{ businessTypeLabel(scope.row.businessType) }}</template>
          </el-table-column>
          <el-table-column label="点检时间" prop="inspectionDate" width="160" />
          <el-table-column label="异常项" prop="abnormalCount" width="80" align="center" />
          <el-table-column label="结论" width="90" align="center">
            <template #default="scope">
              <el-tag :type="resultTagType(scope.row.inspectionResult)" size="small">{{ resultLabel(scope.row.inspectionResult) }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="点检人" prop="inspectorId" width="100" align="center"><template #default="{ row }"><GadRefLabel kind="person" :value="row.inspectorId" /></template></el-table-column>
          <el-table-column label="操作" align="center" width="90" fixed="right" class-name="small-padding fixed-width">
            <template #default="scope">
              <el-button link type="primary" icon="View" @click="handleRecordDetail(scope.row)" v-hasPermi="['eam:inspectionRecord:query']">详情</el-button>
            </template>
          </el-table-column>
        </el-table>

        <pagination
          v-show="recordTotal > 0"
          :total="recordTotal"
          v-model:page="recordQuery.pageNum"
          v-model:limit="recordQuery.pageSize"
          @pagination="getRecordList"
        />
      </el-tab-pane>
    </el-tabs>

    <TemplateDialog ref="templateDialogRef" @success="getTemplateList" />
    <InspectionExecuteDrawer ref="executeDrawerRef" @success="handleRecordRefresh" />

    <!-- 检查项新增/编辑 -->
    <el-dialog v-model="itemDialogVisible" :title="isItemEdit ? '编辑点检项目' : '新增点检项目'" width="640px" append-to-body>
      <el-form ref="itemFormRef" :model="itemForm" :rules="itemRules" v-loading="itemLoadingDetail" label-width="96px">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="项目编码" prop="itemCode">
              <el-input v-model="itemForm.itemCode" placeholder="如 ITEM-TEMP-01" maxlength="64" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="项目名称" prop="itemName">
              <el-input v-model="itemForm.itemName" placeholder="如：主轴温度" maxlength="128" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="项目分类">
              <el-select v-model="itemForm.itemCategory" placeholder="请选择" clearable style="width: 100%">
                <el-option v-for="item in itemCategoryOptions" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="检查方式" prop="checkMethod">
              <el-select v-model="itemForm.checkMethod" style="width: 100%">
                <el-option v-for="item in checkMethodOptions" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="标准值">
              <el-input v-model="itemForm.standardValue" placeholder="合格判定描述，如 ≤75" maxlength="255" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="单位">
              <el-input v-model="itemForm.unit" placeholder="如 ℃ / V / %" maxlength="32" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="数值下限">
              <el-input-number v-model="itemForm.minValue" :precision="2" :controls="false" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="数值上限">
              <el-input-number v-model="itemForm.maxValue" :precision="2" :controls="false" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="默认必检">
              <el-switch v-model="itemForm.requiredFlag" :active-value="1" :inactive-value="0" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="状态">
              <el-radio-group v-model="itemForm.status">
                <el-radio :value="1">启用</el-radio>
                <el-radio :value="0">停用</el-radio>
              </el-radio-group>
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
      <template #footer>
        <el-button @click="itemDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="itemSubmitting" @click="submitItemForm">保存</el-button>
      </template>
    </el-dialog>

    <!-- 点检记录详情 -->
    <el-dialog v-model="detailVisible" title="点检记录详情" width="780px" append-to-body>
      <div v-loading="detailLoading">
        <el-descriptions :column="2" border size="small">
          <el-descriptions-item label="点检单号">{{ detail.record?.inspectionNo || '-' }}</el-descriptions-item>
          <el-descriptions-item label="点检结论">
            <el-tag :type="resultTagType(detail.record?.inspectionResult)" size="small">{{ resultLabel(detail.record?.inspectionResult) }}</el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="设备编码">{{ detail.record?.equipCode || '-' }}</el-descriptions-item>
          <el-descriptions-item label="设备名称">{{ detail.record?.equipName || '-' }}</el-descriptions-item>
          <el-descriptions-item label="业务类型">{{ businessTypeLabel(detail.record?.businessType) }}</el-descriptions-item>
          <el-descriptions-item label="点检时间">{{ detail.record?.inspectionDate || '-' }}</el-descriptions-item>
          <el-descriptions-item label="点检人"><GadRefLabel kind="person" :value="detail.record?.inspectorId" /></el-descriptions-item>
          <el-descriptions-item label="异常项数">{{ detail.record?.abnormalCount ?? 0 }}</el-descriptions-item>
        </el-descriptions>

        <div class="section-title">检查项结论</div>
        <el-table :data="detail.details || []" border size="small">
          <el-table-column label="项目编码" prop="itemCode" width="130" />
          <el-table-column label="检查项" prop="itemName" min-width="150" show-overflow-tooltip />
          <el-table-column label="检查方式" prop="checkMethod" width="100" align="center" />
          <el-table-column label="标准值" prop="standardValue" min-width="110" show-overflow-tooltip />
          <el-table-column label="实测值" prop="actualValue" width="100" align="center" />
          <el-table-column label="结论" width="80" align="center">
            <template #default="scope">
              <el-tag :type="rowResultTagType(scope.row.result)" size="small">{{ rowResultLabel(scope.row.result) }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="异常描述" prop="abnormalDescription" min-width="180" show-overflow-tooltip />
        </el-table>
      </div>
      <template #footer>
        <el-button @click="detailVisible = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.section-title {
  margin: 18px 0 8px;
  font-weight: 600;
  font-size: 14px;
  padding-left: 8px;
  border-left: 3px solid #409eff;
}
.muted {
  color: #c0c4cc;
}
</style>
