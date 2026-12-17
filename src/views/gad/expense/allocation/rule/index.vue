<script setup name="GadExpenseAllocationRule" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import { getAllocationRule, listAllocationRules } from '@/api/gad/expense/allocation-rule'
import {
  ALLOCATION_RULE_STATUS_OPTIONS,
  ALLOCATION_RULE_TYPE_OPTIONS,
  allocationRuleStatusLabel,
  allocationRuleStatusTagType,
  allocationRuleStatusTargets,
  allocationRuleTypeLabel,
  allocationRuleTypeTagType,
  canEditAllocationRule,
  canNewAllocationRuleVersion,
  type AllocationRuleVO
} from '@/types/gad/expense/allocation-rule'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'
import AllocationRuleForm from './components/AllocationRuleForm.vue'
import AllocationRuleStatusDialog from './components/AllocationRuleStatusDialog.vue'
import AllocationRuleVersionDialog from './components/AllocationRuleVersionDialog.vue'
import AllocationRulePreviewDialog from './components/AllocationRulePreviewDialog.vue'

/**
 * GAD-10 费用分摊规则列表页（菜单组件 gad/expense/allocation/rule/index）。
 *
 * - 按公司维度分页查询规则，支持关键字/规则类型/状态/费用分类/来源业务域筛选；
 * - 动作覆盖：查看详情、新增、编辑（仅 DRAFT）、状态流转（DRAFT→ACTIVE/INACTIVE、ACTIVE↔INACTIVE）、
 *   升级新版本（仅 ACTIVE/INACTIVE，生成下一版本 DRAFT 记录）与试算预览；
 * - 公司上下文缺失时仅提示不发请求，公司切换时关闭抽屉/弹窗、作废在途请求并重新加载列表。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:expense:allocation-rule:list',
  query: 'gad:expense:allocation-rule:query',
  add: 'gad:expense:allocation-rule:add',
  edit: 'gad:expense:allocation-rule:edit',
  status: 'gad:expense:allocation-rule:status',
  version: 'gad:expense:allocation-rule:version',
  preview: 'gad:expense:allocation-rule:preview'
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
const rows = ref<AllocationRuleVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  ruleType: '',
  ruleStatus: '',
  expenseCategoryId: '',
  sourceDomain: ''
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
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listAllocationRules({
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      companyId,
      keyword: query.keyword.trim() || undefined,
      ruleType: query.ruleType || undefined,
      ruleStatus: query.ruleStatus || undefined,
      expenseCategoryId: query.expenseCategoryId.trim() || undefined,
      sourceDomain: query.sourceDomain.trim() || undefined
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
  if (companyKey.value === '') {
    ElMessage.warning('当前缺少公司上下文，无法查询分摊规则')
    return
  }
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.keyword = ''
  query.ruleType = ''
  query.ruleStatus = ''
  query.expenseCategoryId = ''
  query.sourceDomain = ''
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
const formRuleId = ref<string | undefined>(undefined)

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增分摊规则权限')
    return
  }
  formMode.value = 'create'
  formRuleId.value = undefined
  formVisible.value = true
}

function openEdit(row: AllocationRuleVO): void {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑分摊规则权限')
    return
  }
  if (!canEditAllocationRule(row.ruleStatus)) {
    ElMessage.warning('仅草稿状态的分摊规则允许编辑')
    return
  }
  formMode.value = 'edit'
  formRuleId.value = row.id
  formVisible.value = true
}

function handleSaved(): void {
  void getList()
}

// ---------------------------------------------------------------- 状态 / 版本 / 试算

const statusVisible = ref(false)
const statusRecord = ref<AllocationRuleVO | null>(null)

function openStatus(row: AllocationRuleVO): void {
  if (!hasPermission(PERM.status)) {
    ElMessage.warning('当前用户没有变更分摊规则状态权限')
    return
  }
  if (allocationRuleStatusTargets(row.ruleStatus).length === 0) {
    ElMessage.warning('当前状态不允许变更')
    return
  }
  statusRecord.value = row
  statusVisible.value = true
}

const versionVisible = ref(false)
const versionRecord = ref<AllocationRuleVO | null>(null)

function openVersion(row: AllocationRuleVO): void {
  if (!hasPermission(PERM.version)) {
    ElMessage.warning('当前用户没有升级分摊规则版本权限')
    return
  }
  if (!canNewAllocationRuleVersion(row.ruleStatus)) {
    ElMessage.warning('仅已生效或已停用的分摊规则允许升级新版本')
    return
  }
  versionRecord.value = row
  versionVisible.value = true
}

const previewVisible = ref(false)
const previewRecord = ref<AllocationRuleVO | null>(null)

function openPreview(row: AllocationRuleVO): void {
  if (!hasPermission(PERM.preview)) {
    ElMessage.warning('当前用户没有试算预览权限')
    return
  }
  previewRecord.value = row
  previewVisible.value = true
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<AllocationRuleVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getAllocationRule(detailId.value, companyKey.value)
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

async function openDetail(row: AllocationRuleVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看分摊规则详情的权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('当前缺少公司上下文，无法查看分摊规则详情')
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
  versionVisible.value = false
  previewVisible.value = false
  statusRecord.value = null
  versionRecord.value = null
  previewRecord.value = null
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
  <div class="rule-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="rule-page__alert"
      title="当前未解析到公司上下文，无法查询与管理费用分摊规则，请先选择公司。"
    />

    <el-card shadow="never" class="rule-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="64"
            placeholder="规则编码/名称"
            style="width: 190px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="规则类型">
          <el-select v-model="query.ruleType" clearable placeholder="全部" style="width: 150px">
            <el-option
              v-for="item in ALLOCATION_RULE_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="规则状态">
          <el-select v-model="query.ruleStatus" clearable placeholder="全部" style="width: 140px">
            <el-option
              v-for="item in ALLOCATION_RULE_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="费用分类ID">
          <el-input
            v-model="query.expenseCategoryId"
            clearable
            maxlength="19"
            placeholder="选填，数字ID"
            style="width: 150px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="来源业务域">
          <el-input
            v-model="query.sourceDomain"
            clearable
            maxlength="32"
            placeholder="如 PURCHASE"
            style="width: 150px"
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
        <div class="rule-page__toolbar">
          <span class="rule-page__title">费用分摊规则</span>
          <div class="rule-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增规则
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
        empty-text="暂无费用分摊规则"
      >
        <el-table-column label="规则编码" prop="ruleCode" min-width="150" show-overflow-tooltip />
        <el-table-column label="规则名称" prop="ruleName" min-width="170" show-overflow-tooltip />
        <el-table-column label="规则类型" width="120" align="center">
          <template #default="{ row }">
            <el-tag :type="allocationRuleTypeTagType(row.ruleType)" size="small">
              {{ allocationRuleTypeLabel(row.ruleType) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="版本" width="70" align="center">
          <template #default="{ row }">
            v{{ row.ruleVersion ?? 1 }}
          </template>
        </el-table-column>
        <el-table-column label="来源业务域" prop="sourceDomain" min-width="130" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.sourceDomain || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="费用分类ID" min-width="140" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.expenseCategoryId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="生效期间" min-width="200">
          <template #default="{ row }">
            {{ row.effectiveFrom || '—' }} ~ {{ row.effectiveTo || '长期' }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="allocationRuleStatusTagType(row.ruleStatus)" size="small">
              {{ allocationRuleStatusLabel(row.ruleStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="更新时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.updatedAt ?? row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="310" fixed="right">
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
              v-if="hasPermission(PERM.edit) && canEditAllocationRule(row.ruleStatus)"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="
                hasPermission(PERM.status) && allocationRuleStatusTargets(row.ruleStatus).length > 0
              "
              link
              type="warning"
              size="small"
              @click="openStatus(row)"
            >
              状态
            </el-button>
            <el-button
              v-if="hasPermission(PERM.version) && canNewAllocationRuleVersion(row.ruleStatus)"
              link
              type="success"
              size="small"
              @click="openVersion(row)"
            >
              升级版本
            </el-button>
            <el-button
              v-if="hasPermission(PERM.preview)"
              link
              type="primary"
              size="small"
              @click="openPreview(row)"
            >
              试算
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="rule-page__pagination">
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

    <AllocationRuleForm
      v-model="formVisible"
      :mode="formMode"
      :rule-id="formRuleId"
      :company-id="companyKey"
      @saved="handleSaved"
    />

    <AllocationRuleStatusDialog
      v-model="statusVisible"
      :record="statusRecord"
      :company-id="companyKey"
      @done="handleSaved"
    />

    <AllocationRuleVersionDialog
      v-model="versionVisible"
      :record="versionRecord"
      :company-id="companyKey"
      @done="handleSaved"
    />

    <AllocationRulePreviewDialog
      v-model="previewVisible"
      :record="previewRecord"
      :company-id="companyKey"
    />

    <el-drawer
      v-model="detailVisible"
      title="分摊规则详情"
      size="680px"
      append-to-body
      @closed="handleDetailClosed"
    >
      <div v-loading="detailLoading" class="rule-page__detail">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="规则编码">
            {{ detail.ruleCode || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="规则名称">
            {{ detail.ruleName || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="规则类型">
            <el-tag :type="allocationRuleTypeTagType(detail.ruleType)" size="small">
              {{ allocationRuleTypeLabel(detail.ruleType) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="规则状态">
            <el-tag :type="allocationRuleStatusTagType(detail.ruleStatus)" size="small">
              {{ allocationRuleStatusLabel(detail.ruleStatus) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="版本号">
            v{{ detail.ruleVersion ?? 1 }}
          </el-descriptions-item>
          <el-descriptions-item label="来源业务域">
            {{ detail.sourceDomain || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="费用分类ID">
            {{ detail.expenseCategoryId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="分摊依据">
            {{ detail.allocationBasis || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="生效日期">
            {{ detail.effectiveFrom || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="失效日期">
            {{ detail.effectiveTo || '长期有效' }}
          </el-descriptions-item>
          <el-descriptions-item label="公司ID">
            {{ detail.companyId || '—' }}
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
          <el-descriptions-item label="规则配置" :span="2">
            <pre v-if="detail.ruleConfig" class="rule-page__json">{{ detail.ruleConfig }}</pre>
            <span v-else>—</span>
          </el-descriptions-item>
        </el-descriptions>
        <el-empty v-else-if="!detailLoading" description="暂无详情" />
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.rule-page__alert {
  margin-bottom: 12px;
}

.rule-page__filter {
  margin-bottom: 12px;
}

.rule-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.rule-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.rule-page__title {
  font-size: 15px;
  font-weight: 600;
}

.rule-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.rule-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.rule-page__detail {
  min-height: 120px;
}

.rule-page__json {
  margin: 0;
  padding: 8px;
  max-height: 220px;
  overflow: auto;
  font-size: 12px;
  line-height: 1.6;
  background: var(--el-fill-color-light);
  border-radius: 4px;
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
