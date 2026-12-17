<script setup name="GadReportGovernancePermission" lang="ts">
import type { GadRefKind } from '@/api/gad/common/ref-label'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import {
  getReportPermission,
  listReportPermissions,
  revokeReportPermission
} from '@/api/gad/report/governance-permission'
import {
  PERMISSION_STATUS_OPTIONS,
  PERMISSION_TYPE_OPTIONS,
  PRINCIPAL_TYPE_OPTIONS,
  canRevokePermission,
  dataScopeTypeLabel,
  permissionStatusLabel,
  permissionStatusTagType,
  permissionTypeLabel,
  principalTypeLabel,
  type ReportPermissionPrincipalType,
  type ReportPermissionStatus,
  type ReportPermissionType,
  type ReportPermissionVO
} from '@/types/gad/report/governance-permission'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'
import PermissionGrantForm from './components/PermissionGrantForm.vue'
import PermissionDetail from './components/PermissionDetail.vue'

/**
 * GAD-11 报表权限列表页（菜单组件 gad/report/governance/permission/index）。
 *
 * - 列表按公司上下文查询报表授权配置，可按报表/对象类型/对象ID/权限类型/状态筛选；
 * - 授予权限：同维度 ACTIVE 重复授予拒绝，INACTIVE 重新授予复用并刷新；
 * - 撤销：仅生效中(ACTIVE)记录可撤销为已停用(INACTIVE)。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

function principalRefKind(type: string): GadRefKind {
  if (type === 'USER') return 'user'
  if (type === 'DEPARTMENT') return 'department'
  return 'role'
}

const PERM = {
  list: 'gad:report:permission:list',
  query: 'gad:report:permission:query',
  grant: 'gad:report:permission:grant',
  revoke: 'gad:report:permission:revoke'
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

const loading = ref(false)
const rows = ref<ReportPermissionVO[]>([])
const total = ref(0)

const query = reactive<{
  pageNum: number
  pageSize: number
  reportId: string
  principalType: ReportPermissionPrincipalType | ''
  principalId: string
  permissionType: ReportPermissionType | ''
  permissionStatus: ReportPermissionStatus | ''
}>({
  pageNum: 1,
  pageSize: 10,
  reportId: '',
  principalType: '',
  principalId: '',
  permissionType: '',
  permissionStatus: ''
})

const queryPrincipalKind = computed<GadRefKind | ''>(() =>
  query.principalType === '' ? '' : principalRefKind(query.principalType)
)

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const reportId = query.reportId.trim()
  if (reportId !== '' && !/^[1-9]\d*$/.test(reportId)) {
    ElMessage.warning('报表ID必须为正整数')
    return
  }
  const principalId = query.principalId.trim()
  if (principalId !== '' && !/^[1-9]\d*$/.test(principalId)) {
    ElMessage.warning('授权对象ID必须为正整数')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listReportPermissions({
      companyId: companyKey.value,
      reportId: reportId || undefined,
      principalType: query.principalType || undefined,
      principalId: principalId || undefined,
      permissionType: query.permissionType || undefined,
      permissionStatus: query.permissionStatus || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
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
  query.reportId = ''
  query.principalType = ''
  query.principalId = ''
  query.permissionType = ''
  query.permissionStatus = ''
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

// ---------------------------------------------------------------- 授予

const grantVisible = ref(false)

function openGrant(): void {
  if (!hasPermission(PERM.grant)) {
    ElMessage.warning('当前用户没有授予报表权限权限')
    return
  }
  grantVisible.value = true
}

function handleGranted(): void {
  void getList()
  if (detailVisible.value) {
    void loadDetail()
  }
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<ReportPermissionVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getReportPermission(detailId.value, companyKey.value)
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

async function openDetail(row: ReportPermissionVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看报表权限详情的权限')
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

// ---------------------------------------------------------------- 撤销

const revokeVisible = ref(false)
const revokeSubmitting = ref(false)
const revokeTarget = ref<ReportPermissionVO | null>(null)
const revokeReason = ref('')

function openRevoke(row: ReportPermissionVO): void {
  if (!hasPermission(PERM.revoke)) {
    ElMessage.warning('当前用户没有撤销报表权限权限')
    return
  }
  if (!canRevokePermission(row.permissionStatus)) {
    ElMessage.warning('仅生效中(ACTIVE)的授权可撤销')
    return
  }
  revokeTarget.value = row
  revokeReason.value = ''
  revokeVisible.value = true
}

function handleRevokeVisibleChange(value: boolean): void {
  revokeVisible.value = value
  if (!value) {
    revokeTarget.value = null
  }
}

async function submitRevoke(): Promise<void> {
  if (revokeSubmitting.value) return
  const target = revokeTarget.value
  if (!target) return
  if (revokeReason.value.trim().length > 1000) {
    ElMessage.warning('撤销原因不能超过 1000 个字符')
    return
  }
  revokeSubmitting.value = true
  try {
    await revokeReportPermission(target.id, {
      companyId: companyKey.value,
      reason: revokeReason.value.trim() || null
    })
    ElMessage.success('报表权限已撤销')
    revokeVisible.value = false
    await getList()
    if (detailVisible.value && detailId.value === target.id) {
      await loadDetail()
    }
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    revokeSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  listRequestSeq += 1
  loading.value = false
  rows.value = []
  total.value = 0
  query.pageNum = 1
  grantVisible.value = false
  detailVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
  revokeVisible.value = false
  revokeTarget.value = null
  if (value !== '') {
    void getList()
  }
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="report-permission-page app-container">

    <el-card shadow="never" class="report-permission-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="报表ID">
          <el-input
            v-model="query.reportId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 120px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="对象类型">
          <el-select v-model="query.principalType" clearable placeholder="全部" style="width: 110px">
            <el-option
              v-for="item in PRINCIPAL_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="对象">
          <GadRefInput
            v-if="queryPrincipalKind"
            v-model="query.principalId"
            :kind="queryPrincipalKind"
            :company-id="companyKey"
            clearable
            placeholder="请选择授权对象"
            style="width: 160px"
          />
          <el-input
            v-else
            v-model="query.principalId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 120px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="权限类型">
          <el-select v-model="query.permissionType" clearable placeholder="全部" style="width: 110px">
            <el-option
              v-for="item in PERMISSION_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.permissionStatus" clearable placeholder="全部" style="width: 110px">
            <el-option
              v-for="item in PERMISSION_STATUS_OPTIONS"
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
        <div class="report-permission-page__toolbar">
          <span class="report-permission-page__title">报表权限</span>
          <div class="report-permission-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.grant)" type="primary" @click="openGrant">
              授予权限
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
        empty-text="暂无报表权限"
      >
        <el-table-column label="报表ID" prop="reportId" width="110" align="center" />
        <el-table-column label="对象类型" width="100" align="center">
          <template #default="{ row }">
            {{ principalTypeLabel(row.principalType) }}
          </template>
        </el-table-column>
        <el-table-column label="对象" min-width="140" show-overflow-tooltip>
          <template #default="{ row }">
            <GadRefLabel :kind="principalRefKind(row.principalType)" :value="row.principalId" />
          </template>
        </el-table-column>
        <el-table-column label="权限类型" width="100" align="center">
          <template #default="{ row }">
            {{ permissionTypeLabel(row.permissionType) }}
          </template>
        </el-table-column>
        <el-table-column label="数据范围" width="100" align="center">
          <template #default="{ row }">
            {{ dataScopeTypeLabel(row.dataScopeType) }}
          </template>
        </el-table-column>
        <el-table-column label="生效时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.effectiveFrom) }}
          </template>
        </el-table-column>
        <el-table-column label="失效时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.effectiveTo) }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="permissionStatusTagType(row.permissionStatus)" size="small">
              {{ permissionStatusLabel(row.permissionStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="授权人" width="110" align="center">
          <template #default="{ row }">
            <GadRefLabel kind="person" :value="row.grantedBy" :company-id="companyKey" />
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="150" fixed="right">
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
              v-if="hasPermission(PERM.revoke) && canRevokePermission(row.permissionStatus)"
              link
              type="danger"
              size="small"
              @click="openRevoke(row)"
            >
              撤销
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="report-permission-page__pagination">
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

    <PermissionGrantForm
      v-model="grantVisible"
      :company-id="companyKey"
      @saved="handleGranted"
    />

    <PermissionDetail
      :model-value="detailVisible"
      :detail="detail"
      :loading="detailLoading"
      @update:model-value="handleDetailVisibleChange"
    />

    <el-dialog
      :model-value="revokeVisible"
      title="撤销报表权限"
      width="540px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleRevokeVisibleChange"
    >
      <el-alert
        type="warning"
        :closable="false"
        show-icon
        class="report-permission-page__dialog-alert"
        :title="`确认撤销报表 ${revokeTarget?.reportId ?? ''} 对${principalTypeLabel(revokeTarget?.principalType)} ${revokeTarget?.principalId ?? ''} 的「${permissionTypeLabel(revokeTarget?.permissionType)}」权限？撤销后状态变为已停用(INACTIVE)。`"
      />
      <el-form label-width="90px">
        <el-form-item label="撤销原因">
          <el-input
            v-model="revokeReason"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="选填，留空由后端记录默认原因"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="revokeVisible = false">取 消</el-button>
        <el-button type="danger" :loading="revokeSubmitting" @click="submitRevoke">
          确认撤销
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.report-permission-page__alert {
  margin-bottom: 12px;
}

.report-permission-page__filter {
  margin-bottom: 12px;
}

.report-permission-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.report-permission-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.report-permission-page__title {
  font-size: 15px;
  font-weight: 600;
}

.report-permission-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.report-permission-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.report-permission-page__dialog-alert {
  margin-bottom: 12px;
}
</style>
