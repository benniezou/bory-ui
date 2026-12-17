<script setup name="GadBaseFileRelation" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import {
  getFileRelation,
  listFileRelations,
  unbindFileRelation
} from '@/api/gad/base/file-relation'
import {
  FILE_RELATION_STATUS_OPTIONS,
  coverLabel,
  fileRelationStatusLabel,
  fileRelationStatusTagType,
  formatFileSize,
  type FileRelationVO
} from '@/types/gad/base/file-relation'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'
import FileRelationBind from './components/FileRelationBind.vue'
import FileRelationDetail from './components/FileRelationDetail.vue'

/**
 * GAD-01 公共附件关联列表页（菜单组件 gad/base/file-relation/index）。
 *
 * - 按公司隔离，支持业务域/对象类型/对象ID/附件分类/关联状态筛选；
 * - 绑定抽屉批量录入附件（fileVersion 缺省 1、isCover 缺省 0），带新鲜 Idempotency-Key；
 * - 解绑仅对 ACTIVE 记录开放，原因选填（≤500），解绑后保留记录并置 INACTIVE。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:base:file:list',
  query: 'gad:base:file:query',
  bind: 'gad:base:file:bind',
  unbind: 'gad:base:file:unbind'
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
const actionBusy = ref(false)
const rows = ref<FileRelationVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  businessDomain: '',
  businessType: '',
  businessId: '',
  fileCategory: '',
  relationStatus: ''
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
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listFileRelations({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      businessDomain: query.businessDomain.trim() || undefined,
      businessType: query.businessType.trim() || undefined,
      businessId: businessId || undefined,
      fileCategory: query.fileCategory.trim() || undefined,
      relationStatus: query.relationStatus || undefined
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
  query.fileCategory = ''
  query.relationStatus = ''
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

// ---------------------------------------------------------------- 绑定

const bindVisible = ref(false)

function openBind(): void {
  if (!hasPermission(PERM.bind)) {
    ElMessage.warning('当前用户没有绑定附件权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法绑定附件')
    return
  }
  bindVisible.value = true
}

function handleBindSaved(): void {
  void getList()
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<FileRelationVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getFileRelation(detailId.value, companyKey.value)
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

async function openDetail(row: FileRelationVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看附件关联详情的权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法查看附件关联详情')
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

// ---------------------------------------------------------------- 解绑

async function unbind(row: FileRelationVO): Promise<void> {
  if (actionBusy.value) return
  if (!hasPermission(PERM.unbind)) {
    ElMessage.warning('当前用户没有解绑附件权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法解绑附件')
    return
  }
  if (row.relationStatus !== 'ACTIVE') {
    ElMessage.warning('仅有效状态的附件关联可解绑')
    return
  }
  let reason = ''
  try {
    const result = await ElMessageBox.prompt(
      `确认解绑附件「${row.fileName}」（文件ID ${row.fileId}，v${row.fileVersion ?? 1}）？解绑后记录保留并置为已解绑（INACTIVE）。`,
      '解绑确认',
      {
        type: 'warning',
        confirmButtonText: '解绑',
        cancelButtonText: '取消',
        inputPlaceholder: '解绑原因（选填，最多 500 字）',
        inputValidator: (value: string) => {
          const text = (value ?? '').trim()
          if (text.length > 500) return '解绑原因不能超过 500 个字符'
          return true
        }
      }
    )
    reason = typeof result === 'string' ? '' : String(result.value ?? '').trim()
  } catch {
    return
  }
  actionBusy.value = true
  try {
    await unbindFileRelation(row.id, companyKey.value, reason || undefined)
    ElMessage.success('附件关联已解绑')
    await getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actionBusy.value = false
  }
}

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  query.pageNum = 1
  bindVisible.value = false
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
  <div class="fr-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="fr-page__alert"
      title="缺少公司上下文：请从公司范围进入页面，或通过路由参数指定 companyId。"
    />

    <el-card shadow="never" class="fr-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="业务域">
          <el-input
            v-model="query.businessDomain"
            clearable
            maxlength="40"
            placeholder="精确匹配"
            style="width: 150px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="对象类型">
          <el-input
            v-model="query.businessType"
            clearable
            maxlength="80"
            placeholder="精确匹配"
            style="width: 160px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="对象ID">
          <el-input
            v-model="query.businessId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 150px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="附件分类">
          <el-input
            v-model="query.fileCategory"
            clearable
            maxlength="40"
            placeholder="精确匹配"
            style="width: 140px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="关联状态">
          <el-select v-model="query.relationStatus" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in FILE_RELATION_STATUS_OPTIONS"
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
        <div class="fr-page__toolbar">
          <span class="fr-page__title">附件关联</span>
          <el-button
            v-if="hasPermission(PERM.bind)"
            type="primary"
            @click="openBind"
          >
            绑定附件
          </el-button>
        </div>
      </template>

      <el-table
        v-loading="loading"
        :data="rows"
        border
        stripe
        row-key="id"
        empty-text="暂无附件关联"
      >
        <el-table-column label="业务域" prop="businessDomain" min-width="100" show-overflow-tooltip />
        <el-table-column label="对象类型" prop="businessType" min-width="130" show-overflow-tooltip />
        <el-table-column label="对象ID" prop="businessId" min-width="150" show-overflow-tooltip />
        <el-table-column label="附件分类" prop="fileCategory" min-width="120" show-overflow-tooltip />
        <el-table-column label="文件名称" prop="fileName" min-width="180" show-overflow-tooltip />
        <el-table-column label="版本" width="70" align="center">
          <template #default="{ row }">
            v{{ row.fileVersion ?? 1 }}
          </template>
        </el-table-column>
        <el-table-column label="封面" width="70" align="center">
          <template #default="{ row }">
            {{ coverLabel(row.isCover) }}
          </template>
        </el-table-column>
        <el-table-column label="文件大小" width="105" align="right">
          <template #default="{ row }">
            {{ formatFileSize(row.fileSize) }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="fileRelationStatusTagType(row.relationStatus)" size="small">
              {{ fileRelationStatusLabel(row.relationStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="关联时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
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
              v-if="row.relationStatus === 'ACTIVE' && hasPermission(PERM.unbind)"
              link
              type="warning"
              size="small"
              :disabled="actionBusy"
              @click="unbind(row)"
            >
              解绑
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="fr-page__pagination">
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

    <FileRelationBind
      v-model="bindVisible"
      :company-id="companyKey"
      @saved="handleBindSaved"
    />

    <FileRelationDetail
      :model-value="detailVisible"
      :detail="detail"
      :loading="detailLoading"
      @update:model-value="handleDetailVisibleChange"
    />
  </div>
</template>

<style scoped>
.fr-page__alert {
  margin-bottom: 12px;
}

.fr-page__filter {
  margin-bottom: 12px;
}

.fr-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.fr-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.fr-page__title {
  font-size: 15px;
  font-weight: 600;
}

.fr-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
</style>
