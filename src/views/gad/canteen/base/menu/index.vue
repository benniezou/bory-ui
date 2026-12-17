<script setup name="GadCanteenMenu" lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  cancelMenu,
  createMenu,
  expireMenu,
  getMenu,
  listMenus,
  publishMenu,
  updateMenu
} from '@/api/gad/canteen/menu'
import { listCanteens } from '@/api/gad/canteen/canteen'
import {
  MENU_STATUS_OPTIONS,
  MENU_TYPE_OPTIONS,
  menuStatusLabel,
  menuStatusTagType,
  menuTypeLabel,
  type MenuVO
} from '@/types/gad/canteen/menu'
import type { CanteenVO } from '@/types/gad/canteen/canteen'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-07.6 餐厅菜单（菜单组件 gad/canteen/base/menu/index）。
 *
 * - 覆盖列表/详情/新增/修改/发布/失效/取消全部端点；
 * - 菜单所属餐厅与菜单编码不可变；新建固定草稿；仅草稿可修改；
 * - 发布需至少一条明细（原因选填）；到期失效仅已发布；取消原因必填。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:canteen:menu:list',
  query: 'gad:canteen:menu:query',
  add: 'gad:canteen:menu:add',
  edit: 'gad:canteen:menu:edit',
  publish: 'gad:canteen:menu:publish',
  expire: 'gad:canteen:menu:expire',
  cancel: 'gad:canteen:menu:cancel'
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

// ---------------------------------------------------------------- 餐厅选项

const canteenOptions = ref<CanteenVO[]>([])
const canteenLoading = ref(false)

async function loadCanteenOptions(): Promise<void> {
  if (companyKey.value === '') return
  canteenLoading.value = true
  try {
    const result = await listCanteens({
      companyId: companyKey.value,
      pageNum: 1,
      pageSize: 200
    })
    canteenOptions.value = result.rows
  } catch {
    canteenOptions.value = []
  } finally {
    canteenLoading.value = false
  }
}

function canteenLabel(id?: string | null): string {
  if (!id) return '—'
  const matched = canteenOptions.value.find((item: CanteenVO) => item.id === id)
  return matched ? `${matched.canteenName}（${matched.canteenCode}）` : id
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<MenuVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  canteenId: '',
  menuType: '',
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
    const result = await listMenus({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      canteenId: query.canteenId || undefined,
      menuType: query.menuType || undefined,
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
  query.canteenId = ''
  query.menuType = ''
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

interface MenuFormModel {
  canteenId: string
  menuCode: string
  menuName: string
  menuType: string
  effectiveFrom: string
  effectiveTo: string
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

const form = reactive<MenuFormModel>({
  canteenId: '',
  menuCode: '',
  menuName: '',
  menuType: 'DAILY',
  effectiveFrom: '',
  effectiveTo: '',
  status: 'DRAFT',
  remark: '',
  changeReason: ''
})

const isEdit = computed(() => formMode.value === 'edit')
const formTitle = computed(() => (isEdit.value ? '编辑菜单' : '新增菜单'))

const rules: FormRules = {
  canteenId: [{ required: true, message: '请选择所属餐厅', trigger: 'change' }],
  menuCode: [
    { required: true, message: '请输入菜单编码', trigger: 'blur' },
    { max: 64, message: '菜单编码不能超过 64 个字符', trigger: 'blur' }
  ],
  menuName: [
    { required: true, message: '请输入菜单名称', trigger: 'blur' },
    { max: 128, message: '菜单名称不能超过 128 个字符', trigger: 'blur' }
  ],
  menuType: [{ required: true, message: '请选择菜单类型', trigger: 'change' }],
  effectiveFrom: [{ required: true, message: '请选择生效开始日期', trigger: 'change' }],
  remark: [{ max: 1000, message: '备注不能超过 1000 个字符', trigger: 'blur' }],
  changeReason: [{ max: 1000, message: '变更原因不能超过 1000 个字符', trigger: 'blur' }]
}

function resetForm(): void {
  Object.assign(form, {
    canteenId: '',
    menuCode: '',
    menuName: '',
    menuType: 'DAILY',
    effectiveFrom: '',
    effectiveTo: '',
    status: 'DRAFT',
    remark: '',
    changeReason: ''
  })
  originalStatus.value = ''
}

async function openCreate(): Promise<void> {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增菜单权限')
    return
  }
  formMode.value = 'create'
  currentId.value = ''
  resetForm()
  form.canteenId = query.canteenId
  formVisible.value = true
  formRequestSeq += 1
  formLoading.value = false
  await loadCanteenOptions()
  await Promise.resolve()
  formRef.value?.clearValidate()
}

async function openEdit(row: MenuVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑菜单权限')
    return
  }
  if (row.status !== 'DRAFT') {
    ElMessage.warning('仅草稿菜单允许修改')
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
      getMenu(row.id, companyKey.value),
      loadCanteenOptions()
    ])
    if (seq !== formRequestSeq) return
    if (detail.status !== 'DRAFT') {
      ElMessage.warning('仅草稿菜单允许修改')
      formVisible.value = false
      return
    }
    Object.assign(form, {
      canteenId: detail.canteenId ?? '',
      menuCode: detail.menuCode ?? '',
      menuName: detail.menuName ?? '',
      menuType: detail.menuType ?? 'DAILY',
      effectiveFrom: detail.effectiveFrom ?? '',
      effectiveTo: detail.effectiveTo ?? '',
      status: detail.status ?? 'DRAFT',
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
  const canteenId = form.canteenId.trim()
  const menuCode = form.menuCode.trim()
  const menuName = form.menuName.trim()
  if (canteenId === '') {
    ElMessage.warning('请选择所属餐厅')
    return
  }
  if (menuCode === '' || menuName === '') {
    ElMessage.warning('菜单编码与菜单名称不能为空')
    return
  }
  if (form.effectiveFrom === '') {
    ElMessage.warning('请选择生效开始日期')
    return
  }
  if (form.effectiveTo !== '' && form.effectiveTo < form.effectiveFrom) {
    ElMessage.warning('生效结束日期不能早于生效开始日期')
    return
  }
  formSubmitting.value = true
  try {
    const payload = {
      companyId: companyKey.value,
      canteenId,
      menuCode,
      menuName,
      menuType: form.menuType || null,
      effectiveFrom: form.effectiveFrom,
      effectiveTo: form.effectiveTo,
      status: 'DRAFT',
      remark: form.remark,
      changeReason: form.changeReason
    }
    if (isEdit.value) {
      await updateMenu(currentId.value, payload)
      ElMessage.success('菜单已更新')
    } else {
      await createMenu(payload)
      ElMessage.success('菜单已创建（草稿）')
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
const detail = ref<MenuVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: MenuVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看菜单详情的权限')
    return
  }
  detailId.value = row.id
  detail.value = null
  detailVisible.value = true
  const seq = ++detailRequestSeq
  detailLoading.value = true
  try {
    const result = await getMenu(row.id, companyKey.value)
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

// ---------------------------------------------------------------- 发布 / 失效 / 取消

type MenuActionType = 'publish' | 'expire' | 'cancel'

const actionVisible = ref(false)
const actionSubmitting = ref(false)
const actionType = ref<MenuActionType>('publish')
const actionRow = ref<MenuVO | null>(null)
const actionReason = ref('')

const actionTitle = computed(() => {
  if (actionType.value === 'publish') return '发布菜单'
  if (actionType.value === 'expire') return '菜单失效'
  return '取消菜单'
})

const actionReasonLabel = computed(() => (actionType.value === 'cancel' ? '取消原因' : '操作原因'))

const actionReasonRequired = computed(() => actionType.value === 'cancel')

const actionReasonPlaceholder = computed(() => {
  if (actionType.value === 'publish') return '选填，默认“发布菜单”'
  if (actionType.value === 'expire') return '选填，默认“菜单到期失效”'
  return '必填，请输入取消原因'
})

const actionHint = computed(() => {
  if (actionType.value === 'publish') return '发布前请确认菜单已维护至少一条菜单明细；发布后菜单不可再编辑。'
  if (actionType.value === 'expire') return '仅已发布菜单可执行失效操作；失效后菜单进入终态，不可恢复。'
  return '仅草稿或已发布菜单可取消；取消后菜单进入终态，不可恢复。'
})

const actionPermissionCode = computed(() => {
  if (actionType.value === 'publish') return PERM.publish
  if (actionType.value === 'expire') return PERM.expire
  return PERM.cancel
})

function openAction(row: MenuVO, type: MenuActionType): void {
  if (!hasPermission(actionPermissionCode.value)) {
    ElMessage.warning('当前用户没有执行该菜单操作的权限')
    return
  }
  if (type === 'publish' && row.status !== 'DRAFT') {
    ElMessage.warning('仅草稿菜单允许发布')
    return
  }
  if (type === 'expire' && row.status !== 'PUBLISHED') {
    ElMessage.warning('仅已发布菜单允许失效')
    return
  }
  if (type === 'cancel' && row.status !== 'DRAFT' && row.status !== 'PUBLISHED') {
    ElMessage.warning('仅草稿或已发布菜单允许取消')
    return
  }
  actionType.value = type
  actionRow.value = row
  actionReason.value = ''
  actionVisible.value = true
}

function handleActionClosed(): void {
  actionSubmitting.value = false
  actionRow.value = null
  actionReason.value = ''
}

async function submitAction(): Promise<void> {
  if (actionSubmitting.value) return
  const row = actionRow.value
  if (row === null) return
  const reason = actionReason.value.trim()
  if (actionReasonRequired.value && reason === '') {
    ElMessage.warning('请输入取消原因')
    return
  }
  if (reason.length > 1000) {
    ElMessage.warning('原因不能超过 1000 个字符')
    return
  }
  actionSubmitting.value = true
  try {
    const payload = reason === '' ? undefined : { reason }
    if (actionType.value === 'publish') {
      await publishMenu(row.id, companyKey.value, payload)
      ElMessage.success('菜单已发布')
    } else if (actionType.value === 'expire') {
      await expireMenu(row.id, companyKey.value, payload)
      ElMessage.success('菜单已失效')
    } else {
      await cancelMenu(row.id, companyKey.value, payload)
      ElMessage.success('菜单已取消')
    }
    actionVisible.value = false
    await getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actionSubmitting.value = false
  }
}

function canChangeMenuStatus(row: MenuVO): boolean {
  return row.status === 'DRAFT' || row.status === 'PUBLISHED'
}

// ---------------------------------------------------------------- 公司切换 / 初始化

async function initialize(): Promise<void> {
  await Promise.all([loadCanteenOptions(), getList()])
}

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  listRequestSeq += 1
  loading.value = false
  formVisible.value = false
  detailVisible.value = false
  actionVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
  formRequestSeq += 1
  formLoading.value = false
  rows.value = []
  total.value = 0
  canteenOptions.value = []
  query.pageNum = 1
  query.canteenId = ''
  query.menuType = ''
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
  <div class="menu-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="info"
      :closable="false"
      show-icon
      class="menu-page__alert"
      title="当前未解析到公司上下文：餐厅菜单必须按公司隔离维护，请先选择公司。"
    />

    <template v-else>
      <el-card shadow="never" class="menu-page__filter">
        <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
          <el-form-item label="所属餐厅">
            <el-select v-model="query.canteenId" clearable filterable placeholder="全部" style="width: 190px">
              <el-option v-for="item in canteenOptions" :key="item.id" :label="`${item.canteenName}（${item.canteenCode}）`" :value="item.id" />
            </el-select>
          </el-form-item>
          <el-form-item label="菜单类型">
            <el-select v-model="query.menuType" clearable placeholder="全部" style="width: 130px">
              <el-option v-for="item in MENU_TYPE_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="状态">
            <el-select v-model="query.status" clearable placeholder="全部" style="width: 120px">
              <el-option v-for="item in MENU_STATUS_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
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
          <div class="menu-page__toolbar">
            <span class="menu-page__title">餐厅菜单</span>
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">新增菜单</el-button>
          </div>
        </template>

        <el-table v-loading="loading" :data="rows" border stripe row-key="id" empty-text="暂无菜单数据">
          <el-table-column label="所属餐厅" min-width="170" show-overflow-tooltip>
            <template #default="{ row }">{{ canteenLabel(row.canteenId) }}</template>
          </el-table-column>
          <el-table-column label="菜单编码" prop="menuCode" min-width="120" show-overflow-tooltip />
          <el-table-column label="菜单名称" prop="menuName" min-width="140" show-overflow-tooltip />
          <el-table-column label="菜单类型" width="95" align="center">
            <template #default="{ row }">{{ menuTypeLabel(row.menuType) }}</template>
          </el-table-column>
          <el-table-column label="生效期" width="185" align="center">
            <template #default="{ row }">{{ row.effectiveFrom || '—' }} ~ {{ row.effectiveTo || '长期' }}</template>
          </el-table-column>
          <el-table-column label="状态" width="85" align="center">
            <template #default="{ row }">
              <el-tag :type="menuStatusTagType(row.status)" size="small">{{ menuStatusLabel(row.status) }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="发布人" width="100" align="center">
            <template #default="{ row }">{{ row.publishedBy || '—' }}</template>
          </el-table-column>
          <el-table-column label="发布时间" width="165">
            <template #default="{ row }">{{ formatDateTime(row.publishedAt) }}</template>
          </el-table-column>
          <el-table-column label="创建时间" width="165">
            <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="290" fixed="right">
            <template #default="{ row }">
              <el-button v-if="hasPermission(PERM.query)" link type="primary" size="small" @click="openDetail(row)">详情</el-button>
              <el-button
                v-if="hasPermission(PERM.edit)"
                link
                type="primary"
                size="small"
                :disabled="row.status !== 'DRAFT'"
                @click="openEdit(row)"
              >编辑</el-button>
              <el-button
                v-if="hasPermission(PERM.publish) && row.status === 'DRAFT'"
                link
                type="success"
                size="small"
                @click="openAction(row, 'publish')"
              >发布</el-button>
              <el-button
                v-if="hasPermission(PERM.expire) && row.status === 'PUBLISHED'"
                link
                type="warning"
                size="small"
                @click="openAction(row, 'expire')"
              >失效</el-button>
              <el-button
                v-if="hasPermission(PERM.cancel) && canChangeMenuStatus(row)"
                link
                type="danger"
                size="small"
                @click="openAction(row, 'cancel')"
              >取消</el-button>
            </template>
          </el-table-column>
        </el-table>

        <el-pagination
          class="menu-page__pagination"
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

    <el-drawer v-model="formVisible" :title="formTitle" size="640px" append-to-body :close-on-click-modal="false" @closed="handleFormClosed">
      <div v-loading="formLoading">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="menu-page__form-alert"
          title="新建菜单固定为草稿状态；菜单所属餐厅与菜单编码创建后不可修改；仅草稿菜单允许编辑；生效结束日期不得早于开始日期。"
        />
        <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
          <el-form-item label="所属餐厅" prop="canteenId">
            <el-select v-model="form.canteenId" :disabled="isEdit" filterable :loading="canteenLoading" placeholder="请选择餐厅" style="width: 100%">
              <el-option v-for="item in canteenOptions" :key="item.id" :label="`${item.canteenName}（${item.canteenCode}）`" :value="item.id" />
            </el-select>
            <p v-if="isEdit" class="menu-page__hint">菜单所属餐厅不允许修改。</p>
          </el-form-item>
          <el-form-item label="菜单编码" prop="menuCode">
            <el-input v-model="form.menuCode" :disabled="isEdit" maxlength="64" placeholder="如 MENU_2026_W01" />
          </el-form-item>
          <el-form-item label="菜单名称" prop="menuName">
            <el-input v-model="form.menuName" maxlength="128" placeholder="请输入菜单名称" />
          </el-form-item>
          <el-form-item label="菜单类型" prop="menuType">
            <el-select v-model="form.menuType" placeholder="请选择" style="width: 220px">
              <el-option v-for="item in MENU_TYPE_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="生效开始日期" prop="effectiveFrom">
            <el-date-picker v-model="form.effectiveFrom" type="date" value-format="YYYY-MM-DD" placeholder="请选择" style="width: 220px" />
          </el-form-item>
          <el-form-item label="生效结束日期">
            <el-date-picker v-model="form.effectiveTo" type="date" value-format="YYYY-MM-DD" placeholder="选填，不填则长期有效" style="width: 220px" />
            <p class="menu-page__hint">不选则长期有效；如填写则不能早于生效开始日期。</p>
          </el-form-item>
          <el-form-item v-if="!isEdit" label="菜单状态">
            <el-tag type="info" size="small">草稿</el-tag>
            <p class="menu-page__hint">新建菜单固定为草稿，发布请通过列表「发布」操作。</p>
          </el-form-item>
          <el-form-item v-else label="当前状态">
            <el-tag :type="menuStatusTagType(originalStatus)" size="small">{{ menuStatusLabel(originalStatus) }}</el-tag>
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

    <el-drawer v-model="detailVisible" title="菜单详情" size="600px" append-to-body @closed="handleDetailClosed">
      <div v-loading="detailLoading">
        <el-descriptions v-if="detail !== null" :column="2" border size="small">
          <el-descriptions-item label="所属餐厅" :span="2">{{ canteenLabel(detail.canteenId) }}</el-descriptions-item>
          <el-descriptions-item label="菜单编码">{{ detail.menuCode }}</el-descriptions-item>
          <el-descriptions-item label="菜单名称">{{ detail.menuName }}</el-descriptions-item>
          <el-descriptions-item label="菜单类型">{{ menuTypeLabel(detail.menuType) }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="menuStatusTagType(detail.status)" size="small">{{ menuStatusLabel(detail.status) }}</el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="生效开始日期">{{ detail.effectiveFrom || '—' }}</el-descriptions-item>
          <el-descriptions-item label="生效结束日期">{{ detail.effectiveTo || '长期' }}</el-descriptions-item>
          <el-descriptions-item label="发布人">{{ detail.publishedBy || '—' }}</el-descriptions-item>
          <el-descriptions-item label="发布时间">{{ formatDateTime(detail.publishedAt) }}</el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
          <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
          <el-descriptions-item label="备注" :span="2">{{ detail.remark || '—' }}</el-descriptions-item>
        </el-descriptions>
        <el-empty v-else description="暂无详情数据" />
      </div>
    </el-drawer>

    <el-dialog v-model="actionVisible" :title="actionTitle" width="500px" append-to-body :close-on-click-modal="false" @closed="handleActionClosed">
      <el-alert type="warning" :closable="false" show-icon class="menu-page__form-alert" :title="actionHint" />
      <el-form label-width="95px">
        <el-form-item label="菜单">
          <span>{{ actionRow?.menuName || actionRow?.menuCode || '—' }}</span>
        </el-form-item>
        <el-form-item label="当前状态">
          <el-tag :type="menuStatusTagType(actionRow?.status)" size="small">{{ menuStatusLabel(actionRow?.status) }}</el-tag>
        </el-form-item>
        <el-form-item :label="actionReasonLabel" :required="actionReasonRequired">
          <el-input v-model="actionReason" type="textarea" :rows="3" maxlength="1000" show-word-limit :placeholder="actionReasonPlaceholder" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="actionVisible = false">取消</el-button>
        <el-button type="primary" :loading="actionSubmitting" @click="submitAction">确认{{ actionTitle }}</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
.menu-page__alert {
  margin-bottom: 12px;
}

.menu-page__filter {
  margin-bottom: 12px;
}

.menu-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.menu-page__title {
  font-size: 15px;
  font-weight: 600;
}

.menu-page__pagination {
  margin-top: 16px;
  justify-content: flex-end;
}

.menu-page__hint {
  margin: 4px 0 0;
  width: 100%;
  color: #909399;
  font-size: 12px;
  line-height: 1.4;
}

.menu-page__form-alert {
  margin-bottom: 16px;
}
</style>
