<script setup name="GadResourceAttributeTemplate" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import {
  changeAttributeTemplateStatus,
  createAttributeTemplate,
  getAttributeTemplate,
  listAttributeTemplates,
  updateAttributeTemplate
} from '@/api/gad/resource/attribute-template'
import {
  ATTRIBUTE_TEMPLATE_SCOPE_OPTIONS,
  ATTRIBUTE_TEMPLATE_STATUS_OPTIONS,
  attributeTemplateScopeLabel,
  attributeTemplateScopeTagType,
  attributeTemplateStatusLabel,
  attributeTemplateStatusTagType,
  type AttributeTemplateScope,
  type AttributeTemplateStatus,
  type AttributeTemplateUpsertPayload,
  type AttributeTemplateVO
} from '@/types/gad/resource/attribute-template'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-03 办公资源属性模板页（菜单组件 gad/resource/attribute-template/index）。
 *
 * - 列表按公司上下文过滤（含集团级与本公司模板），支持范围、状态、关键字筛选；
 * - 新增/编辑：集团级不带公司，公司级必须归属可写公司，归属不可变更；停用模板不可编辑；
 * - 状态流转仅支持 草稿→启用、启用→停用、停用→重新启用。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:resource:template:list',
  query: 'gad:resource:template:query',
  add: 'gad:resource:template:add',
  edit: 'gad:resource:template:edit',
  status: 'gad:resource:template:status'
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

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<AttributeTemplateVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  scopeType: '',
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
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listAttributeTemplates({
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      companyId: companyKey.value,
      scopeType: query.scopeType.trim() || undefined,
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
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.scopeType = ''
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

// ---------------------------------------------------------------- 新建 / 编辑

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const formLoading = ref(false)
const saving = ref(false)
const currentId = ref('')

interface TemplateFormState {
  templateCode: string
  templateName: string
  scopeType: string
  companyId: string
  description: string
  originalScopeType: string
}

const form = reactive<TemplateFormState>({
  templateCode: '',
  templateName: '',
  scopeType: 'GROUP',
  companyId: '',
  description: '',
  originalScopeType: ''
})

let formRequestSeq = 0

function resetForm(): void {
  form.templateCode = ''
  form.templateName = ''
  form.scopeType = 'GROUP'
  form.companyId = ''
  form.description = ''
  form.originalScopeType = ''
}

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增属性模板权限')
    return
  }
  formRequestSeq += 1
  formLoading.value = false
  resetForm()
  formMode.value = 'create'
  currentId.value = ''
  formVisible.value = true
}

async function openEdit(row: AttributeTemplateVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑属性模板权限')
    return
  }
  if (row.status === 'DISABLED') {
    ElMessage.warning('停用状态的属性模板不可编辑')
    return
  }
  resetForm()
  formMode.value = 'edit'
  currentId.value = row.id
  form.templateCode = row.templateCode ?? ''
  form.templateName = row.templateName ?? ''
  form.scopeType = row.scopeType ?? 'GROUP'
  form.originalScopeType = row.scopeType ?? 'GROUP'
  form.companyId = row.companyId ?? ''
  form.description = row.description ?? ''
  formVisible.value = true
  const seq = formRequestSeq + 1
  formRequestSeq = seq
  formLoading.value = true
  try {
    const detail = await getAttributeTemplate(row.id, companyKey.value)
    if (seq !== formRequestSeq) return
    form.templateCode = detail.templateCode ?? ''
    form.templateName = detail.templateName ?? ''
    form.scopeType = detail.scopeType ?? 'GROUP'
    form.originalScopeType = detail.scopeType ?? 'GROUP'
    form.companyId = detail.companyId ?? ''
    form.description = detail.description ?? ''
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

function handleScopeChange(value: string): void {
  if (value === 'GROUP') {
    form.companyId = ''
  } else if (form.companyId.trim() === '') {
    form.companyId = companyKey.value
  }
}

function validateForm(): string | null {
  const templateCode = form.templateCode.trim()
  if (templateCode === '') return '请输入模板编码'
  if (templateCode.length > 64) return '模板编码长度不能超过 64 个字符'
  const templateName = form.templateName.trim()
  if (templateName === '') return '请输入模板名称'
  if (templateName.length > 128) return '模板名称长度不能超过 128 个字符'
  if (form.scopeType !== 'GROUP' && form.scopeType !== 'COMPANY') return '请选择模板范围'
  if (form.scopeType === 'COMPANY') {
    const companyId = form.companyId.trim()
    if (companyId === '') return '公司级模板必须填写公司ID'
    if (!/^[1-9]\d*$/.test(companyId)) return '公司ID必须为正整数'
  }
  if (form.description.trim().length > 500) return '模板描述长度不能超过 500 个字符'
  if (formMode.value === 'edit' && form.scopeType !== form.originalScopeType) {
    return '模板归属公司创建后不可变更'
  }
  return null
}

async function handleSubmit(): Promise<void> {
  if (saving.value) return
  const message = validateForm()
  if (message !== null) {
    ElMessage.warning(message)
    return
  }
  const payload: AttributeTemplateUpsertPayload = {
    templateCode: form.templateCode.trim(),
    templateName: form.templateName.trim(),
    scopeType: form.scopeType as AttributeTemplateScope,
    companyId: form.scopeType === 'COMPANY' ? form.companyId.trim() : null,
    description: form.description.trim() === '' ? null : form.description.trim()
  }
  saving.value = true
  try {
    if (formMode.value === 'create') {
      await createAttributeTemplate(payload)
      ElMessage.success('属性模板创建成功')
    } else {
      await updateAttributeTemplate(currentId.value, payload)
      ElMessage.success('属性模板更新成功')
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
const detail = ref<AttributeTemplateVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(id: string): Promise<void> {
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getAttributeTemplate(id, companyKey.value)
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

function openDetail(row: AttributeTemplateVO): void {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看属性模板详情的权限')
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
const statusTarget = ref<AttributeTemplateStatus>('ACTIVE')
const statusRow = ref<AttributeTemplateVO | null>(null)
const statusForm = reactive({
  changeReason: ''
})

function nextStatus(current?: string | null): AttributeTemplateStatus | null {
  if (current === 'DRAFT') return 'ACTIVE'
  if (current === 'ACTIVE') return 'DISABLED'
  if (current === 'DISABLED') return 'ACTIVE'
  return null
}

function statusActionLabel(current?: string | null): string {
  if (current === 'DRAFT') return '启用'
  if (current === 'ACTIVE') return '停用'
  if (current === 'DISABLED') return '重新启用'
  return '状态变更'
}

function openStatus(row: AttributeTemplateVO): void {
  if (!hasPermission(PERM.status)) {
    ElMessage.warning('当前用户没有变更属性模板状态的权限')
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
    await changeAttributeTemplateStatus(
      row.id,
      { targetStatus: statusTarget.value, changeReason: reason === '' ? null : reason },
      companyKey.value
    )
    ElMessage.success(`属性模板${statusActionLabel(row.status)}成功`)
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
  <div class="attr-template-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="attr-template-page__alert"
      title="当前未解析到公司上下文，请先选择公司后再查询属性模板。"
    />

    <el-card shadow="never" class="attr-template-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="模板范围">
          <el-select v-model="query.scopeType" clearable placeholder="全部" style="width: 160px">
            <el-option
              v-for="item in ATTRIBUTE_TEMPLATE_SCOPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.status" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in ATTRIBUTE_TEMPLATE_STATUS_OPTIONS"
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
            placeholder="编码/名称"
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
        <div class="attr-template-page__toolbar">
          <span class="attr-template-page__title">属性模板</span>
          <div class="attr-template-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增模板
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
        empty-text="暂无属性模板"
      >
        <el-table-column label="模板编码" prop="templateCode" min-width="150" show-overflow-tooltip />
        <el-table-column label="模板名称" prop="templateName" min-width="170" show-overflow-tooltip />
        <el-table-column label="范围" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="attributeTemplateScopeTagType(row.scopeType)" size="small">
              {{ attributeTemplateScopeLabel(row.scopeType) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="所属公司" min-width="110" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.companyId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="attributeTemplateStatusTagType(row.status)" size="small">
              {{ attributeTemplateStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="版本" width="75" align="center">
          <template #default="{ row }">
            v{{ row.versionNo ?? 0 }}
          </template>
        </el-table-column>
        <el-table-column label="描述" prop="description" min-width="180" show-overflow-tooltip />
        <el-table-column label="创建时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="更新时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.updatedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="210" fixed="right">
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
              v-if="hasPermission(PERM.edit) && row.status !== 'DISABLED'"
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

      <div class="attr-template-page__pagination">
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
      :title="formMode === 'create' ? '新增属性模板' : '编辑属性模板'"
      width="580px"
      :close-on-click-modal="false"
      @update:model-value="handleFormVisibleChange"
    >
      <el-form v-loading="formLoading" label-width="100px">
        <el-form-item label="模板编码" required>
          <el-input v-model="form.templateCode" clearable maxlength="64" placeholder="最多 64 个字符" />
        </el-form-item>
        <el-form-item label="模板名称" required>
          <el-input v-model="form.templateName" clearable maxlength="128" placeholder="最多 128 个字符" />
        </el-form-item>
        <el-form-item label="模板范围" required>
          <el-radio-group v-model="form.scopeType" @change="handleScopeChange">
            <el-radio
              v-for="item in ATTRIBUTE_TEMPLATE_SCOPE_OPTIONS"
              :key="item.value"
              :value="item.value"
            >
              {{ item.label }}
            </el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item v-if="form.scopeType === 'COMPANY'" label="所属公司ID" required>
          <el-input
            v-model="form.companyId"
            clearable
            maxlength="19"
            placeholder="公司ID（正整数）"
            :disabled="formMode === 'edit'"
          />
        </el-form-item>
        <el-form-item label="模板描述">
          <el-input
            v-model="form.description"
            type="textarea"
            :rows="3"
            maxlength="500"
            show-word-limit
            placeholder="选填，最多 500 个字符"
          />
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
      title="属性模板详情"
      size="620px"
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="模板编码">{{ detail.templateCode || '—' }}</el-descriptions-item>
          <el-descriptions-item label="模板名称">{{ detail.templateName || '—' }}</el-descriptions-item>
          <el-descriptions-item label="模板范围">
            <el-tag :type="attributeTemplateScopeTagType(detail.scopeType)" size="small">
              {{ attributeTemplateScopeLabel(detail.scopeType) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="所属公司">{{ detail.companyId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="attributeTemplateStatusTagType(detail.status)" size="small">
              {{ attributeTemplateStatusLabel(detail.status) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="版本号">v{{ detail.versionNo ?? 0 }}</el-descriptions-item>
          <el-descriptions-item label="创建人">{{ detail.createdBy || '—' }}</el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
          <el-descriptions-item label="更新人">{{ detail.updatedBy || '—' }}</el-descriptions-item>
          <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
          <el-descriptions-item label="模板描述" :span="2">{{ detail.description || '—' }}</el-descriptions-item>
        </el-descriptions>
        <el-empty v-else description="暂无详情" />
      </div>
    </el-drawer>

    <el-dialog
      :model-value="statusVisible"
      :title="`${statusActionLabel(statusRow?.status)}属性模板`"
      width="500px"
      :close-on-click-modal="false"
      @update:model-value="handleStatusVisibleChange"
    >
      <el-form label-width="100px">
        <el-form-item label="当前状态">
          <el-tag :type="attributeTemplateStatusTagType(statusRow?.status)" size="small">
            {{ attributeTemplateStatusLabel(statusRow?.status) }}
          </el-tag>
        </el-form-item>
        <el-form-item label="目标状态">
          <el-tag type="primary" size="small">{{ attributeTemplateStatusLabel(statusTarget) }}</el-tag>
        </el-form-item>
        <el-form-item label="变更原因">
          <el-input
            v-model="statusForm.changeReason"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="选填，留空由后端按默认原因记录"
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
.attr-template-page__alert {
  margin-bottom: 12px;
}

.attr-template-page__filter {
  margin-bottom: 12px;
}

.attr-template-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.attr-template-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.attr-template-page__title {
  font-weight: 600;
}

.attr-template-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
</style>
