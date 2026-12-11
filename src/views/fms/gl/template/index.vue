<script setup lang="ts" name="FmsVoucherTemplate">
/**
 * 凭证模板（业务单据 → 会计凭证的映射规则）
 *
 * - 模板头：编码/名称/来源系统/来源单据类型；分录规则：方向、科目、取数表达式、摘要模板
 * - 规则行号按顺序重排；科目必须是末级科目（后端校验）
 * - 保存为整表替换：修改时后端先删旧规则再写新规则
 */
import type { ErpFilterField, ErpListColumn, ErpListQueryParams } from '@/components/Erp/types/query-list'
import type { FmGlSubject, FmGlVoucherTemplate, FmGlVoucherTemplateQuery, VoucherRulePayload } from '@/types/api/fms/gl'
import ErpQueryListPage from '@/components/Erp/ErpQueryListPage.vue'
import { subjectTree } from '@/api/fms/gl'
import { addTemplate, delTemplate, getTemplate, listTemplate, updateTemplate } from '@/api/fms/template'

const { proxy } = getCurrentInstance()!

const ENABLED_OPTIONS = [
  { label: '启用', value: 1 },
  { label: '停用', value: 0 }
]

const DIRECTION_OPTIONS = [
  { label: '借', value: 'DEBIT' },
  { label: '贷', value: 'CREDIT' }
]

interface RuleRow extends VoucherRulePayload {
  key: string
}

const loading = ref(false)
const list = ref<FmGlVoucherTemplate[]>([])
const total = ref(0)
const query = reactive<FmGlVoucherTemplateQuery>({ pageNum: 1, pageSize: 20 })
const subjects = ref<FmGlSubject[]>([])
let rowSeed = 0

const dialogVisible = ref(false)
const saving = ref(false)
const formRef = ref()
const form = reactive<Record<string, any>>({})
const rules = ref<RuleRow[]>([])
const isEdit = computed(() => Boolean(form.id))

const subjectOptions = computed(() =>
  subjects.value.map((subject: FmGlSubject) => ({
    label: `${subject.subjectCode} ${subject.subjectName}`,
    value: String(subject.id)
  }))
)

const filterFields = computed<ErpFilterField[]>(() => [
  { prop: 'templateCode', label: '模板编码', type: 'text', primary: true, width: 160 },
  { prop: 'templateName', label: '模板名称', type: 'text', primary: true, width: 180 },
  { prop: 'sourceSystem', label: '来源系统', type: 'text', width: 140 },
  { prop: 'sourceType', label: '来源单据类型', type: 'text', width: 150 },
  { prop: 'enabled', label: '状态', type: 'select', width: 110, options: ENABLED_OPTIONS }
])

const columns: ErpListColumn[] = [
  { prop: 'templateCode', label: '模板编码', width: 170 },
  { prop: 'templateName', label: '模板名称', minWidth: 220 },
  { prop: 'sourceSystem', label: '来源系统', width: 130 },
  { prop: 'sourceType', label: '来源单据类型', width: 150 },
  { prop: 'enabled', label: '状态', width: 90, align: 'center' },
  { prop: 'remark', label: '备注', minWidth: 180 }
]

function getList(): void {
  loading.value = true
  listTemplate(query)
    .then((res) => {
      list.value = res.rows
      total.value = res.total
    })
    .finally(() => {
      loading.value = false
    })
}

function loadSubjects(): void {
  subjectTree(true)
    .then((res) => {
      const collector: FmGlSubject[] = []
      const walk = (nodes: FmGlSubject[]): void => {
        for (const node of nodes) {
          if (node.isLeaf === 1 && node.enabled === 1) collector.push(node)
          if (node.children?.length) walk(node.children)
        }
      }
      walk(res.data ?? [])
      subjects.value = collector
    })
    .catch(() => {})
}

function handleQueryChange(params: ErpListQueryParams): void {
  query.pageNum = Number(params.pageNum ?? 1)
  query.pageSize = Number(params.pageSize ?? 20)
  query.templateCode = (params.templateCode as string) || undefined
  query.templateName = (params.templateName as string) || undefined
  query.sourceSystem = (params.sourceSystem as string) || undefined
  query.sourceType = (params.sourceType as string) || undefined
  query.enabled = params.enabled === '' || params.enabled === undefined ? undefined : Number(params.enabled)
  getList()
}

function createRuleRow(): RuleRow {
  rowSeed += 1
  return { key: `rule_${Date.now().toString(36)}_${rowSeed}`, direction: 'DEBIT', amountExpression: '' }
}

function resetForm(): void {
  Object.keys(form).forEach((key) => delete form[key])
  form.enabled = 1
  rules.value = [createRuleRow(), createRuleRow()]
}

function handleAdd(): void {
  resetForm()
  dialogVisible.value = true
}

function handleEdit(row: FmGlVoucherTemplate): void {
  resetForm()
  getTemplate(row.id!)
    .then((res) => {
      const template = res.data
      Object.assign(form, {
        id: template?.id,
        version: template?.version,
        templateCode: template?.templateCode,
        templateName: template?.templateName,
        sourceSystem: template?.sourceSystem,
        sourceType: template?.sourceType,
        enabled: template?.enabled ?? 1,
        remark: template?.remark
      })
      rules.value = (template?.rules ?? []).map((rule) => {
        rowSeed += 1
        return {
          key: `rule_${Date.now().toString(36)}_${rowSeed}`,
          subjectId: rule.subjectId ? String(rule.subjectId) : undefined,
          direction: rule.direction ?? 'DEBIT',
          amountExpression: rule.amountExpression ?? '',
          summaryTemplate: rule.summaryTemplate ?? ''
        }
      })
      if (rules.value.length === 0) rules.value = [createRuleRow(), createRuleRow()]
      dialogVisible.value = true
    })
    .catch(() => {})
}

function addRule(): void {
  rules.value.push(createRuleRow())
}

function removeRule(index: number): void {
  rules.value.splice(index, 1)
}

function firstInvalidMessage(): string | null {
  if (!form.templateCode) return '请填写模板编码'
  if (!form.templateName) return '请填写模板名称'
  if (rules.value.length === 0) return '至少需要一条分录规则'
  for (let index = 0; index < rules.value.length; index++) {
    const rule = rules.value[index]
    const lineNo = index + 1
    if (!rule.subjectId) return `第 ${lineNo} 行未选择科目`
    if (!rule.direction) return `第 ${lineNo} 行未选择方向`
    if (!rule.amountExpression) return `第 ${lineNo} 行取数表达式不能为空`
  }
  return null
}

function handleSubmit(): void {
  formRef.value?.validate().then(() => {
    const invalid = firstInvalidMessage()
    if (invalid) {
      proxy.$modal.msgError(invalid)
      return
    }
    saving.value = true
    const payload = {
      id: form.id,
      version: form.version,
      templateCode: form.templateCode,
      templateName: form.templateName,
      sourceSystem: form.sourceSystem || undefined,
      sourceType: form.sourceType || undefined,
      enabled: form.enabled,
      remark: form.remark,
      rules: rules.value.map((rule: RuleRow, index: number) => ({
        lineNo: index + 1,
        subjectId: rule.subjectId,
        direction: rule.direction,
        amountExpression: rule.amountExpression,
        summaryTemplate: rule.summaryTemplate || undefined
      }))
    }
    const request = isEdit.value ? updateTemplate(payload) : addTemplate(payload)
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

function handleDelete(row: FmGlVoucherTemplate): void {
  proxy.$modal
    .confirm(`是否确认删除凭证模板「${row.templateCode} ${row.templateName}」？`)
    .then(() => delTemplate(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('删除成功')
      getList()
    })
    .catch(() => {})
}

loadSubjects()
getList()
</script>

<template>
  <div class="app-container">
    <ErpQueryListPage
      title="凭证模板"
      storage-key="fms-template-list"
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
        <el-button type="primary" plain icon="Plus" v-hasPermi="['fms:template:add']" @click="handleAdd">新增</el-button>
      </template>

      <template #col-enabled="{ row }">
        <el-tag size="small" :type="row.enabled === 1 ? 'success' : 'info'">{{ row.enabled === 1 ? '启用' : '停用' }}</el-tag>
      </template>

      <template #row-actions="{ row }">
        <el-button link type="primary" icon="Edit" v-hasPermi="['fms:template:edit']" @click="handleEdit(row)">编辑</el-button>
        <el-button link type="danger" icon="Delete" v-hasPermi="['fms:template:remove']" @click="handleDelete(row)">删除</el-button>
      </template>
    </ErpQueryListPage>

    <el-dialog v-model="dialogVisible" :title="isEdit ? '编辑凭证模板' : '新增凭证模板'" width="960px" append-to-body destroy-on-close>
      <el-form ref="formRef" :model="form" label-width="100px">
        <el-row :gutter="12">
          <el-col :span="8">
            <el-form-item label="模板编码" prop="templateCode" :rules="[{ required: true, message: '请输入模板编码', trigger: 'blur' }]">
              <el-input v-model="form.templateCode" maxlength="50" placeholder="如 INV_SALE" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="模板名称" prop="templateName" :rules="[{ required: true, message: '请输入模板名称', trigger: 'blur' }]">
              <el-input v-model="form.templateName" maxlength="100" placeholder="如 销售发票入账" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="状态">
              <el-radio-group v-model="form.enabled">
                <el-radio :value="1">启用</el-radio>
                <el-radio :value="0">停用</el-radio>
              </el-radio-group>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="来源系统">
              <el-input v-model="form.sourceSystem" maxlength="50" placeholder="如 ERP / SRM" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="来源单据类型">
              <el-input v-model="form.sourceType" maxlength="50" placeholder="如 SALE_INVOICE" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="备注">
              <el-input v-model="form.remark" maxlength="200" />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>

      <div class="rule-toolbar">
        <span class="rule-title">分录规则</span>
        <el-button size="small" type="primary" plain icon="Plus" @click="addRule">添加规则行</el-button>
      </div>
      <el-table :data="rules" row-key="key" size="small" border>
        <el-table-column label="行号" width="54" align="center">
          <template #default="{ $index }">{{ $index + 1 }}</template>
        </el-table-column>
        <el-table-column label="方向" width="90">
          <template #default="{ row }">
            <el-select v-model="row.direction" style="width: 100%">
              <el-option v-for="opt in DIRECTION_OPTIONS" :key="opt.value" :label="opt.label" :value="opt.value" />
            </el-select>
          </template>
        </el-table-column>
        <el-table-column label="科目" min-width="220">
          <template #default="{ row }">
            <el-select v-model="row.subjectId" filterable placeholder="选择末级科目" style="width: 100%">
              <el-option v-for="opt in subjectOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
            </el-select>
          </template>
        </el-table-column>
        <el-table-column label="取数表达式" min-width="200">
          <template #default="{ row }">
            <el-input v-model="row.amountExpression" placeholder="如 AMOUNT / TAX_AMOUNT" />
          </template>
        </el-table-column>
        <el-table-column label="摘要模板" min-width="180">
          <template #default="{ row }">
            <el-input v-model="row.summaryTemplate" placeholder="如 销售发票 {sourceNo}" />
          </template>
        </el-table-column>
        <el-table-column label="操作" width="70" align="center">
          <template #default="{ $index }">
            <el-button link type="danger" icon="Delete" @click="removeRule($index)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
      <div class="rule-hint">取数表达式由业务集成引擎解析（本期仅存储，如 AMOUNT、TAX_AMOUNT 等）；摘要模板支持 {sourceNo} 等占位符。</div>

      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSubmit">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/tokens.scss' as t;

.rule-toolbar {
  display: flex; align-items: center; justify-content: space-between; margin: 8px 0;
  .rule-title { font-size: t.$font-base; font-weight: 700; color: var(--erp-heading); }
}

.rule-hint { margin-top: 6px; font-size: t.$font-xs; color: var(--erp-text-3); }
</style>
