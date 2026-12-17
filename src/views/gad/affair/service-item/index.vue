<script setup name="GadAffairServiceItem" lang="ts">
import { nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  createServiceItem,
  disableServiceItem,
  enableServiceItem,
  getServiceItem,
  listServiceItemRequirements,
  listServiceItems,
  replaceServiceItemRequirements,
  updateServiceItem
} from '@/api/gad/affair/service-item'
import { listServiceCategories } from '@/api/gad/affair/service-category'
import {
  SERVICE_CHANNEL_OPTIONS,
  SERVICE_ITEM_STATUS_OPTIONS,
  SERVICE_REQUIREMENT_TYPE_OPTIONS,
  YES_NO_OPTIONS,
  serviceChannelLabel,
  serviceItemStatusLabel,
  serviceItemStatusTagType,
  serviceRequirementTypeLabel,
  yesNoLabel,
  type ServiceItemRequirementPayload,
  type ServiceItemRequirementVO,
  type ServiceItemUpsertPayload,
  type ServiceItemVO
} from '@/types/gad/affair/service-item'
import type { ServiceCategoryVO } from '@/types/gad/affair/service-category'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/** GAD-09 行政事务 - 行政服务项目页面（菜单组件 gad/affair/service-item/index）。 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:affair:item:list',
  query: 'gad:affair:item:query',
  add: 'gad:affair:item:add',
  edit: 'gad:affair:item:edit',
  status: 'gad:affair:item:status',
  requirement: 'gad:affair:item:requirement',
  categoryList: 'gad:affair:category:list'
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

// ---------------------------------------------------------------- 分类下拉

const categoryOptions = ref<ServiceCategoryVO[]>([])

async function loadCategories(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.categoryList)) {
    categoryOptions.value = []
    return
  }
  try {
    const result = await listServiceCategories({
      companyId: companyKey.value,
      pageNum: 1,
      pageSize: 200,
      status: 'ACTIVE'
    })
    categoryOptions.value = result.rows
  } catch {
    categoryOptions.value = []
  }
}

function categoryName(categoryId?: string | null): string {
  if (!categoryId) return '—'
  const found = categoryOptions.value.find((item: ServiceCategoryVO) => item.id === categoryId)
  return found ? found.categoryName : categoryId
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<ServiceItemVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  categoryId: '',
  status: '',
  serviceChannel: '',
  keyword: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '') {
    rows.value = []
    total.value = 0
    return
  }
  if (!hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const categoryId = query.categoryId.trim()
  if (categoryId !== '' && !/^\d+$/.test(categoryId)) {
    ElMessage.warning('分类ID必须为数字')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listServiceItems({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      categoryId: categoryId || undefined,
      status: query.status || undefined,
      serviceChannel: query.serviceChannel || undefined,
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
  query.status = ''
  query.serviceChannel = ''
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

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<ServiceItemVO | null>(null)
const detailRequirements = ref<ServiceItemRequirementVO[]>([])
let detailRequestSeq = 0

async function openDetail(row: ServiceItemVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看服务项目详情的权限')
    return
  }
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detail.value = null
  detailRequirements.value = []
  detailVisible.value = true
  detailLoading.value = true
  try {
    const result = await getServiceItem(row.id, companyKey.value)
    if (seq !== detailRequestSeq) return
    detail.value = result
    detailRequirements.value = result.requirements ?? []
    if (detailRequirements.value.length === 0) {
      const requirements = await listServiceItemRequirements(row.id, companyKey.value)
      if (seq !== detailRequestSeq) return
      detailRequirements.value = requirements
    }
  } catch (error) {
    if (seq !== detailRequestSeq) return
    ElMessage.error(errorMessage(error))
    detailVisible.value = false
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

watch(detailVisible, (visible: boolean) => {
  if (!visible) {
    detailRequestSeq += 1
    detailLoading.value = false
    detail.value = null
    detailRequirements.value = []
  }
})

// ---------------------------------------------------------------- 新建 / 编辑

interface ItemFormModel {
  serviceCode: string
  serviceName: string
  categoryId: string
  serviceDescription: string
  serviceChannel: string
  handlingDepartmentId: string
  defaultHandlerId: string
  expectedHours: number | undefined
  requireConfirmation: number
  requireReview: number
  sortOrder: number | undefined
  remark: string
  status: string
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const formLoading = ref(false)
const formSubmitting = ref(false)
const editingId = ref('')
const formRef = ref<FormInstance>()
let formLoadSeq = 0

const form = reactive<ItemFormModel>({
  serviceCode: '',
  serviceName: '',
  categoryId: '',
  serviceDescription: '',
  serviceChannel: 'INTERNAL',
  handlingDepartmentId: '',
  defaultHandlerId: '',
  expectedHours: undefined,
  requireConfirmation: 1,
  requireReview: 0,
  sortOrder: 0,
  remark: '',
  status: 'ACTIVE'
})

function resetForm(): void {
  Object.assign(form, {
    serviceCode: '',
    serviceName: '',
    categoryId: '',
    serviceDescription: '',
    serviceChannel: 'INTERNAL',
    handlingDepartmentId: '',
    defaultHandlerId: '',
    expectedHours: undefined,
    requireConfirmation: 1,
    requireReview: 0,
    sortOrder: 0,
    remark: '',
    status: 'ACTIVE'
  })
  editingId.value = ''
}

function numericIdValidator(label: string, required: boolean) {
  return (_rule: unknown, value: string | undefined, callback: (error?: string | Error) => void): void => {
    const text = (value ?? '').trim()
    if (text === '') {
      if (required) {
        callback(new Error(`请选择或填写${label}`))
        return
      }
      callback()
      return
    }
    if (!/^\d+$/.test(text)) {
      callback(new Error(`${label}必须为数字`))
      return
    }
    callback()
  }
}

const rules: FormRules = {
  serviceCode: [
    { required: true, message: '请输入服务编码', trigger: 'blur' },
    { max: 64, message: '服务编码不能超过 64 个字符', trigger: 'blur' }
  ],
  serviceName: [
    { required: true, message: '请输入服务名称', trigger: 'blur' },
    { max: 128, message: '服务名称不能超过 128 个字符', trigger: 'blur' }
  ],
  categoryId: [{ validator: numericIdValidator('所属分类', true), trigger: 'change' }],
  serviceDescription: [
    { max: 2000, message: '服务说明不能超过 2000 个字符', trigger: 'blur' }
  ],
  handlingDepartmentId: [{ validator: numericIdValidator('承办部门ID', false), trigger: 'blur' }],
  defaultHandlerId: [{ validator: numericIdValidator('默认处理人ID', false), trigger: 'blur' }],
  remark: [{ max: 1000, message: '备注不能超过 1000 个字符', trigger: 'blur' }]
}

async function openCreate(): Promise<void> {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增服务项目的权限')
    return
  }
  formLoadSeq += 1
  formMode.value = 'create'
  resetForm()
  formVisible.value = true
  await nextTick()
  formRef.value?.clearValidate()
}

async function openEdit(row: ServiceItemVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑服务项目的权限')
    return
  }
  formMode.value = 'edit'
  resetForm()
  editingId.value = row.id
  formVisible.value = true
  await nextTick()
  formRef.value?.clearValidate()
  const seq = formLoadSeq + 1
  formLoadSeq = seq
  formLoading.value = true
  try {
    const detailData = await getServiceItem(row.id, companyKey.value)
    if (seq !== formLoadSeq) return
    const hours =
      detailData.expectedHours === null || detailData.expectedHours === undefined
        ? undefined
        : Number(detailData.expectedHours)
    Object.assign(form, {
      serviceCode: detailData.serviceCode ?? '',
      serviceName: detailData.serviceName ?? '',
      categoryId: detailData.categoryId ?? '',
      serviceDescription: detailData.serviceDescription ?? '',
      serviceChannel: detailData.serviceChannel ?? 'INTERNAL',
      handlingDepartmentId: detailData.handlingDepartmentId ?? '',
      defaultHandlerId: detailData.defaultHandlerId ?? '',
      expectedHours: Number.isFinite(hours) ? hours : undefined,
      requireConfirmation: detailData.requireConfirmation ?? 1,
      requireReview: detailData.requireReview ?? 0,
      sortOrder: detailData.sortOrder ?? 0,
      remark: detailData.remark ?? ''
    })
  } catch (error) {
    if (seq !== formLoadSeq) return
    ElMessage.error(errorMessage(error))
    formVisible.value = false
  } finally {
    if (seq === formLoadSeq) formLoading.value = false
  }
}

watch(formVisible, (visible: boolean) => {
  if (!visible) {
    formLoadSeq += 1
    formLoading.value = false
  }
})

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
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法保存服务项目')
    return
  }
  if (form.expectedHours !== undefined && form.expectedHours !== null && form.expectedHours < 0) {
    ElMessage.warning('预计办理工时不能为负数')
    return
  }
  const payload: ServiceItemUpsertPayload = {
    companyId: companyKey.value,
    serviceCode: form.serviceCode.trim(),
    serviceName: form.serviceName.trim(),
    categoryId: form.categoryId.trim(),
    serviceDescription: form.serviceDescription.trim() || null,
    serviceChannel: form.serviceChannel || null,
    handlingDepartmentId: form.handlingDepartmentId.trim() || null,
    defaultHandlerId: form.defaultHandlerId.trim() || null,
    expectedHours: form.expectedHours ?? null,
    requireConfirmation: form.requireConfirmation,
    requireReview: form.requireReview,
    status: formMode.value === 'create' ? form.status : null,
    sortOrder: form.sortOrder ?? null,
    remark: form.remark.trim() || null
  }
  formSubmitting.value = true
  try {
    if (formMode.value === 'edit') {
      if (editingId.value === '') throw new Error('缺少服务项目 ID')
      await updateServiceItem(editingId.value, payload)
      ElMessage.success('服务项目已更新')
    } else {
      await createServiceItem(payload)
      ElMessage.success('服务项目已创建')
    }
    formVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 启用 / 停用

const statusVisible = ref(false)
const statusSubmitting = ref(false)
const statusTarget = ref<'enable' | 'disable'>('disable')
const statusRow = ref<ServiceItemVO | null>(null)
const statusReason = ref('')

function openStatus(row: ServiceItemVO, target: 'enable' | 'disable'): void {
  if (!hasPermission(PERM.status)) {
    ElMessage.warning('当前用户没有变更服务项目状态的权限')
    return
  }
  statusRow.value = row
  statusTarget.value = target
  statusReason.value = ''
  statusVisible.value = true
}

async function submitStatus(): Promise<void> {
  if (statusSubmitting.value) return
  const row = statusRow.value
  if (!row) return
  const reason = statusReason.value.trim()
  if (reason.length > 1000) {
    ElMessage.warning('原因不能超过 1000 个字符')
    return
  }
  statusSubmitting.value = true
  try {
    if (statusTarget.value === 'enable') {
      await enableServiceItem(row.id, companyKey.value, { reason: reason || null })
      ElMessage.success('服务项目已启用')
    } else {
      await disableServiceItem(row.id, companyKey.value, { reason: reason || null })
      ElMessage.success('服务项目已停用')
    }
    statusVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    statusSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 办理要求维护

interface RequirementRow {
  requirementType: string
  requirementName: string
  requirementDesc: string
  isRequired: number
  sortOrder: number | undefined
}

const reqVisible = ref(false)
const reqLoading = ref(false)
const reqSubmitting = ref(false)
const reqItem = ref<ServiceItemVO | null>(null)
const reqRows = ref<RequirementRow[]>([])
let reqRequestSeq = 0

function emptyRequirementRow(index: number): RequirementRow {
  return {
    requirementType: 'MATERIAL',
    requirementName: '',
    requirementDesc: '',
    isRequired: 1,
    sortOrder: index + 1
  }
}

async function openRequirements(row: ServiceItemVO): Promise<void> {
  if (!hasPermission(PERM.requirement)) {
    ElMessage.warning('当前用户没有维护办理要求的权限')
    return
  }
  reqItem.value = row
  reqRows.value = []
  reqVisible.value = true
  const seq = reqRequestSeq + 1
  reqRequestSeq = seq
  reqLoading.value = true
  try {
    const requirements = await listServiceItemRequirements(row.id, companyKey.value)
    if (seq !== reqRequestSeq) return
    reqRows.value = requirements.map((item: ServiceItemRequirementVO, index: number) => ({
      requirementType: item.requirementType ?? 'MATERIAL',
      requirementName: item.requirementName ?? '',
      requirementDesc: item.requirementDesc ?? '',
      isRequired: item.isRequired ?? 1,
      sortOrder: item.sortOrder ?? index + 1
    }))
  } catch (error) {
    if (seq !== reqRequestSeq) return
    ElMessage.error(errorMessage(error))
    reqVisible.value = false
  } finally {
    if (seq === reqRequestSeq) reqLoading.value = false
  }
}

function addRequirementRow(): void {
  reqRows.value.push(emptyRequirementRow(reqRows.value.length))
}

function removeRequirementRow(index: number): void {
  reqRows.value.splice(index, 1)
}

function validateRequirementRows(): string {
  for (let index = 0; index < reqRows.value.length; index += 1) {
    const row = reqRows.value[index]
    const rowNo = index + 1
    if (!SERVICE_REQUIREMENT_TYPE_OPTIONS.some((option) => option.value === row.requirementType)) {
      return `第 ${rowNo} 行办理要求类型不合法`
    }
    const name = row.requirementName.trim()
    if (name === '') {
      return `第 ${rowNo} 行办理要求名称不能为空`
    }
    if (name.length > 128) {
      return `第 ${rowNo} 行办理要求名称不能超过 128 个字符`
    }
    if (row.requirementDesc.trim().length > 1000) {
      return `第 ${rowNo} 行办理要求说明不能超过 1000 个字符`
    }
  }
  return ''
}

async function submitRequirements(): Promise<void> {
  if (reqSubmitting.value) return
  const item = reqItem.value
  if (!item) return
  const validation = validateRequirementRows()
  if (validation !== '') {
    ElMessage.warning(validation)
    return
  }
  const payload: ServiceItemRequirementPayload[] = reqRows.value.map(
    (row: RequirementRow, index: number) => ({
      requirementType: row.requirementType,
      requirementName: row.requirementName.trim(),
      requirementDesc: row.requirementDesc.trim() || null,
      isRequired: row.isRequired,
      sortOrder: row.sortOrder ?? index + 1
    })
  )
  reqSubmitting.value = true
  try {
    await replaceServiceItemRequirements(item.id, companyKey.value, payload)
    ElMessage.success('办理要求已保存')
    reqVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    reqSubmitting.value = false
  }
}

watch(reqVisible, (visible: boolean) => {
  if (!visible) {
    reqRequestSeq += 1
    reqLoading.value = false
    reqItem.value = null
    reqRows.value = []
  }
})

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  listRequestSeq += 1
  loading.value = false
  detailRequestSeq += 1
  detailVisible.value = false
  detailLoading.value = false
  detail.value = null
  detailRequirements.value = []
  formLoadSeq += 1
  formVisible.value = false
  formLoading.value = false
  statusVisible.value = false
  reqRequestSeq += 1
  reqVisible.value = false
  reqLoading.value = false
  rows.value = []
  total.value = 0
  query.pageNum = 1
  categoryOptions.value = []
  if (value !== '') {
    void loadCategories()
    void getList()
  }
})

onMounted(() => {
  void loadCategories()
  void getList()
})
</script>

<template>
  <div class="item-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="info"
      :closable="false"
      show-icon
      class="item-page__alert"
      title="当前未解析到公司上下文，无法查询或维护行政服务项目。请先选择公司后再操作。"
    />

    <el-card shadow="never" class="item-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="所属分类">
          <el-select
            v-if="categoryOptions.length > 0"
            v-model="query.categoryId"
            clearable
            filterable
            placeholder="全部"
            style="width: 170px"
          >
            <el-option
              v-for="item in categoryOptions"
              :key="item.id"
              :label="item.categoryName"
              :value="item.id"
            />
          </el-select>
          <el-input
            v-else
            v-model="query.categoryId"
            clearable
            maxlength="19"
            placeholder="分类ID"
            style="width: 150px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="服务渠道">
          <el-select v-model="query.serviceChannel" clearable placeholder="全部" style="width: 150px">
            <el-option
              v-for="item in SERVICE_CHANNEL_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.status" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in SERVICE_ITEM_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="64"
            placeholder="服务编码 / 名称"
            style="width: 190px"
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
        <div class="item-page__toolbar">
          <span class="item-page__title">行政服务项目</span>
          <div class="item-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增项目
            </el-button>
          </div>
        </div>
      </template>

      <el-table
        v-loading="loading"
        :data="rows"
        border
        stripe
        row-key="id"
        empty-text="暂无服务项目"
      >
        <el-table-column label="服务编码" prop="serviceCode" min-width="130" show-overflow-tooltip />
        <el-table-column label="服务名称" prop="serviceName" min-width="160" show-overflow-tooltip />
        <el-table-column label="所属分类" min-width="140" show-overflow-tooltip>
          <template #default="{ row }">
            {{ categoryName(row.categoryId) }}
          </template>
        </el-table-column>
        <el-table-column label="服务渠道" width="120" align="center">
          <template #default="{ row }">
            {{ serviceChannelLabel(row.serviceChannel) }}
          </template>
        </el-table-column>
        <el-table-column label="预计工时" width="100" align="right">
          <template #default="{ row }">
            {{ row.expectedHours ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="需确认" width="80" align="center">
          <template #default="{ row }">
            {{ yesNoLabel(row.requireConfirmation) }}
          </template>
        </el-table-column>
        <el-table-column label="需审核" width="80" align="center">
          <template #default="{ row }">
            {{ yesNoLabel(row.requireReview) }}
          </template>
        </el-table-column>
        <el-table-column label="排序" width="75" align="center">
          <template #default="{ row }">
            {{ row.sortOrder ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="85" align="center">
          <template #default="{ row }">
            <el-tag :type="serviceItemStatusTagType(row.status)" size="small">
              {{ serviceItemStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="更新时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.updatedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="280" fixed="right">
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
            <el-button
              v-if="hasPermission(PERM.requirement)"
              link
              type="warning"
              size="small"
              @click="openRequirements(row)"
            >
              办理要求
            </el-button>
            <el-button
              v-if="hasPermission(PERM.status)"
              link
              :type="row.status === 'ACTIVE' ? 'danger' : 'success'"
              size="small"
              @click="openStatus(row, row.status === 'ACTIVE' ? 'disable' : 'enable')"
            >
              {{ row.status === 'ACTIVE' ? '停用' : '启用' }}
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="item-page__pagination">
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

    <el-drawer
      v-model="formVisible"
      :title="formMode === 'edit' ? '编辑服务项目' : '新增服务项目'"
      size="680px"
      append-to-body
      :close-on-click-modal="false"
    >
      <div v-loading="formLoading" class="item-form">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="item-form__alert"
          title="服务编码在公司内唯一；所属分类必须是同公司启用状态分类；新增默认启用，修改不改变启停状态。"
        />
        <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
          <el-form-item label="服务编码" prop="serviceCode">
            <el-input v-model="form.serviceCode" maxlength="64" placeholder="如 SEAL_APPLY" />
          </el-form-item>
          <el-form-item label="服务名称" prop="serviceName">
            <el-input v-model="form.serviceName" maxlength="128" placeholder="请输入服务名称" />
          </el-form-item>
          <el-form-item label="所属分类" prop="categoryId">
            <el-select
              v-if="categoryOptions.length > 0"
              v-model="form.categoryId"
              filterable
              placeholder="请选择启用状态的分类"
              style="width: 280px"
            >
              <el-option
                v-for="item in categoryOptions"
                :key="item.id"
                :label="`${item.categoryName}（${item.categoryCode}）`"
                :value="item.id"
              />
            </el-select>
            <el-input
              v-else
              v-model="form.categoryId"
              maxlength="19"
              placeholder="数字分类ID"
              style="width: 280px"
            />
          </el-form-item>
          <el-form-item label="服务渠道">
            <el-select v-model="form.serviceChannel" style="width: 220px">
              <el-option
                v-for="item in SERVICE_CHANNEL_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="承办部门ID" prop="handlingDepartmentId">
            <el-input
              v-model="form.handlingDepartmentId"
              maxlength="19"
              placeholder="选填，数字部门ID"
              style="width: 280px"
            />
          </el-form-item>
          <el-form-item label="默认处理人ID" prop="defaultHandlerId">
            <el-input
              v-model="form.defaultHandlerId"
              maxlength="19"
              placeholder="选填，数字员工ID"
              style="width: 280px"
            />
          </el-form-item>
          <el-form-item label="预计办理工时">
            <el-input-number
              v-model="form.expectedHours"
              :min="0"
              :step="1"
              :precision="2"
              controls-position="right"
              style="width: 180px"
            />
            <span class="item-form__hint">单位：小时，可为 0 或留空。</span>
          </el-form-item>
          <el-form-item label="是否需要确认">
            <el-radio-group v-model="form.requireConfirmation">
              <el-radio v-for="item in YES_NO_OPTIONS" :key="item.value" :value="item.value">
                {{ item.label }}
              </el-radio>
            </el-radio-group>
          </el-form-item>
          <el-form-item label="是否需要审核">
            <el-radio-group v-model="form.requireReview">
              <el-radio v-for="item in YES_NO_OPTIONS" :key="item.value" :value="item.value">
                {{ item.label }}
              </el-radio>
            </el-radio-group>
          </el-form-item>
          <el-form-item label="排序号">
            <el-input-number
              v-model="form.sortOrder"
              :min="0"
              :step="1"
              :precision="0"
              controls-position="right"
              style="width: 160px"
            />
          </el-form-item>
          <el-form-item v-if="formMode === 'create'" label="初始状态">
            <el-select v-model="form.status" style="width: 180px">
              <el-option
                v-for="item in SERVICE_ITEM_STATUS_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="服务说明" prop="serviceDescription">
            <el-input
              v-model="form.serviceDescription"
              type="textarea"
              :rows="3"
              maxlength="2000"
              show-word-limit
              placeholder="选填，服务内容与办理说明"
            />
          </el-form-item>
          <el-form-item label="备注" prop="remark">
            <el-input
              v-model="form.remark"
              type="textarea"
              :rows="2"
              maxlength="1000"
              show-word-limit
              placeholder="选填"
            />
          </el-form-item>
        </el-form>
      </div>
      <template #footer>
        <div class="item-form__footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="formSubmitting" @click="submitForm">
            {{ formMode === 'edit' ? '保存修改' : '新增项目' }}
          </el-button>
        </div>
      </template>
    </el-drawer>

    <el-drawer v-model="detailVisible" title="服务项目详情" size="720px" append-to-body>
      <div v-loading="detailLoading">
        <template v-if="detail">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="服务编码">
              {{ detail.serviceCode || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="服务名称">
              {{ detail.serviceName || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="所属分类">
              {{ categoryName(detail.categoryId) }}
            </el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag :type="serviceItemStatusTagType(detail.status)" size="small">
                {{ serviceItemStatusLabel(detail.status) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="服务渠道">
              {{ serviceChannelLabel(detail.serviceChannel) }}
            </el-descriptions-item>
            <el-descriptions-item label="预计办理工时">
              {{ detail.expectedHours ?? '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="需确认">
              {{ yesNoLabel(detail.requireConfirmation) }}
            </el-descriptions-item>
            <el-descriptions-item label="需审核">
              {{ yesNoLabel(detail.requireReview) }}
            </el-descriptions-item>
            <el-descriptions-item label="承办部门ID">
              {{ detail.handlingDepartmentId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="默认处理人ID">
              {{ detail.defaultHandlerId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="排序号">
              {{ detail.sortOrder ?? '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="公司ID">
              {{ detail.companyId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="创建时间">
              {{ formatDateTime(detail.createdAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="更新时间">
              {{ formatDateTime(detail.updatedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="服务说明" :span="2">
              {{ detail.serviceDescription || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="备注" :span="2">
              {{ detail.remark || '—' }}
            </el-descriptions-item>
          </el-descriptions>

          <div class="item-detail__section">
            <h4 class="item-detail__section-title">办理要求</h4>
            <el-table :data="detailRequirements" border size="small" empty-text="暂无办理要求">
              <el-table-column label="类型" width="100" align="center">
                <template #default="{ row }">
                  {{ serviceRequirementTypeLabel(row.requirementType) }}
                </template>
              </el-table-column>
              <el-table-column label="要求名称" prop="requirementName" min-width="160" show-overflow-tooltip />
              <el-table-column label="要求说明" prop="requirementDesc" min-width="200" show-overflow-tooltip>
                <template #default="{ row }">
                  {{ row.requirementDesc || '—' }}
                </template>
              </el-table-column>
              <el-table-column label="必需" width="80" align="center">
                <template #default="{ row }">
                  {{ yesNoLabel(row.isRequired) }}
                </template>
              </el-table-column>
              <el-table-column label="排序" width="75" align="center">
                <template #default="{ row }">
                  {{ row.sortOrder ?? '—' }}
                </template>
              </el-table-column>
            </el-table>
          </div>
        </template>
        <el-empty v-else-if="!detailLoading" description="暂无详情" />
      </div>
    </el-drawer>

    <el-drawer
      v-model="reqVisible"
      :title="`办理要求维护 - ${reqItem?.serviceName || ''}`"
      size="760px"
      append-to-body
      :close-on-click-modal="false"
    >
      <div v-loading="reqLoading" class="item-req">
        <el-alert
          type="warning"
          :closable="false"
          show-icon
          class="item-req__alert"
          title="保存将整体替换该服务项目的全部办理要求（旧要求会被删除后重建），请确认全部行内容后再提交。"
        />
        <div class="item-req__toolbar">
          <el-button type="primary" plain size="small" @click="addRequirementRow">
            新增要求行
          </el-button>
        </div>
        <el-table :data="reqRows" border size="small" empty-text="暂无办理要求，可点击「新增要求行」添加">
          <el-table-column label="类型" width="130">
            <template #default="{ row }">
              <el-select v-model="row.requirementType" size="small">
                <el-option
                  v-for="item in SERVICE_REQUIREMENT_TYPE_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </template>
          </el-table-column>
          <el-table-column label="要求名称" min-width="170">
            <template #default="{ row }">
              <el-input v-model="row.requirementName" size="small" maxlength="128" placeholder="必填" />
            </template>
          </el-table-column>
          <el-table-column label="要求说明" min-width="210">
            <template #default="{ row }">
              <el-input
                v-model="row.requirementDesc"
                size="small"
                maxlength="1000"
                placeholder="选填"
              />
            </template>
          </el-table-column>
          <el-table-column label="必需" width="100">
            <template #default="{ row }">
              <el-select v-model="row.isRequired" size="small">
                <el-option
                  v-for="item in YES_NO_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </template>
          </el-table-column>
          <el-table-column label="排序" width="110">
            <template #default="{ row }">
              <el-input-number
                v-model="row.sortOrder"
                size="small"
                :min="0"
                :step="1"
                :precision="0"
                controls-position="right"
                style="width: 92px"
              />
            </template>
          </el-table-column>
          <el-table-column label="操作" width="80" align="center">
            <template #default="{ $index }">
              <el-button link type="danger" size="small" @click="removeRequirementRow($index)">
                删除
              </el-button>
            </template>
          </el-table-column>
        </el-table>
      </div>
      <template #footer>
        <div class="item-form__footer">
          <el-button @click="reqVisible = false">取 消</el-button>
          <el-button type="primary" :loading="reqSubmitting" @click="submitRequirements">
            保存办理要求
          </el-button>
        </div>
      </template>
    </el-drawer>

    <el-dialog
      v-model="statusVisible"
      :title="statusTarget === 'enable' ? '启用服务项目' : '停用服务项目'"
      width="460px"
      append-to-body
      :close-on-click-modal="false"
    >
      <p class="item-status__tip">
        目标项目：{{ statusRow?.serviceName || '—' }}（{{ statusRow?.serviceCode || '—' }}）
      </p>
      <el-form label-width="80px" @submit.prevent>
        <el-form-item label="原因">
          <el-input
            v-model="statusReason"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="选填，启停原因说明"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="statusVisible = false">取 消</el-button>
        <el-button
          :type="statusTarget === 'enable' ? 'success' : 'danger'"
          :loading="statusSubmitting"
          @click="submitStatus"
        >
          {{ statusTarget === 'enable' ? '确认启用' : '确认停用' }}
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.item-page__alert {
  margin-bottom: 12px;
}

.item-page__filter {
  margin-bottom: 12px;
}

.item-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.item-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.item-page__title {
  font-size: 15px;
  font-weight: 600;
}

.item-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.item-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.item-form {
  padding: 0 12px;
}

.item-form__alert {
  margin-bottom: 12px;
}

.item-form__hint {
  margin-left: 10px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.item-form__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.item-detail__section {
  margin-top: 16px;
}

.item-detail__section-title {
  margin: 0 0 8px;
  font-size: 14px;
  font-weight: 600;
}

.item-req {
  padding: 0 12px;
}

.item-req__alert {
  margin-bottom: 12px;
}

.item-req__toolbar {
  margin-bottom: 8px;
}

.item-status__tip {
  margin: 0 0 12px;
  font-size: 13px;
  color: var(--el-text-color-regular);
}
</style>
