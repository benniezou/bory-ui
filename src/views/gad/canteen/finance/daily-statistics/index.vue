<script setup name="GadCanteenDailyStatistics" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  generateAllCanteenDailyStatistics,
  generateCanteenDailyStatistics,
  getCanteenDailyStatistics,
  getCanteenDailyStatisticsByDimension,
  listCanteenDailyStatistics
} from '@/api/gad/canteen/finance/daily-statistics'
import type { CanteenDailyStatisticsVO } from '@/types/gad/canteen/finance/daily-statistics'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-07 员工餐厅营业日统计快照页（菜单组件 gad/canteen/finance/daily-statistics/index）。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:canteen:daily-statistics:list',
  query: 'gad:canteen:daily-statistics:query',
  detail: 'gad:canteen:daily-statistics:detail',
  generate: 'gad:canteen:daily-statistics:generate'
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

function mealPeriodText(value: string | null | undefined): string {
  return value === null || value === undefined || value === '' ? '全天汇总' : value
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<CanteenDailyStatisticsVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  canteenId: '',
  statisticsDate: '',
  mealPeriodId: ''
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
  const mealPeriodId = query.mealPeriodId.trim()
  if (mealPeriodId !== '' && !isNumericId(mealPeriodId)) {
    ElMessage.warning('餐次ID必须为数字')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listCanteenDailyStatistics({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      canteenId: canteenId || undefined,
      statisticsDate: query.statisticsDate || undefined,
      mealPeriodId: mealPeriodId || undefined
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
  query.canteenId = ''
  query.statisticsDate = ''
  query.mealPeriodId = ''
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
const detail = ref<CanteenDailyStatisticsVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getCanteenDailyStatistics(detailId.value, companyKey.value)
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

async function openDetail(row: CanteenDailyStatisticsVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看统计快照详情的权限')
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

// ---------------------------------------------------------------- 生成快照

type GenerateMode = 'single' | 'all'

const generateVisible = ref(false)
const generateMode = ref<GenerateMode>('single')
const generateSubmitting = ref(false)
const generateFormRef = ref<FormInstance>()

const generateForm = reactive({
  canteenId: '',
  statisticsDate: '',
  mealPeriodId: '',
  reason: ''
})

const generateRules = reactive<FormRules>({
  canteenId: [
    {
      validator: (_rule, value, callback) => {
        const text = String(value ?? '').trim()
        if (generateMode.value === 'single' && text === '') {
          callback(new Error('请输入餐厅ID'))
          return
        }
        if (generateMode.value === 'all' && String(generateForm.mealPeriodId).trim() !== '' && text === '') {
          callback(new Error('指定餐次时必须填写餐厅ID'))
          return
        }
        if (text !== '' && !isNumericId(text)) {
          callback(new Error('餐厅ID必须为数字'))
          return
        }
        callback()
      },
      trigger: 'blur'
    }
  ],
  mealPeriodId: [
    {
      validator: (_rule, value, callback) => {
        const text = String(value ?? '').trim()
        if (text !== '' && !isNumericId(text)) {
          callback(new Error('餐次ID必须为数字'))
          return
        }
        if (
          generateMode.value === 'all' &&
          text !== '' &&
          String(generateForm.canteenId).trim() === ''
        ) {
          callback(new Error('指定餐次时必须填写餐厅ID'))
          return
        }
        callback()
      },
      trigger: 'blur'
    }
  ]
})

function resetGenerateForm(): void {
  generateForm.canteenId = ''
  generateForm.statisticsDate = ''
  generateForm.mealPeriodId = ''
  generateForm.reason = ''
  generateFormRef.value?.clearValidate()
}

function openGenerate(mode: GenerateMode): void {
  if (!hasPermission(PERM.generate)) {
    ElMessage.warning('当前用户没有生成统计快照的权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法生成统计快照')
    return
  }
  generateMode.value = mode
  resetGenerateForm()
  generateVisible.value = true
}

async function submitGenerate(): Promise<void> {
  if (!generateFormRef.value) return
  const valid = await generateFormRef.value.validate().catch(() => false)
  if (!valid) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法生成统计快照')
    return
  }
  generateSubmitting.value = true
  try {
    if (generateMode.value === 'single') {
      const result = await generateCanteenDailyStatistics({
        companyId: companyKey.value,
        canteenId: generateForm.canteenId.trim(),
        statisticsDate: generateForm.statisticsDate || null,
        mealPeriodId: generateForm.mealPeriodId.trim() || null,
        reason: generateForm.reason.trim() || null
      })
      ElMessage.success(
        `统计快照已生成（餐厅 ${result.canteenId}，日期 ${result.statisticsDate}，${mealPeriodText(result.mealPeriodId)}）`
      )
    } else {
      const results = await generateAllCanteenDailyStatistics({
        companyId: companyKey.value,
        canteenId: generateForm.canteenId.trim() || null,
        statisticsDate: generateForm.statisticsDate || null,
        mealPeriodId: generateForm.mealPeriodId.trim() || null,
        reason: generateForm.reason.trim() || null
      })
      ElMessage.success(`已批量生成 ${results.length} 条统计快照`)
    }
    generateVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    generateSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 按维度查询

const dimensionVisible = ref(false)
const dimensionLoading = ref(false)
const dimensionQueried = ref(false)
const dimensionResult = ref<CanteenDailyStatisticsVO | null>(null)
const dimensionFormRef = ref<FormInstance>()

const dimensionForm = reactive({
  canteenId: '',
  statisticsDate: '',
  mealPeriodId: ''
})

const dimensionRules = reactive<FormRules>({
  canteenId: [
    { required: true, message: '请输入餐厅ID', trigger: 'blur' },
    {
      validator: (_rule, value, callback) => {
        if (!isNumericId(String(value ?? '').trim())) {
          callback(new Error('餐厅ID必须为数字'))
          return
        }
        callback()
      },
      trigger: 'blur'
    }
  ],
  statisticsDate: [{ required: true, message: '请选择统计日期', trigger: 'change' }],
  mealPeriodId: [
    {
      validator: (_rule, value, callback) => {
        const text = String(value ?? '').trim()
        if (text !== '' && !isNumericId(text)) {
          callback(new Error('餐次ID必须为数字'))
          return
        }
        callback()
      },
      trigger: 'blur'
    }
  ]
})

function openDimension(): void {
  if (!hasPermission(PERM.detail)) {
    ElMessage.warning('当前用户没有按维度查询统计快照的权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法按维度查询统计快照')
    return
  }
  dimensionForm.canteenId = ''
  dimensionForm.statisticsDate = ''
  dimensionForm.mealPeriodId = ''
  dimensionQueried.value = false
  dimensionResult.value = null
  dimensionFormRef.value?.clearValidate()
  dimensionVisible.value = true
}

async function submitDimension(): Promise<void> {
  if (!dimensionFormRef.value) return
  const valid = await dimensionFormRef.value.validate().catch(() => false)
  if (!valid) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法按维度查询统计快照')
    return
  }
  dimensionLoading.value = true
  try {
    dimensionResult.value = await getCanteenDailyStatisticsByDimension({
      companyId: companyKey.value,
      canteenId: dimensionForm.canteenId.trim(),
      statisticsDate: dimensionForm.statisticsDate,
      mealPeriodId: dimensionForm.mealPeriodId.trim() || null
    })
    dimensionQueried.value = true
  } catch (error) {
    dimensionResult.value = null
    dimensionQueried.value = false
    ElMessage.error(errorMessage(error))
  } finally {
    dimensionLoading.value = false
  }
}

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  generateVisible.value = false
  dimensionVisible.value = false
  detailVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
  dimensionQueried.value = false
  dimensionResult.value = null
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
      title="当前未解析到公司上下文，无法查询营业日统计快照，请先选择公司。"
    />

    <el-card shadow="never" class="canteen-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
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
        <el-form-item label="统计日期">
          <el-date-picker
            v-model="query.statisticsDate"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="统计日期"
            style="width: 150px"
          />
        </el-form-item>
        <el-form-item label="餐次ID">
          <el-input
            v-model="query.mealPeriodId"
            clearable
            maxlength="19"
            placeholder="数字ID，空=全天"
            style="width: 150px"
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
          <span class="canteen-page__title">营业日统计快照</span>
          <div class="canteen-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.detail)" @click="openDimension">按维度查询</el-button>
            <el-button v-if="hasPermission(PERM.generate)" @click="openGenerate('all')">
              批量生成
            </el-button>
            <el-button v-if="hasPermission(PERM.generate)" type="primary" @click="openGenerate('single')">
              生成快照
            </el-button>
          </div>
        </div>
      </template>

      <el-table v-loading="loading" :data="rows" border stripe row-key="id" empty-text="暂无统计快照">
        <el-table-column label="统计ID" prop="id" width="100" show-overflow-tooltip />
        <el-table-column label="餐厅ID" prop="canteenId" width="100" show-overflow-tooltip />
        <el-table-column label="统计日期" prop="statisticsDate" width="110" align="center" />
        <el-table-column label="餐次" width="110" align="center">
          <template #default="{ row }">
            {{ mealPeriodText(row.mealPeriodId) }}
          </template>
        </el-table-column>
        <el-table-column label="符合资格人数" width="110" align="right">
          <template #default="{ row }">
            {{ row.eligibleCount ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="实际就餐人数" width="110" align="right">
          <template #default="{ row }">
            {{ row.actualDinerCount ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="就餐份数" width="100" align="right">
          <template #default="{ row }">
            {{ row.mealQuantity ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="消费金额" width="110" align="right">
          <template #default="{ row }">
            {{ row.grossAmount ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="补贴金额" width="110" align="right">
          <template #default="{ row }">
            {{ row.subsidyAmount ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="个人应付金额" width="120" align="right">
          <template #default="{ row }">
            {{ row.payableAmount ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="币种" width="80" align="center">
          <template #default="{ row }">
            {{ row.currencyCode || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="生成时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.generatedAt) }}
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
      v-model="generateVisible"
      :title="generateMode === 'single' ? '生成统计快照' : '批量生成统计快照'"
      width="560px"
      :close-on-click-modal="false"
      destroy-on-close
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="canteen-page__dialog-alert"
        :title="
          generateMode === 'single'
            ? '按公司 + 餐厅 + 统计日期 + 餐次（可空=全天）生成或刷新快照，重复生成幂等刷新。'
            : '餐厅ID留空表示批量生成该公司全部餐厅的快照；指定餐次时必须填写餐厅ID。统计日期留空默认当天。'
        "
      />
      <el-form ref="generateFormRef" :model="generateForm" :rules="generateRules" label-width="100px">
        <el-form-item label="餐厅ID" prop="canteenId">
          <el-input
            v-model="generateForm.canteenId"
            maxlength="19"
            :placeholder="generateMode === 'single' ? '必填，数字ID' : '选填，留空=全部餐厅'"
          />
        </el-form-item>
        <el-form-item label="统计日期">
          <el-date-picker
            v-model="generateForm.statisticsDate"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="留空默认当天"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="餐次ID" prop="mealPeriodId">
          <el-input
            v-model="generateForm.mealPeriodId"
            maxlength="19"
            placeholder="选填，留空表示全天汇总"
          />
        </el-form-item>
        <el-form-item label="原因">
          <el-input
            v-model="generateForm.reason"
            type="textarea"
            :rows="2"
            maxlength="500"
            show-word-limit
            placeholder="选填"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="generateVisible = false">取消</el-button>
        <el-button type="primary" :loading="generateSubmitting" @click="submitGenerate">
          {{ generateMode === 'single' ? '生成' : '批量生成' }}
        </el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="dimensionVisible"
      title="按维度查询统计快照"
      width="620px"
      :close-on-click-modal="false"
      destroy-on-close
    >
      <el-form
        ref="dimensionFormRef"
        :model="dimensionForm"
        :rules="dimensionRules"
        label-width="100px"
      >
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="餐厅ID" prop="canteenId">
              <el-input v-model="dimensionForm.canteenId" maxlength="19" placeholder="必填，数字ID" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="统计日期" prop="statisticsDate">
              <el-date-picker
                v-model="dimensionForm.statisticsDate"
                type="date"
                value-format="YYYY-MM-DD"
                placeholder="统计日期"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="餐次ID" prop="mealPeriodId">
              <el-input
                v-model="dimensionForm.mealPeriodId"
                maxlength="19"
                placeholder="选填，留空=全天汇总"
              />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
      <div class="canteen-page__toolbar-actions canteen-page__dimension-submit">
        <el-button type="primary" :loading="dimensionLoading" @click="submitDimension">查询</el-button>
      </div>

      <div v-loading="dimensionLoading" class="canteen-page__dimension-result">
        <el-descriptions v-if="dimensionQueried && dimensionResult" :column="2" border>
          <el-descriptions-item label="统计ID">{{ dimensionResult.id }}</el-descriptions-item>
          <el-descriptions-item label="餐厅ID">{{ dimensionResult.canteenId }}</el-descriptions-item>
          <el-descriptions-item label="统计日期">{{ dimensionResult.statisticsDate }}</el-descriptions-item>
          <el-descriptions-item label="餐次">
            {{ mealPeriodText(dimensionResult.mealPeriodId) }}
          </el-descriptions-item>
          <el-descriptions-item label="符合资格人数">
            {{ dimensionResult.eligibleCount ?? '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="实际就餐人数">
            {{ dimensionResult.actualDinerCount ?? '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="就餐份数">{{ dimensionResult.mealQuantity ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="消费金额">{{ dimensionResult.grossAmount ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="补贴金额">{{ dimensionResult.subsidyAmount ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="个人应付金额">
            {{ dimensionResult.payableAmount ?? '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="币种">{{ dimensionResult.currencyCode || '—' }}</el-descriptions-item>
          <el-descriptions-item label="生成时间">
            {{ formatDateTime(dimensionResult.generatedAt) }}
          </el-descriptions-item>
        </el-descriptions>
        <el-alert
          v-else-if="dimensionQueried && !dimensionResult"
          type="warning"
          :closable="false"
          show-icon
          title="该维度暂无统计快照，请先生成对应维度的统计快照。"
        />
        <el-empty v-else :image-size="60" description="填写维度后点击查询" />
      </div>
      <template #footer>
        <el-button @click="dimensionVisible = false">关闭</el-button>
      </template>
    </el-dialog>

    <el-drawer
      :model-value="detailVisible"
      title="统计快照详情"
      size="600px"
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="统计ID">{{ detail.id }}</el-descriptions-item>
          <el-descriptions-item label="公司ID">{{ detail.companyId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="餐厅ID">{{ detail.canteenId }}</el-descriptions-item>
          <el-descriptions-item label="统计日期">{{ detail.statisticsDate }}</el-descriptions-item>
          <el-descriptions-item label="餐次">{{ mealPeriodText(detail.mealPeriodId) }}</el-descriptions-item>
          <el-descriptions-item label="币种">{{ detail.currencyCode || '—' }}</el-descriptions-item>
          <el-descriptions-item label="符合资格人数">{{ detail.eligibleCount ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="实际就餐人数">{{ detail.actualDinerCount ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="就餐份数">{{ detail.mealQuantity ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="消费金额">{{ detail.grossAmount ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="补贴金额">{{ detail.subsidyAmount ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="个人应付金额">{{ detail.payableAmount ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="生成时间">{{ formatDateTime(detail.generatedAt) }}</el-descriptions-item>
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
  margin-bottom: 8px;
}

.canteen-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.canteen-page__toolbar-actions {
  display: flex;
  align-items: center;
  gap: 8px;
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

.canteen-page__dimension-submit {
  justify-content: flex-end;
  margin-bottom: 12px;
}

.canteen-page__dimension-result {
  min-height: 120px;
}
</style>
