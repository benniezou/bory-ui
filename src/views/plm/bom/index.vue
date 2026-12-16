<script setup lang="ts" name="MaterialBom">
/**
 * BOM 版本台账列表页
 *
 * - 一行代表一个 BOM 版本；同一成品可存在多个版本，仅一个「已发布 + 默认生效」
 * - 新增即草稿（单号由编码中心发号）；草稿可改、可删、可发布，非草稿仅可复制升版
 * - 分析按成品计算（已发布默认版本），与当前行的版本状态无关
 * - 删除与复制升版收在明细抽屉内，列表只保留高频动作
 */
import type { MaterialBom, MaterialBomQueryParams } from '@/types/api/plm/bom/bom'
import type { MaterialOption } from '@/types/api/plm/material/info'
import { listBom, publishBom } from '@/api/plm/bom/bom'
import { dictLabel, dictTagType, formatQty, loadMaterialOptions, yesNoLabel } from '../common/shared'
import BomFormDialog from './BomFormDialog.vue'
import BomDetailDrawer from './BomDetailDrawer.vue'
import BomAnalysisDrawer from './BomAnalysisDrawer.vue'
import BomEcnDrawer from './BomEcnDrawer.vue'
import BomWhereUsedDrawer from './BomWhereUsedDrawer.vue'

const { proxy } = getCurrentInstance()

/** 列表与筛选共用字典 */
const { erp_bom_type, erp_bom_status } = useDict('erp_bom_type', 'erp_bom_status')

/* ========== 列表数据 ========== */
const list = ref<MaterialBom[]>([])
const loading = ref(false)
const showSearch = ref(true)
const total = ref(0)
const materialOptions = ref<MaterialOption[]>([])

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  bomNo: undefined,
  parentMaterialId: undefined,
  bomType: undefined,
  bomStatus: undefined,
} as MaterialBomQueryParams)

const formDialogRef = ref()
const detailDrawerRef = ref()
const analysisDrawerRef = ref()
const ecnDrawerRef = ref()
const whereUsedDrawerRef = ref()

/** 查询列表（后端按创建时间倒序） */
function getList() {
  loading.value = true
  listBom(query)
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

/** 成品料号下拉数据（模块级缓存，仅正常状态物料） */
function initMaterialOptions() {
  loadMaterialOptions().then((options) => {
    materialOptions.value = options
  })
}

/* ========== 行操作 ========== */
function handleAdd() {
  formDialogRef.value.open()
}

function handleUpdate(row: MaterialBom) {
  formDialogRef.value.open(row)
}

function handleDetail(row: MaterialBom) {
  detailDrawerRef.value.open(row.id)
}

/** 成品展示名：料号 + 品名 */
function parentMaterialLabel(row: MaterialBom): string {
  return [row.parentMaterialCode, row.parentMaterialName].filter(Boolean).join(' ')
}

function handleAnalysis(row: MaterialBom) {
  analysisDrawerRef.value.open(row.parentMaterialId, parentMaterialLabel(row))
}

/** 成品料号点击：反查该物料被哪些 BOM 引用 */
function handleWhereUsed(row: MaterialBom) {
  whereUsedDrawerRef.value.open(row.parentMaterialId, parentMaterialLabel(row))
}

/** 反查行「查看结构」：打开该行成品的结构分析 */
function handleWhereUsedAnalyze(materialId: string) {
  analysisDrawerRef.value.open(materialId)
}

function handleEcn(row: MaterialBom) {
  ecnDrawerRef.value.open(row.parentMaterialId)
}

/** 列表快捷发布（草稿）：与明细抽屉内发布同一接口，发布在成品物料行锁内完成 */
function handlePublish(row: MaterialBom) {
  proxy.$modal
    .confirm(`是否确认发布BOM「${row.bomNo}」？发布后同一成品同类型的旧默认版本将自动归档，且不可撤销。`)
    .then(() => {
      return publishBom(row.id!)
    })
    .then(() => {
      proxy.$modal.msgSuccess('发布成功，当前版本已设为默认生效版本')
      getList()
    })
    .catch(() => {})
}

initMaterialOptions()
getList()
</script>

<template>
  <div class="app-container">
    <!-- ==================== 查询条件 ==================== -->
    <el-form :model="query" ref="queryRef" :inline="true" v-show="showSearch" label-width="90px">
      <el-form-item label="BOM单号" prop="bomNo">
        <el-input v-model="query.bomNo" placeholder="请输入BOM单号" clearable style="width: 180px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="成品料号" prop="parentMaterialId">
        <el-select
          v-model="query.parentMaterialId"
          placeholder="编码/名称搜索"
          filterable
          clearable
          style="width: 230px"
        >
          <el-option
            v-for="item in materialOptions"
            :key="item.id"
            :label="[item.materialCode, item.materialName].filter(Boolean).join(' ')"
            :value="item.id"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="BOM类型" prop="bomType">
        <el-select v-model="query.bomType" placeholder="BOM类型" clearable style="width: 130px">
          <el-option v-for="item in erp_bom_type" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="BOM状态" prop="bomStatus">
        <el-select v-model="query.bomStatus" placeholder="BOM状态" clearable style="width: 130px">
          <el-option v-for="item in erp_bom_status" :key="item.value" :label="item.label" :value="item.value" />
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
        <el-button type="primary" plain icon="Plus" @click="handleAdd" v-hasPermi="['material:bom:add']">新增BOM</el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList"></right-toolbar>
    </el-row>

    <!-- ==================== 列表 ==================== -->
    <el-table v-loading="loading" :data="list" @row-dblclick="handleDetail">
      <el-table-column label="BOM单号" align="center" prop="bomNo" width="170" />
      <el-table-column label="成品料号" align="left" min-width="150" :show-overflow-tooltip="true">
        <template #default="scope">
          <el-button
            v-if="scope.row.parentMaterialCode"
            link
            type="primary"
            @click="handleWhereUsed(scope.row)"
            v-hasPermi="['material:bom:query']"
          >
            {{ scope.row.parentMaterialCode }}
          </el-button>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column label="成品名称" align="left" min-width="170" :show-overflow-tooltip="true">
        <template #default="scope">{{ scope.row.parentMaterialName || '-' }}</template>
      </el-table-column>
      <el-table-column label="成品规格" align="left" min-width="150" :show-overflow-tooltip="true">
        <template #default="scope">{{ scope.row.parentSpecModel || '-' }}</template>
      </el-table-column>
      <el-table-column label="BOM类型" align="center" width="110">
        <template #default="scope">
          <el-tag v-if="scope.row.bomType" :type="dictTagType(erp_bom_type, scope.row.bomType)" effect="plain">
            {{ dictLabel(erp_bom_type, scope.row.bomType) }}
          </el-tag>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column label="版本号" align="center" prop="bomVersion" width="100">
        <template #default="scope">{{ scope.row.bomVersion || '-' }}</template>
      </el-table-column>
      <el-table-column label="基准数量" align="center" width="100">
        <template #default="scope">{{ formatQty(scope.row.baseQty) }}</template>
      </el-table-column>
      <el-table-column label="BOM状态" align="center" width="110">
        <template #default="scope">
          <el-tag v-if="scope.row.bomStatus" :type="dictTagType(erp_bom_status, scope.row.bomStatus)" effect="plain">
            {{ dictLabel(erp_bom_status, scope.row.bomStatus) }}
          </el-tag>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column label="默认生效" align="center" width="100">
        <template #default="scope">
          <el-tag :type="scope.row.isDefault === '1' ? 'success' : 'info'" effect="plain">
            {{ yesNoLabel(scope.row.isDefault) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="生效时间" align="center" prop="effectiveTime" width="170">
        <template #default="scope">{{ scope.row.effectiveTime || '-' }}</template>
      </el-table-column>
      <el-table-column label="操作" align="center" width="300" fixed="right" class-name="small-padding fixed-width">
        <template #default="scope">
          <el-button link type="primary" icon="View" @click="handleDetail(scope.row)" v-hasPermi="['material:bom:query']">明细</el-button>
          <el-button
            v-if="scope.row.bomStatus === '0'"
            link
            type="primary"
            icon="Edit"
            @click="handleUpdate(scope.row)"
            v-hasPermi="['material:bom:edit']"
          >
            编辑
          </el-button>
          <el-button
            v-if="scope.row.bomStatus === '0'"
            link
            type="success"
            icon="CircleCheck"
            @click="handlePublish(scope.row)"
            v-hasPermi="['material:bom:edit']"
          >
            发布
          </el-button>
          <el-button link type="primary" icon="Share" @click="handleAnalysis(scope.row)" v-hasPermi="['material:bom:query']">分析</el-button>
          <el-button link type="warning" icon="Document" @click="handleEcn(scope.row)" v-hasPermi="['material:bom:query']">ECN</el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination v-show="total > 0" :total="total" v-model:page="query.pageNum" v-model:limit="query.pageSize" @pagination="getList" />

    <!-- ==================== 新增/修改草稿 ==================== -->
    <BomFormDialog ref="formDialogRef" @success="getList" />

    <!-- ==================== 明细抽屉（含编辑明细/发布/删除/升版） ==================== -->
    <BomDetailDrawer ref="detailDrawerRef" @refresh="getList" @analyze="handleWhereUsedAnalyze" />

    <!-- ==================== 结构分析抽屉 ==================== -->
    <BomAnalysisDrawer ref="analysisDrawerRef" />

    <!-- ==================== 物料引用反查抽屉 ==================== -->
    <BomWhereUsedDrawer ref="whereUsedDrawerRef" @analyze="handleWhereUsedAnalyze" />

    <!-- ==================== ECN 变更历史抽屉 ==================== -->
    <BomEcnDrawer ref="ecnDrawerRef" />
  </div>
</template>
