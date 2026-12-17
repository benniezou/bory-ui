<script setup name="GadCanteenDishCategory" lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  changeDishCategoryStatus,
  createDishCategory,
  getDishCategory,
  listDishCategories,
  updateDishCategory
} from '@/api/gad/canteen/dish-category'
import {
  DISH_CATEGORY_STATUS_OPTIONS,
  dishCategoryStatusLabel,
  dishCategoryStatusTagType,
  type DishCategoryVO
} from '@/types/gad/canteen/dish-category'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-07.4 菜品分类（菜单组件 gad/canteen/base/dish-category/index）。
 *
 * - 覆盖列表/详情/新增/修改/状态变更全部端点；
 * - 分类编码不可变；上级分类不能选择自身或下级，存在下级时不能调整上级；
 * - 分类路径由服务端生成；状态 ACTIVE↔INACTIVE。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:canteen:dish-category:list',
  query: 'gad:canteen:dish-category:query',
  add: 'gad:canteen:dish-category:add',
  edit: 'gad:canteen:dish-category:edit',
  status: 'gad:canteen:dish-category:status'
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

// ---------------------------------------------------------------- 分类选项

const categoryOptions = ref<DishCategoryVO[]>([])
const categoryLoading = ref(false)

async function loadCategoryOptions(): Promise<void> {
  if (companyKey.value === '') return
  categoryLoading.value = true
  try {
    const result = await listDishCategories({
      companyId: companyKey.value,
      pageNum: 1,
      pageSize: 200
    })
    categoryOptions.value = result.rows
  } catch {
    categoryOptions.value = []
  } finally {
    categoryLoading.value = false
  }
}

function categoryLabel(id?: string | null): string {
  if (!id) return '—'
  const matched = categoryOptions.value.find((item: DishCategoryVO) => item.id === id)
  return matched ? `${matched.categoryName}（${matched.categoryCode}）` : id
}

function collectDescendantIds(rootId: string): Set<string> {
  const excluded = new Set<string>()
  if (rootId === '') return excluded
  excluded.add(rootId)
  let changed = true
  while (changed) {
    changed = false
    for (const item of categoryOptions.value) {
      if (item.parentId && excluded.has(item.parentId) && !excluded.has(item.id)) {
        excluded.add(item.id)
        changed = true
      }
    }
  }
  return excluded
}

const excludedParentIds = computed<Set<string>>(() => {
  if (!isEdit.value) return new Set<string>()
  return collectDescendantIds(currentId.value)
})

const parentSelectOptions = computed(() =>
  categoryOptions.value.filter((item: DishCategoryVO) => !excludedParentIds.value.has(item.id))
)

const editingHasChildren = computed<boolean>(() => {
  if (!isEdit.value || currentId.value === '') return false
  return categoryOptions.value.some((item: DishCategoryVO) => item.parentId === currentId.value)
})

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<DishCategoryVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  parentId: '',
  status: '',
  keyword: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const seq = ++listRequestSeq
  loading.value = true
  try {
    const result = await listDishCategories({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      parentId: query.parentId || undefined,
      status: query.status || undefined,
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
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.parentId = ''
  query.status = ''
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

// ---------------------------------------------------------------- 新增 / 编辑

interface DishCategoryFormModel {
  categoryCode: string
  categoryName: string
  parentId: string
  sortOrder: number | undefined
  status: string
  remark: string
  changeReason: string
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const formLoading = ref(false)
const formSubmitting = ref(false)
const currentId = ref('')
const editingPath = ref('')
const originalStatus = ref('')
const originalParentId = ref('')
const formRef = ref<FormInstance>()
let formRequestSeq = 0

const form = reactive<DishCategoryFormModel>({
  categoryCode: '',
  categoryName: '',
  parentId: '',
  sortOrder: undefined,
  status: 'ACTIVE',
  remark: '',
  changeReason: ''
})

const isEdit = computed(() => formMode.value === 'edit')
const formTitle = computed(() => (isEdit.value ? '编辑菜品分类' : '新增菜品分类'))
const parentDisabled = computed(() => isEdit.value && editingHasChildren.value)

const rules: FormRules = {
  categoryCode: [
    { required: true, message: '请输入分类编码', trigger: 'blur' },
    { max: 64, message: '分类编码不能超过 64 个字符', trigger: 'blur' }
  ],
  categoryName: [
    { required: true, message: '请输入分类名称', trigger: 'blur' },
    { max: 128, message: '分类名称不能超过 128 个字符', trigger: 'blur' }
  ],
  remark: [{ max: 500, message: '备注不能超过 500 个字符', trigger: 'blur' }],
  changeReason: [{ max: 1000, message: '变更原因不能超过 1000 个字符', trigger: 'blur' }]
}

function resetForm(): void {
  Object.assign(form, {
    categoryCode: '',
    categoryName: '',
    parentId: '',
    sortOrder: undefined,
    status: 'ACTIVE',
    remark: '',
    changeReason: ''
  })
  editingPath.value = ''
  originalStatus.value = ''
  originalParentId.value = ''
}

async function openCreate(): Promise<void> {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增菜品分类权限')
    return
  }
  formMode.value = 'create'
  currentId.value = ''
  resetForm()
  form.parentId = query.parentId
  formVisible.value = true
  formRequestSeq += 1
  formLoading.value = false
  await loadCategoryOptions()
  await Promise.resolve()
  formRef.value?.clearValidate()
}

async function openEdit(row: DishCategoryVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑菜品分类权限')
    return
  }
  formMode.value = 'edit'
  currentId.value = row.id
  resetForm()
  formVisible.value = true
  const seq = ++formRequestSeq
  formLoading.value = true
  try {
    const [detail] = await Promise.all([
      getDishCategory(row.id, companyKey.value),
      loadCategoryOptions()
    ])
    if (seq !== formRequestSeq) return
    Object.assign(form, {
      categoryCode: detail.categoryCode ?? '',
      categoryName: detail.categoryName ?? '',
      parentId: detail.parentId ?? '',
      sortOrder: detail.sortOrder === null || detail.sortOrder === undefined ? undefined : Number(detail.sortOrder),
      status: detail.status ?? '',
      remark: detail.remark ?? '',
      changeReason: ''
    })
    editingPath.value = detail.categoryPath ?? ''
    originalStatus.value = detail.status ?? ''
    originalParentId.value = detail.parentId ?? ''
    if (detail.parentId) {
      const directChildren = categoryOptions.value.some((item: DishCategoryVO) => item.parentId === row.id)
      if (directChildren) {
        ElMessage.warning('该分类存在下级分类，上级分类不允许调整')
      }
    }
    await Promise.resolve()
    formRef.value?.clearValidate()
  } catch (error) {
    if (seq !== formRequestSeq) return
    ElMessage.error(errorMessage(error))
    formVisible.value = false
  } finally {
    if (seq === formRequestSeq) formLoading.value = false
  }
}

function handleFormClosed(): void {
  formRequestSeq += 1
  formLoading.value = false
  formSubmitting.value = false
}

async function submitForm(): Promise<void> {
  if (formSubmitting.value) return
  const instance = formRef.value
  if (instance) {
    try {
      await instance.validate()
    } catch {
      return
    }
  }
  const categoryCode = form.categoryCode.trim()
  const categoryName = form.categoryName.trim()
  if (categoryCode === '' || categoryName === '') {
    ElMessage.warning('分类编码与分类名称不能为空')
    return
  }
  if (form.sortOrder !== undefined && form.sortOrder !== null) {
    if (!Number.isInteger(form.sortOrder) || form.sortOrder < 0) {
      ElMessage.warning('排序号必须为非负整数')
      return
    }
  }
  const parentId = form.parentId.trim()
  if (isEdit.value) {
    if (parentId === currentId.value) {
      ElMessage.warning('上级分类不能选择自身')
      return
    }
    if (parentId !== '' && excludedParentIds.value.has(parentId)) {
      ElMessage.warning('上级分类不能选择当前分类的下级')
      return
    }
    if (parentDisabled.value && parentId !== originalParentId.value) {
      ElMessage.warning('存在下级分类时不允许调整上级分类')
      return
    }
  }
  formSubmitting.value = true
  try {
    const payload = {
      companyId: companyKey.value,
      categoryCode,
      categoryName,
      parentId: parentId === '' ? null : parentId,
      sortOrder: form.sortOrder ?? null,
      status: isEdit.value ? originalStatus.value : form.status,
      remark: form.remark,
      changeReason: form.changeReason
    }
    if (isEdit.value) {
      await updateDishCategory(currentId.value, payload)
      ElMessage.success('菜品分类已更新')
    } else {
      await createDishCategory(payload)
      ElMessage.success('菜品分类已创建')
    }
    formVisible.value = false
    await Promise.all([getList(), loadCategoryOptions()])
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<DishCategoryVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: DishCategoryVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看菜品分类详情的权限')
    return
  }
  detailId.value = row.id
  detail.value = null
  detailVisible.value = true
  const seq = ++detailRequestSeq
  detailLoading.value = true
  try {
    const result = await getDishCategory(row.id, companyKey.value)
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

function handleDetailClosed(): void {
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
}

// ---------------------------------------------------------------- 状态变更

const statusVisible = ref(false)
const statusSubmitting = ref(false)
const statusRow = ref<DishCategoryVO | null>(null)
const statusTarget = ref('')
const statusReason = ref('')

function openStatus(row: DishCategoryVO): void {
  if (!hasPermission(PERM.status)) {
    ElMessage.warning('当前用户没有变更菜品分类状态的权限')
    return
  }
  statusRow.value = row
  statusTarget.value = row.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'
  statusReason.value = ''
  statusVisible.value = true
}

function handleStatusClosed(): void {
  statusSubmitting.value = false
  statusRow.value = null
  statusTarget.value = ''
  statusReason.value = ''
}

async function submitStatus(): Promise<void> {
  if (statusSubmitting.value) return
  const row = statusRow.value
  if (row === null) return
  if (statusTarget.value === '') {
    ElMessage.warning('请选择目标状态')
    return
  }
  if (statusReason.value.trim().length > 1000) {
    ElMessage.warning('变更原因不能超过 1000 个字符')
    return
  }
  statusSubmitting.value = true
  try {
    await changeDishCategoryStatus(row.id, companyKey.value, statusTarget.value, statusReason.value.trim() || undefined)
    ElMessage.success(`菜品分类状态已变更为${dishCategoryStatusLabel(statusTarget.value)}`)
    statusVisible.value = false
    await getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    statusSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 公司切换 / 初始化

async function initialize(): Promise<void> {
  await Promise.all([loadCategoryOptions(), getList()])
}

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  listRequestSeq += 1
  loading.value = false
  formVisible.value = false
  detailVisible.value = false
  statusVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
  formRequestSeq += 1
  formLoading.value = false
  rows.value = []
  total.value = 0
  categoryOptions.value = []
  query.pageNum = 1
  query.parentId = ''
  query.status = ''
  query.keyword = ''
  if (value !== '') {
    void initialize()
  }
})

onMounted(() => {
  if (companyKey.value !== '') {
    void initialize()
  }
})
</script>

<template>
  <div class="dish-category-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="info"
      :closable="false"
      show-icon
      class="dish-category-page__alert"
      title="当前未解析到公司上下文：菜品分类必须按公司隔离维护，请先选择公司。"
    />

    <template v-else>
      <el-card shadow="never" class="dish-category-page__filter">
        <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
          <el-form-item label="上级分类">
            <el-select v-model="query.parentId" clearable filterable placeholder="全部" style="width: 190px">
              <el-option v-for="item in categoryOptions" :key="item.id" :label="`${item.categoryName}（${item.categoryCode}）`" :value="item.id" />
            </el-select>
          </el-form-item>
          <el-form-item label="状态">
            <el-select v-model="query.status" clearable placeholder="全部" style="width: 120px">
              <el-option v-for="item in DISH_CATEGORY_STATUS_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="关键字">
            <el-input v-model="query.keyword" clearable maxlength="128" placeholder="编码/名称" style="width: 180px" @keyup.enter="handleQuery" />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" :loading="loading" @click="handleQuery">查询</el-button>
            <el-button @click="resetQuery">重置</el-button>
          </el-form-item>
        </el-form>
      </el-card>

      <el-card shadow="never">
        <template #header>
          <div class="dish-category-page__toolbar">
            <span class="dish-category-page__title">菜品分类</span>
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">新增分类</el-button>
          </div>
        </template>

        <el-table v-loading="loading" :data="rows" border stripe row-key="id" empty-text="暂无菜品分类数据">
          <el-table-column label="分类编码" prop="categoryCode" min-width="120" show-overflow-tooltip />
          <el-table-column label="分类名称" prop="categoryName" min-width="140" show-overflow-tooltip />
          <el-table-column label="上级分类" min-width="160" show-overflow-tooltip>
            <template #default="{ row }">{{ categoryLabel(row.parentId) }}</template>
          </el-table-column>
          <el-table-column label="分类路径" prop="categoryPath" min-width="200" show-overflow-tooltip />
          <el-table-column label="排序号" width="85" align="right">
            <template #default="{ row }">{{ row.sortOrder ?? '—' }}</template>
          </el-table-column>
          <el-table-column label="状态" width="85" align="center">
            <template #default="{ row }">
              <el-tag :type="dishCategoryStatusTagType(row.status)" size="small">{{ dishCategoryStatusLabel(row.status) }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="备注" prop="remark" min-width="160" show-overflow-tooltip />
          <el-table-column label="创建时间" width="165">
            <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="230" fixed="right">
            <template #default="{ row }">
              <el-button v-if="hasPermission(PERM.query)" link type="primary" size="small" @click="openDetail(row)">详情</el-button>
              <el-button v-if="hasPermission(PERM.edit)" link type="primary" size="small" @click="openEdit(row)">编辑</el-button>
              <el-button v-if="hasPermission(PERM.status)" link type="primary" size="small" @click="openStatus(row)">状态变更</el-button>
            </template>
          </el-table-column>
        </el-table>

        <el-pagination
          class="dish-category-page__pagination"
          :current-page="query.pageNum"
          :page-size="query.pageSize"
          :total="total"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next, jumper"
          @size-change="handleSizeChange"
          @current-change="handlePageChange"
        />
      </el-card>
    </template>

    <el-drawer v-model="formVisible" :title="formTitle" size="640px" append-to-body :close-on-click-modal="false" @closed="handleFormClosed">
      <div v-loading="formLoading">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="dish-category-page__form-alert"
          title="分类编码创建后不可修改；上级分类不能选择自身或下级，存在下级分类时不允许调整上级；分类路径由服务端自动生成。"
        />
        <el-form ref="formRef" :model="form" :rules="rules" label-width="110px">
          <el-form-item label="分类编码" prop="categoryCode">
            <el-input v-model="form.categoryCode" :disabled="isEdit" maxlength="64" placeholder="如 HOT_DISH" />
          </el-form-item>
          <el-form-item label="分类名称" prop="categoryName">
            <el-input v-model="form.categoryName" maxlength="128" placeholder="请输入分类名称" />
          </el-form-item>
          <el-form-item label="上级分类">
            <el-select v-model="form.parentId" clearable filterable :disabled="parentDisabled" :loading="categoryLoading" placeholder="不选则为顶级分类" style="width: 100%">
              <el-option v-for="item in parentSelectOptions" :key="item.id" :label="`${item.categoryName}（${item.categoryCode}）`" :value="item.id" />
            </el-select>
            <p v-if="parentDisabled" class="dish-category-page__hint">该分类存在下级分类，上级分类不允许调整。</p>
            <p v-else-if="isEdit" class="dish-category-page__hint">上级分类不能选择自身或当前分类的下级。</p>
          </el-form-item>
          <el-form-item v-if="isEdit && editingPath !== ''" label="分类路径">
            <el-input :model-value="editingPath" disabled />
          </el-form-item>
          <el-form-item label="排序号">
            <el-input-number v-model="form.sortOrder" :min="0" :precision="0" controls-position="right" style="width: 200px" />
            <p class="dish-category-page__hint">非负整数，缺省 0。</p>
          </el-form-item>
          <el-form-item v-if="!isEdit" label="初始状态">
            <el-select v-model="form.status" style="width: 220px">
              <el-option v-for="item in DISH_CATEGORY_STATUS_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item v-else label="当前状态">
            <el-tag :type="dishCategoryStatusTagType(originalStatus)" size="small">{{ dishCategoryStatusLabel(originalStatus) }}</el-tag>
            <p class="dish-category-page__hint">状态请通过「状态变更」维护。</p>
          </el-form-item>
          <el-form-item label="备注" prop="remark">
            <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="500" show-word-limit placeholder="选填" />
          </el-form-item>
          <el-form-item label="变更原因" prop="changeReason">
            <el-input v-model="form.changeReason" type="textarea" :rows="2" maxlength="1000" show-word-limit placeholder="选填" />
          </el-form-item>
        </el-form>
      </div>
      <template #footer>
        <el-button @click="formVisible = false">取消</el-button>
        <el-button type="primary" :loading="formSubmitting" :disabled="formLoading" @click="submitForm">保存</el-button>
      </template>
    </el-drawer>

    <el-drawer v-model="detailVisible" title="菜品分类详情" size="600px" append-to-body @closed="handleDetailClosed">
      <div v-loading="detailLoading">
        <el-descriptions v-if="detail !== null" :column="2" border size="small">
          <el-descriptions-item label="分类编码">{{ detail.categoryCode }}</el-descriptions-item>
          <el-descriptions-item label="分类名称">{{ detail.categoryName }}</el-descriptions-item>
          <el-descriptions-item label="上级分类">{{ categoryLabel(detail.parentId) }}</el-descriptions-item>
          <el-descriptions-item label="排序号">{{ detail.sortOrder ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="分类路径" :span="2">{{ detail.categoryPath || '—' }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="dishCategoryStatusTagType(detail.status)" size="small">{{ dishCategoryStatusLabel(detail.status) }}</el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
          <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
          <el-descriptions-item label="备注" :span="2">{{ detail.remark || '—' }}</el-descriptions-item>
        </el-descriptions>
        <el-empty v-else description="暂无详情数据" />
      </div>
    </el-drawer>

    <el-dialog v-model="statusVisible" title="菜品分类状态变更" width="460px" append-to-body :close-on-click-modal="false" @closed="handleStatusClosed">
      <el-form label-width="100px">
        <el-form-item label="分类">
          <span>{{ statusRow?.categoryName || statusRow?.categoryCode || '—' }}</span>
        </el-form-item>
        <el-form-item label="当前状态">
          <el-tag :type="dishCategoryStatusTagType(statusRow?.status)" size="small">{{ dishCategoryStatusLabel(statusRow?.status) }}</el-tag>
        </el-form-item>
        <el-form-item label="目标状态" required>
          <el-select v-model="statusTarget" style="width: 100%">
            <el-option v-for="item in DISH_CATEGORY_STATUS_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="变更原因">
          <el-input v-model="statusReason" type="textarea" :rows="3" maxlength="1000" show-word-limit placeholder="选填，默认“状态变更”" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="statusVisible = false">取消</el-button>
        <el-button type="primary" :loading="statusSubmitting" @click="submitStatus">确认变更</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
.dish-category-page__alert {
  margin-bottom: 12px;
}

.dish-category-page__filter {
  margin-bottom: 12px;
}

.dish-category-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.dish-category-page__title {
  font-size: 15px;
  font-weight: 600;
}

.dish-category-page__pagination {
  margin-top: 16px;
  justify-content: flex-end;
}

.dish-category-page__hint {
  margin: 4px 0 0;
  width: 100%;
  color: #909399;
  font-size: 12px;
  line-height: 1.4;
}

.dish-category-page__form-alert {
  margin-bottom: 16px;
}
</style>
