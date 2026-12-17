<script setup name="GadResourceQueryProfile" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import {
  createQueryProfile,
  deleteQueryProfile,
  getQueryProfile,
  listQueryProfiles,
  setDefaultQueryProfile,
  updateQueryProfile
} from '@/api/gad/resource/query-profile'
import {
  QUERY_PROFILE_DEFAULT_OPTIONS,
  queryProfileDefaultLabel,
  queryProfileDefaultTagType,
  type ResourceQueryProfileDefaultFlag,
  type ResourceQueryProfileQuery,
  type ResourceQueryProfileUpsertPayload,
  type ResourceQueryProfileVO
} from '@/types/gad/resource/query-profile'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/** GAD-03 办公资源个人查询方案列表、配置 JSON 校验、设为默认与删除页。 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:resource:query-profile:list',
  query: 'gad:resource:query-profile:query',
  add: 'gad:resource:query-profile:add',
  edit: 'gad:resource:query-profile:edit',
  delete: 'gad:resource:query-profile:delete',
  default: 'gad:resource:query-profile:default'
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

function isCancel(error: unknown): boolean {
  return error === 'cancel' || error === 'close'
}

function isPositiveId(value: string): boolean {
  return /^[1-9]\d*$/.test(value)
}

function textOrDash(value?: string | number | null): string {
  return value === null || value === undefined || value === '' ? '—' : String(value)
}

function isJsonValue(value: string): boolean {
  const text = value.trim()
  if (text === '') return false
  try {
    const parsed: unknown = JSON.parse(text)
    return parsed !== null
  } catch {
    return false
  }
}

async function confirmAction(message: string, title: string): Promise<boolean> {
  try {
    await ElMessageBox.confirm(message, title, {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning'
    })
    return true
  } catch (error) {
    if (!isCancel(error)) ElMessage.error(errorMessage(error))
    return false
  }
}

const loading = ref(false)
const actionBusy = ref(false)
const rows = ref<ResourceQueryProfileVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  employeeId: '',
  isDefault: '' as ResourceQueryProfileDefaultFlag | '',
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
    const params: ResourceQueryProfileQuery = {
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      employeeId: query.employeeId.trim() || undefined,
      isDefault: query.isDefault,
      keyword: query.keyword.trim() || undefined
    }
    const result = await listQueryProfiles(params)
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
  query.employeeId = ''
  query.isDefault = ''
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

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<ResourceQueryProfileVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getQueryProfile(detailId.value, companyKey.value)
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

async function openDetail(row: ResourceQueryProfileVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看查询方案详情的权限')
    return
  }
  detailId.value = row.id
  detail.value = null
  detailVisible.value = true
  await loadDetail()
}

function handleDetailClosed(): void {
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
}

function refreshAfterAction(rowId?: string): void {
  void getList()
  if (detailVisible.value && (rowId === undefined || detailId.value === rowId)) {
    void loadDetail()
  }
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const editingId = ref('')
const formLoading = ref(false)
const formSaving = ref(false)
let formDetailSeq = 0

const form = reactive({
  employeeId: '',
  profileCode: '',
  profileName: '',
  queryConfig: '{}',
  columnConfig: '',
  sortConfig: '',
  isDefault: 0 as ResourceQueryProfileDefaultFlag
})

function resetForm(): void {
  form.employeeId = ''
  form.profileCode = ''
  form.profileName = ''
  form.queryConfig = '{}'
  form.columnConfig = ''
  form.sortConfig = ''
  form.isDefault = 0
}

function fillForm(detailValue: ResourceQueryProfileVO): void {
  form.employeeId = detailValue.employeeId ?? ''
  form.profileCode = detailValue.profileCode ?? ''
  form.profileName = detailValue.profileName ?? ''
  form.queryConfig = detailValue.queryConfig ?? '{}'
  form.columnConfig = detailValue.columnConfig ?? ''
  form.sortConfig = detailValue.sortConfig ?? ''
  form.isDefault = detailValue.isDefault === 1 ? 1 : 0
}

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增查询方案权限')
    return
  }
  formMode.value = 'create'
  editingId.value = ''
  resetForm()
  formVisible.value = true
}

async function openEdit(row: ResourceQueryProfileVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑查询方案权限')
    return
  }
  formMode.value = 'edit'
  editingId.value = row.id
  resetForm()
  formVisible.value = true
  const seq = formDetailSeq + 1
  formDetailSeq = seq
  formLoading.value = true
  try {
    const result = await getQueryProfile(row.id, companyKey.value)
    if (seq !== formDetailSeq) return
    fillForm(result)
  } catch (error) {
    if (seq !== formDetailSeq) return
    ElMessage.error(errorMessage(error))
    formVisible.value = false
  } finally {
    if (seq === formDetailSeq) formLoading.value = false
  }
}

function handleFormClosed(): void {
  formDetailSeq += 1
  formLoading.value = false
}

async function saveForm(): Promise<void> {
  if (formSaving.value) return
  const employeeId = form.employeeId.trim()
  if (employeeId !== '' && !isPositiveId(employeeId)) {
    ElMessage.warning('所属员工ID必须为正整数')
    return
  }
  const profileCode = form.profileCode.trim()
  if (profileCode === '') {
    ElMessage.warning('方案编码不能为空')
    return
  }
  if (profileCode.length > 64) {
    ElMessage.warning('方案编码不能超过 64 个字符')
    return
  }
  const profileName = form.profileName.trim()
  if (profileName === '') {
    ElMessage.warning('方案名称不能为空')
    return
  }
  if (profileName.length > 128) {
    ElMessage.warning('方案名称不能超过 128 个字符')
    return
  }
  if (form.queryConfig.trim() === '') {
    ElMessage.warning('查询条件配置不能为空')
    return
  }
  if (!isJsonValue(form.queryConfig)) {
    ElMessage.warning('查询条件配置必须是合法且非 null 的 JSON')
    return
  }
  if (form.columnConfig.trim() !== '' && !isJsonValue(form.columnConfig)) {
    ElMessage.warning('显示列配置必须是合法且非 null 的 JSON')
    return
  }
  if (form.sortConfig.trim() !== '' && !isJsonValue(form.sortConfig)) {
    ElMessage.warning('排序配置必须是合法且非 null 的 JSON')
    return
  }
  const payload: ResourceQueryProfileUpsertPayload = {
    companyId: companyKey.value,
    employeeId: employeeId === '' ? null : employeeId,
    profileCode,
    profileName,
    queryConfig: form.queryConfig.trim(),
    columnConfig: form.columnConfig.trim() === '' ? null : form.columnConfig.trim(),
    sortConfig: form.sortConfig.trim() === '' ? null : form.sortConfig.trim(),
    isDefault: form.isDefault === 1 ? 1 : 0
  }
  formSaving.value = true
  try {
    if (formMode.value === 'edit') {
      await updateQueryProfile(editingId.value, payload)
      ElMessage.success('查询方案已更新')
    } else {
      await createQueryProfile(payload)
      ElMessage.success('查询方案已创建')
    }
    formVisible.value = false
    refreshAfterAction()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSaving.value = false
  }
}

async function handleSetDefault(row: ResourceQueryProfileVO): Promise<void> {
  if (!hasPermission(PERM.default)) {
    ElMessage.warning('当前用户没有设置默认查询方案权限')
    return
  }
  if (row.isDefault === 1) {
    ElMessage.warning('该方案已是默认方案')
    return
  }
  if (!(await confirmAction(`确认将查询方案「${row.profileName}」设为默认？同一员工下其他默认方案将被取消默认。`, '设为默认'))) return
  if (actionBusy.value) return
  actionBusy.value = true
  try {
    await setDefaultQueryProfile(row.id, companyKey.value)
    ElMessage.success('已设为默认方案')
    refreshAfterAction(row.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
    refreshAfterAction(row.id)
  } finally {
    actionBusy.value = false
  }
}

async function handleDelete(row: ResourceQueryProfileVO): Promise<void> {
  if (!hasPermission(PERM.delete)) {
    ElMessage.warning('当前用户没有删除查询方案权限')
    return
  }
  if (!(await confirmAction(`确认删除查询方案「${row.profileName}」（${row.profileCode}）？删除后不可恢复。`, '删除查询方案'))) return
  if (actionBusy.value) return
  actionBusy.value = true
  try {
    await deleteQueryProfile(row.id, companyKey.value)
    ElMessage.success('查询方案已删除')
    if (detailId.value === row.id) {
      detailVisible.value = false
    }
    refreshAfterAction()
  } catch (error) {
    ElMessage.error(errorMessage(error))
    refreshAfterAction(row.id)
  } finally {
    actionBusy.value = false
  }
}

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  formVisible.value = false
  detailVisible.value = false
  formDetailSeq += 1
  detailRequestSeq += 1
  formLoading.value = false
  detailLoading.value = false
  detail.value = null
  query.pageNum = 1
  rows.value = []
  total.value = 0
  void getList()
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="qp-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="info"
      :closable="false"
      show-icon
      class="qp-page__alert"
      title="当前未解析到公司上下文，无法加载查询方案数据，请先选择公司。"
    />

    <el-card shadow="never" class="qp-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="所属员工ID">
          <el-input
            v-model="query.employeeId"
            clearable
            maxlength="19"
            placeholder="精确匹配员工ID"
            style="width: 160px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="是否默认">
          <el-select v-model="query.isDefault" clearable placeholder="全部" style="width: 120px">
            <el-option label="否" :value="0" />
            <el-option label="是" :value="1" />
          </el-select>
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="80"
            placeholder="方案编码 / 名称"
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
        <div class="qp-page__toolbar">
          <span class="qp-page__title">查询配置</span>
          <div class="qp-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增方案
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
        empty-text="暂无查询方案"
      >
        <el-table-column label="方案编码" prop="profileCode" min-width="140" show-overflow-tooltip />
        <el-table-column label="方案名称" prop="profileName" min-width="160" show-overflow-tooltip />
        <el-table-column label="所属员工" width="110">
          <template #default="{ row }">
            {{ textOrDash(row.employeeId) }}
          </template>
        </el-table-column>
        <el-table-column label="是否默认" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="queryProfileDefaultTagType(row.isDefault)" size="small">
              {{ queryProfileDefaultLabel(row.isDefault) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="查询条件配置" min-width="220" show-overflow-tooltip>
          <template #default="{ row }">
            {{ textOrDash(row.queryConfig) }}
          </template>
        </el-table-column>
        <el-table-column label="显示列配置" min-width="160" show-overflow-tooltip>
          <template #default="{ row }">
            {{ textOrDash(row.columnConfig) }}
          </template>
        </el-table-column>
        <el-table-column label="排序配置" min-width="140" show-overflow-tooltip>
          <template #default="{ row }">
            {{ textOrDash(row.sortConfig) }}
          </template>
        </el-table-column>
        <el-table-column label="更新时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.updatedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="240" fixed="right">
          <template #default="{ row }">
            <el-button
              v-if="hasPermission(PERM.query)"
              link
              type="primary"
              size="small"
              @click="openDetail(row)"
            >
              详情
            </el-button>
            <el-button
              v-if="hasPermission(PERM.edit)"
              link
              type="primary"
              size="small"
              :disabled="actionBusy"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.default) && row.isDefault !== 1"
              link
              type="success"
              size="small"
              :disabled="actionBusy"
              @click="handleSetDefault(row)"
            >
              设为默认
            </el-button>
            <el-button
              v-if="hasPermission(PERM.delete)"
              link
              type="danger"
              size="small"
              :disabled="actionBusy"
              @click="handleDelete(row)"
            >
              删除
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="qp-page__pagination">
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
      :title="formMode === 'edit' ? '编辑查询方案' : '新增查询方案'"
      width="760px"
      top="5vh"
      :close-on-click-modal="false"
      @closed="handleFormClosed"
    >
      <el-form :model="form" label-width="120px" v-loading="formLoading">
        <el-form-item label="所属员工ID">
          <el-input
            v-model="form.employeeId"
            maxlength="19"
            :placeholder="formMode === 'create' ? '选填，留空默认当前操作人' : '选填，留空保持原所属员工'"
          />
        </el-form-item>
        <el-form-item label="方案编码" required>
          <el-input v-model="form.profileCode" maxlength="64" show-word-limit placeholder="必填，同员工下唯一" />
        </el-form-item>
        <el-form-item label="方案名称" required>
          <el-input v-model="form.profileName" maxlength="128" show-word-limit placeholder="必填" />
        </el-form-item>
        <el-form-item label="查询条件配置" required>
          <el-input
            v-model="form.queryConfig"
            type="textarea"
            :rows="4"
            placeholder="必填，合法且非 null 的 JSON，如 {}"
          />
        </el-form-item>
        <el-form-item label="显示列配置">
          <el-input
            v-model="form.columnConfig"
            type="textarea"
            :rows="3"
            placeholder="选填，合法且非 null 的 JSON"
          />
        </el-form-item>
        <el-form-item label="排序配置">
          <el-input
            v-model="form.sortConfig"
            type="textarea"
            :rows="3"
            placeholder="选填，合法且非 null 的 JSON"
          />
        </el-form-item>
        <el-form-item label="是否默认" required>
          <el-radio-group v-model="form.isDefault">
            <el-radio
              v-for="item in QUERY_PROFILE_DEFAULT_OPTIONS"
              :key="item.value"
              :value="item.value"
            >
              {{ item.label }}
            </el-radio>
          </el-radio-group>
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="qp-page__footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="formSaving" @click="saveForm">
            {{ formMode === 'edit' ? '保存修改' : '新增方案' }}
          </el-button>
        </div>
      </template>
    </el-dialog>

    <el-drawer v-model="detailVisible" title="查询方案详情" size="760px" @closed="handleDetailClosed">
      <div v-loading="detailLoading" class="qp-page__detail">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="方案编码">{{ textOrDash(detail.profileCode) }}</el-descriptions-item>
          <el-descriptions-item label="方案名称">{{ textOrDash(detail.profileName) }}</el-descriptions-item>
          <el-descriptions-item label="所属员工ID">{{ textOrDash(detail.employeeId) }}</el-descriptions-item>
          <el-descriptions-item label="是否默认">
            <el-tag :type="queryProfileDefaultTagType(detail.isDefault)" size="small">
              {{ queryProfileDefaultLabel(detail.isDefault) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="公司ID">{{ textOrDash(detail.companyId) }}</el-descriptions-item>
          <el-descriptions-item label="方案ID">{{ textOrDash(detail.id) }}</el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
          <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
        </el-descriptions>

        <template v-if="detail">
          <div class="qp-page__detail-title">查询条件配置</div>
          <pre class="qp-page__json">{{ textOrDash(detail.queryConfig) }}</pre>
          <div class="qp-page__detail-title">显示列配置</div>
          <pre class="qp-page__json">{{ textOrDash(detail.columnConfig) }}</pre>
          <div class="qp-page__detail-title">排序配置</div>
          <pre class="qp-page__json">{{ textOrDash(detail.sortConfig) }}</pre>
        </template>
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.qp-page__alert {
  margin-bottom: 12px;
}

.qp-page__filter {
  margin-bottom: 12px;
}

.qp-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.qp-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.qp-page__title {
  font-size: 15px;
  font-weight: 600;
}

.qp-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.qp-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.qp-page__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.qp-page__detail-title {
  margin: 16px 0 8px;
  font-size: 14px;
  font-weight: 600;
}

.qp-page__json {
  margin: 0;
  padding: 10px 12px;
  max-height: 260px;
  overflow: auto;
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-all;
  background-color: var(--el-fill-color-light);
  border-radius: 4px;
}
</style>
