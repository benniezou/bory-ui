<template>
  <div class="app-container">
    <el-row :gutter="12">
      <!-- 左侧：地点树 + 用途/状态过滤 -->
      <el-col :span="9">
        <el-card shadow="never">
          <template #header>
            <div class="panel-header">
              <span class="panel-title">公司地点库</span>
              <span class="panel-sub">统一物理地点树（仓库/设备/生产/消防/办公复用）</span>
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
            <el-select v-model="filter.usageCode" placeholder="全部用途" clearable style="width: 130px" @change="loadTree">
              <el-option v-for="item in erp_site_usage" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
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
                plain
                icon="Plus"
                @click="formDialogRef?.openCreate()"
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
                  <el-tag size="small" effect="plain">{{ usageLabel(scope.data.primaryUsage) }}</el-tag>
                  <el-tag v-if="scope.data.status === 'DISABLED'" type="danger" size="small">停用</el-tag>
                </div>
              </div>
            </template>
          </el-tree>
        </el-card>
      </el-col>

      <!-- 右侧：地点详情、用途配置、办公场所档案与变更历史 -->
      <el-col :span="15">
        <el-card v-if="selectedNode" shadow="never">
          <template #header>
            <div class="detail-header">
              <div class="detail-title">
                <span class="node-code">{{ selectedNode.siteCode }}</span>
                <span class="detail-name">{{ selectedNode.siteName }}</span>
                <el-tag :type="selectedNode.status === 'ENABLED' ? 'success' : 'danger'" size="small">
                  {{ statusLabel(selectedNode.status) }}
                </el-tag>
              </div>
              <div class="detail-actions">
                <el-button v-hasPermi="['site:info:add']" type="primary" plain @click="formDialogRef?.openCreate(selectedNode)">
                  新增下级
                </el-button>
                <el-button v-hasPermi="['site:info:edit']" @click="openEdit">编辑</el-button>
                <el-button v-hasPermi="['site:info:edit']" @click="moveDialogRef?.open(selectedNode)">移动节点</el-button>
                <el-button
                  v-if="selectedNode.status === 'ENABLED'"
                  v-hasPermi="['site:info:edit']"
                  type="warning"
                  plain
                  @click="toggleStatus('DISABLED')"
                >
                  停用
                </el-button>
                <el-button
                  v-else
                  v-hasPermi="['site:info:edit']"
                  type="success"
                  plain
                  @click="toggleStatus('ENABLED')"
                >
                  启用
                </el-button>
                <el-button v-hasPermi="['site:info:remove']" type="danger" plain @click="handleDelete">删除</el-button>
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
                <el-descriptions-item label="主要用途">
                  <el-tag size="small">{{ usageLabel(selectedNode.primaryUsage) }}</el-tag>
                </el-descriptions-item>
                <el-descriptions-item label="树层级 / 排序">
                  L{{ selectedNode.nodeLevel }} / {{ selectedNode.sortOrder }}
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
              <site-usage-panel :site-id="selectedNode.id || ''" @updated="reloadSelected" />
            </el-tab-pane>

            <el-tab-pane label="办公场所档案" name="office" lazy>
              <office-location-panel
                :location-id="selectedNode.id || ''"
                :location-name="selectedNode.siteName"
                :location-code="selectedNode.siteCode"
              />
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

    <site-form-dialog ref="formDialogRef" @saved="handleSaved" />
    <site-move-dialog ref="moveDialogRef" :tree-data="treeData" @moved="handleMoved" />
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
 * 公司地点档案页
 *
 * - 左树右详情：树按编码/名称关键字、用途、状态过滤，命中节点由后端补齐全部祖先
 * - 右侧四 Tab：基础档案 / 多用途配置（唯一主用途）/ 办公场所档案（与选中地点联动）/ 不可篡改变更日志
 * - 移动节点重算整棵子树物化路径；启停受父子守卫约束（停用需先停下级，启用需上级启用）
 * - 所有写操作都会追加 site_change_log，日志只读
 */
import { ElMessageBox } from 'element-plus'
import { changeSiteStatus, delSite, getSiteDetail, getSiteTree } from '@/api/gad/site'
import type { SiteNode, SiteStatusCode } from '@/types/api/gad/site'
import ExcelImportDialog from '@/components/ExcelImportDialog/index.vue'
import SiteFormDialog from './components/SiteFormDialog.vue'
import SiteMoveDialog from './components/SiteMoveDialog.vue'
import SiteUsagePanel from './components/SiteUsagePanel.vue'
import SiteChangeLogPanel from './components/SiteChangeLogPanel.vue'
import OfficeLocationPanel from './office-location/components/OfficeLocationPanel.vue'

const { proxy } = getCurrentInstance()

/** 用途与状态字典 */
const { erp_site_usage, erp_site_status } = useDict('erp_site_usage', 'erp_site_status')

const loading = ref(false)
const treeData = ref<SiteNode[]>([])
const selectedNode = ref<SiteNode>()
const activeTab = ref('detail')
const treeRef = ref()
const formDialogRef = ref()
const moveDialogRef = ref()
const importDialogRef = ref()

const filter = reactive({
  keyword: '',
  usageCode: '',
  status: '',
})

/** 用途/状态展示文案（字典驱动） */
function usageLabel(code?: string): string {
  return selectDictLabel(erp_site_usage.value, code || '')
}

function statusLabel(status?: string): string {
  return selectDictLabel(erp_site_status.value, status || '')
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

function parentLabel(node: SiteNode): string {
  if (!node.parentId || node.parentId === '0') return '顶级根节点 (Root)'
  const parent = flattenTree(treeData.value).find((item: SiteNode) => item.id === node.parentId)
  return parent ? `${parent.siteCode} - ${parent.siteName} (L${parent.nodeLevel})` : `上级ID: ${node.parentId}`
}

function loadTree() {
  loading.value = true
  getSiteTree({
    keyword: filter.keyword || undefined,
    usageCode: filter.usageCode || undefined,
    status: filter.status || undefined,
  })
    .then((res) => {
      treeData.value = res.data || []
      if (selectedNode.value) {
        reloadSelected()
      }
    })
    .finally(() => {
      loading.value = false
    })
}

function handleNodeClick(node: SiteNode) {
  getSiteDetail(node.id || '').then((res) => {
    selectedNode.value = res.data || node
  })
}

function reloadSelected() {
  if (!selectedNode.value) return
  getSiteDetail(selectedNode.value.id || '').then((res) => {
    selectedNode.value = res.data || selectedNode.value
  })
}

function openEdit() {
  if (!selectedNode.value) return
  formDialogRef.value?.openEdit(selectedNode.value, parentLabel(selectedNode.value))
}

/** 新增/编辑成功后刷新树与详情 */
function handleSaved() {
  loadTree()
  reloadSelected()
}

/** 移动成功后刷新树与详情 */
function handleMoved() {
  loadTree()
  reloadSelected()
}

/** 启停：必填原因写入审计日志；父子守卫由后端拦截 */
function toggleStatus(target: SiteStatusCode) {
  if (!selectedNode.value) return
  const actionText = target === 'DISABLED' ? '停用' : '启用'
  ElMessageBox.prompt(
    `确认${actionText}地点 [${selectedNode.value.siteCode} - ${selectedNode.value.siteName}]？若存在启用中的下级节点将被系统拦截。`,
    `${actionText}确认`,
    {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      inputPlaceholder: `请输入${actionText}原因（记入审计日志）`,
      type: 'warning',
    }
  )
    .then(({ value }: { value: string }) => {
      changeSiteStatus(selectedNode.value?.id || '', { status: target, reason: value }).then(() => {
        proxy?.$modal.msgSuccess(`地点已${actionText}`)
        loadTree()
        reloadSelected()
      })
    })
    .catch(() => undefined)
}

/** 删除：存在下级节点时后端拒绝 */
function handleDelete() {
  if (!selectedNode.value) return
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
      delSite(selectedNode.value?.id || '', value).then(() => {
        proxy?.$modal.msgSuccess('地点已删除')
        selectedNode.value = undefined
        loadTree()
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
      usageCode: filter.usageCode || undefined,
      status: filter.status || undefined,
    },
    `site_${Date.now()}.xlsx`
  )
}

/** 导入完成后刷新树与当前详情 */
function handleImported() {
  loadTree()
  reloadSelected()
}

onMounted(loadTree)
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
  margin-bottom: 8px;
  gap: 8px;
  flex-wrap: wrap;
}

.tree-actions-btns {
  display: flex;
  gap: 6px;
}

.site-tree {
  max-height: calc(100vh - 300px);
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
</style>
