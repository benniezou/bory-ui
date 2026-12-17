<script setup name="GadResourceExportTask" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import {
  completeExportTask,
  createExportTask,
  expireExportTask,
  failExportTask,
  getExportTask,
  listExportTasks
} from '@/api/gad/resource/export-task'
import {
  EXPORT_COMPLETABLE_STATUSES,
  EXPORT_EXPIRABLE_STATUSES,
  EXPORT_STATUS_OPTIONS,
  EXPORT_TYPE_OPTIONS,
  exportStatusLabel,
  exportStatusTagType,
  exportTypeLabel,
  type ResourceExportStatus,
  type ResourceExportTaskCreatePayload,
  type ResourceExportTaskVO,
  type ResourceExportType
} from '@/types/gad/resource/export-task'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/** GAD-03 办公资源导出任务申请、完成、失败与过期处理页。 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:resource:export:list',
  query: 'gad:resource:export:query',
  add: 'gad:resource:export:add',
  complete: 'gad:resource:export:complete',
  fail: 'gad:resource:export:fail',
  expire: 'gad:resource:export:expire'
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

function isValidDateTime(value: string): boolean {
  if (value.trim() === '') return false
  const time = new Date(value.replace(' ', 'T')).getTime()
  return !Number.isNaN(time)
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
const rows = ref<ResourceExportTaskVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  exportType: '' as ResourceExportType | '',
  status: '' as ResourceExportStatus | '',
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
    const result = await listExportTasks({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      exportType: query.exportType || undefined,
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
  query.exportType = ''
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

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<ResourceExportTaskVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getExportTask(detailId.value, companyKey.value)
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

async function openDetail(row: ResourceExportTaskVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看导出任务详情的权限')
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

const createVisible = ref(false)
const createSaving = ref(false)
const createForm = reactive({
  exportType: '' as ResourceExportType | '',
  querySnapshot: '',
  fieldConfig: '',
  permissionSnapshot: '',
  maskConfig: ''
})

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增导出任务权限')
    return
  }
  createForm.exportType = ''
  createForm.querySnapshot = '{}'
  createForm.fieldConfig = '{}'
  createForm.permissionSnapshot = '{}'
  createForm.maskConfig = ''
  createVisible.value = true
}

async function saveCreate(): Promise<void> {
  if (createSaving.value) return
  if (createForm.exportType === '') {
    ElMessage.warning('请选择导出类型')
    return
  }
  if (!isJsonValue(createForm.querySnapshot)) {
    ElMessage.warning('查询快照必须是合法的 JSON')
    return
  }
  if (!isJsonValue(createForm.fieldConfig)) {
    ElMessage.warning('字段配置必须是合法的 JSON')
    return
  }
  if (!isJsonValue(createForm.permissionSnapshot)) {
    ElMessage.warning('权限快照必须是合法的 JSON')
    return
  }
  if (createForm.maskConfig.trim() !== '' && !isJsonValue(createForm.maskConfig)) {
    ElMessage.warning('脱敏配置必须是合法的 JSON')
    return
  }
  const payload: ResourceExportTaskCreatePayload = {
    companyId: companyKey.value,
    exportType: createForm.exportType,
    querySnapshot: createForm.querySnapshot.trim(),
    fieldConfig: createForm.fieldConfig.trim(),
    permissionSnapshot: createForm.permissionSnapshot.trim(),
    maskConfig: createForm.maskConfig.trim() === '' ? null : createForm.maskConfig.trim()
  }
  createSaving.value = true
  try {
    await createExportTask(payload)
    ElMessage.success('导出任务已创建')
    createVisible.value = false
    refreshAfterAction()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    createSaving.value = false
  }
}

const completeVisible = ref(false)
const completeSaving = ref(false)
const completeTarget = ref<ResourceExportTaskVO | null>(null)
const completeForm = reactive({
  totalRows: undefined as number | undefined,
  fileRelationId: '',
  expireAt: ''
})

function openComplete(row: ResourceExportTaskVO): void {
  if (!hasPermission(PERM.complete)) {
    ElMessage.warning('当前用户没有完成导出任务权限')
    return
  }
  if (!EXPORT_COMPLETABLE_STATUSES.includes(row.status)) {
    ElMessage.warning('仅待处理或处理中的导出任务可完成')
    return
  }
  completeTarget.value = row
  completeForm.totalRows = undefined
  completeForm.fileRelationId = ''
  completeForm.expireAt = ''
  completeVisible.value = true
}

async function saveComplete(): Promise<void> {
  const target = completeTarget.value
  if (target === null || completeSaving.value) return
  if (completeForm.totalRows === undefined || !Number.isInteger(completeForm.totalRows) || completeForm.totalRows < 0) {
    ElMessage.warning('导出总行数必须为非负整数')
    return
  }
  const fileRelationId = completeForm.fileRelationId.trim()
  if (!isPositiveId(fileRelationId)) {
    ElMessage.warning('导出文件关联ID必须为正整数')
    return
  }
  const expireAt = completeForm.expireAt.trim()
  if (!isValidDateTime(expireAt)) {
    ElMessage.warning('请选择导出文件过期时间')
    return
  }
  if (new Date(expireAt.replace(' ', 'T')).getTime() <= Date.now()) {
    ElMessage.warning('过期时间必须晚于当前时间')
    return
  }
  completeSaving.value = true
  try {
    await completeExportTask(target.id, companyKey.value, {
      totalRows: completeForm.totalRows,
      fileRelationId,
      expireAt
    })
    ElMessage.success('导出任务已完成')
    completeVisible.value = false
    refreshAfterAction(target.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    completeSaving.value = false
  }
}

const failVisible = ref(false)
const failSaving = ref(false)
const failTarget = ref<ResourceExportTaskVO | null>(null)
const failForm = reactive({ errorMessage: '' })

function openFail(row: ResourceExportTaskVO): void {
  if (!hasPermission(PERM.fail)) {
    ElMessage.warning('当前用户没有标记导出任务失败权限')
    return
  }
  if (!EXPORT_COMPLETABLE_STATUSES.includes(row.status)) {
    ElMessage.warning('仅待处理或处理中的导出任务可标记失败')
    return
  }
  failTarget.value = row
  failForm.errorMessage = ''
  failVisible.value = true
}

async function saveFail(): Promise<void> {
  const target = failTarget.value
  if (target === null || failSaving.value) return
  const message = failForm.errorMessage.trim()
  if (message === '') {
    ElMessage.warning('请输入失败原因')
    return
  }
  if (message.length > 1000) {
    ElMessage.warning('失败原因不能超过 1000 个字符')
    return
  }
  failSaving.value = true
  try {
    await failExportTask(target.id, companyKey.value, { errorMessage: message })
    ElMessage.success('导出任务已标记失败')
    failVisible.value = false
    refreshAfterAction(target.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    failSaving.value = false
  }
}

async function handleExpire(row: ResourceExportTaskVO): Promise<void> {
  if (!hasPermission(PERM.expire)) {
    ElMessage.warning('当前用户没有过期导出任务权限')
    return
  }
  if (!EXPORT_EXPIRABLE_STATUSES.includes(row.status)) {
    ElMessage.warning('当前状态不允许标记过期')
    return
  }
  if (!(await confirmAction(`确认将导出任务 ${row.exportNo} 标记为已过期？`, '标记过期'))) return
  if (actionBusy.value) return
  actionBusy.value = true
  try {
    await expireExportTask(row.id, companyKey.value)
    ElMessage.success('导出任务已标记过期')
    refreshAfterAction(row.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
    refreshAfterAction(row.id)
  } finally {
    actionBusy.value = false
  }
}

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  createVisible.value = false
  completeVisible.value = false
  failVisible.value = false
  detailVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
  completeTarget.value = null
  failTarget.value = null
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
  <div class="exp-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="info"
      :closable="false"
      show-icon
      class="exp-page__alert"
      title="当前未解析到公司上下文，无法加载导出任务数据，请先选择公司。"
    />

    <el-card shadow="never" class="exp-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="导出类型">
          <el-select v-model="query.exportType" clearable placeholder="全部" style="width: 140px">
            <el-option
              v-for="item in EXPORT_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.status" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in EXPORT_STATUS_OPTIONS"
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
            maxlength="80"
            placeholder="导出单号"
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
        <div class="exp-page__toolbar">
          <span class="exp-page__title">导出任务</span>
          <div class="exp-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增导出任务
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
        empty-text="暂无导出任务"
      >
        <el-table-column label="导出单号" prop="exportNo" min-width="175" show-overflow-tooltip />
        <el-table-column label="导出类型" width="110" align="center">
          <template #default="{ row }">
            {{ exportTypeLabel(row.exportType) }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="exportStatusTagType(row.status)" size="small">
              {{ exportStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="申请人" min-width="100">
          <template #default="{ row }">
            {{ textOrDash(row.operatorId) }}
          </template>
        </el-table-column>
        <el-table-column label="申请时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.requestedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="总行数" width="90" align="right">
          <template #default="{ row }">
            {{ textOrDash(row.totalRows) }}
          </template>
        </el-table-column>
        <el-table-column label="文件关联ID" min-width="120" show-overflow-tooltip>
          <template #default="{ row }">
            {{ textOrDash(row.fileRelationId) }}
          </template>
        </el-table-column>
        <el-table-column label="过期时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.expireAt) }}
          </template>
        </el-table-column>
        <el-table-column label="完成时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.completedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="失败原因" prop="errorMessage" min-width="180" show-overflow-tooltip />
        <el-table-column label="创建时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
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
              详情
            </el-button>
            <el-button
              v-if="hasPermission(PERM.complete) && EXPORT_COMPLETABLE_STATUSES.includes(row.status)"
              link
              type="success"
              size="small"
              :disabled="actionBusy"
              @click="openComplete(row)"
            >
              完成
            </el-button>
            <el-button
              v-if="hasPermission(PERM.fail) && EXPORT_COMPLETABLE_STATUSES.includes(row.status)"
              link
              type="danger"
              size="small"
              :disabled="actionBusy"
              @click="openFail(row)"
            >
              标记失败
            </el-button>
            <el-button
              v-if="hasPermission(PERM.expire) && EXPORT_EXPIRABLE_STATUSES.includes(row.status)"
              link
              type="warning"
              size="small"
              :disabled="actionBusy"
              @click="handleExpire(row)"
            >
              过期
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="exp-page__pagination">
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

    <el-dialog v-model="createVisible" title="新增导出任务" width="760px" :close-on-click-modal="false">
      <el-form :model="createForm" label-width="120px">
        <el-form-item label="导出类型" required>
          <el-select v-model="createForm.exportType" placeholder="请选择导出类型" style="width: 240px">
            <el-option
              v-for="item in EXPORT_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="查询快照(JSON)" required>
          <el-input
            v-model="createForm.querySnapshot"
            type="textarea"
            :rows="3"
            placeholder='必须为合法 JSON，如 {"keyword":"","status":""}'
          />
        </el-form-item>
        <el-form-item label="字段配置(JSON)" required>
          <el-input
            v-model="createForm.fieldConfig"
            type="textarea"
            :rows="3"
            placeholder='必须为合法 JSON，如 {"columns":["resourceCode","resourceName"]}'
          />
        </el-form-item>
        <el-form-item label="权限快照(JSON)" required>
          <el-input
            v-model="createForm.permissionSnapshot"
            type="textarea"
            :rows="3"
            placeholder='必须为合法 JSON，如 {"deptIds":[1,2],"maskLevel":"BASIC"}'
          />
        </el-form-item>
        <el-form-item label="脱敏配置(JSON)">
          <el-input
            v-model="createForm.maskConfig"
            type="textarea"
            :rows="2"
            placeholder="选填；填写时必须为合法 JSON"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="exp-page__footer">
          <el-button @click="createVisible = false">取 消</el-button>
          <el-button type="primary" :loading="createSaving" @click="saveCreate">提交申请</el-button>
        </div>
      </template>
    </el-dialog>

    <el-dialog v-model="completeVisible" title="完成导出任务" width="560px" :close-on-click-modal="false">
      <el-form label-width="120px">
        <el-form-item label="导出单号">
          <el-input :model-value="completeTarget?.exportNo ?? ''" disabled />
        </el-form-item>
        <el-form-item label="导出总行数" required>
          <el-input-number
            v-model="completeForm.totalRows"
            :min="0"
            :step="1"
            :precision="0"
            controls-position="right"
            placeholder="非负整数"
            style="width: 220px"
          />
        </el-form-item>
        <el-form-item label="文件关联ID" required>
          <el-input v-model="completeForm.fileRelationId" maxlength="19" placeholder="导出文件数字ID" />
        </el-form-item>
        <el-form-item label="过期时间" required>
          <el-date-picker
            v-model="completeForm.expireAt"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="必须晚于当前时间"
            style="width: 100%"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="exp-page__footer">
          <el-button @click="completeVisible = false">取 消</el-button>
          <el-button type="primary" :loading="completeSaving" @click="saveComplete">确认完成</el-button>
        </div>
      </template>
    </el-dialog>

    <el-dialog v-model="failVisible" title="标记导出任务失败" width="520px" :close-on-click-modal="false">
      <el-form label-width="100px">
        <el-form-item label="导出单号">
          <el-input :model-value="failTarget?.exportNo ?? ''" disabled />
        </el-form-item>
        <el-form-item label="失败原因" required>
          <el-input
            v-model="failForm.errorMessage"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="请输入失败原因（不超过 1000 个字符）"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="exp-page__footer">
          <el-button @click="failVisible = false">取 消</el-button>
          <el-button type="danger" :loading="failSaving" @click="saveFail">确认标记失败</el-button>
        </div>
      </template>
    </el-dialog>

    <el-drawer v-model="detailVisible" title="导出任务详情" size="820px" @closed="handleDetailClosed">
      <div v-loading="detailLoading" class="exp-page__detail">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="导出单号">{{ textOrDash(detail.exportNo) }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="exportStatusTagType(detail.status)" size="small">
              {{ exportStatusLabel(detail.status) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="导出类型">{{ exportTypeLabel(detail.exportType) }}</el-descriptions-item>
          <el-descriptions-item label="公司ID">{{ textOrDash(detail.companyId) }}</el-descriptions-item>
          <el-descriptions-item label="申请人">{{ textOrDash(detail.operatorId) }}</el-descriptions-item>
          <el-descriptions-item label="申请时间">{{ formatDateTime(detail.requestedAt) }}</el-descriptions-item>
          <el-descriptions-item label="总行数">{{ textOrDash(detail.totalRows) }}</el-descriptions-item>
          <el-descriptions-item label="文件关联ID">{{ textOrDash(detail.fileRelationId) }}</el-descriptions-item>
          <el-descriptions-item label="完成时间">{{ formatDateTime(detail.completedAt) }}</el-descriptions-item>
          <el-descriptions-item label="过期时间">{{ formatDateTime(detail.expireAt) }}</el-descriptions-item>
          <el-descriptions-item label="失败原因" :span="2">
            {{ textOrDash(detail.errorMessage) }}
          </el-descriptions-item>
          <el-descriptions-item label="查询快照" :span="2">
            <pre class="exp-page__json">{{ textOrDash(detail.querySnapshot) }}</pre>
          </el-descriptions-item>
          <el-descriptions-item label="字段配置" :span="2">
            <pre class="exp-page__json">{{ textOrDash(detail.fieldConfig) }}</pre>
          </el-descriptions-item>
          <el-descriptions-item label="权限快照" :span="2">
            <pre class="exp-page__json">{{ textOrDash(detail.permissionSnapshot) }}</pre>
          </el-descriptions-item>
          <el-descriptions-item label="脱敏配置" :span="2">
            <pre class="exp-page__json">{{ textOrDash(detail.maskConfig) }}</pre>
          </el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
        </el-descriptions>
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.exp-page__alert {
  margin-bottom: 12px;
}

.exp-page__filter {
  margin-bottom: 12px;
}

.exp-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.exp-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.exp-page__title {
  font-size: 15px;
  font-weight: 600;
}

.exp-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.exp-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.exp-page__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.exp-page__json {
  margin: 0;
  max-height: 160px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-all;
  font-size: 12px;
  line-height: 1.5;
}
</style>
