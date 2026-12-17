<script setup name="GadReportSnapshotData" lang="ts">
import { nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import {
  appendReportSnapshotData,
  getReportSnapshotData,
  listReportSnapshotData
} from '@/api/gad/report/snapshot-snapshot-data'
import {
  REPORT_SNAPSHOT_APPEND_MAX_ITEMS,
  type ReportSnapshotDataItemPayload,
  type ReportSnapshotDataVO
} from '@/types/gad/report/snapshot-snapshot-data'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/** GAD-11 报表中心 - 统计快照明细页面（菜单组件 gad/report/snapshot/snapshot-data/index）。 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:report:snapshot-data:list',
  query: 'gad:report:snapshot-data:query',
  add: 'gad:report:snapshot-data:add'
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

function isValidNumericId(value: string): boolean {
  return /^\d+$/.test(value) && value !== '0'
}

const CURRENCY_PATTERN = /^[A-Z]{3}$/
const DECIMAL_PATTERN = /^-?\d+(\.\d+)?$/
const POSITIVE_DECIMAL_PATTERN = /^\d+(\.\d+)?$/
const JSON_MAX_LEN = 20000

function prettyJson(value?: string | null): string {
  if (value === null || value === undefined || value.trim() === '') return '—'
  try {
    return JSON.stringify(JSON.parse(value), null, 2)
  } catch {
    return value
  }
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<ReportSnapshotDataVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  snapshotBatchId: '',
  dimensionKey: '',
  currencyCode: ''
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
  const snapshotBatchId = query.snapshotBatchId.trim()
  if (snapshotBatchId !== '' && !isValidNumericId(snapshotBatchId)) {
    ElMessage.warning('快照批次ID必须为大于 0 的数字ID')
    return
  }
  const currencyCode = query.currencyCode.trim()
  if (currencyCode !== '' && !CURRENCY_PATTERN.test(currencyCode)) {
    ElMessage.warning('币种代码必须为 3 位大写字母')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listReportSnapshotData({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      snapshotBatchId: snapshotBatchId || undefined,
      dimensionKey: query.dimensionKey.trim() || undefined,
      currencyCode: currencyCode || undefined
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
  query.snapshotBatchId = ''
  query.dimensionKey = ''
  query.currencyCode = ''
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
const detail = ref<ReportSnapshotDataVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: ReportSnapshotDataVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看统计快照明细详情的权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法查看统计快照明细详情')
    return
  }
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detail.value = null
  detailVisible.value = true
  detailLoading.value = true
  try {
    const result = await getReportSnapshotData(row.id, companyKey.value)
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

// ---------------------------------------------------------------- 追加明细

interface AppendItemForm {
  companyId: string
  dimensionKey: string
  dimensionSnapshot: string
  metricSnapshot: string
  currencyCode: string
  originalAmount: string
  baseCurrencyCode: string
  baseAmount: string
  exchangeRate: string
}

function newAppendItem(): AppendItemForm {
  return {
    companyId: '',
    dimensionKey: '',
    dimensionSnapshot: '',
    metricSnapshot: '',
    currencyCode: '',
    originalAmount: '',
    baseCurrencyCode: '',
    baseAmount: '',
    exchangeRate: ''
  }
}

const appendVisible = ref(false)
const appendSubmitting = ref(false)
const appendBatchId = ref('')
const appendReason = ref('')
const appendItems = ref<AppendItemForm[]>([newAppendItem()])

function resetAppend(): void {
  appendBatchId.value = ''
  appendReason.value = ''
  appendItems.value = [newAppendItem()]
}

async function openAppend(): Promise<void> {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有追加统计快照明细的权限')
    return
  }
  resetAppend()
  appendVisible.value = true
  await nextTick()
}

function addAppendItem(): void {
  if (appendItems.value.length >= REPORT_SNAPSHOT_APPEND_MAX_ITEMS) {
    ElMessage.warning(`单次最多追加 ${REPORT_SNAPSHOT_APPEND_MAX_ITEMS} 条明细`)
    return
  }
  appendItems.value.push(newAppendItem())
}

function removeAppendItem(index: number | string): void {
  if (appendItems.value.length <= 1) return
  appendItems.value.splice(Number(index), 1)
}

function displayItemNo(index: number | string): number {
  return Number(index) + 1
}

function validateJsonField(label: string, text: string): string {
  if (text === '') return `${label}不能为空`
  if (text.length > JSON_MAX_LEN) return `${label}不能超过 ${JSON_MAX_LEN} 个字符`
  try {
    const parsed: unknown = JSON.parse(text)
    if (parsed === null) return `${label}不能为 null`
  } catch {
    return `${label}必须为合法 JSON`
  }
  return ''
}

function validateAppendItem(item: AppendItemForm, index: number): string {
  const prefix = `第 ${index + 1} 条明细：`
  const companyId = item.companyId.trim()
  if (companyId !== '' && !isValidNumericId(companyId)) {
    return `${prefix}公司ID必须为大于 0 的数字ID`
  }
  const dimensionKey = item.dimensionKey.trim()
  if (dimensionKey === '') return `${prefix}请填写维度键`
  if (dimensionKey.length > 255) return `${prefix}维度键不能超过 255 个字符`
  const dimensionError = validateJsonField('维度快照', item.dimensionSnapshot.trim())
  if (dimensionError !== '') return `${prefix}${dimensionError}`
  const metricError = validateJsonField('指标快照', item.metricSnapshot.trim())
  if (metricError !== '') return `${prefix}${metricError}`
  const currencyCode = item.currencyCode.trim()
  if (currencyCode !== '' && !CURRENCY_PATTERN.test(currencyCode)) {
    return `${prefix}币种代码必须为 3 位大写字母`
  }
  const originalAmount = item.originalAmount.trim()
  if (originalAmount !== '' && !DECIMAL_PATTERN.test(originalAmount)) {
    return `${prefix}原币金额必须为合法数值`
  }
  const baseCurrencyCode = item.baseCurrencyCode.trim()
  if (baseCurrencyCode !== '' && !CURRENCY_PATTERN.test(baseCurrencyCode)) {
    return `${prefix}本位币代码必须为 3 位大写字母`
  }
  const baseAmount = item.baseAmount.trim()
  if (baseAmount !== '' && !DECIMAL_PATTERN.test(baseAmount)) {
    return `${prefix}本位币金额必须为合法数值`
  }
  const exchangeRate = item.exchangeRate.trim()
  if (exchangeRate !== '') {
    if (!POSITIVE_DECIMAL_PATTERN.test(exchangeRate) || Number(exchangeRate) <= 0) {
      return `${prefix}汇率必须为大于 0 的数值`
    }
  }
  return ''
}

async function submitAppend(): Promise<void> {
  if (appendSubmitting.value) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法追加统计快照明细')
    return
  }
  const batchId = appendBatchId.value.trim()
  if (batchId === '' || !isValidNumericId(batchId)) {
    ElMessage.warning('快照批次ID必须为大于 0 的数字ID')
    return
  }
  if (appendReason.value.trim().length > 1000) {
    ElMessage.warning('操作原因不能超过 1000 个字符')
    return
  }
  if (appendItems.value.length === 0) {
    ElMessage.warning('请至少添加 1 条明细')
    return
  }
  if (appendItems.value.length > REPORT_SNAPSHOT_APPEND_MAX_ITEMS) {
    ElMessage.warning(`单次最多追加 ${REPORT_SNAPSHOT_APPEND_MAX_ITEMS} 条明细`)
    return
  }
  for (let i = 0; i < appendItems.value.length; i += 1) {
    const item = appendItems.value[i]
    if (!item) continue
    const message = validateAppendItem(item, i)
    if (message !== '') {
      ElMessage.warning(message)
      return
    }
  }
  const items: ReportSnapshotDataItemPayload[] = appendItems.value.map(
    (item: AppendItemForm): ReportSnapshotDataItemPayload => ({
      companyId: item.companyId.trim() || null,
      dimensionKey: item.dimensionKey.trim(),
      dimensionSnapshot: item.dimensionSnapshot.trim(),
      metricSnapshot: item.metricSnapshot.trim(),
      currencyCode: item.currencyCode.trim() || null,
      originalAmount: item.originalAmount.trim() || null,
      baseCurrencyCode: item.baseCurrencyCode.trim() || null,
      baseAmount: item.baseAmount.trim() || null,
      exchangeRate: item.exchangeRate.trim() || null
    })
  )
  appendSubmitting.value = true
  try {
    const ids = await appendReportSnapshotData({
      snapshotBatchId: batchId,
      reason: appendReason.value.trim() || null,
      items
    })
    ElMessage.success(`已追加 ${ids.length} 条统计快照明细`)
    appendVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    appendSubmitting.value = false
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
  appendVisible.value = false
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
  <div class="snapshot-data-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="info"
      :closable="false"
      show-icon
      class="snapshot-data-page__alert"
      title="当前未解析到公司上下文，无法查询或追加统计快照明细。请先选择公司后再操作。"
    />

    <el-card shadow="never" class="snapshot-data-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="快照批次ID">
          <el-input v-model="query.snapshotBatchId" placeholder="数字ID" clearable style="width: 130px" />
        </el-form-item>
        <el-form-item label="维度键">
          <el-input v-model="query.dimensionKey" placeholder="维度键" clearable style="width: 160px" />
        </el-form-item>
        <el-form-item label="币种代码">
          <el-input
            v-model="query.currencyCode"
            placeholder="3 位大写，如 CNY"
            maxlength="3"
            clearable
            style="width: 140px"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" @click="handleQuery">查询</el-button>
          <el-button @click="resetQuery">重置</el-button>
          <el-button v-if="hasPermission(PERM.add)" type="primary" plain @click="openAppend">
            追加明细
          </el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never">
      <div class="snapshot-data-page__toolbar">
        <span class="snapshot-data-page__title">统计快照明细</span>
      </div>
      <el-table v-loading="loading" :data="rows" border empty-text="暂无统计快照明细">
        <el-table-column label="快照批次ID" prop="snapshotBatchId" width="120" align="center" />
        <el-table-column label="公司ID" prop="companyId" width="110" align="center" />
        <el-table-column label="维度键" prop="dimensionKey" min-width="170" show-overflow-tooltip />
        <el-table-column label="币种" prop="currencyCode" width="90" align="center" />
        <el-table-column label="原币金额" prop="originalAmount" width="130" align="right" />
        <el-table-column label="本位币" prop="baseCurrencyCode" width="90" align="center" />
        <el-table-column label="本位币金额" prop="baseAmount" width="130" align="right" />
        <el-table-column label="汇率" prop="exchangeRate" width="110" align="right" />
        <el-table-column label="创建时间" width="165" align="center">
          <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column v-if="hasPermission(PERM.query)" label="操作" width="90" fixed="right" align="center">
          <template #default="{ row }">
            <el-button link type="primary" @click="openDetail(row)">详情</el-button>
          </template>
        </el-table-column>
      </el-table>
      <div class="snapshot-data-page__pagination">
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

    <el-drawer v-model="detailVisible" title="统计快照明细详情" size="720px" append-to-body>
      <div v-loading="detailLoading">
        <template v-if="detail">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="快照批次ID">
              {{ detail.snapshotBatchId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="公司ID">{{ detail.companyId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="维度键">{{ detail.dimensionKey || '—' }}</el-descriptions-item>
            <el-descriptions-item label="币种代码">{{ detail.currencyCode || '—' }}</el-descriptions-item>
            <el-descriptions-item label="原币金额">{{ detail.originalAmount || '—' }}</el-descriptions-item>
            <el-descriptions-item label="本位币代码">
              {{ detail.baseCurrencyCode || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="本位币金额">{{ detail.baseAmount || '—' }}</el-descriptions-item>
            <el-descriptions-item label="汇率">{{ detail.exchangeRate || '—' }}</el-descriptions-item>
            <el-descriptions-item label="创建时间">
              {{ formatDateTime(detail.createdAt) }}
            </el-descriptions-item>
          </el-descriptions>
          <div class="snapshot-data-page__section">
            <div class="snapshot-data-page__section-title">维度快照</div>
            <pre class="snapshot-data-page__json">{{ prettyJson(detail.dimensionSnapshot) }}</pre>
          </div>
          <div class="snapshot-data-page__section">
            <div class="snapshot-data-page__section-title">指标快照</div>
            <pre class="snapshot-data-page__json">{{ prettyJson(detail.metricSnapshot) }}</pre>
          </div>
        </template>
        <el-empty v-else-if="!detailLoading" description="暂无详情" />
      </div>
    </el-drawer>

    <el-drawer v-model="appendVisible" title="追加统计快照明细" size="820px" append-to-body>
      <div class="snapshot-data-page__form">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="snapshot-data-page__append-tip"
          title="仅生成中状态的快照批次可追加明细；单条公司ID需与批次归属一致，批次为集团级时公司ID必填；折算视图批次必须填写本位币代码、本位币金额与汇率。"
        />
        <el-form label-width="110px" @submit.prevent>
          <el-form-item label="快照批次ID" required>
            <el-input
              v-model="appendBatchId"
              maxlength="19"
              placeholder="数字ID"
              style="width: 240px"
            />
          </el-form-item>
          <el-form-item label="操作原因">
            <el-input
              v-model="appendReason"
              type="textarea"
              :rows="2"
              maxlength="1000"
              show-word-limit
              placeholder="选填"
            />
          </el-form-item>
        </el-form>

        <div class="snapshot-data-page__items-header">
          <span class="snapshot-data-page__items-title">
            明细列表（{{ appendItems.length }} / {{ REPORT_SNAPSHOT_APPEND_MAX_ITEMS }}）
          </span>
          <el-button type="primary" plain size="small" @click="addAppendItem">添加明细</el-button>
        </div>

        <el-card
          v-for="(item, index) in appendItems"
          :key="index"
          shadow="never"
          class="snapshot-data-page__item-card"
        >
          <template #header>
            <div class="snapshot-data-page__item-header">
              <span>第 {{ displayItemNo(index) }} 条</span>
              <el-button
                link
                type="danger"
                :disabled="appendItems.length <= 1"
                @click="removeAppendItem(index)"
              >
                删除
              </el-button>
            </div>
          </template>
          <el-form label-width="110px" @submit.prevent>
            <el-form-item label="公司ID">
              <el-input
                v-model="item.companyId"
                maxlength="19"
                placeholder="选填；批次为集团级时必填"
                style="width: 220px"
              />
            </el-form-item>
            <el-form-item label="维度键" required>
              <el-input
                v-model="item.dimensionKey"
                maxlength="255"
                placeholder="必填，最多 255 字符"
              />
            </el-form-item>
            <el-form-item label="维度快照" required>
              <el-input
                v-model="item.dimensionSnapshot"
                type="textarea"
                :rows="2"
                placeholder="必填，合法 JSON，如 {&quot;org&quot;:&quot;001&quot;}"
              />
            </el-form-item>
            <el-form-item label="指标快照" required>
              <el-input
                v-model="item.metricSnapshot"
                type="textarea"
                :rows="2"
                placeholder="必填，合法 JSON，如 {&quot;amount&quot;:&quot;100.00&quot;}"
              />
            </el-form-item>
            <el-form-item label="币种代码">
              <el-input
                v-model="item.currencyCode"
                maxlength="3"
                placeholder="选填，3 位大写字母"
                style="width: 180px"
              />
            </el-form-item>
            <el-form-item label="原币金额">
              <el-input
                v-model="item.originalAmount"
                placeholder="选填，数值字符串"
                style="width: 220px"
              />
            </el-form-item>
            <el-form-item label="本位币代码">
              <el-input
                v-model="item.baseCurrencyCode"
                maxlength="3"
                placeholder="选填，3 位大写字母"
                style="width: 180px"
              />
            </el-form-item>
            <el-form-item label="本位币金额">
              <el-input
                v-model="item.baseAmount"
                placeholder="选填，数值字符串"
                style="width: 220px"
              />
            </el-form-item>
            <el-form-item label="汇率">
              <el-input
                v-model="item.exchangeRate"
                placeholder="选填，大于 0 的数值"
                style="width: 220px"
              />
            </el-form-item>
          </el-form>
        </el-card>
      </div>
      <template #footer>
        <div class="snapshot-data-page__footer">
          <el-button @click="appendVisible = false">取 消</el-button>
          <el-button type="primary" :loading="appendSubmitting" @click="submitAppend">
            确认追加
          </el-button>
        </div>
      </template>
    </el-drawer>
  </div>
</template>

<style scoped>
.snapshot-data-page__alert {
  margin-bottom: 12px;
}

.snapshot-data-page__filter {
  margin-bottom: 12px;
}

.snapshot-data-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.snapshot-data-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.snapshot-data-page__title {
  font-size: 15px;
  font-weight: 600;
}

.snapshot-data-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.snapshot-data-page__form {
  padding: 0 12px;
}

.snapshot-data-page__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.snapshot-data-page__section {
  margin-top: 12px;
}

.snapshot-data-page__section-title {
  margin-bottom: 4px;
  font-size: 13px;
  font-weight: 600;
}

.snapshot-data-page__json {
  margin: 0;
  padding: 8px 10px;
  max-height: 220px;
  overflow: auto;
  font-size: 12px;
  line-height: 1.5;
  background: var(--el-fill-color-light);
  border-radius: 4px;
  white-space: pre-wrap;
  word-break: break-all;
}

.snapshot-data-page__append-tip {
  margin-bottom: 12px;
}

.snapshot-data-page__items-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.snapshot-data-page__items-title {
  font-size: 14px;
  font-weight: 600;
}

.snapshot-data-page__item-card {
  margin-bottom: 12px;
}

.snapshot-data-page__item-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
  font-weight: 600;
}
</style>
