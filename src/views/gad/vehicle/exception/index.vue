<script setup name="GadVehicleException" lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import {
  closeException,
  getException,
  listExceptions,
  processException,
  resolveException
} from '@/api/gad/vehicle/exception'
import {
  EXCEPTION_SEVERITY_OPTIONS,
  EXCEPTION_STATUS_OPTIONS,
  EXCEPTION_TYPE_OPTIONS,
  exceptionSeverityLabel,
  exceptionSeverityTagType,
  exceptionStatusLabel,
  exceptionStatusTagType,
  exceptionTypeLabel,
  stopVehicleLabel,
  type ExceptionHandlingStatus,
  type ExceptionSeverityLevel,
  type ExceptionType,
  type VehicleExceptionVO
} from '@/types/gad/vehicle/exception'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'
import ExceptionForm from './components/ExceptionForm.vue'
import ExceptionDetail from './components/ExceptionDetail.vue'

/**
 * GAD-08 车辆异常及故障登记列表页（菜单组件 gad/vehicle/exception/index）。
 *
 * - 列表按公司隔离，支持关键字/站点/车辆/状态/类型/严重程度筛选；
 * - 状态流转：OPEN→PROCESSING→RESOLVED→CLOSED，CLOSED 终态不可修改；
 * - 处理可指定责任人（缺省当前操作人），解决时必须已有或填写处理结果（≤2000）。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:vehicle:exception:list',
  query: 'gad:vehicle:exception:query',
  add: 'gad:vehicle:exception:add',
  edit: 'gad:vehicle:exception:edit',
  process: 'gad:vehicle:exception:process',
  resolve: 'gad:vehicle:exception:resolve',
  close: 'gad:vehicle:exception:close'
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

const loading = ref(false)
const rows = ref<VehicleExceptionVO[]>([])
const total = ref(0)

const query = reactive<{
  pageNum: number
  pageSize: number
  keyword: string
  siteId: string
  vehicleId: string
  handlingStatus: ExceptionHandlingStatus | ''
  exceptionType: ExceptionType | ''
  severityLevel: ExceptionSeverityLevel | ''
}>({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  siteId: '',
  vehicleId: '',
  handlingStatus: '',
  exceptionType: '',
  severityLevel: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const siteId = query.siteId.trim()
  if (siteId !== '' && !/^[1-9]\d*$/.test(siteId)) {
    ElMessage.warning('站点ID必须为正整数')
    return
  }
  const vehicleId = query.vehicleId.trim()
  if (vehicleId !== '' && !/^[1-9]\d*$/.test(vehicleId)) {
    ElMessage.warning('车辆ID必须为正整数')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listExceptions({
      companyId: companyKey.value,
      siteId: siteId || undefined,
      vehicleId: vehicleId || undefined,
      handlingStatus: query.handlingStatus || undefined,
      exceptionType: query.exceptionType || undefined,
      severityLevel: query.severityLevel || undefined,
      keyword: query.keyword.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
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
  query.keyword = ''
  query.siteId = ''
  query.vehicleId = ''
  query.handlingStatus = ''
  query.exceptionType = ''
  query.severityLevel = ''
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
const currentId = ref<string | undefined>(undefined)

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有登记异常记录权限')
    return
  }
  formMode.value = 'create'
  currentId.value = undefined
  formVisible.value = true
}

function openEdit(row: VehicleExceptionVO): void {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑异常记录权限')
    return
  }
  if (row.handlingStatus === 'CLOSED') {
    ElMessage.warning('已关闭的异常记录不允许修改')
    return
  }
  formMode.value = 'edit'
  currentId.value = row.id
  formVisible.value = true
}

function handleSaved(): void {
  void getList()
  if (detailVisible.value) {
    void loadDetail()
  }
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<VehicleExceptionVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getException(detailId.value, companyKey.value)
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

async function openDetail(row: VehicleExceptionVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看异常记录详情的权限')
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

// ---------------------------------------------------------------- 状态动作

type ExceptionAction = 'process' | 'resolve' | 'close'

const ACTION_PERM: Record<ExceptionAction, string> = {
  process: PERM.process,
  resolve: PERM.resolve,
  close: PERM.close
}

const ACTION_REQUIRED_STATUS: Record<ExceptionAction, ExceptionHandlingStatus> = {
  process: 'OPEN',
  resolve: 'PROCESSING',
  close: 'RESOLVED'
}

const ACTION_TITLE: Record<ExceptionAction, string> = {
  process: '开始处理',
  resolve: '解决异常',
  close: '关闭异常'
}

const ACTION_BUTTON_TEXT: Record<ExceptionAction, string> = {
  process: '确认处理',
  resolve: '确认解决',
  close: '确认关闭'
}

const ACTION_SUCCESS_TEXT: Record<ExceptionAction, string> = {
  process: '异常已进入处理中',
  resolve: '异常已解决',
  close: '异常已关闭'
}

const ACTION_ALERT: Record<ExceptionAction, string> = {
  process: '仅「待处理」的异常可开始处理，可指定处理责任人；未填写时缺省为当前操作人，处理后状态为「处理中」。',
  resolve: '仅「处理中」的异常可解决；处理结果必须已存在或在本次填写，解决后进入「已解决」状态。',
  close: '仅「已解决」的异常可关闭，关闭后进入终态不可再修改。'
}

const actionVisible = ref(false)
const actionSubmitting = ref(false)
const actionType = ref<ExceptionAction>('process')
const actionTarget = ref<VehicleExceptionVO | null>(null)
const actionForm = reactive<{
  responsibleId: string
  resolution: string
  reason: string
}>({
  responsibleId: '',
  resolution: '',
  reason: ''
})

const actionTitle = computed(() => ACTION_TITLE[actionType.value as ExceptionAction])
const actionButtonText = computed(() => ACTION_BUTTON_TEXT[actionType.value as ExceptionAction])
const actionAlert = computed(() => ACTION_ALERT[actionType.value as ExceptionAction])
const actionIsProcess = computed(() => actionType.value === 'process')
const actionIsResolve = computed(() => actionType.value === 'resolve')

function openAction(row: VehicleExceptionVO, type: ExceptionAction): void {
  if (!hasPermission(ACTION_PERM[type])) {
    ElMessage.warning('当前用户没有该异常操作权限')
    return
  }
  if (row.handlingStatus !== ACTION_REQUIRED_STATUS[type]) {
    ElMessage.warning(`当前状态为「${exceptionStatusLabel(row.handlingStatus)}」，无法执行该操作`)
    return
  }
  actionType.value = type
  actionTarget.value = row
  actionForm.responsibleId = ''
  actionForm.resolution = row.resolution ?? ''
  actionForm.reason = ''
  actionVisible.value = true
}

function handleActionVisibleChange(value: boolean): void {
  actionVisible.value = value
  if (!value) {
    actionTarget.value = null
    actionForm.responsibleId = ''
    actionForm.resolution = ''
    actionForm.reason = ''
  }
}

async function refreshAfterAction(id: string): Promise<void> {
  await getList()
  if (detailVisible.value && detailId.value === id) {
    await loadDetail()
  }
}

async function submitAction(): Promise<void> {
  if (actionSubmitting.value) return
  const target = actionTarget.value
  if (!target) return
  const type = actionType.value as ExceptionAction
  const reason = actionForm.reason.trim()
  if (reason.length > 500) {
    ElMessage.warning('说明不能超过 500 个字符')
    return
  }
  if (type === 'process') {
    const responsibleId = actionForm.responsibleId.trim()
    if (responsibleId !== '' && !/^[1-9]\d*$/.test(responsibleId)) {
      ElMessage.warning('处理责任人ID必须为正整数')
      return
    }
  }
  if (type === 'resolve') {
    const resolution = actionForm.resolution.trim()
    if (resolution === '') {
      ElMessage.warning('处理结果不能为空，请填写处理结果后再解决异常')
      return
    }
    if (resolution.length > 2000) {
      ElMessage.warning('处理结果不能超过 2000 个字符')
      return
    }
  }
  actionSubmitting.value = true
  try {
    if (type === 'process') {
      await processException(target.id, {
        companyId: companyKey.value,
        responsibleId: actionForm.responsibleId.trim() || null,
        reason: reason || null
      })
    } else if (type === 'resolve') {
      await resolveException(target.id, {
        companyId: companyKey.value,
        resolution: actionForm.resolution.trim(),
        reason: reason || null
      })
    } else {
      await closeException(target.id, {
        companyId: companyKey.value,
        reason: reason || null
      })
    }
    ElMessage.success(ACTION_SUCCESS_TEXT[type])
    actionVisible.value = false
    await refreshAfterAction(target.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actionSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  listRequestSeq += 1
  loading.value = false
  rows.value = []
  total.value = 0
  query.pageNum = 1
  formVisible.value = false
  detailVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
  actionVisible.value = false
  actionTarget.value = null
  actionForm.responsibleId = ''
  actionForm.resolution = ''
  actionForm.reason = ''
  if (value !== '') {
    void getList()
  }
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="exception-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="exception-page__alert"
      title="当前未解析到公司上下文，无法查询异常记录，请先选择公司。"
    />

    <el-card shadow="never" class="exception-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="64"
            placeholder="异常编号/异常描述"
            style="width: 190px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="站点ID">
          <el-input
            v-model="query.siteId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 110px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="车辆ID">
          <el-input
            v-model="query.vehicleId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 110px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="处理状态">
          <el-select v-model="query.handlingStatus" clearable placeholder="全部" style="width: 110px">
            <el-option
              v-for="item in EXCEPTION_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="异常类型">
          <el-select v-model="query.exceptionType" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in EXCEPTION_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="严重程度">
          <el-select v-model="query.severityLevel" clearable placeholder="全部" style="width: 110px">
            <el-option
              v-for="item in EXCEPTION_SEVERITY_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" @click="handleQuery">查询</el-button>
          <el-button @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never">
      <template #header>
        <div class="exception-page__toolbar">
          <span class="exception-page__title">异常及故障登记</span>
          <div class="exception-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              登记异常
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
        empty-text="暂无异常记录"
      >
        <el-table-column label="异常编号" prop="exceptionNo" min-width="150" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.exceptionNo || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="异常类型" width="100" align="center">
          <template #default="{ row }">
            {{ exceptionTypeLabel(row.exceptionType) }}
          </template>
        </el-table-column>
        <el-table-column label="严重程度" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="exceptionSeverityTagType(row.severityLevel)" size="small">
              {{ exceptionSeverityLabel(row.severityLevel) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="车辆ID" prop="vehicleId" width="90" align="center" />
        <el-table-column label="异常发生时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.exceptionAt) }}
          </template>
        </el-table-column>
        <el-table-column label="异常描述" prop="exceptionDescription" min-width="180" show-overflow-tooltip />
        <el-table-column label="要求停用" width="85" align="center">
          <template #default="{ row }">
            {{ stopVehicleLabel(row.stopVehicle) }}
          </template>
        </el-table-column>
        <el-table-column label="处理状态" width="95" align="center">
          <template #default="{ row }">
            <el-tag :type="exceptionStatusTagType(row.handlingStatus)" size="small">
              {{ exceptionStatusLabel(row.handlingStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="更新时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.updatedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="260" fixed="right">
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
              v-if="hasPermission(PERM.edit) && row.handlingStatus !== 'CLOSED'"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.process) && row.handlingStatus === 'OPEN'"
              link
              type="warning"
              size="small"
              @click="openAction(row, 'process')"
            >
              处理
            </el-button>
            <el-button
              v-if="hasPermission(PERM.resolve) && row.handlingStatus === 'PROCESSING'"
              link
              type="success"
              size="small"
              @click="openAction(row, 'resolve')"
            >
              解决
            </el-button>
            <el-button
              v-if="hasPermission(PERM.close) && row.handlingStatus === 'RESOLVED'"
              link
              type="success"
              size="small"
              @click="openAction(row, 'close')"
            >
              关闭
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="exception-page__pagination">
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

    <ExceptionForm
      v-model="formVisible"
      :mode="formMode"
      :record-id="currentId"
      :company-id="companyKey"
      @saved="handleSaved"
    />

    <ExceptionDetail
      :model-value="detailVisible"
      :detail="detail"
      :loading="detailLoading"
      @update:model-value="handleDetailVisibleChange"
    />

    <el-dialog
      :model-value="actionVisible"
      :title="actionTitle"
      width="560px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleActionVisibleChange"
    >
      <el-alert
        type="warning"
        :closable="false"
        show-icon
        class="exception-page__dialog-alert"
        :title="`异常「${actionTarget?.exceptionNo || actionTarget?.id || ''}」：${actionAlert}`"
      />
      <el-form label-width="110px">
        <el-form-item v-if="actionIsProcess" label="处理责任人ID">
          <el-input
            v-model="actionForm.responsibleId"
            maxlength="19"
            placeholder="选填，数字ID；留空缺省为当前操作人"
            style="width: 300px"
          />
        </el-form-item>
        <el-form-item v-if="actionIsResolve" label="处理结果" required>
          <el-input
            v-model="actionForm.resolution"
            type="textarea"
            :rows="4"
            maxlength="2000"
            show-word-limit
            placeholder="必填，处理结果最长 2000 字符"
          />
        </el-form-item>
        <el-form-item label="操作说明">
          <el-input
            v-model="actionForm.reason"
            type="textarea"
            :rows="3"
            maxlength="500"
            show-word-limit
            placeholder="选填，将记入操作历史（最长 500 字符）"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="actionVisible = false">取 消</el-button>
        <el-button type="primary" :loading="actionSubmitting" @click="submitAction">
          {{ actionButtonText }}
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.exception-page__alert {
  margin-bottom: 12px;
}

.exception-page__filter {
  margin-bottom: 12px;
}

.exception-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.exception-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.exception-page__title {
  font-size: 15px;
  font-weight: 600;
}

.exception-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.exception-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.exception-page__dialog-alert {
  margin-bottom: 12px;
}
</style>
