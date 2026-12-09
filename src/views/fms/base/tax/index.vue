<script setup lang="ts" name="FmsTaxCode">
/**
 * 税码档案
 *
 * - 列表/筛选/分页由 ErpQueryListPage 承载
 * - 税率按百分比录入（0-100），保存时换算为小数（0.13 = 13%）
 * - 同一税码 + 生效日期唯一（后端校验）
 */
import type { ErpFilterField, ErpListColumn, ErpListQueryParams } from '@/components/Erp/types/query-list'
import type { FmTaxCode, FmTaxCodeQuery } from '@/types/api/fms/base'
import ErpQueryListPage from '@/components/Erp/ErpQueryListPage.vue'
import { addTaxCode, delTaxCode, listTaxCode, updateTaxCode } from '@/api/fms/base'
import { parseTime } from '@/utils/ruoyi'

const { proxy } = getCurrentInstance()!

const TAX_CATEGORY_OPTIONS = [
  { label: '进项税', value: 'INPUT' },
  { label: '销项税', value: 'OUTPUT' }
]

const ENABLED_OPTIONS = [
  { label: '启用', value: 1 },
  { label: '停用', value: 0 }
]

const loading = ref(false)
const list = ref<FmTaxCode[]>([])
const total = ref(0)
const query = reactive<FmTaxCodeQuery>({ pageNum: 1, pageSize: 20 })

const dialogVisible = ref(false)
const saving = ref(false)
const formRef = ref()
const form = reactive<Record<string, any>>({})

const isEdit = computed(() => Boolean(form.id))

const filterFields = computed<ErpFilterField[]>(() => [
  { prop: 'taxCode', label: '税码', type: 'text', primary: true, width: 160 },
  { prop: 'taxName', label: '税码名称', type: 'text', primary: true, width: 180 },
  { prop: 'taxCategory', label: '税种', type: 'select', primary: true, options: TAX_CATEGORY_OPTIONS },
  { prop: 'enabled', label: '状态', type: 'select', primary: true, width: 110, options: ENABLED_OPTIONS }
])

const columns: ErpListColumn[] = [
  { prop: 'taxCode', label: '税码', width: 140 },
  { prop: 'taxName', label: '税码名称', minWidth: 180 },
  { prop: 'taxCategory', label: '税种', width: 100, align: 'center' },
  { prop: 'taxRate', label: '税率', width: 100, align: 'right' },
  { prop: 'effectiveDate', label: '生效日期', type: 'date', width: 110 },
  { prop: 'expiryDate', label: '失效日期', type: 'date', width: 110 },
  { prop: 'enabled', label: '状态', width: 90, align: 'center' },
  { prop: 'remark', label: '备注', minWidth: 160 }
]

function taxCategoryLabel(value?: string): string {
  return TAX_CATEGORY_OPTIONS.find((item) => item.value === value)?.label ?? (value || '—')
}

function formatRate(rate?: number): string {
  if (rate === undefined || rate === null) return '—'
  return `${(Number(rate) * 100).toFixed(2)}%`
}

function getList(): void {
  loading.value = true
  listTaxCode(query)
    .then((res) => {
      list.value = res.rows
      total.value = res.total
    })
    .finally(() => {
      loading.value = false
    })
}

function handleQueryChange(params: ErpListQueryParams): void {
  query.pageNum = Number(params.pageNum ?? 1)
  query.pageSize = Number(params.pageSize ?? 20)
  query.taxCode = (params.taxCode as string) || undefined
  query.taxName = (params.taxName as string) || undefined
  query.taxCategory = (params.taxCategory as string) || undefined
  query.enabled = params.enabled === '' || params.enabled === undefined ? undefined : Number(params.enabled)
  getList()
}

function resetForm(): void {
  Object.keys(form).forEach((key) => delete form[key])
  form.enabled = 1
  form.taxCategory = 'OUTPUT'
  form.taxRatePercent = 0
  form.effectiveDate = parseTime(new Date(), '{y}-{m}-{d}') as string
}

function handleAdd(): void {
  resetForm()
  dialogVisible.value = true
}

function handleEdit(row: FmTaxCode): void {
  resetForm()
  Object.assign(form, row)
  taxRatePercent: row.taxRate === undefined || row.taxRate === null ? undefined : Number(row.taxRate) * 100
  dialogVisible.value = true
}

function handleSubmit(): void {
  formRef.value?.validate().then(() => {
    saving.value = true
    const payload: FmTaxCode = {
      id: form.id,
      taxCode: form.taxCode,
      taxName: form.taxName,
      taxCategory: form.taxCategory,
      taxRate: form.taxRatePercent === undefined || form.taxRatePercent === null
        ? undefined
        : Math.round(form.taxRatePercent * 100) / 10000,
      effectiveDate: form.effectiveDate || undefined,
      expiryDate: form.expiryDate || undefined,
      enabled: form.enabled,
      remark: form.remark,
      version: form.version
    }
    const request = isEdit.value ? updateTaxCode(payload) : addTaxCode(payload)
    request
      .then(() => {
        proxy.$modal.msgSuccess(isEdit.value ? '修改成功' : '新增成功')
        dialogVisible.value = false
        getList()
      })
      .finally(() => {
        saving.value = false
      })
  }).catch(() => {})
}

function handleDelete(row: FmTaxCode): void {
  proxy.$modal
    .confirm(`是否确认删除税码「${row.taxCode} ${row.taxName}」？`)
    .then(() => delTaxCode(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('删除成功')
      getList()
    })
    .catch(() => {})
}

getList()
</script>

<template>
  <div class="app-container">
    <ErpQueryListPage
      title="税码档案"
      storage-key="fms-tax-list"
      :filter-fields="filterFields"
      :columns="columns"
      :rows="list"
      :total-count="total"
      :loading="loading"
      :show-selection="false"
      :show-action-column="true"
      :action-column-width="140"
      :show-summary="false"
      :open-drawer-on-doc-click="false"
      @query-change="handleQueryChange"
    >
      <template #toolbar-right>
        <el-button type="primary" plain icon="Plus" v-hasPermi="['fms:tax:add']" @click="handleAdd">新增</el-button>
      </template>

      <template #col-taxCategory="{ row }">
        <el-tag size="small" :type="row.taxCategory === 'INPUT' ? 'success' : 'warning'">
          {{ taxCategoryLabel(row.taxCategory) }}
        </el-tag>
      </template>

      <template #col-taxRate="{ row }">
        <span class="tabular-nums">{{ formatRate(row.taxRate) }}</span>
      </template>

      <template #col-enabled="{ row }">
        <el-tag size="small" :type="row.enabled === 1 ? 'success' : 'info'">
          {{ row.enabled === 1 ? '启用' : '停用' }}
        </el-tag>
      </template>

      <template #row-actions="{ row }">
        <el-button link type="primary" icon="Edit" v-hasPermi="['fms:tax:edit']" @click="handleEdit(row)">编辑</el-button>
        <el-button link type="danger" icon="Delete" v-hasPermi="['fms:tax:remove']" @click="handleDelete(row)">删除</el-button>
      </template>
    </ErpQueryListPage>

    <el-dialog v-model="dialogVisible" :title="isEdit ? '编辑税码' : '新增税码'" width="560px" append-to-body destroy-on-close>
      <el-form ref="formRef" :model="form" label-width="96px">
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="税码" prop="taxCode" :rules="[{ required: true, message: '请输入税码', trigger: 'blur' }]">
              <el-input v-model="form.taxCode" maxlength="30" placeholder="如 VAT13" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="税码名称" prop="taxName" :rules="[{ required: true, message: '请输入税码名称', trigger: 'blur' }]">
              <el-input v-model="form.taxName" maxlength="60" placeholder="如 增值税13%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="税种" prop="taxCategory" :rules="[{ required: true, message: '请选择税种', trigger: 'change' }]">
              <el-select v-model="form.taxCategory" style="width: 100%">
                <el-option v-for="opt in TAX_CATEGORY_OPTIONS" :key="opt.value" :label="opt.label" :value="opt.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="税率(%)" prop="taxRatePercent" :rules="[{ required: true, message: '请输入税率', trigger: 'blur' }]">
              <el-input-number v-model="form.taxRatePercent" :min="0" :max="100" :precision="2" :step="1" style="width: 100%" controls-position="right" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="生效日期" prop="effectiveDate" :rules="[{ required: true, message: '请选择生效日期', trigger: 'change' }]">
              <el-date-picker v-model="form.effectiveDate" type="date" value-format="YYYY-MM-DD" placeholder="生效日期" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="失效日期">
              <el-date-picker v-model="form.expiryDate" type="date" value-format="YYYY-MM-DD" placeholder="失效日期" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="状态">
              <el-radio-group v-model="form.enabled">
                <el-radio :value="1">启用</el-radio>
                <el-radio :value="0">停用</el-radio>
              </el-radio-group>
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="备注">
              <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="200" />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSubmit">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>
