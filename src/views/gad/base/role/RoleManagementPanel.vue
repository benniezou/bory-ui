<script setup name="GadBaseRole" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import {
  disableRole,
  enableRole,
  getRole,
  listRoles
} from '@/api/gad/base/role'
import {
  ROLE_SOURCE_TYPE_OPTIONS,
  ROLE_STATUS_OPTIONS,
  isSystemRole,
  roleStatusLabel,
  roleStatusTagType,
  sourceTypeLabel,
  type RoleDetailVO,
  type RoleSourceType,
  type RoleStatus,
  type RoleVO
} from '@/types/gad/base/role'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'
import RoleForm from './components/RoleForm.vue'
import RoleDetail from './components/RoleDetail.vue'
import RolePermissionDrawer from './components/RolePermissionDrawer.vue'
import RoleDataScopeDrawer from './components/RoleDataScopeDrawer.vue'

/**
 * GAD-01.10 行政角色权限管理面板。
 *
 * 嵌入系统角色管理页「行政角色」页签，同时保留 gad/base/role/index 兼容入口。
 * - 角色为全局定义，列表/详情不要求公司上下文；写操作需要公司 ID 用于审计与幂等归属；
 * - 支持角色编码/名称模糊、分类精确、来源与状态筛选；
 * - 系统预置角色不可停用，编辑仅允许修改名称与说明（表单内锁定分类）；
 * - 权限配置整单全量替换，数据范围按 (角色, 业务域) upsert。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:base:role:list',
  query: 'gad:base:role:query',
  add: 'gad:base:role:add',
  edit: 'gad:base:role:edit',
  enable: 'gad:base:role:enable',
  disable: 'gad:base:role:disable',
  permission: 'gad:base:role:permission',
  scope: 'gad:base:role:scope'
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
const rows = ref<RoleVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  roleCode: '',
  roleName: '',
  roleCategory: '',
  sourceType: '' as '' | RoleSourceType,
  status: '' as '' | RoleStatus
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (!hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listRoles({
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      roleCode: query.roleCode.trim() || undefined,
      roleName: query.roleName.trim() || undefined,
      roleCategory: query.roleCategory.trim() || undefined,
      sourceType: query.sourceType || undefined,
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

function resetQuery(): void {
  query.roleCode = ''
  query.roleName = ''
  query.roleCategory = ''
  query.sourceType = ''
  query.status = ''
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

// ---------------------------------------------------------------- 新建 / 编辑

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const currentId = ref<string | undefined>(undefined)

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增角色权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法新增角色')
    return
  }
  formMode.value = 'create'
  currentId.value = undefined
  formVisible.value = true
}

function openEdit(row: RoleVO): void {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑角色权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法编辑角色')
    return
  }
  formMode.value = 'edit'
  currentId.value = row.id
  formVisible.value = true
}

function handleSaved(): void {
  void getList()
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<RoleDetailVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getRole(detailId.value)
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

async function openDetail(row: RoleVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看角色详情的权限')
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

function handleDetailEdit(role: RoleVO): void {
  handleDetailVisibleChange(false)
  openEdit(role)
}

// ---------------------------------------------------------------- 权限 / 数据范围

const permVisible = ref(false)
const permRoleId = ref('')
const permRoleName = ref('')

function openPermissions(row: RoleVO): void {
  if (!hasPermission(PERM.permission)) {
    ElMessage.warning('当前用户没有配置角色权限的权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法配置角色权限')
    return
  }
  permRoleId.value = row.id
  permRoleName.value = `${row.roleName}（${row.roleCode}）`
  permVisible.value = true
}

const scopeVisible = ref(false)
const scopeRoleId = ref('')
const scopeRoleName = ref('')

function openDataScope(row: RoleVO): void {
  if (!hasPermission(PERM.scope)) {
    ElMessage.warning('当前用户没有配置数据范围的权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法配置数据范围')
    return
  }
  scopeRoleId.value = row.id
  scopeRoleName.value = `${row.roleName}（${row.roleCode}）`
  scopeVisible.value = true
}

// ---------------------------------------------------------------- 启用 / 停用

async function toggleStatus(row: RoleVO, target: RoleStatus): Promise<void> {
  if (actionBusy.value) return
  if (!hasPermission(target === 'ACTIVE' ? PERM.enable : PERM.disable)) {
    ElMessage.warning(`当前用户没有${target === 'ACTIVE' ? '启用' : '停用'}角色权限`)
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法变更角色状态')
    return
  }
  if (target === 'DISABLED' && isSystemRole(row.isSystem)) {
    ElMessage.warning('系统预置角色不能停用')
    return
  }
  const current: RoleStatus = row.status === 'ACTIVE' ? 'ACTIVE' : 'DISABLED'
  if (current === target) {
    ElMessage.warning(`角色已处于${target === 'ACTIVE' ? '启用' : '停用'}状态`)
    return
  }
  const actionLabel = target === 'ACTIVE' ? '启用' : '停用'
  let reason = ''
  try {
    const result = await ElMessageBox.prompt(
      `确认${actionLabel}角色「${row.roleName}」(${row.roleCode})？变更原因选填，将记录到操作审计。`,
      `${actionLabel}确认`,
      {
        confirmButtonText: actionLabel,
        cancelButtonText: '取消',
        inputPlaceholder: '变更原因（选填，最多 500 字）',
        inputValidator: (value: string) => {
          const text = (value ?? '').trim()
          if (text.length > 500) return '变更原因不能超过 500 个字符'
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
    if (target === 'ACTIVE') {
      await enableRole(row.id, companyKey.value, reason || undefined)
    } else {
      await disableRole(row.id, companyKey.value, reason || undefined)
    }
    ElMessage.success(`角色已${actionLabel}`)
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
  formVisible.value = false
  detailVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
  permVisible.value = false
  scopeVisible.value = false
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="role-page">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="role-page__alert"
      title="当前未解析到公司上下文：角色列表可查看，但新增/编辑/启停/权限/数据范围配置需要公司上下文用于审计与幂等归属。"
    />

    <el-card shadow="never" class="role-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="角色编码">
          <el-input
            v-model="query.roleCode"
            clearable
            maxlength="64"
            placeholder="模糊匹配"
            style="width: 170px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="角色名称">
          <el-input
            v-model="query.roleName"
            clearable
            maxlength="128"
            placeholder="模糊匹配"
            style="width: 170px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="角色分类">
          <el-input
            v-model="query.roleCategory"
            clearable
            maxlength="32"
            placeholder="精确匹配"
            style="width: 140px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="角色来源">
          <el-select v-model="query.sourceType" clearable placeholder="全部" style="width: 150px">
            <el-option
              v-for="item in ROLE_SOURCE_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.status" clearable placeholder="全部" style="width: 110px">
            <el-option
              v-for="item in ROLE_STATUS_OPTIONS"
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
        <div class="role-page__toolbar">
          <span class="role-page__title">行政角色</span>
          <el-button
            v-if="hasPermission(PERM.add)"
            type="primary"
            @click="openCreate"
          >
            新增角色
          </el-button>
        </div>
      </template>

      <el-table
        v-loading="loading"
        :data="rows"
        border
        stripe
        row-key="id"
        empty-text="暂无角色"
      >
        <el-table-column label="角色编码" prop="roleCode" min-width="150" show-overflow-tooltip />
        <el-table-column label="角色名称" prop="roleName" min-width="150" show-overflow-tooltip />
        <el-table-column label="角色分类" min-width="110" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.roleCategory || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="角色来源" min-width="130">
          <template #default="{ row }">
            <el-tag size="small" type="info">{{ sourceTypeLabel(row.sourceType) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="系统预置" width="90" align="center">
          <template #default="{ row }">
            <el-tag v-if="isSystemRole(row.isSystem)" size="small" type="warning">是</el-tag>
            <span v-else>否</span>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="85" align="center">
          <template #default="{ row }">
            <el-tag :type="roleStatusTagType(row.status)" size="small">
              {{ roleStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="角色说明" prop="description" min-width="180" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.description || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="更新时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.updatedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="360" fixed="right">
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
              v-if="hasPermission(PERM.edit)"
              link
              type="primary"
              size="small"
              :disabled="actionBusy"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.permission)"
              link
              type="primary"
              size="small"
              @click="openPermissions(row)"
            >
              权限
            </el-button>
            <el-button
              v-if="hasPermission(PERM.scope)"
              link
              type="primary"
              size="small"
              @click="openDataScope(row)"
            >
              数据范围
            </el-button>
            <el-button
              v-if="row.status === 'ACTIVE' && !isSystemRole(row.isSystem) && hasPermission(PERM.disable)"
              link
              type="warning"
              size="small"
              :disabled="actionBusy"
              @click="toggleStatus(row, 'DISABLED')"
            >
              停用
            </el-button>
            <el-button
              v-if="row.status !== 'ACTIVE' && hasPermission(PERM.enable)"
              link
              type="success"
              size="small"
              :disabled="actionBusy"
              @click="toggleStatus(row, 'ACTIVE')"
            >
              启用
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="role-page__pagination">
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

    <RoleForm
      v-model="formVisible"
      :mode="formMode"
      :role-id="currentId"
      :company-id="companyKey"
      @saved="handleSaved"
    />

    <RoleDetail
      :model-value="detailVisible"
      :detail="detail"
      :loading="detailLoading"
      @update:model-value="handleDetailVisibleChange"
      @edit="handleDetailEdit"
    />

    <RolePermissionDrawer
      v-model="permVisible"
      :role-id="permRoleId"
      :role-name="permRoleName"
      :company-id="companyKey"
      @saved="handleSaved"
    />

    <RoleDataScopeDrawer
      v-model="scopeVisible"
      :role-id="scopeRoleId"
      :role-name="scopeRoleName"
      :company-id="companyKey"
      @saved="handleSaved"
    />
  </div>
</template>

<style scoped>
.role-page__alert {
  margin-bottom: 12px;
}

.role-page__filter {
  margin-bottom: 12px;
}

.role-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.role-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.role-page__title {
  font-size: 15px;
  font-weight: 600;
}

.role-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
</style>
