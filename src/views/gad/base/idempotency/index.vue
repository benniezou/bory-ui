<script setup name="GadBaseIdempotency" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import { getIdempotencyRecord, listIdempotencyRecords } from '@/api/gad/base/idempotency-record'
import {
  IDEMPOTENCY_STATUS_OPTIONS,
  processStatusLabel,
  processStatusTagType,
  type IdempotencyRecordVO
} from '@/types/gad/base/idempotency-record'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'
import IdempotencyDetail from './components/IdempotencyDetail.vue'
import IdempotencyAcquireDialog from './components/IdempotencyAcquireDialog.vue'
import IdempotencyCompleteDialog from './components/IdempotencyCompleteDialog.vue'
import IdempotencyFailDialog from './components/IdempotencyFailDialog.vue'

/**
 * GAD-01 公共幂等记录列表页（菜单组件 gad/base/idempotency/index）。
 *
 * - 只读列表 + 状态推进：占用（acquire）、标记成功（complete）、标记失败（fail）全部按公司隔离；
 * - 列表按创建时间倒序，支持幂等键模糊、业务域/类型/动作/业务ID/状态与创建时间区间筛选；
 * - 推进动作以 (companyId, idempotencyKey) 定位，requestDigest 必须与原占用摘要一致；
 * - 仅 PROCESSING 记录可完成或失败，不提供物理删除。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:base:idempotency:list',
  query: 'gad:base:idempotency:query',
  acquire: 'gad:base:idempotency:acquire',
  complete: 'gad:base:idempotency:complete',
  fail: 'gad:base:idempotency:fail'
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

function digestShort(value?: string | null): string {
  const text = value ?? ''
  if (text === '') return '—'
  return text.length > 12 ? `${text.slice(0, 12)}…` : text
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<IdempotencyRecordVO[]>([])
const total = ref(0)
const timeRange = ref<string[] | null>([])

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  idempotencyKey: '',
  businessDomain: '',
  businessType: '',
  businessId: '',
  actionCode: '',
  processStatus: ''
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
  const range = timeRange.value ?? []
  const startTime = range.length === 2 ? range[0] : undefined
  const endTime = range.length === 2 ? range[1] : undefined
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listIdempotencyRecords({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      idempotencyKey: query.idempotencyKey.trim() || undefined,
      businessDomain: query.businessDomain.trim() || undefined,
      businessType: query.businessType.trim() || undefined,
      businessId: businessId || undefined,
      actionCode: query.actionCode.trim() || undefined,
      processStatus: query.processStatus || undefined,
      startTime,
      endTime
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
  query.idempotencyKey = ''
  query.businessDomain = ''
  query.businessType = ''
  query.businessId = ''
  query.actionCode = ''
  query.processStatus = ''
  timeRange.value = []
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

function handleChanged(): void {
  void getList()
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<IdempotencyRecordVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getIdempotencyRecord(detailId.value, companyKey.value)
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

async function openDetail(row: IdempotencyRecordVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看幂等记录详情的权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法查看幂等记录详情')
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

// ---------------------------------------------------------------- 占用 / 完成 / 失败

const acquireVisible = ref(false)
const completeVisible = ref(false)
const completeKey = ref('')
const completeDigest = ref('')
const failVisible = ref(false)
const failKey = ref('')
const failDigest = ref('')

function openAcquire(): void {
  if (!hasPermission(PERM.acquire)) {
    ElMessage.warning('当前用户没有占用幂等键权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法占用幂等键')
    return
  }
  acquireVisible.value = true
}

function openComplete(row?: IdempotencyRecordVO): void {
  if (!hasPermission(PERM.complete)) {
    ElMessage.warning('当前用户没有标记幂等记录成功权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法标记幂等记录成功')
    return
  }
  if (row && row.processStatus !== 'PROCESSING') {
    ElMessage.warning('仅处理中（PROCESSING）记录可标记成功')
    return
  }
  completeKey.value = row?.idempotencyKey ?? ''
  completeDigest.value = row?.requestDigest ?? ''
  completeVisible.value = true
}

function openFail(row?: IdempotencyRecordVO): void {
  if (!hasPermission(PERM.fail)) {
    ElMessage.warning('当前用户没有标记幂等记录失败权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法标记幂等记录失败')
    return
  }
  if (row && row.processStatus !== 'PROCESSING') {
    ElMessage.warning('仅处理中（PROCESSING）记录可标记失败')
    return
  }
  failKey.value = row?.idempotencyKey ?? ''
  failDigest.value = row?.requestDigest ?? ''
  failVisible.value = true
}

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  query.pageNum = 1
  detailVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
  acquireVisible.value = false
  completeVisible.value = false
  failVisible.value = false
  completeKey.value = ''
  completeDigest.value = ''
  failKey.value = ''
  failDigest.value = ''
  listRequestSeq += 1
  loading.value = false
  if (value === '') {
    rows.value = []
    total.value = 0
    return
  }
  void getList()
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="idem-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="idem-page__alert"
      title="缺少公司上下文：幂等记录按公司隔离，请从公司范围进入页面，或通过路由参数指定 companyId。"
    />

    <el-card shadow="never" class="idem-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="幂等键">
          <el-input
            v-model="query.idempotencyKey"
            clearable
            maxlength="128"
            placeholder="模糊匹配"
            style="width: 190px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="业务域">
          <el-input
            v-model="query.businessDomain"
            clearable
            maxlength="40"
            placeholder="精确匹配"
            style="width: 120px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="对象类型">
          <el-input
            v-model="query.businessType"
            clearable
            maxlength="80"
            placeholder="精确匹配"
            style="width: 140px"
            @keyup.enter="handleQuery"
          />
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
        <el-form-item label="动作编码">
          <el-input
            v-model="query.actionCode"
            clearable
            maxlength="60"
            placeholder="精确匹配"
            style="width: 140px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="处理状态">
          <el-select
            v-model="query.processStatus"
            clearable
            placeholder="全部"
            style="width: 185px"
          >
            <el-option
              v-for="item in IDEMPOTENCY_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="创建时间">
          <el-date-picker
            v-model="timeRange"
            type="datetimerange"
            value-format="YYYY-MM-DD HH:mm:ss"
            format="YYYY-MM-DD HH:mm:ss"
            range-separator="至"
            start-placeholder="开始时间"
            end-placeholder="结束时间"
            clearable
            style="width: 340px"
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
        <div class="idem-page__toolbar">
          <span class="idem-page__title">幂等记录</span>
          <div class="idem-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.acquire)" type="primary" @click="openAcquire">
              占用幂等键
            </el-button>
            <el-button v-if="hasPermission(PERM.complete)" @click="openComplete()">
              标记成功
            </el-button>
            <el-button v-if="hasPermission(PERM.fail)" type="danger" plain @click="openFail()">
              标记失败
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
        empty-text="暂无幂等记录"
      >
        <el-table-column
          label="幂等键"
          prop="idempotencyKey"
          min-width="200"
          show-overflow-tooltip
        />
        <el-table-column label="业务域" prop="businessDomain" min-width="100" show-overflow-tooltip />
        <el-table-column label="对象类型" prop="businessType" min-width="130" show-overflow-tooltip />
        <el-table-column label="业务ID" prop="businessId" min-width="150" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.businessId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="动作编码" prop="actionCode" min-width="110" show-overflow-tooltip />
        <el-table-column label="请求摘要" min-width="140">
          <template #default="{ row }">
            <el-tooltip
              :content="row.requestDigest || '—'"
              placement="top"
              :disabled="!row.requestDigest"
            >
              <span class="idem-page__mono">{{ digestShort(row.requestDigest) }}</span>
            </el-tooltip>
          </template>
        </el-table-column>
        <el-table-column label="处理状态" width="110" align="center">
          <template #default="{ row }">
            <el-tag :type="processStatusTagType(row.processStatus)" size="small">
              {{ processStatusLabel(row.processStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="错误编码" min-width="140" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.errorCode || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="错误信息" min-width="180" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.errorMessage || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="完成时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.completedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="过期时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.expiresAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="215" fixed="right">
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
              v-if="hasPermission(PERM.complete) && row.processStatus === 'PROCESSING'"
              link
              type="success"
              size="small"
              @click="openComplete(row)"
            >
              标记成功
            </el-button>
            <el-button
              v-if="hasPermission(PERM.fail) && row.processStatus === 'PROCESSING'"
              link
              type="danger"
              size="small"
              @click="openFail(row)"
            >
              标记失败
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="idem-page__pagination">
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

    <IdempotencyDetail
      :model-value="detailVisible"
      :detail="detail"
      :loading="detailLoading"
      @update:model-value="handleDetailVisibleChange"
    />

    <IdempotencyAcquireDialog
      v-model="acquireVisible"
      :company-id="companyKey"
      @changed="handleChanged"
    />

    <IdempotencyCompleteDialog
      v-model="completeVisible"
      :company-id="companyKey"
      :preset-key="completeKey"
      :preset-digest="completeDigest"
      @saved="handleChanged"
    />

    <IdempotencyFailDialog
      v-model="failVisible"
      :company-id="companyKey"
      :preset-key="failKey"
      :preset-digest="failDigest"
      @saved="handleChanged"
    />
  </div>
</template>

<style scoped>
.idem-page__alert {
  margin-bottom: 12px;
}

.idem-page__filter {
  margin-bottom: 12px;
}

.idem-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.idem-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.idem-page__title {
  font-size: 15px;
  font-weight: 600;
}

.idem-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.idem-page__mono {
  font-family: 'Courier New', Courier, monospace;
}

.idem-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
</style>
