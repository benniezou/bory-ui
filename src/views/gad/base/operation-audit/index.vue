<script setup name="GadBaseOperationAudit" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import { getOperationAudit, listOperationAudits } from '@/api/gad/base/operation-audit'
import {
  AUDIT_ACTION_OPTIONS,
  auditActionLabel,
  auditActionTagType,
  type OperationAuditVO
} from '@/types/gad/base/operation-audit'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'
import OperationAuditDetail from './components/OperationAuditDetail.vue'

/**
 * GAD-01 公共操作审计列表页（菜单组件 gad/base/operation-audit/index）。
 *
 * - 只读页面，按公司隔离；记录由各业务模块写入，本页不提供新增/修改/删除；
 * - 支持业务域/对象类型/对象ID/动作/操作人ID/操作人名称/操作时间区间筛选；
 * - 操作时间区间按 operatedAt 落在 [startTime, endTime] 匹配。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:base:audit:list',
  query: 'gad:base:audit:query'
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

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<OperationAuditVO[]>([])
const total = ref(0)
const timeRange = ref<string[] | null>([])

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  businessDomain: '',
  businessType: '',
  businessId: '',
  actionCode: '',
  operatorId: '',
  operatorName: ''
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
    ElMessage.warning('业务对象ID必须为数字')
    return
  }
  const operatorId = query.operatorId.trim()
  if (operatorId !== '' && !/^\d+$/.test(operatorId)) {
    ElMessage.warning('操作人ID必须为数字')
    return
  }
  const range = timeRange.value ?? []
  const startTime = range.length === 2 ? range[0] : undefined
  const endTime = range.length === 2 ? range[1] : undefined
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listOperationAudits({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      businessDomain: query.businessDomain.trim() || undefined,
      businessType: query.businessType.trim() || undefined,
      businessId: businessId || undefined,
      actionCode: query.actionCode.trim() || undefined,
      operatorId: operatorId || undefined,
      operatorName: query.operatorName.trim() || undefined,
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
  query.businessDomain = ''
  query.businessType = ''
  query.businessId = ''
  query.actionCode = ''
  query.operatorId = ''
  query.operatorName = ''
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

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<OperationAuditVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getOperationAudit(detailId.value, companyKey.value)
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

async function openDetail(row: OperationAuditVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看操作审计详情的权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法查看操作审计详情')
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

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  query.pageNum = 1
  detailVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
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
  <div class="audit-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="audit-page__alert"
      title="缺少公司上下文：请从公司范围进入页面，或通过路由参数指定 companyId。"
    />

    <el-card shadow="never" class="audit-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="业务域">
          <el-input
            v-model="query.businessDomain"
            clearable
            maxlength="40"
            placeholder="精确匹配"
            style="width: 140px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="对象类型">
          <el-input
            v-model="query.businessType"
            clearable
            maxlength="80"
            placeholder="精确匹配"
            style="width: 150px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="对象ID">
          <el-input
            v-model="query.businessId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 140px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="操作类型">
          <el-select
            v-model="query.actionCode"
            clearable
            filterable
            allow-create
            default-first-option
            placeholder="全部"
            style="width: 150px"
          >
            <el-option
              v-for="item in AUDIT_ACTION_OPTIONS"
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
            style="width: 140px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="操作人名称">
          <el-input
            v-model="query.operatorName"
            clearable
            maxlength="100"
            placeholder="模糊匹配"
            style="width: 140px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="操作时间">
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
        <div class="audit-page__toolbar">
          <span class="audit-page__title">操作审计</span>
          <span class="audit-page__tip">只读留痕：由各业务模块写入，按操作时间倒序展示</span>
        </div>
      </template>

      <el-table
        v-loading="loading"
        :data="rows"
        border
        stripe
        row-key="id"
        empty-text="暂无操作审计记录"
      >
        <el-table-column label="操作时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.operatedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="业务域" prop="businessDomain" min-width="100" show-overflow-tooltip />
        <el-table-column label="对象类型" prop="businessType" min-width="130" show-overflow-tooltip />
        <el-table-column label="对象ID" prop="businessId" min-width="150" show-overflow-tooltip />
        <el-table-column label="操作类型" width="125" align="center">
          <template #default="{ row }">
            <el-tag :type="auditActionTagType(row.actionCode)" size="small">
              {{ auditActionLabel(row.actionCode) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作人" min-width="120" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.operatorName || row.operatorId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="操作原因" prop="changeReason" min-width="180" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.changeReason || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="来源IP" prop="sourceIp" min-width="120" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.sourceIp || '—' }}
          </template>
        </el-table-column>
        <el-table-column
          label="请求追踪ID"
          prop="sourceRequestId"
          min-width="160"
          show-overflow-tooltip
        >
          <template #default="{ row }">
            {{ row.sourceRequestId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="80" fixed="right">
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

      <div class="audit-page__pagination">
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

    <OperationAuditDetail
      :model-value="detailVisible"
      :detail="detail"
      :loading="detailLoading"
      @update:model-value="handleDetailVisibleChange"
    />
  </div>
</template>

<style scoped>
.audit-page__alert {
  margin-bottom: 12px;
}

.audit-page__filter {
  margin-bottom: 12px;
}

.audit-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.audit-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.audit-page__title {
  font-size: 15px;
  font-weight: 600;
}

.audit-page__tip {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.audit-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
</style>
