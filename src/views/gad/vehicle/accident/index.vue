<script setup name="GadVehicleAccident" lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import {
  closeAccident,
  getAccident,
  investigateAccident,
  listAccidents,
  processAccident,
  resolveAccident
} from '@/api/gad/vehicle/accident'
import {
  ACCIDENT_SEVERITY_OPTIONS,
  ACCIDENT_STATUS_OPTIONS,
  ACCIDENT_TYPE_OPTIONS,
  accidentSeverityLabel,
  accidentSeverityTagType,
  accidentStatusLabel,
  accidentStatusTagType,
  accidentTypeLabel,
  type AccidentHandlingStatus,
  type AccidentSeverityLevel,
  type AccidentType,
  type VehicleAccidentVO
} from '@/types/gad/vehicle/accident'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'
import AccidentForm from './components/AccidentForm.vue'
import AccidentDetail from './components/AccidentDetail.vue'

/**
 * GAD-08 车辆事故记录列表页（菜单组件 gad/vehicle/accident/index）。
 *
 * - 列表按公司隔离，支持关键字/站点/车辆/驾驶员/状态/类型/严重程度筛选；
 * - 状态流转：REPORTED→INVESTIGATING→PROCESSING→RESOLVED→CLOSED，CLOSED 终态不可修改；
 * - 调查/处理/结案可附说明（reason ≤500），解决时必须已有或填写调查结论（≤3000）。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:vehicle:accident:list',
  query: 'gad:vehicle:accident:query',
  add: 'gad:vehicle:accident:add',
  edit: 'gad:vehicle:accident:edit',
  investigate: 'gad:vehicle:accident:investigate',
  process: 'gad:vehicle:accident:process',
  resolve: 'gad:vehicle:accident:resolve',
  close: 'gad:vehicle:accident:close'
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
const rows = ref<VehicleAccidentVO[]>([])
const total = ref(0)

const query = reactive<{
  pageNum: number
  pageSize: number
  keyword: string
  siteId: string
  vehicleId: string
  driverId: string
  handlingStatus: AccidentHandlingStatus | ''
  accidentType: AccidentType | ''
  severityLevel: AccidentSeverityLevel | ''
}>({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  siteId: '',
  vehicleId: '',
  driverId: '',
  handlingStatus: '',
  accidentType: '',
  severityLevel: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const idFields: Array<[string, string]> = [
    ['站点ID', query.siteId],
    ['车辆ID', query.vehicleId],
    ['驾驶员档案ID', query.driverId]
  ]
  for (const [label, value] of idFields) {
    const text = value.trim()
    if (text !== '' && !/^[1-9]\d*$/.test(text)) {
      ElMessage.warning(`${label}必须为正整数`)
      return
    }
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listAccidents({
      companyId: companyKey.value,
      siteId: query.siteId.trim() || undefined,
      vehicleId: query.vehicleId.trim() || undefined,
      driverId: query.driverId.trim() || undefined,
      handlingStatus: query.handlingStatus || undefined,
      accidentType: query.accidentType || undefined,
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
  query.driverId = ''
  query.handlingStatus = ''
  query.accidentType = ''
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
    ElMessage.warning('当前用户没有上报事故记录权限')
    return
  }
  formMode.value = 'create'
  currentId.value = undefined
  formVisible.value = true
}

function openEdit(row: VehicleAccidentVO): void {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑事故记录权限')
    return
  }
  if (row.handlingStatus === 'CLOSED') {
    ElMessage.warning('已结案的事故记录不允许修改')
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
const detail = ref<VehicleAccidentVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getAccident(detailId.value, companyKey.value)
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

async function openDetail(row: VehicleAccidentVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看事故记录详情的权限')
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

type AccidentAction = 'investigate' | 'process' | 'resolve' | 'close'

const ACTION_PERM: Record<AccidentAction, string> = {
  investigate: PERM.investigate,
  process: PERM.process,
  resolve: PERM.resolve,
  close: PERM.close
}

const ACTION_REQUIRED_STATUS: Record<AccidentAction, AccidentHandlingStatus> = {
  investigate: 'REPORTED',
  process: 'INVESTIGATING',
  resolve: 'PROCESSING',
  close: 'RESOLVED'
}

const ACTION_TITLE: Record<AccidentAction, string> = {
  investigate: '开始调查',
  process: '进入处理',
  resolve: '解决事故',
  close: '结案'
}

const ACTION_BUTTON_TEXT: Record<AccidentAction, string> = {
  investigate: '开始调查',
  process: '进入处理',
  resolve: '确认解决',
  close: '确认结案'
}

const ACTION_SUCCESS_TEXT: Record<AccidentAction, string> = {
  investigate: '事故已进入调查中',
  process: '事故已进入处理中',
  resolve: '事故已解决',
  close: '事故已结案'
}

const ACTION_ALERT: Record<AccidentAction, string> = {
  investigate: '仅「已报告」状态的事故可开始调查，开始后进入「调查中」状态。',
  process: '仅「调查中」状态的事故可进入处理，进入后状态为「处理中」。',
  resolve: '仅「处理中」状态的事故可解决；调查结论必须已存在或在本次填写，解决后进入「已解决」状态。',
  close: '仅「已解决」状态的事故可结案，结案后进入终态不可再修改。'
}

const actionVisible = ref(false)
const actionSubmitting = ref(false)
const actionType = ref<AccidentAction>('investigate')
const actionTarget = ref<VehicleAccidentVO | null>(null)
const actionForm = reactive<{
  reason: string
  investigationResult: string
  correctiveAction: string
}>({
  reason: '',
  investigationResult: '',
  correctiveAction: ''
})

const actionTitle = computed(() => ACTION_TITLE[actionType.value as AccidentAction])
const actionButtonText = computed(() => ACTION_BUTTON_TEXT[actionType.value as AccidentAction])
const actionAlert = computed(() => ACTION_ALERT[actionType.value as AccidentAction])
const actionIsResolve = computed(() => actionType.value === 'resolve')

function openAction(row: VehicleAccidentVO, type: AccidentAction): void {
  if (!hasPermission(ACTION_PERM[type])) {
    ElMessage.warning('当前用户没有该事故操作权限')
    return
  }
  if (row.handlingStatus !== ACTION_REQUIRED_STATUS[type]) {
    ElMessage.warning(`当前状态为「${accidentStatusLabel(row.handlingStatus)}」，无法执行该操作`)
    return
  }
  actionType.value = type
  actionTarget.value = row
  actionForm.reason = ''
  actionForm.investigationResult = row.investigationResult ?? ''
  actionForm.correctiveAction = row.correctiveAction ?? ''
  actionVisible.value = true
}

function handleActionVisibleChange(value: boolean): void {
  actionVisible.value = value
  if (!value) {
    actionTarget.value = null
    actionForm.reason = ''
    actionForm.investigationResult = ''
    actionForm.correctiveAction = ''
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
  const type = actionType.value as AccidentAction
  const reason = actionForm.reason.trim()
  if (reason.length > 500) {
    ElMessage.warning('说明不能超过 500 个字符')
    return
  }
  if (type === 'resolve') {
    const investigationResult = actionForm.investigationResult.trim()
    if (investigationResult === '') {
      ElMessage.warning('调查结论不能为空，请填写调查结论后再解决事故')
      return
    }
    if (investigationResult.length > 3000) {
      ElMessage.warning('调查结论不能超过 3000 个字符')
      return
    }
    if (actionForm.correctiveAction.trim().length > 2000) {
      ElMessage.warning('整改措施不能超过 2000 个字符')
      return
    }
  }
  actionSubmitting.value = true
  try {
    if (type === 'investigate') {
      await investigateAccident(target.id, {
        companyId: companyKey.value,
        reason: reason || null
      })
    } else if (type === 'process') {
      await processAccident(target.id, {
        companyId: companyKey.value,
        reason: reason || null
      })
    } else if (type === 'resolve') {
      await resolveAccident(target.id, {
        companyId: companyKey.value,
        investigationResult: actionForm.investigationResult.trim(),
        correctiveAction: actionForm.correctiveAction.trim() || null,
        reason: reason || null
      })
    } else {
      await closeAccident(target.id, {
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
  actionForm.reason = ''
  actionForm.investigationResult = ''
  actionForm.correctiveAction = ''
  if (value !== '') {
    void getList()
  }
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="accident-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="accident-page__alert"
      title="当前未解析到公司上下文，无法查询事故记录，请先选择公司。"
    />

    <el-card shadow="never" class="accident-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="64"
            placeholder="事故编号/经过/地点"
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
        <el-form-item label="驾驶员ID">
          <el-input
            v-model="query.driverId"
            clearable
            maxlength="19"
            placeholder="档案ID"
            style="width: 110px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="处理状态">
          <el-select v-model="query.handlingStatus" clearable placeholder="全部" style="width: 110px">
            <el-option
              v-for="item in ACCIDENT_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="事故类型">
          <el-select v-model="query.accidentType" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in ACCIDENT_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="严重程度">
          <el-select v-model="query.severityLevel" clearable placeholder="全部" style="width: 110px">
            <el-option
              v-for="item in ACCIDENT_SEVERITY_OPTIONS"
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
        <div class="accident-page__toolbar">
          <span class="accident-page__title">事故记录</span>
          <div class="accident-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              上报事故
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
        empty-text="暂无事故记录"
      >
        <el-table-column label="事故编号" prop="accidentNo" min-width="150" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.accidentNo || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="事故类型" width="105" align="center">
          <template #default="{ row }">
            {{ accidentTypeLabel(row.accidentType) }}
          </template>
        </el-table-column>
        <el-table-column label="严重程度" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="accidentSeverityTagType(row.severityLevel)" size="small">
              {{ accidentSeverityLabel(row.severityLevel) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="车辆ID" prop="vehicleId" width="90" align="center" />
        <el-table-column label="驾驶员ID" width="95" align="center">
          <template #default="{ row }">
            {{ row.driverId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="事故发生时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.accidentAt) }}
          </template>
        </el-table-column>
        <el-table-column label="事故地点" prop="accidentLocation" min-width="140" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.accidentLocation || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="财产损失" width="110" align="right">
          <template #default="{ row }">
            {{ row.propertyLossAmount ?? '—' }} {{ row.currencyCode || '' }}
          </template>
        </el-table-column>
        <el-table-column label="处理状态" width="95" align="center">
          <template #default="{ row }">
            <el-tag :type="accidentStatusTagType(row.handlingStatus)" size="small">
              {{ accidentStatusLabel(row.handlingStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="更新时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.updatedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="300" fixed="right">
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
              v-if="hasPermission(PERM.investigate) && row.handlingStatus === 'REPORTED'"
              link
              type="warning"
              size="small"
              @click="openAction(row, 'investigate')"
            >
              调查
            </el-button>
            <el-button
              v-if="hasPermission(PERM.process) && row.handlingStatus === 'INVESTIGATING'"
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
              结案
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="accident-page__pagination">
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

    <AccidentForm
      v-model="formVisible"
      :mode="formMode"
      :record-id="currentId"
      :company-id="companyKey"
      @saved="handleSaved"
    />

    <AccidentDetail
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
        class="accident-page__dialog-alert"
        :title="`事故「${actionTarget?.accidentNo || actionTarget?.id || ''}」：${actionAlert}`"
      />
      <el-form label-width="100px">
        <template v-if="actionIsResolve">
          <el-form-item label="调查结论" required>
            <el-input
              v-model="actionForm.investigationResult"
              type="textarea"
              :rows="4"
              maxlength="3000"
              show-word-limit
              placeholder="必填，调查结论最长 3000 字符"
            />
          </el-form-item>
          <el-form-item label="整改措施">
            <el-input
              v-model="actionForm.correctiveAction"
              type="textarea"
              :rows="3"
              maxlength="2000"
              show-word-limit
              placeholder="选填，整改措施最长 2000 字符"
            />
          </el-form-item>
        </template>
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
.accident-page__alert {
  margin-bottom: 12px;
}

.accident-page__filter {
  margin-bottom: 12px;
}

.accident-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.accident-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.accident-page__title {
  font-size: 15px;
  font-weight: 600;
}

.accident-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.accident-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.accident-page__dialog-alert {
  margin-bottom: 12px;
}
</style>
