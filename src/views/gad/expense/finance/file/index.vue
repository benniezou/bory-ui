<script setup name="GadExpenseFile" lang="ts">
import { nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  bindExpenseFile,
  getExpenseFile,
  listExpenseFiles,
  unbindExpenseFile
} from '@/api/gad/expense/finance/file'
import {
  EXPENSE_FILE_CATEGORY_OPTIONS,
  EXPENSE_FILE_STATUS_OPTIONS,
  expenseFileCategoryLabel,
  expenseFileStatusLabel,
  expenseFileStatusTagType,
  isExpenseFileActive,
  type ExpenseFileCategory,
  type ExpenseFileVO
} from '@/types/gad/expense/finance/file'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-10 费用附件关联列表与绑定/解绑页（菜单组件 gad/expense/finance/file/index）。
 *
 * - 费用单须同公司存在；fileRelationId（公共附件关系ID）与费用单ID均必填正整数，附件分类取固定枚举；
 * - (公司, 费用单, 附件关系) 唯一：已生效(ACTIVE)关联拒绝重复绑定，已解绑(INACTIVE)关联可重新绑定恢复为 ACTIVE 并更新分类；
 * - 解绑仅生效(ACTIVE)状态可执行，解绑后状态为 INACTIVE 且不可重复解绑。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:expense:file:list',
  query: 'gad:expense:file:query',
  bind: 'gad:expense:file:bind',
  unbind: 'gad:expense:file:unbind'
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

const ID_PATTERN = /^[1-9]\d*$/

function validateRequiredText(label: string, maxLength: number) {
  return (
    _rule: unknown,
    value: string | undefined,
    callback: (error?: string | Error) => void
  ): void => {
    const text = (value ?? '').trim()
    if (text === '') {
      callback(new Error(`请输入${label}`))
      return
    }
    if (text.length > maxLength) {
      callback(new Error(`${label}不能超过 ${maxLength} 个字符`))
      return
    }
    callback()
  }
}

function validateOptionalText(label: string, maxLength: number) {
  return (
    _rule: unknown,
    value: string | undefined,
    callback: (error?: string | Error) => void
  ): void => {
    const text = (value ?? '').trim()
    if (text.length > maxLength) {
      callback(new Error(`${label}不能超过 ${maxLength} 个字符`))
      return
    }
    callback()
  }
}

function validateIdField(label: string) {
  return (
    _rule: unknown,
    value: string | undefined,
    callback: (error?: string | Error) => void
  ): void => {
    const text = (value ?? '').trim()
    if (text === '') {
      callback(new Error(`请输入${label}`))
      return
    }
    if (!ID_PATTERN.test(text)) {
      callback(new Error(`${label}必须为正整数`))
      return
    }
    callback()
  }
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<ExpenseFileVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  expenseId: '',
  fileCategory: '',
  relationStatus: ''
})

let listRequestSeq = 0

function resetQueryFields(): void {
  query.expenseId = ''
  query.fileCategory = ''
  query.relationStatus = ''
}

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
  const expenseId = query.expenseId.trim()
  if (expenseId !== '' && !ID_PATTERN.test(expenseId)) {
    ElMessage.warning('费用单ID必须为正整数')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listExpenseFiles({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      expenseId: expenseId || undefined,
      fileCategory: query.fileCategory || undefined,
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
  resetQueryFields()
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

// ---------------------------------------------------------------- 绑定附件

interface BindFormModel {
  expenseId: string
  fileRelationId: string
  fileCategory: string
  reason: string
}

const bindVisible = ref(false)
const bindFormRef = ref<FormInstance>()
const bindSubmitting = ref(false)

const bindForm = reactive<BindFormModel>({
  expenseId: '',
  fileRelationId: '',
  fileCategory: '',
  reason: ''
})

const bindRules: FormRules = {
  expenseId: [{ validator: validateIdField('费用单ID'), trigger: 'blur' }],
  fileRelationId: [{ validator: validateIdField('公共附件关系ID'), trigger: 'blur' }],
  fileCategory: [{ required: true, message: '请选择附件分类', trigger: 'change' }],
  reason: [{ validator: validateOptionalText('原因', 500), trigger: 'blur' }]
}

function openBind(): void {
  if (!hasPermission(PERM.bind)) {
    ElMessage.warning('当前用户没有绑定费用附件权限')
    return
  }
  Object.assign(bindForm, {
    expenseId: query.expenseId.trim(),
    fileRelationId: '',
    fileCategory: '',
    reason: ''
  })
  bindVisible.value = true
  void nextTick(() => bindFormRef.value?.clearValidate())
}

watch(bindVisible, (value: boolean) => {
  if (!value) {
    bindSubmitting.value = false
  }
})

async function submitBind(): Promise<void> {
  if (bindSubmitting.value) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法绑定费用附件')
    return
  }
  const instance = bindFormRef.value
  if (instance) {
    try {
      await instance.validate()
    } catch {
      return
    }
  }
  bindSubmitting.value = true
  try {
    const id = await bindExpenseFile({
      companyId: companyKey.value,
      expenseId: bindForm.expenseId.trim(),
      fileRelationId: bindForm.fileRelationId.trim(),
      fileCategory: bindForm.fileCategory.trim().toUpperCase() as ExpenseFileCategory,
      reason: bindForm.reason.trim() || null
    })
    ElMessage.success(`费用附件关联已绑定（ID：${id}）`)
    bindVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    bindSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<ExpenseFileVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getExpenseFile(detailId.value, companyKey.value)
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

async function openDetail(row: ExpenseFileVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看费用附件关联详情权限')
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
    detailId.value = ''
  }
}

// ---------------------------------------------------------------- 解绑

const unbindVisible = ref(false)
const unbindRow = ref<ExpenseFileVO | null>(null)
const unbindSubmitting = ref(false)
const unbindForm = reactive({
  reason: ''
})

function openUnbind(row: ExpenseFileVO): void {
  if (!hasPermission(PERM.unbind)) {
    ElMessage.warning('当前用户没有解绑费用附件权限')
    return
  }
  if (!isExpenseFileActive(row.relationStatus)) {
    ElMessage.warning('附件关联已解绑，不能重复解绑')
    return
  }
  unbindRow.value = row
  unbindForm.reason = ''
  unbindVisible.value = true
}

function handleUnbindVisibleChange(value: boolean): void {
  unbindVisible.value = value
  if (!value) {
    unbindSubmitting.value = false
    unbindRow.value = null
  }
}

async function submitUnbind(): Promise<void> {
  if (unbindSubmitting.value) return
  const row = unbindRow.value
  if (!row) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法解绑费用附件')
    return
  }
  if (unbindForm.reason.trim().length > 500) {
    ElMessage.warning('原因不能超过 500 个字符')
    return
  }
  unbindSubmitting.value = true
  try {
    const updated = await unbindExpenseFile(row.id, {
      companyId: companyKey.value,
      reason: unbindForm.reason.trim() || null
    })
    ElMessage.success(`费用附件关联已解绑，当前状态：${expenseFileStatusLabel(updated.relationStatus)}`)
    unbindVisible.value = false
    if (detailVisible.value && detail.value?.id === row.id) {
      detail.value = updated
    }
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    unbindSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  bindVisible.value = false
  detailVisible.value = false
  unbindVisible.value = false
  bindSubmitting.value = false
  unbindSubmitting.value = false
  unbindRow.value = null
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
  detailId.value = ''
  listRequestSeq += 1
  loading.value = false
  rows.value = []
  total.value = 0
  resetQueryFields()
  query.pageNum = 1
  if (value !== '') {
    void getList()
  }
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="expense-file-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="info"
      :closable="false"
      show-icon
      class="expense-file-page__alert"
      title="当前未解析到公司上下文：费用附件关联必须按公司隔离，请先选择公司后再查询与维护。"
    />

    <el-card shadow="never" class="expense-file-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="费用单ID">
          <el-input
            v-model="query.expenseId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 140px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="附件分类">
          <el-select v-model="query.fileCategory" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in EXPENSE_FILE_CATEGORY_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="关联状态">
          <el-select v-model="query.relationStatus" clearable placeholder="全部" style="width: 110px">
            <el-option
              v-for="item in EXPENSE_FILE_STATUS_OPTIONS"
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
        <div class="expense-file-page__toolbar">
          <span class="expense-file-page__title">费用附件关联</span>
          <div class="expense-file-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.bind)" type="primary" @click="openBind">
              绑定附件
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
        empty-text="暂无费用附件关联"
      >
        <el-table-column label="关联ID" prop="id" width="140" show-overflow-tooltip />
        <el-table-column label="费用单ID" prop="expenseId" width="140" show-overflow-tooltip />
        <el-table-column label="公共附件关系ID" prop="fileRelationId" min-width="160" show-overflow-tooltip />
        <el-table-column label="附件分类" width="110" align="center">
          <template #default="{ row }">
            {{ expenseFileCategoryLabel(row.fileCategory) }}
          </template>
        </el-table-column>
        <el-table-column label="关联状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="expenseFileStatusTagType(row.relationStatus)" size="small">
              {{ expenseFileStatusLabel(row.relationStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="创建人" prop="createdBy" width="110" show-overflow-tooltip />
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
              v-if="hasPermission(PERM.unbind) && isExpenseFileActive(row.relationStatus)"
              link
              type="danger"
              size="small"
              @click="openUnbind(row)"
            >
              解绑
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="expense-file-page__pagination">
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
      v-model="bindVisible"
      title="绑定费用附件"
      size="620px"
      append-to-body
      :close-on-click-modal="false"
    >
      <div class="expense-file-page__form">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="expense-file-page__form-alert"
          title="费用单须在本公司存在；同一费用单与公共附件关系已生效(ACTIVE)时拒绝重复绑定，已解绑(INACTIVE)时重新绑定将恢复生效并按本次分类更新。"
        />
        <el-form ref="bindFormRef" :model="bindForm" :rules="bindRules" label-width="140px">
          <el-form-item label="费用单ID" prop="expenseId">
            <el-input v-model="bindForm.expenseId" maxlength="19" placeholder="必填，数字ID" />
          </el-form-item>
          <el-form-item label="公共附件关系ID" prop="fileRelationId">
            <el-input v-model="bindForm.fileRelationId" maxlength="19" placeholder="必填，数字ID" />
          </el-form-item>
          <el-form-item label="附件分类" prop="fileCategory">
            <el-select v-model="bindForm.fileCategory" placeholder="请选择附件分类" style="width: 220px">
              <el-option
                v-for="item in EXPENSE_FILE_CATEGORY_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="原因" prop="reason">
            <el-input
              v-model="bindForm.reason"
              type="textarea"
              :rows="2"
              maxlength="500"
              show-word-limit
              placeholder="选填，操作原因说明"
            />
          </el-form-item>
        </el-form>
      </div>
      <template #footer>
        <div class="expense-file-page__footer">
          <el-button @click="bindVisible = false">取 消</el-button>
          <el-button type="primary" :loading="bindSubmitting" @click="submitBind">绑定附件</el-button>
        </div>
      </template>
    </el-drawer>

    <el-dialog
      :model-value="unbindVisible"
      title="解绑费用附件"
      width="520px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleUnbindVisibleChange"
    >
      <div v-if="unbindRow" class="expense-file-page__action">
        <el-alert
          type="warning"
          :closable="false"
          show-icon
          class="expense-file-page__action-alert"
          title="仅生效(ACTIVE)状态关联允许解绑；解绑后状态为 INACTIVE 且不可重复解绑，后续可重新绑定恢复生效。"
        />
        <el-descriptions :column="2" border size="small" class="expense-file-page__action-info">
          <el-descriptions-item label="费用单ID">{{ unbindRow.expenseId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="公共附件关系ID">
            {{ unbindRow.fileRelationId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="附件分类">
            {{ expenseFileCategoryLabel(unbindRow.fileCategory) }}
          </el-descriptions-item>
          <el-descriptions-item label="关联状态">
            <el-tag :type="expenseFileStatusTagType(unbindRow.relationStatus)" size="small">
              {{ expenseFileStatusLabel(unbindRow.relationStatus) }}
            </el-tag>
          </el-descriptions-item>
        </el-descriptions>
        <el-form label-width="80px">
          <el-form-item label="原因">
            <el-input
              v-model="unbindForm.reason"
              type="textarea"
              :rows="3"
              maxlength="500"
              show-word-limit
              placeholder="选填，留空使用系统默认原因"
            />
          </el-form-item>
        </el-form>
      </div>
      <template #footer>
        <div class="expense-file-page__footer">
          <el-button @click="handleUnbindVisibleChange(false)">取 消</el-button>
          <el-button type="danger" :loading="unbindSubmitting" @click="submitUnbind">确认解绑</el-button>
        </div>
      </template>
    </el-dialog>

    <el-drawer
      :model-value="detailVisible"
      title="费用附件关联详情"
      size="620px"
      append-to-body
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading" class="expense-file-page__detail">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="关联ID">{{ detail.id || '—' }}</el-descriptions-item>
          <el-descriptions-item label="公司ID">{{ detail.companyId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="费用单ID">{{ detail.expenseId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="公共附件关系ID">
            {{ detail.fileRelationId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="附件分类">
            {{ expenseFileCategoryLabel(detail.fileCategory) }}（{{ detail.fileCategory || '—' }}）
          </el-descriptions-item>
          <el-descriptions-item label="关联状态">
            <el-tag :type="expenseFileStatusTagType(detail.relationStatus)" size="small">
              {{ expenseFileStatusLabel(detail.relationStatus) }}
            </el-tag>
            （{{ detail.relationStatus || '—' }}）
          </el-descriptions-item>
          <el-descriptions-item label="创建人">{{ detail.createdBy || '—' }}</el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
        </el-descriptions>
        <el-empty v-else-if="!detailLoading" description="暂无详情数据" />
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.expense-file-page__alert {
  margin-bottom: 12px;
}

.expense-file-page__filter {
  margin-bottom: 12px;
}

.expense-file-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.expense-file-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.expense-file-page__title {
  font-size: 15px;
  font-weight: 600;
}

.expense-file-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.expense-file-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.expense-file-page__form {
  padding: 0 12px;
}

.expense-file-page__form-alert {
  margin-bottom: 12px;
}

.expense-file-page__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.expense-file-page__action-info {
  margin-bottom: 12px;
}

.expense-file-page__action-alert {
  margin-bottom: 12px;
}

.expense-file-page__detail {
  padding: 0 12px;
}
</style>
