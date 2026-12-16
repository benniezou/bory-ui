<script setup lang="ts" name="BomWhereUsedDrawer">
/**
 * 物料引用反查抽屉（where-used，只读）
 *
 * - 一行代表「某条 BOM 明细引用了目标物料」，随行带出 BOM 版本与成品物料信息
 * - 权限沿用 material:bom:query；行内「查看结构」由父组件接管，打开该成品的结构分析
 * - 入口：列表成品料号、明细子件料号、结构分析树/毛需求的料号点击
 */
import type { BomWhereUsedRow } from '@/types/api/plm/bom/bom'
import { listBomWhereUsed } from '@/api/plm/bom/bom'
import { dictLabel, dictTagType, formatQty, yesNoLabel } from '../common/shared'

const emit = defineEmits<{ analyze: [materialId: string] }>()
const { proxy } = getCurrentInstance()

const { erp_bom_type, erp_bom_status } = useDict('erp_bom_type', 'erp_bom_status')

const visible = ref(false)
const loading = ref(false)
const materialId = ref('')
const materialLabel = ref('')
const rows = ref<BomWhereUsedRow[]>([])

/** 打开抽屉（被反查物料ID + 展示名） */
function open(id?: string | number, label?: string) {
  if (!id) {
    proxy.$modal.msgWarning('缺少被反查的物料ID')
    return
  }
  materialId.value = String(id)
  materialLabel.value = label || `ID:${id}`
  rows.value = []
  visible.value = true
  loadList()
}

/** 查询全部引用行（后端按成品料号 -> BOM单号 -> 行号排序） */
function loadList() {
  loading.value = true
  listBomWhereUsed({ materialId: materialId.value })
    .then((res) => {
      rows.value = res.data || []
    })
    .finally(() => {
      loading.value = false
    })
}

/** 查看结构：关闭反查，交给父组件打开该行成品的结构分析 */
function handleAnalyze(row: BomWhereUsedRow) {
  if (!row.parentMaterialId) return
  visible.value = false
  emit('analyze', String(row.parentMaterialId))
}

defineExpose({ open })
</script>

<template>
  <el-drawer
    v-model="visible"
    :title="`物料引用反查 - ${materialLabel}`"
    size="78%"
    append-to-body
    destroy-on-close
  >
    <div v-loading="loading" class="where-used-body">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        title="每行代表一条 BOM 明细引用了该物料；仅展示引用关系，不修改任何 BOM 数据。"
        class="mb8"
      />

      <el-table :data="rows" size="small" border max-height="560">
        <el-table-column label="BOM单号" align="center" prop="bomNo" width="160" :show-overflow-tooltip="true">
          <template #default="scope">{{ scope.row.bomNo || '-' }}</template>
        </el-table-column>
        <el-table-column label="类型" align="center" width="100">
          <template #default="scope">
            <el-tag v-if="scope.row.bomType" :type="dictTagType(erp_bom_type, scope.row.bomType)" effect="plain">
              {{ dictLabel(erp_bom_type, scope.row.bomType) }}
            </el-tag>
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column label="版本" align="center" prop="bomVersion" width="90">
          <template #default="scope">{{ scope.row.bomVersion || '-' }}</template>
        </el-table-column>
        <el-table-column label="状态" align="center" width="100">
          <template #default="scope">
            <el-tag v-if="scope.row.bomStatus" :type="dictTagType(erp_bom_status, scope.row.bomStatus)" effect="plain">
              {{ dictLabel(erp_bom_status, scope.row.bomStatus) }}
            </el-tag>
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column label="是否默认" align="center" width="90">
          <template #default="scope">
            <el-tag :type="scope.row.isDefault === '1' ? 'success' : 'info'" effect="plain">
              {{ yesNoLabel(scope.row.isDefault) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="生效时间" align="center" prop="effectiveTime" width="170">
          <template #default="scope">{{ scope.row.effectiveTime || '-' }}</template>
        </el-table-column>
        <el-table-column label="成品料号" align="center" width="140" :show-overflow-tooltip="true">
          <template #default="scope">{{ scope.row.parentMaterialCode || '-' }}</template>
        </el-table-column>
        <el-table-column label="成品名称" align="left" min-width="160" :show-overflow-tooltip="true">
          <template #default="scope">{{ scope.row.parentMaterialName || '-' }}</template>
        </el-table-column>
        <el-table-column label="成品规格" align="left" min-width="150" :show-overflow-tooltip="true">
          <template #default="scope">{{ scope.row.parentSpecModel || '-' }}</template>
        </el-table-column>
        <el-table-column label="行号" align="center" prop="lineNo" width="70">
          <template #default="scope">{{ scope.row.lineNo ?? '-' }}</template>
        </el-table-column>
        <el-table-column label="用量分子" align="center" width="100">
          <template #default="scope">{{ formatQty(scope.row.numeratorQty) }}</template>
        </el-table-column>
        <el-table-column label="用量分母" align="center" width="100">
          <template #default="scope">{{ formatQty(scope.row.denominatorQty) }}</template>
        </el-table-column>
        <el-table-column label="损耗率%" align="center" width="90">
          <template #default="scope">{{ formatQty(scope.row.scrapRate) }}</template>
        </el-table-column>
        <el-table-column label="发料单位" align="center" width="110">
          <template #default="scope">{{ scope.row.unitName || '-' }}</template>
        </el-table-column>
        <el-table-column label="操作" align="center" width="110" fixed="right">
          <template #default="scope">
            <el-button link type="primary" icon="Share" @click="handleAnalyze(scope.row)" v-hasPermi="['material:bom:query']">
              查看结构
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="where-used-footer">共 {{ rows.length }} 条引用</div>
    </div>
  </el-drawer>
</template>

<style scoped>
.where-used-body {
  min-height: 200px;
}
.where-used-footer {
  padding-top: 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  text-align: right;
}
</style>
