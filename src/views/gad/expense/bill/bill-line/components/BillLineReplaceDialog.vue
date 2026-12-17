<script setup lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'

import { replaceBillLines } from '@/api/gad/expense/bill-line'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

/**
 * 费用明细整体替换抽屉。
 *
 * - 仅草稿(DRAFT)费用单允许整体替换；提交后先清空该费用单现有明细再按列表重建，行号按顺序自动 1..n，
 *   随后联动重算费用单净额/税额/含税额合计，并返回替换后的行数；
 * - 允许提交空列表（将清空全部明细，提交前二次确认）；单次最多 200 行；
 * - 每行校验：明细说明必填≤1000；费用分类ID必填同公司启用分类；数量/单价选填≥0≤6 位小数；
 *   不含税/税额≥0≤6 位小数，含税金额自动=不含税+税额；税率选填 0~1≤4 位小数；
 *   单位编码≤32；部门ID选填数字；成本中心/项目编码≤64；备注≤1000。
 */
const props = defineProps<{
  modelValue: boolean
  expenseId: string
  companyId: string
}>()

const emit = defineEmits<{
  'update:modelValue': [visible: boolean]
  done: []
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value)
})

interface ReplaceRow {
  key: number
  sourceLineId: string
  lineDescription: string
  expenseCategoryId: string
  quantity: number | undefined
  unitCode: string
  unitPrice: number | undefined
  netAmount: number | undefined
  taxRate: number | undefined
  taxAmount: number | undefined
  departmentId: string
  costCenterCode: string
  projectCode: string
  remark: string
}

const MAX_ROWS = 200

const formRef = ref<FormInstance>()
const submitting = ref(false)
const rows = ref<ReplaceRow[]>([])
let rowSeq = 0

const form = reactive({
  reason: ''
})

const rules: FormRules = {
  reason: [{ max: 500, message: '变更原因不能超过 500 个字符', trigger: 'blur' }]
}

function round6(value: number): number {
  return Math.round((value + Number.EPSILON) * 1000000) / 1000000
}

function rowGross(row: ReplaceRow): number {
  return round6((row.netAmount ?? 0) + (row.taxAmount ?? 0))
}

function createRow(): ReplaceRow {
  rowSeq += 1
  return {
    key: rowSeq,
    sourceLineId: '',
    lineDescription: '',
    expenseCategoryId: '',
    quantity: undefined,
    unitCode: '',
    unitPrice: undefined,
    netAmount: 0,
    taxRate: undefined,
    taxAmount: 0,
    departmentId: '',
    costCenterCode: '',
    projectCode: '',
    remark: ''
  }
}

function addRow(): void {
  if (rows.value.length >= MAX_ROWS) {
    ElMessage.warning(`最多添加 ${MAX_ROWS} 行明细`)
    return
  }
  rows.value.push(createRow())
}

function removeRow(index: number): void {
  rows.value.splice(index, 1)
}

function displayLineNo(index: number | string): number {
  return Number(index) + 1
}

function errorText(error: unknown, fallback: string): string {
  const normalized = normalizeError(error)
  const message = normalized.message || fallback
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

watch(
  () => props.modelValue,
  (isVisible: boolean) => {
    if (!isVisible) return
    rows.value = []
    form.reason = ''
    void Promise.resolve().then(() => formRef.value?.clearValidate())
  },
  { immediate: true }
)

function validateRow(row: ReplaceRow, index: number): string | null {
  const rowLabel = `第 ${index + 1} 行`
  const description = row.lineDescription.trim()
  if (description === '') return `${rowLabel}：明细说明不能为空`
  if (description.length > 1000) return `${rowLabel}：明细说明不能超过 1000 个字符`
  const categoryId = row.expenseCategoryId.trim()
  if (categoryId === '') return `${rowLabel}：费用分类ID不能为空`
  if (!/^\d+$/.test(categoryId)) return `${rowLabel}：费用分类ID必须为数字`
  const sourceLineId = row.sourceLineId.trim()
  if (sourceLineId !== '' && !/^\d+$/.test(sourceLineId)) {
    return `${rowLabel}：来源明细ID必须为数字`
  }
  const departmentId = row.departmentId.trim()
  if (departmentId !== '' && !/^\d+$/.test(departmentId)) {
    return `${rowLabel}：部门ID必须为数字`
  }
  if (row.quantity !== undefined && row.quantity !== null) {
    if (!Number.isFinite(row.quantity) || row.quantity < 0) return `${rowLabel}：数量必须大于等于 0`
  }
  if (row.unitPrice !== undefined && row.unitPrice !== null) {
    if (!Number.isFinite(row.unitPrice) || row.unitPrice < 0) return `${rowLabel}：单价必须大于等于 0`
  }
  const net = row.netAmount ?? 0
  const tax = row.taxAmount ?? 0
  if (!Number.isFinite(net) || net < 0) return `${rowLabel}：不含税金额必须大于等于 0`
  if (!Number.isFinite(tax) || tax < 0) return `${rowLabel}：税额必须大于等于 0`
  if (row.taxRate !== undefined && row.taxRate !== null) {
    if (!Number.isFinite(row.taxRate) || row.taxRate < 0 || row.taxRate > 1) {
      return `${rowLabel}：税率必须在 0 到 1 之间`
    }
  }
  const gross = round6(net + tax)
  if (Math.round(gross * 1000000) !== Math.round(net * 1000000) + Math.round(tax * 1000000)) {
    return `${rowLabel}：含税金额必须等于不含税金额与税额之和`
  }
  const unitCode = row.unitCode.trim()
  if (unitCode.length > 32) return `${rowLabel}：单位编码不能超过 32 个字符`
  const costCenter = row.costCenterCode.trim()
  if (costCenter.length > 64) return `${rowLabel}：成本中心编码不能超过 64 个字符`
  const projectCode = row.projectCode.trim()
  if (projectCode.length > 64) return `${rowLabel}：项目编码不能超过 64 个字符`
  const remark = row.remark.trim()
  if (remark.length > 1000) return `${rowLabel}：备注不能超过 1000 个字符`
  return null
}

async function submit(): Promise<void> {
  if (submitting.value) return
  const instance = formRef.value
  if (instance) {
    try {
      await instance.validate()
    } catch {
      return
    }
  }
  if (props.companyId === '') {
    ElMessage.warning('缺少公司信息，无法替换费用明细')
    return
  }
  if (props.expenseId.trim() === '') {
    ElMessage.warning('缺少费用单ID，无法替换费用明细')
    return
  }
  if (rows.value.length > MAX_ROWS) {
    ElMessage.warning(`单次最多替换 ${MAX_ROWS} 行明细`)
    return
  }
  const validated: Array<{
    sourceLineId: string | null
    lineDescription: string
    expenseCategoryId: string
    quantity: number | null
    unitCode: string | null
    unitPrice: number | null
    netAmount: number
    taxRate: number | null
    taxAmount: number
    grossAmount: number
    departmentId: string | null
    costCenterCode: string | null
    projectCode: string | null
    remark: string | null
    reason: string | null
  }> = []
  for (let index = 0; index < rows.value.length; index += 1) {
    const row = rows.value[index]
    const error = validateRow(row, index)
    if (error !== null) {
      ElMessage.warning(error)
      return
    }
    const net = row.netAmount ?? 0
    const tax = row.taxAmount ?? 0
    validated.push({
      sourceLineId: row.sourceLineId.trim() || null,
      lineDescription: row.lineDescription.trim(),
      expenseCategoryId: row.expenseCategoryId.trim(),
      quantity: row.quantity ?? null,
      unitCode: row.unitCode.trim() || null,
      unitPrice: row.unitPrice ?? null,
      netAmount: net,
      taxRate: row.taxRate ?? null,
      taxAmount: tax,
      grossAmount: round6(net + tax),
      departmentId: row.departmentId.trim() || null,
      costCenterCode: row.costCenterCode.trim() || null,
      projectCode: row.projectCode.trim() || null,
      remark: row.remark.trim() || null,
      reason: null
    })
  }
  if (validated.length === 0) {
    try {
      await ElMessageBox.confirm(
        '当前没有填写任何明细行，提交后将清空该费用单全部明细并重算金额，是否继续？',
        '空明细替换确认',
        {
          type: 'warning',
          confirmButtonText: '确认清空',
          cancelButtonText: '取消'
        }
      )
    } catch {
      return
    }
  }
  submitting.value = true
  try {
    const count = await replaceBillLines({
      companyId: props.companyId,
      expenseId: props.expenseId.trim(),
      items: validated,
      reason: form.reason.trim() || null
    })
    ElMessage.success(`费用明细已整体替换，共 ${count} 行，费用单金额已重算`)
    emit('done')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, '整体替换费用明细失败'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-drawer
    v-model="visible"
    title="整体替换费用明细"
    size="1080px"
    append-to-body
    :close-on-click-modal="false"
  >
    <div class="line-replace">
      <el-alert
        type="warning"
        :closable="false"
        show-icon
        class="line-replace__alert"
        title="整体替换将先清空该费用单下全部现有明细，再按以下列表顺序重建（行号自动按 1..n 生成），并联动重算费用单净额/税额/含税额合计；仅草稿(DRAFT)费用单允许操作；允许空列表（将清空全部明细），单次最多 200 行。"
      />

      <div class="line-replace__toolbar">
        <span class="line-replace__expense">费用单ID：{{ expenseId || '—' }}</span>
        <div class="line-replace__toolbar-actions">
          <span class="line-replace__count">当前 {{ rows.length }} / {{ MAX_ROWS }} 行</span>
          <el-button type="primary" plain size="small" @click="addRow">添加明细行</el-button>
        </div>
      </div>

      <div class="line-replace__rows">
        <el-empty v-if="rows.length === 0" description="暂无明细行，点击「添加明细行」开始录入；直接提交将清空该费用单全部明细" />

        <el-card v-for="(row, index) in rows" :key="row.key" shadow="never" class="line-replace__card">
          <template #header>
            <div class="line-replace__card-header">
              <span>明细行 {{ displayLineNo(index) }}（行号自动：{{ displayLineNo(index) }}）</span>
              <el-button type="danger" link size="small" @click="removeRow(index)">删除该行</el-button>
            </div>
          </template>

          <div class="line-replace__grid">
            <div class="line-replace__field line-replace__field--wide">
              <span class="line-replace__label">明细说明 <em>*</em></span>
              <el-input
                v-model="row.lineDescription"
                maxlength="1000"
                show-word-limit
                placeholder="必填，最多 1000 字符"
              />
            </div>
            <div class="line-replace__field">
              <span class="line-replace__label">费用分类ID <em>*</em></span>
              <el-input
                v-model="row.expenseCategoryId"
                maxlength="19"
                placeholder="必填，启用分类数字ID"
              />
            </div>
            <div class="line-replace__field">
              <span class="line-replace__label">来源明细ID</span>
              <el-input v-model="row.sourceLineId" maxlength="19" placeholder="选填，数字ID" />
            </div>
            <div class="line-replace__field">
              <span class="line-replace__label">部门ID</span>
              <GadRefInput v-model="row.departmentId" kind="department" :company-id="props.companyId" clearable />
            </div>

            <div class="line-replace__field">
              <span class="line-replace__label">数量</span>
              <el-input-number
                v-model="row.quantity"
                :min="0"
                :precision="6"
                :controls="false"
                placeholder="选填，≥0"
                style="width: 100%"
              />
            </div>
            <div class="line-replace__field">
              <span class="line-replace__label">单位编码</span>
              <el-input v-model="row.unitCode" maxlength="32" placeholder="选填，≤32 字符" />
            </div>
            <div class="line-replace__field">
              <span class="line-replace__label">单价</span>
              <el-input-number
                v-model="row.unitPrice"
                :min="0"
                :precision="6"
                :controls="false"
                placeholder="选填，≥0"
                style="width: 100%"
              />
            </div>
            <div class="line-replace__field">
              <span class="line-replace__label">税率</span>
              <el-input-number
                v-model="row.taxRate"
                :min="0"
                :max="1"
                :step="0.01"
                :precision="4"
                :controls="false"
                placeholder="选填，0~1"
                style="width: 100%"
              />
            </div>

            <div class="line-replace__field">
              <span class="line-replace__label">不含税金额</span>
              <el-input-number
                v-model="row.netAmount"
                :min="0"
                :precision="6"
                :controls="false"
                placeholder="默认 0"
                style="width: 100%"
              />
            </div>
            <div class="line-replace__field">
              <span class="line-replace__label">税额</span>
              <el-input-number
                v-model="row.taxAmount"
                :min="0"
                :precision="6"
                :controls="false"
                placeholder="默认 0"
                style="width: 100%"
              />
            </div>
            <div class="line-replace__field">
              <span class="line-replace__label">含税金额（自动）</span>
              <el-input-number
                :model-value="rowGross(row)"
                :precision="6"
                :controls="false"
                disabled
                style="width: 100%"
              />
            </div>
            <div class="line-replace__field">
              <span class="line-replace__label">成本中心编码</span>
              <el-input v-model="row.costCenterCode" maxlength="64" placeholder="选填，≤64 字符" />
            </div>

            <div class="line-replace__field">
              <span class="line-replace__label">项目编码</span>
              <el-input v-model="row.projectCode" maxlength="64" placeholder="选填，≤64 字符" />
            </div>
            <div class="line-replace__field line-replace__field--wide">
              <span class="line-replace__label">备注</span>
              <el-input v-model="row.remark" maxlength="1000" placeholder="选填，最多 1000 字符" />
            </div>
          </div>
        </el-card>
      </div>

      <el-form ref="formRef" :model="form" :rules="rules" label-width="100px" class="line-replace__form">
        <el-form-item label="替换原因" prop="reason">
          <el-input
            v-model="form.reason"
            type="textarea"
            :rows="2"
            maxlength="500"
            show-word-limit
            placeholder="选填，最多 500 字符"
          />
        </el-form-item>
      </el-form>
    </div>

    <template #footer>
      <div class="line-replace__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          确认整体替换（{{ rows.length }} 行）
        </el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.line-replace {
  padding: 0 12px;
}

.line-replace__alert {
  margin-bottom: 12px;
}

.line-replace__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}

.line-replace__expense {
  font-size: 13px;
  font-weight: 600;
}

.line-replace__toolbar-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.line-replace__count {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.line-replace__rows {
  max-height: 55vh;
  overflow-y: auto;
  padding-right: 4px;
}

.line-replace__card {
  margin-bottom: 10px;
}

.line-replace__card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
  font-weight: 600;
}

.line-replace__grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px 14px;
}

.line-replace__field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.line-replace__field--wide {
  grid-column: span 2;
}

.line-replace__label {
  font-size: 12px;
  color: var(--el-text-color-regular);
}

.line-replace__label em {
  font-style: normal;
  color: var(--el-color-danger);
}

.line-replace__form {
  margin-top: 8px;
}

.line-replace__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
