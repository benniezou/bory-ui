<script setup name="GadResourceBatch" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import { getResourceBatch, listResourceBatches } from '@/api/gad/resource/batch'
import type { ResourceBatchVO } from '@/types/gad/resource/batch'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-03 办公资源批次页（菜单组件 gad/resource/batch/index）。
 *
 * - 只读查询页：按公司上下文分页展示资源批次数量分布，支持资源ID与批次号关键字筛选；
 * - 批次由资源确认/分配等业务动作自动维护，页面不提供写入入口。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:resource:batch:list',
  query: 'gad:resource:batch:query'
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
const rows = ref<ResourceBatchVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  resourceId: '',
  keyword: ''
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
  const resourceId = query.resourceId.trim()
  if (resourceId !== '' && !/^[1-9]\d*$/.test(resourceId)) {
    ElMessage.warning('资源ID必须为正整数')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listResourceBatches({
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      companyId: companyKey.value,
      resourceId: resourceId || undefined,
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
  const resourceId = query.resourceId.trim()
  if (resourceId !== '' && !/^[1-9]\d*$/.test(resourceId)) {
    ElMessage.warning('资源ID必须为正整数')
    return
  }
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.resourceId = ''
  query.keyword = ''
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
const detail = ref<ResourceBatchVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(id: string): Promise<void> {
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getResourceBatch(id, companyKey.value)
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

function openDetail(row: ResourceBatchVO): void {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看资源批次详情的权限')
    return
  }
  detail.value = null
  detailVisible.value = true
  void loadDetail(row.id)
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
  listRequestSeq += 1
  loading.value = false
  detailRequestSeq += 1
  detailVisible.value = false
  detailLoading.value = false
  detail.value = null
  query.pageNum = 1
  void getList()
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="batch-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="batch-page__alert"
      title="当前未解析到公司上下文，请先选择公司后再查询资源批次。"
    />

    <el-card shadow="never" class="batch-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="资源ID">
          <el-input
            v-model="query.resourceId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 160px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="64"
            placeholder="批次号"
            style="width: 190px"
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
        <div class="batch-page__toolbar">
          <span class="batch-page__title">资源批次</span>
        </div>
      </template>

      <el-table
        v-loading="loading"
        :data="rows"
        border
        stripe
        row-key="id"
        empty-text="暂无资源批次"
      >
        <el-table-column label="批次号" prop="batchNo" min-width="160" show-overflow-tooltip />
        <el-table-column label="资源ID" prop="resourceId" min-width="110" show-overflow-tooltip />
        <el-table-column label="总数量" width="90" align="right">
          <template #default="{ row }">{{ row.totalQty ?? '—' }}</template>
        </el-table-column>
        <el-table-column label="可用数量" width="95" align="right">
          <template #default="{ row }">{{ row.availableQty ?? '—' }}</template>
        </el-table-column>
        <el-table-column label="已分配" width="90" align="right">
          <template #default="{ row }">{{ row.assignedQty ?? '—' }}</template>
        </el-table-column>
        <el-table-column label="借用中" width="90" align="right">
          <template #default="{ row }">{{ row.borrowedQty ?? '—' }}</template>
        </el-table-column>
        <el-table-column label="维修中" width="90" align="right">
          <template #default="{ row }">{{ row.maintenanceQty ?? '—' }}</template>
        </el-table-column>
        <el-table-column label="已报废" width="90" align="right">
          <template #default="{ row }">{{ row.scrappedQty ?? '—' }}</template>
        </el-table-column>
        <el-table-column label="单位" width="80" align="center">
          <template #default="{ row }">{{ row.unitCode || '—' }}</template>
        </el-table-column>
        <el-table-column label="版本" width="75" align="center">
          <template #default="{ row }">v{{ row.versionNo ?? 0 }}</template>
        </el-table-column>
        <el-table-column label="更新时间" width="165">
          <template #default="{ row }">{{ formatDateTime(row.updatedAt) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="100" fixed="right">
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

      <div class="batch-page__pagination">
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
      title="资源批次详情"
      size="620px"
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="批次号">{{ detail.batchNo || '—' }}</el-descriptions-item>
          <el-descriptions-item label="资源ID">{{ detail.resourceId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="总数量">{{ detail.totalQty ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="单位">{{ detail.unitCode || '—' }}</el-descriptions-item>
          <el-descriptions-item label="可用数量">{{ detail.availableQty ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="已分配">{{ detail.assignedQty ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="借用中">{{ detail.borrowedQty ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="维修中">{{ detail.maintenanceQty ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="已报废">{{ detail.scrappedQty ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="版本号">v{{ detail.versionNo ?? 0 }}</el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
          <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
        </el-descriptions>
        <el-empty v-else description="暂无详情" />
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.batch-page__alert {
  margin-bottom: 12px;
}

.batch-page__filter {
  margin-bottom: 12px;
}

.batch-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.batch-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.batch-page__title {
  font-weight: 600;
}

.batch-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
</style>
