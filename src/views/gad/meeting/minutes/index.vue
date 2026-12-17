<script setup name="GadMeetingMinutes" lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormItemRule, type FormRules } from 'element-plus'

import {
  archiveMeetingMinutes,
  confirmMeetingMinutes,
  createMeetingMinutes,
  getMeetingMinutes,
  listMeetingMinutes,
  listMeetingMinutesVersions,
  publishMeetingMinutes,
  updateMeetingMinutes
} from '@/api/gad/meeting/minutes'
import {
  MEETING_MINUTES_STATUS_OPTIONS,
  MINUTES_CHANGE_REASON_MAX_LEN,
  MINUTES_CONTENT_MAX_LEN,
  MINUTES_REASON_MAX_LEN,
  MINUTES_TITLE_MAX_LEN,
  canArchiveMinutes,
  canConfirmMinutes,
  canPublishMinutes,
  isMinutesEditable,
  meetingMinutesStatusLabel,
  meetingMinutesStatusTagType,
  type MeetingMinutesVersionVO,
  type MeetingMinutesVO
} from '@/types/gad/meeting/minutes'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-04 会议管理 - 会议纪要页（菜单组件 gad/meeting/minutes/index）。
 *
 * - 分页查询、详情、版本历史、新增、修订、确认、发布、归档全端点覆盖；
 * - 状态机：DRAFT →(confirm，确认人不得为记录人) CONFIRMED →(publish) PUBLISHED →(archive) ARCHIVED；
 * - 每次修订版本号 +1 并追加版本快照，修订后回到 DRAFT 清空确认/发布信息，ARCHIVED 为终态不可编辑；
 * - 纪要编号由后端自动发号，页面不提供手工输入。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:meeting:minutes:list',
  query: 'gad:meeting:minutes:query',
  add: 'gad:meeting:minutes:add',
  edit: 'gad:meeting:minutes:edit',
  confirm: 'gad:meeting:minutes:confirm',
  publish: 'gad:meeting:minutes:publish',
  archive: 'gad:meeting:minutes:archive',
  version: 'gad:meeting:minutes:version'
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

function toDateTimeValue(value?: string | null): string {
  if (!value) return ''
  const text = value.trim()
  if (text === '') return ''
  return text.replace('T', ' ').slice(0, 19)
}

function isPositiveId(value: string): boolean {
  return /^[1-9]\d*$/.test(value.trim())
}

function positiveIdRule(label: string, required: boolean): FormItemRule {
  return {
    validator: (_rule: unknown, value: unknown, callback: (error?: string | Error) => void): void => {
      const text = value === null || value === undefined ? '' : String(value).trim()
      if (text === '') {
        if (required) {
          callback(new Error(`请输入${label}`))
        } else {
          callback()
        }
        return
      }
      if (!/^[1-9]\d*$/.test(text)) {
        callback(new Error(`${label}必须为正整数`))
        return
      }
      callback()
    },
    trigger: 'blur'
  }
}

function requiredTrimmedRule(message: string): FormItemRule {
  return {
    validator: (_rule: unknown, value: unknown, callback: (error?: string | Error) => void): void => {
      const text = value === null || value === undefined ? '' : String(value).trim()
      if (text === '') {
        callback(new Error(message))
        return
      }
      callback()
    },
    trigger: 'blur'
  }
}

// ---------------------------------------------------------------- 列表查询

const loading = ref(false)
const rows = ref<MeetingMinutesVO[]>([])
const total = ref(0)

const query = reactive({
  meetingId: '',
  status: '',
  recorderId: '',
  keyword: '',
  pageNum: 1,
  pageSize: 10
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
  const meetingId = query.meetingId.trim()
  const recorderId = query.recorderId.trim()
  if (meetingId !== '' && !isPositiveId(meetingId)) {
    ElMessage.warning('会议ID必须为正整数')
    return
  }
  if (recorderId !== '' && !isPositiveId(recorderId)) {
    ElMessage.warning('记录人ID必须为正整数')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listMeetingMinutes({
      companyId: companyKey.value,
      meetingId: meetingId || undefined,
      status: query.status || undefined,
      recorderId: recorderId || undefined,
      keyword: query.keyword.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    })
    if (seq !== listRequestSeq) return
    rows.value = result.rows
    total.value = result.total
    if (result.rows.length === 0 && result.total > 0 && query.pageNum > 1) {
      query.pageNum = Math.max(1, Math.ceil(result.total / query.pageSize))
      void getList()
    }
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
  query.meetingId = ''
  query.status = ''
  query.recorderId = ''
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

// ---------------------------------------------------------------- 详情抽屉

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<MeetingMinutesVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: MeetingMinutesVO): Promise<void> {
  if (companyKey.value === '') return
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('缺少会议纪要查看权限')
    return
  }
  detailVisible.value = true
  detail.value = row
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getMeetingMinutes(row.id, companyKey.value)
    if (seq !== detailRequestSeq) return
    detail.value = result
  } catch (error) {
    if (seq !== detailRequestSeq) return
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

function handleDetailVisibleChange(value: boolean): void {
  detailVisible.value = value
  if (!value) {
    detailRequestSeq += 1
    detailLoading.value = false
    detail.value = null
  }
}

// ---------------------------------------------------------------- 版本历史抽屉

const versionVisible = ref(false)
const versionLoading = ref(false)
const versionMinutesId = ref('')
const versionMinutesInfo = ref<MeetingMinutesVO | null>(null)
const versionNoFilter = ref('')
const versions = ref<MeetingMinutesVersionVO[]>([])
let versionRequestSeq = 0

async function loadVersions(): Promise<void> {
  if (companyKey.value === '') return
  if (versionMinutesId.value === '') return
  const filterText = versionNoFilter.value.trim()
  if (filterText !== '' && !isPositiveId(filterText)) {
    ElMessage.warning('版本号必须为正整数')
    return
  }
  const seq = versionRequestSeq + 1
  versionRequestSeq = seq
  versionLoading.value = true
  try {
    const result = await listMeetingMinutesVersions(
      versionMinutesId.value,
      companyKey.value,
      filterText === '' ? undefined : Number(filterText)
    )
    if (seq !== versionRequestSeq) return
    versions.value = result
  } catch (error) {
    if (seq !== versionRequestSeq) return
    versions.value = []
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === versionRequestSeq) versionLoading.value = false
  }
}

function openVersions(row: MeetingMinutesVO): void {
  if (companyKey.value === '') return
  if (!hasPermission(PERM.version)) {
    ElMessage.warning('缺少会议纪要版本历史查看权限')
    return
  }
  versionMinutesId.value = row.id
  versionMinutesInfo.value = row
  versionNoFilter.value = ''
  versions.value = []
  versionVisible.value = true
  void loadVersions()
}

function handleVersionVisibleChange(value: boolean): void {
  versionVisible.value = value
  if (!value) {
    versionRequestSeq += 1
    versionLoading.value = false
    versionMinutesId.value = ''
    versionMinutesInfo.value = null
    versionNoFilter.value = ''
    versions.value = []
  }
}

function handleVersionFilter(): void {
  void loadVersions()
}

function resetVersionFilter(): void {
  versionNoFilter.value = ''
  void loadVersions()
}

// ---------------------------------------------------------------- 新增 / 修订

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const editingId = ref('')
const formSubmitting = ref(false)
const formRef = ref<FormInstance>()

interface MinutesFormModel {
  meetingId: string
  minutesTitle: string
  minutesContent: string
  recorderId: string
  recordedAt: string
  changeReason: string
}

const form = reactive<MinutesFormModel>({
  meetingId: '',
  minutesTitle: '',
  minutesContent: '',
  recorderId: '',
  recordedAt: '',
  changeReason: ''
})

const isEdit = computed(() => formMode.value === 'edit')

const formRules: FormRules = {
  meetingId: [positiveIdRule('会议ID', true)],
  minutesTitle: [
    requiredTrimmedRule('请输入纪要标题'),
    { max: MINUTES_TITLE_MAX_LEN, message: `纪要标题不能超过 ${MINUTES_TITLE_MAX_LEN} 个字符`, trigger: 'blur' }
  ],
  minutesContent: [
    { max: MINUTES_CONTENT_MAX_LEN, message: `纪要正文不能超过 ${MINUTES_CONTENT_MAX_LEN} 个字符`, trigger: 'blur' }
  ],
  recorderId: [positiveIdRule('记录人ID', false)],
  changeReason: [
    { max: MINUTES_CHANGE_REASON_MAX_LEN, message: `修改原因不能超过 ${MINUTES_CHANGE_REASON_MAX_LEN} 个字符`, trigger: 'blur' }
  ]
}

function resetForm(): void {
  Object.assign(form, {
    meetingId: '',
    minutesTitle: '',
    minutesContent: '',
    recorderId: '',
    recordedAt: '',
    changeReason: ''
  })
}

function openCreateForm(): void {
  if (companyKey.value === '') return
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('缺少会议纪要新增权限')
    return
  }
  resetForm()
  formMode.value = 'create'
  editingId.value = ''
  formVisible.value = true
  formRef.value?.clearValidate()
}

function openEditForm(row: MeetingMinutesVO): void {
  if (companyKey.value === '') return
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('缺少会议纪要编辑权限')
    return
  }
  if (!isMinutesEditable(row.status)) {
    ElMessage.warning('仅草稿、已确认或已发布状态的会议纪要允许修订')
    return
  }
  Object.assign(form, {
    meetingId: row.meetingId ?? '',
    minutesTitle: row.minutesTitle ?? '',
    minutesContent: row.minutesContent ?? '',
    recorderId: row.recorderId ?? '',
    recordedAt: toDateTimeValue(row.recordedAt),
    changeReason: ''
  })
  formMode.value = 'edit'
  editingId.value = row.id
  formVisible.value = true
  formRef.value?.clearValidate()
}

function handleFormVisibleChange(value: boolean): void {
  formVisible.value = value
  if (!value) {
    editingId.value = ''
    formRef.value?.clearValidate()
  }
}

async function submitForm(): Promise<void> {
  if (companyKey.value === '') return
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return
  formSubmitting.value = true
  try {
    if (isEdit.value) {
      if (editingId.value === '') {
        throw new Error('缺少待修订的会议纪要ID')
      }
      await updateMeetingMinutes(editingId.value, {
        companyId: companyKey.value,
        meetingId: form.meetingId.trim(),
        minutesTitle: form.minutesTitle,
        minutesContent: form.minutesContent,
        recorderId: form.recorderId.trim() || undefined,
        recordedAt: form.recordedAt.trim() || undefined,
        changeReason: form.changeReason.trim() || undefined
      })
      ElMessage.success('会议纪要已修订，版本号已递增并回到草稿状态')
    } else {
      await createMeetingMinutes({
        companyId: companyKey.value,
        meetingId: form.meetingId.trim(),
        minutesTitle: form.minutesTitle,
        minutesContent: form.minutesContent,
        recorderId: form.recorderId.trim() || undefined,
        recordedAt: form.recordedAt.trim() || undefined,
        changeReason: form.changeReason.trim() || undefined
      })
      ElMessage.success('会议纪要已新增')
    }
    formVisible.value = false
    await getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 动作（确认 / 发布 / 归档）

type MinutesActionType = 'confirm' | 'publish' | 'archive'

const actionVisible = ref(false)
const actionType = ref<MinutesActionType>('confirm')
const actionRow = ref<MeetingMinutesVO | null>(null)
const actionSubmitting = ref(false)
const actionRef = ref<FormInstance>()

const actionForm = reactive({
  reason: ''
})

const actionTitle = computed(() => {
  if (actionType.value === 'confirm') return '确认会议纪要'
  if (actionType.value === 'publish') return '发布会议纪要'
  return '归档会议纪要'
})

const actionAlert = computed(() => {
  if (actionType.value === 'confirm') {
    return '仅草稿（DRAFT）状态可确认；确认人不得为纪要记录人。'
  }
  if (actionType.value === 'publish') {
    return '仅已确认（CONFIRMED）状态可发布。'
  }
  return '仅已发布（PUBLISHED）状态可归档；归档后为终态，不可再修订或流转。'
})

const actionRules: FormRules = {
  reason: [
    { max: MINUTES_REASON_MAX_LEN, message: `说明不能超过 ${MINUTES_REASON_MAX_LEN} 个字符`, trigger: 'blur' }
  ]
}

function openAction(row: MeetingMinutesVO, type: MinutesActionType): void {
  if (companyKey.value === '') return
  if (type === 'confirm' && !hasPermission(PERM.confirm)) {
    ElMessage.warning('缺少会议纪要确认权限')
    return
  }
  if (type === 'publish' && !hasPermission(PERM.publish)) {
    ElMessage.warning('缺少会议纪要发布权限')
    return
  }
  if (type === 'archive' && !hasPermission(PERM.archive)) {
    ElMessage.warning('缺少会议纪要归档权限')
    return
  }
  actionRow.value = row
  actionType.value = type
  actionForm.reason = ''
  actionVisible.value = true
  actionRef.value?.clearValidate()
}

function handleActionVisibleChange(value: boolean): void {
  actionVisible.value = value
  if (!value) {
    actionRow.value = null
    actionRef.value?.clearValidate()
  }
}

async function submitAction(): Promise<void> {
  if (companyKey.value === '') return
  if (!actionRow.value) return
  const valid = await actionRef.value?.validate().catch(() => false)
  if (!valid) return
  actionSubmitting.value = true
  try {
    const id = actionRow.value.id
    const payload = { companyId: companyKey.value, reason: actionForm.reason.trim() || undefined }
    if (actionType.value === 'confirm') {
      await confirmMeetingMinutes(id, payload)
      ElMessage.success('会议纪要已确认')
    } else if (actionType.value === 'publish') {
      await publishMeetingMinutes(id, payload)
      ElMessage.success('会议纪要已发布')
    } else {
      await archiveMeetingMinutes(id, payload)
      ElMessage.success('会议纪要已归档')
    }
    actionVisible.value = false
    await getList()
    if (detailVisible.value && detail.value && detail.value.id === id) {
      await refreshDetail(id)
    }
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actionSubmitting.value = false
  }
}

async function refreshDetail(id: string): Promise<void> {
  if (companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getMeetingMinutes(id, companyKey.value)
    if (seq !== detailRequestSeq) return
    detail.value = result
  } catch (error) {
    if (seq !== detailRequestSeq) return
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

const canShowActionColumn = computed(() => {
  return (
    hasPermission(PERM.query) ||
    hasPermission(PERM.edit) ||
    hasPermission(PERM.confirm) ||
    hasPermission(PERM.publish) ||
    hasPermission(PERM.archive) ||
    hasPermission(PERM.version)
  )
})

function handleRowEdit(row: MeetingMinutesVO): void {
  openEditForm(row)
}

function handleRowConfirm(row: MeetingMinutesVO): void {
  openAction(row, 'confirm')
}

function handleRowPublish(row: MeetingMinutesVO): void {
  openAction(row, 'publish')
}

function handleRowArchive(row: MeetingMinutesVO): void {
  openAction(row, 'archive')
}

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  detailVisible.value = false
  detail.value = null
  detailRequestSeq += 1
  detailLoading.value = false
  versionVisible.value = false
  versionRequestSeq += 1
  versionLoading.value = false
  versionMinutesId.value = ''
  versionMinutesInfo.value = null
  versions.value = []
  formVisible.value = false
  editingId.value = ''
  actionVisible.value = false
  actionRow.value = null
  listRequestSeq += 1
  loading.value = false
  rows.value = []
  total.value = 0
  query.pageNum = 1
  if (value === '') return
  void getList()
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="meeting-minutes-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="meeting-minutes-page__alert"
      title="缺少公司上下文：会议纪要按公司隔离，请从公司范围进入页面，或通过路由参数指定 companyId。"
    />

    <el-card shadow="never" class="meeting-minutes-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="会议ID">
          <el-input
            v-model="query.meetingId"
            clearable
            maxlength="19"
            placeholder="会议ID"
            style="width: 180px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.status" clearable placeholder="全部" style="width: 190px">
            <el-option
              v-for="item in MEETING_MINUTES_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="记录人ID">
          <el-input
            v-model="query.recorderId"
            clearable
            maxlength="19"
            placeholder="记录人ID"
            style="width: 180px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="100"
            placeholder="纪要编号/纪要标题"
            style="width: 200px"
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
        <div class="meeting-minutes-page__toolbar">
          <span class="meeting-minutes-page__title">会议纪要</span>
          <div>
            <el-button
              v-if="hasPermission(PERM.add)"
              type="primary"
              :disabled="companyKey === ''"
              @click="openCreateForm"
            >
              新增纪要
            </el-button>
            <el-button :loading="loading" @click="getList">刷新</el-button>
          </div>
        </div>
      </template>

      <el-table v-loading="loading" :data="rows" border stripe row-key="id" empty-text="暂无会议纪要">
        <el-table-column label="纪要编号" prop="minutesNo" min-width="150" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.minutesNo || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="会议ID" prop="meetingId" min-width="110" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.meetingId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="纪要标题" prop="minutesTitle" min-width="220" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.minutesTitle || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="版本号" width="90" align="center">
          <template #default="{ row }">
            {{ row.versionNo ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="110" align="center">
          <template #default="{ row }">
            <el-tag :type="meetingMinutesStatusTagType(row.status)" size="small">
              {{ meetingMinutesStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="记录人ID" prop="recorderId" min-width="110" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.recorderId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="记录时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.recordedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="确认人ID" prop="confirmedBy" min-width="110" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.confirmedBy || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="确认时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.confirmedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="发布时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.publishedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="更新时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.updatedAt) }}
          </template>
        </el-table-column>
        <el-table-column v-if="canShowActionColumn" label="操作" width="340" fixed="right">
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
              v-if="hasPermission(PERM.edit) && isMinutesEditable(row.status)"
              link
              type="primary"
              size="small"
              @click="handleRowEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.confirm) && canConfirmMinutes(row.status)"
              link
              type="warning"
              size="small"
              @click="handleRowConfirm(row)"
            >
              确认
            </el-button>
            <el-button
              v-if="hasPermission(PERM.publish) && canPublishMinutes(row.status)"
              link
              type="success"
              size="small"
              @click="handleRowPublish(row)"
            >
              发布
            </el-button>
            <el-button
              v-if="hasPermission(PERM.archive) && canArchiveMinutes(row.status)"
              link
              type="info"
              size="small"
              @click="handleRowArchive(row)"
            >
              归档
            </el-button>
            <el-button
              v-if="hasPermission(PERM.version)"
              link
              type="primary"
              size="small"
              @click="openVersions(row)"
            >
              版本历史
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="meeting-minutes-page__pagination">
        <el-pagination
          :current-page="query.pageNum"
          :page-size="query.pageSize"
          :page-sizes="[10, 20, 50, 100]"
          :total="total"
          background
          layout="total, sizes, prev, pager, next, jumper"
          @size-change="handleSizeChange"
          @current-change="handlePageChange"
        />
      </div>
    </el-card>

    <!-- 详情抽屉 -->
    <el-drawer
      :model-value="detailVisible"
      title="会议纪要详情"
      size="760px"
      append-to-body
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading" class="meeting-minutes-detail">
        <template v-if="detail">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="纪要编号">
              {{ detail.minutesNo || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag :type="meetingMinutesStatusTagType(detail.status)" size="small">
                {{ meetingMinutesStatusLabel(detail.status) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="会议ID">
              {{ detail.meetingId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="版本号">
              {{ detail.versionNo ?? '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="记录人ID">
              {{ detail.recorderId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="记录时间">
              {{ formatDateTime(detail.recordedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="确认人ID">
              {{ detail.confirmedBy || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="确认时间">
              {{ formatDateTime(detail.confirmedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="发布时间">
              {{ formatDateTime(detail.publishedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="创建时间">
              {{ formatDateTime(detail.createdAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="更新时间">
              {{ formatDateTime(detail.updatedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="公司ID">
              {{ detail.companyId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="纪要标题" :span="2">
              {{ detail.minutesTitle || '—' }}
            </el-descriptions-item>
          </el-descriptions>

          <h4 class="meeting-minutes-detail__title">纪要正文</h4>
          <pre class="meeting-minutes-detail__pre">{{ detail.minutesContent || '—' }}</pre>
        </template>
        <el-empty v-else :image-size="72" description="暂无详情数据" />
      </div>
      <template #footer>
        <div class="meeting-minutes-detail__footer">
          <el-button @click="handleDetailVisibleChange(false)">关 闭</el-button>
        </div>
      </template>
    </el-drawer>

    <!-- 版本历史抽屉 -->
    <el-drawer
      :model-value="versionVisible"
      title="纪要版本历史"
      size="760px"
      append-to-body
      @update:model-value="handleVersionVisibleChange"
    >
      <div class="meeting-minutes-versions">
        <el-alert
          v-if="versionMinutesInfo"
          type="info"
          :closable="false"
          show-icon
          class="meeting-minutes-versions__tip"
          :title="`纪要：${versionMinutesInfo.minutesNo || versionMinutesInfo.id} / ${versionMinutesInfo.minutesTitle || '—'}（版本历史只追加不覆盖）`"
        />
        <el-form :inline="true" @submit.prevent="handleVersionFilter">
          <el-form-item label="版本号">
            <el-input
              v-model="versionNoFilter"
              clearable
              maxlength="9"
              placeholder="可选，正整数"
              style="width: 160px"
              @keyup.enter="handleVersionFilter"
            />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" :loading="versionLoading" @click="handleVersionFilter">查询</el-button>
            <el-button @click="resetVersionFilter">重置</el-button>
          </el-form-item>
        </el-form>

        <div v-loading="versionLoading" class="meeting-minutes-versions__list">
          <el-empty v-if="!versionLoading && versions.length === 0" :image-size="72" description="暂无版本历史" />
          <el-card v-for="item in versions" :key="item.id" shadow="never" class="meeting-minutes-versions__card">
            <template #header>
              <div class="meeting-minutes-versions__card-header">
                <el-tag type="primary" size="small">v{{ item.versionNo ?? '—' }}</el-tag>
                <span class="meeting-minutes-versions__meta">
                  操作人ID：{{ item.operatorId || '—' }} · 操作时间：{{ formatDateTime(item.operatedAt) }}
                </span>
              </div>
            </template>
            <div class="meeting-minutes-versions__reason">
              修改原因：{{ item.changeReason || '—' }}
            </div>
            <pre class="meeting-minutes-versions__pre">{{ item.contentSnapshot || '—' }}</pre>
          </el-card>
        </div>
      </div>
      <template #footer>
        <div class="meeting-minutes-detail__footer">
          <el-button @click="handleVersionVisibleChange(false)">关 闭</el-button>
        </div>
      </template>
    </el-drawer>

    <!-- 新增 / 修订抽屉 -->
    <el-drawer
      :model-value="formVisible"
      :title="isEdit ? '修订会议纪要' : '新增会议纪要'"
      size="720px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleFormVisibleChange"
    >
      <el-form ref="formRef" :model="form" :rules="formRules" label-width="110px">
        <el-alert
          v-if="isEdit"
          type="warning"
          :closable="false"
          show-icon
          class="meeting-minutes-form__tip"
          title="修订保存后版本号 +1 并追加快照，纪要状态回到草稿（DRAFT），原确认/发布信息清空；所属会议不可变更。"
        />
        <el-form-item label="会议ID" prop="meetingId">
          <el-input
            v-model="form.meetingId"
            :disabled="isEdit"
            maxlength="19"
            placeholder="请输入正式会议ID"
          />
        </el-form-item>
        <el-form-item label="纪要标题" prop="minutesTitle">
          <el-input
            v-model="form.minutesTitle"
            maxlength="255"
            show-word-limit
            placeholder="请输入纪要标题"
          />
        </el-form-item>
        <el-form-item label="纪要正文" prop="minutesContent">
          <el-input
            v-model="form.minutesContent"
            type="textarea"
            :rows="10"
            :maxlength="MINUTES_CONTENT_MAX_LEN"
            show-word-limit
            placeholder="可选，请输入纪要正文"
          />
        </el-form-item>
        <el-form-item label="记录人ID" prop="recorderId">
          <el-input
            v-model="form.recorderId"
            maxlength="19"
            clearable
            :placeholder="isEdit ? '留空保留原记录人' : '留空默认当前操作人'"
          />
        </el-form-item>
        <el-form-item label="记录时间" prop="recordedAt">
          <el-date-picker
            v-model="form.recordedAt"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            format="YYYY-MM-DD HH:mm:ss"
            clearable
            :placeholder="isEdit ? '留空保留原记录时间' : '留空默认当前时间'"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="修改原因" prop="changeReason">
          <el-input
            v-model="form.changeReason"
            type="textarea"
            :rows="2"
            :maxlength="MINUTES_CHANGE_REASON_MAX_LEN"
            show-word-limit
            :placeholder="isEdit ? '可选，写入版本历史修改原因' : '可选，写入首版本修改原因'"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="meeting-minutes-form__footer">
          <el-button :disabled="formSubmitting" @click="handleFormVisibleChange(false)">取 消</el-button>
          <el-button type="primary" :loading="formSubmitting" @click="submitForm">确 定</el-button>
        </div>
      </template>
    </el-drawer>

    <!-- 动作对话框（确认 / 发布 / 归档） -->
    <el-dialog
      :model-value="actionVisible"
      :title="actionTitle"
      width="560px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleActionVisibleChange"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="meeting-minutes-action__tip"
        :title="actionAlert"
      />
      <el-form ref="actionRef" :model="actionForm" :rules="actionRules" label-width="90px">
        <el-form-item v-if="actionRow" label="纪要编号">
          <span>{{ actionRow.minutesNo || actionRow.id }}</span>
        </el-form-item>
        <el-form-item label="说明" prop="reason">
          <el-input
            v-model="actionForm.reason"
            type="textarea"
            :rows="3"
            :maxlength="MINUTES_REASON_MAX_LEN"
            show-word-limit
            placeholder="可选，写入状态审计日志"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="meeting-minutes-action__footer">
          <el-button :disabled="actionSubmitting" @click="handleActionVisibleChange(false)">取 消</el-button>
          <el-button type="primary" :loading="actionSubmitting" @click="submitAction">确 定</el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.meeting-minutes-page__alert {
  margin-bottom: 12px;
}

.meeting-minutes-page__filter {
  margin-bottom: 12px;
}

.meeting-minutes-page__filter :deep(.el-form-item) {
  margin-bottom: 12px;
  margin-right: 12px;
}

.meeting-minutes-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.meeting-minutes-page__title {
  font-size: 15px;
  font-weight: 600;
}

.meeting-minutes-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.meeting-minutes-detail__title {
  margin: 16px 0 8px;
  font-size: 13px;
  font-weight: 600;
}

.meeting-minutes-detail__pre {
  margin: 0;
  padding: 12px;
  max-height: 360px;
  overflow: auto;
  font-size: 12px;
  line-height: 1.7;
  white-space: pre-wrap;
  word-break: break-word;
  background: var(--el-fill-color-light);
  border-radius: 6px;
}

.meeting-minutes-detail__footer,
.meeting-minutes-form__footer,
.meeting-minutes-action__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.meeting-minutes-versions__tip {
  margin-bottom: 12px;
}

.meeting-minutes-versions__list {
  min-height: 120px;
}

.meeting-minutes-versions__card {
  margin-bottom: 12px;
}

.meeting-minutes-versions__card-header {
  display: flex;
  align-items: center;
  gap: 10px;
}

.meeting-minutes-versions__meta {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.meeting-minutes-versions__reason {
  margin-bottom: 8px;
  font-size: 13px;
}

.meeting-minutes-versions__pre {
  margin: 0;
  padding: 10px;
  max-height: 240px;
  overflow: auto;
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-word;
  background: var(--el-fill-color-light);
  border-radius: 6px;
}

.meeting-minutes-form__tip,
.meeting-minutes-action__tip {
  margin-bottom: 12px;
}
</style>
