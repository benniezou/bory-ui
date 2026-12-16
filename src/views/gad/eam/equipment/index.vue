<template>
  <div class="app-container">
    <!-- 检索栏 -->
    <el-form ref="queryRef" :model="queryParams" :inline="true" v-show="showSearch" label-width="68px">
      <el-form-item label="设备编号" prop="equipCode">
        <el-input v-model="queryParams.equipCode" placeholder="请输入设备编号" clearable style="width: 170px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="资产编号" prop="assetCode">
        <el-input v-model="queryParams.assetCode" placeholder="请输入资产编号" clearable style="width: 170px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="设备名称" prop="assetName">
        <el-input v-model="queryParams.assetName" placeholder="请输入设备名称" clearable style="width: 170px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="设备分类" prop="categoryId">
        <el-tree-select
          v-model="queryParams.categoryId"
          :data="bCategoryTree"
          :props="{ label: 'categoryName', children: 'children' }"
          node-key="id"
          value-key="id"
          check-strictly
          clearable
          filterable
          placeholder="全部分类"
          style="width: 180px"
        />
      </el-form-item>
      <el-form-item label="所属车间" prop="workshop">
        <el-input v-model="queryParams.workshop" placeholder="请输入车间" clearable style="width: 150px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="运行状态" prop="status">
        <el-select v-model="queryParams.status" placeholder="全部状态" clearable style="width: 130px">
          <el-option v-for="d in erp_eam_equipment_status" :key="d.value" :label="d.label" :value="d.value" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <!-- 操作工具条 -->
    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Plus" v-hasPermi="['eam:equipment:import']" @click="handleImport">引入设备</el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button type="success" plain icon="Edit" :disabled="single" v-hasPermi="['eam:equipment:edit']" @click="handleUpdate()">修改</el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button type="danger" plain icon="Delete" :disabled="multiple" v-hasPermi="['eam:equipment:remove']" @click="handleDelete()">删除</el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button type="warning" plain icon="Download" v-hasPermi="['eam:equipment:export']" @click="handleExport">导出</el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList" />
    </el-row>

    <!-- 设备列表 -->
    <el-table v-loading="loading" :data="equipmentList" @selection-change="handleSelectionChange">
      <el-table-column type="selection" width="45" align="center" />
      <el-table-column prop="equipCode" label="设备编号" width="150">
        <template #default="{ row }"><span class="mono-text">{{ row.equipCode }}</span></template>
      </el-table-column>
      <el-table-column prop="assetCode" label="资产编号" width="140" show-overflow-tooltip>
        <template #default="{ row }"><span class="mono-text">{{ row.assetCode }}</span></template>
      </el-table-column>
      <el-table-column prop="assetName" label="设备名称" min-width="170" show-overflow-tooltip />
      <el-table-column prop="categoryName" label="设备分类" width="150" show-overflow-tooltip />
      <el-table-column prop="modelSpec" label="规格型号" width="130" show-overflow-tooltip />
      <el-table-column prop="workshop" label="所属车间" width="120" show-overflow-tooltip />
      <el-table-column prop="lineName" label="产线工位" width="110" show-overflow-tooltip />
      <el-table-column prop="responsiblePerson" label="责任人" width="90" align="center" />
      <el-table-column label="运行状态" width="100" align="center">
        <template #default="{ row }">
          <el-tag size="small" :type="statusTagType(row.status) as any">{{ statusLabel(row.status) }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="200" fixed="right" align="center" class-name="small-padding fixed-width">
        <template #default="{ row }">
          <el-button link type="primary" icon="View" v-hasPermi="['eam:equipment:query']" @click="handleDetail(row)">详情</el-button>
          <el-button link type="primary" icon="Edit" v-hasPermi="['eam:equipment:edit']" @click="handleUpdate(row)">修改</el-button>
          <el-button link type="danger" icon="Delete" v-hasPermi="['eam:equipment:remove']" @click="handleDelete(row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination
      v-show="total > 0"
      :total="total"
      v-model:page="queryParams.pageNum"
      v-model:limit="queryParams.pageSize"
      @pagination="getList"
    />

    <!-- 修改弹窗：资产来源字段只读，仅运营字段可编辑；设备状态由业务联动不可手改 -->
    <el-dialog v-model="editVisible" title="修改设备档案" width="660px" append-to-body>
      <el-form :model="editForm" label-width="100px" size="small">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="设备编号"><el-input :model-value="editForm.equipCode" disabled /></el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="资产编号"><el-input :model-value="editForm.assetCode" disabled /></el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="设备名称"><el-input :model-value="editForm.assetName" disabled /></el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="设备分类"><el-input :model-value="editForm.categoryName" disabled /></el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="规格型号"><el-input :model-value="editForm.modelSpec" disabled /></el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="制造厂商"><el-input :model-value="editForm.manufacturer" disabled /></el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="出厂序列号"><el-input :model-value="editForm.serialNo" disabled /></el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="计量单位"><el-input :model-value="editForm.unit" disabled /></el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="启用日期"><el-input :model-value="editForm.enableDate" disabled /></el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="资产原值"><el-input-number :model-value="editForm.assetValue" disabled :controls="false" style="width: 100%" /></el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="运行状态"><el-input :model-value="statusLabel(editForm.status)" disabled /></el-form-item>
          </el-col>
          <!-- 只读字段共 11 项，补空档让下方三个可编辑字段各占整行 -->
          <el-col :span="12" />
          <el-col :span="12">
            <el-form-item label="所属车间"><el-input v-model="editForm.workshop" placeholder="请输入车间" maxlength="64" /></el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="产线工位"><el-input v-model="editForm.lineName" placeholder="请输入产线工位" maxlength="64" /></el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="责任人"><el-input v-model="editForm.responsiblePerson" placeholder="请输入责任人" maxlength="64" /></el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="备注说明"><el-input v-model="editForm.remark" type="textarea" :rows="3" maxlength="500" /></el-form-item>
          </el-col>
        </el-row>
      </el-form>
      <template #footer>
        <div class="dialog-footer">
          <el-button v-hasPermi="['eam:equipment:sync']" :loading="syncing" @click="handleSyncAsset">同步资产快照</el-button>
          <span class="footer-spacer" />
          <el-button @click="editVisible = false">取 消</el-button>
          <el-button type="primary" :loading="editSubmitting" @click="submitEdit">确 定</el-button>
        </div>
      </template>
    </el-dialog>

    <asset-import-dialog v-model="importVisible" :category-tree="bCategoryTree" @imported="getList" />
    <equipment-detail-drawer ref="detailDrawerRef" />
  </div>
</template>

<script setup name="EamEquipmentArchive" lang="ts">
import { ref, reactive, computed, onMounted, getCurrentInstance } from 'vue'
import type { FormInstance } from 'element-plus'
import {
  listEquipment,
  getEquipment,
  updateEquipment,
  delEquipment,
  syncAsset
} from '@/api/gad/eam/equipment/equipment'
import type { Equipment, EquipmentQuery } from '@/types/api/gad/eam/equipment/equipment'
import { getCategoryTree } from '@/api/gad/asset/base/category'
import type { AssetCategoryNode } from '@/types/api/gad/asset/base/category'
import AssetImportDialog from './components/AssetImportDialog.vue'
import EquipmentDetailDrawer from './components/EquipmentDetailDrawer.vue'

const { proxy } = getCurrentInstance() as any
const { erp_eam_equipment_status } = useDict('erp_eam_equipment_status')

/** 字典未加载时的兜底展示 */
const STATUS_FALLBACK: Record<string, { label: string; type: string }> = {
  RUNNING: { label: '正常运行', type: 'success' },
  STANDBY: { label: '待机停用', type: 'info' },
  REPAIRING: { label: '故障维修', type: 'warning' },
  MAINTENANCE: { label: '计划保养', type: 'primary' },
  SCRAPPED: { label: '已报废', type: 'danger' }
}

const loading = ref(false)
const showSearch = ref(true)
const equipmentList = ref<Equipment[]>([])
const total = ref(0)
const ids = ref<string[]>([])
const single = ref(true)
const multiple = ref(true)
const queryRef = ref<FormInstance>()
const detailDrawerRef = ref<InstanceType<typeof EquipmentDetailDrawer>>()

const queryParams = reactive<EquipmentQuery>({
  pageNum: 1,
  pageSize: 10,
  equipCode: '',
  assetCode: '',
  assetName: '',
  categoryId: undefined,
  workshop: '',
  status: ''
})

const categoryTree = ref<AssetCategoryNode[]>([])
/** 设备只能从 B 设备门类引入：分类树仅保留 B 根节点子树 */
const bCategoryTree = computed<AssetCategoryNode[]>(() =>
  categoryTree.value.filter((n: AssetCategoryNode) =>
    n.categoryLevel === 1 ? (n.categoryCode?.startsWith('B') ?? false) : true
  )
)

function dictItem(value?: string) {
  return (erp_eam_equipment_status.value || []).find((d: any) => d.value === value)
}
function statusLabel(value?: string) {
  return dictItem(value)?.label || STATUS_FALLBACK[value || '']?.label || value || '-'
}
function statusTagType(value?: string) {
  return dictItem(value)?.elTagType || STATUS_FALLBACK[value || '']?.type || 'info'
}

function getList() {
  loading.value = true
  listEquipment(queryParams)
    .then((res) => {
      equipmentList.value = res.rows ?? []
      total.value = res.total ?? 0
    })
    .finally(() => {
      loading.value = false
    })
}

async function loadCategoryTree() {
  try {
    const res = await getCategoryTree({ status: 1 })
    categoryTree.value = res.data ?? []
  } catch {
    // 分类树接口守卫 asset:category:list / asset:info:list，缺权限时提示而非静默
    categoryTree.value = []
    proxy.$modal.msgWarning('资产分类数据不可用，请确认已授予资产分类查询权限')
  }
}

function handleQuery() {
  queryParams.pageNum = 1
  getList()
}

function resetQuery() {
  queryRef.value?.resetFields()
  handleQuery()
}

function handleSelectionChange(selection: Equipment[]) {
  ids.value = selection.map((item) => item.id as string)
  single.value = selection.length !== 1
  multiple.value = !selection.length
}

// ---------- 引入 ----------
const importVisible = ref(false)
function handleImport() {
  importVisible.value = true
}

// ---------- 修改 ----------
const editVisible = ref(false)
const editSubmitting = ref(false)
const syncing = ref(false)
const editForm = reactive<Partial<Equipment>>({})

function handleUpdate(row?: Equipment) {
  const target = row ?? equipmentList.value.find((r: Equipment) => r.id === ids.value[0])
  if (!target) return
  Object.keys(editForm).forEach((key) => delete (editForm as any)[key])
  Object.assign(editForm, target)
  editVisible.value = true
}

async function submitEdit() {
  if (!editForm.id) return
  editSubmitting.value = true
  try {
    // 后端只落运营字段；version 为乐观锁版本，必须随行回传
    await updateEquipment({ ...editForm })
    proxy.$modal.msgSuccess('修改成功')
    editVisible.value = false
    getList()
  } catch {
    // 后端错误（版本冲突等）由请求拦截器统一提示
  } finally {
    editSubmitting.value = false
  }
}

async function handleSyncAsset() {
  if (!editForm.id) return
  syncing.value = true
  try {
    const res = await syncAsset(editForm.id)
    proxy.$modal.msgSuccess(res.msg || '同步成功')
    // 回读详情只回填资产来源字段与版本；运营字段保留用户未保存的输入
    const detail = await getEquipment(editForm.id)
    const eq = (detail.data as any)?.equipment
    if (eq) {
      ;[
        'equipCode',
        'assetCode',
        'assetName',
        'categoryId',
        'categoryCode',
        'categoryName',
        'modelSpec',
        'manufacturer',
        'serialNo',
        'unit',
        'enableDate',
        'assetValue',
        'version'
      ].forEach((key) => ((editForm as any)[key] = eq[key]))
    }
    getList()
  } catch {
    // 拦截器已提示
  } finally {
    syncing.value = false
  }
}

// ---------- 删除 ----------
function handleDelete(row?: Equipment) {
  const targetIds = row?.id ? [row.id] : ids.value
  if (!targetIds.length) return
  proxy.$modal
    .confirm(`是否确认删除选中的 ${targetIds.length} 台设备档案？存在未完结业务时后端会拒绝。`)
    .then(() => delEquipment(targetIds))
    .then(() => {
      getList()
      proxy.$modal.msgSuccess('删除成功')
    })
    .catch(() => {})
}

// ---------- 详情 ----------
function handleDetail(row: Equipment) {
  if (row.id) detailDrawerRef.value?.open(row.id)
}

// ---------- 导出 ----------
function handleExport() {
  proxy.download('eam/equipment/export', { ...queryParams }, `设备档案_${Date.now()}.xlsx`)
}

onMounted(() => {
  getList()
  loadCategoryTree()
})
</script>

<style scoped>
.mb8 {
  margin-bottom: 8px;
}

.mono-text {
  font-family: Consolas, monospace;
  font-weight: 600;
  color: #1f5ca8;
}

.dialog-footer {
  display: flex;
  align-items: center;
}

.footer-spacer {
  flex: 1;
}
</style>
