<script setup lang="ts" name="FmsVoucherEdit">
/**
 * 会计凭证编辑
 *
 * - 仅草稿可编辑；保存后凭证号由后端按凭证日期所属期间生成（FM_VOUCHER 规则）
 * - 分录校验与后端一致：至少两条分录、同一币种借贷平衡、本位币平衡、借贷互斥、外币必须填汇率
 * - 科目启用外币/现金流/辅助核算时按科目配置展开对应录入项；辅助核算必填规则由科目规则决定
 */
import type { ErpDocStatus, ErpHeaderField, ErpStatusStampConfig } from '@/components/Erp/types/master-detail'
import type { MdCurrency } from '@/types/api/exchangeRate'
import type { FmAuxiliaryItem, FmCashFlowItem } from '@/types/api/fms/base'
import type {
  FmGlSubject,
  FmGlSubjectAuxRule,
  FmGlVoucherLineAux,
  VoucherLinePayload,
  VoucherSaveRequest
} from '@/types/api/fms/gl'
import { listAuxiliaryItemByType, listEnabledCashFlowItem } from '@/api/fms/base'
import { getSubjectAuxRules, subjectTree } from '@/api/fms/gl'
import { addVoucher, getVoucher, reviewVoucher, updateVoucher } from '@/api/fms/voucher'
import { listCurrencyOptions } from '@/api/exchangeRate'
import { useErpHotkeys } from '@/composables/useErpHotkeys'
import { checkPermi } from '@/utils/permission'
import ErpMasterDetailLayout from '@/components/Erp/ErpMasterDetailLayout.vue'

const route = useRoute()
const router = useRouter()
const { proxy } = getCurrentInstance()!

const VOUCHER_TYPE_OPTIONS = [
  { label: '记账凭证', value: 'GENERAL' },
  { label: '收款凭证', value: 'RECEIPT' },
  { label: '付款凭证', value: 'PAYMENT' },
  { label: '转账凭证', value: 'TRANSFER' }
]

const STATUS_TO_DOC: Record<string, ErpDocStatus> = {
  DRAFT: 'draft',
  REVIEWED: 'approved',
  POSTED: 'completed',
  REVERSED: 'cancelled'
}

const DOC_STATUS_MAP: Partial<Record<ErpDocStatus, ErpStatusStampConfig>> = {
  draft: { label: '草稿', theme: 'draft' },
  approved: { label: '已审核', theme: 'approved' },
  completed: { label: '已过账', theme: 'completed' },
  cancelled: { label: '已红冲', theme: 'danger' }
}

interface LineModel {
  key: string
  subjectId?: string
  summary?: string
  currencyCode: string
  exchangeRate: number
  debitAmount?: number
  creditAmount?: number
  cashFlowItemId?: string
  cashFlowCheck: number
  auxRules: FmGlSubjectAuxRule[]
  auxValues: Record<string, string | undefined>
  auxOptions: Record<string, FmAuxiliaryItem[]>
}

const voucherId = computed(() => String(route.params.id ?? ''))
const isEdit = computed(() => voucherId.value !== '')
const docTitle = computed(() => (isEdit.value ? '会计凭证' : '新增会计凭证'))

let rowSeed = 0

const layoutRef = ref<InstanceType<typeof ErpMasterDetailLayout> | null>(null)
const loading = ref(false)
const saving = ref(false)
const form = ref<Record<string, any>>(createEmptyForm())
const lines = ref<LineModel[]>([createLine(), createLine()])
const subjects = ref<FmGlSubject[]>([])
const currencyOptions = ref<MdCurrency[]>([])
const cashFlowOptions = ref<FmCashFlowItem[]>([])

const statusCode = computed(() => String(form.value.status ?? 'DRAFT'))
const readonly = computed(() => isEdit.value && statusCode.value !== 'DRAFT')
const layoutStatus = computed<ErpDocStatus>(() => STATUS_TO_DOC[statusCode.value] ?? 'draft')

const subjectMap = computed(() => {
  const map: Record<string, FmGlSubject> = {}
  for (const subject of subjects.value) {
    if (subject.id) map[String(subject.id)] = subject
  }
  return map
})

const subjectOptions = computed(() =>
  subjects.value.map((subject: FmGlSubject) => ({
    label: `${subject.subjectCode} ${subject.subjectName}`,
    value: String(subject.id)
  }))
)

const currencySelectOptions = computed(() =>
  currencyOptions.value.map((item: MdCurrency) => ({
    label: `${item.currencyCode} ${item.currencyNameCn ?? ''}`.trim(),
    value: item.currencyCode
  }))
)

const cashFlowSelectOptions = computed(() =>
  cashFlowOptions.value.map((item: FmCashFlowItem) => ({
    label: `${item.itemCode} ${item.itemName}`,
    value: String(item.id)
  }))
)

const headerFields = computed<ErpHeaderField[]>(() => [
  {
    prop: 'voucherNo',
    label: '凭证号',
    type: 'text',
    span: 1,
    readonly: true,
    mono: true,
    placeholder: '保存后自动生成'
  },
  { prop: 'voucherDate', label: '凭证日期', type: 'date', span: 1, required: true },
  {
    prop: 'voucherType',
    label: '凭证类别',
    type: 'select',
    span: 1,
    required: true,
    options: VOUCHER_TYPE_OPTIONS
  },
  { prop: 'summary', label: '凭证摘要', type: 'textarea', span: 4, required: true, rows: 1, placeholder: '本凭证的业务说明' }
])

interface CurrencyTotal {
  code: string
  debit: number
  credit: number
}

const currencyTotals = computed<CurrencyTotal[]>(() => {
  const map: Record<string, { debit: number; credit: number }> = {}
  for (const line of lines.value) {
    const code = line.currencyCode || 'CNY'
    const bucket = map[code] ?? { debit: 0, credit: 0 }
    bucket.debit += Number(line.debitAmount ?? 0)
    bucket.credit += Number(line.creditAmount ?? 0)
    map[code] = bucket
  }
  return Object.keys(map).map((code) => ({ code, debit: map[code].debit, credit: map[code].credit }))
})

const localTotals = computed(() => {
  let debit = 0
  let credit = 0
  for (const line of lines.value) {
    const rate = line.currencyCode === 'CNY' ? 1 : Number(line.exchangeRate ?? 0)
    debit += Number(line.debitAmount ?? 0) * rate
    credit += Number(line.creditAmount ?? 0) * rate
  }
  return { debit: round2(debit), credit: round2(credit) }
})

const balanced = computed(() => {
  for (const bucket of currencyTotals.value) {
    if (round2(bucket.debit) !== round2(bucket.credit)) return false
  }
  return localTotals.value.debit === localTotals.value.credit
})

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

function formatAmount(value: number): string {
  return Number(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function formatToday(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

function createEmptyForm(): Record<string, any> {
  return {
    voucherDate: formatToday(),
    voucherType: 'GENERAL',
    summary: '',
    status: 'DRAFT'
  }
}

function createLine(): LineModel {
  rowSeed += 1
  return {
    key: `fm_line_${Date.now().toString(36)}_${rowSeed}`,
    currencyCode: 'CNY',
    exchangeRate: 1,
    cashFlowCheck: 0,
    auxRules: [],
    auxValues: {},
    auxOptions: {}
  }
}

function flattenLeaves(nodes: FmGlSubject[], collector: FmGlSubject[]): FmGlSubject[] {
  for (const node of nodes) {
    if (node.isLeaf === 1 && node.enabled === 1) {
      collector.push(node)
    }
    if (node.children && node.children.length > 0) {
      flattenLeaves(node.children, collector)
    }
  }
  return collector
}

function loadReferences(): Promise<void> {
  return Promise.all([subjectTree(true), listCurrencyOptions(), listEnabledCashFlowItem()])
    .then(([subjectRes, currencyRes, cashFlowRes]) => {
      subjects.value = flattenLeaves(subjectRes.data ?? [], [])
      currencyOptions.value = currencyRes.data ?? []
      cashFlowOptions.value = cashFlowRes.data ?? []
    })
}

function loadAuxForLine(line: LineModel, existing?: FmGlVoucherLineAux[]): void {
  line.auxRules = []
  line.auxValues = {}
  line.auxOptions = {}
  if (!line.subjectId) return
  getSubjectAuxRules(line.subjectId)
    .then((res) => {
      const rules = res.data ?? []
      line.auxRules = rules
      for (const rule of rules) {
        const typeId = String(rule.auxiliaryTypeId)
        listAuxiliaryItemByType(typeId)
          .then((itemRes) => {
            line.auxOptions[typeId] = itemRes.data ?? []
          })
          .catch(() => {})
        const hit = existing?.find((aux) => String(aux.auxiliaryTypeId) === typeId)
        if (hit?.auxiliaryItemId) {
          line.auxValues[typeId] = String(hit.auxiliaryItemId)
        }
      }
    })
    .catch(() => {})
}

function handleSubjectChange(line: LineModel): void {
  const subject = line.subjectId ? subjectMap.value[line.subjectId] : undefined
  line.cashFlowCheck = subject?.cashFlowCheck ?? 0
  if (line.cashFlowCheck !== 1) line.cashFlowItemId = undefined
  loadAuxForLine(line)
}

function handleCurrencyChange(line: LineModel): void {
  if (line.currencyCode === 'CNY') {
    line.exchangeRate = 1
  }
}

function handleDebitChange(line: LineModel): void {
  if (Number(line.debitAmount ?? 0) > 0) line.creditAmount = undefined
}

function handleCreditChange(line: LineModel): void {
  if (Number(line.creditAmount ?? 0) > 0) line.debitAmount = undefined
}

function addLine(): void {
  lines.value.push(createLine())
}

function removeLine(index: number): void {
  if (lines.value.length <= 2) {
    proxy.$modal.msgWarning('凭证至少需要两条分录')
    return
  }
  lines.value.splice(index, 1)
}

function loadDetail(): void {
  if (!isEdit.value) return
  loading.value = true
  getVoucher(voucherId.value)
    .then((res) => {
      const detail = res.data
      const voucher = detail?.voucher ?? {}
      form.value = {
        id: voucher.id,
        version: voucher.version,
        voucherNo: voucher.voucherNo,
        voucherDate: voucher.voucherDate,
        voucherType: voucher.voucherType ?? 'GENERAL',
        summary: voucher.summary ?? '',
        status: voucher.status ?? 'DRAFT'
      }
      const models: LineModel[] = (detail?.lines ?? []).map((line) => {
        const model = createLine()
        model.subjectId = line.subjectId ? String(line.subjectId) : undefined
        model.summary = line.summary
        model.currencyCode = line.currencyCode ?? 'CNY'
        model.exchangeRate = Number(line.exchangeRate ?? 1)
        model.debitAmount = line.debitAmount === undefined || line.debitAmount === null ? undefined : Number(line.debitAmount)
        model.creditAmount = line.creditAmount === undefined || line.creditAmount === null ? undefined : Number(line.creditAmount)
        model.cashFlowItemId = line.cashFlowItemId ? String(line.cashFlowItemId) : undefined
        model.cashFlowCheck = subjectMap.value[model.subjectId ?? '']?.cashFlowCheck ?? 0
        return model
      })
      lines.value = models.length >= 2 ? models : [createLine(), createLine()]
      for (let index = 0; index < models.length; index++) {
        loadAuxForLine(models[index], detail?.lines?.[index]?.auxList)
      }
    })
    .finally(() => {
      loading.value = false
    })
}

function firstInvalidMessage(): string | null {
  if (!form.value.voucherDate) return '请填写凭证日期'
  if (!form.value.summary) return '请填写凭证摘要'
  if (lines.value.length < 2) return '凭证至少需要两条分录'
  for (let index = 0; index < lines.value.length; index++) {
    const line = lines.value[index]
    const lineNo = index + 1
    if (!line.subjectId) return `第 ${lineNo} 行未选择科目`
    const debit = Number(line.debitAmount ?? 0)
    const credit = Number(line.creditAmount ?? 0)
    if (debit < 0 || credit < 0) return `第 ${lineNo} 行金额不能为负数`
    if ((debit > 0 && credit > 0) || (debit === 0 && credit === 0)) {
      return `第 ${lineNo} 行必须且只能填写借方或贷方金额`
    }
    if (line.currencyCode !== 'CNY' && !(Number(line.exchangeRate) > 0)) {
      return `第 ${lineNo} 行使用外币 ${line.currencyCode}，必须填写汇率`
    }
    if (line.cashFlowCheck === 1 && !line.cashFlowItemId) {
      return `第 ${lineNo} 行科目需要指定现金流量项目`
    }
    for (const rule of line.auxRules) {
      const typeId = String(rule.auxiliaryTypeId)
      if (rule.requiredFlag === 1 && !line.auxValues[typeId]) {
        return `第 ${lineNo} 行缺少必填辅助核算【${rule.typeName ?? typeId}】`
      }
    }
  }
  for (const bucket of currencyTotals.value) {
    if (round2(bucket.debit) !== round2(bucket.credit)) {
      return `币种 ${bucket.code} 借贷合计不相等（借 ${formatAmount(bucket.debit)} / 贷 ${formatAmount(bucket.credit)}）`
    }
  }
  if (localTotals.value.debit !== localTotals.value.credit) {
    return `本位币借贷合计不相等（借 ${formatAmount(localTotals.value.debit)} / 贷 ${formatAmount(localTotals.value.credit)}）`
  }
  return null
}

function buildPayload(): VoucherSaveRequest {
  const payloadLines: VoucherLinePayload[] = lines.value.map((line: LineModel, index: number) => ({
    lineNo: index + 1,
    subjectId: line.subjectId,
    summary: line.summary,
    currencyCode: line.currencyCode || 'CNY',
    exchangeRate: line.currencyCode === 'CNY' ? 1 : line.exchangeRate,
    debitAmount: Number(line.debitAmount ?? 0),
    creditAmount: Number(line.creditAmount ?? 0),
    cashFlowItemId: line.cashFlowItemId,
    auxList: line.auxRules
      .map((rule: FmGlSubjectAuxRule) => ({
        auxiliaryTypeId: rule.auxiliaryTypeId,
        auxiliaryItemId: line.auxValues[String(rule.auxiliaryTypeId)]
      }))
      .filter((aux: { auxiliaryTypeId?: string; auxiliaryItemId?: string }) => Boolean(aux.auxiliaryItemId))
  }))
  return {
    id: isEdit.value ? voucherId.value : undefined,
    version: isEdit.value ? form.value.version : undefined,
    voucherDate: form.value.voucherDate,
    voucherType: form.value.voucherType,
    summary: form.value.summary,
    lines: payloadLines
  }
}

async function handleSave(): Promise<void> {
  if (readonly.value || saving.value) return
  const valid = await layoutRef.value?.validateHeader()
  if (valid === false) return
  const invalid = firstInvalidMessage()
  if (invalid) {
    proxy.$modal.msgError(invalid)
    return
  }
  saving.value = true
  try {
    const payload = buildPayload()
    if (isEdit.value) {
      await updateVoucher(payload)
      proxy.$modal.msgSuccess('保存成功')
      loadDetail()
    } else {
      const res = await addVoucher(payload)
      proxy.$modal.msgSuccess('保存成功，凭证号已生成')
      await router.replace(`/fms/voucher-edit/${res.data}`)
      loadDetail()
    }
  } finally {
    saving.value = false
  }
}

function handleReview(): void {
  if (!isEdit.value) return
  proxy.$modal
    .confirm(`是否确认审核凭证「${form.value.voucherNo ?? ''}」？审核后不可修改。`)
    .then(() => reviewVoucher(voucherId.value))
    .then(() => {
      proxy.$modal.msgSuccess('审核成功')
      loadDetail()
    })
    .catch(() => {})
}

function handleBack(): void {
  router.push('/fms/voucher')
}

loadReferences()
  .then(() => loadDetail())
  .catch(() => {
    loading.value = false
  })

useErpHotkeys({
  onSave: () => handleSave(),
  canSave: () => !readonly.value,
  canNew: () => false
})
</script>

<template>
  <div class="app-container fms-voucher-edit" v-loading="loading">
    <ErpMasterDetailLayout
      ref="layoutRef"
      v-model="form"
      :doc-title="docTitle"
      :doc-no="form.voucherNo ?? ''"
      :status="layoutStatus"
      :status-map="DOC_STATUS_MAP"
      :header-fields="headerFields"
      header-section-title="凭证主信息"
      detail-section-title="凭证分录"
      :readonly="readonly"
      :saving="saving"
      :show-nav-pager="false"
      :show-save="true"
      :show-approve="false"
      :show-unapprove="false"
      :show-print="false"
      @save="handleSave"
      @back="handleBack"
    >
      <template #actions>
        <el-button
          v-if="isEdit && statusCode === 'DRAFT'"
          size="small"
          type="success"
          plain
          icon="Select"
          v-hasPermi="['fms:voucher:review']"
          @click="handleReview"
        >
          审核
        </el-button>
      </template>

      <template #detail-toolbar>
        <el-button v-if="!readonly" size="small" type="primary" plain icon="Plus" @click="addLine">添加分录</el-button>
      </template>

      <template #detail>
        <el-table :data="lines" row-key="key" size="small" border class="line-table">
          <el-table-column label="行号" width="54" align="center">
            <template #default="{ $index }">{{ $index + 1 }}</template>
          </el-table-column>
          <el-table-column label="科目" min-width="240">
            <template #default="{ row }">
              <el-select
                v-model="row.subjectId"
                filterable
                placeholder="选择末级科目"
                :disabled="readonly"
                style="width: 100%"
                @change="handleSubjectChange(row)"
              >
                <el-option v-for="opt in subjectOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
              </el-select>
            </template>
          </el-table-column>
          <el-table-column label="摘要" min-width="180">
            <template #default="{ row }">
              <el-input v-model="row.summary" :disabled="readonly" maxlength="200" placeholder="默认取凭证摘要" />
            </template>
          </el-table-column>
          <el-table-column label="币种" width="120">
            <template #default="{ row }">
              <el-select v-model="row.currencyCode" :disabled="readonly" style="width: 100%" @change="handleCurrencyChange(row)">
                <el-option v-for="opt in currencySelectOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
              </el-select>
            </template>
          </el-table-column>
          <el-table-column label="汇率" width="110" align="right">
            <template #default="{ row }">
              <el-input-number
                v-model="row.exchangeRate"
                :disabled="readonly || row.currencyCode === 'CNY'"
                :min="0"
                :precision="6"
                :controls="false"
                style="width: 100%"
              />
            </template>
          </el-table-column>
          <el-table-column label="借方金额" width="140" align="right">
            <template #default="{ row }">
              <el-input-number
                v-model="row.debitAmount"
                :disabled="readonly"
                :min="0"
                :precision="2"
                :controls="false"
                style="width: 100%"
                @change="handleDebitChange(row)"
              />
            </template>
          </el-table-column>
          <el-table-column label="贷方金额" width="140" align="right">
            <template #default="{ row }">
              <el-input-number
                v-model="row.creditAmount"
                :disabled="readonly"
                :min="0"
                :precision="2"
                :controls="false"
                style="width: 100%"
                @change="handleCreditChange(row)"
              />
            </template>
          </el-table-column>
          <el-table-column label="现金流量项目" width="200">
            <template #default="{ row }">
              <el-select
                v-if="row.cashFlowCheck === 1"
                v-model="row.cashFlowItemId"
                filterable
                clearable
                placeholder="必须选择"
                :disabled="readonly"
                style="width: 100%"
              >
                <el-option v-for="opt in cashFlowSelectOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
              </el-select>
              <span v-else>—</span>
            </template>
          </el-table-column>
          <el-table-column label="辅助核算" min-width="200">
            <template #default="{ row }">
              <div v-if="row.auxRules.length === 0">—</div>
              <div v-for="rule in row.auxRules" :key="rule.auxiliaryTypeId" class="aux-cell">
                <span class="aux-label" :class="{ 'is-required': rule.requiredFlag === 1 }">
                  {{ rule.typeName ?? rule.typeCode }}
                </span>
                <el-select
                  v-model="row.auxValues[String(rule.auxiliaryTypeId)]"
                  filterable
                  clearable
                  :placeholder="rule.requiredFlag === 1 ? '必填' : '可选'"
                  :disabled="readonly"
                  size="small"
                  style="width: 130px"
                >
                  <el-option
                    v-for="item in row.auxOptions[String(rule.auxiliaryTypeId)] ?? []"
                    :key="String(item.id)"
                    :label="`${item.itemCode} ${item.itemName}`"
                    :value="String(item.id)"
                  />
                </el-select>
              </div>
            </template>
          </el-table-column>
          <el-table-column v-if="!readonly" label="操作" width="70" align="center">
            <template #default="{ $index }">
              <el-button link type="danger" icon="Delete" @click="removeLine($index)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>

        <div class="balance-bar">
          <div class="balance-item" v-for="bucket in currencyTotals" :key="bucket.code">
            <span class="balance-label">{{ bucket.code }}</span>
            <span class="tabular-nums">借 {{ formatAmount(bucket.debit) }}</span>
            <span class="tabular-nums">贷 {{ formatAmount(bucket.credit) }}</span>
            <span
              class="balance-gap tabular-nums"
              :class="{ 'is-ok': round2(bucket.debit) === round2(bucket.credit) }"
            >
              差 {{ formatAmount(round2(bucket.debit - bucket.credit)) }}
            </span>
          </div>
          <div class="balance-item">
            <span class="balance-label">本位币</span>
            <span class="tabular-nums">借 {{ formatAmount(localTotals.debit) }}</span>
            <span class="tabular-nums">贷 {{ formatAmount(localTotals.credit) }}</span>
          </div>
          <div class="balance-state" :class="balanced ? 'is-ok' : 'is-bad'">
            {{ balanced ? '借贷平衡' : '借贷不平衡' }}
          </div>
        </div>
      </template>
    </ErpMasterDetailLayout>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/tokens.scss' as t;

.fms-voucher-edit { background-color: var(--erp-page-bg); }

.line-table {
  :deep(.cell) { padding: 0 4px; }
  :deep(.el-input__wrapper), :deep(.el-select__wrapper) { box-shadow: none; background: transparent; }
}

.aux-cell { display: flex; align-items: center; gap: 4px; padding: 1px 0; }
.aux-label {
  font-size: t.$font-xs; color: var(--erp-text-3); white-space: nowrap;
  &.is-required { color: t.$danger; font-weight: 600; }
}

.balance-bar {
  display: flex; align-items: center; flex-wrap: wrap; gap: 16px; margin-top: 8px; padding: 6px 10px;
  background-color: var(--erp-surface-2); border: 1px solid var(--erp-border-light); border-radius: t.$radius-sm;
  .balance-item { display: flex; align-items: center; gap: 8px; font-size: t.$font-sm; color: var(--erp-text-2); }
  .balance-label { font-weight: 700; color: var(--erp-heading); }
  .balance-gap { color: var(--erp-text-3); &.is-ok { color: t.$success; } }
  .balance-state {
    margin-left: auto; font-size: t.$font-sm; font-weight: 700;
    &.is-ok { color: t.$success; }
    &.is-bad { color: t.$danger; }
  }
}
</style>
