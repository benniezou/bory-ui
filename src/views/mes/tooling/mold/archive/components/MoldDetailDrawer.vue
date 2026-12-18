<script setup lang="ts" name="MoldDetailDrawer">
/**
 * 模具详情抽屉
 *
 * - 六个 tab：基本信息 / 适用产品 / 组件 / 附件 / 寿命台账 / 状态与位置日志（历史各最近 20 条，后端已倒序）
 * - 主档与关系数据、三类历史一次加载；ID 一律按字符串展示，不做数值转换
 * - 受保护操作入口（所有权变更 / 位置移动 / 报废）挂抽屉顶部，成功后重载并通知列表刷新
 * - 适用产品/组件/附件的新增编辑走子弹窗，成功后原地重载并保留当前 tab
 */
import type { MaterialBom } from '@/types/api/plm/bom/bom'
import type { MaterialOption } from '@/types/api/plm/material/info'
import type { Mold, MoldComponent, MoldDetail, MoldFile, MoldProduct } from '@/types/api/mes/tooling/mold/mold'
import type { MoldTypeOption } from '@/types/api/mes/tooling/mold/config'
import {
  MOLD_COMPONENT_STATUS_LABELS,
  MOLD_FILE_CATEGORY_LABELS,
  MOLD_LIFE_CHANGE_LABELS,
  MOLD_SOURCE_TYPE_LABELS,
  MOLD_WARNING_LEVEL_LABELS,
  moldComponentStatusTagType,
  moldWarningLevelTagType,
} from '@/types/api/mes/tooling/mold/mold'
import { delMoldComponent, delMoldFile, delMoldProduct, getMold } from '@/api/mes/tooling/mold/mold'
import { listMoldTypeOptions } from '@/api/mes/tooling/mold/config'
import { listBom } from '@/api/plm/bom/bom'
import { listMaterialOptions } from '@/api/plm/material/info'
import MoldOwnershipDialog from './MoldOwnershipDialog.vue'
import MoldSiteDialog from './MoldSiteDialog.vue'
import MoldScrapDialog from './MoldScrapDialog.vue'
import MoldProductDialog from './MoldProductDialog.vue'
import MoldComponentDialog from './MoldComponentDialog.vue'
import MoldFileDialog from './MoldFileDialog.vue'

const emit = defineEmits<{ success: [] }>()

const { proxy } = getCurrentInstance()

const { erp_mold_status, erp_mold_ownership, erp_mold_life_method } = useDict(
  'erp_mold_status',
  'erp_mold_ownership',
  'erp_mold_life_method',
)

const visible = ref(false)
const ownershipDialogRef = ref()
const siteDialogRef = ref()
const scrapDialogRef = ref()
const productDialogRef = ref()
const componentDialogRef = ref()
const fileDialogRef = ref()
const loading = ref(false)
const activeTab = ref('base')
const detail = ref<MoldDetail>({ mold: {} })
const typeOptions = ref<MoldTypeOption[]>([])
const materialOptions = ref<MaterialOption[]>([])
const bomOptions = ref<MaterialBom[]>([])

const baseUrl = import.meta.env.VITE_APP_BASE_API

function open(id: string) {
  visible.value = true
  activeTab.value = 'base'
  detail.value = { mold: {} }
  loading.value = true
  loadTypeOptions()
  ensureMaterialOptions()
  getMold(id)
    .then((res) => {
      detail.value = res.data || { mold: {} }
      loadProductBoms()
    })
    .finally(() => {
      loading.value = false
    })
}

/** 关系数据变更后就地重载，保留当前 tab */
function reload() {
  const id = detail.value.mold.id
  if (!id) return
  getMold(id).then((res) => {
    detail.value = res.data || { mold: {} }
    loadProductBoms()
  })
}

function loadTypeOptions() {
  if (typeOptions.value.length > 0) return
  listMoldTypeOptions().then((res) => {
    typeOptions.value = res.data || []
  })
}

function ensureMaterialOptions() {
  if (materialOptions.value.length > 0) return
  listMaterialOptions().then((res) => {
    materialOptions.value = res.data || []
  })
}

/** 按详情中产品引用的物料逐个加载 BOM 选项，用于把 bomId 映射成 BOM 单号 */
function loadProductBoms() {
  const products = (detail.value.products || []) as MoldProduct[]
  const materialIds: string[] = []
  products.forEach((item: MoldProduct) => {
    if (item.materialId && !materialIds.includes(item.materialId)) materialIds.push(item.materialId)
  })
  materialIds.forEach((materialId: string) => {
    if (bomOptions.value.some((bom: MaterialBom) => bom.parentMaterialId === materialId)) return
    listBom({ parentMaterialId: materialId, pageNum: 1, pageSize: 100 }).then((res) => {
      const loaded = (res.rows || []) as MaterialBom[]
      const merged = [...(bomOptions.value as MaterialBom[])]
      loaded.forEach((bom: MaterialBom) => {
        if (!merged.some((item: MaterialBom) => item.id === bom.id)) merged.push(bom)
      })
      bomOptions.value = merged
    })
  })
}

function typeName(typeCode?: string): string {
  return typeOptions.value.find((item: MoldTypeOption) => item.typeCode === typeCode)?.typeName || typeCode || '-'
}

function materialLabel(materialId?: string): string {
  if (!materialId) return '-'
  const item = (materialOptions.value as MaterialOption[]).find((opt: MaterialOption) => opt.id === materialId)
  const text = item ? `${item.materialCode || ''} ${item.materialName || ''}`.trim() : ''
  return text || materialId
}

function bomLabel(bomId?: string): string {
  if (!bomId) return '不绑定'
  return (bomOptions.value as MaterialBom[]).find((bom: MaterialBom) => bom.id === bomId)?.bomNo || bomId
}

function componentStatusLabel(status?: string): string {
  return (status && MOLD_COMPONENT_STATUS_LABELS[status]) || status || '-'
}

function fileCategoryLabel(category?: string): string {
  return (category && MOLD_FILE_CATEGORY_LABELS[category]) || category || '-'
}

function fileSizeText(size?: number): string {
  if (size === null || size === undefined) return '-'
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / 1024 / 1024).toFixed(1)} MB`
}

function dictLabel(options: any[], value?: string): string {
  if (!value) return '-'
  return options.find((item: any) => item.value === value)?.label || value
}

function num(value?: number | string, digits = 2): string {
  if (value === null || value === undefined || value === '') return '-'
  return Number(value).toLocaleString('zh-CN', { maximumFractionDigits: digits })
}

function lifeRate(mold?: { lifeRate?: number }): number {
  const rate = Number(mold?.lifeRate ?? 0)
  return Math.min(Math.max(rate, 0), 100)
}

function lifeProgressColor(rate?: number): string {
  const value = Number(rate ?? 0)
  if (value >= 100) return '#f56c6c'
  if (value >= 85) return '#e6a23c'
  return '#67c23a'
}

function lifeRateFormat(percentage: number): string {
  return `${percentage.toFixed(1)}%`
}

function changeTypeLabel(value?: string): string {
  return (value && MOLD_LIFE_CHANGE_LABELS[value]) || value || '-'
}

function sourceTypeLabel(value?: string): string {
  return (value && MOLD_SOURCE_TYPE_LABELS[value]) || value || '-'
}

function warningLabel(value?: string): string {
  return (value && MOLD_WARNING_LEVEL_LABELS[value]) || value || '-'
}

function changeQtyClass(value?: number): string {
  const qty = Number(value ?? 0)
  if (qty < 0) return 'qty-consume'
  if (qty > 0) return 'qty-increase'
  return ''
}

function handleOwnership() {
  ownershipDialogRef.value.open(detail.value.mold as Mold)
}

function handleSiteMove() {
  siteDialogRef.value.open(detail.value.mold as Mold)
}

function handleScrap() {
  scrapDialogRef.value.open(detail.value.mold as Mold)
}

/** 子操作成功：抽屉就地重载（保留当前 tab），并通知列表刷新 */
function handleOperated() {
  reload()
  emit('success')
}

function handleAddProduct() {
  productDialogRef.value.open(detail.value.mold.id)
}

function handleEditProduct(row: MoldProduct) {
  productDialogRef.value.open(detail.value.mold.id, row)
}

function handleDeleteProduct(row: MoldProduct) {
  proxy?.$modal
    .confirm(`确认删除适用产品「${materialLabel(row.materialId)}」吗？`)
    .then(() => {
      return delMoldProduct(detail.value.mold.id as string, row.id as string).then(() => {
        proxy?.$modal.msgSuccess('删除成功')
        handleOperated()
      })
    })
    .catch(() => {})
}

function handleAddComponent() {
  componentDialogRef.value.open(detail.value.mold.id)
}

function handleEditComponent(row: MoldComponent) {
  componentDialogRef.value.open(detail.value.mold.id, row)
}

function handleDeleteComponent(row: MoldComponent) {
  proxy?.$modal
    .confirm(`确认删除组件「${row.componentName || row.componentCode}」吗？`)
    .then(() => {
      return delMoldComponent(detail.value.mold.id as string, row.id as string).then(() => {
        proxy?.$modal.msgSuccess('删除成功')
        handleOperated()
      })
    })
    .catch(() => {})
}

function handleAddFile() {
  fileDialogRef.value.open(detail.value.mold.id)
}

function handleDeleteFile(row: MoldFile) {
  proxy?.$modal
    .confirm(`确认删除附件「${row.fileName}」吗？`)
    .then(() => {
      return delMoldFile(detail.value.mold.id as string, row.id as string).then(() => {
        proxy?.$modal.msgSuccess('删除成功')
        handleOperated()
      })
    })
    .catch(() => {})
}

defineExpose({ open })
</script>

<template>
  <el-drawer v-model="visible" title="模具详情" size="1040px" destroy-on-close>
    <div v-loading="loading">
      <div class="summary">
        <div>
          <span class="mold-code">{{ detail.mold.moldCode || '-' }}</span>
          <span class="mold-name">{{ detail.mold.moldName || '-' }}</span>
        </div>
        <div class="summary-tags">
          <dict-tag :options="erp_mold_status" :value="detail.mold.status" />
          <el-tag size="small" :type="detail.mold.enabled === 1 ? 'success' : 'info'">
            {{ detail.mold.enabled === 1 ? '启用' : '停用' }}
          </el-tag>
          <el-tag size="small" :type="moldWarningLevelTagType(detail.mold.lifeWarningLevel)">
            {{ warningLabel(detail.mold.lifeWarningLevel) }}
          </el-tag>
          <el-divider direction="vertical" />
          <el-button
            link
            type="primary"
            icon="Switch"
            :disabled="!detail.mold.id"
            @click="handleOwnership"
            v-hasPermi="['tooling:mold:ownership']"
          >
            所有权变更
          </el-button>
          <el-button
            link
            type="primary"
            icon="Position"
            :disabled="!detail.mold.id"
            @click="handleSiteMove"
            v-hasPermi="['tooling:mold:site']"
          >
            位置移动
          </el-button>
          <el-button
            link
            type="danger"
            icon="CircleClose"
            :disabled="!detail.mold.id || detail.mold.status === 'IN_USE' || detail.mold.status === 'SCRAPPED'"
            @click="handleScrap"
            v-hasPermi="['tooling:mold:scrap']"
          >
            报废
          </el-button>
        </div>
      </div>

      <el-tabs v-model="activeTab">
        <el-tab-pane label="基本信息" name="base">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="模具编号">{{ detail.mold.moldCode || '-' }}</el-descriptions-item>
            <el-descriptions-item label="模具名称">{{ detail.mold.moldName || '-' }}</el-descriptions-item>
            <el-descriptions-item label="模具类型">{{ typeName(detail.mold.typeCode) }}</el-descriptions-item>
            <el-descriptions-item label="模具分类">{{ detail.mold.moldCategory || '-' }}</el-descriptions-item>
            <el-descriptions-item label="规格型号">{{ detail.mold.specification || '-' }}</el-descriptions-item>
            <el-descriptions-item label="模具型号">{{ detail.mold.moldModel || '-' }}</el-descriptions-item>
            <el-descriptions-item label="图纸编号">{{ detail.mold.drawingNo || '-' }}</el-descriptions-item>
            <el-descriptions-item label="穴数/工位数">{{ detail.mold.cavityCount ?? '-' }}</el-descriptions-item>
            <el-descriptions-item label="所有权">
              {{ dictLabel(erp_mold_ownership, detail.mold.ownershipType) }}
            </el-descriptions-item>
            <el-descriptions-item label="所有方">{{ detail.mold.ownerPartyName || '-' }}</el-descriptions-item>
            <el-descriptions-item label="固定资产ID">{{ detail.mold.assetId || '-' }}</el-descriptions-item>
            <el-descriptions-item label="合同编号">{{ detail.mold.contractNo || '-' }}</el-descriptions-item>
            <el-descriptions-item label="租赁开始">{{ detail.mold.leaseStartDate || '-' }}</el-descriptions-item>
            <el-descriptions-item label="租赁结束">{{ detail.mold.leaseEndDate || '-' }}</el-descriptions-item>
            <el-descriptions-item label="制造商">{{ detail.mold.manufacturer || '-' }}</el-descriptions-item>
            <el-descriptions-item label="供应商ID">{{ detail.mold.supplierId || '-' }}</el-descriptions-item>
            <el-descriptions-item label="采购日期">{{ detail.mold.purchaseDate || '-' }}</el-descriptions-item>
            <el-descriptions-item label="验收日期">{{ detail.mold.acceptanceDate || '-' }}</el-descriptions-item>
            <el-descriptions-item label="重量">
              {{ detail.mold.weight ? `${num(detail.mold.weight, 3)} ${detail.mold.weightUnit || ''}` : '-' }}
            </el-descriptions-item>
            <el-descriptions-item label="存放地点">{{ detail.mold.siteName || '-' }}</el-descriptions-item>
            <el-descriptions-item label="具体位置">{{ detail.mold.storagePosition || '-' }}</el-descriptions-item>
            <el-descriptions-item label="创建时间">{{ detail.mold.gmtCreate || '-' }}</el-descriptions-item>
            <el-descriptions-item label="备注" :span="2">{{ detail.mold.remark || '-' }}</el-descriptions-item>
          </el-descriptions>
        </el-tab-pane>

        <el-tab-pane label="适用产品" name="products">
          <div class="tab-toolbar">
            <el-button
              type="primary"
              plain
              icon="Plus"
              :disabled="!detail.mold.id"
              @click="handleAddProduct"
              v-hasPermi="['tooling:mold:product:add']"
            >
              新增适用产品
            </el-button>
          </div>
          <el-empty v-if="!detail.products || detail.products.length === 0" description="暂无适用产品" :image-size="70" />
          <el-table v-else :data="detail.products" border size="small">
            <el-table-column label="适用物料" min-width="180" show-overflow-tooltip>
              <template #default="scope">{{ materialLabel(scope.row.materialId) }}</template>
            </el-table-column>
            <el-table-column label="绑定 BOM" min-width="140" show-overflow-tooltip>
              <template #default="scope">{{ bomLabel(scope.row.bomId) }}</template>
            </el-table-column>
            <el-table-column label="穴数" width="70" align="center">
              <template #default="scope">{{ scope.row.cavityCount ?? '-' }}</template>
            </el-table-column>
            <el-table-column label="标准循环(s)" width="100" align="right">
              <template #default="scope">{{ num(scope.row.standardCycleTime, 3) }}</template>
            </el-table-column>
            <el-table-column label="默认" width="70" align="center">
              <template #default="scope">
                <el-tag v-if="scope.row.isDefault === 1" size="small" type="warning">默认</el-tag>
                <span v-else>-</span>
              </template>
            </el-table-column>
            <el-table-column label="状态" width="70" align="center">
              <template #default="scope">
                <el-tag size="small" :type="scope.row.enabled === 1 ? 'success' : 'info'">
                  {{ scope.row.enabled === 1 ? '启用' : '停用' }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="有效期" width="170" align="center">
              <template #default="scope">{{ scope.row.effectiveDate || '-' }} ~ {{ scope.row.expiryDate || '长期' }}</template>
            </el-table-column>
            <el-table-column label="操作" width="120" align="center" fixed="right">
              <template #default="scope">
                <el-button link type="primary" @click="handleEditProduct(scope.row)" v-hasPermi="['tooling:mold:product:edit']">
                  编辑
                </el-button>
                <el-button link type="danger" @click="handleDeleteProduct(scope.row)" v-hasPermi="['tooling:mold:product:remove']">
                  删除
                </el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>

        <el-tab-pane label="组件" name="components">
          <div class="tab-toolbar">
            <el-button
              type="primary"
              plain
              icon="Plus"
              :disabled="!detail.mold.id"
              @click="handleAddComponent"
              v-hasPermi="['tooling:mold:component:add']"
            >
              新增组件
            </el-button>
          </div>
          <el-empty v-if="!detail.components || detail.components.length === 0" description="暂无组件" :image-size="70" />
          <el-table v-else :data="detail.components" border size="small">
            <el-table-column label="组件编号" prop="componentCode" width="120" show-overflow-tooltip />
            <el-table-column label="组件名称" prop="componentName" min-width="140" show-overflow-tooltip />
            <el-table-column label="类型" prop="componentType" width="100" show-overflow-tooltip />
            <el-table-column label="规格" prop="specification" min-width="140" show-overflow-tooltip />
            <el-table-column label="数量" width="70" align="right">
              <template #default="scope">{{ num(scope.row.quantity) }}</template>
            </el-table-column>
            <el-table-column label="设计寿命" width="100" align="right">
              <template #default="scope">{{ num(scope.row.designLife) }}</template>
            </el-table-column>
            <el-table-column label="当前寿命" width="100" align="right">
              <template #default="scope">{{ num(scope.row.currentLife) }}</template>
            </el-table-column>
            <el-table-column label="状态" width="80" align="center">
              <template #default="scope">
                <el-tag size="small" :type="moldComponentStatusTagType(scope.row.status)">
                  {{ componentStatusLabel(scope.row.status) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="120" align="center" fixed="right">
              <template #default="scope">
                <el-button link type="primary" @click="handleEditComponent(scope.row)" v-hasPermi="['tooling:mold:component:edit']">
                  编辑
                </el-button>
                <el-button link type="danger" @click="handleDeleteComponent(scope.row)" v-hasPermi="['tooling:mold:component:remove']">
                  删除
                </el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>

        <el-tab-pane label="附件" name="files">
          <div class="tab-toolbar">
            <el-button
              type="primary"
              plain
              icon="Upload"
              :disabled="!detail.mold.id"
              @click="handleAddFile"
              v-hasPermi="['tooling:mold:file:manage']"
            >
              上传附件
            </el-button>
          </div>
          <el-empty v-if="!detail.files || detail.files.length === 0" description="暂无附件" :image-size="70" />
          <el-table v-else :data="detail.files" border size="small">
            <el-table-column label="文件名" min-width="200" show-overflow-tooltip>
              <template #default="scope">
                <el-link v-if="scope.row.fileUrl" type="primary" :href="baseUrl + scope.row.fileUrl" target="_blank" rel="noopener noreferrer">
                  {{ scope.row.fileName }}
                </el-link>
                <span v-else>{{ scope.row.fileName }}</span>
              </template>
            </el-table-column>
            <el-table-column label="分类" width="80" align="center">
              <template #default="scope">{{ fileCategoryLabel(scope.row.fileCategory) }}</template>
            </el-table-column>
            <el-table-column label="大小" width="90" align="right">
              <template #default="scope">{{ fileSizeText(scope.row.fileSize) }}</template>
            </el-table-column>
            <el-table-column label="版本" prop="versionNo" width="80" align="center" />
            <el-table-column label="上传人" prop="createBy" width="90" />
            <el-table-column label="上传时间" prop="createTime" width="160" />
            <el-table-column label="操作" width="80" align="center" fixed="right">
              <template #default="scope">
                <el-button link type="danger" @click="handleDeleteFile(scope.row)" v-hasPermi="['tooling:mold:file:manage']">
                  删除
                </el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>

        <el-tab-pane label="寿命台账" name="life">
          <div class="life-summary">
            <el-descriptions :column="4" border size="small">
              <el-descriptions-item label="寿命方式">
                {{ dictLabel(erp_mold_life_method, detail.mold.lifeMethod) }}
              </el-descriptions-item>
              <el-descriptions-item label="设计寿命">
                {{ num(detail.mold.designLife) }} {{ detail.mold.lifeUnit || '' }}
              </el-descriptions-item>
              <el-descriptions-item label="已使用">
                {{ num(detail.mold.currentLife) }} {{ detail.mold.lifeUnit || '' }}
              </el-descriptions-item>
              <el-descriptions-item label="剩余">
                {{ num(detail.mold.remainingLife) }} {{ detail.mold.lifeUnit || '' }}
              </el-descriptions-item>
            </el-descriptions>
            <div class="life-rate">
              <span class="life-rate-label">寿命率</span>
              <el-progress
                :percentage="lifeRate(detail.mold)"
                :color="lifeProgressColor(detail.mold.lifeRate)"
                :stroke-width="10"
                :format="lifeRateFormat"
                style="flex: 1"
              />
              <el-tag size="small" :type="moldWarningLevelTagType(detail.mold.lifeWarningLevel)">
                {{ warningLabel(detail.mold.lifeWarningLevel) }}
              </el-tag>
            </div>
            <div class="life-extra">
              提醒寿命值：{{ num(detail.mold.warningLife) }} {{ detail.mold.lifeUnit || '' }}
              <span class="divider">|</span>
              放行额度：{{ num(detail.mold.lifeReleaseQty) }} {{ detail.mold.lifeUnit || '' }}
            </div>
          </div>

          <div class="section-title">变化记录（最近 {{ detail.lifeRecords?.length || 0 }} 条）</div>
          <el-empty v-if="!detail.lifeRecords || detail.lifeRecords.length === 0" description="暂无寿命记录" :image-size="70" />
          <el-table v-else :data="detail.lifeRecords" border size="small">
            <el-table-column label="变动类型" width="100" align="center">
              <template #default="scope">{{ changeTypeLabel(scope.row.changeType) }}</template>
            </el-table-column>
            <el-table-column label="变化量" width="100" align="right">
              <template #default="scope">
                <span :class="changeQtyClass(scope.row.changeQty)">{{ num(scope.row.changeQty, 3) }}</span>
              </template>
            </el-table-column>
            <el-table-column label="变动前 → 变动后" width="150" align="center">
              <template #default="scope">{{ num(scope.row.beforeLife) }} → {{ num(scope.row.afterLife) }}</template>
            </el-table-column>
            <el-table-column label="来源" width="90" align="center">
              <template #default="scope">{{ sourceTypeLabel(scope.row.sourceType) }}</template>
            </el-table-column>
            <el-table-column label="原因/引用" min-width="150" show-overflow-tooltip>
              <template #default="scope">{{ scope.row.reason || scope.row.sourceRef || '-' }}</template>
            </el-table-column>
            <el-table-column label="操作人" prop="createBy" width="90" />
            <el-table-column label="时间" prop="createTime" width="160" />
          </el-table>
        </el-tab-pane>

        <el-tab-pane label="状态与位置日志" name="logs">
          <div class="section-title">状态历史（最近 {{ detail.statusLogs?.length || 0 }} 条）</div>
          <el-empty v-if="!detail.statusLogs || detail.statusLogs.length === 0" description="暂无状态变更记录" :image-size="70" />
          <el-table v-else :data="detail.statusLogs" border size="small">
            <el-table-column label="状态变化" min-width="180" align="center">
              <template #default="scope">
                <dict-tag :options="erp_mold_status" :value="scope.row.beforeStatus" />
                <span class="arrow">→</span>
                <dict-tag :options="erp_mold_status" :value="scope.row.afterStatus" />
              </template>
            </el-table-column>
            <el-table-column label="来源" width="90" align="center">
              <template #default="scope">{{ sourceTypeLabel(scope.row.sourceType) }}</template>
            </el-table-column>
            <el-table-column label="变更原因" prop="changeReason" min-width="160" show-overflow-tooltip />
            <el-table-column label="操作人" prop="createBy" width="90" />
            <el-table-column label="时间" prop="createTime" width="160" />
          </el-table>

          <div class="section-title">位置历史（最近 {{ detail.locationLogs?.length || 0 }} 条）</div>
          <el-empty v-if="!detail.locationLogs || detail.locationLogs.length === 0" description="暂无位置变更记录" :image-size="70" />
          <el-table v-else :data="detail.locationLogs" border size="small">
            <el-table-column label="原地点" prop="beforeSiteName" min-width="150" show-overflow-tooltip />
            <el-table-column label="新地点" prop="afterSiteName" min-width="150" show-overflow-tooltip />
            <el-table-column label="变更原因" prop="changeReason" min-width="140" show-overflow-tooltip />
            <el-table-column label="操作人" prop="createBy" width="90" />
            <el-table-column label="时间" prop="createTime" width="160" />
          </el-table>
        </el-tab-pane>
      </el-tabs>
    </div>

    <MoldOwnershipDialog ref="ownershipDialogRef" @success="handleOperated" />
    <MoldSiteDialog ref="siteDialogRef" @success="handleOperated" />
    <MoldScrapDialog ref="scrapDialogRef" @success="handleOperated" />
    <MoldProductDialog ref="productDialogRef" @success="handleOperated" />
    <MoldComponentDialog ref="componentDialogRef" @success="handleOperated" />
    <MoldFileDialog ref="fileDialogRef" @success="handleOperated" />
  </el-drawer>
</template>

<style scoped>
.summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}
.mold-code {
  font-size: 18px;
  font-weight: 600;
  color: #303133;
}
.mold-name {
  margin-left: 10px;
  color: #606266;
}
.summary-tags {
  display: flex;
  align-items: center;
  gap: 8px;
}
.summary-tags .el-button + .el-button {
  margin-left: 0;
}
.life-summary {
  margin-bottom: 8px;
}
.life-rate {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 12px;
}
.life-rate-label {
  color: #606266;
  font-size: 13px;
}
.life-extra {
  margin-top: 8px;
  color: #909399;
  font-size: 12px;
}
.life-extra .divider {
  margin: 0 8px;
}
.section-title {
  margin: 16px 0 8px;
  font-weight: 600;
  color: #303133;
}
.arrow {
  margin: 0 6px;
  color: #909399;
}
.qty-consume {
  color: #f56c6c;
}
.qty-increase {
  color: #67c23a;
}
.tab-toolbar {
  display: flex;
  justify-content: flex-end;
  margin-bottom: 8px;
}
</style>
