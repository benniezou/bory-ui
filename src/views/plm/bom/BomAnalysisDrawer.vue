<script setup lang="ts" name="BomAnalysisDrawer">
/**
 * BOM 结构分析抽屉（只读试算，不落库）
 *
 * - 结构展开：基于「已发布 + 默认版本」递归展开，虚拟件（供应方式=3）自动穿透
 * - 毛需求：按目标生产数量汇总各物料毛需求，仅统计最底层实际领料物料
 * - 成品物料只有维护并发布了 BOM 才有分析结果，草稿版本不参与计算
 */
import type { BomTreeNode, GrossRequirementRow } from '@/types/api/plm/bom/bom'
import type { MaterialOption } from '@/types/api/plm/material/info'
import { calculateBomRequirements, expandBomTree } from '@/api/plm/bom/bom'
import { dictLabel, formatQty, loadMaterialOptions, materialLabelById } from '../common/shared'
import BomWhereUsedDrawer from './BomWhereUsedDrawer.vue'

const { proxy } = getCurrentInstance()

const { erp_bom_type, erp_bom_supply_type } = useDict('erp_bom_type', 'erp_bom_supply_type')

const visible = ref(false)
const loading = ref(false)
const activeTab = ref('tree')
const rootMaterialId = ref('')
const rootLabel = ref('')
const materialOptions = ref<MaterialOption[]>([])
const whereUsedDrawerRef = ref()

/** 计算参数：成品物料 + BOM类型 + 目标数量 */
const params = reactive({
  materialId: '',
  bomType: '1',
  targetQty: 1,
})

/** 结构展开结果（单根节点，children 递归） */
const treeData = ref<BomTreeNode[]>([])
/** 毛需求汇总结果 */
const requirementRows = ref<GrossRequirementRow[]>([])
const requirementTotal = ref(0)

/** 根节点没有 bomItemId，用物料ID补一个稳定的 row-key */
function treeRowKey(row: BomTreeNode): string {
  return [row.bomId, row.bomItemId, row.materialId, row.lineNo].filter((item) => item !== undefined && item !== null && item !== '').join('-')
}

/** 打开抽屉（传入成品物料ID + 展示名） */
function open(materialId?: string, label?: string) {
  if (!materialId) {
    proxy.$modal.msgWarning('请先在列表中选择成品料号')
    return
  }
  rootMaterialId.value = materialId
  rootLabel.value = label || materialLabelById(materialId, materialOptions.value)
  params.materialId = materialId
  params.bomType = '1'
  params.targetQty = 1
  activeTab.value = 'tree'
  treeData.value = []
  requirementRows.value = []
  requirementTotal.value = 0
  visible.value = true
  loadMaterialOptions().then((options) => {
    materialOptions.value = options
  })
  loadTree()
}

/** 载入结构展开 */
function loadTree() {
  loading.value = true
  expandBomTree({ materialId: params.materialId, bomType: params.bomType, targetQty: params.targetQty })
    .then((res) => {
      treeData.value = res.data ? [res.data] : []
      // 根节点就是被分析的物料，用后端料号/品名回填标题
      const root = res.data
      if (root && root.materialCode) {
        rootLabel.value = [root.materialCode, root.materialName].filter(Boolean).join(' ')
      }
    })
    .finally(() => {
      loading.value = false
    })
}

/** 载入毛需求汇总 */
function loadRequirements() {
  loading.value = true
  calculateBomRequirements({ materialId: params.materialId, bomType: params.bomType, targetQty: params.targetQty })
    .then((res) => {
      requirementRows.value = res.rows || []
      requirementTotal.value = res.total || requirementRows.value.length
    })
    .finally(() => {
      loading.value = false
    })
}

/** 按当前参数重新计算（两个页签都刷新，切换时直接展示） */
function handleAnalyze() {
  if (!params.targetQty || params.targetQty <= 0) {
    proxy.$modal.msgError('目标生产数量必须大于0')
    return
  }
  loadTree()
  loadRequirements()
}

/** 切换页签时按需加载 */
function handleTabChange(name: string | number) {
  if (name === 'requirements' && !requirementRows.value.length) {
    loadRequirements()
  }
}

/** 料号点击：反查该物料被哪些 BOM 引用 */
function handleWhereUsed(row: BomTreeNode | GrossRequirementRow) {
  whereUsedDrawerRef.value.open(row.materialId, [row.materialCode, row.materialName].filter(Boolean).join(' '))
}

/** 反查行「查看结构」：以该行成品物料为根重新分析 */
function handleWhereUsedAnalyze(materialId: string) {
  open(materialId)
}

defineExpose({ open })
</script>

<template>
  <el-drawer
    v-model="visible"
    :title="`BOM结构分析 - ${rootLabel}`"
    size="78%"
    append-to-body
    destroy-on-close
  >
    <div class="analysis-body">
      <!-- 计算参数 -->
      <el-form :inline="true" label-width="90px" class="mb8">
        <el-form-item label="BOM类型">
          <el-select v-model="params.bomType" style="width: 140px" @change="handleAnalyze">
            <el-option v-for="item in erp_bom_type" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="目标数量">
          <el-input-number v-model="params.targetQty" :min="0.000001" :precision="6" :controls="false" style="width: 140px" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" icon="Refresh" @click="handleAnalyze">重新计算</el-button>
        </el-form-item>
      </el-form>

      <el-alert
        type="info"
        :closable="false"
        show-icon
        title="仅基于已发布且为默认生效版本的 BOM 计算；虚拟件（供应方式=3）自动穿透展开，草稿版本不参与。"
        class="mb8"
      />

      <el-tabs v-model="activeTab" @tab-change="handleTabChange">
        <!-- ==================== 结构展开 ==================== -->
        <el-tab-pane label="结构展开" name="tree">
          <el-alert
            v-if="treeData.length && treeData[0].hasSubBom === false"
            type="warning"
            :closable="false"
            show-icon
            title="该成品物料暂无「已发布且默认生效」的BOM，请先维护草稿明细并发布。"
            class="mb8"
          />
          <el-table
            v-loading="loading"
            :data="treeData"
            size="small"
            border
            :row-key="treeRowKey"
            default-expand-all
            :tree-props="{ children: 'children' }"
          >
            <el-table-column label="层级" align="center" width="70">
              <template #default="scope">{{ scope.row.level ?? 0 }}</template>
            </el-table-column>
            <el-table-column label="行号" align="center" width="80">
              <template #default="scope">{{ scope.row.lineNo || '-' }}</template>
            </el-table-column>
            <el-table-column label="料号" align="left" min-width="150" :show-overflow-tooltip="true">
              <template #default="scope">
                <el-button
                  v-if="scope.row.materialCode"
                  link
                  type="primary"
                  @click="handleWhereUsed(scope.row)"
                  v-hasPermi="['material:bom:query']"
                >
                  {{ scope.row.materialCode }}
                </el-button>
                <span v-else>-</span>
              </template>
            </el-table-column>
            <el-table-column label="品名" align="left" min-width="170" :show-overflow-tooltip="true">
              <template #default="scope">{{ scope.row.materialName || '-' }}</template>
            </el-table-column>
            <el-table-column label="规格型号" align="left" min-width="150" :show-overflow-tooltip="true">
              <template #default="scope">{{ scope.row.specModel || '-' }}</template>
            </el-table-column>
            <el-table-column label="单层用量" align="center" width="120">
              <template #default="scope">{{ formatQty(scope.row.unitUsagePerParent) }}</template>
            </el-table-column>
            <el-table-column label="累计毛需求" align="center" width="130">
              <template #default="scope">{{ formatQty(scope.row.totalGrossQty) }}</template>
            </el-table-column>
            <el-table-column label="发料单位" align="center" width="100">
              <template #default="scope">{{ scope.row.unitName || scope.row.unitId || '-' }}</template>
            </el-table-column>
            <el-table-column label="供应方式" align="center" width="120">
              <template #default="scope">{{ dictLabel(erp_bom_supply_type, scope.row.supplyType) || '-' }}</template>
            </el-table-column>
            <el-table-column label="工序号" align="center" width="100">
              <template #default="scope">{{ scope.row.operationSeq || '-' }}</template>
            </el-table-column>
            <el-table-column label="位号" align="center" width="120">
              <template #default="scope">{{ scope.row.positionNo || '-' }}</template>
            </el-table-column>
          </el-table>
        </el-tab-pane>

        <!-- ==================== 毛需求汇总 ==================== -->
        <el-tab-pane label="毛需求汇总" name="requirements">
          <el-table v-loading="loading" :data="requirementRows" size="small" border max-height="520">
            <el-table-column label="序号" type="index" align="center" width="60" />
            <el-table-column label="料号" align="left" min-width="150" :show-overflow-tooltip="true">
              <template #default="scope">
                <el-button
                  v-if="scope.row.materialCode"
                  link
                  type="primary"
                  @click="handleWhereUsed(scope.row)"
                  v-hasPermi="['material:bom:query']"
                >
                  {{ scope.row.materialCode }}
                </el-button>
                <span v-else>-</span>
              </template>
            </el-table-column>
            <el-table-column label="品名" align="left" min-width="170" :show-overflow-tooltip="true">
              <template #default="scope">{{ scope.row.materialName || '-' }}</template>
            </el-table-column>
            <el-table-column label="规格型号" align="left" min-width="150" :show-overflow-tooltip="true">
              <template #default="scope">{{ scope.row.specModel || '-' }}</template>
            </el-table-column>
            <el-table-column label="毛需求总量" align="center" width="140">
              <template #default="scope">{{ formatQty(scope.row.grossQty) }}</template>
            </el-table-column>
            <el-table-column label="发料单位" align="center" width="110">
              <template #default="scope">{{ scope.row.unitName || scope.row.unitId || '-' }}</template>
            </el-table-column>
            <el-table-column label="供应方式" align="center" width="130">
              <template #default="scope">{{ dictLabel(erp_bom_supply_type, scope.row.supplyType) || '-' }}</template>
            </el-table-column>
          </el-table>
          <div class="analysis-footer">共 {{ requirementTotal }} 种领料物料（虚拟件已穿透，不计入汇总）</div>
        </el-tab-pane>
      </el-tabs>
    </div>

    <!-- 物料引用反查（料号点击） -->
    <BomWhereUsedDrawer ref="whereUsedDrawerRef" @analyze="handleWhereUsedAnalyze" />
  </el-drawer>
</template>

<style scoped>
.analysis-body {
  min-height: 200px;
}
.analysis-footer {
  padding-top: 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  text-align: right;
}
</style>
