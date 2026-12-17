<script setup name="GadCanteenMealImportLine" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  createCanteenMealImportLine,
  getCanteenMealImportLine,
  listCanteenMealImportLines,
  updateCanteenMealImportLine
} from '@/api/gad/canteen/meal/meal-import-line'
import {
  CANTEEN_MEAL_IMPORT_LINE_STATUS_OPTIONS,
  mealImportLineStatusLabel,
  mealImportLineStatusTagType,
  type CanteenMealImportLineVO
} from '@/types/gad/canteen/meal/meal-import-line'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-07 员工餐厅就餐导入明细页（菜单组件 gad/canteen/meal/meal-import-line/index）。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:canteen:meal-import-line:list',
  query: 'gad:canteen:meal-import-line:query',
  add: 'gad:canteen:meal-import-line:add',
  edit: 'gad:canteen:meal-import-line:edit'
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

function isNumericId(value: string): boolean {
  return /^\d+$/.test(value)
}

function isJsonObjectText(text: string): boolean {
  try {
    const parsed: unknown = JSON.parse(text)
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
  } catch {
    return false
  }
}

function prettyJson(text?: string | null): string {
  if (!text) return '—'
  try {
    return JSON.stringify(JSON.parse(text), null, 2)
  } catch {
    return text
  }
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<CanteenMealImportLineVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  batchId: '',
  lineStatus: '',
  keyword: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const batchId = query.batchId.trim()
  if (batchId === '') {
    rows.value = []
    total.value = 0
    return
  }
  if (!isNumericId(batchId)) {
    ElMessage.warning('导入批次ID必须为数字')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listCanteenMealImportLines({
      companyId: companyKey.value,
      batchId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      lineStatus: query.lineStatus || undefined,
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
  const batchId = query.batchId.trim()
  if (batchId === '') {
    ElMessage.warning('请输入导入批次ID后再查询')
    return
  }
  if (!isNumericId(batchId)) {
    ElMessage.warning('导入批次ID必须为数字')
    return
  }
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.batchId = ''
  query.lineStatus = ''
  query.keyword = ''
  query.pageNum = 1
  rows.value = []
  total.value = 0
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
const detailId = ref('')
const detail = ref<CanteenMealImportLineVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getCanteenMealImportLine(detailId.value, companyKey.value)
    if (seq !== detailRequestSeq) return
    detail.value = result
  } catch (error) {
    if (seq !== detailRequestSeq) return
    detail.value = null
    ElMessage.error(errorMessage(error))
    detailVisible.value = false
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

async function openDetail(row: CanteenMealImportLineVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看导入明细详情的权限')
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

// ---------------------------------------------------------------- 新建 / 编辑

interface LineFormModel {
  batchId: string
  lineNo: number | undefined
  sourceRecordNo: string
  sourceSnapshot: string
  idempotencyKey: string
  changeReason: string
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const currentId = ref('')
const formLoading = ref(false)
const formSubmitting = ref(false)
const formRef = ref<FormInstance>()

const form = reactive<LineFormModel>({
  batchId: '',
  lineNo: undefined,
  sourceRecordNo: '',
  sourceSnapshot: '',
  idempotencyKey: '',
  changeReason: ''
})

const rules = reactive<FormRules>({
  batchId: [
    { required: true, message: '请输入导入批次ID', trigger: 'blur' },
    {
      validator: (_rule, value, callback) => {
        if (value !== undefined && value !== null && !isNumericId(String(value).trim())) {
          callback(new Error('导入批次ID必须为数字'))
          return
        }
        callback()
      },
      trigger: 'blur'
    }
  ],
  lineNo: [
    { required: true, message: '请输入明细行号', trigger: 'change' },
    {
      validator: (_rule, value, callback) => {
        if (value === undefined || value === null) {
          callback(new Error('请输入明细行号'))
          return
        }
        if (!Number.isInteger(Number(value)) || Number(value) <= 0) {
          callback(new Error('明细行号必须为正整数'))
          return
        }
        callback()
      },
      trigger: 'change'
    }
  ],
  sourceRecordNo: [{ max: 128, message: '来源记录号长度不能超过 128 个字符', trigger: 'blur' }],
  sourceSnapshot: [
    { required: true, message: '请输入来源快照 JSON 对象', trigger: 'blur' },
    {
      validator: (_rule, value, callback) => {
        const text = String(value ?? '').trim()
        if (text === '') {
          callback(new Error('请输入来源快照 JSON 对象'))
          return
        }
        if (text.length > 60000) {
          callback(new Error('来源快照超长，最多 60000 字符'))
          return
        }
        if (!isJsonObjectText(text)) {
          callback(new Error('来源快照必须是合法的 JSON 对象'))
          return
        }
        callback()
      },
      trigger: 'blur'
    }
  ],
  idempotencyKey: [
    { required: true, message: '请输入业务幂等键', trigger: 'blur' },
    { max: 128, message: '幂等键长度不能超过 128 个字符', trigger: 'blur' }
  ]
})

function generateLineKey(): string {
  const cryptoApi = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return `LINE-${cryptoApi.randomUUID()}`
  }
  return `LINE-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function resetForm(): void {
  form.batchId = query.batchId.trim()
  form.lineNo = undefined
  form.sourceRecordNo = ''
  form.sourceSnapshot = ''
  form.idempotencyKey = generateLineKey()
  form.changeReason = ''
  formRef.value?.clearValidate()
}

function fillForm(data: CanteenMealImportLineVO): void {
  form.batchId = data.batchId ?? ''
  form.lineNo = data.lineNo === null || data.lineNo === undefined ? undefined : Number(data.lineNo)
  form.sourceRecordNo = data.sourceRecordNo ?? ''
  form.sourceSnapshot = data.sourceSnapshot ?? ''
  form.idempotencyKey = data.idempotencyKey ?? ''
  form.changeReason = ''
  formRef.value?.clearValidate()
}

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增导入明细权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法新增导入明细')
    return
  }
  formMode.value = 'create'
  currentId.value = ''
  resetForm()
  formVisible.value = true
}

async function openEdit(row: CanteenMealImportLineVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑导入明细权限')
    return
  }
  if (row.lineStatus !== 'PENDING') {
    ElMessage.warning('仅待预检的导入明细允许修改')
    return
  }
  formMode.value = 'edit'
  currentId.value = row.id
  resetForm()
  fillForm(row)
  formVisible.value = true
  formLoading.value = true
  try {
    const result = await getCanteenMealImportLine(row.id, companyKey.value)
    if (formMode.value === 'edit' && currentId.value === row.id) {
      fillForm(result)
    }
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formLoading.value = false
  }
}

async function submitForm(): Promise<void> {
  if (!formRef.value) return
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法保存导入明细')
    return
  }
  if (form.lineNo === undefined || form.lineNo === null) return
  const payload = {
    companyId: companyKey.value,
    batchId: form.batchId.trim(),
    lineNo: Number(form.lineNo),
    sourceRecordNo: form.sourceRecordNo.trim() || null,
    sourceSnapshot: form.sourceSnapshot.trim(),
    idempotencyKey: form.idempotencyKey.trim(),
    changeReason: form.changeReason.trim() || null
  }
  formSubmitting.value = true
  try {
    if (formMode.value === 'create') {
      await createCanteenMealImportLine(payload)
      ElMessage.success('导入明细已创建')
    } else {
      await updateCanteenMealImportLine(currentId.value, payload)
      ElMessage.success('导入明细已更新')
    }
    formVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  formVisible.value = false
  detailVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
  query.batchId = ''
  query.pageNum = 1
  rows.value = []
  total.value = 0
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="canteen-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="canteen-page__alert"
      title="当前未解析到公司上下文，无法查询导入明细，请先选择公司。"
    />
    <el-alert
      v-else-if="query.batchId.trim() === ''"
      type="info"
      :closable="false"
      show-icon
      class="canteen-page__alert"
      title="导入明细查询必须指定导入批次ID，请输入批次ID后点击查询。"
    />

    <el-card shadow="never" class="canteen-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="导入批次ID" required>
          <el-input
            v-model="query.batchId"
            clearable
            maxlength="19"
            placeholder="必填，数字ID"
            style="width: 170px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="明细状态">
          <el-select v-model="query.lineStatus" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in CANTEEN_MEAL_IMPORT_LINE_STATUS_OPTIONS"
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
            placeholder="来源记录号等"
            style="width: 160px"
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
        <div class="canteen-page__toolbar">
          <span class="canteen-page__title">导入明细</span>
          <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
            新增导入明细
          </el-button>
        </div>
      </template>

      <el-table v-loading="loading" :data="rows" border stripe row-key="id" empty-text="暂无导入明细">
        <el-table-column label="行号" prop="lineNo" width="80" align="center" />
        <el-table-column label="批次ID" prop="batchId" width="100" show-overflow-tooltip />
        <el-table-column label="来源记录号" prop="sourceRecordNo" min-width="140" show-overflow-tooltip />
        <el-table-column label="来源快照" min-width="200" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.sourceSnapshot || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="mealImportLineStatusTagType(row.lineStatus)" size="small">
              {{ mealImportLineStatusLabel(row.lineStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="目标就餐记录ID" width="120" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.targetMealRecordId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="错误信息" min-width="160" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.errorMessage || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="幂等键" min-width="150" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.idempotencyKey || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="更新时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.updatedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="140" fixed="right">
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
              v-if="hasPermission(PERM.edit) && row.lineStatus === 'PENDING'"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="canteen-page__pagination">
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
      :title="formMode === 'create' ? '新增导入明细' : '编辑导入明细'"
      width="720px"
      :close-on-click-modal="false"
      destroy-on-close
    >
      <el-form ref="formRef" v-loading="formLoading" :model="form" :rules="rules" label-width="110px">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="导入批次ID" prop="batchId">
              <el-input
                v-model="form.batchId"
                maxlength="19"
                :disabled="formMode === 'edit'"
                placeholder="数字ID"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="明细行号" prop="lineNo">
              <el-input-number
                v-model="form.lineNo"
                :min="1"
                :precision="0"
                :controls="false"
                placeholder="正整数"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="来源记录号" prop="sourceRecordNo">
              <el-input v-model="form.sourceRecordNo" maxlength="128" placeholder="选填" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="业务幂等键" prop="idempotencyKey">
              <el-input v-model="form.idempotencyKey" maxlength="128" placeholder="每条明细唯一" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="来源快照" prop="sourceSnapshot">
              <el-input
                v-model="form.sourceSnapshot"
                type="textarea"
                :rows="8"
                maxlength="60000"
                placeholder='JSON 对象，如 {"mealPeriodId":1,"mealAt":"2026-01-01 12:00:00","quantity":1,"grossAmount":20,"externalRecordNo":"POS-0001"}'
              />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="变更原因">
              <el-input
                v-model="form.changeReason"
                type="textarea"
                :rows="2"
                maxlength="1000"
                show-word-limit
                placeholder="选填"
              />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
      <template #footer>
        <el-button @click="formVisible = false">取消</el-button>
        <el-button type="primary" :loading="formSubmitting" @click="submitForm">保存</el-button>
      </template>
    </el-dialog>

    <el-drawer
      :model-value="detailVisible"
      title="导入明细详情"
      size="640px"
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="明细ID">{{ detail.id }}</el-descriptions-item>
          <el-descriptions-item label="批次ID">{{ detail.batchId }}</el-descriptions-item>
          <el-descriptions-item label="行号">{{ detail.lineNo ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="mealImportLineStatusTagType(detail.lineStatus)" size="small">
              {{ mealImportLineStatusLabel(detail.lineStatus) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="来源记录号">{{ detail.sourceRecordNo || '—' }}</el-descriptions-item>
          <el-descriptions-item label="目标就餐记录ID">{{ detail.targetMealRecordId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="业务幂等键">{{ detail.idempotencyKey || '—' }}</el-descriptions-item>
          <el-descriptions-item label="错误信息">{{ detail.errorMessage || '—' }}</el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
          <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
        </el-descriptions>
        <template v-if="detail">
          <div class="canteen-page__json-title">来源快照</div>
          <pre class="canteen-page__json">{{ prettyJson(detail.sourceSnapshot) }}</pre>
          <div class="canteen-page__json-title">标准化快照</div>
          <pre class="canteen-page__json">{{ prettyJson(detail.normalizedSnapshot) }}</pre>
        </template>
        <el-empty v-if="!detail && !detailLoading" description="暂无详情" />
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.canteen-page__alert {
  margin-bottom: 12px;
}

.canteen-page__filter {
  margin-bottom: 12px;
}

.canteen-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.canteen-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.canteen-page__title {
  font-size: 15px;
  font-weight: 600;
}

.canteen-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.canteen-page__json-title {
  margin: 12px 0 6px;
  font-weight: 600;
}

.canteen-page__json {
  margin: 0;
  padding: 10px;
  max-height: 260px;
  overflow: auto;
  background: #f5f7fa;
  border-radius: 4px;
  font-size: 12px;
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
