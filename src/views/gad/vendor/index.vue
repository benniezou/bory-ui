<script setup name="Vendor" lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'

import { listVendors } from '@/api/gad/vendor/vendor'
import type {
  VendorListItem,
  VendorQuery,
  VendorStatus
} from '@/types/gad/vendor/vendor'
import type { VendorActionCode } from '@/types/gad/vendor/vendor-action'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { checkPermi } from '@/utils/permission'
import {
  VENDOR_ACTION_PERMISSIONS,
  VENDOR_PAGE_PERMISSIONS,
  canRunVendorAction,
  vendorActionDisabledReason,
  vendorScopeText,
  vendorStatusLabel,
  vendorStatusTagType,
  vendorSupplierText
} from './vendor-page'
import VendorActionDialog from './components/VendorActionDialog.vue'
import VendorDetail from './components/VendorDetail.vue'
import VendorForm from './components/VendorForm.vue'

/**
 * GAD-01 行政服务商档案列表（GAD-FE-04.4.7.3）。
 *
 * 边界写在页面上，避免下一个人再想「顺手把供应商信息也维护了」：
 * - 供应商主档归供应商模块，本页只展示只读快照（编码 / 名称），
 *   编辑入口不提供、表单请求类型里也没有这些字段；
 * - 服务商分类与服务区域在 DDL 里都是编码 / 说明文本
 *   （`service_category`、`service_area`），不是地点关联表；
 *   在分类字典与地点关联落地前，页面不假装有层级多选；
 * - 合同由 GAD 合同模块维护，本页只显示「有效合同数」这类聚合值，
 *   合同明细在详情页只读查询；
 * - 可用动作只看后端 `availableActions`，权限码与动作码分离
 *   （SUSPEND → `gad:base:provider:disable`）。
 *
 * 列表 + 表单（.4）+ 详情抽屉（.5）已接入同一页面；
 * 详情里的编辑回落本页表单实例，不另建一套编辑状态。
 */
const props = defineProps<{ companyId: string | number }>()

const companyKey = computed(() => String(props.companyId))
const loading = ref(false)
const rows = ref<VendorListItem[]>([])
const total = ref(0)

/** 查询表单里的状态允许为空串（Element 清空后的值），提交前再收敛成 undefined */
type ProviderQueryState = Omit<VendorQuery, 'status'> & {
  status?: VendorStatus | ''
}

const query = reactive<ProviderQueryState>({
  pageNum: 1,
  pageSize: 10,
  providerCode: '',
  providerName: '',
  supplierKeyword: '',
  serviceCategory: '',
  status: '',
  orderByColumn: 'updatedAt',
  isAsc: 'desc'
})

const statusOptions: Array<{ value: VendorStatus; label: string }> = [
  { value: 'ACTIVE', label: '启用' },
  { value: 'SUSPENDED', label: '暂停' },
  { value: 'CLOSED', label: '已关闭' }
]

function hasPermission(code: string): boolean {
  return checkPermi([code])
}

function hasAction(row: VendorListItem, actionCode: string): boolean {
  return canRunVendorAction({
    actionCode,
    permission: VENDOR_ACTION_PERMISSIONS[actionCode] ?? '',
    hasPermission: hasPermission(VENDOR_ACTION_PERMISSIONS[actionCode] ?? ''),
    availableActions: row.availableActions ?? [],
    loading: false,
    status: row.status
  })
}

function actionDisabledReason(row: VendorListItem, actionCode: string): string {
  return vendorActionDisabledReason({
    actionCode,
    permission: VENDOR_ACTION_PERMISSIONS[actionCode] ?? '',
    hasPermission: hasPermission(VENDOR_ACTION_PERMISSIONS[actionCode] ?? ''),
    availableActions: row.availableActions ?? [],
    status: row.status
  })
}

function hasAvailableAction(row: VendorListItem, actionCode: string): boolean {
  return (row.availableActions ?? []).some((item) => item.code === actionCode)
}

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (!hasPermission(VENDOR_PAGE_PERMISSIONS.list)) {
    ElMessage.warning('当前用户没有行政服务商查询权限')
    return
  }

  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listVendors({
      ...query,
      companyId: companyKey.value,
      providerCode: query.providerCode?.trim() === '' ? undefined : query.providerCode?.trim(),
      providerName: query.providerName?.trim() === '' ? undefined : query.providerName?.trim(),
      supplierKeyword:
        query.supplierKeyword?.trim() === '' ? undefined : query.supplierKeyword?.trim(),
      serviceCategory: query.serviceCategory || undefined,
      status: query.status || undefined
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

/**
 * 分页只走一条路径（GAD-FE-04.4.7.7）：
 * 旧写法 `v-model:current-page` + `@current-change` 会让一次翻页触发两次请求，
 * 改成单向绑定 + 显式处理函数，页码/页长各自只发一次。
 */
function handlePageChange(page: number): void {
  query.pageNum = page
  void getList()
}

function handleSizeChange(size: number): void {
  query.pageSize = size
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.providerCode = ''
  query.providerName = ''
  query.supplierKeyword = ''
  query.serviceCategory = ''
  query.status = ''
  query.pageNum = 1
  void getList()
}

/**
 * 表单 / 详情入口。
 * 表单在 GAD-FE-04.4.7.4 接入，详情在 .5 接入；
 * 详情抽屉内点「编辑档案」回落到同一个表单实例，避免两套编辑状态。
 */
const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const currentId = ref<string | undefined>(undefined)

function openCreate(): void {
  formMode.value = 'create'
  currentId.value = undefined
  formVisible.value = true
}

function openEdit(row: VendorListItem): void {
  if (!hasAction(row, 'EDIT')) {
    ElMessage.warning(actionDisabledReason(row, 'EDIT'))
    return
  }
  formMode.value = 'edit'
  currentId.value = row.id
  formVisible.value = true
}

/** 详情抽屉里的编辑：先按列表行做权限/动作判断，列表里找不到就不放行 */
function openEditById(id: string): void {
  const row = rows.value.find((item: VendorListItem) => item.id === id)
  if (!row) {
    ElMessage.warning('列表中没有该服务商，请刷新后重试')
    return
  }
  openEdit(row)
  detailVisible.value = false
}

function handleSaved(): void {
  void getList()
}

const detailVisible = ref(false)
const detailId = ref<string | undefined>(undefined)

function openDetail(row: VendorListItem): void {
  if (!hasPermission(VENDOR_PAGE_PERMISSIONS.query)) {
    ElMessage.warning('当前用户没有查看服务商详情的权限')
    return
  }
  detailId.value = row.id
  detailVisible.value = true
}

function handleDetailRefresh(): void {
  void getList()
}

// ---------------------------------------------------------------- 状态动作

/**
 * 动作按钮的展示条件：后端 `availableActions`（业务状态） + 当前用户权限码。
 * 两者都满足才放行，放行后打开动作对话框，由后端 check 再判一次业务条件。
 * 表格里逐行判断用纯函数，避免在渲染中创建 computed（组合式函数仅供组件级复用）。
 */
function isActionOffered(
  row: VendorListItem,
  actionCode: VendorActionCode
): boolean {
  return (row.availableActions ?? []).some((item) => item.code === actionCode)
}

const actionDialogVisible = ref(false)
const selectedAction = ref<VendorActionCode>('ACTIVATE')
const selectedVendorId = ref<string | undefined>(undefined)
const selectedVersion = ref<number | undefined>(undefined)

function openAction(row: VendorListItem, actionCode: VendorActionCode): void {
  if (!hasAction(row, actionCode)) {
    ElMessage.warning(actionDisabledReason(row, actionCode))
    return
  }
  selectedVendorId.value = row.id
  selectedVersion.value = row.version
  selectedAction.value = actionCode
  actionDialogVisible.value = true
}

function handleActionSuccess(): void {
  detailVisible.value = false
  void getList()
}

onMounted(() => {
  if (hasPermission(VENDOR_PAGE_PERMISSIONS.list)) {
    void getList()
  }
})
</script>

<template>
  <div class="vendor app-container">
    <el-alert
      type="info"
      :closable="false"
      show-icon
      title="供应商主档由供应商模块维护，本页只引用 supplierId 并展示只读快照；合同归 GAD 合同模块"
      description="服务类别与服务区域当前是编码 / 说明文本，分类字典与地点主档关联表落地后再升级为选择器。"
      class="sp__alert"
    />

    <el-form :inline="true" :model="query" class="sp__filters">
      <el-form-item label="服务商编号">
        <el-input
          v-model="query.providerCode"
          clearable
          placeholder="如 SP202612001"
          style="width: 180px"
          @keyup.enter="handleQuery"
        />
      </el-form-item>
      <el-form-item label="服务商名称">
        <el-input
          v-model="query.providerName"
          clearable
          placeholder="支持模糊匹配"
          style="width: 180px"
          @keyup.enter="handleQuery"
        />
      </el-form-item>
      <el-form-item label="供应商">
        <el-input
          v-model="query.supplierKeyword"
          clearable
          placeholder="供应商编码 / 名称"
          style="width: 190px"
          @keyup.enter="handleQuery"
        />
      </el-form-item>
      <el-form-item label="服务类别">
        <el-input
          v-model="query.serviceCategory"
          clearable
          placeholder="类别编码"
          style="width: 150px"
          @keyup.enter="handleQuery"
        />
      </el-form-item>
      <el-form-item label="状态">
        <el-select v-model="query.status" clearable placeholder="全部" style="width: 130px">
          <el-option
            v-for="item in statusOptions"
            :key="item.value"
            :label="item.label"
            :value="item.value"
          />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">查询</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="sp__toolbar">
      <el-col :span="1.5">
        <el-button
          v-hasPermi="[VENDOR_PAGE_PERMISSIONS.add]"
          type="primary"
          plain
          icon="Plus"
          @click="openCreate"
        >
          新增服务商
        </el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button icon="Refresh" @click="getList">刷新</el-button>
      </el-col>
    </el-row>

    <el-table v-loading="loading" :data="rows" row-key="id" border>
      <el-table-column prop="providerCode" label="服务商编号" width="160" show-overflow-tooltip />
      <el-table-column prop="providerName" label="服务商名称" min-width="180" show-overflow-tooltip />
      <el-table-column label="所属公司" width="140" show-overflow-tooltip>
        <template #default="{ row }">
          {{ row.companyName || row.companyId }}
        </template>
      </el-table-column>
      <el-table-column label="供应商（只读）" min-width="200" show-overflow-tooltip>
        <template #default="{ row }">
          {{ vendorSupplierText(row) }}
        </template>
      </el-table-column>
      <el-table-column label="服务类别" width="130" show-overflow-tooltip>
        <template #default="{ row }">
          {{ row.serviceCategoryName || row.serviceCategory }}
        </template>
      </el-table-column>
      <el-table-column label="主要联系人" min-width="150" show-overflow-tooltip>
        <template #default="{ row }">
          {{ row.contactName || '—' }}
          <span v-if="row.contactPhone" class="sp__muted">{{ row.contactPhone }}</span>
        </template>
      </el-table-column>
      <el-table-column label="服务范围 / 区域" min-width="220" show-overflow-tooltip>
        <template #default="{ row }">
          {{ vendorScopeText(row) }}
        </template>
      </el-table-column>
      <el-table-column label="状态" width="100" align="center">
        <template #default="{ row }">
          <el-tag :type="vendorStatusTagType(row.status)" size="small">
            {{ vendorStatusLabel(row.status) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="最近修改" width="170">
        <template #default="{ row }">
          {{ (row.updatedAt || row.createdAt || '—').replace('T', ' ').slice(0, 19) }}
        </template>
      </el-table-column>
      <el-table-column label="操作" width="300" fixed="right">
        <template #default="{ row }">
          <el-button
            v-hasPermi="[VENDOR_PAGE_PERMISSIONS.query]"
            link
            type="primary"
            @click="openDetail(row)"
          >
            详情
          </el-button>
          <el-button
            v-if="hasAvailableAction(row, 'EDIT')"
            v-hasPermi="[VENDOR_PAGE_PERMISSIONS.edit]"
            link
            type="primary"
            :disabled="!hasAction(row, 'EDIT')"
            @click="openEdit(row)"
          >
            编辑
          </el-button>
          <el-button
            v-if="isActionOffered(row, 'ACTIVATE')"
            v-hasPermi="[VENDOR_PAGE_PERMISSIONS.edit]"
            link
            type="success"
            :disabled="!hasAction(row, 'ACTIVATE')"
            @click="openAction(row, 'ACTIVATE')"
          >
            启用
          </el-button>
          <el-button
            v-if="isActionOffered(row, 'SUSPEND')"
            v-hasPermi="[VENDOR_PAGE_PERMISSIONS.disable]"
            link
            type="warning"
            :disabled="!hasAction(row, 'SUSPEND')"
            @click="openAction(row, 'SUSPEND')"
          >
            暂停
          </el-button>
          <el-button
            v-if="isActionOffered(row, 'CLOSE')"
            v-hasPermi="[VENDOR_PAGE_PERMISSIONS.close]"
            link
            type="danger"
            :disabled="!hasAction(row, 'CLOSE')"
            @click="openAction(row, 'CLOSE')"
          >
            关闭
          </el-button>
        </template>
      </el-table-column>

      <template #empty>
        <el-empty :image-size="72" description="暂无行政服务商档案" />
      </template>
    </el-table>

    <el-pagination
      :current-page="query.pageNum"
      :page-size="query.pageSize"
      :total="total"
      :page-sizes="[10, 20, 50, 100]"
      layout="total, sizes, prev, pager, next, jumper"
      class="sp__pagination"
      @size-change="handleSizeChange"
      @current-change="handlePageChange"
    />

    <VendorForm
      v-model="formVisible"
      :mode="formMode"
      :vendor-id="currentId"
      :company-id="companyKey"
      @saved="handleSaved"
    />

    <VendorActionDialog
      v-if="selectedVendorId"
      v-model="actionDialogVisible"
      :vendor-id="selectedVendorId"
      :company-id="companyKey"
      :action-code="selectedAction"
      :version="selectedVersion"
      @success="handleActionSuccess"
    />

    <VendorDetail
      v-model="detailVisible"
      :company-id="companyKey"
      :vendor-id="detailId"
      @edit="openEditById"
      @refresh="handleDetailRefresh"
    />
  </div>
</template>

<style scoped>
.vendor {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sp__alert {
  margin-bottom: 4px;
}

.sp__filters {
  margin-top: 4px;
}

.sp__toolbar {
  margin-bottom: 4px;
}

.sp__muted {
  margin-left: 6px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.sp__pagination {
  margin-top: 8px;
  justify-content: flex-end;
}
</style>
