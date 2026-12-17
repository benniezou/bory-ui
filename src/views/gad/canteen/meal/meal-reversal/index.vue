<script setup name="GadCanteenMealReversal" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  createCanteenMealReversal,
  getCanteenMealReversal,
  listCanteenMealReversals
} from '@/api/gad/canteen/meal/meal-reversal'
import {
  CANTEEN_MEAL_REVERSAL_STATUS_OPTIONS,
  mealReversalStatusLabel,
  mealReversalStatusTagType,
  type CanteenMealReversalVO
} from '@/types/gad/canteen/meal/meal-reversal'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-07 员工餐厅就餐消费冲销页（菜单组件 gad/canteen/meal/meal-reversal/index）。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:canteen:meal-reversal:list',
  query: 'gad:canteen:meal-reversal:query',
  add: 'gad:canteen:meal-reversal:add'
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
const rows = ref<CanteenMealReversalVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  mealRecordId: '',
  reversalStatus: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const mealRecordId = query.mealRecordId.trim()
  if (mealRecordId !== '' && !isNumericId(mealRecordId)) {
    ElMessage.warning('就餐记录ID必须为数字')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listCanteenMealReversals({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      keyword: query.keyword.trim() || undefined,
      mealRecordId: mealRecordId || undefined,
      reversalStatus: query.reversalStatus || undefined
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
  query.mealRecordId = ''
  query.reversalStatus = ''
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
const detail = ref<CanteenMealReversalVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getCanteenMealReversal(detailId.value, companyKey.value)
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

async function openDetail(row: CanteenMealReversalVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看冲销记录详情的权限')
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

// ---------------------------------------------------------------- 新增冲销

interface ReversalCreateFormModel {
  mealRecordId: string
  reversalAmount: number | undefined
  currencyCode: string
  reversalReason: string
  confirmedBy: string
  changeReason: string
}

const createVisible = ref(false)
const createSubmitting = ref(false)
const createFormRef = ref<FormInstance>()

const createForm = reactive<ReversalCreateFormModel>({
  mealRecordId: '',
  reversalAmount: undefined,
  currencyCode: '',
  reversalReason: '',
  confirmedBy: '',
  changeReason: ''
})

const createRules = reactive<FormRules>({
  mealRecordId: [
    { required: true, message: '请输入就餐记录ID', trigger: 'blur' },
    {
      validator: (_rule, value, callback) => {
        const text = String(value ?? '').trim()
        if (!isNumericId(text)) {
          callback(new Error('就餐记录ID必须为数字'))
          return
        }
        callback()
      },
      trigger: 'blur'
    }
  ],
  reversalAmount: [
    { required: true, message: '请输入冲销金额', trigger: 'change' },
    {
      validator: (_rule, value, callback) => {
        if (value === undefined || value === null) {
          callback(new Error('请输入冲销金额'))
          return
        }
        if (Number(value) <= 0) {
          callback(new Error('冲销金额必须大于 0'))
          return
        }
        callback()
      },
      trigger: 'change'
    }
  ],
  currencyCode: [{ max: 8, message: '币种长度不能超过 8 个字符', trigger: 'blur' }],
  reversalReason: [
    { required: true, message: '请输入冲销原因', trigger: 'blur' },
    { max: 1000, message: '冲销原因长度不能超过 1000 个字符', trigger: 'blur' }
  ],
  confirmedBy: [
    { required: true, message: '请输入确认人ID', trigger: 'blur' },
    {
      validator: (_rule, value, callback) => {
        const text = String(value ?? '').trim()
        if (!isNumericId(text)) {
          callback(new Error('确认人ID必须为数字'))
          return
        }
        callback()
      },
      trigger: 'blur'
    }
  ]
})

function resetCreateForm(): void {
  createForm.mealRecordId = ''
  createForm.reversalAmount = undefined
  createForm.currencyCode = ''
  createForm.reversalReason = ''
  createForm.confirmedBy = ''
  createForm.changeReason = ''
  createFormRef.value?.clearValidate()
}

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增冲销记录权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法新增冲销记录')
    return
  }
  resetCreateForm()
  createVisible.value = true
}

async function submitCreate(): Promise<void> {
  if (!createFormRef.value) return
  const valid = await createFormRef.value.validate().catch(() => false)
  if (!valid) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法新增冲销记录')
    return
  }
  if (createForm.reversalAmount === undefined) return
  createSubmitting.value = true
  try {
    await createCanteenMealReversal({
      companyId: companyKey.value,
      mealRecordId: createForm.mealRecordId.trim(),
      reversalAmount: Number(createForm.reversalAmount),
      currencyCode: createForm.currencyCode.trim() || null,
      reversalReason: createForm.reversalReason.trim(),
      reversalStatus: 'CONFIRMED',
      confirmedBy: createForm.confirmedBy.trim(),
      changeReason: createForm.changeReason.trim() || null
    })
    ElMessage.success('冲销记录已创建，原就餐记录状态已更新为已冲销')
    createVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    createSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  createVisible.value = false
  detailVisible.value = false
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

    <el-card shadow="never" class="canteen-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="80"
            placeholder="冲销单号/原因"
            style="width: 160px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="就餐记录ID">
          <el-input
            v-model="query.mealRecordId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 140px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="冲销状态">
          <el-select v-model="query.reversalStatus" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in CANTEEN_MEAL_REVERSAL_STATUS_OPTIONS"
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
          <span class="canteen-page__title">就餐消费冲销</span>
          <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
            新增冲销
          </el-button>
        </div>
      </template>

      <el-table v-loading="loading" :data="rows" border stripe row-key="id" empty-text="暂无冲销记录">
        <el-table-column label="冲销单号" prop="reversalNo" min-width="160" show-overflow-tooltip />
        <el-table-column label="就餐记录ID" prop="mealRecordId" width="110" show-overflow-tooltip />
        <el-table-column label="冲销金额" prop="reversalAmount" width="110" align="right" />
        <el-table-column label="币种" prop="currencyCode" width="80" align="center" />
        <el-table-column label="冲销原因" prop="reversalReason" min-width="180" show-overflow-tooltip />
        <el-table-column label="冲销状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="mealReversalStatusTagType(row.reversalStatus)" size="small">
              {{ mealReversalStatusLabel(row.reversalStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="确认人" prop="confirmedBy" width="110" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="person" :value="row.confirmedBy" :company-id="companyKey" /></template></el-table-column>
        <el-table-column label="确认时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.confirmedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="创建人" prop="createdBy" width="110" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="person" :value="row.createdBy" :company-id="companyKey" /></template></el-table-column>
        <el-table-column label="创建时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="90" fixed="right">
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
      v-model="createVisible"
      title="新增冲销"
      width="640px"
      :close-on-click-modal="false"
      destroy-on-close
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="canteen-page__dialog-alert"
        title="仅正常状态的就餐记录允许冲销；冲销金额不得大于原记录原始金额；冲销记录新建即确认（已确认）；确认人不得为申请人本人或原就餐记录制单人。"
      />
      <el-form ref="createFormRef" :model="createForm" :rules="createRules" label-width="110px">
        <el-form-item label="就餐记录ID" prop="mealRecordId">
          <el-input v-model="createForm.mealRecordId" maxlength="19" placeholder="数字ID" />
        </el-form-item>
        <el-form-item label="冲销金额" prop="reversalAmount">
          <el-input-number
            v-model="createForm.reversalAmount"
            :min="0"
            :precision="2"
            :controls="false"
            placeholder="大于 0，且不超过原记录原始金额"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="币种" prop="currencyCode">
          <el-input
            v-model="createForm.currencyCode"
            maxlength="8"
            placeholder="选填，填写时必须与原记录币种一致"
          />
        </el-form-item>
        <el-form-item label="冲销状态">
          <el-input model-value="已确认（CONFIRMED）" disabled />
        </el-form-item>
        <el-form-item label="确认人" prop="confirmedBy">
          <GadRefInput v-model="createForm.confirmedBy" kind="user" :company-id="companyKey" clearable placeholder="请选择确认人" />
        </el-form-item>
        <el-form-item label="冲销原因" prop="reversalReason">
          <el-input
            v-model="createForm.reversalReason"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="请填写冲销原因"
          />
        </el-form-item>
        <el-form-item label="变更原因">
          <el-input
            v-model="createForm.changeReason"
            type="textarea"
            :rows="2"
            maxlength="1000"
            show-word-limit
            placeholder="选填"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">取消</el-button>
        <el-button type="primary" :loading="createSubmitting" @click="submitCreate">保存</el-button>
      </template>
    </el-dialog>

    <el-drawer
      :model-value="detailVisible"
      title="冲销记录详情"
      size="600px"
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="冲销记录ID">{{ detail.id }}</el-descriptions-item>
          <el-descriptions-item label="冲销单号">{{ detail.reversalNo }}</el-descriptions-item>
          <el-descriptions-item label="冲销状态">
            <el-tag :type="mealReversalStatusTagType(detail.reversalStatus)" size="small">
              {{ mealReversalStatusLabel(detail.reversalStatus) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="就餐记录ID">{{ detail.mealRecordId }}</el-descriptions-item>
          <el-descriptions-item label="冲销金额">{{ detail.reversalAmount }}</el-descriptions-item>
          <el-descriptions-item label="币种">{{ detail.currencyCode || '—' }}</el-descriptions-item>
          <el-descriptions-item label="确认人"><GadRefLabel kind="person" :value="detail.confirmedBy" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="确认时间">{{ formatDateTime(detail.confirmedAt) }}</el-descriptions-item>
          <el-descriptions-item label="创建人"><GadRefLabel kind="person" :value="detail.createdBy" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
          <el-descriptions-item label="冲销原因" :span="2">{{ detail.reversalReason || '—' }}</el-descriptions-item>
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
  margin-bottom: 8px;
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
