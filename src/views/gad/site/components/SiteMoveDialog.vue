<template>
  <el-dialog v-model="visible" title="地点树节点移动" width="620px" :close-on-click-modal="false" append-to-body>
    <el-alert
      type="info"
      :closable="false"
      show-icon
      title="仅允许在同一顶级领域内移动；目标上级需启用且物理类型兼容。移动将重算当前节点及全部下级的物化路径与层级，并写入审计日志。"
      style="margin-bottom: 12px"
    />
    <el-form label-width="100px">
      <el-form-item label="当前地点">
        <el-input :model-value="currentNode ? `${currentNode.siteCode} - ${currentNode.siteName}` : ''" disabled />
      </el-form-item>
      <el-form-item label="所属领域">
        <el-input :model-value="domainLabel" disabled />
      </el-form-item>
      <el-form-item label="原物化路径">
        <el-input :model-value="currentNode?.nodePath" disabled />
      </el-form-item>
      <el-form-item label="目标上级节点" required>
        <el-tree-select
          v-model="targetParentId"
          v-loading="loading"
          :data="moveTree"
          :props="{ label: 'displayLabel', value: 'id', children: 'children', disabled: 'moveDisabled' }"
          node-key="id"
          check-strictly
          default-expand-all
          filterable
          placeholder="请选择同领域内目标上级"
          style="width: 100%"
        />
        <p class="move-hint">自身、下级节点、停用节点、跨领域节点及物理类型不兼容的上级不可选。</p>
      </el-form-item>
      <el-form-item label="移动原因">
        <el-input v-model="reason" placeholder="如：库区布局调整（记入变更审计日志）" maxlength="255" />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="handleMove">确认移动</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts" name="SiteMoveDialog">
/**
 * 地点树节点移动弹窗（地点 V2）
 *
 * - 只能移动到同一顶级领域内的节点（后端强制，前端只展示同领域树并禁用不兼容项）
 * - 自身与全部子孙节点禁用；停用节点、物理类型不兼容节点禁用
 * - 目标上级可包含当前领域顶级根（系统根）本身，由后端 childTypeAllowed 校验
 */
import { ElMessage } from 'element-plus'
import { getSiteTree, moveSiteNode } from '@/api/gad/site'
import type { SiteLocationType, SiteMeta, SiteNode } from '@/types/api/gad/site'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

/** 树选择节点：附带展示文案与禁用标记 */
interface MoveOptionNode extends SiteNode {
  displayLabel: string
  moveDisabled: boolean
  children?: MoveOptionNode[]
}

const props = withDefaults(defineProps<{ meta?: SiteMeta }>(), {})
const emit = defineEmits<{ (e: 'moved'): void }>()

const visible = ref(false)
const submitting = ref(false)
const loading = ref(false)
const currentNode = ref<SiteNode>()
const domainTree = ref<SiteNode[]>([])
const targetParentId = ref('')
const reason = ref('')

const domainLabel = computed(() => {
  if (!currentNode.value?.domainCode) return '-'
  const fromMeta = props.meta?.domains.find((item: { code: string; label: string }) => item.code === currentNode.value?.domainCode)
  return fromMeta ? `${fromMeta.label}（${fromMeta.code}）` : currentNode.value.domainCode
})

function childTypeAllowed(target?: SiteNode): boolean {
  const childType = currentNode.value?.locationType
  const parentType = target?.locationType
  if (!childType || !parentType || !props.meta) return true
  const allowed = props.meta.childTypes[parentType as SiteLocationType]
  return !allowed || allowed.includes(childType)
}

function markDisabledSubtree(nodes: SiteNode[], forbiddenPrefix: string, selfId: string): MoveOptionNode[] {
  return (nodes || []).map((node: SiteNode) => {
    const isSelfOrDescendant = node.id === selfId || (!!node.nodePath && node.nodePath.startsWith(forbiddenPrefix))
    const systemRoot = String(node.parentId) === '0' || node.primaryUsage === 'SYSTEM'
    const disabled = isSelfOrDescendant
      || node.status !== 'ENABLED'
      || !childTypeAllowed(node)
    return {
      ...node,
      displayLabel: `${node.siteCode} - ${node.siteName}${systemRoot ? '（领域根）' : ''}`,
      moveDisabled: disabled,
      children: node.children ? markDisabledSubtree(node.children, forbiddenPrefix, selfId) : [],
    }
  })
}

const moveTree = computed<MoveOptionNode[]>(() => {
  if (!currentNode.value) return []
  const forbiddenPrefix = currentNode.value.nodePath || ''
  return markDisabledSubtree(domainTree.value, forbiddenPrefix, currentNode.value.id || '')
})

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId ? `${normalized.message}（追踪号 ${normalized.traceId}）` : normalized.message
}

function loadDomainTree(node: SiteNode) {
  loading.value = true
  getSiteTree({ domainCode: node.domainCode || undefined })
    .then((res) => {
      domainTree.value = res.data || []
    })
    .catch((error) => {
      domainTree.value = []
      ElMessage.error(`目标地点树加载失败：${errorMessage(error)}`)
    })
    .finally(() => {
      loading.value = false
    })
}

function open(node: SiteNode) {
  if (String(node.parentId) === '0' || node.primaryUsage === 'SYSTEM') {
    ElMessage.warning('系统顶级领域根不可移动')
    return
  }
  currentNode.value = node
  targetParentId.value = node.parentId ? String(node.parentId) : ''
  domainTree.value = []
  reason.value = ''
  visible.value = true
  loadDomainTree(node)
}

function handleMove() {
  if (!currentNode.value) return
  if (!targetParentId.value || targetParentId.value === '0') {
    ElMessage.warning('请选择具体领域内的目标上级节点')
    return
  }
  if (targetParentId.value === String(currentNode.value.parentId)) {
    ElMessage.warning('目标上级节点未发生变化')
    return
  }
  submitting.value = true
  moveSiteNode({
    siteId: currentNode.value.id || '',
    targetParentId: targetParentId.value,
    reason: reason.value,
  })
    .then(() => {
      ElMessage.success('地点节点移动成功')
      visible.value = false
      emit('moved')
    })
    .catch((error) => {
      ElMessage.error(errorMessage(error))
    })
    .finally(() => {
      submitting.value = false
    })
}

defineExpose({ open })
</script>

<style scoped>
.move-hint {
  margin: 4px 0 0;
  font-size: 12px;
  line-height: 18px;
  color: #6b7280;
}
</style>
