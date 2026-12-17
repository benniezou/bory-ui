<script setup name="GadAffairAffairHistory" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import {
  bindAffairFile,
  getAffairHistory,
  listAffairFiles,
  listAffairHistories,
  unbindAffairFile
} from '@/api/gad/affair/affair-history'
import {
  AFFAIR_BUSINESS_TYPE_OPTIONS,
  AFFAIR_CHANGE_TYPE_OPTIONS,
  AFFAIR_FILE_CATEGORY_OPTIONS,
  affairBusinessTypeLabel,
  affairChangeTypeLabel,
  affairChangeTypeTagType,
  affairFileCategoryLabel,
  affairFileRelationStatusLabel,
  affairFileRelationStatusTagType,
  type AffairFileVO,
  type AffairHistoryVO
} from '@/types/gad/affair/affair-history'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/** GAD-09 行政事务 - 行政事务档案页面（菜单组件 gad/affair/affair-history/index）。 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:affair:history:list',
  query: 'gad:affair:history:query',
  fileBind: 'gad:affair:history:filebind',
  fileUnbind: 'gad:affair:history:fileunbind'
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

async function confirmAction(message: string, title: string): Promise<boolean> {
  try {
    await ElMessageBox.confirm(message, title, {
      type: 'warning',
      confirmButtonText: '确认',
      cancelButtonText: '取消'
    })
    return true
  } catch {
    return false
  }
}

function formatSnapshot(value?: string | null): string {
  if (value === null || value === undefined || value.trim() === '') return '—'
  try {
    const parsed = JSON.parse(value)
    return JSON.stringify(parsed, null, 2)
  } catch {
    return value
  }
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<AffairHistoryVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  businessType: '',
  businessId: '',
  changeType: '',
  operatorId: '',
  operatedFrom: '',
  operatedTo: ''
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
  const businessId = query.businessId.trim()
  if (businessId !== '' && !/^\d+$/.test(businessId)) {
    ElMessage.warning('业务ID必须为数字')
    return
  }
  const operatorId = query.operatorId.trim()
  if (operatorId !== '' && !/^\d+$/.test(operatorId)) {
    ElMessage.warning('操作人ID必须为数字')
    return
  }
  if (query.operatedFrom && query.operatedTo && query.operatedFrom > query.operatedTo) {
    ElMessage.warning('操作开始时间不能晚于结束时间')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listAffairHistories({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      businessType: query.businessType || undefined,
      businessId: businessId || undefined,
      changeType: query.changeType || undefined,
      operatorId: operatorId || undefined,
      operatedFrom: query.operatedFrom || undefined,
      operatedTo: query.operatedTo || undefined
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
  query.businessType = ''
  query.businessId = ''
  query.changeType = ''
  query.operatorId = ''
  query.operatedFrom = ''
  query.operatedTo = ''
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
const detail = ref<AffairHistoryVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: AffairHistoryVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看行政事务档案详情的权限')
    return
  }
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detail.value = null
  detailVisible.value = true
  detailLoading.value = true
  try {
    const result = await getAffairHistory(row.id, companyKey.value)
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

// ---------------------------------------------------------------- 附件绑定

const filesVisible = ref(false)
const filesLoading = ref(false)
const filesSubmitting = ref(false)
const filesTarget = ref<AffairHistoryVO | null>(null)
const fileRows = ref<AffairFileVO[]>([])
const bindFileRelationId = ref('')
const bindFileCategory = ref('')
const bindIsCover = ref(0)
let filesRequestSeq = 0

function openFiles(row: AffairHistoryVO): void {
  if (!row.businessType || !row.businessId) {
    ElMessage.warning('当前记录缺少业务类型或业务ID，无法维护附件')
    return
  }
  filesTarget.value = row
  fileRows.value = []
  bindFileRelationId.value = ''
  bindFileCategory.value = ''
  bindIsCover.value = 0
  filesVisible.value = true
  void loadFiles()
}

async function loadFiles(): Promise<void> {
  const target = filesTarget.value
  if (!target || !target.businessType || !target.businessId) return
  const seq = filesRequestSeq + 1
  filesRequestSeq = seq
  filesLoading.value = true
  try {
    const result = await listAffairFiles(companyKey.value, target.businessType, target.businessId)
    if (seq !== filesRequestSeq) return
    fileRows.value = result
  } catch (error) {
    if (seq !== filesRequestSeq) return
    fileRows.value = []
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === filesRequestSeq) filesLoading.value = false
  }
}

async function submitBindFile(): Promise<void> {
  if (filesSubmitting.value) return
  const target = filesTarget.value
  if (!target || !target.businessType || !target.businessId) return
  const fileRelationId = bindFileRelationId.value.trim()
  if (fileRelationId === '') {
    ElMessage.warning('请输入文件关系ID')
    return
  }
  if (!/^\d+$/.test(fileRelationId)) {
    ElMessage.warning('文件关系ID必须为数字')
    return
  }
  if (bindFileCategory.value === '') {
    ElMessage.warning('请选择附件分类')
    return
  }
  filesSubmitting.value = true
  try {
    await bindAffairFile({
      companyId: companyKey.value,
      businessType: target.businessType,
      businessId: target.businessId,
      fileRelationId,
      fileCategory: bindFileCategory.value,
      isCover: bindIsCover.value
    })
    ElMessage.success('附件已绑定')
    bindFileRelationId.value = ''
    bindFileCategory.value = ''
    bindIsCover.value = 0
    await loadFiles()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    filesSubmitting.value = false
  }
}

async function handleUnbindFile(file: AffairFileVO): Promise<void> {
  if (!hasPermission(PERM.fileUnbind)) {
    ElMessage.warning('当前用户没有解除附件绑定的权限')
    return
  }
  const target = filesTarget.value
  if (!target || !target.businessType || !target.businessId) return
  if (!file.fileRelationId) {
    ElMessage.warning('该附件记录缺少文件关系ID，无法解除绑定')
    return
  }
  const ok = await confirmAction(
    `确认解除附件（文件关系ID ${file.fileRelationId}，分类 ${affairFileCategoryLabel(file.fileCategory)}）与当前业务的绑定？`,
    '解除附件绑定'
  )
  if (!ok) return
  try {
    await unbindAffairFile({
      companyId: companyKey.value,
      businessType: target.businessType,
      businessId: target.businessId,
      fileRelationId: file.fileRelationId
    })
    ElMessage.success('附件绑定已解除')
    await loadFiles()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  }
}

watch(filesVisible, (visible: boolean) => {
  if (!visible) {
    filesRequestSeq += 1
    filesLoading.value = false
    filesSubmitting.value = false
    filesTarget.value = null
    fileRows.value = []
    bindFileRelationId.value = ''
    bindFileCategory.value = ''
    bindIsCover.value = 0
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
  filesRequestSeq += 1
  filesVisible.value = false
  filesLoading.value = false
  filesTarget.value = null
  fileRows.value = []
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
  <div class="history-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="info"
      :closable="false"
      show-icon
      class="history-page__alert"
      title="当前未解析到公司上下文，无法查询行政事务档案。请先选择公司后再操作。"
    />

    <el-card shadow="never" class="history-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="业务类型">
          <el-select v-model="query.businessType" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in AFFAIR_BUSINESS_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="业务ID">
          <el-input
            v-model="query.businessId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 130px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="变更类型">
          <el-select v-model="query.changeType" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in AFFAIR_CHANGE_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="操作人ID">
          <el-input
            v-model="query.operatorId"
            clearable
            maxlength="19"
            placeholder="员工ID"
            style="width: 130px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="操作时间">
          <el-date-picker
            v-model="query.operatedFrom"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="开始时间"
            style="width: 175px"
          />
          <span class="history-page__range-sep">至</span>
          <el-date-picker
            v-model="query.operatedTo"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="结束时间"
            style="width: 175px"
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
        <div class="history-page__toolbar">
          <span class="history-page__title">行政事务档案</span>
        </div>
      </template>

      <el-table v-loading="loading" :data="rows" border stripe row-key="id" empty-text="暂无档案记录">
        <el-table-column label="业务类型" width="110" align="center">
          <template #default="{ row }">
            {{ affairBusinessTypeLabel(row.businessType) }}
          </template>
        </el-table-column>
        <el-table-column label="业务ID" prop="businessId" width="110" align="center">
          <template #default="{ row }">
            {{ row.businessId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="变更类型" width="95" align="center">
          <template #default="{ row }">
            <el-tag :type="affairChangeTypeTagType(row.changeType)" size="small">
              {{ affairChangeTypeLabel(row.changeType) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="变更原因" prop="changeReason" min-width="200" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.changeReason || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="操作人ID" width="110" align="center">
          <template #default="{ row }">
            {{ row.operatorId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="操作时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.operatedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="160" fixed="right">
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
              v-if="hasPermission(PERM.fileBind) || hasPermission(PERM.fileUnbind)"
              link
              type="warning"
              size="small"
              :disabled="!row.businessType || !row.businessId"
              @click="openFiles(row)"
            >
              附件
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="history-page__pagination">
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

    <el-drawer v-model="detailVisible" title="行政事务档案详情" size="720px" append-to-body>
      <div v-loading="detailLoading">
        <template v-if="detail">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="业务类型">
              {{ affairBusinessTypeLabel(detail.businessType) }}
            </el-descriptions-item>
            <el-descriptions-item label="业务ID">
              {{ detail.businessId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="变更类型">
              <el-tag :type="affairChangeTypeTagType(detail.changeType)" size="small">
                {{ affairChangeTypeLabel(detail.changeType) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="操作人ID">
              {{ detail.operatorId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="操作时间">
              {{ formatDateTime(detail.operatedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="创建时间">
              {{ formatDateTime(detail.createdAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="公司ID">
              {{ detail.companyId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="记录ID">
              {{ detail.id || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="变更原因" :span="2">
              {{ detail.changeReason || '—' }}
            </el-descriptions-item>
          </el-descriptions>

          <div class="history-detail__section">
            <h4 class="history-detail__title">变更前快照</h4>
            <pre class="history-detail__snapshot">{{ formatSnapshot(detail.beforeSnapshot) }}</pre>
          </div>
          <div class="history-detail__section">
            <h4 class="history-detail__title">变更后快照</h4>
            <pre class="history-detail__snapshot">{{ formatSnapshot(detail.afterSnapshot) }}</pre>
          </div>
        </template>
        <el-empty v-else-if="!detailLoading" description="暂无详情" />
      </div>
    </el-drawer>

    <el-drawer
      v-model="filesVisible"
      title="业务附件管理"
      size="760px"
      append-to-body
      :close-on-click-modal="false"
    >
      <div class="history-files">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="history-files__alert"
          :title="`业务对象：${affairBusinessTypeLabel(filesTarget?.businessType)} #${filesTarget?.businessId || '—'}；仅展示有效（ACTIVE）附件，同一文件重复绑定将被后端拒绝。`"
        />

        <el-form v-if="hasPermission(PERM.fileBind)" :inline="true" class="history-files__bind" @submit.prevent="submitBindFile">
          <el-form-item label="文件关系ID" required>
            <el-input
              v-model="bindFileRelationId"
              maxlength="19"
              placeholder="数字ID"
              style="width: 150px"
              @keyup.enter="submitBindFile"
            />
          </el-form-item>
          <el-form-item label="附件分类" required>
            <el-select v-model="bindFileCategory" placeholder="请选择" style="width: 140px">
              <el-option
                v-for="item in AFFAIR_FILE_CATEGORY_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="是否封面">
            <el-select v-model="bindIsCover" style="width: 100px">
              <el-option label="否" :value="0" />
              <el-option label="是" :value="1" />
            </el-select>
          </el-form-item>
          <el-form-item>
            <el-button type="primary" :loading="filesSubmitting" @click="submitBindFile">
              绑定附件
            </el-button>
          </el-form-item>
        </el-form>

        <el-table v-loading="filesLoading" :data="fileRows" border size="small" empty-text="暂无有效附件">
          <el-table-column label="文件关系ID" prop="fileRelationId" min-width="130" show-overflow-tooltip />
          <el-table-column label="附件分类" width="110" align="center">
            <template #default="{ row }">
              {{ affairFileCategoryLabel(row.fileCategory) }}
            </template>
          </el-table-column>
          <el-table-column label="是否封面" width="90" align="center">
            <template #default="{ row }">
              {{ row.isCover === 1 ? '是' : '否' }}
            </template>
          </el-table-column>
          <el-table-column label="绑定状态" width="95" align="center">
            <template #default="{ row }">
              <el-tag :type="affairFileRelationStatusTagType(row.relationStatus)" size="small">
                {{ affairFileRelationStatusLabel(row.relationStatus) }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="绑定时间" width="165">
            <template #default="{ row }">
              {{ formatDateTime(row.createdAt) }}
            </template>
          </el-table-column>
          <el-table-column v-if="hasPermission(PERM.fileUnbind)" label="操作" width="100" align="center">
            <template #default="{ row }">
              <el-button
                link
                type="danger"
                size="small"
                :disabled="row.relationStatus !== 'ACTIVE'"
                @click="handleUnbindFile(row)"
              >
                解除绑定
              </el-button>
            </template>
          </el-table-column>
        </el-table>
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.history-page__alert {
  margin-bottom: 12px;
}

.history-page__filter {
  margin-bottom: 12px;
}

.history-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.history-page__range-sep {
  margin: 0 6px;
  color: var(--el-text-color-secondary);
}

.history-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.history-page__title {
  font-size: 15px;
  font-weight: 600;
}

.history-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.history-detail__section {
  margin-top: 16px;
}

.history-detail__title {
  margin: 0 0 8px;
  font-size: 14px;
  font-weight: 600;
}

.history-detail__snapshot {
  margin: 0;
  padding: 10px 12px;
  max-height: 280px;
  overflow: auto;
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-all;
  background: var(--el-fill-color-light);
  border-radius: 4px;
}

.history-files {
  padding: 0 12px;
}

.history-files__alert {
  margin-bottom: 12px;
}

.history-files__bind {
  margin-bottom: 4px;
}

.history-files__bind :deep(.el-form-item) {
  margin-bottom: 12px;
}
</style>
