<script setup name="GadCanteenMenuLine" lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  changeMenuLineStatus,
  createMenuLine,
  getMenuLine,
  listMenuLines,
  updateMenuLine
} from '@/api/gad/canteen/menu-line'
import { listMenus } from '@/api/gad/canteen/menu'
import { listMealPeriods } from '@/api/gad/canteen/meal-period'
import { listDishes } from '@/api/gad/canteen/dish'
import { listCanteens } from '@/api/gad/canteen/canteen'
import {
  MENU_LINE_STATUS_OPTIONS,
  menuLineStatusLabel,
  menuLineStatusTagType,
  type MenuLineVO
} from '@/types/gad/canteen/menu-line'
import type { MenuVO } from '@/types/gad/canteen/menu'
import { menuStatusLabel, menuStatusTagType } from '@/types/gad/canteen/menu'
import type { MealPeriodVO } from '@/types/gad/canteen/meal-period'
import type { DishVO } from '@/types/gad/canteen/dish'
import type { CanteenVO } from '@/types/gad/canteen/canteen'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-07.7 菜单明细（菜单组件 gad/canteen/base/menu-line/index）。
 *
 * - 覆盖列表/详情/新增/修改/状态变更全部端点；
 * - 列表必须先选择菜单（默认选中首个菜单）；仅草稿菜单可新增/修改明细；
 * - 餐次须属于菜单所在餐厅；菜品须为启用状态；供餐日期须在菜单生效期内；
 * - 同一菜单同餐次同日期菜品唯一；可供应数量不可超过计划供应数量。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:canteen:menu-line:list',
  query: 'gad:canteen:menu-line:query',
  add: 'gad:canteen:menu-line:add',
  edit: 'gad:canteen:menu-line:edit',
  status: 'gad:canteen:menu-line:status'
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

// ---------------------------------------------------------------- 选项

const menuOptions = ref<MenuVO[]>([])
const mealPeriodOptions = ref<MealPeriodVO[]>([])
const dishOptions = ref<DishVO[]>([])
const canteenOptions = ref<CanteenVO[]>([])
const optionsLoading = ref(false)

async function loadMenuOptions(): Promise<void> {
  if (companyKey.value === '') return
  try {
    const result = await listMenus({ companyId: companyKey.value, pageNum: 1, pageSize: 200 })
    menuOptions.value = result.rows
  } catch {
    menuOptions.value = []
  }
}

async function loadMealPeriodOptions(): Promise<void> {
  if (companyKey.value === '') return
  try {
    const result = await listMealPeriods({ companyId: companyKey.value, pageNum: 1, pageSize: 200 })
    mealPeriodOptions.value = result.rows
  } catch {
    mealPeriodOptions.value = []
  }
}

async function loadDishOptions(): Promise<void> {
  if (companyKey.value === '') return
  try {
    const result = await listDishes({ companyId: companyKey.value, pageNum: 1, pageSize: 200 })
    dishOptions.value = result.rows
  } catch {
    dishOptions.value = []
  }
}

async function loadCanteenOptions(): Promise<void> {
  if (companyKey.value === '') return
  try {
    const result = await listCanteens({ companyId: companyKey.value, pageNum: 1, pageSize: 200 })
    canteenOptions.value = result.rows
  } catch {
    canteenOptions.value = []
  }
}

function canteenLabel(id?: string | null): string {
  if (!id) return '—'
  const matched = canteenOptions.value.find((item: CanteenVO) => item.id === id)
  return matched ? `${matched.canteenName}（${matched.canteenCode}）` : id
}

function menuLabel(id?: string | null): string {
  if (!id) return '—'
  const matched = menuOptions.value.find((item: MenuVO) => item.id === id)
  return matched ? `${matched.menuName}（${matched.menuCode}）` : id
}

function mealPeriodLabel(id?: string | null): string {
  if (!id) return '—'
  const matched = mealPeriodOptions.value.find((item: MealPeriodVO) => item.id === id)
  return matched ? `${matched.mealName}（${matched.mealCode}）` : id
}

function dishLabel(id?: string | null): string {
  if (!id) return '—'
  const matched = dishOptions.value.find((item: DishVO) => item.id === id)
  return matched ? `${matched.dishName}（${matched.dishCode}）` : id
}

// ---------------------------------------------------------------- 当前菜单

const selectedMenuId = ref('')
const selectedMenu = computed<MenuVO | null>(
  () => menuOptions.value.find((item: MenuVO) => item.id === selectedMenuId.value) ?? null
)
const menuCanMaintainLines = computed<boolean>(() => selectedMenu.value?.status === 'DRAFT')
const menuCanChangeLineStatus = computed<boolean>(() => {
  const status = selectedMenu.value?.status
  return status !== undefined && status !== 'EXPIRED' && status !== 'CANCELLED'
})
const menuSelectOptions = computed<MenuVO[]>(() => menuOptions.value)

const scopedMealPeriodOptions = computed<MealPeriodVO[]>(() => {
  const canteenId = selectedMenu.value?.canteenId
  if (!canteenId) return mealPeriodOptions.value
  return mealPeriodOptions.value.filter((item: MealPeriodVO) => item.canteenId === canteenId)
})

function handleMenuChange(): void {
  query.pageNum = 1
  query.mealPeriodId = ''
  query.dishId = ''
  query.serviceDate = ''
  query.lineStatus = ''
  void getList()
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<MenuLineVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  mealPeriodId: '',
  dishId: '',
  serviceDate: '',
  lineStatus: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  if (selectedMenuId.value === '') {
    rows.value = []
    total.value = 0
    return
  }
  const seq = ++listRequestSeq
  loading.value = true
  try {
    const result = await listMenuLines({
      companyId: companyKey.value,
      menuId: selectedMenuId.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      canteenId: selectedMenu.value?.canteenId || undefined,
      mealPeriodId: query.mealPeriodId || undefined,
      dishId: query.dishId || undefined,
      serviceDate: query.serviceDate || undefined,
      lineStatus: query.lineStatus || undefined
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
  if (selectedMenuId.value === '') {
    ElMessage.warning('请先选择菜单后再查询菜单明细')
    return
  }
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.mealPeriodId = ''
  query.dishId = ''
  query.serviceDate = ''
  query.lineStatus = ''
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

interface MenuLineFormModel {
  menuId: string
  mealPeriodId: string
  dishId: string
  serviceDate: string
  plannedQuantity: number | undefined
  salePrice: number | undefined
  currencyCode: string
  availableQuantity: number | undefined
  lineStatus: string
  sortOrder: number | undefined
  remark: string
  changeReason: string
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const formLoading = ref(false)
const formSubmitting = ref(false)
const currentId = ref('')
const originalStatus = ref('')
const soldQuantityDisplay = ref('0')
const formRef = ref<FormInstance>()
let formRequestSeq = 0

const form = reactive<MenuLineFormModel>({
  menuId: '',
  mealPeriodId: '',
  dishId: '',
  serviceDate: '',
  plannedQuantity: undefined,
  salePrice: undefined,
  currencyCode: '',
  availableQuantity: undefined,
  lineStatus: 'PLANNED',
  sortOrder: undefined,
  remark: '',
  changeReason: ''
})

const isEdit = computed(() => formMode.value === 'edit')
const formTitle = computed(() => (isEdit.value ? '编辑菜单明细' : '新增菜单明细'))

const formMenu = computed<MenuVO | null>(() => {
  const id = form.menuId
  return menuOptions.value.find((item: MenuVO) => item.id === id) ?? null
})

const formMealPeriodOptions = computed<MealPeriodVO[]>(() => {
  const canteenId = formMenu.value?.canteenId ?? selectedMenu.value?.canteenId
  const options = canteenId
    ? mealPeriodOptions.value.filter((item: MealPeriodVO) => item.canteenId === canteenId)
    : [...mealPeriodOptions.value]
  if (form.mealPeriodId !== '') {
    const current = mealPeriodOptions.value.find((item: MealPeriodVO) => item.id === form.mealPeriodId)
    if (current && !options.some((item: MealPeriodVO) => item.id === current.id)) {
      options.unshift(current)
    }
  }
  return options
})

const formDishOptions = computed<DishVO[]>(() => {
  const options = dishOptions.value.filter((item: DishVO) => item.status === 'ACTIVE')
  if (form.dishId !== '') {
    const current = dishOptions.value.find((item: DishVO) => item.id === form.dishId)
    if (current && !options.some((item: DishVO) => item.id === current.id)) {
      options.unshift(current)
    }
  }
  return options
})

const rules: FormRules = {
  mealPeriodId: [{ required: true, message: '请选择餐次', trigger: 'change' }],
  dishId: [{ required: true, message: '请选择菜品', trigger: 'change' }],
  serviceDate: [{ required: true, message: '请选择供餐日期', trigger: 'change' }],
  currencyCode: [{ max: 8, message: '币种不能超过 8 个字符', trigger: 'blur' }],
  remark: [{ max: 500, message: '备注不能超过 500 个字符', trigger: 'blur' }],
  changeReason: [{ max: 1000, message: '变更原因不能超过 1000 个字符', trigger: 'blur' }]
}

function resetForm(): void {
  Object.assign(form, {
    menuId: '',
    mealPeriodId: '',
    dishId: '',
    serviceDate: '',
    plannedQuantity: undefined,
    salePrice: undefined,
    currencyCode: '',
    availableQuantity: undefined,
    lineStatus: 'PLANNED',
    sortOrder: undefined,
    remark: '',
    changeReason: ''
  })
  originalStatus.value = ''
  soldQuantityDisplay.value = '0'
}

async function openCreate(): Promise<void> {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增菜单明细权限')
    return
  }
  if (selectedMenuId.value === '') {
    ElMessage.warning('请先选择菜单后再新增明细')
    return
  }
  if (!menuCanMaintainLines.value) {
    ElMessage.warning('仅草稿菜单可维护明细')
    return
  }
  formMode.value = 'create'
  currentId.value = ''
  resetForm()
  form.menuId = selectedMenuId.value
  form.currencyCode = 'CNY'
  formVisible.value = true
  formRequestSeq += 1
  formLoading.value = false
  await Promise.resolve()
  formRef.value?.clearValidate()
}

async function openEdit(row: MenuLineVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑菜单明细权限')
    return
  }
  if (!menuCanMaintainLines.value) {
    ElMessage.warning('仅草稿菜单可维护明细')
    return
  }
  formMode.value = 'edit'
  currentId.value = row.id
  resetForm()
  formVisible.value = true
  const seq = ++formRequestSeq
  formLoading.value = true
  try {
    const detail = await getMenuLine(row.id, companyKey.value)
    if (seq !== formRequestSeq) return
    Object.assign(form, {
      menuId: detail.menuId ?? '',
      mealPeriodId: detail.mealPeriodId ?? '',
      dishId: detail.dishId ?? '',
      serviceDate: detail.serviceDate ?? '',
      plannedQuantity: detail.plannedQuantity === null || detail.plannedQuantity === undefined || detail.plannedQuantity === '' ? undefined : Number(detail.plannedQuantity),
      salePrice: detail.salePrice === null || detail.salePrice === undefined || detail.salePrice === '' ? undefined : Number(detail.salePrice),
      currencyCode: detail.currencyCode ?? '',
      availableQuantity: detail.availableQuantity === null || detail.availableQuantity === undefined || detail.availableQuantity === '' ? undefined : Number(detail.availableQuantity),
      lineStatus: detail.lineStatus ?? 'PLANNED',
      sortOrder: detail.sortOrder === null || detail.sortOrder === undefined ? undefined : Number(detail.sortOrder),
      remark: detail.remark ?? '',
      changeReason: ''
    })
    originalStatus.value = detail.lineStatus ?? ''
    soldQuantityDisplay.value = detail.soldQuantity ?? '0'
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
  const menuId = form.menuId.trim()
  const mealPeriodId = form.mealPeriodId.trim()
  const dishId = form.dishId.trim()
  if (menuId === '') {
    ElMessage.warning('请先选择菜单')
    return
  }
  if (mealPeriodId === '' || dishId === '') {
    ElMessage.warning('餐次与菜品不能为空')
    return
  }
  if (form.serviceDate === '') {
    ElMessage.warning('请选择供餐日期')
    return
  }
  const menu = formMenu.value
  if (menu) {
    if (menu.effectiveFrom !== null && menu.effectiveFrom !== undefined && form.serviceDate < menu.effectiveFrom) {
      ElMessage.warning(`供餐日期不能早于菜单生效开始日期（${menu.effectiveFrom}）`)
      return
    }
    if (menu.effectiveTo !== null && menu.effectiveTo !== undefined && form.serviceDate > menu.effectiveTo) {
      ElMessage.warning(`供餐日期不能晚于菜单生效结束日期（${menu.effectiveTo}）`)
      return
    }
  }
  const plannedQuantity = form.plannedQuantity ?? null
  const availableQuantity = form.availableQuantity ?? null
  if (plannedQuantity !== null && plannedQuantity < 0) {
    ElMessage.warning('计划供应数量不能为负数')
    return
  }
  if (availableQuantity !== null && availableQuantity < 0) {
    ElMessage.warning('可供应数量不能为负数')
    return
  }
  if (form.salePrice !== undefined && form.salePrice !== null && form.salePrice < 0) {
    ElMessage.warning('销售价格不能为负数')
    return
  }
  if (plannedQuantity !== null && availableQuantity !== null && availableQuantity > plannedQuantity) {
    ElMessage.warning('可供应数量不能超过计划供应数量')
    return
  }
  if (form.sortOrder !== undefined && form.sortOrder !== null) {
    if (!Number.isInteger(form.sortOrder) || form.sortOrder < 0) {
      ElMessage.warning('排序号必须为非负整数')
      return
    }
  }
  formSubmitting.value = true
  try {
    const payload = {
      companyId: companyKey.value,
      menuId,
      mealPeriodId,
      dishId,
      serviceDate: form.serviceDate,
      plannedQuantity,
      salePrice: form.salePrice ?? null,
      currencyCode: form.currencyCode,
      availableQuantity,
      lineStatus: isEdit.value ? originalStatus.value : 'PLANNED',
      sortOrder: form.sortOrder ?? null,
      remark: form.remark,
      changeReason: form.changeReason
    }
    if (isEdit.value) {
      await updateMenuLine(currentId.value, payload)
      ElMessage.success('菜单明细已更新')
    } else {
      await createMenuLine(payload)
      ElMessage.success('菜单明细已创建')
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
const detail = ref<MenuLineVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: MenuLineVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看菜单明细详情的权限')
    return
  }
  detailId.value = row.id
  detail.value = null
  detailVisible.value = true
  const seq = ++detailRequestSeq
  detailLoading.value = true
  try {
    const result = await getMenuLine(row.id, companyKey.value)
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

// ---------------------------------------------------------------- 状态变更

const NEXT_STATUS_MAP: Record<string, string[]> = {
  PLANNED: ['AVAILABLE', 'CANCELLED'],
  AVAILABLE: ['SOLD_OUT', 'CANCELLED'],
  SOLD_OUT: [],
  CANCELLED: []
}

const statusVisible = ref(false)
const statusSubmitting = ref(false)
const statusRow = ref<MenuLineVO | null>(null)
const statusTarget = ref('')
const statusReason = ref('')

const statusTargetOptions = computed(() => {
  const current = statusRow.value?.lineStatus ?? ''
  const allowed = NEXT_STATUS_MAP[current] ?? []
  return MENU_LINE_STATUS_OPTIONS.filter((item: { value: string; label: string }) => allowed.includes(item.value))
})

function openStatus(row: MenuLineVO): void {
  if (!hasPermission(PERM.status)) {
    ElMessage.warning('当前用户没有变更菜单明细状态的权限')
    return
  }
  if (!menuCanChangeLineStatus.value) {
    ElMessage.warning('仅草稿或已发布菜单可变更明细状态')
    return
  }
  const allowed = NEXT_STATUS_MAP[row.lineStatus] ?? []
  if (allowed.length === 0) {
    ElMessage.warning('当前明细状态为终态，不允许再变更')
    return
  }
  statusRow.value = row
  statusTarget.value = allowed[0] ?? ''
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
    await changeMenuLineStatus(row.id, companyKey.value, statusTarget.value, statusReason.value.trim() || undefined)
    ElMessage.success(`菜单明细状态已变更为${menuLineStatusLabel(statusTarget.value)}`)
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
  optionsLoading.value = true
  try {
    await Promise.all([loadMenuOptions(), loadMealPeriodOptions(), loadDishOptions(), loadCanteenOptions()])
  } finally {
    optionsLoading.value = false
  }
  if (selectedMenuId.value === '' && menuOptions.value.length > 0) {
    selectedMenuId.value = menuOptions.value[0].id
  }
  await getList()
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
  menuOptions.value = []
  mealPeriodOptions.value = []
  dishOptions.value = []
  canteenOptions.value = []
  selectedMenuId.value = ''
  query.pageNum = 1
  query.mealPeriodId = ''
  query.dishId = ''
  query.serviceDate = ''
  query.lineStatus = ''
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
  <div class="menu-line-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="info"
      :closable="false"
      show-icon
      class="menu-line-page__alert"
      title="当前未解析到公司上下文：菜单明细必须按公司隔离维护，请先选择公司。"
    />

    <template v-else>
      <el-card shadow="never" class="menu-line-page__filter">
        <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
          <el-form-item label="所属菜单" required>
            <el-select v-model="selectedMenuId" filterable placeholder="请选择菜单" style="width: 230px" @change="handleMenuChange">
              <el-option v-for="item in menuSelectOptions" :key="item.id" :label="`${item.menuName}（${item.menuCode}）`" :value="item.id" />
            </el-select>
          </el-form-item>
          <el-form-item v-if="selectedMenu" label="菜单状态">
            <el-tag :type="menuStatusTagType(selectedMenu.status)" size="small">{{ menuStatusLabel(selectedMenu.status) }}</el-tag>
            <el-tag v-if="selectedMenu.effectiveFrom" type="info" size="small" class="menu-line-page__range">
              生效期 {{ selectedMenu.effectiveFrom }} ~ {{ selectedMenu.effectiveTo || '长期' }}
            </el-tag>
          </el-form-item>
        </el-form>
        <el-form v-if="selectedMenuId !== ''" :inline="true" :model="query" @submit.prevent="handleQuery">
          <el-form-item label="餐次">
            <el-select v-model="query.mealPeriodId" clearable filterable placeholder="全部" style="width: 170px">
              <el-option v-for="item in scopedMealPeriodOptions" :key="item.id" :label="`${item.mealName}（${item.mealCode}）`" :value="item.id" />
            </el-select>
          </el-form-item>
          <el-form-item label="菜品">
            <el-select v-model="query.dishId" clearable filterable placeholder="全部" style="width: 190px">
              <el-option v-for="item in dishOptions" :key="item.id" :label="`${item.dishName}（${item.dishCode}）`" :value="item.id" />
            </el-select>
          </el-form-item>
          <el-form-item label="供餐日期">
            <el-date-picker v-model="query.serviceDate" type="date" value-format="YYYY-MM-DD" placeholder="全部" style="width: 150px" />
          </el-form-item>
          <el-form-item label="明细状态">
            <el-select v-model="query.lineStatus" clearable placeholder="全部" style="width: 120px">
              <el-option v-for="item in MENU_LINE_STATUS_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item>
            <el-button type="primary" :loading="loading" @click="handleQuery">查询</el-button>
            <el-button @click="resetQuery">重置</el-button>
          </el-form-item>
        </el-form>
        <el-alert
          v-if="selectedMenuId === ''"
          type="warning"
          :closable="false"
          show-icon
          :title="optionsLoading ? '正在加载菜单…' : '请先选择菜单后再查询菜单明细：当前公司暂无可选菜单，请先前往「餐厅菜单」创建。'"
        />
      </el-card>

      <el-card shadow="never">
        <template #header>
          <div class="menu-line-page__toolbar">
            <span class="menu-line-page__title">菜单明细</span>
            <el-button
              v-if="hasPermission(PERM.add)"
              type="primary"
              :disabled="selectedMenuId === '' || !menuCanMaintainLines"
              @click="openCreate"
            >新增明细</el-button>
          </div>
        </template>

        <el-alert
          v-if="selectedMenu && selectedMenu.status !== 'DRAFT'"
          type="info"
          :closable="false"
          show-icon
          class="menu-line-page__form-alert"
          title="当前所选菜单不是草稿状态：仅可查看明细，不能新增或修改；菜单失效或取消后也不能再变更明细状态。"
        />

        <el-table
          v-loading="loading || optionsLoading"
          :data="rows"
          border
          stripe
          row-key="id"
          :empty-text="selectedMenuId === '' ? '请先选择菜单' : '暂无菜单明细数据'"
        >
          <el-table-column label="餐次" min-width="130" show-overflow-tooltip>
            <template #default="{ row }">{{ mealPeriodLabel(row.mealPeriodId) }}</template>
          </el-table-column>
          <el-table-column label="菜品" min-width="160" show-overflow-tooltip>
            <template #default="{ row }">{{ dishLabel(row.dishId) }}</template>
          </el-table-column>
          <el-table-column label="供餐日期" prop="serviceDate" width="115" align="center" />
          <el-table-column label="计划数量" width="100" align="right">
            <template #default="{ row }">{{ row.plannedQuantity ?? '—' }}</template>
          </el-table-column>
          <el-table-column label="可供应数量" width="105" align="right">
            <template #default="{ row }">{{ row.availableQuantity ?? '—' }}</template>
          </el-table-column>
          <el-table-column label="已售数量" width="100" align="right">
            <template #default="{ row }">{{ row.soldQuantity ?? '—' }}</template>
          </el-table-column>
          <el-table-column label="销售价格" width="115" align="right">
            <template #default="{ row }">{{ row.salePrice ?? '—' }} {{ row.currencyCode || '' }}</template>
          </el-table-column>
          <el-table-column label="状态" width="85" align="center">
            <template #default="{ row }">
              <el-tag :type="menuLineStatusTagType(row.lineStatus)" size="small">{{ menuLineStatusLabel(row.lineStatus) }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="排序号" width="80" align="right">
            <template #default="{ row }">{{ row.sortOrder ?? '—' }}</template>
          </el-table-column>
          <el-table-column label="备注" prop="remark" min-width="140" show-overflow-tooltip />
          <el-table-column label="操作" width="230" fixed="right">
            <template #default="{ row }">
              <el-button v-if="hasPermission(PERM.query)" link type="primary" size="small" @click="openDetail(row)">详情</el-button>
              <el-button
                v-if="hasPermission(PERM.edit)"
                link
                type="primary"
                size="small"
                :disabled="!menuCanMaintainLines"
                @click="openEdit(row)"
              >编辑</el-button>
              <el-button
                v-if="hasPermission(PERM.status)"
                link
                type="primary"
                size="small"
                :disabled="!menuCanChangeLineStatus || (NEXT_STATUS_MAP[row.lineStatus] ?? []).length === 0"
                @click="openStatus(row)"
              >状态变更</el-button>
            </template>
          </el-table-column>
        </el-table>

        <el-pagination
          class="menu-line-page__pagination"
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

    <el-drawer v-model="formVisible" :title="formTitle" size="660px" append-to-body :close-on-click-modal="false" @closed="handleFormClosed">
      <div v-loading="formLoading">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="menu-line-page__form-alert"
          title="仅草稿菜单可维护明细；餐次须属于菜单所在餐厅；菜品须为启用状态；供餐日期须在菜单生效期内；可供应数量不能超过计划供应数量；同一菜单同餐次同日期菜品唯一。"
        />
        <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
          <el-form-item label="所属菜单" required>
            <el-input :model-value="menuLabel(form.menuId)" disabled />
            <p class="menu-line-page__hint">所属餐厅：{{ canteenLabel(formMenu?.canteenId ?? selectedMenu?.canteenId) }}；明细所属菜单创建后不允许修改。</p>
          </el-form-item>
          <el-form-item label="餐次" prop="mealPeriodId">
            <el-select v-model="form.mealPeriodId" filterable placeholder="请选择餐次" style="width: 100%">
              <el-option v-for="item in formMealPeriodOptions" :key="item.id" :label="`${item.mealName}（${item.mealCode}）`" :value="item.id" />
            </el-select>
          </el-form-item>
          <el-form-item label="菜品" prop="dishId">
            <el-select v-model="form.dishId" filterable placeholder="请选择菜品（仅启用中）" style="width: 100%">
              <el-option
                v-for="item in formDishOptions"
                :key="item.id"
                :label="`${item.dishName}（${item.dishCode}）${item.status === 'ACTIVE' ? '' : '（已停用）'}`"
                :value="item.id"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="供餐日期" prop="serviceDate">
            <el-date-picker v-model="form.serviceDate" type="date" value-format="YYYY-MM-DD" placeholder="请选择" style="width: 220px" />
            <p v-if="formMenu && formMenu.effectiveFrom" class="menu-line-page__hint">
              菜单生效期：{{ formMenu.effectiveFrom }} ~ {{ formMenu.effectiveTo || '长期' }}。
            </p>
          </el-form-item>
          <el-form-item label="计划供应数量">
            <el-input-number v-model="form.plannedQuantity" :min="0" controls-position="right" style="width: 200px" />
            <p class="menu-line-page__hint">非负数值，选填。</p>
          </el-form-item>
          <el-form-item label="可供应数量">
            <el-input-number v-model="form.availableQuantity" :min="0" controls-position="right" style="width: 200px" />
            <p class="menu-line-page__hint">非负数值，选填；不能超过计划供应数量。</p>
          </el-form-item>
          <el-form-item label="销售价格">
            <el-input-number v-model="form.salePrice" :min="0" :precision="2" controls-position="right" style="width: 200px" />
            <p class="menu-line-page__hint">非负数值，选填。</p>
          </el-form-item>
          <el-form-item label="币种" prop="currencyCode">
            <el-input v-model="form.currencyCode" maxlength="8" placeholder="如 CNY" style="width: 220px" />
          </el-form-item>
          <el-form-item label="排序号">
            <el-input-number v-model="form.sortOrder" :min="0" :precision="0" controls-position="right" style="width: 200px" />
            <p class="menu-line-page__hint">非负整数，缺省 0。</p>
          </el-form-item>
          <el-form-item v-if="!isEdit" label="明细状态">
            <el-tag type="info" size="small">计划中</el-tag>
            <p class="menu-line-page__hint">新建明细固定为计划中（PLANNED），后续请通过「状态变更」维护。</p>
          </el-form-item>
          <el-form-item v-else label="当前状态">
            <el-tag :type="menuLineStatusTagType(originalStatus)" size="small">{{ menuLineStatusLabel(originalStatus) }}</el-tag>
            <span class="menu-line-page__sold">已售数量：{{ soldQuantityDisplay }}</span>
          </el-form-item>
          <el-form-item label="备注" prop="remark">
            <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="500" show-word-limit placeholder="选填" />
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

    <el-drawer v-model="detailVisible" title="菜单明细详情" size="620px" append-to-body @closed="handleDetailClosed">
      <div v-loading="detailLoading">
        <el-descriptions v-if="detail !== null" :column="2" border size="small">
          <el-descriptions-item label="所属菜单" :span="2">{{ menuLabel(detail.menuId) }}</el-descriptions-item>
          <el-descriptions-item label="所属餐厅" :span="2">{{ canteenLabel(detail.canteenId) }}</el-descriptions-item>
          <el-descriptions-item label="餐次">{{ mealPeriodLabel(detail.mealPeriodId) }}</el-descriptions-item>
          <el-descriptions-item label="菜品">{{ dishLabel(detail.dishId) }}</el-descriptions-item>
          <el-descriptions-item label="供餐日期">{{ detail.serviceDate || '—' }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="menuLineStatusTagType(detail.lineStatus)" size="small">{{ menuLineStatusLabel(detail.lineStatus) }}</el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="计划供应数量">{{ detail.plannedQuantity ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="可供应数量">{{ detail.availableQuantity ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="已售数量">{{ detail.soldQuantity ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="销售价格">{{ detail.salePrice ?? '—' }} {{ detail.currencyCode || '' }}</el-descriptions-item>
          <el-descriptions-item label="币种">{{ detail.currencyCode || '—' }}</el-descriptions-item>
          <el-descriptions-item label="排序号">{{ detail.sortOrder ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
          <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
          <el-descriptions-item label="备注" :span="2">{{ detail.remark || '—' }}</el-descriptions-item>
        </el-descriptions>
        <el-empty v-else description="暂无详情数据" />
      </div>
    </el-drawer>

    <el-dialog v-model="statusVisible" title="菜单明细状态变更" width="460px" append-to-body :close-on-click-modal="false" @closed="handleStatusClosed">
      <el-form label-width="100px">
        <el-form-item label="菜品">
          <span>{{ dishLabel(statusRow?.dishId) }}</span>
        </el-form-item>
        <el-form-item label="供餐日期">
          <span>{{ statusRow?.serviceDate || '—' }}</span>
        </el-form-item>
        <el-form-item label="当前状态">
          <el-tag :type="menuLineStatusTagType(statusRow?.lineStatus)" size="small">{{ menuLineStatusLabel(statusRow?.lineStatus) }}</el-tag>
        </el-form-item>
        <el-form-item label="目标状态" required>
          <el-select v-model="statusTarget" style="width: 100%">
            <el-option v-for="item in statusTargetOptions" :key="item.value" :label="item.label" :value="item.value" />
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
.menu-line-page__alert {
  margin-bottom: 12px;
}

.menu-line-page__filter {
  margin-bottom: 12px;
}

.menu-line-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.menu-line-page__title {
  font-size: 15px;
  font-weight: 600;
}

.menu-line-page__pagination {
  margin-top: 16px;
  justify-content: flex-end;
}

.menu-line-page__hint {
  margin: 4px 0 0;
  width: 100%;
  color: #909399;
  font-size: 12px;
  line-height: 1.4;
}

.menu-line-page__form-alert {
  margin-bottom: 16px;
}

.menu-line-page__range {
  margin-left: 8px;
}

.menu-line-page__sold {
  margin-left: 12px;
  color: #606266;
  font-size: 13px;
}
</style>
