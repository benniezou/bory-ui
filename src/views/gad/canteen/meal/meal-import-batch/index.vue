<script setup name="GadCanteenMealImportBatch" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  cancelCanteenMealImportBatch,
  confirmCanteenMealImportBatch,
  createCanteenMealImportBatch,
  getCanteenMealImportBatch,
  listCanteenMealImportBatches,
  precheckCanteenMealImportBatch,
  processCanteenMealImportBatch
} from '@/api/gad/canteen/meal/meal-import-batch'
import {
  CANTEEN_MEAL_IMPORT_BATCH_STATUS_OPTIONS,
  mealImportBatchStatusLabel,
  mealImportBatchStatusTagType,
  type CanteenMealImportBatchVO
} from '@/types/gad/canteen/meal/meal-import-batch'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-07 员工餐厅就餐导入批次页（菜单组件 gad/canteen/meal/meal-import-batch/index）。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:canteen:meal-import-batch:list',
  query: 'gad:canteen:meal-import-batch:query',
  add: 'gad:canteen:meal-import-batch:add',
  precheck: 'gad:canteen:meal-import-batch:precheck',
  confirm: 'gad:canteen:meal-import-batch:confirm',
  process: 'gad:canteen:meal-import-batch:process',
  cancel: 'gad:canteen:meal-import-batch:cancel'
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

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<CanteenMealImportBatchVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  canteenId: '',
  sourceSystem: '',
  batchStatus: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const canteenId = query.canteenId.trim()
  if (canteenId !== '' && !isNumericId(canteenId)) {
    ElMessage.warning('餐厅ID必须为数字')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listCanteenMealImportBatches({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      keyword: query.keyword.trim() || undefined,
      canteenId: canteenId || undefined,
      sourceSystem: query.sourceSystem.trim() || undefined,
      batchStatus: query.batchStatus || undefined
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
  query.canteenId = ''
  query.sourceSystem = ''
  query.batchStatus = ''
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
const detailId = ref('')
const detail = ref<CanteenMealImportBatchVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getCanteenMealImportBatch(detailId.value, companyKey.value)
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

async function openDetail(row: CanteenMealImportBatchVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看导入批次详情的权限')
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

// ---------------------------------------------------------------- 新建批次

interface BatchFormModel {
  canteenId: string
  sourceSystem: string
  fileRelationId: string
  changeReason: string
}

const formVisible = ref(false)
const formSubmitting = ref(false)
const formRef = ref<FormInstance>()

const form = reactive<BatchFormModel>({
  canteenId: '',
  sourceSystem: '',
  fileRelationId: '',
  changeReason: ''
})

const rules = reactive<FormRules>({
  canteenId: [
    { required: true, message: '请输入餐厅ID', trigger: 'blur' },
    {
      validator: (_rule, value, callback) => {
        if (value !== undefined && value !== null && !isNumericId(String(value).trim())) {
          callback(new Error('餐厅ID必须为数字'))
          return
        }
        callback()
      },
      trigger: 'blur'
    }
  ],
  sourceSystem: [
    { required: true, message: '请输入来源系统', trigger: 'blur' },
    { max: 64, message: '来源系统长度不能超过 64 个字符', trigger: 'blur' }
  ],
  fileRelationId: [
    {
      validator: (_rule, value, callback) => {
        if (value !== undefined && value !== null && String(value).trim() !== '' && !isNumericId(String(value).trim())) {
          callback(new Error('文件关系ID必须为数字'))
          return
        }
        callback()
      },
      trigger: 'blur'
    }
  ]
})

function resetForm(): void {
  form.canteenId = ''
  form.sourceSystem = ''
  form.fileRelationId = ''
  form.changeReason = ''
  formRef.value?.clearValidate()
}

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增导入批次权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法新增导入批次')
    return
  }
  resetForm()
  formVisible.value = true
}

async function submitForm(): Promise<void> {
  if (!formRef.value) return
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法新增导入批次')
    return
  }
  formSubmitting.value = true
  try {
    await createCanteenMealImportBatch({
      companyId: companyKey.value,
      canteenId: form.canteenId.trim(),
      sourceSystem: form.sourceSystem.trim(),
      fileRelationId: form.fileRelationId.trim() || null,
      changeReason: form.changeReason.trim() || null
    })
    ElMessage.success('导入批次已创建（已上传），请维护导入明细后预检')
    formVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 批次动作

type BatchAction = 'precheck' | 'confirm' | 'process' | 'cancel'

const actionMeta: Record<BatchAction, { title: string; requireReason: boolean; tip: string }> = {
  precheck: {
    title: '批次预检',
    requireReason: false,
    tip: '仅已上传且已维护明细的批次允许预检。'
  },
  confirm: {
    title: '批次确认',
    requireReason: false,
    tip: '仅已预检批次允许确认，确认人不得为上传人本人。'
  },
  process: {
    title: '执行导入',
    requireReason: false,
    tip: '仅已确认批次允许执行导入，执行后批次进入处理中。'
  },
  cancel: {
    title: '取消批次',
    requireReason: true,
    tip: '仅已上传或已预检批次允许取消，取消原因必填。'
  }
}

const actionVisible = ref(false)
const actionSubmitting = ref(false)
const actionType = ref<BatchAction>('precheck')
const actionRow = ref<CanteenMealImportBatchVO | null>(null)
const actionReason = ref('')

function openAction(type: BatchAction, row: CanteenMealImportBatchVO): void {
  const permission = PERM[type]
  if (!hasPermission(permission)) {
    ElMessage.warning(`当前用户没有${actionMeta[type].title}权限`)
    return
  }
  actionType.value = type
  actionRow.value = row
  actionReason.value = ''
  actionVisible.value = true
}

async function submitAction(): Promise<void> {
  if (!actionRow.value) return
  const type: BatchAction = actionType.value
  const meta = actionMeta[type]
  const reason = actionReason.value.trim()
  if (meta.requireReason && reason === '') {
    ElMessage.warning('请填写原因')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法执行批次操作')
    return
  }
  actionSubmitting.value = true
  try {
    const payload = {
      companyId: companyKey.value,
      reason: reason || undefined
    }
    if (actionType.value === 'precheck') {
      await precheckCanteenMealImportBatch(actionRow.value.id, payload)
    } else if (actionType.value === 'confirm') {
      await confirmCanteenMealImportBatch(actionRow.value.id, payload)
    } else if (actionType.value === 'process') {
      await processCanteenMealImportBatch(actionRow.value.id, payload)
    } else {
      await cancelCanteenMealImportBatch(actionRow.value.id, payload)
    }
    ElMessage.success(`${meta.title}成功`)
    actionVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actionSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  formVisible.value = false
  detailVisible.value = false
  actionVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
  rows.value = []
  total.value = 0
  query.pageNum = 1
  if (value !== '') {
    void getList()
  }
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
      title="当前未解析到公司上下文，无法查询导入批次，请先选择公司。"
    />

    <el-card shadow="never" class="canteen-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="80"
            placeholder="批次号等"
            style="width: 170px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="餐厅ID">
          <el-input
            v-model="query.canteenId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 130px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="来源系统">
          <el-input
            v-model="query.sourceSystem"
            clearable
            maxlength="64"
            placeholder="来源系统"
            style="width: 140px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="批次状态">
          <el-select v-model="query.batchStatus" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in CANTEEN_MEAL_IMPORT_BATCH_STATUS_OPTIONS"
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
        <div class="canteen-page__toolbar">
          <span class="canteen-page__title">就餐导入批次</span>
          <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
            新增导入批次
          </el-button>
        </div>
      </template>

      <el-table v-loading="loading" :data="rows" border stripe row-key="id" empty-text="暂无导入批次">
        <el-table-column label="批次号" prop="batchNo" min-width="160" show-overflow-tooltip />
        <el-table-column label="餐厅ID" prop="canteenId" width="100" show-overflow-tooltip />
        <el-table-column label="来源系统" prop="sourceSystem" min-width="130" show-overflow-tooltip />
        <el-table-column label="总条数" width="90" align="right">
          <template #default="{ row }">
            {{ row.totalCount ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="成功数" width="90" align="right">
          <template #default="{ row }">
            {{ row.successCount ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="失败数" width="90" align="right">
          <template #default="{ row }">
            {{ row.failureCount ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="mealImportBatchStatusTagType(row.batchStatus)" size="small">
              {{ mealImportBatchStatusLabel(row.batchStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="上传人" width="110">
          <template #default="{ row }">
            {{ row.uploadedBy || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="上传时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.uploadedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="确认人" width="110">
          <template #default="{ row }">
            {{ row.confirmedBy || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="完成时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.completedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="270" fixed="right">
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
              v-if="hasPermission(PERM.precheck) && row.batchStatus === 'UPLOADED'"
              link
              type="primary"
              size="small"
              @click="openAction('precheck', row)"
            >
              预检
            </el-button>
            <el-button
              v-if="hasPermission(PERM.confirm) && row.batchStatus === 'PRECHECKED'"
              link
              type="success"
              size="small"
              @click="openAction('confirm', row)"
            >
              确认
            </el-button>
            <el-button
              v-if="hasPermission(PERM.process) && row.batchStatus === 'CONFIRMED'"
              link
              type="success"
              size="small"
              @click="openAction('process', row)"
            >
              执行
            </el-button>
            <el-button
              v-if="hasPermission(PERM.cancel) && (row.batchStatus === 'UPLOADED' || row.batchStatus === 'PRECHECKED')"
              link
              type="danger"
              size="small"
              @click="openAction('cancel', row)"
            >
              取消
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
      title="新增导入批次"
      width="600px"
      :close-on-click-modal="false"
      destroy-on-close
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-width="110px">
        <el-form-item label="餐厅ID" prop="canteenId">
          <el-input v-model="form.canteenId" maxlength="19" placeholder="数字ID" />
        </el-form-item>
        <el-form-item label="来源系统" prop="sourceSystem">
          <el-input v-model="form.sourceSystem" maxlength="64" placeholder="如 POS / DEVICE" />
        </el-form-item>
        <el-form-item label="文件关系ID" prop="fileRelationId">
          <el-input v-model="form.fileRelationId" maxlength="19" placeholder="选填，数字ID" />
        </el-form-item>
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
      </el-form>
      <template #footer>
        <el-button @click="formVisible = false">取消</el-button>
        <el-button type="primary" :loading="formSubmitting" @click="submitForm">创建</el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="actionVisible"
      :title="actionMeta[actionType].title"
      width="480px"
      destroy-on-close
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        :title="actionMeta[actionType].tip"
        class="canteen-page__dialog-alert"
      />
      <el-form label-width="90px">
        <el-form-item label="批次号">
          {{ actionRow?.batchNo || '—' }}
        </el-form-item>
        <el-form-item label="原因" :required="actionMeta[actionType].requireReason">
          <el-input
            v-model="actionReason"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            :placeholder="actionMeta[actionType].requireReason ? '请填写取消原因' : '选填'"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="actionVisible = false">取消</el-button>
        <el-button type="primary" :loading="actionSubmitting" @click="submitAction">确定</el-button>
      </template>
    </el-dialog>

    <el-drawer
      :model-value="detailVisible"
      title="导入批次详情"
      size="620px"
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="批次ID">{{ detail.id }}</el-descriptions-item>
          <el-descriptions-item label="公司ID">{{ detail.companyId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="批次号">{{ detail.batchNo }}</el-descriptions-item>
          <el-descriptions-item label="餐厅ID">{{ detail.canteenId }}</el-descriptions-item>
          <el-descriptions-item label="来源系统">{{ detail.sourceSystem }}</el-descriptions-item>
          <el-descriptions-item label="文件关系ID">{{ detail.fileRelationId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="mealImportBatchStatusTagType(detail.batchStatus)" size="small">
              {{ mealImportBatchStatusLabel(detail.batchStatus) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="总条数">{{ detail.totalCount ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="成功数">{{ detail.successCount ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="失败数">{{ detail.failureCount ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="上传人">{{ detail.uploadedBy || '—' }}</el-descriptions-item>
          <el-descriptions-item label="上传时间">{{ formatDateTime(detail.uploadedAt) }}</el-descriptions-item>
          <el-descriptions-item label="确认人">{{ detail.confirmedBy || '—' }}</el-descriptions-item>
          <el-descriptions-item label="确认时间">{{ formatDateTime(detail.confirmedAt) }}</el-descriptions-item>
          <el-descriptions-item label="完成时间">{{ formatDateTime(detail.completedAt) }}</el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
        </el-descriptions>
        <el-empty v-else description="暂无详情" />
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

.canteen-page__dialog-alert {
  margin-bottom: 12px;
}
</style>
