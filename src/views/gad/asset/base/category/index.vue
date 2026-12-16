<template>
  <div class="app-container">
    <el-alert
      type="info"
      :closable="false"
      show-icon
      title="资产分类字典只回答「这项固定资产属于哪一类」；部门归属、存放地点、保管人、点检维修、模具寿命等业务分别由对应模块承担。"
      style="margin-bottom: 12px"
    />

    <el-row :gutter="12">
      <!-- 左侧：分类目录树 -->
      <el-col :span="8">
        <el-card shadow="never">
          <template #header>
            <div class="panel-header">
              <span class="panel-title">固定资产分类目录</span>
              <span class="panel-sub">独立字典，不复用物料分类 / 设备类型 / 系统通用字典</span>
            </div>
          </template>

          <div class="tree-filters">
            <el-input
              v-model="filter.keyword"
              placeholder="搜索分类编码 / 名称"
              clearable
              style="flex: 1"
              @keyup.enter="loadTree"
              @clear="loadTree"
            />
            <el-select v-model="filter.status" placeholder="全部状态" clearable style="width: 110px" @change="loadTree">
              <el-option label="启用" :value="1" />
              <el-option label="停用" :value="0" />
            </el-select>
          </div>

          <div class="tree-actions">
            <el-button v-hasPermi="['asset:category:add']" type="primary" plain icon="Plus" @click="startCreateRoot">
              新增一级
            </el-button>
            <el-button icon="Refresh" @click="loadTree">刷新</el-button>
            <el-button v-hasRole="['admin']" icon="Upload" :loading="importing" @click="handleImportNational">
              导入国标
            </el-button>
          </div>

          <el-tree
            ref="treeRef"
            v-loading="loading"
            :data="treeData"
            :props="{ label: 'categoryName', children: 'children' }"
            node-key="id"
            highlight-current
            default-expand-all
            :expand-on-click-node="false"
            class="category-tree"
            @node-click="handleNodeClick"
          >
            <template #default="scope">
              <div class="tree-node-row">
                <div class="node-left">
                  <span class="node-code">{{ scope.data.categoryCode }}</span>
                  <span class="node-name" :class="{ disabled: scope.data.status === 0 }">
                    {{ scope.data.categoryName }}
                  </span>
                </div>
                <div class="node-right">
                  <el-tag v-if="scope.data.isLeaf === 1" size="small" effect="plain" type="success">末级</el-tag>
                  <el-tag v-if="scope.data.status === 0" size="small" type="danger">停用</el-tag>
                </div>
              </div>
            </template>
          </el-tree>
        </el-card>
      </el-col>

      <!-- 右侧：分类信息 / 默认折旧规则 / 使用情况 -->
      <el-col :span="16">
        <el-card v-if="mode === 'create' || selected" shadow="never">
          <template #header>
            <div class="detail-header">
              <div class="detail-title">
                <span class="node-code">{{ mode === 'create' ? 'NEW' : selected?.categoryCode }}</span>
                <span class="detail-name">{{ headerTitle }}</span>
                <el-tag v-if="mode === 'view'" :type="selected?.status === 1 ? 'success' : 'danger'" size="small">
                  {{ selected?.status === 1 ? '启用' : '停用' }}
                </el-tag>
                <el-tag v-if="mode === 'view' && selected?.isLeaf !== 1" size="small" effect="plain">非末级</el-tag>
              </div>
              <div class="detail-actions">
                <template v-if="mode === 'view'">
                  <el-button v-hasPermi="['asset:category:add']" type="primary" plain @click="startCreateChild">
                    新增下级
                  </el-button>
                  <el-button v-hasPermi="['asset:category:edit']" @click="openMove">移动节点</el-button>
                  <el-button
                    v-if="selected?.status === 1"
                    v-hasPermi="['asset:category:edit']"
                    type="warning"
                    plain
                    @click="toggleStatus(0)"
                  >
                    停用
                  </el-button>
                  <el-button v-else v-hasPermi="['asset:category:edit']" type="success" plain @click="toggleStatus(1)">
                    启用
                  </el-button>
                  <el-button v-hasPermi="['asset:category:remove']" type="danger" plain @click="handleDelete">
                    删除
                  </el-button>
                </template>
                <el-button v-else @click="cancelCreate">取消新增</el-button>
              </div>
            </div>
          </template>

          <el-tabs v-model="activeTab">
            <!-- 分类信息 -->
            <el-tab-pane label="分类信息" name="info">
              <el-form ref="formRef" :model="form" :rules="rules" label-width="96px" class="category-form">
                <el-row :gutter="16">
                  <el-col :span="12">
                    <el-form-item label="分类编码" prop="categoryCode">
                      <el-input
                        v-model="form.categoryCode"
                        :placeholder="mode === 'create' ? '留空自动生成（下级为上级编码+两位序号）' : '如 FA_PRODUCTION_CNC'"
                        maxlength="50"
                        :disabled="codeLocked"
                      />
                      <div v-if="codeLocked" class="field-tip">该分类已被资产引用，编码不允许修改。</div>
                      <div v-else-if="mode === 'create'" class="field-tip">
                        留空自动生成：一级分类分配 A~Z 字母，下级为「上级编码+两位序号」；也可手工填写（大写字母开头）。
                      </div>
                    </el-form-item>
                  </el-col>
                  <el-col :span="12">
                    <el-form-item label="分类名称" prop="categoryName">
                      <el-input v-model="form.categoryName" placeholder="如 CNC加工中心" maxlength="100" />
                    </el-form-item>
                  </el-col>
                  <el-col :span="12">
                    <el-form-item label="国标编码">
                      <el-input v-model="form.nationalCode" placeholder="如 A01010100，可留空" maxlength="20" />
                      <div class="field-tip">对应分类字典「分类说明」列的国标码；企业自行补充的细类可留空。</div>
                    </el-form-item>
                  </el-col>
                  <el-col :span="12">
                    <el-form-item label="上级分类">
                      <el-input :model-value="parentLabel" disabled />
                    </el-form-item>
                  </el-col>
                  <el-col :span="12">
                    <el-form-item label="分类层级">
                      <el-input :model-value="levelLabel" disabled />
                    </el-form-item>
                  </el-col>
                  <el-col :span="12">
                    <el-form-item label="排序号">
                      <el-input-number v-model="form.sortOrder" :min="0" :max="9999" controls-position="right" style="width: 100%" />
                    </el-form-item>
                  </el-col>
                  <el-col :span="12">
                    <el-form-item label="末级分类">
                      <el-input :model-value="leafLabel" disabled />
                    </el-form-item>
                  </el-col>
                  <el-col :span="24">
                    <el-form-item label="分类说明">
                      <el-input
                        v-model="form.description"
                        type="textarea"
                        :rows="2"
                        maxlength="500"
                        placeholder="描述该类固定资产的归档口径，例如：用于生产厂房类固定资产"
                      />
                    </el-form-item>
                  </el-col>
                  <el-col :span="24">
                    <el-form-item label="备注">
                      <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="500" />
                    </el-form-item>
                  </el-col>
                </el-row>
                <el-form-item>
                  <el-button type="primary" :loading="saving" @click="handleSave">保存分类</el-button>
                  <el-button @click="mode === 'create' ? cancelCreate() : loadDetail(selected?.id)">
                    重置
                  </el-button>
                </el-form-item>
              </el-form>
            </el-tab-pane>

            <!-- 默认折旧规则 -->
            <el-tab-pane label="默认折旧规则" name="depreciation" :disabled="mode === 'create'">
              <el-alert
                type="warning"
                :closable="false"
                show-icon
                title="此处仅为新建资产带出的默认值；资产档案保存自己的实际折旧参数，修改此处不会回写已建档资产。"
                style="margin-bottom: 12px"
              />
              <el-alert
                v-if="detail?.depreciation?.configured === false"
                type="error"
                :closable="false"
                show-icon
                title="该分类尚未配置完整的默认折旧参数：资产建档时将要求人工填写预计使用年限与净残值率。"
                style="margin-bottom: 12px"
              />
              <el-alert
                v-if="selected?.isLeaf !== 1"
                type="info"
                :closable="false"
                show-icon
                title="只有末级分类可以配置默认折旧规则。"
                style="margin-bottom: 12px"
              />

              <el-form label-width="140px" class="depreciation-form">
                <el-form-item label="启用默认折旧规则">
                  <el-switch v-model="depreciationForm.enabled" :active-value="1" :inactive-value="0" />
                </el-form-item>
                <el-form-item label="折旧方法" required>
                  <el-select
                    v-model="depreciationForm.depreciationMethod"
                    :disabled="selected?.isLeaf !== 1"
                    style="width: 260px"
                  >
                    <el-option label="平均年限法（STRAIGHT_LINE）" value="STRAIGHT_LINE" />
                  </el-select>
                  <div class="field-tip">第一版仅开放平均年限法，其他方法作为预留枚举不进入正式折旧计算。</div>
                </el-form-item>
                <el-form-item label="预计使用年限（月）" required>
                  <el-input-number
                    v-model="depreciationForm.usefulLifeMonths"
                    :min="1"
                    :max="1200"
                    :disabled="selected?.isLeaf !== 1"
                    controls-position="right"
                    style="width: 180px"
                  />
                  <div class="field-tip">需财务确认后再配置，系统不提供未经确认的默认年限。</div>
                </el-form-item>
                <el-form-item label="预计净残值率（%）" required>
                  <el-input-number
                    v-model="depreciationForm.residualRate"
                    :min="0"
                    :max="100"
                    :precision="4"
                    :step="0.5"
                    :disabled="selected?.isLeaf !== 1"
                    controls-position="right"
                    style="width: 180px"
                  />
                </el-form-item>
                <el-form-item label="年折旧率">
                  <el-input :model-value="annualRateLabel" disabled style="width: 180px" />
                  <div class="field-tip">
                    按 (1 - 净残值率) ÷ 使用年数 计算，保存后由后端重算入库。
                    <span v-if="storedRateLabel">当前库内值：{{ storedRateLabel }}</span>
                  </div>
                </el-form-item>
                <el-form-item label="折旧起算规则" required>
                  <el-select
                    v-model="depreciationForm.depreciationStartRule"
                    :disabled="selected?.isLeaf !== 1"
                    style="width: 260px"
                  >
                    <el-option
                      v-for="item in erp_asset_depreciation_start_rule"
                      :key="item.value"
                      :label="item.label"
                      :value="item.value"
                    />
                  </el-select>
                </el-form-item>
                <el-form-item label="备注">
                  <el-input
                    v-model="depreciationForm.remark"
                    type="textarea"
                    :rows="2"
                    maxlength="500"
                    :disabled="selected?.isLeaf !== 1"
                  />
                </el-form-item>
                <el-form-item>
                  <el-button
                    type="primary"
                    :loading="depreciationSaving"
                    :disabled="selected?.isLeaf !== 1"
                    @click="handleSaveDepreciation"
                  >
                    保存默认折旧规则
                  </el-button>
                </el-form-item>
              </el-form>
            </el-tab-pane>

            <!-- 使用情况 -->
            <el-tab-pane label="使用情况" name="usage" :disabled="mode === 'create'">
              <el-descriptions :column="3" border size="small" style="margin-bottom: 12px">
                <el-descriptions-item label="分类编码">{{ selected?.categoryCode }}</el-descriptions-item>
                <el-descriptions-item label="分类名称">{{ selected?.categoryName }}</el-descriptions-item>
                <el-descriptions-item label="引用资产数">{{ usage?.assetCount ?? detail?.assetCount ?? 0 }}</el-descriptions-item>
              </el-descriptions>
              <el-table v-loading="usageLoading" :data="usage?.assets || []" size="small" border>
                <el-table-column label="资产编号" prop="assetCode" width="150" />
                <el-table-column label="资产名称" prop="assetName" min-width="160" show-overflow-tooltip />
                <el-table-column label="状态" width="90" align="center">
                  <template #default="scope">
                    <dict-tag :options="erp_asset_status" :value="scope.row.assetStatus" />
                  </template>
                </el-table-column>
                <el-table-column label="原值" width="120" align="right">
                  <template #default="scope">{{ money(scope.row.originalValue) }}</template>
                </el-table-column>
                <el-table-column label="净值" width="120" align="right">
                  <template #default="scope">{{ money(scope.row.netValue) }}</template>
                </el-table-column>
                <template #empty>
                  <el-empty description="该分类暂无资产引用" :image-size="70" />
                </template>
              </el-table>
              <div class="field-tip" style="margin-top: 8px">
                已被资产引用的分类不能删除，只能停用；停用后历史资产档案仍可正常查询。
              </div>
            </el-tab-pane>
          </el-tabs>
        </el-card>

        <el-card v-else shadow="never">
          <el-empty description="请在左侧分类树中选择一个分类节点查看详情与配置" />
        </el-card>
      </el-col>
    </el-row>

    <!-- 折旧口径：税法最低年限参考，不参与计算 -->
    <el-card shadow="never" class="policy-card">
      <template #header>
        <div class="panel-header">
          <span class="panel-title">固定资产折旧口径（税法口径）</span>
          <span class="panel-sub">
            仅作分类配置与资产建档的口径参考；实际折旧参数以资产档案为准，会计年限可不同于税法最低年限
          </span>
        </div>
      </template>
      <el-table :data="policy?.categories || []" size="small" border>
        <el-table-column label="资产类别（税法口径）" prop="assetType" min-width="220" show-overflow-tooltip />
        <el-table-column label="最低折旧/摊销年限" prop="minYears" width="180" />
        <el-table-column label="年折旧率（残值5%）" width="150" align="right">
          <template #default="scope">{{ formatRate(scope.row.annualRate) }}</template>
        </el-table-column>
        <el-table-column label="政策依据" prop="policyBasis" min-width="240" show-overflow-tooltip />
        <template #empty>
          <el-empty description="折旧口径暂不可用" :image-size="60" />
        </template>
      </el-table>
      <div v-if="(policy?.rules || []).length > 0" class="policy-rules">
        <div v-for="rule in policy?.rules || []" :key="rule.title" class="policy-rule">
          <el-tag size="small" effect="plain" type="info" class="policy-rule-title">{{ rule.title }}</el-tag>
          <span class="policy-rule-desc">{{ rule.description }}</span>
          <span class="policy-rule-basis">{{ rule.policyBasis }}</span>
        </div>
      </div>
      <div v-if="policy?.source" class="field-tip" style="margin-top: 8px">
        口径来源：{{ policy.source }}
      </div>
    </el-card>

    <!-- 移动节点 -->
    <el-dialog v-model="moveVisible" title="移动分类节点" width="460px" append-to-body>
      <el-alert
        type="warning"
        :closable="false"
        show-icon
        title="移动会重算该节点及全部下级的层级与路径；不能移动到自身或下级分类下面。"
        style="margin-bottom: 12px"
      />
      <el-form label-width="96px">
        <el-form-item label="当前分类">
          <el-input :model-value="selected ? selected.categoryCode + ' ' + selected.categoryName : ''" disabled />
        </el-form-item>
        <el-form-item label="目标上级">
          <el-tree-select
            v-model="moveForm.parentId"
            :data="moveOptions"
            :props="{ label: 'categoryName', value: 'id', children: 'children' }"
            node-key="id"
            check-strictly
            filterable
            clearable
            placeholder="留空表示移动为一级分类"
            style="width: 100%"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="moveVisible = false">取消</el-button>
        <el-button type="primary" :loading="moving" @click="confirmMove">确定移动</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts" name="AssetCategory">
/**
 * 固定资产分类字典
 *
 * - 左树右详情：分类信息 / 分类默认折旧规则 / 分类使用情况
 * - 数据库支持无限层级，业务上限由后端 AssetCategoryConstants.MAX_LEVEL 控制（建议五级）
 * - 分类编码独立于资产编号；已被资产引用后编码不可改，分类不可删除只能停用
 * - 默认折旧规则只作为新建资产的带出值，资产档案保存自己的实际折旧参数
 * - 本页不承担部门/地点/保管人/点检/模具业务
 */
import { ElMessageBox } from 'element-plus'
import {
  addCategory,
  changeCategoryStatus,
  delCategory,
  getCategory,
  getCategoryTree,
  getCategoryUsage,
  getDepreciationPolicy,
  importNationalCategories,
  moveCategory,
  saveCategoryDepreciation,
  updateCategory,
} from '@/api/gad/asset/base/category'
import type {
  AssetCategory,
  AssetCategoryDepreciation,
  AssetCategoryDetail,
  AssetCategoryForm,
  AssetCategoryNode,
  AssetCategoryUsage,
  AssetDepreciationPolicy,
} from '@/types/api/gad/asset/base/category'

const { proxy } = getCurrentInstance()
const { erp_asset_status, erp_asset_depreciation_start_rule } = useDict(
  'erp_asset_status',
  'erp_asset_depreciation_start_rule',
)

const loading = ref(false)
const saving = ref(false)
const depreciationSaving = ref(false)
const moving = ref(false)
const usageLoading = ref(false)
const importing = ref(false)

const treeData = ref<AssetCategoryNode[]>([])
const selected = ref<AssetCategoryNode>()
const detail = ref<AssetCategoryDetail>()
const usage = ref<AssetCategoryUsage>()
const policy = ref<AssetDepreciationPolicy>()
const mode = ref<'view' | 'create'>('view')
const activeTab = ref('info')
const treeRef = ref()
const formRef = ref()

const moveVisible = ref(false)
const moveOptions = ref<AssetCategoryNode[]>([])
const moveForm = reactive<{ id?: string; parentId?: string }>({})

// 默认只看启用分类：导入国标后停用的旧模板不占满树，需要时用状态下拉切换为全部/停用
const filter = reactive<{ keyword: string; status?: number }>({ keyword: '', status: 1 })

const form = reactive<AssetCategoryForm>({})

const depreciationForm = reactive<AssetCategoryDepreciation>({
  enabled: 1,
  depreciationMethod: 'STRAIGHT_LINE',
  depreciationStartRule: 'NEXT_MONTH',
})

const rules = computed(() => ({
  categoryName: [{ required: true, message: '分类名称不能为空', trigger: 'blur' }],
}))

/** 创建模式下的父节点（用于展示上级名称与层级） */
const createParent = computed<AssetCategoryNode | undefined>(() => {
  if (mode.value !== 'create' || !form.parentId) return undefined
  return flattenTree(treeData.value).find((node) => node.id === form.parentId)
})

/** 已被资产引用后分类编码锁定 */
const codeLocked = computed(() => mode.value === 'view' && Number(detail.value?.assetCount ?? 0) > 0)

const headerTitle = computed(() => {
  if (mode.value === 'create') {
    return form.parentId ? '新增下级分类' : '新增一级分类'
  }
  return selected.value?.categoryName || ''
})

const parentLabel = computed(() => {
  if (mode.value === 'create') {
    const parent = createParent.value
    return parent ? parent.categoryCode + ' ' + parent.categoryName : '—（一级分类）'
  }
  const parent = selected.value?.parentId
    ? flattenTree(treeData.value).find((node) => node.id === selected.value?.parentId)
    : undefined
  return parent ? parent.categoryCode + ' ' + parent.categoryName : '—（一级分类）'
})

const levelLabel = computed(() => {
  if (mode.value === 'create') {
    return createParent.value ? '第 ' + (createParent.value.categoryLevel || 1) + ' 级的下级' : '第 1 级'
  }
  return selected.value?.categoryLevel ? '第 ' + selected.value.categoryLevel + ' 级' : '-'
})

const leafLabel = computed(() => {
  if (mode.value === 'create') return '新增后自动成为末级分类'
  return selected.value?.isLeaf === 1 ? '是（可用于资产建档）' : '否（存在下级分类）'
})

/** 按当前表单的年限与残值率实时计算年折旧率（与后端 AssetDepreciationRates 同口径） */
const annualRateLabel = computed(() => {
  const months = Number(depreciationForm.usefulLifeMonths)
  const residual = Number(depreciationForm.residualRate)
  if (!months || months <= 0 || Number.isNaN(residual)) return '—'
  const rate = (1 - residual / 100) / (months / 12)
  return (rate * 100).toFixed(4) + '%'
})

/** 库内已存的年折旧率（国标导入时预置），用于对照管理员改了年限之后的计算值 */
const storedRateLabel = computed(() => {
  const stored = depreciationForm.annualDepreciationRate
  if (stored === undefined || stored === null) return ''
  return (Number(stored) * 100).toFixed(4) + '%'
})

/** 口径表中的年折旧率是小数形式（0.0475），转成百分比展示 */
function formatRate(value?: string): string {
  if (!value) return '—'
  const num = Number(value)
  if (Number.isNaN(num)) return value
  return (num * 100).toFixed(4).replace(/0+$/, '').replace(/\.$/, '') + '%'
}

function money(value?: number): string {
  return Number(value ?? 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function flattenTree(nodes: AssetCategoryNode[], result: AssetCategoryNode[] = []): AssetCategoryNode[] {
  nodes.forEach((node) => {
    result.push(node)
    if (node.children && node.children.length > 0) {
      flattenTree(node.children, result)
    }
  })
  return result
}

/** 移动候选：排除被移动节点及其整棵子树，避免形成环 */
function buildMoveOptions(nodes: AssetCategoryNode[], excludeId?: string): AssetCategoryNode[] {
  const result: AssetCategoryNode[] = []
  nodes.forEach((node) => {
    if (excludeId && node.id === excludeId) return
    result.push({
      ...node,
      children: node.children ? buildMoveOptions(node.children, excludeId) : [],
    })
  })
  return result
}

function loadTree(): Promise<void> {
  loading.value = true
  return getCategoryTree({ keyword: filter.keyword || undefined, status: filter.status })
    .then((res) => {
      treeData.value = res.data || []
    })
    .catch(() => {
      treeData.value = []
    })
    .finally(() => {
      loading.value = false
    })
}

function loadDetail(id?: string) {
  if (!id) return
  getCategory(id)
    .then((res) => {
      const data = res.data
      if (!data) return
      detail.value = data
      selected.value = data.category as AssetCategoryNode
      fillForm(data.category)
      fillDepreciation(data.depreciation)
      if (activeTab.value === 'usage') {
        loadUsage(id)
      }
    })
    .catch(() => undefined)
}

function fillForm(category?: AssetCategory) {
  Object.assign(form, {
    id: category?.id,
    parentId: category?.parentId,
    categoryCode: category?.categoryCode || '',
    nationalCode: category?.nationalCode || '',
    categoryName: category?.categoryName || '',
    sortOrder: category?.sortOrder ?? 0,
    status: category?.status ?? 1,
    description: category?.description || '',
    remark: category?.remark || '',
  })
}

function fillDepreciation(rule?: AssetCategoryDepreciation) {
  Object.assign(depreciationForm, {
    categoryId: rule?.categoryId || selected.value?.id,
    enabled: rule?.enabled ?? 1,
    depreciationMethod: rule?.depreciationMethod || 'STRAIGHT_LINE',
    usefulLifeMonths: rule?.usefulLifeMonths ?? undefined,
    residualRate: rule?.residualRate ?? undefined,
    annualDepreciationRate: rule?.annualDepreciationRate ?? undefined,
    depreciationStartRule: rule?.depreciationStartRule || 'NEXT_MONTH',
    remark: rule?.remark || '',
  })
}

function handleNodeClick(node: AssetCategoryNode) {
  mode.value = 'view'
  activeTab.value = 'info'
  usage.value = undefined
  detail.value = undefined
  selected.value = node
  loadDetail(node.id)
}

function startCreateRoot() {
  startCreate(undefined)
}

function startCreateChild() {
  if (!selected.value) return
  if (selected.value.status !== 1) {
    proxy?.$modal.msgWarning('上级分类已停用，不能新增下级分类')
    return
  }
  startCreate(selected.value.id)
}

function startCreate(parentId?: string) {
  mode.value = 'create'
  activeTab.value = 'info'
  delete form.id
  Object.assign(form, {
    parentId,
    categoryCode: '',
    nationalCode: '',
    categoryName: '',
    sortOrder: 0,
    status: 1,
    description: '',
    remark: '',
  })
  formRef.value?.clearValidate()
}

function cancelCreate() {
  mode.value = 'view'
  if (selected.value) {
    loadDetail(selected.value.id)
  }
}

async function handleSave() {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return
  saving.value = true
  const payload: AssetCategoryForm = {
    id: form.id,
    parentId: form.parentId,
    categoryCode: form.categoryCode?.trim() || undefined,
    nationalCode: form.nationalCode?.trim() || undefined,
    categoryName: form.categoryName?.trim(),
    sortOrder: form.sortOrder ?? 0,
    description: form.description || undefined,
    remark: form.remark || undefined,
  }
  try {
    if (mode.value === 'create') {
      const res = await addCategory(payload)
      const newId = res.data
      proxy?.$modal.msgSuccess('分类新增成功')
      mode.value = 'view'
      await loadTree()
      loadDetail(newId)
    } else {
      await updateCategory(payload)
      proxy?.$modal.msgSuccess('分类修改成功')
      await loadTree()
      loadDetail(form.id)
    }
  } catch {
    // 业务校验失败时的提示由请求拦截器统一弹出，此处不再重复提示
  } finally {
    saving.value = false
  }
}

function toggleStatus(targetStatus: number) {
  const node = selected.value
  if (!node?.id) return
  const actionText = targetStatus === 0 ? '停用' : '启用'
  ElMessageBox.confirm(
    '确认' + actionText + '分类「' + node.categoryCode + ' ' + node.categoryName + '」？' +
      (targetStatus === 0
        ? '停用前需先停用全部下级分类，停用后不能再用于新建资产。'
        : '启用前需保证上级分类已启用。'),
    actionText + '确认',
    { type: 'warning', confirmButtonText: '确定', cancelButtonText: '取消' },
  )
    .then(() =>
      changeCategoryStatus({ id: node.id as string, status: targetStatus }).then(() => {
        proxy?.$modal.msgSuccess('分类已' + actionText)
        return loadTree().then(() => loadDetail(node.id))
      }),
    )
    .catch(() => undefined)
}

function handleDelete() {
  const node = selected.value
  if (!node?.id) return
  ElMessageBox.confirm(
    '确认删除分类「' + node.categoryCode + ' ' + node.categoryName + '」？' +
      '存在下级分类或已被资产引用时将被系统拒绝，此类情况请改用停用。',
    '删除确认',
    { type: 'warning', confirmButtonText: '确定', cancelButtonText: '取消' },
  )
    .then(() => {
      delCategory(node.id as string).then(() => {
        proxy?.$modal.msgSuccess('分类已删除')
        selected.value = undefined
        detail.value = undefined
        usage.value = undefined
        loadTree()
      })
    })
    .catch(() => undefined)
}

function openMove() {
  if (!selected.value) return
  moveForm.id = selected.value.id
  moveForm.parentId = selected.value.parentId
  moveOptions.value = buildMoveOptions(treeData.value, selected.value.id)
  moveVisible.value = true
}

function confirmMove() {
  const id = moveForm.id
  if (!id) return
  moving.value = true
  moveCategory({ id, parentId: moveForm.parentId })
    .then(() => {
      proxy?.$modal.msgSuccess('分类已移动，已重算子树层级与路径')
      moveVisible.value = false
      return loadTree().then(() => loadDetail(id))
    })
    .catch(() => undefined)
    .finally(() => {
      moving.value = false
    })
}

function loadUsage(id: string) {
  usageLoading.value = true
  getCategoryUsage(id)
    .then((res) => {
      usage.value = res.data
    })
    .catch(() => {
      usage.value = undefined
    })
    .finally(() => {
      usageLoading.value = false
    })
}

/** 默认折旧规则保存：仅末级分类；启用时要求年限/残值率/方法与起算规则齐全 */
async function handleSaveDepreciation() {
  if (!selected.value || selected.value.isLeaf !== 1) {
    proxy?.$modal.msgWarning('只有末级分类可以配置默认折旧规则')
    return
  }
  // 参数始终必填：关闭「启用」只表示不再向新建资产带出默认值，规则本身仍保留
  if (!depreciationForm.depreciationMethod) {
    proxy?.$modal.msgError('请选择折旧方法')
    return
  }
  if (!depreciationForm.usefulLifeMonths || depreciationForm.usefulLifeMonths < 1) {
    proxy?.$modal.msgError('预计使用年限必须大于 0 个月')
    return
  }
  if (depreciationForm.residualRate === undefined || depreciationForm.residualRate === null) {
    proxy?.$modal.msgError('预计净残值率不能为空')
    return
  }
  if (!depreciationForm.depreciationStartRule) {
    proxy?.$modal.msgError('请选择折旧起算规则')
    return
  }
  depreciationSaving.value = true
  saveCategoryDepreciation({
    categoryId: selected.value.id,
    enabled: depreciationForm.enabled ?? 1,
    depreciationMethod: depreciationForm.depreciationMethod,
    usefulLifeMonths: depreciationForm.usefulLifeMonths,
    residualRate: depreciationForm.residualRate,
    depreciationStartRule: depreciationForm.depreciationStartRule,
    remark: depreciationForm.remark || undefined,
  })
    .then(() => {
      proxy?.$modal.msgSuccess('默认折旧规则已保存')
      loadDetail(selected.value?.id)
    })
    .finally(() => {
      depreciationSaving.value = false
    })
}

/** 折旧口径只读展示，失败不影响分类树与详情 */
function loadPolicy() {
  getDepreciationPolicy()
    .then((res) => {
      policy.value = res.data
    })
    .catch(() => {
      policy.value = undefined
    })
}

/** 导入国标细类分类字典（510 条 + 默认折旧参数，幂等） */
function handleImportNational() {
  ElMessageBox.confirm(
    '将导入《资产分类层级字典》的 510 条国标细类（1~5 级），并写入每条分类的默认折旧参数（年限 / 残值率 / 年折旧率）。' +
      '已存在的分类编码会跳过，不会覆盖手工修改过的名称与配置。是否继续？',
    '导入国标分类确认',
    { type: 'warning', confirmButtonText: '开始导入', cancelButtonText: '取消' },
  )
    .then(() => {
      importing.value = true
      return importNationalCategories()
        .then((res) => {
          const data = res.data
          proxy?.$modal.msgSuccess(
            '国标分类导入完成：新增 ' + (data?.created ?? 0) + ' 条，跳过 ' + (data?.skipped ?? 0) +
              ' 条，写入折旧规则 ' + (data?.depreciationCreated ?? 0) + ' 条',
          )
          return loadTree()
        })
        .finally(() => {
          importing.value = false
        })
    })
    .catch(() => undefined)
}

watch(activeTab, (tab: string) => {
  if (tab === 'usage' && mode.value === 'view' && selected.value?.id) {
    loadUsage(selected.value.id)
  }
})

loadTree()
loadPolicy()
</script>

<style scoped lang="scss">
.panel-header {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.panel-title {
  font-size: 15px;
  font-weight: 600;
  color: #1e3a5f;
}

.panel-sub {
  font-size: 12px;
  color: #6b7280;
}

.tree-filters {
  display: flex;
  gap: 6px;
  margin-bottom: 8px;
}

.tree-actions {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.category-tree {
  max-height: calc(100vh - 300px);
  overflow-y: auto;
}

.policy-card {
  margin-top: 12px;
}

.policy-rules {
  margin-top: 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.policy-rule {
  display: flex;
  align-items: baseline;
  gap: 8px;
  font-size: 12px;
  line-height: 1.6;
}

.policy-rule-title {
  flex: none;
}

.policy-rule-desc {
  flex: 1;
  color: #374151;
}

.policy-rule-basis {
  flex: none;
  color: #9ca3af;
}

.tree-node-row {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-right: 6px;
  font-size: 13px;
  overflow: hidden;

  .node-left {
    display: flex;
    align-items: center;
    gap: 6px;
    overflow: hidden;
  }

  .node-name.disabled {
    color: #9ca3af;
    text-decoration: line-through;
  }

  .node-right {
    display: flex;
    gap: 4px;
  }
}

.node-code {
  color: #1e3a5f;
  font-weight: 600;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}

.detail-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.detail-title {
  display: flex;
  align-items: center;
  gap: 8px;
}

.detail-name {
  font-size: 14px;
  font-weight: 600;
  color: #1e3a5f;
}

.detail-actions {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.field-tip {
  font-size: 12px;
  color: #909399;
  line-height: 1.5;
}

.category-form,
.depreciation-form {
  max-width: 760px;
}
</style>
