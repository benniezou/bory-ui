<script setup lang="ts" name="FmsCashFlow">
/**
 * 现金流量项目
 *
 * - 现金流量项目分经营/投资/筹资三类，方向为流入/流出
 * - 已被凭证明细引用的项目不允许删除（后端校验）
 */
import type { ErpFilterField, ErpListColumn, ErpListQueryParams } from '@/components/Erp/types/query-list'
import type { FmCashFlowItem, FmCashFlowItemQuery } from '@/types/api/fms/base'
import ErpQueryListPage from '@/components/Erp/ErpQueryListPage.vue'
import { addCashFlowItem, delCashFlowItem, listCashFlowItem, updateCashFlowItem } from '@/api/fms/base'

const { proxy } = getCurrentInstance()!

const CATEGORY_OPTIONS = [
  { label: '经营活动', value: 'OPERATING' },
  { label: '投资活动', value: 'INVESTING' },
  { label: '筹资活动', value: 'FINANCING' }
]

const DIRECTION_OPTIONS = [
  { label: '流入', value: 'INFLOW' },
  { label: '流出', value: 'OUTFLOW' }
]

const ENABLED_OPTIONS = [
  { label: '启用', value: 1 },
  { label: '停用', value: 0 }
]

const loading = ref(false)
const list = ref<FmCashFlowItem[]>([])
const total = ref(0)
const query = reactive<FmCashFlowItemQuery>({ pageNum: 1, pageSize: 20 })

const dialogVisible = ref(false)
const saving = ref(false)
const formRef = ref()
const form = reactive<Record<string, any>>({})
const isEdit = computed(() => Boolean(form.id))

const filterFields = computed<ErpFilterField[]>(() => [
  { prop: 'itemCode', label: '项目编码', type: 'text', primary: true, width: 160 },
  { prop: 'itemName', label: '项目名称', type: 'text', primary: true, width: 180 },
  { prop: 'cashFlowCategory', label: '类别', type: 'select', primary: true, options: CATEGORY_OPTIONS },
  { prop: 'direction', label: '方向', type: 'select', primary: true, width: 110, options: DIRECTION_OPTIONS },
  { prop: 'enabled', label: '状态', type: 'select', width: 110, options: ENABLED_OPTIONS }
])

const columns: ErpListColumn[] = [
  { prop: 'itemCode', label: '项目编码', width: 150 },
  { prop: 'itemName', label: '项目名称', minWidth: 200 },
  { prop: 'cashFlowCategory', label: '类别', width: 110, align: 'center' },
  { prop: 'direction', label: '方向', width: 90, align: 'center' },
  { prop: 'enabled', label: '状态', width: 90, align: 'center' },
  { prop: 'remark', label: '备注', minWidth: 160 }
]

function categoryLabel(value?: string): string {
  return CATEGORY_OPTIONS.find((item) => item.value === value)?.label ?? (value || '—')
}

function directionLabel(value?: string): string {
  return DIRECTION_OPTIONS.find((item) => item.value === value)?.label ?? (value || '—')
}

function getList(): void {
  loading.value = true
  listCashFlowItem(query)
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
  query.itemCode = (params.itemCode as string) || undefined
  query.itemName = (params.itemName as string) || undefined
  query.cashFlowCategory = (params.cashFlowCategory as string) || undefined
  query.direction = (params.direction as string) || undefined
  query.enabled = params.enabled === '' || params.enabled === undefined ? undefined : Number(params.enabled)
  getList()
}

function resetForm(): void {
  Object.keys(form).forEach((key) => delete form[key])
  form.enabled = 1
  form.cashFlowCategory = 'OPERATING'
  form.direction = 'INFLOW'
}

function handleAdd(): void {
  resetForm()
  dialogVisible.value = true
}

function handleEdit(row: FmCashFlowItem): void {
  resetForm()
  Object.assign(form, row)
  dialogVisible.value = true
}

function handleSubmit(): void {
  formRef.value?.validate().then(() => {
    saving.value = true
    const payload: FmCashFlowItem = {
      id: form.id,
      itemCode: form.itemCode,
      itemName: form.itemName,
      cashFlowCategory: form.cashFlowCategory,
      direction: form.direction,
      enabled: form.enabled,
      remark: form.remark,
      version: form.version
    }
    const request = isEdit.value ? updateCashFlowItem(payload) : addCashFlowItem(payload)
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

function handleDelete(row: FmCashFlowItem): void {
  proxy.$modal
    .confirm(`是否确认删除现金流量项目「${row.itemCode} ${row.itemName}」？已引用的项目不允许删除。`)
    .then(() => delCashFlowItem(row.id!))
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
      title="现金流量项目"
      storage-key="fms-cashflow-list"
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
        <el-button type="primary" plain icon="Plus" v-hasPermi="['fms:cashflow:add']" @click="handleAdd">新增</el-button>
      </template>

      <template #col-cashFlowCategory="{ row }">
        <el-tag size="small">{{ categoryLabel(row.cashFlowCategory) }}</el-tag>
      </template>

      <template #col-direction="{ row }">
        <el-tag size="small" :type="row.direction === 'INFLOW' ? 'success' : 'warning'">
          {{ directionLabel(row.direction) }}
        </el-tag>
      </template>

      <template #col-enabled="{ row }">
        <el-tag size="small" :type="row.enabled === 1 ? 'success' : 'info'">{{ row.enabled === 1 ? '启用' : '停用' }}</el-tag>
      </template>

      <template #row-actions="{ row }">
        <el-button link type="primary" icon="Edit" v-hasPermi="['fms:cashflow:edit']" @click="handleEdit(row)">编辑</el-button>
        <el-button link type="danger" icon="Delete" v-hasPermi="['fms:cashflow:remove']" @click="handleDelete(row)">删除</el-button>
      </template>
    </ErpQueryListPage>

    <el-dialog v-model="dialogVisible" :title="isEdit ? '编辑现金流量项目' : '新增现金流量项目'" width="520px" append-to-body destroy-on-close>
      <el-form ref="formRef" :model="form" label-width="96px">
        <el-form-item label="项目编码" prop="itemCode" :rules="[{ required: true, message: '请输入项目编码', trigger: 'blur' }]">
          <el-input v-model="form.itemCode" maxlength="40" placeholder="如 CF01" />
        </el-form-item>
        <el-form-item label="项目名称" prop="itemName" :rules="[{ required: true, message: '请输入项目名称', trigger: 'blur' }]">
          <el-input v-model="form.itemName" maxlength="100" placeholder="如 销售商品收到的现金" />
        </el-form-item>
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="类别" prop="cashFlowCategory" :rules="[{ required: true, message: '请选择类别', trigger: 'change' }]">
              <el-select v-model="form.cashFlowCategory" style="width: 100%">
                <el-option v-for="opt in CATEGORY_OPTIONS" :key="opt.value" :label="opt.label" :value="opt.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="方向" prop="direction" :rules="[{ required: true, message: '请选择方向', trigger: 'change' }]">
              <el-select v-model="form.direction" style="width: 100%">
                <el-option v-for="opt in DIRECTION_OPTIONS" :key="opt.value" :label="opt.label" :value="opt.value" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="状态">
          <el-radio-group v-model="form.enabled">
            <el-radio :value="1">启用</el-radio>
            <el-radio :value="0">停用</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="200" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSubmit">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>
