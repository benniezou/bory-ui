<script setup name="GadCanteenMealRecordLine" lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  addCanteenMealRecordLine,
  getCanteenMealRecordLine,
  listCanteenMealRecordLines,
  replaceCanteenMealRecordLines,
  updateCanteenMealRecordLine
} from '@/api/gad/canteen/meal/meal-record-line'
import type {
  CanteenMealRecordLineRequestPayload,
  CanteenMealRecordLineVO
} from '@/types/gad/canteen/meal/meal-record-line'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-07 员工餐厅就餐记录菜品明细页（菜单组件 gad/canteen/meal/meal-record-line/index）。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:canteen:meal-record-line:list',
  query: 'gad:canteen:meal-record-line:query',
  add: 'gad:canteen:meal-record-line:add',
  edit: 'gad:canteen:meal-record-line:edit',
  replace: 'gad:canteen:meal-record-line:replace'
} as const

function hasPermission(code: string): boolean {
  return checkPermi([code])
}

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

function isNumericId(value: string): boolean {
  return /^\d+$/.test(value)
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<CanteenMealRecordLineVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  mealRecordId: '',
  dishId: '',
  keyword: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const mealRecordId = query.mealRecordId.trim()
  if (mealRecordId === '') {
    rows.value = []
    total.value = 0
    return
  }
  if (!isNumericId(mealRecordId)) {
    ElMessage.warning('就餐记录ID必须为数字')
    return
  }
  const dishId = query.dishId.trim()
  if (dishId !== '' && !isNumericId(dishId)) {
    ElMessage.warning('菜品ID必须为数字')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listCanteenMealRecordLines({
      companyId: companyKey.value,
      mealRecordId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      dishId: dishId || undefined,
      keyword: query.keyword.trim() || undefined
    })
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
  const mealRecordId = query.mealRecordId.trim()
  if (mealRecordId === '') {
    ElMessage.warning('请输入就餐记录ID后再查询')
    return
  }
  if (!isNumericId(mealRecordId)) {
    ElMessage.warning('就餐记录ID必须为数字')
    return
  }
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.mealRecordId = ''
  query.dishId = ''
  query.keyword = ''
  query.pageNum = 1
  rows.value = []
  total.value = 0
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

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<CanteenMealRecordLineVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getCanteenMealRecordLine(detailId.value, companyKey.value)
    if (seq !== detailRequestSeq) return
    detail.value = result
  } catch (error) {
    if (seq !== detailRequestSeq) return
    detail.value = null
    ElMessage.error(errorMessage(error))
    detailVisible.value = false
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

async function openDetail(row: CanteenMealRecordLineVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看就餐明细详情的权限')
    return
  }
  detailId.value = row.id
  detail.value = null
  detailVisible.value = true
  await loadDetail()
}

function handleDetailVisibleChange(value: boolean): void {
  detailVisible.value = value
  if (!value) {
    detailRequestSeq += 1
    detailLoading.value = false
    detail.value = null
  }
}

// ---------------------------------------------------------------- 新增 / 编辑单行

interface LineFormModel {
  lineNo: number | undefined
  dishId: string
  dishCodeSnapshot: string
  dishNameSnapshot: string
  quantity: number | undefined
  unitPrice: number | undefined
  grossAmount: number | undefined
  subsidyAmount: number | undefined
  currencyCode: string
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const currentId = ref('')
const formLoading = ref(false)
const formSubmitting = ref(false)
const formRef = ref<FormInstance>()

const form = reactive<LineFormModel>({
  lineNo: undefined,
  dishId: '',
  dishCodeSnapshot: '',
  dishNameSnapshot: '',
  quantity: undefined,
  unitPrice: undefined,
  grossAmount: undefined,
  subsidyAmount: undefined,
  currencyCode: ''
})

const payablePreview = computed<number>(() => {
  const gross = Number(form.grossAmount ?? 0)
  const subsidy = Number(form.subsidyAmount ?? 0)
  return Math.round((gross - subsidy) * 100) / 100
})

const rules = reactive<FormRules>({
  lineNo: [
    {
      validator: (_rule, value, callback) => {
        if (value === undefined || value === null || value === '') {
          callback()
          return
        }
        if (!Number.isInteger(Number(value)) || Number(value) <= 0) {
          callback(new Error('明细行号必须为正整数'))
          return
        }
        callback()
      },
      trigger: 'change'
    }
  ],
  dishId: [
    {
      validator: (_rule, value, callback) => {
        const text = String(value ?? '').trim()
        if (text !== '' && !isNumericId(text)) {
          callback(new Error('菜品ID必须为数字'))
          return
        }
        callback()
      },
      trigger: 'blur'
    }
  ],
  dishCodeSnapshot: [{ max: 64, message: '菜品编码快照长度不能超过 64 个字符', trigger: 'blur' }],
  dishNameSnapshot: [
    { max: 128, message: '菜品名称快照长度不能超过 128 个字符', trigger: 'blur' },
    {
      validator: (_rule, value, callback) => {
        const hasDish = form.dishId.trim() !== ''
        const name = String(value ?? '').trim()
        if (!hasDish && name === '') {
          callback(new Error('未指定菜品ID时，菜品名称快照不能为空'))
          return
        }
        callback()
      },
      trigger: 'blur'
    }
  ],
  quantity: [
    { required: true, message: '请输入数量', trigger: 'change' },
    {
      validator: (_rule, value, callback) => {
        if (value === undefined || value === null) {
          callback(new Error('请输入数量'))
          return
        }
        if (Number(value) <= 0) {
          callback(new Error('数量必须大于 0'))
          return
        }
        callback()
      },
      trigger: 'change'
    }
  ],
  grossAmount: [
    { required: true, message: '请输入明细金额', trigger: 'change' },
    {
      validator: (_rule, value, callback) => {
        if (value === undefined || value === null) {
          callback(new Error('请输入明细金额'))
          return
        }
        if (Number(value) < 0) {
          callback(new Error('明细金额不能为负数'))
          return
        }
        callback()
      },
      trigger: 'change'
    }
  ],
  subsidyAmount: [
    {
      validator: (_rule, value, callback) => {
        if (value === undefined || value === null) {
          callback()
          return
        }
        const subsidy = Number(value)
        const gross = Number(form.grossAmount ?? 0)
        if (subsidy < 0) {
          callback(new Error('明细补贴金额不能为负数'))
          return
        }
        if (subsidy > gross) {
          callback(new Error('明细补贴金额不得超过明细金额'))
          return
        }
        callback()
      },
      trigger: 'change'
    }
  ],
  currencyCode: [{ max: 8, message: '币种长度不能超过 8 个字符', trigger: 'blur' }]
})

function resetForm(): void {
  form.lineNo = undefined
  form.dishId = ''
  form.dishCodeSnapshot = ''
  form.dishNameSnapshot = ''
  form.quantity = undefined
  form.unitPrice = undefined
  form.grossAmount = undefined
  form.subsidyAmount = undefined
  form.currencyCode = ''
  formRef.value?.clearValidate()
}

function fillForm(data: CanteenMealRecordLineVO): void {
  form.lineNo = data.lineNo === null || data.lineNo === undefined ? undefined : Number(data.lineNo)
  form.dishId = data.dishId ?? ''
  form.dishCodeSnapshot = data.dishCodeSnapshot ?? ''
  form.dishNameSnapshot = data.dishNameSnapshot ?? ''
  form.quantity = data.quantity === null || data.quantity === undefined ? undefined : Number(data.quantity)
  form.unitPrice = data.unitPrice === null || data.unitPrice === undefined ? undefined : Number(data.unitPrice)
  form.grossAmount =
    data.grossAmount === null || data.grossAmount === undefined ? undefined : Number(data.grossAmount)
  form.subsidyAmount =
    data.subsidyAmount === null || data.subsidyAmount === undefined ? undefined : Number(data.subsidyAmount)
  form.currencyCode = data.currencyCode ?? ''
  formRef.value?.clearValidate()
}

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增加菜明细权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法新增就餐明细')
    return
  }
  if (query.mealRecordId.trim() === '' || !isNumericId(query.mealRecordId.trim())) {
    ElMessage.warning('请先在查询条件中填写就餐记录ID并查询')
    return
  }
  formMode.value = 'create'
  currentId.value = ''
  resetForm()
  formVisible.value = true
}

async function openEdit(row: CanteenMealRecordLineVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑就餐明细权限')
    return
  }
  formMode.value = 'edit'
  currentId.value = row.id
  resetForm()
  fillForm(row)
  formVisible.value = true
  formLoading.value = true
  try {
    const result = await getCanteenMealRecordLine(row.id, companyKey.value)
    if (formMode.value === 'edit' && currentId.value === row.id) {
      fillForm(result)
    }
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formLoading.value = false
  }
}

function buildSinglePayload(): CanteenMealRecordLineRequestPayload | null {
  if (form.quantity === undefined || form.quantity === null) return null
  if (form.grossAmount === undefined || form.grossAmount === null) return null
  return {
    lineNo: form.lineNo === undefined || form.lineNo === null ? null : Number(form.lineNo),
    dishId: form.dishId.trim() || null,
    dishCodeSnapshot: form.dishCodeSnapshot.trim() || null,
    dishNameSnapshot: form.dishNameSnapshot.trim() || null,
    quantity: Number(form.quantity),
    unitPrice: form.unitPrice ?? null,
    grossAmount: Number(form.grossAmount),
    subsidyAmount: form.subsidyAmount ?? null,
    payableAmount: null,
    currencyCode: form.currencyCode.trim() || null
  }
}

async function submitForm(): Promise<void> {
  if (!formRef.value) return
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法保存就餐明细')
    return
  }
  const payload = buildSinglePayload()
  if (!payload) return
  formSubmitting.value = true
  try {
    if (formMode.value === 'create') {
      await addCanteenMealRecordLine(companyKey.value, query.mealRecordId.trim(), payload)
      ElMessage.success('就餐明细已新增')
    } else {
      await updateCanteenMealRecordLine(currentId.value, companyKey.value, payload)
      ElMessage.success('就餐明细已更新')
    }
    formVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 整体替换

interface ReplaceItemForm {
  lineNo: number | undefined
  dishId: string
  dishCodeSnapshot: string
  dishNameSnapshot: string
  quantity: number | undefined
  unitPrice: number | undefined
  grossAmount: number | undefined
  subsidyAmount: number | undefined
  currencyCode: string
}

const replaceVisible = ref(false)
const replaceSubmitting = ref(false)
const replaceReason = ref('')
const replaceItems = ref<ReplaceItemForm[]>([])

function emptyReplaceItem(): ReplaceItemForm {
  return {
    lineNo: undefined,
    dishId: '',
    dishCodeSnapshot: '',
    dishNameSnapshot: '',
    quantity: undefined,
    unitPrice: undefined,
    grossAmount: undefined,
    subsidyAmount: undefined,
    currencyCode: ''
  }
}

function openReplace(): void {
  if (!hasPermission(PERM.replace)) {
    ElMessage.warning('当前用户没有整体替换就餐明细权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法整体替换明细')
    return
  }
  if (query.mealRecordId.trim() === '' || !isNumericId(query.mealRecordId.trim())) {
    ElMessage.warning('请先在查询条件中填写就餐记录ID并查询')
    return
  }
  replaceReason.value = ''
  replaceItems.value = rows.value.length > 0
    ? rows.value.map((row: CanteenMealRecordLineVO): ReplaceItemForm => ({
        lineNo: row.lineNo === null || row.lineNo === undefined ? undefined : Number(row.lineNo),
        dishId: row.dishId ?? '',
        dishCodeSnapshot: row.dishCodeSnapshot ?? '',
        dishNameSnapshot: row.dishNameSnapshot ?? '',
        quantity: row.quantity === null || row.quantity === undefined ? undefined : Number(row.quantity),
        unitPrice: row.unitPrice === null || row.unitPrice === undefined ? undefined : Number(row.unitPrice),
        grossAmount:
          row.grossAmount === null || row.grossAmount === undefined ? undefined : Number(row.grossAmount),
        subsidyAmount:
          row.subsidyAmount === null || row.subsidyAmount === undefined
            ? undefined
            : Number(row.subsidyAmount),
        currencyCode: row.currencyCode ?? ''
      }))
    : [emptyReplaceItem()]
  replaceVisible.value = true
}

function addReplaceItem(): void {
  replaceItems.value.push(emptyReplaceItem())
}

function removeReplaceItem(index: number): void {
  replaceItems.value.splice(index, 1)
}

function validateReplaceItems(): string | null {
  if (replaceItems.value.length === 0) {
    return '至少需要保留一条明细行'
  }
  const usedLineNos = new Set<number>()
  for (let index = 0; index < replaceItems.value.length; index += 1) {
    const item = replaceItems.value[index]
    const rowLabel = `第 ${index + 1} 行`
    if (item.lineNo !== undefined && item.lineNo !== null) {
      if (!Number.isInteger(Number(item.lineNo)) || Number(item.lineNo) <= 0) {
        return `${rowLabel}行号必须为正整数`
      }
      if (usedLineNos.has(Number(item.lineNo))) {
        return `${rowLabel}行号重复：${item.lineNo}`
      }
      usedLineNos.add(Number(item.lineNo))
    }
    const dishId = item.dishId.trim()
    if (dishId !== '' && !isNumericId(dishId)) {
      return `${rowLabel}菜品ID必须为数字`
    }
    if (item.dishCodeSnapshot.trim().length > 64) {
      return `${rowLabel}菜品编码快照长度不能超过 64 个字符`
    }
    if (item.dishNameSnapshot.trim().length > 128) {
      return `${rowLabel}菜品名称快照长度不能超过 128 个字符`
    }
    if (dishId === '' && item.dishNameSnapshot.trim() === '') {
      return `${rowLabel}未指定菜品ID时，菜品名称快照不能为空`
    }
    if (item.quantity === undefined || item.quantity === null || Number(item.quantity) <= 0) {
      return `${rowLabel}数量必须大于 0`
    }
    if (item.grossAmount === undefined || item.grossAmount === null || Number(item.grossAmount) < 0) {
      return `${rowLabel}明细金额不能为空且不能为负数`
    }
    const subsidy = item.subsidyAmount === undefined || item.subsidyAmount === null
      ? 0
      : Number(item.subsidyAmount)
    if (subsidy < 0) {
      return `${rowLabel}补贴金额不能为负数`
    }
    if (subsidy > Number(item.grossAmount)) {
      return `${rowLabel}补贴金额不得超过明细金额`
    }
    if (item.currencyCode.trim().length > 8) {
      return `${rowLabel}币种长度不能超过 8 个字符`
    }
  }
  return null
}

async function submitReplace(): Promise<void> {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法整体替换明细')
    return
  }
  const message = validateReplaceItems()
  if (message !== null) {
    ElMessage.warning(message)
    return
  }
  const items: CanteenMealRecordLineRequestPayload[] = replaceItems.value.map(
    (item: ReplaceItemForm): CanteenMealRecordLineRequestPayload => ({
      lineNo: item.lineNo === undefined || item.lineNo === null ? null : Number(item.lineNo),
      dishId: item.dishId.trim() || null,
      dishCodeSnapshot: item.dishCodeSnapshot.trim() || null,
      dishNameSnapshot: item.dishNameSnapshot.trim() || null,
      quantity: Number(item.quantity ?? 0),
      unitPrice: item.unitPrice ?? null,
      grossAmount: Number(item.grossAmount ?? 0),
      subsidyAmount: item.subsidyAmount ?? null,
      payableAmount: null,
      currencyCode: item.currencyCode.trim() || null
    })
  )
  replaceSubmitting.value = true
  try {
    const count = await replaceCanteenMealRecordLines({
      companyId: companyKey.value,
      mealRecordId: query.mealRecordId.trim(),
      items,
      reason: replaceReason.value.trim() || null
    })
    ElMessage.success(`已整体替换 ${count} 条明细`)
    replaceVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    replaceSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  formVisible.value = false
  replaceVisible.value = false
  detailVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
  query.mealRecordId = ''
  query.pageNum = 1
  rows.value = []
  total.value = 0
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="canteen-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="canteen-page__alert"
      title="当前未解析到公司上下文，无法查询菜品明细，请先选择公司。"
    />
    <el-alert
      v-else-if="query.mealRecordId.trim() === ''"
      type="info"
      :closable="false"
      show-icon
      class="canteen-page__alert"
      title="菜品明细查询必须指定就餐记录ID，请输入就餐记录ID后点击查询。"
    />

    <el-card shadow="never" class="canteen-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="就餐记录ID" required>
          <el-input
            v-model="query.mealRecordId"
            clearable
            maxlength="19"
            placeholder="必填，数字ID"
            style="width: 170px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="菜品ID">
          <el-input
            v-model="query.dishId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 140px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="80"
            placeholder="菜品名称/编码"
            style="width: 160px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" @click="handleQuery">查询</el-button>
          <el-button @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never">
      <template #header>
        <div class="canteen-page__toolbar">
          <span class="canteen-page__title">就餐菜品明细</span>
          <div class="canteen-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.replace)" @click="openReplace">整体替换明细</el-button>
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增明细
            </el-button>
          </div>
        </div>
      </template>

      <el-table v-loading="loading" :data="rows" border stripe row-key="id" empty-text="暂无菜品明细">
        <el-table-column label="行号" prop="lineNo" width="70" align="center" />
        <el-table-column label="就餐记录ID" prop="mealRecordId" width="110" show-overflow-tooltip />
        <el-table-column label="菜品ID" width="100" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.dishId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="菜品编码" width="120" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.dishCodeSnapshot || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="菜品名称" min-width="140" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.dishNameSnapshot || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="数量" width="90" align="right">
          <template #default="{ row }">
            {{ row.quantity ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="单价" width="90" align="right">
          <template #default="{ row }">
            {{ row.unitPrice ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="明细金额" width="100" align="right">
          <template #default="{ row }">
            {{ row.grossAmount ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="补贴金额" width="100" align="right">
          <template #default="{ row }">
            {{ row.subsidyAmount ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="应付金额" width="100" align="right">
          <template #default="{ row }">
            {{ row.payableAmount ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="币种" width="70" align="center">
          <template #default="{ row }">
            {{ row.currencyCode || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="140" fixed="right">
          <template #default="{ row }">
            <el-button
              v-if="hasPermission(PERM.query)"
              link
              type="primary"
              size="small"
              @click="openDetail(row)"
            >
              查看
            </el-button>
            <el-button
              v-if="hasPermission(PERM.edit)"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="canteen-page__pagination">
        <el-pagination
          :current-page="query.pageNum"
          :page-size="query.pageSize"
          :total="total"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next, jumper"
          @size-change="handleSizeChange"
          @current-change="handlePageChange"
        />
      </div>
    </el-card>

    <el-dialog
      v-model="formVisible"
      :title="formMode === 'create' ? '新增菜品明细' : '编辑菜品明细'"
      width="720px"
      :close-on-click-modal="false"
      destroy-on-close
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="canteen-page__dialog-alert"
        title="明细原始金额、补贴金额、应付金额合计必须与就餐记录的对应金额一致；应付金额由系统按 原始金额 - 补贴金额 自动计算。"
      />
      <el-form ref="formRef" v-loading="formLoading" :model="form" :rules="rules" label-width="110px">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="就餐记录ID">
              <el-input :model-value="query.mealRecordId.trim()" disabled />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="明细行号" prop="lineNo">
              <el-input-number
                v-model="form.lineNo"
                :min="1"
                :precision="0"
                :controls="false"
                placeholder="选填，留空自动分配"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="菜品ID" prop="dishId">
              <el-input v-model="form.dishId" maxlength="19" placeholder="选填，数字ID" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="菜品编码快照" prop="dishCodeSnapshot">
              <el-input v-model="form.dishCodeSnapshot" maxlength="64" placeholder="选填" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="菜品名称快照" prop="dishNameSnapshot">
              <el-input
                v-model="form.dishNameSnapshot"
                maxlength="128"
                placeholder="指定菜品ID时可留空自动取菜品名称，否则必填"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="数量" prop="quantity">
              <el-input-number
                v-model="form.quantity"
                :min="0"
                :precision="4"
                :controls="false"
                placeholder="大于 0"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="单价">
              <el-input-number
                v-model="form.unitPrice"
                :min="0"
                :precision="2"
                :controls="false"
                placeholder="选填，默认 0"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="明细金额" prop="grossAmount">
              <el-input-number
                v-model="form.grossAmount"
                :min="0"
                :precision="2"
                :controls="false"
                placeholder="必填"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="补贴金额" prop="subsidyAmount">
              <el-input-number
                v-model="form.subsidyAmount"
                :min="0"
                :precision="2"
                :controls="false"
                placeholder="选填，默认 0"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="应付金额">
              <el-input :model-value="payablePreview.toFixed(2)" disabled />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="币种" prop="currencyCode">
              <el-input v-model="form.currencyCode" maxlength="8" placeholder="留空取就餐记录币种" />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
      <template #footer>
        <el-button @click="formVisible = false">取消</el-button>
        <el-button type="primary" :loading="formSubmitting" @click="submitForm">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="replaceVisible"
      title="整体替换就餐明细"
      width="1180px"
      :close-on-click-modal="false"
      destroy-on-close
    >
      <el-alert
        type="warning"
        :closable="false"
        show-icon
        class="canteen-page__dialog-alert"
        title="整体替换将删除原明细并按当前列表重建；明细原始金额、补贴金额、应付金额合计必须与就餐记录一致。"
      />
      <el-form label-width="100px" class="canteen-page__replace-form">
        <el-form-item label="就餐记录ID">
          <el-input :model-value="query.mealRecordId.trim()" disabled style="width: 220px" />
        </el-form-item>
      </el-form>
      <div class="canteen-page__replace-toolbar">
        <el-button type="primary" size="small" @click="addReplaceItem">添加明细行</el-button>
      </div>
      <el-table :data="replaceItems" border size="small" max-height="420">
        <el-table-column label="行号" width="110">
          <template #default="{ row }">
            <el-input-number
              v-model="row.lineNo"
              :min="1"
              :precision="0"
              :controls="false"
              placeholder="自动"
              style="width: 100%"
            />
          </template>
        </el-table-column>
        <el-table-column label="菜品ID" width="110">
          <template #default="{ row }">
            <el-input v-model="row.dishId" maxlength="19" placeholder="选填" />
          </template>
        </el-table-column>
        <el-table-column label="菜品编码快照" width="130">
          <template #default="{ row }">
            <el-input v-model="row.dishCodeSnapshot" maxlength="64" placeholder="选填" />
          </template>
        </el-table-column>
        <el-table-column label="菜品名称快照" min-width="150">
          <template #default="{ row }">
            <el-input v-model="row.dishNameSnapshot" maxlength="128" placeholder="必填（无菜品ID时）" />
          </template>
        </el-table-column>
        <el-table-column label="数量" width="100">
          <template #default="{ row }">
            <el-input-number
              v-model="row.quantity"
              :min="0"
              :precision="4"
              :controls="false"
              style="width: 100%"
            />
          </template>
        </el-table-column>
        <el-table-column label="单价" width="100">
          <template #default="{ row }">
            <el-input-number
              v-model="row.unitPrice"
              :min="0"
              :precision="2"
              :controls="false"
              style="width: 100%"
            />
          </template>
        </el-table-column>
        <el-table-column label="明细金额" width="110">
          <template #default="{ row }">
            <el-input-number
              v-model="row.grossAmount"
              :min="0"
              :precision="2"
              :controls="false"
              style="width: 100%"
            />
          </template>
        </el-table-column>
        <el-table-column label="补贴金额" width="110">
          <template #default="{ row }">
            <el-input-number
              v-model="row.subsidyAmount"
              :min="0"
              :precision="2"
              :controls="false"
              style="width: 100%"
            />
          </template>
        </el-table-column>
        <el-table-column label="币种" width="90">
          <template #default="{ row }">
            <el-input v-model="row.currencyCode" maxlength="8" placeholder="留空" />
          </template>
        </el-table-column>
        <el-table-column label="操作" width="70" fixed="right" align="center">
          <template #default="{ $index }">
            <el-button link type="danger" size="small" @click="removeReplaceItem($index)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
      <el-form label-width="100px" class="canteen-page__replace-reason">
        <el-form-item label="替换原因">
          <el-input
            v-model="replaceReason"
            type="textarea"
            :rows="2"
            maxlength="1000"
            show-word-limit
            placeholder="选填"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="replaceVisible = false">取消</el-button>
        <el-button type="primary" :loading="replaceSubmitting" @click="submitReplace">
          提交替换
        </el-button>
      </template>
    </el-dialog>

    <el-drawer
      :model-value="detailVisible"
      title="就餐明细详情"
      size="580px"
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="明细ID">{{ detail.id }}</el-descriptions-item>
          <el-descriptions-item label="就餐记录ID">{{ detail.mealRecordId }}</el-descriptions-item>
          <el-descriptions-item label="行号">{{ detail.lineNo ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="菜品ID">{{ detail.dishId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="菜品编码快照">{{ detail.dishCodeSnapshot || '—' }}</el-descriptions-item>
          <el-descriptions-item label="菜品名称快照">{{ detail.dishNameSnapshot || '—' }}</el-descriptions-item>
          <el-descriptions-item label="数量">{{ detail.quantity ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="单价">{{ detail.unitPrice ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="明细金额">{{ detail.grossAmount ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="补贴金额">{{ detail.subsidyAmount ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="应付金额">{{ detail.payableAmount ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="币种">{{ detail.currencyCode || '—' }}</el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
        </el-descriptions>
        <el-empty v-else description="暂无详情" />
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.canteen-page__alert {
  margin-bottom: 12px;
}

.canteen-page__filter {
  margin-bottom: 12px;
}

.canteen-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.canteen-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.canteen-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.canteen-page__title {
  font-size: 15px;
  font-weight: 600;
}

.canteen-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.canteen-page__dialog-alert {
  margin-bottom: 12px;
}

.canteen-page__replace-toolbar {
  margin-bottom: 8px;
}

.canteen-page__replace-reason {
  margin-top: 12px;
}

.canteen-page__replace-form :deep(.el-form-item) {
  margin-bottom: 12px;
}
</style>
