<template>
  <!-- 全局统一地点选择器（与地点档案维护分离，按用途、启用状态与层级过滤） -->
  <el-tree-select
    :model-value="modelValue"
    :data="treeOptions"
    :props="{ label: 'displayLabel', value: 'id', children: 'children', disabled: 'disabled' }"
    :placeholder="placeholder || '请选择地点'"
    node-key="id"
    filterable
    clearable
    check-strictly
    default-expand-all
    style="width: 100%"
    @update:model-value="onSelect"
  >
    <template #default="{ data }">
      <span class="site-selector-node">
        <span class="site-selector-code">{{ data.siteCode }}</span>
        <span class="site-selector-name">{{ data.siteName }}</span>
        <el-tag v-if="data.primaryUsage" size="small" effect="plain">{{ usageLabel(data.primaryUsage) }}</el-tag>
      </span>
    </template>
  </el-tree-select>
</template>

<script setup lang="ts" name="SiteSelector">
/**
 * 全局统一地点选择器
 *
 * 用法：<site-selector v-model="form.siteId" domain-code="WAREHOUSE" usage-code="WAREHOUSE" />
 * - v-model 绑定地点ID（string，后端 Long→String 序列化口径）
 * - domainCode 限定顶级领域（地点 V2 推荐业务选择器显式指定）
 * - usageCode 按用途过滤（字典 erp_site_usage 的 value）
 * - onlyEnabled 默认 true，停用节点不可选
 * - excludeRoots 默认 true，排除系统顶级领域根与不可选节点
 * - selectableLevel 可限定树层级（如仓储只允许选 3 库区 / 4 库位）
 * - change 事件回传完整节点，便于业务侧取编码快照
 */
import { querySelectableSites } from '@/api/gad/site'
import type { SiteNode, SiteUsageCode } from '@/types/api/gad/site'

/** 树选择节点：附带展示文案与禁用标记 */
interface SiteSelectorNode extends SiteNode {
  displayLabel: string
  disabled: boolean
  children?: SiteSelectorNode[]
}

const props = withDefaults(
  defineProps<{
    modelValue?: string
    domainCode?: string
    usageCode?: SiteUsageCode
    parentId?: string
    onlyEnabled?: boolean
    locationTypes?: string[]
    excludeRoots?: boolean
    selectableLevel?: number
    placeholder?: string
  }>(),
  {
    onlyEnabled: true,
    excludeRoots: true,
  }
)

const emit = defineEmits<{
  (e: 'update:modelValue', val?: string): void
  (e: 'change', node?: SiteNode): void
}>()

const { erp_site_usage } = useDict('erp_site_usage')

const treeOptions = ref<SiteSelectorNode[]>([])
const flatMap = new Map<string, SiteNode>()

function usageLabel(code?: string): string {
  return selectDictLabel(erp_site_usage.value, code || '')
}

function decorateTree(nodes: SiteNode[]): SiteSelectorNode[] {
  return (nodes || []).map((node: SiteNode) => {
    if (node.id) {
      flatMap.set(node.id, node)
    }
    const levelMismatch = props.selectableLevel !== undefined && node.nodeLevel !== props.selectableLevel
    const statusDisabled = props.onlyEnabled && node.status !== 'ENABLED'
    return {
      ...node,
      displayLabel: `${node.siteCode} - ${node.siteName}`,
      disabled: levelMismatch || statusDisabled,
      children: node.children ? decorateTree(node.children) : [],
    }
  })
}

function loadSelectable() {
  flatMap.clear()
  querySelectableSites({
    domainCode: props.domainCode,
    usageCode: props.usageCode,
    onlyEnabled: props.onlyEnabled,
    parentId: props.parentId,
    locationTypes: props.locationTypes,
    excludeRoots: props.excludeRoots,
  }).then((res) => {
    treeOptions.value = decorateTree(res.data || [])
  }).catch(() => {
    treeOptions.value = []
  })
}

watch(
  () => [
    props.domainCode,
    props.usageCode,
    props.parentId,
    props.onlyEnabled,
    props.locationTypes,
    props.excludeRoots,
    props.selectableLevel,
  ],
  loadSelectable,
  { immediate: true }
)

function onSelect(val?: string) {
  emit('update:modelValue', val)
  emit('change', val ? flatMap.get(val) : undefined)
}
</script>

<style scoped>
.site-selector-node {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
}

.site-selector-code {
  color: #1e3a5f;
  font-weight: 600;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
</style>
