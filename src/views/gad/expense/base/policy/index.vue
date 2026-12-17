<script setup name="GadExpensePolicy" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import { getExpensePolicy, listExpensePolicies } from '@/api/gad/expense/policy'
import {
  EXPENSE_POLICY_STATUS_OPTIONS,
  canEditExpensePolicy,
  canNewExpensePolicyVersion,
  expensePolicyStatusLabel,
  expensePolicyStatusTagType,
  expensePolicyStatusTargets,
  type ExpensePolicyVO
} from '@/types/gad/expense/policy'
import { yesNoFlagLabel, yesNoFlagTagType } from '@/types/gad/expense/category'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'
import PolicyForm from './components/PolicyForm.vue'
import PolicyStatusDialog from './components/PolicyStatusDialog.vue'
import PolicyVersionDialog from './components/PolicyVersionDialog.vue'

/**
 * GAD-10 费用政策列表页（菜单组件 gad/expense/base/policy/index）。
 *
 * - 按公司维度分页查询费用政策，支持关键字/分类ID/来源域/状态/政策版本筛选；
 * - 动作覆盖：查看详情、新增（DRAFT）、编辑（仅 DRAFT，需携带当前 policyVersion）、
 *   状态变更（DRAFT→ACTIVE；ACTIVE↔INACTIVE）、升级新版本（ACTIVE/INACTIVE 复制生成 version+1 的 DRAFT）；
 * - 公司上下文缺失时仅提示不发请求，公司切换时关闭抽屉/弹窗、作废在途请求并重新加载列表。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:expense:policy:list',
  query: 'gad:expense:policy:query',
  add: 'gad:expense:policy:add',
  edit: 'gad:expense:policy:edit',
  status: 'gad:expense:policy:status',
  version: 'gad:expense:policy:version'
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

function statusActionLabel(status?: string | null): string {
  if (status === 'DRAFT') return '生效'
  if (status === 'ACTIVE') return '停用'
  return '启用'
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<ExpensePolicyVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  categoryId: '',
  sourceDomain: '',
  status: '',
  policyVersion: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (!hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const companyId = companyKey.value
  if (companyId === '') {
    rows.value = []
    total.value = 0
    return
  }
  const versionText = query.policyVersion.trim()
  const version = versionText === '' ? undefined : Number(versionText)
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listExpensePolicies({
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      companyId,
      keyword: query.keyword.trim() || undefined,
      categoryId: query.categoryId.trim() || undefined,
      sourceDomain: query.sourceDomain.trim() || undefined,
      status: query.status || undefined,
      policyVersion: version !== undefined && Number.isFinite(version) ? version : null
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

function validateQuery(): boolean {
  const categoryId = query.categoryId.trim()
  if (categoryId !== '' && !/^\d+$/.test(categoryId)) {
    ElMessage.warning('费用分类ID必须为数字')
    return false
  }
  const versionText = query.policyVersion.trim()
  if (versionText !== '') {
    if (!/^\d+$/.test(versionText) || Number(versionText) <= 0) {
      ElMessage.warning('政策版本必须为正整数')
      return false
    }
  }
  return true
}

function handleQuery(): void {
  if (companyKey.value === '') {
    ElMessage.warning('当前缺少公司上下文，无法查询费用政策')
    return
  }
  if (!validateQuery()) return
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.keyword = ''
  query.categoryId = ''
  query.sourceDomain = ''
  query.status = ''
  query.policyVersion = ''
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

// ---------------------------------------------------------------- 新增 / 编辑

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const formPolicyId = ref<string | undefined>(undefined)

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增费用政策权限')
    return
  }
  formMode.value = 'create'
  formPolicyId.value = undefined
  formVisible.value = true
}

function openEdit(row: ExpensePolicyVO): void {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑费用政策权限')
    return
  }
  if (!canEditExpensePolicy(row.policyStatus)) {
    ElMessage.warning('仅草稿状态的费用政策允许修改')
    return
  }
  formMode.value = 'edit'
  formPolicyId.value = row.id
  formVisible.value = true
}

function handleSaved(): void {
  void getList()
}

// ---------------------------------------------------------------- 状态变更

const statusVisible = ref(false)
const statusRecord = ref<ExpensePolicyVO | null>(null)

function openStatus(row: ExpensePolicyVO): void {
  if (!hasPermission(PERM.status)) {
    ElMessage.warning('当前用户没有变更费用政策状态权限')
    return
  }
  if (expensePolicyStatusTargets(row.policyStatus).length === 0) {
    ElMessage.warning('当前状态不允许变更')
    return
  }
  statusRecord.value = row
  statusVisible.value = true
}

function handleStatusDone(): void {
  statusVisible.value = false
  statusRecord.value = null
  void getList()
}

// ---------------------------------------------------------------- 升级新版本

const versionVisible = ref(false)
const versionRecord = ref<ExpensePolicyVO | null>(null)

function openVersion(row: ExpensePolicyVO): void {
  if (!hasPermission(PERM.version)) {
    ElMessage.warning('当前用户没有升级费用政策版本权限')
    return
  }
  if (!canNewExpensePolicyVersion(row.policyStatus)) {
    ElMessage.warning('仅已生效或已停用的费用政策允许升级新版本')
    return
  }
  versionRecord.value = row
  versionVisible.value = true
}

function handleVersionDone(): void {
  versionVisible.value = false
  versionRecord.value = null
  void getList()
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<ExpensePolicyVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getExpensePolicy(detailId.value, companyKey.value)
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

async function openDetail(row: ExpensePolicyVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看费用政策详情的权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('当前缺少公司上下文，无法查看费用政策详情')
    return
  }
  detailId.value = row.id
  detail.value = null
  detailVisible.value = true
  await loadDetail()
}

function handleDetailClosed(): void {
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
}

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  formVisible.value = false
  statusVisible.value = false
  statusRecord.value = null
  versionVisible.value = false
  versionRecord.value = null
  detailVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
  listRequestSeq += 1
  loading.value = false
  rows.value = []
  total.value = 0
  query.pageNum = 1
  void getList()
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="policy-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="policy-page__alert"
      title="当前未解析到公司上下文，无法查询与管理费用政策，请先选择公司。"
    />

    <el-card shadow="never" class="policy-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="64"
            placeholder="政策编码/名称"
            style="width: 180px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="分类ID">
          <el-input
            v-model="query.categoryId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 140px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="来源域">
          <el-input
            v-model="query.sourceDomain"
            clearable
            maxlength="32"
            placeholder="如 GAD"
            style="width: 130px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.status" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in EXPENSE_POLICY_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="政策版本">
          <el-input
            v-model="query.policyVersion"
            clearable
            maxlength="9"
            placeholder="正整数"
            style="width: 110px"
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
        <div class="policy-page__toolbar">
          <span class="policy-page__title">费用政策</span>
          <div class="policy-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增政策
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
        empty-text="暂无费用政策"
      >
        <el-table-column label="政策编码" prop="policyCode" min-width="130" show-overflow-tooltip />
        <el-table-column label="政策名称" prop="policyName" min-width="160" show-overflow-tooltip />
        <el-table-column label="版本" width="70" align="center">
          <template #default="{ row }">v{{ row.policyVersion ?? 1 }}</template>
        </el-table-column>
        <el-table-column label="费用分类ID" width="120" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.categoryId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="来源域" width="100" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.sourceDomain || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="金额上限" width="130" align="right">
          <template #default="{ row }">
            <template v-if="row.maxAmount">
              {{ row.maxAmount }} {{ row.currencyCode || '' }}
            </template>
            <template v-else>—</template>
          </template>
        </el-table-column>
        <el-table-column label="要求发票" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="yesNoFlagTagType(row.requiresInvoice)" size="small">
              {{ yesNoFlagLabel(row.requiresInvoice) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="要求审核" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="yesNoFlagTagType(row.requiresReview)" size="small">
              {{ yesNoFlagLabel(row.requiresReview) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="允许超预算" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="yesNoFlagTagType(row.allowOverBudget)" size="small">
              {{ yesNoFlagLabel(row.allowOverBudget) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="生效期间" min-width="190">
          <template #default="{ row }">
            {{ row.effectiveFrom || '—' }} ~ {{ row.effectiveTo || '长期' }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="expensePolicyStatusTagType(row.policyStatus)" size="small">
              {{ expensePolicyStatusLabel(row.policyStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="更新时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.updatedAt ?? row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="250" fixed="right">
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
              v-if="hasPermission(PERM.edit) && canEditExpensePolicy(row.policyStatus)"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="
                hasPermission(PERM.status) && expensePolicyStatusTargets(row.policyStatus).length > 0
              "
              link
              :type="
                row.policyStatus === 'ACTIVE'
                  ? 'warning'
                  : row.policyStatus === 'DRAFT'
                    ? 'success'
                    : 'success'
              "
              size="small"
              @click="openStatus(row)"
            >
              {{ statusActionLabel(row.policyStatus) }}
            </el-button>
            <el-button
              v-if="
                hasPermission(PERM.version) && canNewExpensePolicyVersion(row.policyStatus)
              "
              link
              type="primary"
              size="small"
              @click="openVersion(row)"
            >
              升级版本
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="policy-page__pagination">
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

    <PolicyForm
      v-model="formVisible"
      :mode="formMode"
      :policy-id="formPolicyId"
      :company-id="companyKey"
      @saved="handleSaved"
    />

    <PolicyStatusDialog
      v-model="statusVisible"
      :record="statusRecord"
      :company-id="companyKey"
      @done="handleStatusDone"
    />

    <PolicyVersionDialog
      v-model="versionVisible"
      :record="versionRecord"
      :company-id="companyKey"
      @done="handleVersionDone"
    />

    <el-drawer
      v-model="detailVisible"
      title="费用政策详情"
      size="700px"
      append-to-body
      @closed="handleDetailClosed"
    >
      <div v-loading="detailLoading" class="policy-page__detail">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="政策编码">
            {{ detail.policyCode || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="政策名称">
            {{ detail.policyName || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="政策版本">
            v{{ detail.policyVersion ?? 1 }}
          </el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="expensePolicyStatusTagType(detail.policyStatus)" size="small">
              {{ expensePolicyStatusLabel(detail.policyStatus) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="费用分类ID">
            {{ detail.categoryId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="来源域">
            {{ detail.sourceDomain || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="金额上限">
            {{ detail.maxAmount ?? '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="币种">
            {{ detail.currencyCode || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="要求发票">
            {{ yesNoFlagLabel(detail.requiresInvoice) }}
          </el-descriptions-item>
          <el-descriptions-item label="要求审核">
            {{ yesNoFlagLabel(detail.requiresReview) }}
          </el-descriptions-item>
          <el-descriptions-item label="允许超预算">
            {{ yesNoFlagLabel(detail.allowOverBudget) }}
          </el-descriptions-item>
          <el-descriptions-item label="生效日期">
            {{ detail.effectiveFrom || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="失效日期">
            {{ detail.effectiveTo || '长期有效' }}
          </el-descriptions-item>
          <el-descriptions-item label="创建人">
            {{ detail.createdBy || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="创建时间">
            {{ formatDateTime(detail.createdAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="更新时间">
            {{ formatDateTime(detail.updatedAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="政策说明" :span="2">
            {{ detail.policyDescription || '—' }}
          </el-descriptions-item>
        </el-descriptions>
        <el-empty v-else-if="!detailLoading" description="暂无详情" />
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.policy-page__alert {
  margin-bottom: 12px;
}

.policy-page__filter {
  margin-bottom: 12px;
}

.policy-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.policy-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.policy-page__title {
  font-size: 15px;
  font-weight: 600;
}

.policy-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.policy-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.policy-page__detail {
  min-height: 120px;
}
</style>
