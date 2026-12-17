<script setup name="GadReportRunFile" lang="ts">
import { nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  bindReportRunFile,
  getReportRunFile,
  invalidateReportRunFile,
  listReportRunFiles
} from '@/api/gad/report/run-run-file'
import {
  REPORT_RUN_FILE_STATUS_OPTIONS,
  REPORT_RUN_FILE_TYPE_OPTIONS,
  runFileStatusLabel,
  runFileStatusTagType,
  runFileTypeLabel,
  type ReportRunFileVO
} from '@/types/gad/report/run-run-file'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/** GAD-11 报表中心 - 运行结果文件页面（菜单组件 gad/report/run/run-file/index）。 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:report:run-file:list',
  query: 'gad:report:run-file:query',
  add: 'gad:report:run-file:add',
  invalidate: 'gad:report:run-file:invalidate'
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
    if (!/^\d+$/.test(text) || text === '0') {
      callback(new Error(`${label}必须为大于 0 的数字ID`))
      return
    }
    callback()
  }
}

function formatFileSize(value?: number | null): string {
  if (value === null || value === undefined) return '—'
  return `${value} 字节`
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<ReportRunFileVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  reportRunId: '',
  fileType: '',
  fileStatus: ''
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
  const reportRunId = query.reportRunId.trim()
  if (reportRunId !== '' && (!/^\d+$/.test(reportRunId) || reportRunId === '0')) {
    ElMessage.warning('报表运行ID必须为大于 0 的数字ID')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listReportRunFiles({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      reportRunId: reportRunId || undefined,
      fileType: query.fileType || undefined,
      fileStatus: query.fileStatus || undefined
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
  query.reportRunId = ''
  query.fileType = ''
  query.fileStatus = ''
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
const detail = ref<ReportRunFileVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: ReportRunFileVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看运行结果文件详情的权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法查看运行结果文件详情')
    return
  }
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detail.value = null
  detailVisible.value = true
  detailLoading.value = true
  try {
    const result = await getReportRunFile(row.id, companyKey.value)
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

// ---------------------------------------------------------------- 绑定文件

interface BindFormModel {
  reportRunId: string
  fileRelationId: string
  fileType: string
  fileName: string
  fileSize: number | undefined
  expiresAt: string
  reason: string
}

const formVisible = ref(false)
const formSubmitting = ref(false)
const formRef = ref<FormInstance>()

const form = reactive<BindFormModel>({
  reportRunId: '',
  fileRelationId: '',
  fileType: 'EXCEL',
  fileName: '',
  fileSize: undefined,
  expiresAt: '',
  reason: ''
})

function resetForm(): void {
  Object.assign(form, {
    reportRunId: '',
    fileRelationId: '',
    fileType: 'EXCEL',
    fileName: '',
    fileSize: undefined,
    expiresAt: '',
    reason: ''
  })
}

const rules: FormRules = {
  reportRunId: [{ validator: numericIdValidator('报表运行ID', true), trigger: 'blur' }],
  fileRelationId: [{ validator: numericIdValidator('公共附件关系ID', true), trigger: 'blur' }],
  fileType: [{ required: true, message: '请选择文件类型', trigger: 'change' }],
  fileName: [
    { required: true, message: '请输入文件名称', trigger: 'blur' },
    { max: 255, message: '文件名称不能超过 255 个字符', trigger: 'blur' }
  ],
  fileSize: [
    {
      validator: (_rule: unknown, value: number | undefined, callback: (error?: string | Error) => void) => {
        if (value === null || value === undefined) {
          callback()
          return
        }
        if (!Number.isInteger(value) || value < 0) {
          callback(new Error('文件大小必须为大于等于 0 的整数'))
          return
        }
        callback()
      },
      trigger: 'change'
    }
  ],
  expiresAt: [
    {
      validator: (_rule: unknown, value: string | undefined, callback: (error?: string | Error) => void) => {
        const text = (value ?? '').trim()
        if (text === '') {
          callback()
          return
        }
        const time = new Date(text.replace(' ', 'T')).getTime()
        if (Number.isNaN(time)) {
          callback(new Error('下载有效期格式不正确'))
          return
        }
        if (time <= Date.now()) {
          callback(new Error('下载有效期必须晚于当前时间'))
          return
        }
        callback()
      },
      trigger: 'change'
    }
  ],
  reason: [{ max: 1000, message: '操作原因不能超过 1000 个字符', trigger: 'blur' }]
}

async function openBind(): Promise<void> {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有绑定运行结果文件的权限')
    return
  }
  resetForm()
  formVisible.value = true
  await nextTick()
  formRef.value?.clearValidate()
}

async function submitForm(): Promise<void> {
  if (formSubmitting.value) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法绑定运行结果文件')
    return
  }
  if (!formRef.value) return
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  formSubmitting.value = true
  try {
    await bindReportRunFile({
      companyId: companyKey.value,
      reportRunId: form.reportRunId.trim(),
      fileRelationId: form.fileRelationId.trim(),
      fileType: form.fileType as 'EXCEL' | 'PDF' | 'CSV' | 'IMAGE' | 'OTHER',
      fileName: form.fileName.trim(),
      fileSize: form.fileSize ?? null,
      expiresAt: form.expiresAt.trim() || null,
      reason: form.reason.trim() || null
    })
    ElMessage.success('运行结果文件已绑定')
    formVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 停用

const invalidateVisible = ref(false)
const invalidateRow = ref<ReportRunFileVO | null>(null)
const invalidateSubmitting = ref(false)
const invalidateReason = ref('')

function openInvalidate(row: ReportRunFileVO): void {
  if (!hasPermission(PERM.invalidate)) {
    ElMessage.warning('当前用户没有停用运行结果文件的权限')
    return
  }
  invalidateRow.value = row
  invalidateReason.value = ''
  invalidateVisible.value = true
}

async function submitInvalidate(): Promise<void> {
  if (invalidateSubmitting.value || !invalidateRow.value) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法停用运行结果文件')
    return
  }
  if (invalidateReason.value.trim().length > 1000) {
    ElMessage.warning('操作原因不能超过 1000 个字符')
    return
  }
  invalidateSubmitting.value = true
  try {
    await invalidateReportRunFile(invalidateRow.value.id, companyKey.value, {
      reason: invalidateReason.value.trim() || null
    })
    ElMessage.success('运行结果文件已停用')
    invalidateVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    invalidateSubmitting.value = false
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
  invalidateVisible.value = false
  invalidateRow.value = null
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
  <div class="run-file-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="info"
      :closable="false"
      show-icon
      class="run-file-page__alert"
      title="当前未解析到公司上下文，无法查询或维护运行结果文件。请先选择公司后再操作。"
    />

    <el-card shadow="never" class="run-file-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="报表运行ID">
          <el-input v-model="query.reportRunId" placeholder="数字ID" clearable style="width: 130px" />
        </el-form-item>
        <el-form-item label="文件类型">
          <el-select v-model="query.fileType" placeholder="全部" clearable style="width: 140px">
            <el-option
              v-for="item in REPORT_RUN_FILE_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="文件状态">
          <el-select v-model="query.fileStatus" placeholder="全部" clearable style="width: 140px">
            <el-option
              v-for="item in REPORT_RUN_FILE_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" @click="handleQuery">查询</el-button>
          <el-button @click="resetQuery">重置</el-button>
          <el-button v-if="hasPermission(PERM.add)" type="primary" plain @click="openBind">
            绑定结果文件
          </el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never">
      <div class="run-file-page__toolbar">
        <span class="run-file-page__title">运行结果文件</span>
      </div>
      <el-table v-loading="loading" :data="rows" border empty-text="暂无运行结果文件">
        <el-table-column label="报表运行ID" prop="reportRunId" width="120" align="center" />
        <el-table-column label="附件关系ID" prop="fileRelationId" width="120" align="center" />
        <el-table-column label="文件类型" width="100" align="center">
          <template #default="{ row }">{{ runFileTypeLabel(row.fileType) }}</template>
        </el-table-column>
        <el-table-column label="文件名称" prop="fileName" min-width="220" show-overflow-tooltip />
        <el-table-column label="文件大小" width="140" align="right">
          <template #default="{ row }">{{ formatFileSize(row.fileSize) }}</template>
        </el-table-column>
        <el-table-column label="文件状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="runFileStatusTagType(row.fileStatus)" size="small">
              {{ runFileStatusLabel(row.fileStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="下载有效期" width="165" align="center">
          <template #default="{ row }">{{ formatDateTime(row.expiresAt) }}</template>
        </el-table-column>
        <el-table-column label="已过期" width="90" align="center">
          <template #default="{ row }">
            <el-tag v-if="row.expired === true" type="danger" size="small">已过期</el-tag>
            <el-tag v-else-if="row.expired === false" type="success" size="small">有效</el-tag>
            <span v-else>—</span>
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="165" align="center">
          <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column
          v-if="hasPermission(PERM.query) || hasPermission(PERM.invalidate)"
          label="操作"
          width="150"
          fixed="right"
          align="center"
        >
          <template #default="{ row }">
            <el-button v-if="hasPermission(PERM.query)" link type="primary" @click="openDetail(row)">
              详情
            </el-button>
            <el-button
              v-if="hasPermission(PERM.invalidate) && row.fileStatus === 'ACTIVE'"
              link
              type="danger"
              @click="openInvalidate(row)"
            >
              停用
            </el-button>
          </template>
        </el-table-column>
      </el-table>
      <div class="run-file-page__pagination">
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

    <el-drawer v-model="formVisible" title="绑定运行结果文件" size="620px" append-to-body>
      <div class="run-file-page__form">
        <el-form ref="formRef" :model="form" :rules="rules" label-width="130px">
          <el-form-item label="报表运行ID" prop="reportRunId">
            <el-input v-model="form.reportRunId" maxlength="19" placeholder="仅执行成功的运行可绑定" style="width: 240px" />
          </el-form-item>
          <el-form-item label="附件关系ID" prop="fileRelationId">
            <el-input v-model="form.fileRelationId" maxlength="19" placeholder="公共附件关系ID" style="width: 240px" />
          </el-form-item>
          <el-form-item label="文件类型" prop="fileType">
            <el-select v-model="form.fileType" style="width: 180px">
              <el-option
                v-for="item in REPORT_RUN_FILE_TYPE_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="文件名称" prop="fileName">
            <el-input v-model="form.fileName" maxlength="255" placeholder="请输入文件名称" />
          </el-form-item>
          <el-form-item label="文件大小(字节)" prop="fileSize">
            <el-input-number
              v-model="form.fileSize"
              :min="0"
              :step="1"
              :precision="0"
              controls-position="right"
              placeholder="选填"
              style="width: 200px"
            />
          </el-form-item>
          <el-form-item label="下载有效期" prop="expiresAt">
            <el-date-picker
              v-model="form.expiresAt"
              type="datetime"
              value-format="YYYY-MM-DD HH:mm:ss"
              placeholder="选填，必须晚于当前时间"
              style="width: 230px"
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
        <div class="run-file-page__footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="formSubmitting" @click="submitForm">绑 定</el-button>
        </div>
      </template>
    </el-drawer>

    <el-drawer v-model="detailVisible" title="运行结果文件详情" size="700px" append-to-body>
      <div v-loading="detailLoading">
        <template v-if="detail">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="报表运行ID">{{ detail.reportRunId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="附件关系ID">{{ detail.fileRelationId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="文件类型">{{ runFileTypeLabel(detail.fileType) }}</el-descriptions-item>
            <el-descriptions-item label="文件名称">{{ detail.fileName || '—' }}</el-descriptions-item>
            <el-descriptions-item label="文件大小">
              {{ formatFileSize(detail.fileSize) }}
            </el-descriptions-item>
            <el-descriptions-item label="文件状态">
              <el-tag :type="runFileStatusTagType(detail.fileStatus)" size="small">
                {{ runFileStatusLabel(detail.fileStatus) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="下载有效期">
              {{ formatDateTime(detail.expiresAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="是否过期">
              {{ detail.expired === true ? '已过期' : detail.expired === false ? '有效' : '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="创建时间">
              {{ formatDateTime(detail.createdAt) }}
            </el-descriptions-item>
          </el-descriptions>
        </template>
        <el-empty v-else-if="!detailLoading" description="暂无详情" />
      </div>
    </el-drawer>

    <el-dialog
      v-model="invalidateVisible"
      title="停用运行结果文件"
      width="500px"
      append-to-body
      :close-on-click-modal="false"
    >
      <p class="run-file-page__tip">
        文件名称：{{ invalidateRow?.fileName || '—' }}。停用后文件状态变更为已失效，不可恢复。
      </p>
      <el-form label-width="90px" @submit.prevent>
        <el-form-item label="操作原因">
          <el-input
            v-model="invalidateReason"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="选填"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="invalidateVisible = false">取 消</el-button>
        <el-button type="danger" :loading="invalidateSubmitting" @click="submitInvalidate">
          确认停用
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.run-file-page__alert {
  margin-bottom: 12px;
}

.run-file-page__filter {
  margin-bottom: 12px;
}

.run-file-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.run-file-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.run-file-page__title {
  font-size: 15px;
  font-weight: 600;
}

.run-file-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.run-file-page__form {
  padding: 0 12px;
}

.run-file-page__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.run-file-page__tip {
  margin: 0 0 12px;
  font-size: 13px;
  color: var(--el-text-color-regular);
}
</style>
