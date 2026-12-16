<script setup name="PurchaseItemCategory" lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'

import {
  changeItemCategoryStatus,
  createItemCategory,
  getItemCategoryTree,
  removeItemCategory,
  updateItemCategory
} from '@/api/gad/purchase/item-category'
import type {
  ItemCategoryNode,
  ItemCategoryStatus,
  ItemCategoryUpdatePayload,
  ItemCategoryUpsertPayload
} from '@/types/gad/purchase/item-category'
import type { Id } from '@/types/gad/purchase/item'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-02.1.1 行政物品分类维护页（后端 `SupplyItemCategoryController`）。
 *
 * 口径：
 * - 树形表格展示 `/tree` 全量层级（最多五级，IT-E03/E13 由服务端裁决），
 *   父节点变更在分类已挂物品或有子级时会被后端拒绝，页面原样展示拒绝原因；
 * - 启停走独立 `POST /{id}/status`，`version` 必传，停用要求子树无在用物品；
 * - 删除接口只带 companyId（无版本参数），有物品/子级时后端拒绝；
 * - 分类编码由层级串接自动生成，表单不提供编码输入。
 */
const props = defineProps<{ companyId?: string | number }>()

const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:supply:category:list',
  add: 'gad:supply:category:add',
  edit: 'gad:supply:category:edit',
  enable: 'gad:supply:category:enable',
  remove: 'gad:supply:category:remove'
} as const

const MAX_LEVEL = 5

const loading = ref(false)
const tree = ref<ItemCategoryNode[]>([])
const statusFilter = ref<ItemCategoryStatus | ''>('')

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

/** 竞态守卫：快速切换状态过滤时丢弃过期回包 */
let treeRequestSeq = 0

async function loadTree(): Promise<void> {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法查询物品分类')
    return
  }
  if (!checkPermi([PERM.list])) {
    ElMessage.warning('当前用户没有物品分类查询权限')
    return
  }
  const seq = treeRequestSeq + 1
  treeRequestSeq = seq
  loading.value = true
  try {
    const nodes = await getItemCategoryTree(
      companyKey.value,
      statusFilter.value || undefined
    )
    if (seq !== treeRequestSeq) return
    tree.value = nodes
  } catch (error) {
    if (seq !== treeRequestSeq) return
    tree.value = []
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === treeRequestSeq) loading.value = false
  }
}

function handleFilterChange(): void {
  void loadTree()
}

// ---------------------------------------------------------------- 启停 / 删除

async function toggleStatus(node: ItemCategoryNode): Promise<void> {
  const target: ItemCategoryStatus = node.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE'
  if (node.version === undefined || node.version === null) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    void loadTree()
    return
  }
  try {
    const reason = await promptText(
      target === 'DISABLED'
        ? `停用分类「${node.categoryName}」（子树仍有在用物品会被拒绝）`
        : `启用分类「${node.categoryName}」`,
      target === 'DISABLED' ? '停用原因（必填）' : '启用原因（可选）',
      target === 'DISABLED'
    )
    await changeItemCategoryStatus(node.id, {
      companyId: companyKey.value,
      status: target,
      version: node.version,
      reason
    })
    ElMessage.success(target === 'DISABLED' ? '分类已停用' : '分类已启用')
    await loadTree()
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    if (isConflict(error)) {
      ElMessage.warning('分类已被他人修改，已刷新，请确认后重试')
    } else {
      // 「该分类或其下级仍有在用物品，不能停用」等业务拒绝原样透出
      ElMessage.error(errorMessage(error))
    }
    await loadTree()
  }
}

async function handleRemove(node: ItemCategoryNode): Promise<void> {
  try {
    await ElMessageBox.confirm(
      `删除分类「${node.categoryName}（${node.categoryCode}）」？有物品或子级时会被拒绝。`,
      '删除确认',
      { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' }
    )
    await removeItemCategory(node.id, companyKey.value)
    ElMessage.success('分类已删除')
    await loadTree()
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    // 「该分类下仍有物品/子分类」等拒绝原因直接展示（IT-E13 同口径）
    ElMessage.error(errorMessage(error))
    await loadTree()
  }
}

/** 乐观锁冲突判定：拦截器对业务码 409 可能吞 msg，统一走「刷新后看提示」 */
function isConflict(error: unknown): boolean {
  const message = normalizeError(error).message
  return message.includes('已被他人修改') || message.includes('请刷新后重试')
}

async function promptText(
  title: string,
  placeholder: string,
  required: boolean
): Promise<string | undefined> {
  const result = await ElMessageBox.prompt('', title, {
    inputType: 'textarea',
    inputPlaceholder: placeholder,
    inputValidator: (value: string) =>
      !required || (value ?? '').trim() !== '' ? true : '停用原因必填',
    confirmButtonText: '确定',
    cancelButtonText: '取消'
  })
  const text = String(result.value ?? '').trim()
  return text === '' ? undefined : text
}

// ---------------------------------------------------------------- 新增 / 编辑对话框

const dialogVisible = ref(false)
const dialogMode = ref<'create' | 'edit'>('create')
const saving = ref(false)
const formRef = ref<FormInstance>()
const editingId = ref<Id>('')
const formVersion = ref<number | undefined>(undefined)

const form = reactive({
  parentId: '' as Id | '',
  categoryName: '',
  sortOrder: undefined as number | undefined,
  description: ''
})

const rules = reactive<FormRules>({
  categoryName: [
    { required: true, message: '请输入分类名称', trigger: 'blur' },
    { max: 128, message: '分类名称不能超过 128 字', trigger: 'blur' }
  ]
})

/** 父节点候选：仅启用且不足五级的节点；编辑时排除自身子树 */
const parentOptions = computed(() => {
  const filterFn = (nodes: ItemCategoryNode[]): Array<Record<string, unknown>> =>
    nodes
      .filter((node) => {
        if (dialogMode.value === 'edit' && node.id === editingId.value) return false
        return node.status === 'ACTIVE' && (node.level ?? 1) < MAX_LEVEL
      })
      .map((node) => ({
        ...node,
        children: filterFn(node.children ?? [])
      }))
  return filterFn(tree.value)
})

function levelLimitReached(node: ItemCategoryNode): boolean {
  return (node.level ?? 1) >= MAX_LEVEL
}

function openCreate(parent?: ItemCategoryNode): void {
  if (parent && levelLimitReached(parent)) {
    ElMessage.warning(`分类最多 ${MAX_LEVEL} 级，不能在「${parent.categoryName}」下继续新增`)
    return
  }
  if (parent && parent.status !== 'ACTIVE') {
    ElMessage.warning('父分类已停用，不能在其下新增')
    return
  }
  dialogMode.value = 'create'
  editingId.value = ''
  formVersion.value = undefined
  Object.assign(form, {
    parentId: parent?.id ?? '',
    categoryName: '',
    sortOrder: undefined,
    description: ''
  })
  dialogVisible.value = true
}

function openEdit(node: ItemCategoryNode): void {
  dialogMode.value = 'edit'
  editingId.value = node.id
  formVersion.value = node.version
  Object.assign(form, {
    parentId: node.parentId ?? '',
    categoryName: node.categoryName,
    sortOrder: node.sortOrder,
    description: node.description ?? ''
  })
  dialogVisible.value = true
}

function buildPayload(): ItemCategoryUpsertPayload {
  const description = form.description.trim()
  return {
    companyId: companyKey.value,
    parentId: form.parentId || undefined,
    categoryName: form.categoryName.trim(),
    sortOrder: form.sortOrder,
    description: description === '' ? undefined : description
  }
}

async function handleSave(): Promise<void> {
  if (saving.value) return
  const formEl = formRef.value
  if (!formEl) return
  const valid = await formEl.validate().catch(() => false)
  if (!valid) return
  saving.value = true
  try {
    if (dialogMode.value === 'create') {
      await createItemCategory(buildPayload())
      ElMessage.success('分类已新增')
    } else {
      if (formVersion.value === undefined) {
        ElMessage.warning('缺少版本号，请关闭对话框刷新后重试')
        return
      }
      const payload: ItemCategoryUpdatePayload = {
        ...buildPayload(),
        version: formVersion.value
      }
      await updateItemCategory(editingId.value, payload)
      ElMessage.success('分类已保存')
    }
    dialogVisible.value = false
    await loadTree()
  } catch (error) {
    if (isConflict(error)) {
      ElMessage.warning('分类已被他人修改，已刷新列表，请确认后重试')
      dialogVisible.value = false
      await loadTree()
    } else {
      // 「已挂物品或已有子分类，不允许变更父节点」「分类最多五级」等原样透出
      ElMessage.error(errorMessage(error))
    }
  } finally {
    saving.value = false
  }
}

onMounted(() => {
  void loadTree()
})
</script>

<template>
  <div class="app-container purchase-item-category">
    <el-alert
      type="info"
      :closable="false"
      show-icon
      class="pic__alert"
      title="分类编码按层级串接自动生成，最多五级；物品只能挂末级启用分类"
      description="变更父节点仅在该分类没有物品且没有子级时允许（IT-E13）；停用要求子树无在用物品。"
    />
    <el-alert
      v-if="companyKey === ''"
      type="error"
      :closable="false"
      show-icon
      class="pic__alert"
      title="缺少公司上下文（companyId），本页查询与写入均不可用"
    />

    <el-form :inline="true" class="pic__filters">
      <el-form-item label="状态">
        <el-select v-model="statusFilter" clearable placeholder="全部" style="width: 130px" @change="handleFilterChange">
          <el-option label="启用" value="ACTIVE" />
          <el-option label="停用" value="DISABLED" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button icon="Refresh" @click="loadTree">刷新</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="pic__toolbar">
      <el-col :span="1.5">
        <el-button v-hasPermi="[PERM.add]" type="primary" plain icon="Plus" @click="openCreate()">
          新增根分类
        </el-button>
      </el-col>
    </el-row>

    <el-table
      v-loading="loading"
      :data="tree"
      row-key="id"
      border
      default-expand-all
      :tree-props="{ children: 'children' }"
    >
      <el-table-column prop="categoryName" label="分类名称" min-width="220" show-overflow-tooltip />
      <el-table-column prop="categoryCode" label="分类编码" width="180" show-overflow-tooltip />
      <el-table-column prop="categoryPath" label="层级路径" min-width="200" show-overflow-tooltip />
      <el-table-column label="级次" width="70" align="center">
        <template #default="{ row }">{{ row.level ?? '—' }}</template>
      </el-table-column>
      <el-table-column label="直挂物品" width="90" align="center">
        <template #default="{ row }">
          <el-tag v-if="row.itemCount > 0" type="warning" size="small">{{ row.itemCount }}</el-tag>
          <span v-else class="pic__muted">0</span>
        </template>
      </el-table-column>
      <el-table-column prop="sortOrder" label="排序" width="70" align="center" />
      <el-table-column label="状态" width="90" align="center">
        <template #default="{ row }">
          <el-tag :type="row.status === 'ACTIVE' ? 'success' : 'info'" size="small">
            {{ row.status === 'ACTIVE' ? '启用' : '停用' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="300" fixed="right">
        <template #default="{ row }">
          <el-button
            v-hasPermi="[PERM.add]"
            link
            type="primary"
            @click="openCreate(row)"
          >
            新增子级
          </el-button>
          <el-button
            v-hasPermi="[PERM.edit]"
            link
            type="primary"
            @click="openEdit(row)"
          >
            编辑
          </el-button>
          <el-button
            v-hasPermi="[PERM.enable]"
            link
            :type="row.status === 'ACTIVE' ? 'warning' : 'success'"
            @click="toggleStatus(row)"
          >
            {{ row.status === 'ACTIVE' ? '停用' : '启用' }}
          </el-button>
          <el-button
            v-hasPermi="[PERM.remove]"
            link
            type="danger"
            @click="handleRemove(row)"
          >
            删除
          </el-button>
        </template>
      </el-table-column>
      <template #empty>
        <el-empty :image-size="72" description="暂无物品分类" />
      </template>
    </el-table>

    <el-dialog
      v-model="dialogVisible"
      :title="dialogMode === 'create' ? (form.parentId ? '新增子分类' : '新增根分类') : '编辑分类'"
      width="520px"
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
        <el-form-item label="上级分类">
          <el-tree-select
            v-model="form.parentId"
            :data="parentOptions"
            :props="{ label: 'categoryName', children: 'children' }"
            node-key="id"
            value-key="id"
            check-strictly
            clearable
            filterable
            placeholder="留空为根分类"
            style="width: 100%"
          />
          <div v-if="dialogMode === 'edit'" class="pic__muted">
            变更父节点仅在该分类无物品且无子级时允许；超过五级或父级停用会被拒绝
          </div>
        </el-form-item>
        <el-form-item label="分类名称" prop="categoryName">
          <el-input v-model="form.categoryName" maxlength="128" placeholder="同级唯一判重由服务端裁决" />
        </el-form-item>
        <el-form-item label="排序号">
          <el-input-number v-model="form.sortOrder" :min="1" :max="9999" controls-position="right" placeholder="留空自动排到末尾" />
        </el-form-item>
        <el-form-item label="描述">
          <el-input v-model="form.description" type="textarea" :rows="2" maxlength="500" show-word-limit />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSave">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.purchase-item-category {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.pic__filters {
  margin-top: 4px;
}

.pic__toolbar {
  margin-bottom: 4px;
}

.pic__muted {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
</style>
