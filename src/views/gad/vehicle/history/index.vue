<script setup name="GadVehicleHistory" lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import { getVehicleHistory, listVehicleHistories } from '@/api/gad/vehicle/history'
import {
  BUSINESS_TYPE_OPTIONS,
  CHANGE_TYPE_OPTIONS,
  businessTypeLabel,
  changeTypeLabel,
  changeTypeTagType,
  type VehicleHistoryVO
} from '@/types/gad/vehicle/history'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-08 车辆业务历史页（菜单组件 gad/vehicle/history/index，只读）。
 *
 * - 覆盖端点：GET /list、GET /{id}；
 * - 按业务类型/业务ID/变更类型/操作人/发生时间区间过滤，发生时间倒序；
 * - beforeSnapshot / afterSnapshot 为 JSON 文本，展示时尽量格式化。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:vehicle:history:list',
  query: 'gad:vehicle:history:query'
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

function snapshotText(value?: string | null): string {
  const text = (value ?? '').trim()
  if (text === '') return '—'
  try {
    return JSON.stringify(JSON.parse(text), null, 2)
  } catch {
    return text
  }
}

const loading = ref(false)
const rows = ref<VehicleHistoryVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  businessType: '',
  businessId: '',
  changeType: '',
  operatorId: '',
  fromTime: '',
  toTime: ''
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
  if (query.businessId.trim() !== '' && !/^\d+$/.test(query.businessId.trim())) {
    ElMessage.warning('业务ID必须为数字')
    return
  }
  if (query.operatorId.trim() !== '' && !/^\d+$/.test(query.operatorId.trim())) {
    ElMessage.warning('操作人ID必须为数字')
    return
  }
  if (query.fromTime !== '' && query.toTime !== '' && query.fromTime > query.toTime) {
    ElMessage.warning('开始时间不能晚于结束时间')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listVehicleHistories({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      businessType: query.businessType || undefined,
      businessId: query.businessId.trim() || undefined,
      changeType: query.changeType || undefined,
      operatorId: query.operatorId.trim() || undefined,
      fromTime: query.fromTime || undefined,
      toTime: query.toTime || undefined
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
  query.fromTime = ''
  query.toTime = ''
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
const detail = ref<VehicleHistoryVO | null>(null)
let detailRequestSeq = 0

const beforeSnapshotText = computed(() => snapshotText(detail.value?.beforeSnapshot))
const afterSnapshotText = computed(() => snapshotText(detail.value?.afterSnapshot))

async function loadDetail(): Promise<void> {
  if (detailId.value === '') return
  if (companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getVehicleHistory(detailId.value, companyKey.value)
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

async function openDetail(row: VehicleHistoryVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看车辆历史详情的权限')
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
    detailId.value = ''
    detail.value = null
  }
}

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  detailVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detailId.value = ''
  detail.value = null
  query.pageNum = 1
  query.businessType = ''
  query.businessId = ''
  query.changeType = ''
  query.operatorId = ''
  query.fromTime = ''
  query.toTime = ''
  rows.value = []
  total.value = 0
  void getList()
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="veh-history-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="veh-history-page__alert"
      title="缺少公司上下文，无法查询车辆业务历史。请先选择或传入公司。"
    />

    <el-card shadow="never" class="veh-history-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="业务类型">
          <el-select v-model="query.businessType" clearable placeholder="全部" style="width: 150px">
            <el-option
              v-for="item in BUSINESS_TYPE_OPTIONS"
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
            style="width: 140px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="变更类型">
          <el-select v-model="query.changeType" clearable placeholder="全部" style="width: 140px">
            <el-option
              v-for="item in CHANGE_TYPE_OPTIONS"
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
            placeholder="数字ID"
            style="width: 130px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="开始时间">
          <el-date-picker
            v-model="query.fromTime"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            format="YYYY-MM-DD HH:mm:ss"
            placeholder="起始时间"
            style="width: 190px"
          />
        </el-form-item>
        <el-form-item label="结束时间">
          <el-date-picker
            v-model="query.toTime"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            format="YYYY-MM-DD HH:mm:ss"
            placeholder="截止时间"
            style="width: 190px"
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
        <div class="veh-history-page__toolbar">
          <span class="veh-history-page__title">车辆业务历史</span>
        </div>
      </template>

      <el-table
        v-loading="loading"
        :data="rows"
        border
        stripe
        row-key="id"
        empty-text="暂无车辆业务历史"
      >
        <el-table-column label="历史ID" prop="id" width="150" show-overflow-tooltip />
        <el-table-column label="业务类型" width="110" align="center">
          <template #default="{ row }">
            {{ businessTypeLabel(row.businessType) }}
          </template>
        </el-table-column>
        <el-table-column label="业务ID" prop="businessId" width="130" show-overflow-tooltip />
        <el-table-column label="变更类型" width="110" align="center">
          <template #default="{ row }">
            <el-tag :type="changeTypeTagType(row.changeType)" size="small">
              {{ changeTypeLabel(row.changeType) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="变更原因" min-width="220" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.changeReason || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="操作人ID" prop="operatorId" width="130" show-overflow-tooltip />
        <el-table-column label="发生时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.operatedAt) }}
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

      <div class="veh-history-page__pagination">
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

    <el-drawer
      :model-value="detailVisible"
      title="车辆业务历史详情"
      size="760px"
      append-to-body
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading" class="veh-history-page__detail">
        <template v-if="detail">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="历史ID">{{ detail.id || '—' }}</el-descriptions-item>
            <el-descriptions-item label="公司ID">{{ detail.companyId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="业务类型">
              {{ businessTypeLabel(detail.businessType) }}
            </el-descriptions-item>
            <el-descriptions-item label="业务ID">{{ detail.businessId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="变更类型">
              <el-tag :type="changeTypeTagType(detail.changeType)" size="small">
                {{ changeTypeLabel(detail.changeType) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="操作人ID">
              {{ detail.operatorId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="发生时间" :span="2">
              {{ formatDateTime(detail.operatedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="变更原因" :span="2">
              {{ detail.changeReason || '—' }}
            </el-descriptions-item>
          </el-descriptions>

          <div class="veh-history-page__snapshot">
            <div class="veh-history-page__snapshot-title">变更前快照</div>
            <pre class="veh-history-page__json">{{ beforeSnapshotText }}</pre>
          </div>
          <div class="veh-history-page__snapshot">
            <div class="veh-history-page__snapshot-title">变更后快照</div>
            <pre class="veh-history-page__json">{{ afterSnapshotText }}</pre>
          </div>
        </template>
        <el-empty v-else-if="!detailLoading" :image-size="72" description="暂无历史详情" />
      </div>
      <template #footer>
        <div class="veh-history-page__drawer-footer">
          <el-button @click="handleDetailVisibleChange(false)">关 闭</el-button>
        </div>
      </template>
    </el-drawer>
  </div>
</template>

<style scoped>
.veh-history-page__alert {
  margin-bottom: 12px;
}

.veh-history-page__filter {
  margin-bottom: 12px;
}

.veh-history-page__filter :deep(.el-form-item) {
  margin-bottom: 8px;
}

.veh-history-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.veh-history-page__title {
  font-size: 15px;
  font-weight: 600;
}

.veh-history-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.veh-history-page__detail {
  min-height: 180px;
}

.veh-history-page__snapshot {
  margin-top: 14px;
}

.veh-history-page__snapshot-title {
  margin-bottom: 6px;
  font-size: 13px;
  font-weight: 600;
}

.veh-history-page__json {
  margin: 0;
  padding: 10px 12px;
  max-height: 280px;
  overflow: auto;
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-all;
  background: var(--el-fill-color-light);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
}

.veh-history-page__drawer-footer {
  display: flex;
  justify-content: flex-end;
}
</style>
