<script setup lang="ts" name="BomDetailDrawer">
/**
 * BOM 明细抽屉
 *
 * - 点击「明细」才请求详情接口（含子件明细与替代料）
 * - 草稿可编辑明细、发布、删除；非草稿仅允许复制升版
 * - 发布在成品物料行锁内归档旧默认版本，操作不可撤销
 * - 事件：@refresh — 明细/发布/删除/升版成功后触发（父组件刷新列表）
 */
import type { MaterialBom, MaterialBomItem } from '@/types/api/plm/bom/bom'
import { delBom, getBom, publishBom } from '@/api/plm/bom/bom'
import { dictLabel, dictTagType, formatQty, yesNoLabel } from '../common/shared'
import BomItemEditor from './BomItemEditor.vue'
import BomUpgradeDialog from './BomUpgradeDialog.vue'
import BomWhereUsedDrawer from './BomWhereUsedDrawer.vue'

const emit = defineEmits<{ refresh: []; analyze: [materialId: string] }>()
const { proxy } = getCurrentInstance()

const { erp_bom_type, erp_bom_status, erp_bom_supply_type } = useDict(
  'erp_bom_type',
  'erp_bom_status',
  'erp_bom_supply_type',
)

const visible = ref(false)
const loading = ref(false)
const publishing = ref(false)
const bomId = ref('')
const detail = ref<MaterialBom>({})
const itemEditorRef = ref()
const upgradeDialogRef = ref()
const whereUsedDrawerRef = ref()

const isDraft = computed(() => detail.value.bomStatus === '0')
const items = computed(() => detail.value.items || [])

/** 加载BOM明细 */
function loadDetail(id: string) {
  loading.value = true
  getBom(id)
    .then((res) => {
      detail.value = res.data || {}
    })
    .finally(() => {
      loading.value = false
    })
}

/** 打开抽屉（传入BOM主键） */
function open(id?: string) {
  if (!id) return
  bomId.value = id
  detail.value = {}
  visible.value = true
  loadDetail(id)
}

/** 子件料号点击：反查该物料被哪些 BOM 引用 */
function handleWhereUsed(row: MaterialBomItem) {
  whereUsedDrawerRef.value.open(row.childMaterialId, [row.childMaterialCode, row.childMaterialName].filter(Boolean).join(' '))
}

/** 反查行「查看结构」：上交给列表页打开结构分析 */
function handleWhereUsedAnalyze(materialId: string) {
  emit('analyze', materialId)
}

/* ========== 草稿操作 ========== */
function handleEditItems() {
  itemEditorRef.value.open(detail.value)
}

function handleItemsSaved() {
  loadDetail(bomId.value)
  emit('refresh')
}

function handlePublish() {
  proxy.$modal
    .confirm('发布后将归档同一成品同类型的旧默认版本并立即生效，且不可撤销。是否继续？')
    .then(() => {
      publishing.value = true
      return publishBom(bomId.value)
    })
    .then(() => {
      proxy.$modal.msgSuccess('发布成功，当前版本已设为默认生效版本')
      loadDetail(bomId.value)
      emit('refresh')
    })
    .catch(() => {})
    .finally(() => {
      publishing.value = false
    })
}

function handleDelete() {
  proxy.$modal
    .confirm(`是否确认删除BOM「${detail.value.bomNo}」？子件与替代料将一并清理。`)
    .then(() => {
      return delBom(bomId.value)
    })
    .then(() => {
      proxy.$modal.msgSuccess('删除成功')
      visible.value = false
      emit('refresh')
    })
    .catch(() => {})
}

/* ========== 复制升版 ========== */
function handleUpgrade() {
  upgradeDialogRef.value.open(detail.value)
}

function handleUpgraded() {
  emit('refresh')
}

defineExpose({ open })
</script>

<template>
  <el-drawer
    v-model="visible"
    :title="detail.bomNo ? `BOM详情 - ${detail.bomNo}` : 'BOM详情'"
    size="78%"
    append-to-body
    destroy-on-close
  >
    <div v-loading="loading" class="bom-detail">
      <!-- 主表摘要 -->
      <el-descriptions :column="4" border size="small" class="mb8">
        <el-descriptions-item label="BOM单号">{{ detail.bomNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="成品料号">
          {{ [detail.parentMaterialCode, detail.parentMaterialName].filter(Boolean).join(' ') || '-' }}
        </el-descriptions-item>
        <el-descriptions-item label="BOM类型">{{ dictLabel(erp_bom_type, detail.bomType) || '-' }}</el-descriptions-item>
        <el-descriptions-item label="版本号">{{ detail.bomVersion || '-' }}</el-descriptions-item>
        <el-descriptions-item label="基准产出数量">{{ formatQty(detail.baseQty) }}</el-descriptions-item>
        <el-descriptions-item label="BOM状态">
          <el-tag v-if="detail.bomStatus" :type="dictTagType(erp_bom_status, detail.bomStatus)" effect="plain">
            {{ dictLabel(erp_bom_status, detail.bomStatus) }}
          </el-tag>
          <span v-else>-</span>
        </el-descriptions-item>
        <el-descriptions-item label="默认生效版本">
          <el-tag :type="detail.isDefault === '1' ? 'success' : 'info'" effect="plain">
            {{ yesNoLabel(detail.isDefault) }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="生效时间">{{ detail.effectiveTime || '-' }}</el-descriptions-item>
        <el-descriptions-item label="创建人">{{ detail.createBy || '-' }}</el-descriptions-item>
        <el-descriptions-item label="创建时间">{{ detail.gmtCreate || '-' }}</el-descriptions-item>
        <el-descriptions-item label="更新时间">{{ detail.gmtModified || '-' }}</el-descriptions-item>
        <el-descriptions-item label="备注">{{ detail.remark || '-' }}</el-descriptions-item>
      </el-descriptions>

      <el-alert
        v-if="isDraft"
        type="warning"
        :closable="false"
        show-icon
        title="当前为草稿版本：可维护明细并发布生效；发布后同一成品同类型的旧默认版本将自动归档。"
        class="mb8"
      />
      <el-alert
        v-else
        type="info"
        :closable="false"
        show-icon
        title="非草稿版本已冻结，不可修改或删除；如需调整请执行「复制升版」生成新草稿。"
        class="mb8"
      />

      <!-- 子件明细 -->
      <el-table :data="items" size="small" border>
        <el-table-column type="expand">
          <template #default="scope">
            <div class="substitute-panel">
              <div class="substitute-title">替代料（{{ scope.row.substitutes?.length || 0 }}）</div>
              <el-table v-if="scope.row.substitutes?.length" :data="scope.row.substitutes" size="small" border>
                <el-table-column label="替代料料号" align="left" min-width="150" :show-overflow-tooltip="true">
                  <template #default="sub">{{ sub.row.subMaterialCode || '-' }}</template>
                </el-table-column>
                <el-table-column label="替代料品名" align="left" min-width="180" :show-overflow-tooltip="true">
                  <template #default="sub">{{ sub.row.subMaterialName || '-' }}</template>
                </el-table-column>
                <el-table-column label="替代组" align="center" prop="replaceGroup" width="100" />
                <el-table-column label="优先级" align="center" prop="priority" width="90" />
                <el-table-column label="用量系数" align="center" width="110">
                  <template #default="sub">{{ formatQty(sub.row.replaceRatio) }}</template>
                </el-table-column>
                <el-table-column label="生效日期" align="center" prop="effectiveDate" width="120" />
                <el-table-column label="失效日期" align="center" width="120">
                  <template #default="sub">{{ sub.row.expireDate || '长期' }}</template>
                </el-table-column>
              </el-table>
              <span v-else class="substitute-empty">未维护替代料</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="行号" align="center" prop="lineNo" width="80" />
        <el-table-column label="子件料号" align="left" min-width="150" :show-overflow-tooltip="true">
          <template #default="scope">
            <el-button
              v-if="scope.row.childMaterialCode"
              link
              type="primary"
              @click="handleWhereUsed(scope.row)"
              v-hasPermi="['material:bom:query']"
            >
              {{ scope.row.childMaterialCode }}
            </el-button>
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column label="子件品名" align="left" min-width="170" :show-overflow-tooltip="true">
          <template #default="scope">{{ scope.row.childMaterialName || '-' }}</template>
        </el-table-column>
        <el-table-column label="规格型号" align="left" min-width="150" :show-overflow-tooltip="true">
          <template #default="scope">{{ scope.row.childSpecModel || '-' }}</template>
        </el-table-column>
        <el-table-column label="发料单位" align="center" width="100">
          <template #default="scope">{{ scope.row.childUnitName || scope.row.unitId || '-' }}</template>
        </el-table-column>
        <el-table-column label="用量分子" align="center" width="100">
          <template #default="scope">{{ formatQty(scope.row.numeratorQty) }}</template>
        </el-table-column>
        <el-table-column label="用量分母" align="center" width="100">
          <template #default="scope">{{ formatQty(scope.row.denominatorQty) }}</template>
        </el-table-column>
        <el-table-column label="损耗率%" align="center" width="100">
          <template #default="scope">{{ formatQty(scope.row.scrapRate) }}</template>
        </el-table-column>
        <el-table-column label="工序号" align="center" prop="operationSeq" width="100">
          <template #default="scope">{{ scope.row.operationSeq || '-' }}</template>
        </el-table-column>
        <el-table-column label="位号" align="center" width="120">
          <template #default="scope">{{ scope.row.positionNo || '-' }}</template>
        </el-table-column>
        <el-table-column label="供应方式" align="center" width="120">
          <template #default="scope">{{ dictLabel(erp_bom_supply_type, scope.row.supplyType) || '-' }}</template>
        </el-table-column>
      </el-table>

      <!-- 操作区 -->
      <div class="drawer-actions">
        <template v-if="isDraft">
          <el-button type="primary" @click="handleEditItems" v-hasPermi="['material:bom:edit']">编辑明细</el-button>
          <el-button type="success" :loading="publishing" @click="handlePublish" v-hasPermi="['material:bom:edit']">发布生效</el-button>
          <el-button type="warning" @click="handleUpgrade" v-hasPermi="['material:bom:add']">复制升版</el-button>
          <el-button type="danger" @click="handleDelete" v-hasPermi="['material:bom:remove']">删除草稿</el-button>
        </template>
        <template v-else>
          <el-button type="warning" @click="handleUpgrade" v-hasPermi="['material:bom:add']">复制升版</el-button>
        </template>
      </div>
    </div>

    <!-- 子件明细编辑器 -->
    <BomItemEditor ref="itemEditorRef" @success="handleItemsSaved" />

    <!-- 复制升版 -->
    <BomUpgradeDialog ref="upgradeDialogRef" @success="handleUpgraded" />

    <!-- 物料引用反查（子件料号点击） -->
    <BomWhereUsedDrawer ref="whereUsedDrawerRef" @analyze="handleWhereUsedAnalyze" />
  </el-drawer>
</template>

<style scoped>
.bom-detail {
  min-height: 200px;
}
.substitute-panel {
  padding: 8px 16px 8px 48px;
}
.substitute-title {
  margin-bottom: 8px;
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}
.substitute-empty {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.drawer-actions {
  display: flex;
  gap: 12px;
  justify-content: flex-end;
  padding-top: 16px;
}
</style>
