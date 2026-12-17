<script setup name="GadResourceAttributeField" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import {
  changeAttributeFieldStatus,
  createAttributeField,
  getAttributeField,
  listAttributeFields,
  updateAttributeField
} from '@/api/gad/resource/attribute-field'
import {
  ATTRIBUTE_FIELD_STATUS_OPTIONS,
  ATTRIBUTE_FIELD_TYPE_OPTIONS,
  attributeFieldStatusLabel,
  attributeFieldStatusTagType,
  attributeFieldTypeLabel,
  attributeFlagLabel,
  type AttributeFieldStatus,
  type AttributeFieldUpsertPayload,
  type AttributeFieldVO
} from '@/types/gad/resource/attribute-field'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-03 属性模板字段页（菜单组件 gad/resource/attribute-field/index）。
 *
 * - 列表必须指定属性模板ID，额外支持字段类型、状态、关键字筛选；
 * - 新增时预填查询条件中的模板ID，编辑时模板归属不可变更；
 * - 枚举类型必须提供合法 JSON 选项配置，校验配置与选项配置均须为合法 JSON；
 * - 状态仅支持启用↔停用互转。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:resource:field:list',
  query: 'gad:resource:field:query',
  add: 'gad:resource:field:add',
  edit: 'gad:resource:field:edit',
  status: 'gad:resource:field:status'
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

function isJsonText(text: string): boolean {
  try {
    JSON.parse(text)
    return true
  } catch {
    return false
  }
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<AttributeFieldVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  templateId: '',
  fieldType: '',
  status: '',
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
  const templateId = query.templateId.trim()
  if (templateId === '') {
    rows.value = []
    total.value = 0
    return
  }
  if (!/^[1-9]\d*$/.test(templateId)) {
    ElMessage.warning('属性模板ID必须为正整数')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listAttributeFields({
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      templateId,
      companyId: companyKey.value,
      fieldType: query.fieldType.trim() || undefined,
      status: query.status.trim() || undefined,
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
  const templateId = query.templateId.trim()
  if (templateId === '') {
    ElMessage.warning('请输入属性模板ID后再查询')
    return
  }
  if (!/^[1-9]\d*$/.test(templateId)) {
    ElMessage.warning('属性模板ID必须为正整数')
    return
  }
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.templateId = ''
  query.fieldType = ''
  query.status = ''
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

// ---------------------------------------------------------------- 新建 / 编辑

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const formLoading = ref(false)
const saving = ref(false)
const currentId = ref('')
const currentTemplateId = ref('')

interface FieldFormState {
  templateId: string
  fieldCode: string
  fieldName: string
  fieldType: string
  unitCode: string
  optionConfig: string
  validationConfig: string
  defaultValue: string
  isRequired: number
  isSearchable: number
  isVisible: number
  sortOrder: number
}

const form = reactive<FieldFormState>({
  templateId: '',
  fieldCode: '',
  fieldName: '',
  fieldType: 'TEXT',
  unitCode: '',
  optionConfig: '',
  validationConfig: '',
  defaultValue: '',
  isRequired: 0,
  isSearchable: 0,
  isVisible: 1,
  sortOrder: 0
})

let formRequestSeq = 0

function resetForm(): void {
  form.templateId = ''
  form.fieldCode = ''
  form.fieldName = ''
  form.fieldType = 'TEXT'
  form.unitCode = ''
  form.optionConfig = ''
  form.validationConfig = ''
  form.defaultValue = ''
  form.isRequired = 0
  form.isSearchable = 0
  form.isVisible = 1
  form.sortOrder = 0
}

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增属性字段权限')
    return
  }
  const templateId = query.templateId.trim()
  if (templateId === '' || !/^[1-9]\d*$/.test(templateId)) {
    ElMessage.warning('请先在查询条件中输入合法的属性模板ID')
    return
  }
  formRequestSeq += 1
  formLoading.value = false
  resetForm()
  form.templateId = templateId
  formMode.value = 'create'
  currentId.value = ''
  currentTemplateId.value = templateId
  formVisible.value = true
}

async function openEdit(row: AttributeFieldVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑属性字段权限')
    return
  }
  resetForm()
  formMode.value = 'edit'
  currentId.value = row.id
  currentTemplateId.value = row.templateId ?? ''
  form.templateId = row.templateId ?? ''
  form.fieldCode = row.fieldCode ?? ''
  form.fieldName = row.fieldName ?? ''
  form.fieldType = row.fieldType ?? 'TEXT'
  form.unitCode = row.unitCode ?? ''
  form.optionConfig = row.optionConfig ?? ''
  form.validationConfig = row.validationConfig ?? ''
  form.defaultValue = row.defaultValue ?? ''
  form.isRequired = row.isRequired ?? 0
  form.isSearchable = row.isSearchable ?? 0
  form.isVisible = row.isVisible ?? 1
  form.sortOrder = row.sortOrder ?? 0
  formVisible.value = true
  const seq = formRequestSeq + 1
  formRequestSeq = seq
  formLoading.value = true
  try {
    const detail = await getAttributeField(row.id)
    if (seq !== formRequestSeq) return
    currentTemplateId.value = detail.templateId ?? ''
    form.templateId = detail.templateId ?? ''
    form.fieldCode = detail.fieldCode ?? ''
    form.fieldName = detail.fieldName ?? ''
    form.fieldType = detail.fieldType ?? 'TEXT'
    form.unitCode = detail.unitCode ?? ''
    form.optionConfig = detail.optionConfig ?? ''
    form.validationConfig = detail.validationConfig ?? ''
    form.defaultValue = detail.defaultValue ?? ''
    form.isRequired = detail.isRequired ?? 0
    form.isSearchable = detail.isSearchable ?? 0
    form.isVisible = detail.isVisible ?? 1
    form.sortOrder = detail.sortOrder ?? 0
  } catch (error) {
    if (seq !== formRequestSeq) return
    ElMessage.error(errorMessage(error))
    formVisible.value = false
  } finally {
    if (seq === formRequestSeq) formLoading.value = false
  }
}

function handleFormVisibleChange(value: boolean): void {
  formVisible.value = value
  if (!value) {
    formRequestSeq += 1
    formLoading.value = false
  }
}

function validateForm(): string | null {
  const templateId = form.templateId.trim()
  if (templateId === '') return '属性模板ID不能为空'
  if (!/^[1-9]\d*$/.test(templateId)) return '属性模板ID必须为正整数'
  if (formMode.value === 'edit' && templateId !== currentTemplateId.value) {
    return '字段所属模板创建后不可变更'
  }
  const fieldCode = form.fieldCode.trim()
  if (fieldCode === '') return '请输入字段编码'
  if (fieldCode.length > 64) return '字段编码长度不能超过 64 个字符'
  const fieldName = form.fieldName.trim()
  if (fieldName === '') return '请输入字段名称'
  if (fieldName.length > 128) return '字段名称长度不能超过 128 个字符'
  if (!ATTRIBUTE_FIELD_TYPE_OPTIONS.some((item: { value: string; label: string }) => item.value === form.fieldType)) {
    return '请选择合法的字段类型'
  }
  if (form.unitCode.trim().length > 32) return '单位编码长度不能超过 32 个字符'
  const optionConfig = form.optionConfig.trim()
  if (form.fieldType === 'ENUM') {
    if (optionConfig === '') return '枚举类型必须填写选项配置 JSON'
  }
  if (optionConfig !== '' && !isJsonText(optionConfig)) return '选项配置必须为合法 JSON'
  const validationConfig = form.validationConfig.trim()
  if (validationConfig !== '' && !isJsonText(validationConfig)) return '校验配置必须为合法 JSON'
  if (form.defaultValue.trim().length > 1000) return '默认值长度不能超过 1000 个字符'
  if (![0, 1].includes(form.isRequired)) return '是否必填取值只能为 0 或 1'
  if (![0, 1].includes(form.isSearchable)) return '是否可检索取值只能为 0 或 1'
  if (![0, 1].includes(form.isVisible)) return '是否可见取值只能为 0 或 1'
  if (!Number.isInteger(form.sortOrder)) return '排序号必须为整数'
  return null
}

async function handleSubmit(): Promise<void> {
  if (saving.value) return
  const message = validateForm()
  if (message !== null) {
    ElMessage.warning(message)
    return
  }
  const payload: AttributeFieldUpsertPayload = {
    templateId: form.templateId.trim(),
    fieldCode: form.fieldCode.trim(),
    fieldName: form.fieldName.trim(),
    fieldType: form.fieldType,
    unitCode: form.unitCode.trim() === '' ? null : form.unitCode.trim(),
    optionConfig: form.optionConfig.trim() === '' ? null : form.optionConfig.trim(),
    validationConfig: form.validationConfig.trim() === '' ? null : form.validationConfig.trim(),
    defaultValue: form.defaultValue.trim() === '' ? null : form.defaultValue.trim(),
    isRequired: form.isRequired,
    isSearchable: form.isSearchable,
    isVisible: form.isVisible,
    sortOrder: form.sortOrder
  }
  saving.value = true
  try {
    if (formMode.value === 'create') {
      await createAttributeField(payload)
      ElMessage.success('属性字段创建成功')
    } else {
      await updateAttributeField(currentId.value, payload)
      ElMessage.success('属性字段更新成功')
    }
    formVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    saving.value = false
  }
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<AttributeFieldVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(id: string): Promise<void> {
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getAttributeField(id)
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

function openDetail(row: AttributeFieldVO): void {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看属性字段详情的权限')
    return
  }
  detail.value = null
  detailVisible.value = true
  void loadDetail(row.id)
}

function handleDetailVisibleChange(value: boolean): void {
  detailVisible.value = value
  if (!value) {
    detailRequestSeq += 1
    detailLoading.value = false
    detail.value = null
  }
}

// ---------------------------------------------------------------- 状态流转

const statusVisible = ref(false)
const statusSaving = ref(false)
const statusTarget = ref<AttributeFieldStatus>('DISABLED')
const statusRow = ref<AttributeFieldVO | null>(null)
const statusForm = reactive({
  changeReason: ''
})

function nextStatus(current?: string | null): AttributeFieldStatus | null {
  if (current === 'ACTIVE') return 'DISABLED'
  if (current === 'DISABLED') return 'ACTIVE'
  return null
}

function statusActionLabel(current?: string | null): string {
  if (current === 'ACTIVE') return '停用'
  if (current === 'DISABLED') return '启用'
  return '状态变更'
}

function openStatus(row: AttributeFieldVO): void {
  if (!hasPermission(PERM.status)) {
    ElMessage.warning('当前用户没有变更属性字段状态的权限')
    return
  }
  const target = nextStatus(row.status)
  if (target === null) {
    ElMessage.warning('当前状态不支持流转')
    return
  }
  statusRow.value = row
  statusTarget.value = target
  statusForm.changeReason = ''
  statusVisible.value = true
}

function handleStatusVisibleChange(value: boolean): void {
  statusVisible.value = value
  if (!value) {
    statusSaving.value = false
    statusRow.value = null
  }
}

async function handleStatusSubmit(): Promise<void> {
  if (statusSaving.value) return
  const row = statusRow.value
  if (row === null) return
  const reason = statusForm.changeReason.trim()
  if (reason.length > 1000) {
    ElMessage.warning('变更原因长度不能超过 1000 个字符')
    return
  }
  statusSaving.value = true
  try {
    await changeAttributeFieldStatus(row.id, {
      targetStatus: statusTarget.value,
      changeReason: reason === '' ? null : reason
    })
    ElMessage.success(`属性字段${statusActionLabel(row.status)}成功`)
    statusVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    statusSaving.value = false
  }
}

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  listRequestSeq += 1
  loading.value = false
  formRequestSeq += 1
  formVisible.value = false
  formLoading.value = false
  detailRequestSeq += 1
  detailVisible.value = false
  detailLoading.value = false
  detail.value = null
  statusVisible.value = false
  query.pageNum = 1
  void getList()
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="attr-field-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="attr-field-page__alert"
      title="当前未解析到公司上下文，请先选择公司后再查询属性字段。"
    />
    <el-alert
      v-else-if="query.templateId.trim() === ''"
      type="info"
      :closable="false"
      show-icon
      class="attr-field-page__alert"
      title="请输入属性模板ID后点击查询，列表按模板维度展示字段。"
    />

    <el-card shadow="never" class="attr-field-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="属性模板ID" required>
          <el-input
            v-model="query.templateId"
            clearable
            maxlength="19"
            placeholder="必填，数字ID"
            style="width: 170px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="字段类型">
          <el-select v-model="query.fieldType" clearable placeholder="全部" style="width: 140px">
            <el-option
              v-for="item in ATTRIBUTE_FIELD_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.status" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in ATTRIBUTE_FIELD_STATUS_OPTIONS"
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
            maxlength="128"
            placeholder="字段编码/名称"
            style="width: 180px"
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
        <div class="attr-field-page__toolbar">
          <span class="attr-field-page__title">属性字段</span>
          <div class="attr-field-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增字段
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
        empty-text="请输入属性模板ID查询字段"
      >
        <el-table-column label="字段编码" prop="fieldCode" min-width="150" show-overflow-tooltip />
        <el-table-column label="字段名称" prop="fieldName" min-width="150" show-overflow-tooltip />
        <el-table-column label="字段类型" width="100" align="center">
          <template #default="{ row }">
            {{ attributeFieldTypeLabel(row.fieldType) }}
          </template>
        </el-table-column>
        <el-table-column label="单位" width="90" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.unitCode || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="默认值" prop="defaultValue" min-width="120" show-overflow-tooltip />
        <el-table-column label="必填" width="70" align="center">
          <template #default="{ row }">
            {{ attributeFlagLabel(row.isRequired) }}
          </template>
        </el-table-column>
        <el-table-column label="可检索" width="80" align="center">
          <template #default="{ row }">
            {{ attributeFlagLabel(row.isSearchable) }}
          </template>
        </el-table-column>
        <el-table-column label="可见" width="70" align="center">
          <template #default="{ row }">
            {{ attributeFlagLabel(row.isVisible) }}
          </template>
        </el-table-column>
        <el-table-column label="排序" width="70" align="center">
          <template #default="{ row }">
            {{ row.sortOrder ?? 0 }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="attributeFieldStatusTagType(row.status)" size="small">
              {{ attributeFieldStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="更新时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.updatedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="200" fixed="right">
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
              v-if="hasPermission(PERM.status)"
              link
              type="warning"
              size="small"
              @click="openStatus(row)"
            >
              {{ statusActionLabel(row.status) }}
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="attr-field-page__pagination">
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
      :model-value="formVisible"
      :title="formMode === 'create' ? '新增属性字段' : '编辑属性字段'"
      width="660px"
      :close-on-click-modal="false"
      @update:model-value="handleFormVisibleChange"
    >
      <el-form v-loading="formLoading" label-width="110px">
        <el-form-item label="属性模板ID" required>
          <el-input
            v-model="form.templateId"
            clearable
            maxlength="19"
            placeholder="正整数ID"
            :disabled="formMode === 'edit'"
          />
        </el-form-item>
        <el-form-item label="字段编码" required>
          <el-input v-model="form.fieldCode" clearable maxlength="64" placeholder="最多 64 个字符" />
        </el-form-item>
        <el-form-item label="字段名称" required>
          <el-input v-model="form.fieldName" clearable maxlength="128" placeholder="最多 128 个字符" />
        </el-form-item>
        <el-form-item label="字段类型" required>
          <el-select v-model="form.fieldType" placeholder="请选择字段类型" style="width: 100%">
            <el-option
              v-for="item in ATTRIBUTE_FIELD_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="单位编码">
          <el-input v-model="form.unitCode" clearable maxlength="32" placeholder="选填，最多 32 个字符" />
        </el-form-item>
        <el-form-item label="选项配置">
          <el-input
            v-model="form.optionConfig"
            type="textarea"
            :rows="3"
            :placeholder="form.fieldType === 'ENUM' ? '枚举类型必填，合法 JSON' : '选填，合法 JSON'"
          />
        </el-form-item>
        <el-form-item label="校验配置">
          <el-input
            v-model="form.validationConfig"
            type="textarea"
            :rows="3"
            placeholder="选填，合法 JSON"
          />
        </el-form-item>
        <el-form-item label="默认值">
          <el-input
            v-model="form.defaultValue"
            clearable
            maxlength="1000"
            placeholder="选填，最多 1000 个字符"
          />
        </el-form-item>
        <el-form-item label="必填">
          <el-switch v-model="form.isRequired" :active-value="1" :inactive-value="0" />
        </el-form-item>
        <el-form-item label="可检索">
          <el-switch v-model="form.isSearchable" :active-value="1" :inactive-value="0" />
        </el-form-item>
        <el-form-item label="可见">
          <el-switch v-model="form.isVisible" :active-value="1" :inactive-value="0" />
        </el-form-item>
        <el-form-item label="排序号">
          <el-input-number v-model="form.sortOrder" :min="0" :precision="0" controls-position="right" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="handleFormVisibleChange(false)">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSubmit">
          {{ formMode === 'create' ? '创建' : '保存' }}
        </el-button>
      </template>
    </el-dialog>

    <el-drawer
      :model-value="detailVisible"
      title="属性字段详情"
      size="620px"
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="字段编码">{{ detail.fieldCode || '—' }}</el-descriptions-item>
          <el-descriptions-item label="字段名称">{{ detail.fieldName || '—' }}</el-descriptions-item>
          <el-descriptions-item label="所属模板">{{ detail.templateId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="字段类型">{{ attributeFieldTypeLabel(detail.fieldType) }}</el-descriptions-item>
          <el-descriptions-item label="单位编码">{{ detail.unitCode || '—' }}</el-descriptions-item>
          <el-descriptions-item label="默认值">{{ detail.defaultValue || '—' }}</el-descriptions-item>
          <el-descriptions-item label="必填">{{ attributeFlagLabel(detail.isRequired) }}</el-descriptions-item>
          <el-descriptions-item label="可检索">{{ attributeFlagLabel(detail.isSearchable) }}</el-descriptions-item>
          <el-descriptions-item label="可见">{{ attributeFlagLabel(detail.isVisible) }}</el-descriptions-item>
          <el-descriptions-item label="排序号">{{ detail.sortOrder ?? 0 }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="attributeFieldStatusTagType(detail.status)" size="small">
              {{ attributeFieldStatusLabel(detail.status) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
          <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
          <el-descriptions-item label="选项配置" :span="2">{{ detail.optionConfig || '—' }}</el-descriptions-item>
          <el-descriptions-item label="校验配置" :span="2">{{ detail.validationConfig || '—' }}</el-descriptions-item>
        </el-descriptions>
        <el-empty v-else description="暂无详情" />
      </div>
    </el-drawer>

    <el-dialog
      :model-value="statusVisible"
      :title="`${statusActionLabel(statusRow?.status)}属性字段`"
      width="500px"
      :close-on-click-modal="false"
      @update:model-value="handleStatusVisibleChange"
    >
      <el-form label-width="100px">
        <el-form-item label="字段名称">{{ statusRow?.fieldName || '—' }}</el-form-item>
        <el-form-item label="当前状态">
          <el-tag :type="attributeFieldStatusTagType(statusRow?.status)" size="small">
            {{ attributeFieldStatusLabel(statusRow?.status) }}
          </el-tag>
        </el-form-item>
        <el-form-item label="目标状态">
          <el-tag type="primary" size="small">{{ attributeFieldStatusLabel(statusTarget) }}</el-tag>
        </el-form-item>
        <el-form-item label="变更原因">
          <el-input
            v-model="statusForm.changeReason"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="选填，最多 1000 个字符"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="handleStatusVisibleChange(false)">取消</el-button>
        <el-button type="primary" :loading="statusSaving" @click="handleStatusSubmit">确认</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.attr-field-page__alert {
  margin-bottom: 12px;
}

.attr-field-page__filter {
  margin-bottom: 12px;
}

.attr-field-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.attr-field-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.attr-field-page__title {
  font-weight: 600;
}

.attr-field-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
</style>
