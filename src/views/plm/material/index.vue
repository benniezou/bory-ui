<script setup lang="ts" name="MaterialInfo">
/**
 * 物料档案列表页
 *
 * - 默认展示主档核心字段（编码/名称/规格/属性/基本单位/批次/序列号/状态）
 * - 物料编码由编码中心发号，列表只读；修改弹窗内编码同样不可编辑
 * - 停用/启用走 changeStatus 接口，淘汰状态在编辑弹窗中维护
 * - 删除受后端引用校验保护：被 BOM 作为成品料号/子件/替代料引用时会被拒绝并返回明确提示
 * - 物料编码可点击反查该物料被哪些 BOM 引用（where-used），权限沿用 material:bom:query
 * - 新增/修改复用 MaterialFormDialog，详情复用 MaterialDetailDrawer
 */
import type { Material, MaterialCategoryOption, MaterialQueryParams } from '@/types/api/plm/material/info'
import { changeMaterialStatus, delMaterial, listMaterial } from '@/api/plm/material/info'
import { download } from '@/utils/request'
import { checkPermi } from '@/utils/permission'
import { categoryLabelById, dictLabel, dictTagType, loadMaterialCategoryOptions, yesNoLabel } from '../common/shared'
import MaterialFormDialog from './MaterialFormDialog.vue'
import MaterialDetailDrawer from './MaterialDetailDrawer.vue'
import MaterialDrawingDialog from './MaterialDrawingDialog.vue'
import BomWhereUsedDrawer from '../bom/BomWhereUsedDrawer.vue'
import BomAnalysisDrawer from '../bom/BomAnalysisDrawer.vue'

const { proxy } = getCurrentInstance()

/** 查询下拉与列表标签共用的字典 */
const { erp_material_type, erp_material_status } = useDict('erp_material_type', 'erp_material_status')

/** 材料类别下拉（字典 erp_material_category，value = dict_code） */
const categoryOptions = ref<MaterialCategoryOption[]>([])
loadMaterialCategoryOptions().then((options) => (categoryOptions.value = options))

/* ========== 列表数据 ========== */
const list = ref<Material[]>([])
const loading = ref(false)
const showSearch = ref(true)
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  materialCode: undefined,
  materialName: undefined,
  specModel: undefined,
  materialType: undefined,
  status: undefined,
  categoryId: undefined,
} as MaterialQueryParams)

const formDialogRef = ref()
const detailDrawerRef = ref()
const drawingDialogRef = ref()
const whereUsedDrawerRef = ref()
const analysisDrawerRef = ref()

/** 是否具备 BOM 查询权限：无权限时料号只做纯文本展示 */
const canQueryBom = computed(() => checkPermi(['material:bom:query']))

/** 查询列表 */
function getList() {
  loading.value = true
  listMaterial(query)
    .then((res) => {
      list.value = res.rows
      total.value = res.total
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
  proxy.resetForm('queryRef')
  handleQuery()
}

/* ========== 行操作 ========== */
function handleAdd() {
  formDialogRef.value.open()
}

function handleUpdate(row: Material) {
  formDialogRef.value.open(row)
}

function handleDetail(row: Material) {
  detailDrawerRef.value.open(row.id)
}

/** 图纸管理：上传/查看版本/下载/作废 */
function handleDrawing(row: Material) {
  drawingDialogRef.value.open(row)
}

/** 物料展示名：编码 + 名称 */
function materialLabel(row: Material): string {
  return [row.materialCode, row.materialName].filter(Boolean).join(' ')
}

/** 物料编码点击 / 「引用反查」：查该物料被哪些 BOM 明细引用 */
function handleWhereUsed(row: Material) {
  if (!row.id) return
  whereUsedDrawerRef.value.open(row.id, materialLabel(row))
}

/** 反查行「查看结构」：打开该行成品物料的结构分析 */
function handleWhereUsedAnalyze(materialId: string) {
  analysisDrawerRef.value.open(materialId)
}

/** 停用/启用：正常 ↔ 停用，淘汰状态需在编辑弹窗中调整 */
function handleToggleStatus(row: Material) {
  const targetStatus = row.status === '0' ? '1' : '0'
  const actionText = targetStatus === '1' ? '停用' : '启用'
  proxy.$modal
    .confirm(`是否确认${actionText}物料「${row.materialName}」？`)
    .then(() => {
      return changeMaterialStatus(row.id!, targetStatus)
    })
    .then(() => {
      proxy.$modal.msgSuccess(`${actionText}成功`)
      getList()
    })
    .catch(() => {})
}

function handleDelete(row: Material) {
  proxy.$modal
    .confirm(`是否确认删除物料「${row.materialName}」？被 BOM 引用的物料不允许删除。`)
    .then(() => {
      return delMaterial(row.id!)
    })
    .then(() => {
      proxy.$modal.msgSuccess('删除成功')
      getList()
    })
    .catch(() => {})
}

function handleExport() {
  download('material/info/export', { ...query }, `material_${Date.now()}.xlsx`)
}

getList()
</script>

<template>
  <div class="app-container">
    <!-- ==================== 查询条件 ==================== -->
    <el-form :model="query" ref="queryRef" :inline="true" v-show="showSearch" label-width="80px">
      <el-form-item label="物料编码" prop="materialCode">
        <el-input v-model="query.materialCode" placeholder="请输入物料编码" clearable style="width: 170px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="物料名称" prop="materialName">
        <el-input v-model="query.materialName" placeholder="请输入物料名称" clearable style="width: 180px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="规格型号" prop="specModel">
        <el-input v-model="query.specModel" placeholder="请输入规格型号" clearable style="width: 170px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="物料属性" prop="materialType">
        <el-select v-model="query.materialType" placeholder="物料属性" clearable style="width: 130px">
          <el-option v-for="item in erp_material_type" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="物料状态" prop="status">
        <el-select v-model="query.status" placeholder="物料状态" clearable style="width: 120px">
          <el-option v-for="item in erp_material_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="材料类别" prop="categoryId">
        <el-select v-model="query.categoryId" placeholder="材料类别" clearable filterable style="width: 160px">
          <el-option v-for="item in categoryOptions" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <!-- ==================== 工具栏 ==================== -->
    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Plus" @click="handleAdd" v-hasPermi="['material:info:add']">新增</el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button type="warning" plain icon="Download" @click="handleExport" v-hasPermi="['material:info:export']">导出</el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList"></right-toolbar>
    </el-row>

    <!-- ==================== 列表 ==================== -->
    <el-table v-loading="loading" :data="list" @row-dblclick="handleDetail">
      <el-table-column label="物料编码" align="left" width="170" :show-overflow-tooltip="true">
        <template #default="scope">
          <el-button
            v-if="canQueryBom && scope.row.materialCode"
            link
            type="primary"
            @click="handleWhereUsed(scope.row)"
          >
            {{ scope.row.materialCode }}
          </el-button>
          <span v-else>{{ scope.row.materialCode || '-' }}</span>
        </template>
      </el-table-column>
      <el-table-column label="物料名称" align="left" prop="materialName" min-width="190" :show-overflow-tooltip="true" />
      <el-table-column label="规格型号" align="left" prop="specModel" min-width="160" :show-overflow-tooltip="true">
        <template #default="scope">{{ scope.row.specModel || '-' }}</template>
      </el-table-column>
      <el-table-column label="物料属性" align="center" width="110">
        <template #default="scope">
          <el-tag v-if="scope.row.materialType" :type="dictTagType(erp_material_type, scope.row.materialType)" effect="plain">
            {{ dictLabel(erp_material_type, scope.row.materialType) }}
          </el-tag>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column label="材料类别" align="center" width="130" :show-overflow-tooltip="true">
        <template #default="scope">{{ categoryLabelById(scope.row.categoryId, categoryOptions) }}</template>
      </el-table-column>
      <el-table-column label="基本单位" align="center" width="100">
        <template #default="scope">{{ scope.row.baseUnitName || '-' }}</template>
      </el-table-column>
      <el-table-column label="批次管理" align="center" width="90">
        <template #default="scope">{{ yesNoLabel(scope.row.isBatch) }}</template>
      </el-table-column>
      <el-table-column label="序列号" align="center" width="90">
        <template #default="scope">{{ yesNoLabel(scope.row.isSerial) }}</template>
      </el-table-column>
      <el-table-column label="物料状态" align="center" width="100">
        <template #default="scope">
          <el-tag v-if="scope.row.status" :type="dictTagType(erp_material_status, scope.row.status)" effect="plain">
            {{ dictLabel(erp_material_status, scope.row.status) }}
          </el-tag>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column label="操作" align="center" width="440" fixed="right" class-name="small-padding fixed-width">
        <template #default="scope">
          <el-button link type="primary" icon="View" @click="handleDetail(scope.row)" v-hasPermi="['material:info:query']">详情</el-button>
          <el-button link type="primary" icon="Document" @click="handleDrawing(scope.row)" v-hasPermi="['material:drawing:list']">图纸</el-button>
          <el-button
            link
            type="primary"
            icon="Share"
            @click="handleWhereUsed(scope.row)"
            v-hasPermi="['material:bom:query']"
          >
            引用反查
          </el-button>
          <el-button link type="primary" icon="Edit" @click="handleUpdate(scope.row)" v-hasPermi="['material:info:edit']">修改</el-button>
          <el-button
            link
            type="primary"
            :icon="scope.row.status === '0' ? 'Remove' : 'Select'"
            @click="handleToggleStatus(scope.row)"
            v-hasPermi="['material:info:edit']"
          >
            {{ scope.row.status === '0' ? '停用' : '启用' }}
          </el-button>
          <el-button link type="danger" icon="Delete" @click="handleDelete(scope.row)" v-hasPermi="['material:info:remove']">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination v-show="total > 0" :total="total" v-model:page="query.pageNum" v-model:limit="query.pageSize" @pagination="getList" />

    <!-- ==================== 新增/修改对话框 ==================== -->
    <MaterialFormDialog ref="formDialogRef" @success="getList" />

    <!-- ==================== 详情抽屉 ==================== -->
    <MaterialDetailDrawer ref="detailDrawerRef" @drawing="handleDrawing" />

    <!-- ==================== 图纸管理（上传/版本/下载） ==================== -->
    <MaterialDrawingDialog ref="drawingDialogRef" />

    <!-- ==================== BOM 引用反查（物料视角） ==================== -->
    <BomWhereUsedDrawer ref="whereUsedDrawerRef" @analyze="handleWhereUsedAnalyze" />
    <BomAnalysisDrawer ref="analysisDrawerRef" />
  </div>
</template>
