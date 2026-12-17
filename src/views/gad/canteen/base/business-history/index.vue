<script setup name="GadCanteenBusinessHistory" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import {
  getBusinessHistory,
  listBusinessHistories
} from '@/api/gad/canteen/business-history'
import {
  HISTORY_BUSINESS_TYPE_OPTIONS,
  HISTORY_CHANGE_TYPE_OPTIONS,
  historyBusinessTypeLabel,
  historyChangeTypeLabel,
  historyChangeTypeTagType,
  type BusinessHistoryVO
} from '@/types/gad/canteen/business-history'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-07.11 餐厅业务历史（菜单组件 gad/canteen/base/business-history/index）。
 *
 * - 只读查询：仅覆盖列表与详情端点，不提供新增/编辑/动作按钮；
 * - 查询条件对齐 CanteenBusinessHistoryQuery（businessType/businessId/changeType/operatorId/operatedFrom/operatedTo）；
 * - 前后快照以格式化 JSON 只读展示，解析失败时原样展示。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:canteen:business-history:list',
  query: 'gad:canteen:business-history:query'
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

function formatSnapshot(snapshot?: string | null): string {
  if (snapshot === null || snapshot === undefined || snapshot.trim() === '') return '无快照数据'
  try {
    const parsed: unknown = JSON.parse(snapshot)
    return JSON.stringify(parsed, null, 2)
  } catch {
    return snapshot
  }
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<BusinessHistoryVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  businessType: '',
  businessId: '',
  changeType: '',
  operatorId: '',
  dateRange: [] as string[]
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const businessId = query.businessId.trim()
  if (businessId !== '' && !/^[1-9]\d*$/.test(businessId)) {
    ElMessage.warning('业务ID必须为正整数')
    return
  }
  const operatorId = query.operatorId.trim()
  if (operatorId !== '' && !/^[1-9]\d*$/.test(operatorId)) {
    ElMessage.warning('操作人ID必须为正整数')
    return
  }
  const operatedFrom = query.dateRange.length === 2 ? query.dateRange[0] : undefined
  const operatedTo = query.dateRange.length === 2 ? query.dateRange[1] : undefined
  if (operatedFrom !== undefined && operatedTo !== undefined && operatedFrom > operatedTo) {
    ElMessage.warning('操作开始时间不能晚于结束时间')
    return
  }
  const seq = ++listRequestSeq
  loading.value = true
  try {
    const result = await listBusinessHistories({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      businessType: query.businessType || undefined,
      businessId: businessId || undefined,
      changeType: query.changeType || undefined,
      operatorId: operatorId || undefined,
      operatedFrom,
      operatedTo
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
  query.dateRange = []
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
const detail = ref<BusinessHistoryVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: BusinessHistoryVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看业务历史详情的权限')
    return
  }
  detail.value = null
  detailVisible.value = true
  const seq = ++detailRequestSeq
  detailLoading.value = true
  try {
    const result = await getBusinessHistory(row.id, companyKey.value)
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

function handleDetailClosed(): void {
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
}

// ---------------------------------------------------------------- 公司切换 / 初始化

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  listRequestSeq += 1
  loading.value = false
  detailVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
  rows.value = []
  total.value = 0
  query.pageNum = 1
  query.businessType = ''
  query.businessId = ''
  query.changeType = ''
  query.operatorId = ''
  query.dateRange = []
  if (value !== '') {
    void getList()
  }
})

onMounted(() => {
  if (companyKey.value !== '') {
    void getList()
  }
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
      title="当前未解析到公司上下文：业务历史必须按公司隔离查询，请先选择公司。"
    />

    <template v-else>
      <el-card shadow="never" class="history-page__filter">
        <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
          <el-form-item label="业务类型">
            <el-select v-model="query.businessType" clearable placeholder="全部" style="width: 130px">
              <el-option v-for="item in HISTORY_BUSINESS_TYPE_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="业务ID">
            <el-input v-model="query.businessId" clearable maxlength="20" placeholder="正整数" style="width: 120px" @keyup.enter="handleQuery" />
          </el-form-item>
          <el-form-item label="变更类型">
            <el-select v-model="query.changeType" clearable placeholder="全部" style="width: 125px">
              <el-option v-for="item in HISTORY_CHANGE_TYPE_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="操作人ID">
            <el-input v-model="query.operatorId" clearable maxlength="20" placeholder="正整数" style="width: 120px" @keyup.enter="handleQuery" />
          </el-form-item>
          <el-form-item label="操作时间">
            <el-date-picker
              v-model="query.dateRange"
              type="datetimerange"
              value-format="YYYY-MM-DD HH:mm:ss"
              range-separator="至"
              start-placeholder="开始时间"
              end-placeholder="结束时间"
              unlink-panels
              style="width: 360px"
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
            <span class="history-page__title">业务历史</span>
            <span class="history-page__hint">业务历史仅追加、不可修改或删除，此处仅提供只读查询。</span>
          </div>
        </template>

        <el-table v-loading="loading" :data="rows" border stripe row-key="id" empty-text="暂无业务历史数据">
          <el-table-column label="业务类型" width="110" align="center">
            <template #default="{ row }">{{ historyBusinessTypeLabel(row.businessType) }}</template>
          </el-table-column>
          <el-table-column label="业务ID" prop="businessId" width="100" align="center">
            <template #default="{ row }">{{ row.businessId || '—' }}</template>
          </el-table-column>
          <el-table-column label="变更类型" width="100" align="center">
            <template #default="{ row }">
              <el-tag :type="historyChangeTypeTagType(row.changeType)" size="small">{{ historyChangeTypeLabel(row.changeType) }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="变更原因" min-width="200" show-overflow-tooltip>
            <template #default="{ row }">{{ row.changeReason || '—' }}</template>
          </el-table-column>
          <el-table-column label="操作人ID" width="100" align="center">
            <template #default="{ row }">{{ row.operatorId || '—' }}</template>
          </el-table-column>
          <el-table-column label="操作时间" width="165">
            <template #default="{ row }">{{ formatDateTime(row.operatedAt) }}</template>
          </el-table-column>
          <el-table-column label="记录时间" width="165">
            <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="90" fixed="right" align="center">
            <template #default="{ row }">
              <el-button v-if="hasPermission(PERM.query)" link type="primary" size="small" @click="openDetail(row)">详情</el-button>
            </template>
          </el-table-column>
        </el-table>

        <el-pagination
          class="history-page__pagination"
          :current-page="query.pageNum"
          :page-size="query.pageSize"
          :total="total"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next, jumper"
          @size-change="handleSizeChange"
          @current-change="handlePageChange"
        />
      </el-card>
    </template>

    <el-drawer v-model="detailVisible" title="业务历史详情" size="680px" append-to-body @closed="handleDetailClosed">
      <div v-loading="detailLoading">
        <template v-if="detail !== null">
          <el-descriptions :column="2" border size="small" class="history-page__descriptions">
            <el-descriptions-item label="记录ID">{{ detail.id }}</el-descriptions-item>
            <el-descriptions-item label="业务类型">{{ historyBusinessTypeLabel(detail.businessType) }}</el-descriptions-item>
            <el-descriptions-item label="业务ID">{{ detail.businessId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="变更类型">
              <el-tag :type="historyChangeTypeTagType(detail.changeType)" size="small">{{ historyChangeTypeLabel(detail.changeType) }}</el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="操作人ID">{{ detail.operatorId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="操作时间">{{ formatDateTime(detail.operatedAt) }}</el-descriptions-item>
            <el-descriptions-item label="记录时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
            <el-descriptions-item label="公司ID">{{ detail.companyId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="变更原因" :span="2">{{ detail.changeReason || '—' }}</el-descriptions-item>
          </el-descriptions>

          <div class="history-page__snapshot">
            <div class="history-page__snapshot-title">变更前快照</div>
            <pre class="history-page__pre">{{ formatSnapshot(detail.beforeSnapshot) }}</pre>
          </div>
          <div class="history-page__snapshot">
            <div class="history-page__snapshot-title">变更后快照</div>
            <pre class="history-page__pre">{{ formatSnapshot(detail.afterSnapshot) }}</pre>
          </div>
        </template>
        <el-empty v-else description="暂无详情数据" />
      </div>
    </el-drawer>
  </div>
</template>

<style scoped lang="scss">
.history-page__alert {
  margin-bottom: 12px;
}

.history-page__filter {
  margin-bottom: 12px;
}

.history-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.history-page__title {
  font-size: 15px;
  font-weight: 600;
}

.history-page__hint {
  color: #909399;
  font-size: 12px;
  line-height: 1.4;
}

.history-page__pagination {
  margin-top: 16px;
  justify-content: flex-end;
}

.history-page__descriptions {
  margin-bottom: 16px;
}

.history-page__snapshot {
  margin-bottom: 16px;
}

.history-page__snapshot-title {
  margin-bottom: 6px;
  font-size: 13px;
  font-weight: 600;
  color: #303133;
}

.history-page__pre {
  margin: 0;
  padding: 12px;
  max-height: 320px;
  overflow: auto;
  background: #f5f7fa;
  border: 1px solid #ebeef5;
  border-radius: 4px;
  font-family: Menlo, Consolas, 'Courier New', monospace;
  font-size: 12px;
  line-height: 1.5;
  color: #303133;
  white-space: pre-wrap;
  word-break: break-word;
}
</style>
