<script setup lang="ts" name="FmsPolicy">
/**
 * 核算政策
 *
 * - policyValue 为 JSON 文本，保存前在前端做格式校验（后端二次校验）
 * - 政策编码唯一
 */
import type { ErpFilterField, ErpListColumn, ErpListQueryParams } from '@/components/Erp/types/query-list'
import type { FmAccountingPolicy, FmAccountingPolicyQuery } from '@/types/api/fms/base'
import ErpQueryListPage from '@/components/Erp/ErpQueryListPage.vue'
import { addAccountingPolicy, delAccountingPolicy, listAccountingPolicy, updateAccountingPolicy } from '@/api/fms/base'
import { parseTime } from '@/utils/ruoyi'

const { proxy } = getCurrentInstance()!

const ENABLED_OPTIONS = [
  { label: '启用', value: 1 },
  { label: '停用', value: 0 }
]

const loading = ref(false)
const list = ref<FmAccountingPolicy[]>([])
const total = ref(0)
const query = reactive<FmAccountingPolicyQuery>({ pageNum: 1, pageSize: 20 })

const dialogVisible = ref(false)
const saving = ref(false)
const formRef = ref()
const form = reactive<Record<string, any>>({})
const isEdit = computed(() => Boolean(form.id))

const filterFields = computed<ErpFilterField[]>(() => [
  { prop: 'policyCode', label: '政策编码', type: 'text', primary: true, width: 160 },
  { prop: 'policyName', label: '政策名称', type: 'text', primary: true, width: 180 },
  { prop: 'enabled', label: '状态', type: 'select', primary: true, width: 110, options: ENABLED_OPTIONS }
])

const columns: ErpListColumn[] = [
  { prop: 'policyCode', label: '政策编码', width: 160 },
  { prop: 'policyName', label: '政策名称', minWidth: 200 },
  { prop: 'effectiveDate', label: '生效日期', type: 'date', width: 110 },
  { prop: 'enabled', label: '状态', width: 90, align: 'center' },
  { prop: 'policyValue', label: '政策内容', minWidth: 260 }
]

function getList(): void {
  loading.value = true
  listAccountingPolicy(query)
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
  query.policyCode = (params.policyCode as string) || undefined
  query.policyName = (params.policyName as string) || undefined
  query.enabled = params.enabled === '' || params.enabled === undefined ? undefined : Number(params.enabled)
  getList()
}

function resetForm(): void {
  Object.keys(form).forEach((key) => delete form[key])
  form.enabled = 1
  form.policyValue = '{}'
  form.effectiveDate = parseTime(new Date(), '{y}-{m}-{d}') as string
}

function handleAdd(): void {
  resetForm()
  dialogVisible.value = true
}

function handleEdit(row: FmAccountingPolicy): void {
  resetForm()
  Object.assign(form, row)
  dialogVisible.value = true
}

function validatePolicyValue(): boolean {
  const text = String(form.policyValue ?? '').trim()
  if (!text) return true
  try {
    JSON.parse(text)
    return true
  } catch {
    proxy.$modal.msgError('政策内容必须是合法 JSON')
    return false
  }
}

function handleSubmit(): void {
  formRef.value?.validate().then(() => {
    if (!validatePolicyValue()) return
    saving.value = true
    const payload: FmAccountingPolicy = {
      id: form.id,
      policyCode: form.policyCode,
      policyName: form.policyName,
      policyValue: String(form.policyValue ?? '').trim() || undefined,
      effectiveDate: form.effectiveDate || undefined,
      enabled: form.enabled,
      remark: form.remark,
      version: form.version
    }
    const request = isEdit.value ? updateAccountingPolicy(payload) : addAccountingPolicy(payload)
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

function handleDelete(row: FmAccountingPolicy): void {
  proxy.$modal
    .confirm(`是否确认删除核算政策「${row.policyCode} ${row.policyName}」？`)
    .then(() => delAccountingPolicy(row.id!))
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
      title="核算政策"
      storage-key="fms-policy-list"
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
        <el-button type="primary" plain icon="Plus" v-hasPermi="['fms:policy:add']" @click="handleAdd">新增</el-button>
      </template>

      <template #col-enabled="{ row }">
        <el-tag size="small" :type="row.enabled === 1 ? 'success' : 'info'">{{ row.enabled === 1 ? '启用' : '停用' }}</el-tag>
      </template>

      <template #col-policyValue="{ row }">
        <span class="policy-value">{{ row.policyValue }}</span>
      </template>

      <template #row-actions="{ row }">
        <el-button link type="primary" icon="Edit" v-hasPermi="['fms:policy:edit']" @click="handleEdit(row)">编辑</el-button>
        <el-button link type="danger" icon="Delete" v-hasPermi="['fms:policy:remove']" @click="handleDelete(row)">删除</el-button>
      </template>
    </ErpQueryListPage>

    <el-dialog v-model="dialogVisible" :title="isEdit ? '编辑核算政策' : '新增核算政策'" width="600px" append-to-body destroy-on-close>
      <el-form ref="formRef" :model="form" label-width="96px">
        <el-form-item label="政策编码" prop="policyCode" :rules="[{ required: true, message: '请输入政策编码', trigger: 'blur' }]">
          <el-input v-model="form.policyCode" maxlength="40" placeholder="如 DEPR_METHOD" />
        </el-form-item>
        <el-form-item label="政策名称" prop="policyName" :rules="[{ required: true, message: '请输入政策名称', trigger: 'blur' }]">
          <el-input v-model="form.policyName" maxlength="100" placeholder="如 折旧方法" />
        </el-form-item>
        <el-form-item label="生效日期" prop="effectiveDate" :rules="[{ required: true, message: '请选择生效日期', trigger: 'change' }]">
          <el-date-picker v-model="form.effectiveDate" type="date" value-format="YYYY-MM-DD" placeholder="生效日期" style="width: 100%" />
        </el-form-item>
        <el-form-item label="状态">
          <el-radio-group v-model="form.enabled">
            <el-radio :value="1">启用</el-radio>
            <el-radio :value="0">停用</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="政策内容">
          <el-input v-model="form.policyValue" type="textarea" :rows="5" placeholder='JSON 文本，如 {"method":"STRAIGHT_LINE"}' />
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

<style scoped lang="scss">
.policy-value {
  display: inline-block;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--erp-text-3);
  font-family: var(--erp-font-mono, monospace);
  font-size: 12px;
}
</style>
