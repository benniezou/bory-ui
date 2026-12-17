<script setup name="GadCanteenDish" lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  changeDishStatus,
  createDish,
  getDish,
  listDishes,
  updateDish
} from '@/api/gad/canteen/dish'
import { listDishCategories } from '@/api/gad/canteen/dish-category'
import {
  DISH_STATUS_OPTIONS,
  DISH_TYPE_OPTIONS,
  dishStatusLabel,
  dishStatusTagType,
  dishTypeLabel,
  type DishVO
} from '@/types/gad/canteen/dish'
import type { DishCategoryVO } from '@/types/gad/canteen/dish-category'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-07.5 菜品档案（菜单组件 gad/canteen/base/dish/index）。
 *
 * - 覆盖列表/详情/新增/修改/状态变更全部端点；
 * - 菜品编码不可变；所属分类须同公司且启用；营养信息须为合法 JSON；
 * - 标准售价/参考成本不允许负数；状态 ACTIVE↔INACTIVE。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:canteen:dish:list',
  query: 'gad:canteen:dish:query',
  add: 'gad:canteen:dish:add',
  edit: 'gad:canteen:dish:edit',
  status: 'gad:canteen:dish:status'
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

// ---------------------------------------------------------------- 分类选项

const categoryOptions = ref<DishCategoryVO[]>([])
const categoryLoading = ref(false)

async function loadCategoryOptions(): Promise<void> {
  if (companyKey.value === '') return
  categoryLoading.value = true
  try {
    const result = await listDishCategories({
      companyId: companyKey.value,
      pageNum: 1,
      pageSize: 200
    })
    categoryOptions.value = result.rows
  } catch {
    categoryOptions.value = []
  } finally {
    categoryLoading.value = false
  }
}

function categoryLabel(id?: string | null): string {
  if (!id) return '—'
  const matched = categoryOptions.value.find((item: DishCategoryVO) => item.id === id)
  return matched ? `${matched.categoryName}（${matched.categoryCode}）` : id
}

const activeCategoryOptions = computed(() =>
  categoryOptions.value.filter((item: DishCategoryVO) => item.status === 'ACTIVE')
)

const categorySelectOptions = computed<DishCategoryVO[]>(() => {
  const options = [...activeCategoryOptions.value]
  if (form.categoryId !== '') {
    const current = categoryOptions.value.find((item: DishCategoryVO) => item.id === form.categoryId)
    if (current && !options.some((item: DishCategoryVO) => item.id === current.id)) {
      options.unshift(current)
    }
  }
  return options
})

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<DishVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  categoryId: '',
  dishType: '',
  status: '',
  keyword: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const seq = ++listRequestSeq
  loading.value = true
  try {
    const result = await listDishes({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      categoryId: query.categoryId || undefined,
      dishType: query.dishType || undefined,
      status: query.status || undefined,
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
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.categoryId = ''
  query.dishType = ''
  query.status = ''
  query.keyword = ''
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

// ---------------------------------------------------------------- 新增 / 编辑

interface DishFormModel {
  dishCode: string
  dishName: string
  categoryId: string
  dishType: string
  specification: string
  unitCode: string
  standardPrice: number | undefined
  costReference: number | undefined
  currencyCode: string
  allergenInfo: string
  nutritionInfo: string
  imageFileRelationId: string
  status: string
  remark: string
  changeReason: string
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const formLoading = ref(false)
const formSubmitting = ref(false)
const currentId = ref('')
const originalStatus = ref('')
const formRef = ref<FormInstance>()
let formRequestSeq = 0

const form = reactive<DishFormModel>({
  dishCode: '',
  dishName: '',
  categoryId: '',
  dishType: 'NORMAL',
  specification: '',
  unitCode: '',
  standardPrice: undefined,
  costReference: undefined,
  currencyCode: '',
  allergenInfo: '',
  nutritionInfo: '',
  imageFileRelationId: '',
  status: 'ACTIVE',
  remark: '',
  changeReason: ''
})

const isEdit = computed(() => formMode.value === 'edit')
const formTitle = computed(() => (isEdit.value ? '编辑菜品' : '新增菜品'))

const rules: FormRules = {
  dishCode: [
    { required: true, message: '请输入菜品编码', trigger: 'blur' },
    { max: 64, message: '菜品编码不能超过 64 个字符', trigger: 'blur' }
  ],
  dishName: [
    { required: true, message: '请输入菜品名称', trigger: 'blur' },
    { max: 128, message: '菜品名称不能超过 128 个字符', trigger: 'blur' }
  ],
  specification: [{ max: 255, message: '规格不能超过 255 个字符', trigger: 'blur' }],
  unitCode: [{ max: 32, message: '计量单位不能超过 32 个字符', trigger: 'blur' }],
  currencyCode: [{ max: 8, message: '币种不能超过 8 个字符', trigger: 'blur' }],
  allergenInfo: [{ max: 1000, message: '过敏原提示不能超过 1000 个字符', trigger: 'blur' }],
  remark: [{ max: 1000, message: '备注不能超过 1000 个字符', trigger: 'blur' }],
  changeReason: [{ max: 1000, message: '变更原因不能超过 1000 个字符', trigger: 'blur' }]
}

function resetForm(): void {
  Object.assign(form, {
    dishCode: '',
    dishName: '',
    categoryId: '',
    dishType: 'NORMAL',
    specification: '',
    unitCode: '',
    standardPrice: undefined,
    costReference: undefined,
    currencyCode: '',
    allergenInfo: '',
    nutritionInfo: '',
    imageFileRelationId: '',
    status: 'ACTIVE',
    remark: '',
    changeReason: ''
  })
  originalStatus.value = ''
}

async function openCreate(): Promise<void> {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增菜品权限')
    return
  }
  formMode.value = 'create'
  currentId.value = ''
  resetForm()
  form.categoryId = query.categoryId
  formVisible.value = true
  formRequestSeq += 1
  formLoading.value = false
  await loadCategoryOptions()
  await Promise.resolve()
  formRef.value?.clearValidate()
}

async function openEdit(row: DishVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑菜品权限')
    return
  }
  formMode.value = 'edit'
  currentId.value = row.id
  resetForm()
  formVisible.value = true
  const seq = ++formRequestSeq
  formLoading.value = true
  try {
    const [detail] = await Promise.all([
      getDish(row.id, companyKey.value),
      loadCategoryOptions()
    ])
    if (seq !== formRequestSeq) return
    Object.assign(form, {
      dishCode: detail.dishCode ?? '',
      dishName: detail.dishName ?? '',
      categoryId: detail.categoryId ?? '',
      dishType: detail.dishType ?? 'NORMAL',
      specification: detail.specification ?? '',
      unitCode: detail.unitCode ?? '',
      standardPrice: detail.standardPrice === null || detail.standardPrice === undefined || detail.standardPrice === '' ? undefined : Number(detail.standardPrice),
      costReference: detail.costReference === null || detail.costReference === undefined || detail.costReference === '' ? undefined : Number(detail.costReference),
      currencyCode: detail.currencyCode ?? '',
      allergenInfo: detail.allergenInfo ?? '',
      nutritionInfo: detail.nutritionInfo ?? '',
      imageFileRelationId: detail.imageFileRelationId ?? '',
      status: detail.status ?? '',
      remark: detail.remark ?? '',
      changeReason: ''
    })
    originalStatus.value = detail.status ?? ''
    await Promise.resolve()
    formRef.value?.clearValidate()
  } catch (error) {
    if (seq !== formRequestSeq) return
    ElMessage.error(errorMessage(error))
    formVisible.value = false
  } finally {
    if (seq === formRequestSeq) formLoading.value = false
  }
}

function handleFormClosed(): void {
  formRequestSeq += 1
  formLoading.value = false
  formSubmitting.value = false
}

function normalizeNutritionInfo(raw: string): string | null {
  const trimmed = raw.trim()
  return trimmed === '' ? null : trimmed
}

async function submitForm(): Promise<void> {
  if (formSubmitting.value) return
  const instance = formRef.value
  if (instance) {
    try {
      await instance.validate()
    } catch {
      return
    }
  }
  const dishCode = form.dishCode.trim()
  const dishName = form.dishName.trim()
  if (dishCode === '' || dishName === '') {
    ElMessage.warning('菜品编码与菜品名称不能为空')
    return
  }
  if (form.standardPrice !== undefined && form.standardPrice !== null && form.standardPrice < 0) {
    ElMessage.warning('标准售价不能为负数')
    return
  }
  if (form.costReference !== undefined && form.costReference !== null && form.costReference < 0) {
    ElMessage.warning('参考成本不能为负数')
    return
  }
  if (form.nutritionInfo.trim() !== '') {
    if (form.nutritionInfo.trim().length > 60000) {
      ElMessage.warning('营养信息长度不能超过 60000 个字符')
      return
    }
    try {
      JSON.parse(form.nutritionInfo.trim())
    } catch {
      ElMessage.warning('营养信息必须是合法的 JSON')
      return
    }
  }
  const nutritionInfo = normalizeNutritionInfo(form.nutritionInfo)
  const imageFileRelationId = form.imageFileRelationId.trim()
  if (imageFileRelationId !== '' && !/^[1-9]\d*$/.test(imageFileRelationId)) {
    ElMessage.warning('菜品图片附件关系ID必须为正整数')
    return
  }
  const categoryId = form.categoryId.trim()
  if (categoryId !== '') {
    const category = categoryOptions.value.find((item: DishCategoryVO) => item.id === categoryId)
    if (category && category.status !== 'ACTIVE') {
      ElMessage.warning('所选菜品分类未启用，请选择启用中的分类')
      return
    }
  }
  formSubmitting.value = true
  try {
    const payload = {
      companyId: companyKey.value,
      dishCode,
      dishName,
      categoryId: categoryId === '' ? null : categoryId,
      dishType: form.dishType || null,
      specification: form.specification,
      unitCode: form.unitCode,
      standardPrice: form.standardPrice ?? null,
      costReference: form.costReference ?? null,
      currencyCode: form.currencyCode,
      allergenInfo: form.allergenInfo,
      nutritionInfo,
      imageFileRelationId: imageFileRelationId === '' ? null : imageFileRelationId,
      status: isEdit.value ? originalStatus.value : form.status,
      remark: form.remark,
      changeReason: form.changeReason
    }
    if (isEdit.value) {
      await updateDish(currentId.value, payload)
      ElMessage.success('菜品已更新')
    } else {
      await createDish(payload)
      ElMessage.success('菜品已创建')
    }
    formVisible.value = false
    await getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<DishVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: DishVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看菜品详情的权限')
    return
  }
  detailId.value = row.id
  detail.value = null
  detailVisible.value = true
  const seq = ++detailRequestSeq
  detailLoading.value = true
  try {
    const result = await getDish(row.id, companyKey.value)
    if (seq !== detailRequestSeq) return
    detail.value = result
  } catch (error) {
    if (seq !== detailRequestSeq) return
    ElMessage.error(errorMessage(error))
    detailVisible.value = false
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

function handleDetailClosed(): void {
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
}

function formatNutrition(value?: string | null): string {
  if (value === null || value === undefined || value.trim() === '') return '—'
  try {
    return JSON.stringify(JSON.parse(value), null, 2)
  } catch {
    return value
  }
}

// ---------------------------------------------------------------- 状态变更

const statusVisible = ref(false)
const statusSubmitting = ref(false)
const statusRow = ref<DishVO | null>(null)
const statusTarget = ref('')
const statusReason = ref('')

function openStatus(row: DishVO): void {
  if (!hasPermission(PERM.status)) {
    ElMessage.warning('当前用户没有变更菜品状态的权限')
    return
  }
  statusRow.value = row
  statusTarget.value = row.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'
  statusReason.value = ''
  statusVisible.value = true
}

function handleStatusClosed(): void {
  statusSubmitting.value = false
  statusRow.value = null
  statusTarget.value = ''
  statusReason.value = ''
}

async function submitStatus(): Promise<void> {
  if (statusSubmitting.value) return
  const row = statusRow.value
  if (row === null) return
  if (statusTarget.value === '') {
    ElMessage.warning('请选择目标状态')
    return
  }
  if (statusReason.value.trim().length > 1000) {
    ElMessage.warning('变更原因不能超过 1000 个字符')
    return
  }
  statusSubmitting.value = true
  try {
    await changeDishStatus(row.id, companyKey.value, statusTarget.value, statusReason.value.trim() || undefined)
    ElMessage.success(`菜品状态已变更为${dishStatusLabel(statusTarget.value)}`)
    statusVisible.value = false
    await getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    statusSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 公司切换 / 初始化

async function initialize(): Promise<void> {
  await Promise.all([loadCategoryOptions(), getList()])
}

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  listRequestSeq += 1
  loading.value = false
  formVisible.value = false
  detailVisible.value = false
  statusVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
  formRequestSeq += 1
  formLoading.value = false
  rows.value = []
  total.value = 0
  categoryOptions.value = []
  query.pageNum = 1
  query.categoryId = ''
  query.dishType = ''
  query.status = ''
  query.keyword = ''
  if (value !== '') {
    void initialize()
  }
})

onMounted(() => {
  if (companyKey.value !== '') {
    void initialize()
  }
})
</script>

<template>
  <div class="dish-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="info"
      :closable="false"
      show-icon
      class="dish-page__alert"
      title="当前未解析到公司上下文：菜品档案必须按公司隔离维护，请先选择公司。"
    />

    <template v-else>
      <el-card shadow="never" class="dish-page__filter">
        <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
          <el-form-item label="菜品分类">
            <el-select v-model="query.categoryId" clearable filterable placeholder="全部" style="width: 190px">
              <el-option v-for="item in categoryOptions" :key="item.id" :label="`${item.categoryName}（${item.categoryCode}）`" :value="item.id" />
            </el-select>
          </el-form-item>
          <el-form-item label="菜品类型">
            <el-select v-model="query.dishType" clearable placeholder="全部" style="width: 120px">
              <el-option v-for="item in DISH_TYPE_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="状态">
            <el-select v-model="query.status" clearable placeholder="全部" style="width: 120px">
              <el-option v-for="item in DISH_STATUS_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="关键字">
            <el-input v-model="query.keyword" clearable maxlength="128" placeholder="编码/名称" style="width: 180px" @keyup.enter="handleQuery" />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" :loading="loading" @click="handleQuery">查询</el-button>
            <el-button @click="resetQuery">重置</el-button>
          </el-form-item>
        </el-form>
      </el-card>

      <el-card shadow="never">
        <template #header>
          <div class="dish-page__toolbar">
            <span class="dish-page__title">菜品档案</span>
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">新增菜品</el-button>
          </div>
        </template>

        <el-table v-loading="loading" :data="rows" border stripe row-key="id" empty-text="暂无菜品数据">
          <el-table-column label="菜品编码" prop="dishCode" min-width="120" show-overflow-tooltip />
          <el-table-column label="菜品名称" prop="dishName" min-width="140" show-overflow-tooltip />
          <el-table-column label="菜品分类" min-width="160" show-overflow-tooltip>
            <template #default="{ row }">{{ categoryLabel(row.categoryId) }}</template>
          </el-table-column>
          <el-table-column label="菜品类型" width="90" align="center">
            <template #default="{ row }">{{ dishTypeLabel(row.dishType) }}</template>
          </el-table-column>
          <el-table-column label="规格" prop="specification" min-width="110" show-overflow-tooltip />
          <el-table-column label="计量单位" prop="unitCode" width="90" align="center" />
          <el-table-column label="标准售价" width="110" align="right">
            <template #default="{ row }">{{ row.standardPrice ?? '—' }} {{ row.currencyCode || '' }}</template>
          </el-table-column>
          <el-table-column label="参考成本" width="110" align="right">
            <template #default="{ row }">{{ row.costReference ?? '—' }}</template>
          </el-table-column>
          <el-table-column label="状态" width="85" align="center">
            <template #default="{ row }">
              <el-tag :type="dishStatusTagType(row.status)" size="small">{{ dishStatusLabel(row.status) }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="创建时间" width="165">
            <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="230" fixed="right">
            <template #default="{ row }">
              <el-button v-if="hasPermission(PERM.query)" link type="primary" size="small" @click="openDetail(row)">详情</el-button>
              <el-button v-if="hasPermission(PERM.edit)" link type="primary" size="small" @click="openEdit(row)">编辑</el-button>
              <el-button v-if="hasPermission(PERM.status)" link type="primary" size="small" @click="openStatus(row)">状态变更</el-button>
            </template>
          </el-table-column>
        </el-table>

        <el-pagination
          class="dish-page__pagination"
          :current-page="query.pageNum"
          :page-size="query.pageSize"
          :total="total"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next, jumper"
          @size-change="handleSizeChange"
          @current-change="handlePageChange"
        />
      </el-card>
    </template>

    <el-drawer v-model="formVisible" :title="formTitle" size="680px" append-to-body :close-on-click-modal="false" @closed="handleFormClosed">
      <div v-loading="formLoading">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="dish-page__form-alert"
          title="菜品编码创建后不可修改；所属分类须为启用状态；营养信息须为合法 JSON（选填）；标准售价与参考成本不允许负数。"
        />
        <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
          <el-form-item label="菜品编码" prop="dishCode">
            <el-input v-model="form.dishCode" :disabled="isEdit" maxlength="64" placeholder="如 DISH_001" />
          </el-form-item>
          <el-form-item label="菜品名称" prop="dishName">
            <el-input v-model="form.dishName" maxlength="128" placeholder="请输入菜品名称" />
          </el-form-item>
          <el-form-item label="菜品分类">
            <el-select v-model="form.categoryId" clearable filterable :loading="categoryLoading" placeholder="选填，仅展示启用中的分类" style="width: 100%">
              <el-option
                v-for="item in categorySelectOptions"
                :key="item.id"
                :label="`${item.categoryName}（${item.categoryCode}）${item.status === 'ACTIVE' ? '' : '（已停用）'}`"
                :value="item.id"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="菜品类型">
            <el-select v-model="form.dishType" placeholder="请选择" style="width: 220px">
              <el-option v-for="item in DISH_TYPE_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="规格" prop="specification">
            <el-input v-model="form.specification" maxlength="255" placeholder="如 300g/份" />
          </el-form-item>
          <el-form-item label="计量单位" prop="unitCode">
            <el-input v-model="form.unitCode" maxlength="32" placeholder="如 份" style="width: 220px" />
          </el-form-item>
          <el-form-item label="标准售价">
            <el-input-number v-model="form.standardPrice" :min="0" :precision="2" controls-position="right" style="width: 200px" />
            <p class="dish-page__hint">非负数值，选填。</p>
          </el-form-item>
          <el-form-item label="参考成本">
            <el-input-number v-model="form.costReference" :min="0" :precision="2" controls-position="right" style="width: 200px" />
            <p class="dish-page__hint">非负数值，选填。</p>
          </el-form-item>
          <el-form-item label="币种" prop="currencyCode">
            <el-input v-model="form.currencyCode" maxlength="8" placeholder="如 CNY" style="width: 220px" />
          </el-form-item>
          <el-form-item label="过敏原提示" prop="allergenInfo">
            <el-input v-model="form.allergenInfo" type="textarea" :rows="2" maxlength="1000" show-word-limit placeholder="选填" />
          </el-form-item>
          <el-form-item label="营养信息">
            <el-input v-model="form.nutritionInfo" type="textarea" :rows="4" maxlength="60000" placeholder='选填，须为合法 JSON，如 {"calories": 320}' />
            <p class="dish-page__hint">必须为合法 JSON（空值可留空），长度不超过 60000 个字符。</p>
          </el-form-item>
          <el-form-item label="图片附件关系ID">
            <el-input v-model="form.imageFileRelationId" maxlength="20" placeholder="选填，正整数" style="width: 220px" />
          </el-form-item>
          <el-form-item v-if="!isEdit" label="初始状态">
            <el-select v-model="form.status" style="width: 220px">
              <el-option v-for="item in DISH_STATUS_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item v-else label="当前状态">
            <el-tag :type="dishStatusTagType(originalStatus)" size="small">{{ dishStatusLabel(originalStatus) }}</el-tag>
            <p class="dish-page__hint">状态请通过「状态变更」维护。</p>
          </el-form-item>
          <el-form-item label="备注" prop="remark">
            <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="1000" show-word-limit placeholder="选填" />
          </el-form-item>
          <el-form-item label="变更原因" prop="changeReason">
            <el-input v-model="form.changeReason" type="textarea" :rows="2" maxlength="1000" show-word-limit placeholder="选填" />
          </el-form-item>
        </el-form>
      </div>
      <template #footer>
        <el-button @click="formVisible = false">取消</el-button>
        <el-button type="primary" :loading="formSubmitting" :disabled="formLoading" @click="submitForm">保存</el-button>
      </template>
    </el-drawer>

    <el-drawer v-model="detailVisible" title="菜品详情" size="640px" append-to-body @closed="handleDetailClosed">
      <div v-loading="detailLoading">
        <el-descriptions v-if="detail !== null" :column="2" border size="small">
          <el-descriptions-item label="菜品编码">{{ detail.dishCode }}</el-descriptions-item>
          <el-descriptions-item label="菜品名称">{{ detail.dishName }}</el-descriptions-item>
          <el-descriptions-item label="菜品分类">{{ categoryLabel(detail.categoryId) }}</el-descriptions-item>
          <el-descriptions-item label="菜品类型">{{ dishTypeLabel(detail.dishType) }}</el-descriptions-item>
          <el-descriptions-item label="规格">{{ detail.specification || '—' }}</el-descriptions-item>
          <el-descriptions-item label="计量单位">{{ detail.unitCode || '—' }}</el-descriptions-item>
          <el-descriptions-item label="标准售价">{{ detail.standardPrice ?? '—' }} {{ detail.currencyCode || '' }}</el-descriptions-item>
          <el-descriptions-item label="参考成本">{{ detail.costReference ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="币种">{{ detail.currencyCode || '—' }}</el-descriptions-item>
          <el-descriptions-item label="图片附件关系ID">{{ detail.imageFileRelationId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="dishStatusTagType(detail.status)" size="small">{{ dishStatusLabel(detail.status) }}</el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
          <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
          <el-descriptions-item label="过敏原提示" :span="2">{{ detail.allergenInfo || '—' }}</el-descriptions-item>
          <el-descriptions-item label="营养信息" :span="2">
            <pre class="dish-page__json">{{ formatNutrition(detail.nutritionInfo) }}</pre>
          </el-descriptions-item>
          <el-descriptions-item label="备注" :span="2">{{ detail.remark || '—' }}</el-descriptions-item>
        </el-descriptions>
        <el-empty v-else description="暂无详情数据" />
      </div>
    </el-drawer>

    <el-dialog v-model="statusVisible" title="菜品状态变更" width="460px" append-to-body :close-on-click-modal="false" @closed="handleStatusClosed">
      <el-form label-width="100px">
        <el-form-item label="菜品">
          <span>{{ statusRow?.dishName || statusRow?.dishCode || '—' }}</span>
        </el-form-item>
        <el-form-item label="当前状态">
          <el-tag :type="dishStatusTagType(statusRow?.status)" size="small">{{ dishStatusLabel(statusRow?.status) }}</el-tag>
        </el-form-item>
        <el-form-item label="目标状态" required>
          <el-select v-model="statusTarget" style="width: 100%">
            <el-option v-for="item in DISH_STATUS_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="变更原因">
          <el-input v-model="statusReason" type="textarea" :rows="3" maxlength="1000" show-word-limit placeholder="选填，默认“状态变更”" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="statusVisible = false">取消</el-button>
        <el-button type="primary" :loading="statusSubmitting" @click="submitStatus">确认变更</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
.dish-page__alert {
  margin-bottom: 12px;
}

.dish-page__filter {
  margin-bottom: 12px;
}

.dish-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.dish-page__title {
  font-size: 15px;
  font-weight: 600;
}

.dish-page__pagination {
  margin-top: 16px;
  justify-content: flex-end;
}

.dish-page__hint {
  margin: 4px 0 0;
  width: 100%;
  color: #909399;
  font-size: 12px;
  line-height: 1.4;
}

.dish-page__form-alert {
  margin-bottom: 16px;
}

.dish-page__json {
  margin: 0;
  max-height: 240px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-all;
  font-family: inherit;
}
</style>
