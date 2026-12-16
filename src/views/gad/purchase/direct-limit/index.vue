<script setup name="PurchaseDirectLimit" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'

import {
  createLimit,
  disableLimit,
  enableLimit,
  isLimitVersionConflict,
  listLimits,
  removeLimit,
  updateLimit
} from '@/api/gad/purchase/direct-limit'
import type {
  DirectPurchaseLimit,
  Id,
  LimitQueryParams,
  LimitStatus,
  LimitUpsertPayload
} from '@/types/gad/purchase/direct-limit'
import { getItemCategoryTree } from '@/api/gad/purchase/item-category'
import type { ItemCategoryNode } from '@/types/gad/purchase/item-category'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-02.1.5 §4 零星采购限额配置页。
 *
 * 边界（与后端 `SupplyDirectLimitController` 合同一致）：
 * - 限额 = 角色（roleKey）+ 分类（可空 = 该角色全分类）+ 三个金额上限，
 *   是执行侧三重校验与拆单三式（供应商+分类 30 天滚动、经办人月度）的数据源；
 * - 上限留空 = 对应拆单式不启用（服务端按 NULL 处理）；
 * - 启用/停用/调整/删除均为 CAS 动作（version 取列表回传），启用中的限额不可删除；
 * - 本切片后端既无状态动作矩阵也无 `availableActions` 列（`DirectPurchaseLimitVO` 不带该字段），
 *   故启停按钮按 status 两态互斥显隐、调整对两态均开放（服务端 `update` 不限状态），
 *   这不属于前端重算状态机；新增入口按 `limit:add` 权限位兜底。
 * - 生效日为服务端必填（`applyEditable` 走 `parseDate(value, "生效日", true)`），
 *   失效日可空（= 长期）且不得早于生效日；新建记录服务端直接落 `ACTIVE`。
 */
const props = defineProps<{ companyId?: string | number }>()

const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:supply:limit:list',
  query: 'gad:supply:limit:query',
  add: 'gad:supply:limit:add',
  edit: 'gad:supply:limit:edit',
  enable: 'gad:supply:limit:enable',
  categoryList: 'gad:supply:category:list'
} as const

const STATUS_LABELS: Record<LimitStatus, string> = {
  ACTIVE: '启用',
  DISABLED: '停用'
}

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const busy = ref(false)
const rows = ref<DirectPurchaseLimit[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  roleKey: '',
  status: '' as LimitStatus | ''
})

function buildQuery(): LimitQueryParams {
  return {
    pageNum: query.pageNum,
    pageSize: query.pageSize,
    companyId: companyKey.value,
    keyword: query.keyword.trim() === '' ? undefined : query.keyword.trim(),
    roleKey: query.roleKey.trim() === '' ? undefined : query.roleKey.trim(),
    status: query.status || undefined
  }
}

/** 竞态守卫：翻页/切条件时旧请求回包一律丢弃 */
let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法查询零星采购限额')
    return
  }
  if (!checkPermi([PERM.list])) {
    ElMessage.warning('当前用户没有限额配置查询权限')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listLimits(buildQuery())
    if (seq !== listRequestSeq) return
    rows.value = result.rows
    total.value = result.total
  } catch (error) {
    if (seq !== listRequestSeq) return
    rows.value = []
    total.value = 0
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === listRequestSeq) loading.value = false
  }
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
  query.roleKey = ''
  query.status = ''
  query.pageNum = 1
  void getList()
}

// ---------------------------------------------------------------- 分类选项

const categoryTree = ref<ItemCategoryNode[]>([])

async function loadCategoryTree(): Promise<void> {
  if (companyKey.value === '' || !checkPermi([PERM.categoryList])) return
  try {
    categoryTree.value = await getItemCategoryTree(companyKey.value)
  } catch {
    categoryTree.value = []
  }
}

// ---------------------------------------------------------------- 动作

async function handleEnable(row: DirectPurchaseLimit): Promise<void> {
  if (busy.value || row.version === undefined) {
    if (row.version === undefined) ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  busy.value = true
  try {
    await ElMessageBox.confirm(
      `启用限额「${row.limitName}」（角色 ${row.roleKey}）？启用后立即参与直接采购授权判定。`,
      '启用确认',
      { confirmButtonText: '启用', cancelButtonText: '取消', type: 'warning' }
    )
    await enableLimit(row.id, { companyId: companyKey.value, version: row.version })
    ElMessage.success('限额已启用')
    await getList()
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    if (isLimitVersionConflict(error)) {
      ElMessage.warning('限额已被他人修改，列表已刷新，请确认后重试')
    } else {
      ElMessage.error(errorMessage(error))
    }
    await getList()
  } finally {
    busy.value = false
  }
}

async function handleDisable(row: DirectPurchaseLimit): Promise<void> {
  if (busy.value || row.version === undefined) {
    if (row.version === undefined) ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  busy.value = true
  try {
    const result = await ElMessageBox.prompt('', `停用限额「${row.limitName}」`, {
      inputType: 'textarea',
      inputPlaceholder: '停用原因（必填）',
      inputValidator: (value: string) => ((value ?? '').trim() !== '' ? true : '停用原因必填'),
      confirmButtonText: '停用',
      cancelButtonText: '取消'
    })
    await disableLimit(row.id, {
      companyId: companyKey.value,
      version: row.version,
      reason: String(result.value ?? '').trim()
    })
    ElMessage.success('限额已停用')
    await getList()
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    if (isLimitVersionConflict(error)) {
      ElMessage.warning('限额已被他人修改，列表已刷新，请确认后重试')
    } else {
      ElMessage.error(errorMessage(error))
    }
    await getList()
  } finally {
    busy.value = false
  }
}

async function handleRemove(row: DirectPurchaseLimit): Promise<void> {
  if (busy.value || row.version === undefined) {
    if (row.version === undefined) ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  busy.value = true
  try {
    await ElMessageBox.confirm(
      `删除限额「${row.limitName}」？启用中的限额不可删除，请先停用。`,
      '删除确认',
      { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' }
    )
    await removeLimit(row.id, { companyId: companyKey.value, version: row.version })
    ElMessage.success('限额已删除')
    await getList()
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    if (isLimitVersionConflict(error)) {
      ElMessage.warning('限额已被他人修改，列表已刷新，请确认后重试')
    } else {
      ElMessage.error(errorMessage(error))
    }
    await getList()
  } finally {
    busy.value = false
  }
}

// ---------------------------------------------------------------- 新建/编辑对话框

const DECIMAL_PATTERN = /^\d+(\.\d{1,6})?$/

/** 十进制字符串比较（逐段比大小，不做浮点运算，金额禁止 Number 相加） */
function compareDecimal(a: string, b: string): number {
  const split = (text: string) => {
    const [intPart, fracPart = ''] = text.split('.')
    return { int: intPart.replace(/^0+(?=\d)/, ''), frac: fracPart.padEnd(6, '0') }
  }
  const left = split(a)
  const right = split(b)
  if (left.int.length !== right.int.length) return left.int.length > right.int.length ? 1 : -1
  if (left.int !== right.int) return left.int > right.int ? 1 : -1
  if (left.frac !== right.frac) return left.frac > right.frac ? 1 : -1
  return 0
}

function validateAmount(required: boolean, message: string, positive = false) {
  return (_rule: unknown, value: string, callback: (error?: Error) => void) => {
    const text = (value ?? '').trim()
    if (text === '') {
      callback(required ? new Error(message) : undefined)
      return
    }
    if (!DECIMAL_PATTERN.test(text)) {
      callback(new Error(positive ? '请输入正小数（最多 6 位）' : '请输入非负小数（最多 6 位）'))
      return
    }
    if (positive && compareDecimal(text, '0') <= 0) {
      callback(new Error('金额上限必须大于 0（服务端同口径拒绝）'))
      return
    }
    callback(undefined)
  }
}

/** 月度累计上限须 ≥ 单笔上限（服务端 `validate` 同规则） */
function validateMonthly(_rule: unknown, value: string, callback: (error?: Error) => void) {
  const text = (value ?? '').trim()
  const single = form.maxSingleAmount.trim()
  if (text === '') {
    callback(undefined)
    return
  }
  if (!DECIMAL_PATTERN.test(text)) {
    callback(new Error('请输入非负小数（最多 6 位）'))
    return
  }
  callback(single !== '' && compareDecimal(text, single) < 0
    ? new Error('月度累计上限不得低于单笔上限')
    : undefined)
}

/** 币种留空服务端按 CNY 落库；填写必须是 3 位 ISO 代码 */
function validateCurrency(_rule: unknown, value: string, callback: (error?: Error) => void) {
  const text = (value ?? '').trim()
  callback(text !== '' && text.length !== 3 ? new Error('币种需为 3 位 ISO 代码') : undefined)
}

/** 失效日不得早于生效日（服务端 `validate` 同规则；yyyy-MM-dd 可直接字典序比较） */
function validateEffectiveTo(_rule: unknown, value: string, callback: (error?: Error) => void) {
  const text = (value ?? '').trim()
  const from = form.effectiveFrom.trim()
  callback(text !== '' && from !== '' && text < from ? new Error('失效日不能早于生效日') : undefined)
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const saving = ref(false)
const formRef = ref<FormInstance>()
const editingId = ref<Id>('')
const formVersion = ref<number | undefined>(undefined)

const form = reactive({
  limitName: '',
  roleKey: '',
  categoryId: '' as Id | '',
  maxSingleAmount: '',
  maxMonthlyAmount: '',
  maxSupplierDailyAmount: '',
  currencyCode: 'CNY',
  effectiveFrom: '',
  effectiveTo: '',
  reason: ''
})

const rules = reactive<FormRules>({
  limitName: [
    { required: true, message: '请输入限额名称', trigger: 'blur' },
    { max: 200, message: '名称不能超过 200 字（服务端同口径）', trigger: 'blur' }
  ],
  roleKey: [{ required: true, message: '请输入授权角色标识（sys_role.role_key，须为经办人所属角色）', trigger: 'blur' }],
  maxSingleAmount: [{ validator: validateAmount(true, '请输入单笔金额上限', true), trigger: 'blur' }],
  maxMonthlyAmount: [{ validator: validateMonthly, trigger: 'blur' }],
  maxSupplierDailyAmount: [{ validator: validateAmount(false, ''), trigger: 'blur' }],
  currencyCode: [{ validator: validateCurrency, trigger: 'blur' }],
  // 服务端 `applyEditable` 对生效日走 `parseDate(value, '生效日', true)`，缺省直接抛错，故前端设为必填
  effectiveFrom: [{ required: true, message: '请选择生效日（服务端必填）', trigger: 'change' }],
  effectiveTo: [{ validator: validateEffectiveTo, trigger: 'change' }]
})

function openCreate(): void {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法新建限额')
    return
  }
  formMode.value = 'create'
  editingId.value = ''
  formVersion.value = undefined
  Object.assign(form, {
    limitName: '',
    roleKey: '',
    categoryId: '',
    maxSingleAmount: '',
    maxMonthlyAmount: '',
    maxSupplierDailyAmount: '',
    currencyCode: 'CNY',
    effectiveFrom: '',
    effectiveTo: '',
    reason: ''
  })
  formVisible.value = true
}

function openEdit(row: DirectPurchaseLimit): void {
  if (!checkPermi([PERM.edit])) {
    ElMessage.warning('缺少限额调整权限')
    return
  }
  formMode.value = 'edit'
  editingId.value = row.id
  formVersion.value = row.version
  Object.assign(form, {
    limitName: row.limitName ?? '',
    roleKey: row.roleKey ?? '',
    categoryId: row.categoryId ?? '',
    maxSingleAmount: row.maxSingleAmount ?? '',
    maxMonthlyAmount: row.maxMonthlyAmount ?? '',
    maxSupplierDailyAmount: row.maxSupplierDailyAmount ?? '',
    currencyCode: row.currencyCode ?? 'CNY',
    effectiveFrom: row.effectiveFrom ?? '',
    effectiveTo: row.effectiveTo ?? '',
    reason: ''
  })
  formVisible.value = true
}

function buildPayload(): LimitUpsertPayload {
  return {
    companyId: companyKey.value,
    limitName: form.limitName.trim(),
    roleKey: form.roleKey.trim(),
    categoryId: form.categoryId || undefined,
    maxSingleAmount: form.maxSingleAmount.trim(),
    maxMonthlyAmount: form.maxMonthlyAmount.trim() || undefined,
    maxSupplierDailyAmount: form.maxSupplierDailyAmount.trim() || undefined,
    currencyCode: form.currencyCode.trim() || undefined,
    effectiveFrom: form.effectiveFrom || undefined,
    effectiveTo: form.effectiveTo || undefined,
    reason: form.reason.trim() || undefined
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
      await createLimit(buildPayload())
      ElMessage.success('限额已创建（服务端新建即置为启用，直接参与授权判定）')
    } else {
      if (formVersion.value === undefined) {
        ElMessage.warning('缺少版本号，请关闭对话框刷新后重试')
        return
      }
      await updateLimit(editingId.value, { ...buildPayload(), version: formVersion.value })
      ElMessage.success('限额已调整')
    }
    formVisible.value = false
    void getList()
  } catch (error) {
    if (isLimitVersionConflict(error)) {
      ElMessage.warning('限额已被他人修改，已关闭表单并刷新，请核对最新内容后重试')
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

watch(companyKey, (value: string, previous: string) => {
  if (value !== previous) {
    query.pageNum = 1
    void getList()
    void loadCategoryTree()
  }
})

onMounted(() => {
  void getList()
  void loadCategoryTree()
})
</script>

<template>
  <div class="app-container purchase-direct-limit">
    <el-alert
      type="info"
      :closable="false"
      show-icon
      class="pd__alert"
      title="限额驱动直接采购授权：角色 + 分类 + 单笔金额三重校验，任一超限即拒绝；供应商/月度上限用于拆单规避检测"
      description="上限留空 = 对应拆单检测式不启用；同一角色 + 分类的重复配置会被服务端拒绝。"
    />
    <el-alert
      v-if="companyKey === ''"
      type="error"
      :closable="false"
      show-icon
      class="pd__alert"
      title="缺少公司上下文（companyId），本页查询与写入均不可用"
    />

    <el-form :inline="true" :model="query" class="pd__filters">
      <el-form-item label="关键字">
        <el-input
          v-model="query.keyword"
          clearable
          placeholder="限额名称"
          style="width: 180px"
          @keyup.enter="handleQuery"
        />
      </el-form-item>
      <el-form-item label="角色标识">
        <el-input v-model="query.roleKey" clearable placeholder="role_key" style="width: 160px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="状态">
        <el-select v-model="query.status" clearable placeholder="全部" style="width: 110px">
          <el-option label="启用" value="ACTIVE" />
          <el-option label="停用" value="DISABLED" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">查询</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="pd__toolbar">
      <el-col :span="1.5">
        <el-button v-hasPermi="[PERM.add]" type="primary" plain icon="Plus" @click="openCreate">
          新建限额
        </el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button icon="Refresh" @click="getList">刷新</el-button>
      </el-col>
    </el-row>

    <el-table v-loading="loading" :data="rows" row-key="id" border>
      <el-table-column prop="limitName" label="限额名称" min-width="150" show-overflow-tooltip />
      <el-table-column prop="roleKey" label="角色" width="140" show-overflow-tooltip />
      <el-table-column label="适用品类" min-width="130" show-overflow-tooltip>
        <template #default="{ row }">{{ row.categoryName || (row.categoryId ? row.categoryId : '全部分类') }}</template>
      </el-table-column>
      <el-table-column label="单笔上限" width="120" align="right">
        <template #default="{ row }">{{ row.maxSingleAmount || '—' }}</template>
      </el-table-column>
      <el-table-column label="供应商日限额" width="130" align="right">
        <template #default="{ row }">{{ row.maxSupplierDailyAmount || '未启用' }}</template>
      </el-table-column>
      <el-table-column label="经办月限额" width="120" align="right">
        <template #default="{ row }">{{ row.maxMonthlyAmount || '未启用' }}</template>
      </el-table-column>
      <el-table-column label="币种" width="80">
        <template #default="{ row }">{{ row.currencyCode || '—' }}</template>
      </el-table-column>
      <el-table-column label="生效区间" width="190">
        <template #default="{ row }">
          {{ row.effectiveFrom || '—' }} → {{ row.effectiveTo || '长期' }}
        </template>
      </el-table-column>
      <el-table-column label="状态" width="90" align="center">
        <template #default="{ row }">
          <el-tooltip v-if="row.status === 'DISABLED' && row.reason" :content="row.reason">
            <el-tag :type="row.status === 'ACTIVE' ? 'success' : 'info'" size="small">
              {{ STATUS_LABELS[row.status as LimitStatus] ?? row.status }}
            </el-tag>
          </el-tooltip>
          <el-tag v-else :type="row.status === 'ACTIVE' ? 'success' : 'info'" size="small">
            {{ STATUS_LABELS[row.status as LimitStatus] ?? row.status }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="版本" width="70" align="center">
        <template #default="{ row }">{{ row.version ?? '—' }}</template>
      </el-table-column>
      <el-table-column label="最近修改" width="160">
        <template #default="{ row }">{{ formatDateTime(row.updatedAt || row.createdAt) }}</template>
      </el-table-column>
      <el-table-column label="操作" width="200" fixed="right">
        <template #default="{ row }">
          <el-button
            v-hasPermi="[PERM.edit]"
            link
            type="primary"
            @click="openEdit(row)"
          >
            调整
          </el-button>
          <el-button
            v-if="row.status === 'DISABLED'"
            v-hasPermi="[PERM.enable]"
            link
            type="success"
            @click="handleEnable(row)"
          >
            启用
          </el-button>
          <el-button
            v-if="row.status === 'ACTIVE'"
            v-hasPermi="[PERM.enable]"
            link
            type="warning"
            @click="handleDisable(row)"
          >
            停用
          </el-button>
          <el-button
            v-if="row.status === 'DISABLED'"
            v-hasPermi="[PERM.edit]"
            link
            type="danger"
            @click="handleRemove(row)"
          >
            删除
          </el-button>
        </template>
      </el-table-column>
      <template #empty>
        <el-empty :image-size="72" description="暂无零星采购限额配置" />
      </template>
    </el-table>

    <el-pagination
      :current-page="query.pageNum"
      :page-size="query.pageSize"
      :total="total"
      :page-sizes="[10, 20, 50, 100]"
      layout="total, sizes, prev, pager, next, jumper"
      class="pd__pagination"
      @size-change="handleSizeChange"
      @current-change="handlePageChange"
    />

    <!-- 新建/编辑对话框 -->
    <el-dialog v-model="formVisible" :title="formMode === 'create' ? '新建零星采购限额' : '调整限额'" width="620px">
      <el-form ref="formRef" :model="form" :rules="rules" label-width="130px">
        <el-form-item label="限额名称" prop="limitName">
          <el-input v-model="form.limitName" maxlength="200" placeholder="如：行政专员小额直采限额" />
        </el-form-item>
        <el-form-item label="授权角色" prop="roleKey">
          <el-input v-model="form.roleKey" maxlength="64" placeholder="role_key，如 gad_admin_buyer" />
        </el-form-item>
        <el-form-item label="适用品类">
          <el-tree-select
            v-model="form.categoryId"
            :data="categoryTree"
            :props="{ label: 'categoryName', children: 'children' }"
            node-key="id"
            value-key="id"
            check-strictly
            clearable
            filterable
            placeholder="留空 = 该角色全分类通用"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="单笔金额上限" prop="maxSingleAmount">
          <el-input v-model="form.maxSingleAmount" placeholder="必填；三重校验的金额维度" />
        </el-form-item>
        <el-form-item label="供应商日限额" prop="maxSupplierDailyAmount">
          <el-input v-model="form.maxSupplierDailyAmount" placeholder="拆单式二（供应商+分类 30 天滚动）上限；留空不启用" />
        </el-form-item>
        <el-form-item label="经办月限额" prop="maxMonthlyAmount">
          <el-input v-model="form.maxMonthlyAmount" placeholder="拆单式三（经办人自然月）上限；留空不启用" />
        </el-form-item>
        <el-row :gutter="12">
          <el-col :span="10">
            <el-form-item label="币种" prop="currencyCode">
              <el-input v-model="form.currencyCode" maxlength="3" placeholder="3 位 ISO 代码，留空按 CNY" />
            </el-form-item>
          </el-col>
          <el-col :span="7">
            <el-form-item label="生效起" prop="effectiveFrom" required>
              <el-date-picker v-model="form.effectiveFrom" type="date" value-format="YYYY-MM-DD" placeholder="必填" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="7">
            <el-form-item label="生效止" prop="effectiveTo">
              <el-date-picker v-model="form.effectiveTo" type="date" value-format="YYYY-MM-DD" placeholder="不限可留空" style="width: 100%" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="配置说明">
          <el-input v-model="form.reason" type="textarea" :rows="2" maxlength="500" show-word-limit placeholder="调整/停用原因留痕（停用必填在动作侧）" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="formVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSave">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.purchase-direct-limit {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.pd__alert {
  margin-bottom: 0;
}

.pd__filters {
  margin-top: 0;
}

.pd__toolbar {
  margin-bottom: 8px;
}

.pd__pagination {
  margin-top: 8px;
  justify-content: flex-end;
}
</style>
