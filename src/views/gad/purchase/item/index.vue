<script setup name="PurchaseItem" lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'

import {
  closeItem,
  confirmItem,
  createItem,
  getItem,
  getItemActions,
  isItemDuplicateError,
  isItemVersionConflict,
  listItems,
  listItemOptions,
  rejectItem,
  removeItem,
  resumeItem,
  submitItem,
  suspendItem,
  updateItem
} from '@/api/gad/purchase/item'
import { getItemCategoryTree } from '@/api/gad/purchase/item-category'
import type {
  Id,
  ItemActionCode,
  ItemQueryParams,
  ItemStatus,
  SupplyItem
} from '@/types/gad/purchase/item'
import { ITEM_TYPE_OPTIONS } from '@/types/gad/purchase/item'
import type { ItemCategoryNode } from '@/types/gad/purchase/item-category'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'
import { listGadDictItems } from '@/api/gad/purchase/dict'
import type { GadDictOption } from '@/api/gad/purchase/dict'

/**
 * GAD-02.1.1 行政物品档案列表页。
 *
 * 边界（与后端 `SupplyItemController` 合同一致）：
 * - 按钮显隐只认 `GET /{id}/actions` 下发的 `availableActions`（列表 VO 不带该字段，
 *   所以翻页后逐行补齐），页面不复制 §10 状态机做客户端推断；
 * - 编码不可手输（IT-E12 系统发号），表单请求类型里就没有 itemCode 字段；
 * - 状态动作各走独立端点，`version` 一律取最新详情回传；出错即刷新，
 *   409「已被他人修改」引导用户确认新状态后重试；
 * - 判重冲突（IT-E01）：捕获后端「已存在相同物品」文案，用 `/options` 反查
 *   已有物品展示给用户，选择后可直接查看，避免重复建档；
 * - 分类筛选/挂载点用 `item-category/tree`，物品只允许挂末级启用分类（IT-E03），
 *   非叶子/停用节点在树选择里置灰，最终裁决仍在服务端。
 */
const props = defineProps<{ companyId?: string | number }>()

const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:supply:item:list',
  query: 'gad:supply:item:query',
  add: 'gad:supply:item:add',
  edit: 'gad:supply:item:edit',
  submit: 'gad:supply:item:submit',
  confirm: 'gad:supply:item:confirm',
  suspend: 'gad:supply:item:suspend',
  close: 'gad:supply:item:close',
  remove: 'gad:supply:item:remove',
  categoryList: 'gad:supply:category:list'
} as const

const ACTION_PERMISSIONS: Record<ItemActionCode, string> = {
  VIEW: PERM.query,
  EDIT: PERM.edit,
  SUBMIT: PERM.submit,
  CONFIRM: PERM.confirm,
  REJECT: PERM.confirm,
  SUSPEND: PERM.suspend,
  RESUME: PERM.suspend,
  CLOSE: PERM.close,
  REMOVE: PERM.remove
}

const ACTION_LABELS: Record<ItemActionCode, string> = {
  VIEW: '详情',
  EDIT: '编辑',
  SUBMIT: '提交',
  CONFIRM: '确认',
  REJECT: '驳回',
  SUSPEND: '暂停',
  RESUME: '恢复',
  CLOSE: '关闭',
  REMOVE: '删除'
}

const STATUS_LABELS: Record<ItemStatus, string> = {
  DRAFT: '草稿',
  PENDING_CONFIRM: '待确认',
  ACTIVE: '生效',
  SUSPENDED: '已暂停',
  CLOSED: '已关闭'
}

function statusTagType(status?: ItemStatus): 'info' | 'warning' | 'success' | 'danger' | 'primary' {
  if (status === 'ACTIVE') return 'success'
  if (status === 'PENDING_CONFIRM') return 'warning'
  if (status === 'SUSPENDED') return 'primary'
  if (status === 'CLOSED') return 'danger'
  return 'info'
}

// 计量单位字典：行政域字典种子在 gad_dict_*，权威读取口是 /gad/supply/dict，
// 不能走 /system/dict/data/type/**（那读的是 sys_dict，两边不同步会静默空表）。
const gad_supply_unit = ref<GadDictOption[]>([])
watch(
  companyKey,
  (company: string) => {
    if (company === '') return
    void listGadDictItems('gad_supply_unit', company)
      .then((items) => {
        gad_supply_unit.value = items
      })
      .catch(() => {
        gad_supply_unit.value = []
      })
  },
  { immediate: true }
)

function unitLabel(code?: string): string {
  if (!code) return '—'
  const hit = (gad_supply_unit.value ?? []).find(
    (item: { value: string; label: string }) => item.value === code
  )
  return hit ? `${hit.label}（${code}）` : code
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const busy = ref(false)
const rows = ref<SupplyItem[]>([])
const total = ref(0)
const includePending = ref(false)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  categoryId: '' as Id | '',
  itemType: '',
  status: '' as ItemStatus | ''
})

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

function offers(row: SupplyItem, code: ItemActionCode): boolean {
  return (row.availableActions ?? []).includes(code)
}

function hasAction(row: SupplyItem, code: ItemActionCode): boolean {
  return offers(row, code) && checkPermi([ACTION_PERMISSIONS[code]])
}

function buildQuery(): ItemQueryParams {
  return {
    pageNum: query.pageNum,
    pageSize: query.pageSize,
    companyId: companyKey.value,
    keyword: query.keyword.trim() === '' ? undefined : query.keyword.trim(),
    categoryId: query.categoryId || undefined,
    itemType: query.itemType || undefined,
    // includePending 开关：关闭时默认只看 ACTIVE；显式选择状态优先生效
    status: query.status || (includePending.value ? undefined : 'ACTIVE')
  }
}

/** 竞态守卫：翻页/切分类时旧请求回包一律丢弃 */
let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法查询物品档案')
    return
  }
  if (!checkPermi([PERM.list])) {
    ElMessage.warning('当前用户没有物品档案查询权限')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listItems(buildQuery())
    if (seq !== listRequestSeq) return
    rows.value = result.rows
    total.value = result.total
    void attachRowActions(seq)
  } catch (error) {
    if (seq !== listRequestSeq) return
    rows.value = []
    total.value = 0
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === listRequestSeq) loading.value = false
  }
}

/** 逐行取服务端动作；行内失败只影响该行按钮（不显示即不可操作）。
 *  必须通过 `rows.value` 代理回写，直接改原始对象不会触发渲染。 */
async function attachRowActions(seq: number): Promise<void> {
  const targets = [...rows.value]
  await Promise.all(
    targets.map(async (row, index) => {
      let actions: ItemActionCode[] = []
      try {
        actions = await getItemActions(row.id, companyKey.value)
      } catch {
        actions = []
      }
      if (seq !== listRequestSeq) return
      const cell = rows.value[index]
      if (cell && cell.id === row.id) cell.availableActions = actions
    })
  )
}

function handleQuery(): void {
  query.pageNum = 1
  void getList()
}

function handlePageChange(page: number): void {
  query.pageNum = page
  void getList()
}

function handleSizeChange(size: number): void {
  query.pageSize = size
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.keyword = ''
  query.categoryId = ''
  query.itemType = ''
  query.status = ''
  includePending.value = false
  currentCategory.value = undefined
  query.pageNum = 1
  void getList()
}

// ---------------------------------------------------------------- 分类树筛选

const categoryLoading = ref(false)
const categoryTree = ref<ItemCategoryNode[]>([])
const currentCategory = ref<ItemCategoryNode | undefined>(undefined)
const categoryDenied = ref(false)

async function loadCategoryTree(): Promise<void> {
  if (companyKey.value === '') return
  if (!checkPermi([PERM.categoryList])) {
    categoryDenied.value = true
    return
  }
  categoryLoading.value = true
  try {
    categoryTree.value = await getItemCategoryTree(companyKey.value)
    categoryDenied.value = false
  } catch {
    // 分类树只服务筛选，失败不阻断列表；给出可重试提示即可
    categoryTree.value = []
    categoryDenied.value = false
  } finally {
    categoryLoading.value = false
  }
}

function handleCategoryClick(node: ItemCategoryNode): void {
  if (currentCategory.value?.id === node.id) {
    currentCategory.value = undefined
    query.categoryId = ''
  } else {
    currentCategory.value = node
    query.categoryId = node.id
  }
  query.pageNum = 1
  void getList()
}

function clearCategoryFilter(): void {
  currentCategory.value = undefined
  query.categoryId = ''
  query.pageNum = 1
  void getList()
}

/** 表单挂载点树：物品只能挂末级启用分类（IT-E03），其余置灰 */
const formCategoryTree = computed(() => markSelectable(categoryTree.value))

function markSelectable(nodes: ItemCategoryNode[]): Array<Record<string, unknown>> {
  return nodes.map((node) => ({
    ...node,
    disabled: node.status !== 'ACTIVE' || (node.children?.length ?? 0) > 0,
    children: markSelectable(node.children ?? [])
  }))
}

// ---------------------------------------------------------------- 状态动作

/**
 * 动作各走各的端点；version 必传。
 * 出错统一刷新列表：409 在 request 拦截器层会吞掉业务 msg，
 * 无法逐字判定，所以按「刷新 + 引导重试」口径处理。
 */
async function handleAction(row: SupplyItem, code: ItemActionCode): Promise<void> {
  if (busy.value) return
  if (!hasAction(row, code)) {
    ElMessage.warning(checkPermi([ACTION_PERMISSIONS[code]])
      ? `当前状态不支持「${ACTION_LABELS[code]}」，请刷新后查看`
      : `缺少权限：${ACTION_PERMISSIONS[code]}`)
    return
  }
  if (row.version === undefined || row.version === null) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    void getList()
    return
  }
  const params = { companyId: companyKey.value, version: row.version }
  busy.value = true
  try {
    switch (code) {
      case 'SUBMIT': {
        await ElMessageBox.confirm(
          `确认提交物品「${row.itemName}（${row.itemCode}）」进入确认流程？提交后不可自行撤回。`,
          '提交确认',
          { confirmButtonText: '提交', cancelButtonText: '取消', type: 'warning' }
        )
        await submitItem(row.id, params)
        break
      }
      case 'CONFIRM': {
        const remark = await promptText('确认物品', '确认备注（可选）', false)
        await confirmItem(row.id, { ...params, remark })
        break
      }
      case 'REJECT': {
        const reason = await promptText('驳回物品', '驳回原因（必填）', true)
        await rejectItem(row.id, { ...params, reason })
        break
      }
      case 'SUSPEND': {
        const reason = await promptText('暂停物品', '暂停原因（必填，将记入状态日志）', true)
        await suspendItem(row.id, { ...params, reason })
        break
      }
      case 'RESUME': {
        const reason = await promptText('恢复物品', '恢复原因（可选）', false)
        await resumeItem(row.id, { ...params, reason })
        break
      }
      case 'CLOSE': {
        const reason = await promptText('关闭物品', '关闭原因（必填；关闭不可逆）', true)
        await closeItem(row.id, { ...params, reason })
        break
      }
      case 'REMOVE': {
        await ElMessageBox.confirm(
          `删除草稿物品「${row.itemName}」？编码作废保留，不回流流水池。`,
          '删除确认',
          { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' }
        )
        await removeItem(row.id, params)
        break
      }
      default:
        return
    }
    ElMessage.success(`「${row.itemName}」${ACTION_LABELS[code]}成功`)
    await getList()
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    if (isItemVersionConflict(error)) {
      ElMessage.warning('该物品已被他人修改，列表已刷新，请确认最新状态后重试')
    } else {
      ElMessage.error(errorMessage(error))
    }
    await getList()
  } finally {
    busy.value = false
  }
}

/** ElMessageBox 取消会 reject('cancel')，交给调用方 catch 区分 */
async function promptText(
  title: string,
  placeholder: string,
  required: boolean
): Promise<string | undefined> {
  const result = await ElMessageBox.prompt('', title, {
    inputType: 'textarea',
    inputPlaceholder: placeholder,
    inputValidator: (value: string) =>
      !required || (value ?? '').trim() !== '' ? true : '该项为必填',
    confirmButtonText: '确定',
    cancelButtonText: '取消'
  })
  const text = String(result.value ?? '').trim()
  return text === '' ? undefined : text
}

// ---------------------------------------------------------------- 详情抽屉

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<SupplyItem | undefined>(undefined)

async function openDetail(row: SupplyItem): Promise<void> {
  if (!checkPermi([PERM.query])) {
    ElMessage.warning('当前用户没有物品详情查询权限')
    return
  }
  detailLoading.value = true
  detailVisible.value = true
  try {
    detail.value = await getItem(row.id, companyKey.value)
    detail.value.availableActions = await getItemActions(row.id, companyKey.value)
  } catch (error) {
    detail.value = undefined
    ElMessage.error(errorMessage(error))
  } finally {
    detailLoading.value = false
  }
}

// ---------------------------------------------------------------- 判重冲突（IT-E01）

const duplicateVisible = ref(false)
const duplicateMessage = ref('')
const duplicateItems = ref<SupplyItem[]>([])

/** 建档被判重拒绝后，反查已有物品供用户「使用已有物品」 */
async function showDuplicates(error: unknown): Promise<void> {
  const message = normalizeError(error).message
  duplicateMessage.value = message
  duplicateItems.value = []
  duplicateVisible.value = true
  const codeMatch = message.match(/GAD-IT\d+/)
  const keyword = codeMatch ? codeMatch[0] : form.itemName.trim()
  try {
    duplicateItems.value = await listItemOptions({
      companyId: companyKey.value,
      keyword,
      categoryId: form.categoryId || undefined,
      includePending: true,
      limit: 10
    })
  } catch {
    // 反查失败不影响对话框：仍展示后端提示原文
  }
}

async function useExistingItem(item: SupplyItem): Promise<void> {
  duplicateVisible.value = false
  formVisible.value = false
  await openDetail(item)
}

// ---------------------------------------------------------------- 新增/编辑抽屉

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const saving = ref(false)
const formRef = ref<FormInstance>()
const editingId = ref<Id>('')
const editingItemCode = ref('')
const formVersion = ref<number | undefined>(undefined)

function emptyForm() {
  return {
    categoryId: '' as Id | '',
    itemName: '',
    aliasNames: '',
    specification: '',
    brand: '',
    unitCode: '',
    purchaseUnitCode: '',
    stockUnitCode: '',
    purchaseConversion: '',
    itemType: '',
    inventoryControl: 0,
    lotControl: 0,
    qualityControl: 0,
    minStockQty: '',
    maxStockQty: '',
    safetyStockQty: '',
    defaultPrice: '',
    currencyCode: '',
    description: '',
    usageScene: ''
  }
}

const form = reactive(emptyForm())

const DECIMAL_PATTERN = /^\d+(\.\d{1,6})?$/

function validateDecimal(required: boolean) {
  return (_rule: unknown, value: string, callback: (error?: Error) => void) => {
    const text = (value ?? '').trim()
    if (text === '') {
      callback(required ? new Error('请输入数值') : undefined)
      return
    }
    callback(DECIMAL_PATTERN.test(text) ? undefined : new Error('请输入非负小数（最多 6 位）'))
  }
}

const rules = reactive<FormRules>({
  itemName: [
    { required: true, message: '请输入物品名称', trigger: 'blur' },
    { max: 200, message: '物品名称不能超过 200 字', trigger: 'blur' }
  ],
  categoryId: [{ required: true, message: '请选择末级分类', trigger: 'change' }],
  unitCode: [{ required: true, message: '请选择计量单位', trigger: 'change' }],
  purchaseConversion: [{ validator: validateDecimal(false), trigger: 'blur' }],
  minStockQty: [{ validator: validateDecimal(false), trigger: 'blur' }],
  maxStockQty: [{ validator: validateDecimal(false), trigger: 'blur' }],
  safetyStockQty: [{ validator: validateDecimal(false), trigger: 'blur' }],
  defaultPrice: [{ validator: validateDecimal(false), trigger: 'blur' }]
})

function trimmed(value: string): string | undefined {
  const text = (value ?? '').trim()
  return text === '' ? undefined : text
}

function buildPayload() {
  return {
    companyId: companyKey.value,
    categoryId: form.categoryId || undefined,
    itemName: form.itemName.trim(),
    aliasNames: trimmed(form.aliasNames),
    specification: trimmed(form.specification),
    brand: trimmed(form.brand),
    unitCode: form.unitCode.trim(),
    purchaseUnitCode: trimmed(form.purchaseUnitCode),
    stockUnitCode: trimmed(form.stockUnitCode),
    purchaseConversion: trimmed(form.purchaseConversion),
    itemType: form.itemType || undefined,
    inventoryControl: form.inventoryControl,
    lotControl: form.lotControl,
    qualityControl: form.qualityControl,
    minStockQty: trimmed(form.minStockQty),
    maxStockQty: trimmed(form.maxStockQty),
    safetyStockQty: trimmed(form.safetyStockQty),
    defaultPrice: trimmed(form.defaultPrice),
    currencyCode: trimmed(form.currencyCode),
    description: trimmed(form.description),
    usageScene: trimmed(form.usageScene)
  }
}

function fillForm(source: SupplyItem): void {
  Object.assign(form, emptyForm(), {
    categoryId: source.categoryId ?? '',
    itemName: source.itemName ?? '',
    aliasNames: source.aliasNames ?? '',
    specification: source.specification ?? '',
    brand: source.brand ?? '',
    unitCode: source.unitCode ?? '',
    purchaseUnitCode: source.purchaseUnitCode ?? '',
    stockUnitCode: source.stockUnitCode ?? '',
    purchaseConversion: source.purchaseConversion ?? '',
    itemType: source.itemType ?? '',
    inventoryControl: source.inventoryControl ?? 0,
    lotControl: source.lotControl ?? 0,
    qualityControl: source.qualityControl ?? 0,
    minStockQty: source.minStockQty ?? '',
    maxStockQty: source.maxStockQty ?? '',
    safetyStockQty: source.safetyStockQty ?? '',
    defaultPrice: source.defaultPrice ?? '',
    currencyCode: source.currencyCode ?? '',
    description: source.description ?? '',
    usageScene: source.usageScene ?? ''
  })
}

function openCreate(): void {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法新增物品')
    return
  }
  formMode.value = 'create'
  editingId.value = ''
  editingItemCode.value = ''
  formVersion.value = undefined
  Object.assign(form, emptyForm())
  if (currentCategory.value) form.categoryId = currentCategory.value.id
  formVisible.value = true
}

async function openEdit(row: SupplyItem): Promise<void> {
  if (!hasAction(row, 'EDIT')) {
    ElMessage.warning('当前状态或服务端动作不允许编辑')
    return
  }
  try {
    // 编辑必须拿最新 version，列表行缓存的版本可能已过期
    const detailItem = await getItem(row.id, companyKey.value)
    formMode.value = 'edit'
    editingId.value = detailItem.id
    editingItemCode.value = detailItem.itemCode
    formVersion.value = detailItem.version
    fillForm(detailItem)
    formVisible.value = true
  } catch (error) {
    if (isItemVersionConflict(error)) {
      ElMessage.warning('物品已被他人修改，列表已刷新')
      void getList()
    } else {
      ElMessage.error(errorMessage(error))
    }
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
    if (formMode.value === 'create') {
      await createItem(buildPayload())
      ElMessage.success('物品草稿已创建，请提交后由他人确认')
    } else {
      if (formVersion.value === undefined) {
        ElMessage.warning('缺少版本号，请关闭抽屉刷新后重试')
        return
      }
      await updateItem(editingId.value, { ...buildPayload(), version: formVersion.value })
      ElMessage.success('物品已保存')
    }
    formVisible.value = false
    void getList()
  } catch (error) {
    if (formMode.value === 'create' && isItemDuplicateError(error)) {
      // IT-E01：展示已有物品，允许直接选用而不新建
      await showDuplicates(error)
    } else if (isItemVersionConflict(error)) {
      ElMessage.warning('物品已被他人修改，已关闭表单并刷新，请核对最新内容后重试')
      formVisible.value = false
      void getList()
    } else {
      ElMessage.error(errorMessage(error))
    }
  } finally {
    saving.value = false
  }
}

// ---------------------------------------------------------------- 生命周期

function bootstrap(): void {
  currentCategory.value = undefined
  void loadCategoryTree()
  void getList()
}

onMounted(bootstrap)

watch(companyKey, (value: string, previous: string) => {
  if (value !== previous) {
    query.pageNum = 1
    bootstrap()
  }
})
</script>

<template>
  <div class="app-container purchase-item">
    <el-alert
      type="info"
      :closable="false"
      show-icon
      class="pi__alert"
      title="物品编码由系统发号自动生成；建档后需提交并由他人确认方可生效（F6）"
      description="按钮显隐以后端下发的可执行动作为准；判重命中时请优先使用已有物品，避免重复建档。"
    />
    <el-alert
      v-if="companyKey === ''"
      type="error"
      :closable="false"
      show-icon
      class="pi__alert"
      title="缺少公司上下文（companyId），本页查询与写入均不可用"
    />

    <el-row :gutter="12">
      <!-- 分类树筛选 -->
      <el-col :span="5">
        <el-card shadow="never" class="pi__tree-card" v-loading="categoryLoading">
          <template #header>
            <div class="pi__tree-header">
              <span>物品分类</span>
              <el-button link type="primary" @click="clearCategoryFilter">清除筛选</el-button>
            </div>
          </template>
          <el-tree
            v-if="!categoryDenied"
            :data="categoryTree"
            node-key="id"
            :expand-on-click-node="false"
            :highlight-current="true"
            :current-node-key="query.categoryId || undefined"
            @node-click="handleCategoryClick"
          >
            <template #default="{ data }">
              <span class="pi__tree-node">
                <span>{{ data.categoryName }}</span>
                <el-tag v-if="data.status !== 'ACTIVE'" type="info" size="small">停用</el-tag>
                <span v-if="data.itemCount > 0" class="pi__muted">{{ data.itemCount }}</span>
              </span>
            </template>
          </el-tree>
          <el-empty v-else :image-size="60" description="无分类查询权限" />
        </el-card>
      </el-col>

      <!-- 列表主体 -->
      <el-col :span="19">
        <el-form :inline="true" :model="query" class="pi__filters">
          <el-form-item label="关键字">
            <el-input
              v-model="query.keyword"
              clearable
              placeholder="物品名称 / 编码"
              style="width: 200px"
              @keyup.enter="handleQuery"
            />
          </el-form-item>
          <el-form-item label="类别">
            <el-select v-model="query.itemType" clearable placeholder="全部" style="width: 120px">
              <el-option
                v-for="item in ITEM_TYPE_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="状态">
            <el-select v-model="query.status" clearable placeholder="全部" style="width: 120px">
              <el-option label="草稿" value="DRAFT" />
              <el-option label="待确认" value="PENDING_CONFIRM" />
              <el-option label="生效" value="ACTIVE" />
              <el-option label="已暂停" value="SUSPENDED" />
              <el-option label="已关闭" value="CLOSED" />
            </el-select>
          </el-form-item>
          <el-form-item label="含待确认">
            <el-tooltip content="默认只看生效（ACTIVE）物品；打开后展示全部状态（含草稿/待确认）" placement="top">
              <el-switch v-model="includePending" :disabled="query.status !== ''" @change="handleQuery" />
            </el-tooltip>
          </el-form-item>
          <el-form-item>
            <el-button type="primary" icon="Search" @click="handleQuery">查询</el-button>
            <el-button icon="Refresh" @click="resetQuery">重置</el-button>
          </el-form-item>
        </el-form>

        <el-row :gutter="10" class="pi__toolbar">
          <el-col :span="1.5">
            <el-button v-hasPermi="[PERM.add]" type="primary" plain icon="Plus" @click="openCreate">
              新增物品
            </el-button>
          </el-col>
          <el-col :span="1.5">
            <el-button icon="Refresh" @click="getList">刷新</el-button>
          </el-col>
        </el-row>

        <el-table v-loading="loading" :data="rows" row-key="id" border>
          <el-table-column prop="itemCode" label="物品编码" width="150" show-overflow-tooltip />
          <el-table-column prop="itemName" label="物品名称" min-width="170" show-overflow-tooltip />
          <el-table-column label="分类" width="140" show-overflow-tooltip>
            <template #default="{ row }">{{ row.categoryName || '—' }}</template>
          </el-table-column>
          <el-table-column label="规格/品牌" min-width="150" show-overflow-tooltip>
            <template #default="{ row }">
              {{ [row.specification, row.brand].filter(Boolean).join(' / ') || '—' }}
            </template>
          </el-table-column>
          <el-table-column label="单位" width="110" show-overflow-tooltip>
            <template #default="{ row }">{{ unitLabel(row.unitCode) }}</template>
          </el-table-column>
          <el-table-column label="库存管理" width="90" align="center">
            <template #default="{ row }">
              <el-tag :type="row.inventoryControl === 1 ? 'success' : 'info'" size="small">
                {{ row.inventoryControl === 1 ? '是' : '否' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="状态" width="100" align="center">
            <template #default="{ row }">
              <el-tooltip v-if="row.status === 'SUSPENDED' && row.suspendReason" :content="row.suspendReason">
                <el-tag :type="statusTagType(row.status)" size="small">
                  {{ STATUS_LABELS[row.status as ItemStatus] ?? row.status }}
                </el-tag>
              </el-tooltip>
              <el-tag v-else :type="statusTagType(row.status)" size="small">
                {{ STATUS_LABELS[row.status as ItemStatus] ?? row.status }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="最近修改" width="160">
            <template #default="{ row }">{{ formatDateTime(row.updatedAt || row.createdAt) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="330" fixed="right">
            <template #default="{ row }">
              <el-button v-hasPermi="[PERM.query]" link type="primary" @click="openDetail(row)">
                详情
              </el-button>
              <el-button
                v-if="offers(row, 'EDIT')"
                v-hasPermi="[PERM.edit]"
                link
                type="primary"
                @click="openEdit(row)"
              >
                编辑
              </el-button>
              <el-button
                v-if="offers(row, 'SUBMIT')"
                v-hasPermi="[PERM.submit]"
                link
                type="primary"
                @click="handleAction(row, 'SUBMIT')"
              >
                提交
              </el-button>
              <el-button
                v-if="offers(row, 'CONFIRM')"
                v-hasPermi="[PERM.confirm]"
                link
                type="success"
                @click="handleAction(row, 'CONFIRM')"
              >
                确认
              </el-button>
              <el-button
                v-if="offers(row, 'REJECT')"
                v-hasPermi="[PERM.confirm]"
                link
                type="warning"
                @click="handleAction(row, 'REJECT')"
              >
                驳回
              </el-button>
              <el-button
                v-if="offers(row, 'SUSPEND')"
                v-hasPermi="[PERM.suspend]"
                link
                type="warning"
                @click="handleAction(row, 'SUSPEND')"
              >
                暂停
              </el-button>
              <el-button
                v-if="offers(row, 'RESUME')"
                v-hasPermi="[PERM.suspend]"
                link
                type="success"
                @click="handleAction(row, 'RESUME')"
              >
                恢复
              </el-button>
              <el-button
                v-if="offers(row, 'CLOSE')"
                v-hasPermi="[PERM.close]"
                link
                type="danger"
                @click="handleAction(row, 'CLOSE')"
              >
                关闭
              </el-button>
              <el-button
                v-if="offers(row, 'REMOVE')"
                v-hasPermi="[PERM.remove]"
                link
                type="danger"
                @click="handleAction(row, 'REMOVE')"
              >
                删除
              </el-button>
            </template>
          </el-table-column>
          <template #empty>
            <el-empty :image-size="72" description="暂无物品档案" />
          </template>
        </el-table>

        <el-pagination
          :current-page="query.pageNum"
          :page-size="query.pageSize"
          :total="total"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next, jumper"
          class="pi__pagination"
          @size-change="handleSizeChange"
          @current-change="handlePageChange"
        />
      </el-col>
    </el-row>

    <!-- 新增 / 编辑抽屉 -->
    <el-drawer v-model="formVisible" :title="formMode === 'create' ? '新增物品' : '编辑物品'" size="640px">
      <el-form ref="formRef" :model="form" :rules="rules" label-width="110px">
        <el-form-item label="物品编码">
          <el-input
            :model-value="editingItemCode"
            placeholder="系统自动生成（GAD-IT 前缀），不支持手工指定"
            disabled
          />
        </el-form-item>
        <el-form-item label="所属分类" prop="categoryId">
          <el-tree-select
            v-model="form.categoryId"
            :data="formCategoryTree"
            :props="{ label: 'categoryName', children: 'children', disabled: 'disabled' }"
            node-key="id"
            value-key="id"
            check-strictly
            clearable
            filterable
            placeholder="仅可挂末级启用分类"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="物品名称" prop="itemName">
          <el-input v-model="form.itemName" maxlength="200" placeholder="同分类下名称+规格判重" />
        </el-form-item>
        <el-form-item label="别名">
          <el-input v-model="form.aliasNames" maxlength="256" placeholder="多个别名用分号分隔" />
        </el-form-item>
        <el-form-item label="规格型号">
          <el-input v-model="form.specification" maxlength="128" />
        </el-form-item>
        <el-form-item label="品牌">
          <el-input v-model="form.brand" maxlength="64" />
        </el-form-item>
        <el-form-item label="计量单位" prop="unitCode">
          <el-select
            v-model="form.unitCode"
            filterable
            allow-create
            default-first-option
            placeholder="字典 gad_supply_unit；字典未就绪时可直接输入编码"
            style="width: 100%"
          >
            <el-option
              v-for="dict in gad_supply_unit"
              :key="dict.value"
              :label="`${dict.label}（${dict.value}）`"
              :value="dict.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="物品类别">
          <el-select v-model="form.itemType" clearable placeholder="请选择" style="width: 100%">
            <el-option
              v-for="item in ITEM_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-divider content-position="left">单位与换算</el-divider>
        <el-form-item label="采购单位">
          <el-select v-model="form.purchaseUnitCode" filterable clearable allow-create default-first-option placeholder="与计量单位一致可留空" style="width: 100%">
            <el-option v-for="dict in gad_supply_unit" :key="dict.value" :label="`${dict.label}（${dict.value}）`" :value="dict.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="库存单位">
          <el-select v-model="form.stockUnitCode" filterable clearable allow-create default-first-option placeholder="与计量单位一致可留空" style="width: 100%">
            <el-option v-for="dict in gad_supply_unit" :key="dict.value" :label="`${dict.label}（${dict.value}）`" :value="dict.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="换算系数" prop="purchaseConversion">
          <el-input v-model="form.purchaseConversion" placeholder="采购单位与库存单位不一致时必填，>0" />
        </el-form-item>
        <el-divider content-position="left">管控属性</el-divider>
        <el-form-item label="库存管理">
          <el-switch v-model="form.inventoryControl" :active-value="1" :inactive-value="0" />
        </el-form-item>
        <el-form-item label="批次管理">
          <el-tooltip content="批次管理仅适用于纳入库存管理的物品（IT-E10 由服务端裁决）" placement="top">
            <el-switch v-model="form.lotControl" :active-value="1" :inactive-value="0" />
          </el-tooltip>
        </el-form-item>
        <el-form-item label="质量验收">
          <el-switch v-model="form.qualityControl" :active-value="1" :inactive-value="0" />
        </el-form-item>
        <el-form-item label="最低库存" prop="minStockQty">
          <el-input v-model="form.minStockQty" placeholder="非负小数，可不填" />
        </el-form-item>
        <el-form-item label="最高库存" prop="maxStockQty">
          <el-input v-model="form.maxStockQty" placeholder="不得小于最低库存" />
        </el-form-item>
        <el-form-item label="安全库存" prop="safetyStockQty">
          <el-input v-model="form.safetyStockQty" placeholder="非负小数，可不填" />
        </el-form-item>
        <el-form-item label="参考单价" prop="defaultPrice">
          <el-input v-model="form.defaultPrice" placeholder="非负小数，可不填" />
        </el-form-item>
        <el-form-item label="币种">
          <el-input v-model="form.currencyCode" maxlength="3" placeholder="如 CNY" />
        </el-form-item>
        <el-form-item label="用途场景">
          <el-input v-model="form.usageScene" maxlength="256" />
        </el-form-item>
        <el-form-item label="备注说明">
          <el-input v-model="form.description" type="textarea" :rows="2" maxlength="500" show-word-limit />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="formVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSave">保存</el-button>
      </template>
    </el-drawer>

    <!-- 判重冲突：展示已有物品（IT-E01） -->
    <el-dialog v-model="duplicateVisible" title="已存在相同物品" width="720px">
      <el-alert type="warning" :closable="false" show-icon :title="duplicateMessage" />
      <el-table :data="duplicateItems" size="small" class="pi__dup-table">
        <el-table-column prop="itemCode" label="编码" width="150" />
        <el-table-column prop="itemName" label="名称" min-width="160" show-overflow-tooltip />
        <el-table-column label="规格" min-width="120" show-overflow-tooltip>
          <template #default="{ row }">{{ row.specification || '—' }}</template>
        </el-table-column>
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="statusTagType(row.status)" size="small">
              {{ STATUS_LABELS[row.status as ItemStatus] ?? row.status }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="120">
          <template #default="{ row }">
            <el-button link type="primary" @click="useExistingItem(row)">使用已有物品</el-button>
          </template>
        </el-table-column>
        <template #empty>
          <div class="pi__muted">未能反查到可展示的已有物品，请刷新列表确认。</div>
        </template>
      </el-table>
      <template #footer>
        <el-button @click="duplicateVisible = false">继续新建</el-button>
      </template>
    </el-dialog>

    <!-- 详情抽屉 -->
    <el-drawer v-model="detailVisible" title="物品详情" size="560px">
      <div v-loading="detailLoading">
        <el-descriptions v-if="detail" :column="1" border size="small">
          <el-descriptions-item label="物品编码">{{ detail.itemCode }}</el-descriptions-item>
          <el-descriptions-item label="物品名称">{{ detail.itemName }}</el-descriptions-item>
          <el-descriptions-item label="别名">{{ detail.aliasNames || '—' }}</el-descriptions-item>
          <el-descriptions-item label="分类">{{ detail.categoryName || '—' }}</el-descriptions-item>
          <el-descriptions-item label="规格/品牌">
            {{ [detail.specification, detail.brand].filter(Boolean).join(' / ') || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="计量单位">{{ unitLabel(detail.unitCode) }}</el-descriptions-item>
          <el-descriptions-item label="采购/库存单位">
            {{ unitLabel(detail.purchaseUnitCode) }} / {{ unitLabel(detail.stockUnitCode) }}
            <span v-if="detail.purchaseConversion" class="pi__muted">
              换算 {{ detail.purchaseConversion }}
            </span>
          </el-descriptions-item>
          <el-descriptions-item label="物品类别">
            {{ ITEM_TYPE_OPTIONS.find((item: { value: string; label: string }) => item.value === detail.itemType)?.label || detail.itemType || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="管控属性">
            库存 {{ detail.inventoryControl === 1 ? '是' : '否' }} /
            批次 {{ detail.lotControl === 1 ? '是' : '否' }} /
            验收 {{ detail.qualityControl === 1 ? '是' : '否' }}
          </el-descriptions-item>
          <el-descriptions-item label="库存下限/上限/安全">
            {{ detail.minStockQty || '—' }} / {{ detail.maxStockQty || '—' }} / {{ detail.safetyStockQty || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="参考单价">
            {{ detail.defaultPrice || '—' }} {{ detail.currencyCode || '' }}
          </el-descriptions-item>
          <el-descriptions-item label="用途场景">{{ detail.usageScene || '—' }}</el-descriptions-item>
          <el-descriptions-item label="备注说明">{{ detail.description || '—' }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="statusTagType(detail.status)" size="small">
              {{ STATUS_LABELS[detail.status] ?? detail.status }}
            </el-tag>
            <el-tag class="pi__tag-gap" size="small" type="info">
              确认：{{ detail.confirmStatus || '—' }}
            </el-tag>
            <el-tag v-if="detail.createdFrom" class="pi__tag-gap" size="small">
              {{ detail.createdFrom === 'PURCHASE_QUICK' ? '采购快建' : '正式建档' }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item v-if="detail.suspendReason" label="暂停原因">
            {{ detail.suspendReason }}
          </el-descriptions-item>
          <el-descriptions-item v-if="detail.confirmRemark" label="确认备注">
            {{ detail.confirmRemark }}
          </el-descriptions-item>
          <el-descriptions-item label="提交/确认">
            {{ formatDateTime(detail.submittedAt) }} → {{ formatDateTime(detail.confirmedAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="创建/最近修改">
            {{ formatDateTime(detail.createdAt) }} / {{ formatDateTime(detail.updatedAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="版本号">{{ detail.version ?? '—' }}</el-descriptions-item>
        </el-descriptions>
        <el-empty v-else-if="!detailLoading" :image-size="72" description="暂无详情数据" />
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.purchase-item {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.pi__alert {
  margin-bottom: 0;
}

.pi__tree-card {
  min-height: 420px;
}

.pi__tree-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.pi__tree-node {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.pi__filters {
  margin-top: 0;
}

.pi__toolbar {
  margin-bottom: 8px;
}

.pi__muted {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.pi__dup-table {
  margin-top: 8px;
}

.pi__tag-gap {
  margin-left: 6px;
}

.pi__pagination {
  margin-top: 8px;
  justify-content: flex-end;
}
</style>
