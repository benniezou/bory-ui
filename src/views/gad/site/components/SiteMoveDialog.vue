<template>
  <el-dialog v-model="visible" title="地点树节点移动" width="560px" :close-on-click-modal="false" append-to-body>
    <el-alert
      type="info"
      :closable="false"
      show-icon
      title="移动节点将同步重算当前节点及全部下级子节点的物化路径与层级，并写入不可变审计日志。"
      style="margin-bottom: 12px"
    />
    <el-form label-width="100px">
      <el-form-item label="当前地点">
        <el-input :model-value="currentNode ? `${currentNode.siteCode} - ${currentNode.siteName}` : ''" disabled />
      </el-form-item>
      <el-form-item label="原物化路径">
        <el-input :model-value="currentNode?.nodePath" disabled />
      </el-form-item>
      <el-form-item label="目标上级节点" required>
        <el-tree-select
          v-model="targetParentId"
          :data="treeWithRoot"
          :props="{ label: 'displayLabel', value: 'id', children: 'children', disabled: 'moveDisabled' }"
          node-key="id"
          check-strictly
          default-expand-all
          filterable
          style="width: 100%"
        />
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
 * 地点树节点移动弹窗
 *
 * - 自身与全部子孙节点在目标树中禁用（后端同样会拦截）
 * - 停用节点仍可选为上级，但后端会拒绝移入停用节点
 * - 根节点用字符串 '0'，与后端 Long→String 序列化口径一致
 */
import { moveSiteNode } from '@/api/gad/site'
import type { SiteNode } from '@/types/api/gad/site'

/** 树选择节点：附带展示文案与禁用标记 */
interface MoveOptionNode extends SiteNode {
  displayLabel: string
  moveDisabled: boolean
  children?: MoveOptionNode[]
}

const props = defineProps<{ treeData: SiteNode[] }>()
const emit = defineEmits<{ (e: 'moved'): void }>()

const { proxy } = getCurrentInstance()

const visible = ref(false)
const submitting = ref(false)
const currentNode = ref<SiteNode>()
const targetParentId = ref('0')
const reason = ref('')

/** 把自身与子孙标记为不可选 */
function markDisabledSubtree(nodes: SiteNode[], forbiddenPrefix: string, selfId: string): MoveOptionNode[] {
  return (nodes || []).map((node: SiteNode) => {
    const isSelfOrDescendant = node.id === selfId || (!!node.nodePath && node.nodePath.startsWith(forbiddenPrefix))
    return {
      ...node,
      displayLabel: `${node.siteCode} - ${node.siteName}`,
      moveDisabled: isSelfOrDescendant,
      children: node.children ? markDisabledSubtree(node.children, forbiddenPrefix, selfId) : [],
    }
  })
}

const treeWithRoot = computed<MoveOptionNode[]>(() => {
  if (!currentNode.value) return []
  const forbiddenPrefix = currentNode.value.nodePath || ''
  return [
    {
      id: '0',
      displayLabel: '顶级根节点 (Root /0/)',
      moveDisabled: false,
      children: markDisabledSubtree(props.treeData, forbiddenPrefix, currentNode.value.id || ''),
    },
  ]
})

function open(node: SiteNode) {
  currentNode.value = node
  targetParentId.value = node.parentId || '0'
  reason.value = ''
  visible.value = true
}

function handleMove() {
  if (!currentNode.value) return
  if (targetParentId.value === currentNode.value.parentId) {
    proxy?.$modal.msgWarning('目标上级节点未发生变化')
    return
  }
  submitting.value = true
  moveSiteNode({
    siteId: currentNode.value.id || '',
    targetParentId: targetParentId.value,
    reason: reason.value,
  })
    .then(() => {
      proxy?.$modal.msgSuccess('地点节点移动成功')
      visible.value = false
      emit('moved')
    })
    .finally(() => {
      submitting.value = false
    })
}

defineExpose({ open })
</script>
