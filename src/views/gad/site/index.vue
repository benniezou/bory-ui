<template>
  <div class="app-container">
    <!-- 五大顶级领域 -->
    <div class="domain-strip">
      <div
        v-for="domain in domainCards"
        :key="domain.domainCode"
        class="domain-card"
        :class="{ active: filter.domainCode === domain.domainCode }"
        @click="toggleDomain(domain.domainCode)"
      >
        <div class="domain-card__head">
          <span class="domain-card__label">{{ domain.label }}</span>
          <span class="domain-card__code">{{ domain.rootCode }}</span>
        </div>
        <div class="domain-card__name">{{ domain.rootName || '顶级领域根' }}</div>
        <div class="domain-card__stats">
          <span>共 {{ domain.totalCount }}</span>
          <span class="enabled">启用 {{ domain.enabledCount }}</span>
          <span v-if="domain.disabledCount > 0" class="disabled">停用 {{ domain.disabledCount }}</span>
        </div>
      </div>
    </div>

    <el-row :gutter="12">
      <!-- 左侧：地点树 + 用途/类型/状态过滤 -->
      <el-col :span="9">
        <el-card shadow="never">
          <template #header>
            <div class="panel-header">
              <span class="panel-title">地点库</span>
              <span class="panel-sub">
                五大领域系统根固定；可新增并列顶级节点，业务地点挂在所属领域下，跨领域不可移动
              </span>
            </div>
          </template>

          <div class="tree-filters">
            <el-input
              v-model="filter.keyword"
              placeholder="搜索地点编码 / 名称"
              clearable
              style="flex: 1"
              @keyup.enter="loadTree"
              @clear="loadTree"
            />
            <el-select v-model="filter.usageCode" placeholder="全部用途" clearable style="width: 120px" @change="loadTree">
              <el-option v-for="item in usageFilterOptions" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </div>
          <div class="tree-filters">
            <el-select
              v-model="filter.locationType"
              placeholder="全部物理类型"
              clearable
              style="flex: 1"
              @change="loadTree"
            >
              <el-option v-for="item in locationTypeOptions" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
            <el-button v-if="filter.domainCode" link type="primary" @click="clearDomain">查看全部领域</el-button>
          </div>

          <div class="tree-actions">
            <el-radio-group v-model="filter.status" @change="loadTree">
              <el-radio-button value="">全部</el-radio-button>
              <el-radio-button value="ENABLED">启用</el-radio-button>
              <el-radio-button value="DISABLED">停用</el-radio-button>
            </el-radio-group>
            <div class="tree-actions-btns">
              <el-button
                v-hasPermi="['site:info:add']"
                type="primary"
                icon="Plus"
                @click="formDialogRef?.openCreateTop()"
              >
                新增顶级
              </el-button>
              <el-button v-hasPermi="['site:info:import']" plain icon="Upload" @click="importDialogRef?.open()">导入</el-button>
              <el-button v-hasPermi="['site:info:export']" plain icon="Download" @click="handleExport">导出</el-button>
              <el-button icon="Refresh" @click="loadTree">刷新</el-button>
            </div>
          </div>

          <el-tree
            ref="treeRef"
            v-loading="loading"
            :data="treeData"
            :props="{ label: 'siteName', children: 'children' }"
            node-key="id"
            highlight-current
            default-expand-all
            :expand-on-click-node="false"
            class="site-tree"
            @node-click="handleNodeClick"
          >
            <template #default="scope">
              <div class="tree-node-row">
                <div class="node-left">
                  <span class="node-code">{{ scope.data.siteCode }}</span>
                  <span class="node-name" :class="{ disabled: scope.data.status === 'DISABLED' }">
                    {{ scope.data.siteName }}
                  </span>
                </div>
                <div class="node-right">
                  <el-tag v-if="isSystemRootNode(scope.data)" type="warning" size="small">系统根</el-tag>
                  <el-tag v-if="scope.data.locationType" size="small" effect="plain">
                    {{ typeLabel(scope.data.locationType) }}
                  </el-tag>
                  <el-tag size="small" effect="plain">{{ usageLabel(scope.data.primaryUsage) }}</el-tag>
                  <el-tag v-if="scope.data.status === 'DISABLED'" type="danger" size="small">停用</el-tag>
                </div>
              </div>
            </template>
          </el-tree>
        </el-card>
      </el-col>

      <!-- 右侧：地点详情、用途配置、办公场所档案、业务引用与变更历史 -->
      <el-col :span="15">
        <el-card v-if="selectedNode" shadow="never">
          <template #header>
            <div class="detail-header">
              <div class="detail-title">
                <span class="node-code">{{ selectedNode.siteCode }}</span>
                <span class="detail-name">{{ selectedNode.siteName }}</span>
                <el-tag v-if="isSystemRootNode(selectedNode)" type="warning" size="small">系统顶级领域根</el-tag>
                <el-tag :type="selectedNode.status === 'ENABLED' ? 'success' : 'danger'" size="small">
                  {{ statusLabel(selectedNode.status) }}
                </el-tag>
              </div>
              <div class="detail-actions">
                <el-button
                  v-hasPermi="['site:info:add']"
                  type="primary"
                  plain
                  :disabled="selectedNode.status !== 'ENABLED'"
                  @click="formDialogRef?.openCreate(selectedNode)"
                >
                  新增下级
                </el-button>
                <el-button
                  v-hasPermi="['site:info:edit']"
                  @click="openEdit"
                >
                  编辑
                </el-button>
                <el-button
                  v-hasPermi="['site:info:edit']"
                  :disabled="isSystemRootNode(selectedNode)"
                  @click="moveDialogRef?.open(selectedNode)"
                >
                  移动节点
                </el-button>
                <el-button
                  v-if="selectedNode.status === 'ENABLED'"
                  v-hasPermi="['site:info:edit']"
                  type="warning"
                  plain
                  :disabled="isSystemRootNode(selectedNode)"
                  @click="toggleStatus('DISABLED')"
                >
                  停用
                </el-button>
                <el-button
                  v-else
                  v-hasPermi="['site:info:edit']"
                  type="success"
                  plain
                  :disabled="isSystemRootNode(selectedNode)"
                  @click="toggleStatus('ENABLED')"
                >
                  启用
                </el-button>
                <el-button
                  v-hasPermi="['site:info:remove']"
                  type="danger"
                  plain
                  :disabled="isSystemRootNode(selectedNode)"
                  @click="handleDelete"
                >
                  删除
                </el-button>
              </div>
            </div>
          </template>

          <el-tabs v-model="activeTab">
            <el-tab-pane label="地点基础档案" name="detail">
              <el-descriptions :column="2" border size="small">
                <el-descriptions-item label="地点编码">
                  <span class="node-code">{{ selectedNode.siteCode }}</span>
                </el-descriptions-item>
                <el-descriptions-item label="地点名称">{{ selectedNode.siteName }}</el-descriptions-item>
                <el-descriptions-item label="所属领域">
                  <el-tag size="small">{{ domainLabel(selectedNode.domainCode) }}</el-tag>
                </el-descriptions-item>
                <el-descriptions-item label="物理类型">
                  {{ selectedNode.locationType ? typeLabel(selectedNode.locationType) : '-' }}
                </el-descriptions-item>
                <el-descriptions-item label="主要用途">
                  <el-tag size="small">{{ usageLabel(selectedNode.primaryUsage) }}</el-tag>
                </el-descriptions-item>
                <el-descriptions-item label="树层级 / 排序">
                  L{{ selectedNode.nodeLevel }} / {{ selectedNode.sortOrder }}
                </el-descriptions-item>
                <el-descriptions-item label="是否可选">
                  {{ selectedNode.isSelectable === 0 ? '否（系统根）' : '是' }}
                </el-descriptions-item>
                <el-descriptions-item label="二维码内容">
                  <span v-if="selectedNode.qrContent" class="node-code">{{ selectedNode.qrContent }}</span>
                  <span v-else>-</span>
                </el-descriptions-item>
                <el-descriptions-item label="经纬度" :span="2">
                  <span v-if="selectedNode.longitude != null && selectedNode.latitude != null">
                    {{ selectedNode.longitude }}, {{ selectedNode.latitude }}
                  </span>
                  <span v-else>-</span>
                </el-descriptions-item>
                <el-descriptions-item label="物化路径" :span="2">
                  <span class="node-code">{{ selectedNode.nodePath }}</span>
                </el-descriptions-item>
                <el-descriptions-item label="负责人">{{ selectedNode.managerName || '-' }}</el-descriptions-item>
                <el-descriptions-item label="物理位置">{{ selectedNode.address || '-' }}</el-descriptions-item>
                <el-descriptions-item label="备注" :span="2">{{ selectedNode.remark || '-' }}</el-descriptions-item>
                <el-descriptions-item label="创建时间">{{ selectedNode.gmtCreate || '-' }}</el-descriptions-item>
                <el-descriptions-item label="更新时间">{{ selectedNode.gmtModified || '-' }}</el-descriptions-item>
              </el-descriptions>
            </el-tab-pane>

            <el-tab-pane label="地点用途管理" name="usage">
              <site-usage-panel
                :site-id="selectedNode.id || ''"
                :domain-code="selectedNode.domainCode"
                :readonly="isSystemRootNode(selectedNode)"
                :meta="meta"
                @updated="handleUsageUpdated"
              />
            </el-tab-pane>

            <el-tab-pane v-if="selectedNode.domainCode === 'OFFICE'" label="办公场所档案" name="office" lazy>
              <office-location-panel
                :location-id="selectedNode.id || ''"
                :location-name="selectedNode.siteName"
                :location-code="selectedNode.siteCode"
              />
            </el-tab-pane>

            <el-tab-pane label="业务引用" name="references">
              <el-table v-loading="referencesLoading" :data="references" border size="small">
                <el-table-column prop="module" label="业务模块" width="140" />
                <el-table-column prop="label" label="引用项" width="150" />
                <el-table-column prop="tableName" label="数据表" width="180" show-overflow-tooltip />
                <el-table-column prop="count" label="引用数量" width="100" align="center" />
                <el-table-column prop="description" label="说明" min-width="220" show-overflow-tooltip />
              </el-table>
              <p v-if="!referencesLoading && references.length === 0" class="reference-empty">
                当前地点暂无业务引用，可正常停用或删除。
              </p>
            </el-tab-pane>

            <el-tab-pane label="变更历史（不可篡改）" name="logs">
              <site-change-log-panel :site-id="selectedNode.id || ''" />
            </el-tab-pane>
          </el-tabs>
        </el-card>

        <el-card v-else shadow="never">
          <el-empty description="请在左侧地点树中选择一个地点节点查看详情与配置" />
        </el-card>
      </el-col>
    </el-row>

    <site-form-dialog ref="formDialogRef" :meta="meta" @saved="handleSaved" />
    <site-move-dialog ref="moveDialogRef" :meta="meta" @moved="handleMoved" />
    <!-- 导入：后端按地点编码新增或覆盖更新，逐行事务，结果以汇总弹窗返回 -->
    <excel-import-dialog
      ref="importDialogRef"
      title="地点档案导入"
      action="/site/importData"
      template-action="/site/importTemplate"
      template-file-name="site_import"
      update-support-label="地点编码已存在时覆盖更新（上级编码有值时同时调整上级）"
      @success="handleImported"
    />
  </div>
</template>

<script setup lang="ts" name="SiteInfo">
/**
 * 公司地点档案页（地点 V2）
 *
 * - 顶部五大顶级领域卡片：汇总各领域根与节点启停统计，点击卡片按领域筛选树
 * - 左树右详情：树按编码/名称关键字、领域、用途、物理类型、状态过滤，命中节点由后端补齐全部祖先
 * - 系统顶级领域根仅可编辑基础信息，不可移动/启停/删除，可继续在其下新增下级；管理员可新增并列顶级节点
 * - 右侧 Tab：基础档案 / 多用途配置（唯一主用途） / 办公场所档案（仅办公领域） / 业务引用 / 不可篡改变更日志
 */
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  changeSiteStatus,
  delSite,
  getSiteDetail,
  getSiteDomains,
  getSiteMeta,
  getSiteReferences,
  getSiteTree,
} from '@/api/gad/site'
import type {
  SiteDomainCode,
  SiteDomainSummary,
  SiteMeta,
  SiteNode,
  SiteReferenceItem,
  SiteStatusCode,
  SiteUsageCode,
} from '@/types/api/gad/site'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import ExcelImportDialog from '@/components/ExcelImportDialog/index.vue'
import SiteFormDialog from './components/SiteFormDialog.vue'
import SiteMoveDialog from './components/SiteMoveDialog.vue'
import SiteUsagePanel from './components/SiteUsagePanel.vue'
import SiteChangeLogPanel from './components/SiteChangeLogPanel.vue'
import OfficeLocationPanel from './office-location/components/OfficeLocationPanel.vue'

const { proxy } = getCurrentInstance()

/** 用途与状态字典（展示文案优先使用 /site/meta，字典作为兜底） */
const { erp_site_usage, erp_site_status } = useDict('erp_site_usage', 'erp_site_status')

const loading = ref(false)
const treeData = ref<SiteNode[]>([])
const selectedNode = ref<SiteNode>()
const activeTab = ref('detail')
const treeRef = ref()
const formDialogRef = ref()
const moveDialogRef = ref()
const importDialogRef = ref()

const meta = ref<SiteMeta>()
const domainSummaries = ref<SiteDomainSummary[]>([])
const references = ref<SiteReferenceItem[]>([])
const referencesLoading = ref(false)

const filter = reactive({
  keyword: '',
  domainCode: '' as SiteDomainCode | '',
  usageCode: '',
  locationType: '',
  status: '',
})

const DOMAIN_FALLBACK: Array<{ domainCode: SiteDomainCode; label: string; rootCode: string }> = [
  { domainCode: 'OFFICE', label: '办公地点', rootCode: 'TOP-OFFICE' },
  { domainCode: 'WAREHOUSE', label: '仓库地点', rootCode: 'TOP-WAREHOUSE' },
  { domainCode: 'DUTY', label: '值班地点', rootCode: 'TOP-DUTY' },
  { domainCode: 'DORMITORY', label: '宿舍地点', rootCode: 'TOP-DORMITORY' },
  { domainCode: 'PRODUCTION', label: '生产地点', rootCode: 'TOP-PRODUCTION' },
]

const domainCards = computed<SiteDomainSummary[]>(() => {
  if (domainSummaries.value.length > 0) return domainSummaries.value
  return DOMAIN_FALLBACK.map((item) => ({
    domainCode: item.domainCode,
    label: item.label,
    rootId: null,
    rootCode: item.rootCode,
    rootName: null,
    totalCount: 0,
    enabledCount: 0,
    disabledCount: 0,
  }))
})

const usageFilterOptions = computed<Array<{ value: string; label: string }>>(() => {
  if (meta.value) {
    const allowed = filter.domainCode ? meta.value.domainUsages[filter.domainCode] : undefined
    return meta.value.usages
      .filter((item: { code: string; label: string }) => !allowed || allowed.includes(item.code as SiteUsageCode))
      .map((item: { code: string; label: string }) => ({ value: item.code, label: item.label }))
  }
  return erp_site_usage.value.map((item: { value: string; label: string }) => ({
    value: item.value,
    label: item.label,
  }))
})

const locationTypeOptions = computed<Array<{ value: string; label: string }>>(() =>
  (meta.value?.locationTypes || []).map((item: { code: string; label: string }) => ({ value: item.code, label: item.label }))
)

function isSystemRootNode(node?: SiteNode): boolean {
  if (!node) return false
  return String(node.parentId) === '0' && node.primaryUsage === 'SYSTEM'
}

function usageLabel(code?: string): string {
  if (!code) return '-'
  const fromMeta = meta.value?.usages.find((item: { code: string; label: string }) => item.code === code)
  if (fromMeta) return fromMeta.label
  const label = selectDictLabel(erp_site_usage.value, code)
  return label && label !== code ? label : code
}

function domainLabel(code?: string): string {
  if (!code) return '-'
  const fromMeta = meta.value?.domains.find((item: { code: string; label: string }) => item.code === code)
  if (fromMeta) return fromMeta.label
  return DOMAIN_FALLBACK.find((item) => item.domainCode === code)?.label || code
}

function typeLabel(code?: string): string {
  if (!code) return '-'
  return meta.value?.locationTypes.find((item: { code: string; label: string }) => item.code === code)?.label || code
}

function statusLabel(status?: string): string {
  if (!status) return '-'
  const label = selectDictLabel(erp_site_status.value, status)
  return label && label !== status ? label : status === 'ENABLED' ? '启用' : '停用'
}

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId ? `${normalized.message}（追踪号 ${normalized.traceId}）` : normalized.message
}

function toggleDomain(code: SiteDomainCode) {
  filter.domainCode = filter.domainCode === code ? '' : code
  if (filter.usageCode && usageFilterOptions.value.every((item: { value: string; label: string }) => item.value !== filter.usageCode)) {
    filter.usageCode = ''
  }
  loadTree()
}

function clearDomain() {
  filter.domainCode = ''
  loadTree()
}

function loadMetaData() {
  return Promise.all([
    getSiteMeta()
      .then((res) => {
        meta.value = res.data
      })
      .catch((error) => {
        ElMessage.error(`地点元数据加载失败：${errorMessage(error)}`)
      }),
    getSiteDomains()
      .then((res) => {
        domainSummaries.value = res.data || []
      })
      .catch((error) => {
        domainSummaries.value = []
        ElMessage.error(`领域汇总加载失败：${errorMessage(error)}`)
      }),
  ])
}

/** 树扁平化，供编辑弹窗回填上级名称 */
function flattenTree(nodes: SiteNode[], result: SiteNode[] = []): SiteNode[] {
  nodes.forEach((node: SiteNode) => {
    result.push(node)
    if (node.children && node.children.length > 0) {
      flattenTree(node.children, result)
    }
  })
  return result
}

function findParentNode(node: SiteNode): SiteNode | undefined {
  if (!node.parentId || String(node.parentId) === '0') return undefined
  return flattenTree(treeData.value).find((item: SiteNode) => item.id === node.parentId)
}

function parentLabel(node: SiteNode): string {
  const parent = findParentNode(node)
  return parent ? `${parent.siteCode} - ${parent.siteName} (L${parent.nodeLevel})` : ''
}

function loadTree() {
  loading.value = true
  getSiteTree({
    keyword: filter.keyword || undefined,
    domainCode: filter.domainCode || undefined,
    usageCode: filter.usageCode || undefined,
    locationType: filter.locationType || undefined,
    status: filter.status || undefined,
  })
    .then((res) => {
      treeData.value = res.data || []
      if (selectedNode.value) {
        reloadSelected()
      }
    })
    .catch((error) => {
      ElMessage.error(errorMessage(error))
    })
    .finally(() => {
      loading.value = false
    })
}

function handleNodeClick(node: SiteNode) {
  getSiteDetail(node.id || '')
    .then((res) => {
      selectedNode.value = res.data || node
    })
    .catch((error) => {
      selectedNode.value = node
      ElMessage.error(errorMessage(error))
    })
}

function reloadSelected() {
  if (!selectedNode.value) return
  getSiteDetail(selectedNode.value.id || '')
    .then((res) => {
      selectedNode.value = res.data || selectedNode.value
    })
    .catch(() => undefined)
}

function loadReferences() {
  const id = selectedNode.value?.id
  if (!id) {
    references.value = []
    return
  }
  referencesLoading.value = true
  getSiteReferences(id)
    .then((res) => {
      references.value = res.data || []
    })
    .catch(() => {
      references.value = []
    })
    .finally(() => {
      referencesLoading.value = false
    })
}

watch(
  () => selectedNode.value?.id,
  (id: string | undefined, oldId: string | undefined) => {
    if (id && id !== oldId) {
      loadReferences()
      activeTab.value = 'detail'
    }
  }
)

function openEdit() {
  if (!selectedNode.value) return
  formDialogRef.value?.openEdit(
    selectedNode.value,
    parentLabel(selectedNode.value),
    findParentNode(selectedNode.value)
  )
}

/** 刷新树、领域统计、详情与引用 */
function refreshAll() {
  loadMetaData()
  loadTree()
  reloadSelected()
  loadReferences()
}

/** 新增/编辑成功后刷新 */
function handleSaved() {
  refreshAll()
}

/** 移动成功后刷新 */
function handleMoved() {
  refreshAll()
}

function handleUsageUpdated() {
  reloadSelected()
  loadReferences()
}

/** 启停：必填原因写入审计日志；父子守卫与业务引用守卫由后端拦截 */
function toggleStatus(target: SiteStatusCode) {
  if (!selectedNode.value || isSystemRootNode(selectedNode.value)) return
  const actionText = target === 'DISABLED' ? '停用' : '启用'
  ElMessageBox.prompt(
    `确认${actionText}地点 [${selectedNode.value.siteCode} - ${selectedNode.value.siteName}]？若存在启用中的下级节点或业务引用将被系统拦截。`,
    `${actionText}确认`,
    {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      inputPlaceholder: `请输入${actionText}原因（记入审计日志）`,
      type: 'warning',
    }
  )
    .then(({ value }: { value: string }) => {
      changeSiteStatus(selectedNode.value?.id || '', { status: target, reason: value })
        .then(() => {
          proxy?.$modal.msgSuccess(`地点已${actionText}`)
          refreshAll()
        })
        .catch((error) => {
          ElMessage.error(errorMessage(error))
        })
    })
    .catch(() => undefined)
}

/** 删除：存在下级节点或业务引用时后端拒绝 */
function handleDelete() {
  if (!selectedNode.value || isSystemRootNode(selectedNode.value)) return
  ElMessageBox.prompt(
    `确认删除地点 [${selectedNode.value.siteCode}]？存在下级节点或已被业务引用时将禁止删除。`,
    '删除确认',
    {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      inputPlaceholder: '请输入删除原因',
      type: 'warning',
    }
  )
    .then(({ value }: { value: string }) => {
      delSite(selectedNode.value?.id || '', value)
        .then(() => {
          proxy?.$modal.msgSuccess('地点已删除')
          selectedNode.value = undefined
          references.value = []
          loadMetaData()
          loadTree()
        })
        .catch((error) => {
          ElMessage.error(errorMessage(error))
        })
    })
    .catch(() => undefined)
}

/** 导出：带上当前树的过滤条件；后端按树先序输出，上级用编码表达 */
function handleExport() {
  proxy?.download(
    'site/export',
    {
      keyword: filter.keyword || undefined,
      domainCode: filter.domainCode || undefined,
      usageCode: filter.usageCode || undefined,
      locationType: filter.locationType || undefined,
      status: filter.status || undefined,
    },
    `site_${Date.now()}.xlsx`
  )
}

/** 导入完成后刷新 */
function handleImported() {
  refreshAll()
}

onMounted(() => {
  loadMetaData().finally(() => loadTree())
})
</script>

<style scoped lang="scss">
.domain-strip {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 10px;
  margin-bottom: 12px;
}

.domain-card {
  cursor: pointer;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
  padding: 10px 12px;
  background: #fff;
  transition: border-color 0.15s, box-shadow 0.15s;

  &:hover {
    border-color: #93c5fd;
  }

  &.active {
    border-color: #2563eb;
    box-shadow: 0 0 0 1px #2563eb inset;
    background: #eff6ff;
  }
}

.domain-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.domain-card__label {
  font-size: 14px;
  font-weight: 600;
  color: #1e3a5f;
}

.domain-card__code {
  font-size: 11px;
  color: #6b7280;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}

.domain-card__name {
  margin: 4px 0;
  font-size: 12px;
  color: #4b5563;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.domain-card__stats {
  display: flex;
  gap: 8px;
  font-size: 12px;
  color: #6b7280;

  .enabled {
    color: #16a34a;
  }

  .disabled {
    color: #dc2626;
  }
}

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
  margin-bottom: 8px;
  gap: 8px;
  flex-wrap: wrap;
}

.tree-actions-btns {
  display: flex;
  gap: 6px;
}

.site-tree {
  max-height: calc(100vh - 360px);
  overflow-y: auto;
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

.reference-empty {
  margin: 10px 0 0;
  font-size: 12px;
  color: #6b7280;
}

@media (max-width: 1200px) {
  .domain-strip {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
</style>
