<script setup name="GadReportQueryProfile" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  changeReportQueryProfileStatus,
  createReportQueryProfile,
  getReportQueryProfile,
  listReportQueryProfiles,
  setDefaultReportQueryProfile,
  updateReportQueryProfile
} from '@/api/gad/report/run-query-profile'
import {
  REPORT_QUERY_PROFILE_STATUS_OPTIONS,
  REPORT_QUERY_PROFILE_VISIBILITY_OPTIONS,
  allowedQueryProfileTargets,
  queryProfileDefaultLabel,
  queryProfileStatusLabel,
  queryProfileStatusTagType,
  queryProfileVisibilityLabel,
  type ReportQueryProfileStatus,
  type ReportQueryProfileVO,
  type ReportQueryProfileVisibility
} from '@/types/gad/report/run-query-profile'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'
import useUserStore from '@/store/modules/user'

/** GAD-11 报表中心 - 用户查询方案页面（菜单组件 gad/report/run/query-profile/index）。 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)
const userStore = useUserStore()

const PERM = {
  list: 'gad:report:query-profile:list',
  query: 'gad:report:query-profile:query',
  add: 'gad:report:query-profile:add',
  edit: 'gad:report:query-profile:edit',
  default: 'gad:report:query-profile:default',
  status: 'gad:report:query-profile:status'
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

function isValidNumericId(value: string): boolean {
  return /^\d+$/.test(value) && value !== '0'
}

function numericIdValidator(label: string, required: boolean) {
  return (
    _rule: unknown,
    value: string | undefined,
    callback: (error?: string | Error) => void
  ): void => {
    const text = (value ?? '').trim()
    if (text === '') {
      if (required) {
        callback(new Error(`请填写${label}`))
        return
      }
      callback()
      return
    }
    if (!isValidNumericId(text)) {
      callback(new Error(`${label}必须为大于 0 的数字ID`))
      return
    }
    callback()
  }
}

function jsonValidator(label: string, maxLen = 20000) {
  return (
    _rule: unknown,
    value: string | undefined,
    callback: (error?: string | Error) => void
  ): void => {
    const text = (value ?? '').trim()
    if (text === '') {
      callback()
      return
    }
    if (text.length > maxLen) {
      callback(new Error(`${label}不能超过 ${maxLen} 个字符`))
      return
    }
    try {
      const parsed: unknown = JSON.parse(text)
      if (parsed === null) {
        callback(new Error(`${label}不能为 null`))
        return
      }
    } catch {
      callback(new Error(`${label}必须为合法 JSON`))
      return
    }
    callback()
  }
}

function prettyJson(value?: string | null): string {
  if (value === null || value === undefined || value.trim() === '') return '—'
  try {
    return JSON.stringify(JSON.parse(value), null, 2)
  } catch {
    return value
  }
}

function isOwner(row: ReportQueryProfileVO | null | undefined): boolean {
  if (!row || row.userId === null || row.userId === undefined) return false
  const currentId = userStore.id
  if (currentId === null || currentId === undefined || String(currentId) === '') return false
  return String(row.userId) === String(currentId)
}

function canSetDefault(row: ReportQueryProfileVO): boolean {
  return (
    hasPermission(PERM.default) &&
    isOwner(row) &&
    row.profileStatus === 'ACTIVE' &&
    row.isDefault !== 1
  )
}

function statusDisabledReason(row: ReportQueryProfileVO): string {
  if (row.profileStatus === 'ACTIVE' && row.isDefault === 1) {
    return '默认方案不可停用，请先将其他方案设为默认'
  }
  return ''
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<ReportQueryProfileVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  userId: '',
  reportId: '',
  profileStatus: '',
  visibility: '',
  keyword: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '') {
    rows.value = []
    total.value = 0
    loading.value = false
    return
  }
  if (!hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  for (const [label, value] of [
    ['用户ID', query.userId],
    ['报表ID', query.reportId]
  ] as Array<[string, string]>) {
    const text = value.trim()
    if (text !== '' && !isValidNumericId(text)) {
      ElMessage.warning(`${label}必须为大于 0 的数字ID`)
      return
    }
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listReportQueryProfiles({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      userId: query.userId.trim() || undefined,
      reportId: query.reportId.trim() || undefined,
      profileStatus: query.profileStatus || undefined,
      visibility: query.visibility || undefined,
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
  query.userId = ''
  query.reportId = ''
  query.profileStatus = ''
  query.visibility = ''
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
const detail = ref<ReportQueryProfileVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: ReportQueryProfileVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看查询方案详情的权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法查看查询方案详情')
    return
  }
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detail.value = null
  detailVisible.value = true
  detailLoading.value = true
  try {
    const result = await getReportQueryProfile(row.id, companyKey.value)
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

watch(detailVisible, (visible: boolean) => {
  if (!visible) {
    detailRequestSeq += 1
    detailLoading.value = false
    detail.value = null
  }
})

// ---------------------------------------------------------------- 新建 / 编辑

type FormMode = 'create' | 'edit'

interface ProfileFormModel {
  reportId: string
  profileCode: string
  profileName: string
  isDefault: number
  visibility: ReportQueryProfileVisibility
  filterConfig: string
  columnConfig: string
  sortConfig: string
  groupConfig: string
  chartConfig: string
  reason: string
}

const formVisible = ref(false)
const formMode = ref<FormMode>('create')
const formSubmitting = ref(false)
const editingRow = ref<ReportQueryProfileVO | null>(null)
const formRef = ref<FormInstance>()

const form = reactive<ProfileFormModel>({
  reportId: '',
  profileCode: '',
  profileName: '',
  isDefault: 0,
  visibility: 'PRIVATE',
  filterConfig: '',
  columnConfig: '',
  sortConfig: '',
  groupConfig: '',
  chartConfig: '',
  reason: ''
})

function resetForm(): void {
  Object.assign(form, {
    reportId: '',
    profileCode: '',
    profileName: '',
    isDefault: 0,
    visibility: 'PRIVATE',
    filterConfig: '',
    columnConfig: '',
    sortConfig: '',
    groupConfig: '',
    chartConfig: '',
    reason: ''
  })
}

const rules: FormRules = {
  reportId: [{ validator: numericIdValidator('报表ID', true), trigger: 'blur' }],
  profileCode: [
    { required: true, message: '请输入方案编码', trigger: 'blur' },
    { max: 64, message: '方案编码不能超过 64 个字符', trigger: 'blur' }
  ],
  profileName: [
    { required: true, message: '请输入方案名称', trigger: 'blur' },
    { max: 128, message: '方案名称不能超过 128 个字符', trigger: 'blur' }
  ],
  visibility: [{ required: true, message: '请选择可见范围', trigger: 'change' }],
  filterConfig: [{ validator: jsonValidator('筛选配置'), trigger: 'blur' }],
  columnConfig: [{ validator: jsonValidator('列配置'), trigger: 'blur' }],
  sortConfig: [{ validator: jsonValidator('排序配置'), trigger: 'blur' }],
  groupConfig: [{ validator: jsonValidator('分组配置'), trigger: 'blur' }],
  chartConfig: [{ validator: jsonValidator('图表配置'), trigger: 'blur' }],
  reason: [{ max: 1000, message: '操作原因不能超过 1000 个字符', trigger: 'blur' }]
}

async function openCreate(): Promise<void> {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新建查询方案的权限')
    return
  }
  formMode.value = 'create'
  editingRow.value = null
  resetForm()
  formVisible.value = true
  await nextTick()
  formRef.value?.clearValidate()
}

async function openEdit(row: ReportQueryProfileVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑查询方案的权限')
    return
  }
  if (!isOwner(row)) {
    ElMessage.warning('仅方案所有者可以编辑该查询方案')
    return
  }
  formMode.value = 'edit'
  editingRow.value = row
  Object.assign(form, {
    reportId: row.reportId ?? '',
    profileCode: row.profileCode ?? '',
    profileName: row.profileName ?? '',
    isDefault: row.isDefault ?? 0,
    visibility: (row.visibility as ReportQueryProfileVisibility | null) ?? 'PRIVATE',
    filterConfig: row.filterConfig ?? '',
    columnConfig: row.columnConfig ?? '',
    sortConfig: row.sortConfig ?? '',
    groupConfig: row.groupConfig ?? '',
    chartConfig: row.chartConfig ?? '',
    reason: ''
  })
  formVisible.value = true
  await nextTick()
  formRef.value?.clearValidate()
}

async function submitForm(): Promise<void> {
  if (formSubmitting.value) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法保存查询方案')
    return
  }
  if (!formRef.value) return
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  formSubmitting.value = true
  try {
    const payload = {
      companyId: companyKey.value,
      reportId: form.reportId.trim(),
      profileCode: form.profileCode.trim(),
      profileName: form.profileName.trim(),
      isDefault: form.isDefault,
      filterConfig: form.filterConfig.trim() || null,
      columnConfig: form.columnConfig.trim() || null,
      sortConfig: form.sortConfig.trim() || null,
      groupConfig: form.groupConfig.trim() || null,
      chartConfig: form.chartConfig.trim() || null,
      visibility: form.visibility,
      reason: form.reason.trim() || null
    }
    if (formMode.value === 'create') {
      await createReportQueryProfile(payload)
      ElMessage.success('查询方案已创建')
    } else if (editingRow.value) {
      await updateReportQueryProfile(editingRow.value.id, payload)
      ElMessage.success('查询方案已更新')
    }
    formVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 设为默认

const defaultVisible = ref(false)
const defaultRow = ref<ReportQueryProfileVO | null>(null)
const defaultSubmitting = ref(false)
const defaultReason = ref('')

function openSetDefault(row: ReportQueryProfileVO): void {
  if (!hasPermission(PERM.default)) {
    ElMessage.warning('当前用户没有设置默认方案的权限')
    return
  }
  if (!isOwner(row)) {
    ElMessage.warning('仅方案所有者可以将其设为默认方案')
    return
  }
  if (row.profileStatus !== 'ACTIVE') {
    ElMessage.warning('仅启用状态的查询方案可以设为默认方案')
    return
  }
  if (row.isDefault === 1) {
    ElMessage.warning('该查询方案已是默认方案')
    return
  }
  defaultRow.value = row
  defaultReason.value = ''
  defaultVisible.value = true
}

async function submitSetDefault(): Promise<void> {
  if (defaultSubmitting.value || !defaultRow.value) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法设置默认方案')
    return
  }
  if (defaultReason.value.trim().length > 1000) {
    ElMessage.warning('操作原因不能超过 1000 个字符')
    return
  }
  defaultSubmitting.value = true
  try {
    await setDefaultReportQueryProfile(defaultRow.value.id, companyKey.value, {
      reason: defaultReason.value.trim() || null
    })
    ElMessage.success('已设为默认查询方案')
    defaultVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    defaultSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 启用 / 停用

const statusVisible = ref(false)
const statusRow = ref<ReportQueryProfileVO | null>(null)
const statusSubmitting = ref(false)
const statusForm = reactive({
  status: '' as ReportQueryProfileStatus | '',
  reason: ''
})

const statusTargets = computed<ReportQueryProfileStatus[]>(() =>
  allowedQueryProfileTargets(statusRow.value?.profileStatus)
)

function statusOptionLabel(value: ReportQueryProfileStatus): string {
  const matched = REPORT_QUERY_PROFILE_STATUS_OPTIONS.find(
    (option: { value: ReportQueryProfileStatus; label: string }) => option.value === value
  )
  return matched ? matched.label : value
}

function openStatus(row: ReportQueryProfileVO): void {
  if (!hasPermission(PERM.status)) {
    ElMessage.warning('当前用户没有变更查询方案状态的权限')
    return
  }
  if (!isOwner(row)) {
    ElMessage.warning('仅方案所有者可以变更该查询方案状态')
    return
  }
  const reason = statusDisabledReason(row)
  if (reason !== '') {
    ElMessage.warning(reason)
    return
  }
  const targets = allowedQueryProfileTargets(row.profileStatus)
  if (targets.length === 0) {
    ElMessage.warning('当前状态不允许变更')
    return
  }
  statusRow.value = row
  statusForm.status = targets[0]
  statusForm.reason = ''
  statusVisible.value = true
}

async function submitStatus(): Promise<void> {
  if (statusSubmitting.value || !statusRow.value) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法变更查询方案状态')
    return
  }
  if (statusForm.status === '') {
    ElMessage.warning('请选择目标状态')
    return
  }
  if (statusForm.reason.trim().length > 1000) {
    ElMessage.warning('操作原因不能超过 1000 个字符')
    return
  }
  statusSubmitting.value = true
  try {
    await changeReportQueryProfileStatus(statusRow.value.id, companyKey.value, {
      status: statusForm.status,
      reason: statusForm.reason.trim() || null
    })
    ElMessage.success('查询方案状态已更新')
    statusVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    statusSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 公司上下文

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  listRequestSeq += 1
  loading.value = false
  detailRequestSeq += 1
  detailVisible.value = false
  detailLoading.value = false
  detail.value = null
  formVisible.value = false
  editingRow.value = null
  defaultVisible.value = false
  defaultRow.value = null
  statusVisible.value = false
  statusRow.value = null
  rows.value = []
  total.value = 0
  query.pageNum = 1
  if (value !== '') void getList()
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="query-profile-page app-container">

    <el-card shadow="never" class="query-profile-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="用户">
          <GadRefInput v-model="query.userId" kind="user" :company-id="companyKey" clearable placeholder="请选择用户" style="width: 110px" />
        </el-form-item>
        <el-form-item label="报表ID">
          <el-input v-model="query.reportId" placeholder="数字ID" clearable style="width: 110px" />
        </el-form-item>
        <el-form-item label="方案状态">
          <el-select v-model="query.profileStatus" placeholder="全部" clearable style="width: 120px">
            <el-option
              v-for="item in REPORT_QUERY_PROFILE_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="可见范围">
          <el-select v-model="query.visibility" placeholder="全部" clearable style="width: 120px">
            <el-option
              v-for="item in REPORT_QUERY_PROFILE_VISIBILITY_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            placeholder="方案编码/名称"
            clearable
            style="width: 170px"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" @click="handleQuery">查询</el-button>
          <el-button @click="resetQuery">重置</el-button>
          <el-button v-if="hasPermission(PERM.add)" type="primary" plain @click="openCreate">
            新建查询方案
          </el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never">
      <div class="query-profile-page__toolbar">
        <span class="query-profile-page__title">用户查询方案</span>
      </div>
      <el-table v-loading="loading" :data="rows" border empty-text="暂无查询方案">
        <el-table-column label="方案编码" prop="profileCode" min-width="150" show-overflow-tooltip />
        <el-table-column label="方案名称" prop="profileName" min-width="170" show-overflow-tooltip />
        <el-table-column label="报表ID" prop="reportId" width="100" align="center" />
        <el-table-column label="所属用户" prop="userId" width="110" align="center"><template #default="{ row }"><GadRefLabel kind="user" :value="row.userId" :company-id="companyKey" /></template></el-table-column>
        <el-table-column label="默认标记" width="100" align="center">
          <template #default="{ row }">
            <el-tag v-if="row.isDefault === 1" type="warning" size="small">
              {{ queryProfileDefaultLabel(row.isDefault) }}
            </el-tag>
            <span v-else>{{ queryProfileDefaultLabel(row.isDefault) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="可见范围" width="100" align="center">
          <template #default="{ row }">{{ queryProfileVisibilityLabel(row.visibility) }}</template>
        </el-table-column>
        <el-table-column label="方案状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="queryProfileStatusTagType(row.profileStatus)" size="small">
              {{ queryProfileStatusLabel(row.profileStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="165" align="center">
          <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column label="更新时间" width="165" align="center">
          <template #default="{ row }">{{ formatDateTime(row.updatedAt) }}</template>
        </el-table-column>
        <el-table-column
          v-if="
            hasPermission(PERM.query) ||
            hasPermission(PERM.edit) ||
            hasPermission(PERM.default) ||
            hasPermission(PERM.status)
          "
          label="操作"
          width="230"
          fixed="right"
          align="center"
        >
          <template #default="{ row }">
            <el-button v-if="hasPermission(PERM.query)" link type="primary" @click="openDetail(row)">
              详情
            </el-button>
            <el-button
              v-if="hasPermission(PERM.edit) && isOwner(row)"
              link
              type="primary"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="canSetDefault(row)"
              link
              type="warning"
              @click="openSetDefault(row)"
            >
              设为默认
            </el-button>
            <el-button
              v-if="hasPermission(PERM.status) && isOwner(row) && row.profileStatus !== null"
              link
              :type="row.profileStatus === 'ACTIVE' ? 'danger' : 'success'"
              :disabled="row.profileStatus === 'ACTIVE' && row.isDefault === 1"
              :title="statusDisabledReason(row)"
              @click="openStatus(row)"
            >
              {{ row.profileStatus === 'ACTIVE' ? '停用' : '启用' }}
            </el-button>
          </template>
        </el-table-column>
      </el-table>
      <div class="query-profile-page__pagination">
        <el-pagination
          :current-page="query.pageNum"
          :page-size="query.pageSize"
          :page-sizes="[10, 20, 50, 100]"
          :total="total"
          layout="total, sizes, prev, pager, next, jumper"
          @size-change="handleSizeChange"
          @current-change="handlePageChange"
        />
      </div>
    </el-card>

    <el-drawer
      v-model="formVisible"
      :title="formMode === 'create' ? '新建查询方案' : '编辑查询方案'"
      size="660px"
      append-to-body
    >
      <div class="query-profile-page__form">
        <el-form ref="formRef" :model="form" :rules="rules" label-width="110px">
          <el-form-item label="报表ID" prop="reportId">
            <el-input v-model="form.reportId" maxlength="19" placeholder="数字ID" style="width: 240px" />
          </el-form-item>
          <el-form-item label="方案编码" prop="profileCode">
            <el-input
              v-model="form.profileCode"
              maxlength="64"
              :disabled="formMode === 'edit'"
              placeholder="创建后不可修改"
              style="width: 280px"
            />
          </el-form-item>
          <el-form-item label="方案名称" prop="profileName">
            <el-input v-model="form.profileName" maxlength="128" placeholder="请输入方案名称" />
          </el-form-item>
          <el-form-item label="设为默认" prop="isDefault">
            <el-switch
              v-model="form.isDefault"
              :active-value="1"
              :inactive-value="0"
              active-text="是"
              inactive-text="否"
            />
          </el-form-item>
          <el-form-item label="可见范围" prop="visibility">
            <el-select v-model="form.visibility" style="width: 180px">
              <el-option
                v-for="item in REPORT_QUERY_PROFILE_VISIBILITY_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="筛选配置" prop="filterConfig">
            <el-input
              v-model="form.filterConfig"
              type="textarea"
              :rows="2"
              placeholder="选填，合法 JSON"
            />
          </el-form-item>
          <el-form-item label="列配置" prop="columnConfig">
            <el-input
              v-model="form.columnConfig"
              type="textarea"
              :rows="2"
              placeholder="选填，合法 JSON"
            />
          </el-form-item>
          <el-form-item label="排序配置" prop="sortConfig">
            <el-input
              v-model="form.sortConfig"
              type="textarea"
              :rows="2"
              placeholder="选填，合法 JSON"
            />
          </el-form-item>
          <el-form-item label="分组配置" prop="groupConfig">
            <el-input
              v-model="form.groupConfig"
              type="textarea"
              :rows="2"
              placeholder="选填，合法 JSON"
            />
          </el-form-item>
          <el-form-item label="图表配置" prop="chartConfig">
            <el-input
              v-model="form.chartConfig"
              type="textarea"
              :rows="2"
              placeholder="选填，合法 JSON"
            />
          </el-form-item>
          <el-form-item label="操作原因" prop="reason">
            <el-input
              v-model="form.reason"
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
        <div class="query-profile-page__footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="formSubmitting" @click="submitForm">
            {{ formMode === 'create' ? '创 建' : '保 存' }}
          </el-button>
        </div>
      </template>
    </el-drawer>

    <el-drawer v-model="detailVisible" title="查询方案详情" size="720px" append-to-body>
      <div v-loading="detailLoading">
        <template v-if="detail">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="方案编码">{{ detail.profileCode || '—' }}</el-descriptions-item>
            <el-descriptions-item label="方案名称">{{ detail.profileName || '—' }}</el-descriptions-item>
            <el-descriptions-item label="报表ID">{{ detail.reportId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="所属用户"><GadRefLabel kind="user" :value="detail.userId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="默认标记">
              {{ queryProfileDefaultLabel(detail.isDefault) }}
            </el-descriptions-item>
            <el-descriptions-item label="可见范围">
              {{ queryProfileVisibilityLabel(detail.visibility) }}
            </el-descriptions-item>
            <el-descriptions-item label="方案状态">
              <el-tag :type="queryProfileStatusTagType(detail.profileStatus)" size="small">
                {{ queryProfileStatusLabel(detail.profileStatus) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="创建时间">
              {{ formatDateTime(detail.createdAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="更新时间">
              {{ formatDateTime(detail.updatedAt) }}
            </el-descriptions-item>
          </el-descriptions>
          <div class="query-profile-page__section">
            <div class="query-profile-page__section-title">筛选配置</div>
            <pre class="query-profile-page__json">{{ prettyJson(detail.filterConfig) }}</pre>
          </div>
          <div class="query-profile-page__section">
            <div class="query-profile-page__section-title">列配置</div>
            <pre class="query-profile-page__json">{{ prettyJson(detail.columnConfig) }}</pre>
          </div>
          <div class="query-profile-page__section">
            <div class="query-profile-page__section-title">排序配置</div>
            <pre class="query-profile-page__json">{{ prettyJson(detail.sortConfig) }}</pre>
          </div>
          <div class="query-profile-page__section">
            <div class="query-profile-page__section-title">分组配置</div>
            <pre class="query-profile-page__json">{{ prettyJson(detail.groupConfig) }}</pre>
          </div>
          <div class="query-profile-page__section">
            <div class="query-profile-page__section-title">图表配置</div>
            <pre class="query-profile-page__json">{{ prettyJson(detail.chartConfig) }}</pre>
          </div>
        </template>
        <el-empty v-else-if="!detailLoading" description="暂无详情" />
      </div>
    </el-drawer>

    <el-dialog
      v-model="defaultVisible"
      title="设为默认查询方案"
      width="500px"
      append-to-body
      :close-on-click-modal="false"
    >
      <p class="query-profile-page__tip">
        方案名称：{{ defaultRow?.profileName || '—' }}。设为默认后将替换当前默认方案，仅对本人生效。
      </p>
      <el-form label-width="90px" @submit.prevent>
        <el-form-item label="操作原因">
          <el-input
            v-model="defaultReason"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="选填"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="defaultVisible = false">取 消</el-button>
        <el-button type="primary" :loading="defaultSubmitting" @click="submitSetDefault">
          确认设为默认
        </el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="statusVisible"
      title="变更查询方案状态"
      width="500px"
      append-to-body
      :close-on-click-modal="false"
    >
      <p class="query-profile-page__tip">
        方案名称：{{ statusRow?.profileName || '—' }}。当前状态：{{
          queryProfileStatusLabel(statusRow?.profileStatus)
        }}。
      </p>
      <el-form label-width="90px" @submit.prevent>
        <el-form-item label="目标状态" required>
          <el-select v-model="statusForm.status" placeholder="请选择" style="width: 180px">
            <el-option
              v-for="item in statusTargets"
              :key="item"
              :label="statusOptionLabel(item)"
              :value="item"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="操作原因">
          <el-input
            v-model="statusForm.reason"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="选填"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="statusVisible = false">取 消</el-button>
        <el-button type="primary" :loading="statusSubmitting" @click="submitStatus">
          确认变更
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.query-profile-page__alert {
  margin-bottom: 12px;
}

.query-profile-page__filter {
  margin-bottom: 12px;
}

.query-profile-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.query-profile-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.query-profile-page__title {
  font-size: 15px;
  font-weight: 600;
}

.query-profile-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.query-profile-page__form {
  padding: 0 12px;
}

.query-profile-page__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.query-profile-page__tip {
  margin: 0 0 12px;
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.query-profile-page__section {
  margin-top: 12px;
}

.query-profile-page__section-title {
  margin-bottom: 4px;
  font-size: 13px;
  font-weight: 600;
}

.query-profile-page__json {
  margin: 0;
  padding: 8px 10px;
  max-height: 180px;
  overflow: auto;
  font-size: 12px;
  line-height: 1.5;
  background: var(--el-fill-color-light);
  border-radius: 4px;
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
