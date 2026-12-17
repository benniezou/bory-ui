<script setup name="GadReportCatalogDefinition" lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import {
  changeReportDefinitionStatus,
  getReportDefinition,
  listReportDefinitions,
  newReportDefinitionVersion,
  publishReportDefinition
} from '@/api/gad/report/catalog-definition'
import {
  DEFINITION_SCOPE_OPTIONS,
  REPORT_DEFINITION_STATUS_OPTIONS,
  REPORT_DOMAIN_OPTIONS,
  REPORT_TYPE_OPTIONS,
  allowedDefinitionTargets,
  canEditDefinition,
  canNewVersionDefinition,
  canPublishDefinition,
  definitionScopeLabel,
  definitionStatusLabel,
  definitionStatusTagType,
  reportTypeLabel,
  type ReportDefinitionScopeType,
  type ReportDefinitionStatus,
  type ReportDefinitionVO,
  type ReportType
} from '@/types/gad/report/catalog-definition'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'
import DefinitionForm from './components/DefinitionForm.vue'
import DefinitionDetail from './components/DefinitionDetail.vue'

/**
 * GAD-11 报表定义列表页（菜单组件 gad/report/catalog/definition/index）。
 *
 * - 列表按公司上下文查询，含集团公共与本公司专属报表定义；
 * - 草稿可编辑/发布，已生效或已停用可版本升级，状态按规则流转（可归档）；
 * - 发布/升级/状态变更均记录原因并携带幂等键。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:report:definition:list',
  query: 'gad:report:definition:query',
  add: 'gad:report:definition:add',
  edit: 'gad:report:definition:edit',
  publish: 'gad:report:definition:publish',
  status: 'gad:report:definition:status',
  newVersion: 'gad:report:definition:new-version'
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
const rows = ref<ReportDefinitionVO[]>([])
const total = ref(0)

const query = reactive<{
  pageNum: number
  pageSize: number
  keyword: string
  scopeType: ReportDefinitionScopeType | ''
  categoryId: string
  reportType: ReportType | ''
  reportDomain: string
  reportStatus: ReportDefinitionStatus | ''
  permissionCode: string
}>({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  scopeType: '',
  categoryId: '',
  reportType: '',
  reportDomain: '',
  reportStatus: '',
  permissionCode: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const categoryId = query.categoryId.trim()
  if (categoryId !== '' && !/^[1-9]\d*$/.test(categoryId)) {
    ElMessage.warning('报表分类ID必须为正整数')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listReportDefinitions({
      companyId: companyKey.value,
      scopeType: query.scopeType || undefined,
      categoryId: categoryId || undefined,
      reportType: query.reportType || undefined,
      reportDomain: query.reportDomain || undefined,
      reportStatus: query.reportStatus || undefined,
      permissionCode: query.permissionCode.trim() || undefined,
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
  query.scopeType = ''
  query.categoryId = ''
  query.reportType = ''
  query.reportDomain = ''
  query.reportStatus = ''
  query.permissionCode = ''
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
    ElMessage.warning('当前用户没有新增报表定义权限')
    return
  }
  formMode.value = 'create'
  currentId.value = undefined
  formVisible.value = true
}

function openEdit(row: ReportDefinitionVO): void {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑报表定义权限')
    return
  }
  if (!canEditDefinition(row.reportStatus)) {
    ElMessage.warning('仅草稿(DRAFT)状态的报表定义可编辑')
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
const detail = ref<ReportDefinitionVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getReportDefinition(detailId.value, companyKey.value)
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

async function openDetail(row: ReportDefinitionVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看报表定义详情的权限')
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

// ---------------------------------------------------------------- 发布

const publishVisible = ref(false)
const publishSubmitting = ref(false)
const publishTarget = ref<ReportDefinitionVO | null>(null)
const publishReason = ref('')

function openPublish(row: ReportDefinitionVO): void {
  if (!hasPermission(PERM.publish)) {
    ElMessage.warning('当前用户没有发布报表定义权限')
    return
  }
  if (!canPublishDefinition(row.reportStatus)) {
    ElMessage.warning('仅草稿(DRAFT)状态的报表定义可发布')
    return
  }
  publishTarget.value = row
  publishReason.value = ''
  publishVisible.value = true
}

function handlePublishVisibleChange(value: boolean): void {
  publishVisible.value = value
  if (!value) {
    publishTarget.value = null
  }
}

async function submitPublish(): Promise<void> {
  if (publishSubmitting.value) return
  const target = publishTarget.value
  if (!target) return
  if (publishReason.value.trim().length > 1000) {
    ElMessage.warning('发布原因不能超过 1000 个字符')
    return
  }
  publishSubmitting.value = true
  try {
    await publishReportDefinition(target.id, {
      companyId: companyKey.value,
      reason: publishReason.value.trim() || null
    })
    ElMessage.success('报表定义已发布')
    publishVisible.value = false
    await getList()
    if (detailVisible.value && detailId.value === target.id) {
      await loadDetail()
    }
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    publishSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 版本升级

const newVersionVisible = ref(false)
const newVersionSubmitting = ref(false)
const newVersionTarget = ref<ReportDefinitionVO | null>(null)
const newVersionReason = ref('')

function openNewVersion(row: ReportDefinitionVO): void {
  if (!hasPermission(PERM.newVersion)) {
    ElMessage.warning('当前用户没有报表定义版本升级权限')
    return
  }
  if (!canNewVersionDefinition(row.reportStatus)) {
    ElMessage.warning('仅已生效(ACTIVE)或已停用(INACTIVE)的报表定义允许升级版本')
    return
  }
  newVersionTarget.value = row
  newVersionReason.value = ''
  newVersionVisible.value = true
}

function handleNewVersionVisibleChange(value: boolean): void {
  newVersionVisible.value = value
  if (!value) {
    newVersionTarget.value = null
  }
}

async function submitNewVersion(): Promise<void> {
  if (newVersionSubmitting.value) return
  const target = newVersionTarget.value
  if (!target) return
  if (newVersionReason.value.trim().length > 1000) {
    ElMessage.warning('升级原因不能超过 1000 个字符')
    return
  }
  newVersionSubmitting.value = true
  try {
    await newReportDefinitionVersion(target.id, {
      companyId: companyKey.value,
      reason: newVersionReason.value.trim() || null
    })
    ElMessage.success(`报表定义已升级为 V${(target.version ?? 1) + 1} 草稿`)
    newVersionVisible.value = false
    await getList()
    if (detailVisible.value && detailId.value === target.id) {
      await loadDetail()
    }
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    newVersionSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 状态变更

const statusVisible = ref(false)
const statusSubmitting = ref(false)
const statusTarget = ref<ReportDefinitionVO | null>(null)
const statusForm = reactive<{ targetStatus: ReportDefinitionStatus | ''; reason: string }>({
  targetStatus: '',
  reason: ''
})

const statusTargetOptions = computed<Array<{ value: ReportDefinitionStatus; label: string }>>(() =>
  allowedDefinitionTargets(statusTarget.value?.reportStatus).map((value) => ({
    value,
    label: definitionStatusLabel(value)
  }))
)

function openStatus(row: ReportDefinitionVO): void {
  if (!hasPermission(PERM.status)) {
    ElMessage.warning('当前用户没有报表定义状态变更权限')
    return
  }
  const allowed = allowedDefinitionTargets(row.reportStatus)
  if (allowed.length === 0) {
    ElMessage.warning('当前报表定义状态不可变更')
    return
  }
  statusTarget.value = row
  statusForm.targetStatus = allowed[0]
  statusForm.reason = ''
  statusVisible.value = true
}

function handleStatusVisibleChange(value: boolean): void {
  statusVisible.value = value
  if (!value) {
    statusTarget.value = null
  }
}

async function submitStatus(): Promise<void> {
  if (statusSubmitting.value) return
  const target = statusTarget.value
  if (!target) return
  if (!statusForm.targetStatus) {
    ElMessage.warning('请选择目标状态')
    return
  }
  if (statusForm.reason.trim().length > 1000) {
    ElMessage.warning('状态变更原因不能超过 1000 个字符')
    return
  }
  statusSubmitting.value = true
  try {
    await changeReportDefinitionStatus(target.id, {
      companyId: companyKey.value,
      targetStatus: statusForm.targetStatus,
      reason: statusForm.reason.trim() || null
    })
    ElMessage.success('报表定义状态已变更')
    statusVisible.value = false
    await getList()
    if (detailVisible.value && detailId.value === target.id) {
      await loadDetail()
    }
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    statusSubmitting.value = false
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
  publishVisible.value = false
  publishTarget.value = null
  newVersionVisible.value = false
  newVersionTarget.value = null
  statusVisible.value = false
  statusTarget.value = null
  if (value !== '') {
    void getList()
  }
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="report-definition-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="report-definition-page__alert"
      title="当前未解析到公司上下文，无法查询报表定义，请先选择公司。"
    />

    <el-card shadow="never" class="report-definition-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="64"
            placeholder="报表编码/名称"
            style="width: 180px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="归属范围">
          <el-select v-model="query.scopeType" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in DEFINITION_SCOPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="分类ID">
          <el-input
            v-model="query.categoryId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 110px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="报表类型">
          <el-select v-model="query.reportType" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in REPORT_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="业务域">
          <el-select v-model="query.reportDomain" clearable placeholder="全部" style="width: 170px">
            <el-option
              v-for="item in REPORT_DOMAIN_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.reportStatus" clearable placeholder="全部" style="width: 110px">
            <el-option
              v-for="item in REPORT_DEFINITION_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="权限编码">
          <el-input
            v-model="query.permissionCode"
            clearable
            maxlength="128"
            placeholder="权限编码"
            style="width: 170px"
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
        <div class="report-definition-page__toolbar">
          <span class="report-definition-page__title">报表定义</span>
          <div class="report-definition-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增报表定义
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
        empty-text="暂无报表定义"
      >
        <el-table-column label="报表编码" prop="reportCode" min-width="150" show-overflow-tooltip />
        <el-table-column label="报表名称" prop="reportName" min-width="170" show-overflow-tooltip />
        <el-table-column label="归属范围" width="100" align="center">
          <template #default="{ row }">
            {{ definitionScopeLabel(row.scopeType) }}
          </template>
        </el-table-column>
        <el-table-column label="报表类型" width="100" align="center">
          <template #default="{ row }">
            {{ reportTypeLabel(row.reportType) }}
          </template>
        </el-table-column>
        <el-table-column label="业务域" width="100" align="center">
          <template #default="{ row }">
            {{ row.reportDomain || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="权限编码" min-width="170" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.permissionCode || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="版本" width="80" align="center">
          <template #default="{ row }">
            V{{ row.version ?? 1 }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="definitionStatusTagType(row.reportStatus)" size="small">
              {{ definitionStatusLabel(row.reportStatus) }}
            </el-tag>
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
        <el-table-column label="操作" width="330" fixed="right">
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
              v-if="hasPermission(PERM.edit) && canEditDefinition(row.reportStatus)"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.publish) && canPublishDefinition(row.reportStatus)"
              link
              type="success"
              size="small"
              @click="openPublish(row)"
            >
              发布
            </el-button>
            <el-button
              v-if="hasPermission(PERM.newVersion) && canNewVersionDefinition(row.reportStatus)"
              link
              type="primary"
              size="small"
              @click="openNewVersion(row)"
            >
              版本升级
            </el-button>
            <el-button
              v-if="hasPermission(PERM.status) && allowedDefinitionTargets(row.reportStatus).length > 0"
              link
              type="warning"
              size="small"
              @click="openStatus(row)"
            >
              状态变更
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="report-definition-page__pagination">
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

    <DefinitionForm
      v-model="formVisible"
      :mode="formMode"
      :record-id="currentId"
      :company-id="companyKey"
      @saved="handleSaved"
    />

    <DefinitionDetail
      :model-value="detailVisible"
      :detail="detail"
      :loading="detailLoading"
      @update:model-value="handleDetailVisibleChange"
    />

    <el-dialog
      :model-value="publishVisible"
      title="发布报表定义"
      width="540px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handlePublishVisibleChange"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="report-definition-page__dialog-alert"
        :title="`确认发布报表定义「${publishTarget?.reportName ?? ''}」（V${publishTarget?.version ?? 1}）？发布时校验分类存在且引用数据集（如有）已生效(ACTIVE)。`"
      />
      <el-form label-width="90px">
        <el-form-item label="发布原因">
          <el-input
            v-model="publishReason"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="选填，留空由后端记录默认原因"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="publishVisible = false">取 消</el-button>
        <el-button type="primary" :loading="publishSubmitting" @click="submitPublish">
          确认发布
        </el-button>
      </template>
    </el-dialog>

    <el-dialog
      :model-value="newVersionVisible"
      title="报表定义版本升级"
      width="560px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleNewVersionVisibleChange"
    >
      <el-alert
        type="warning"
        :closable="false"
        show-icon
        class="report-definition-page__dialog-alert"
        :title="`确认将报表定义「${newVersionTarget?.reportName ?? ''}」由 V${newVersionTarget?.version ?? 1} 升级为 V${(newVersionTarget?.version ?? 1) + 1}？升级后状态回到草稿(DRAFT)并清空发布信息，同时生成版本快照，需重新发布后生效。`"
      />
      <el-form label-width="90px">
        <el-form-item label="升级原因">
          <el-input
            v-model="newVersionReason"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="选填，留空由后端记录默认原因"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="newVersionVisible = false">取 消</el-button>
        <el-button type="primary" :loading="newVersionSubmitting" @click="submitNewVersion">
          确认升级
        </el-button>
      </template>
    </el-dialog>

    <el-dialog
      :model-value="statusVisible"
      title="报表定义状态变更"
      width="520px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleStatusVisibleChange"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="report-definition-page__dialog-alert"
        :title="`当前报表定义「${statusTarget?.reportName ?? ''}」状态为「${definitionStatusLabel(statusTarget?.reportStatus)}」，请选择目标状态（归档后不可恢复）。`"
      />
      <el-form label-width="90px">
        <el-form-item label="目标状态" required>
          <el-select v-model="statusForm.targetStatus" placeholder="请选择" style="width: 220px">
            <el-option
              v-for="item in statusTargetOptions"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="变更原因">
          <el-input
            v-model="statusForm.reason"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="选填，说明状态变更原因"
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
.report-definition-page__alert {
  margin-bottom: 12px;
}

.report-definition-page__filter {
  margin-bottom: 12px;
}

.report-definition-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.report-definition-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.report-definition-page__title {
  font-size: 15px;
  font-weight: 600;
}

.report-definition-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.report-definition-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.report-definition-page__dialog-alert {
  margin-bottom: 12px;
}
</style>
