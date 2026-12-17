<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import { previewAllocationRule } from '@/api/gad/expense/allocation-rule'
import {
  allocationRuleTypeLabel,
  type AllocationPreviewItemPayload,
  type AllocationRulePreviewVO,
  type AllocationRuleVO
} from '@/types/gad/expense/allocation-rule'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

/**
 * 分摊规则试算预览弹窗。
 *
 * - 输入分摊总额与目标行（承担公司必填，部门/成本中心/项目/依据数值/比例选填），行数 1~200；
 * - EQUAL 自动均分；QUANTITY/HEADCOUNT 每行必须提供 >0 的依据数值；
 * - FIXED_RATIO/CUSTOM 每行比例 0~1，全部为空时按 ruleConfig.ratios 回退，合计须精确等于 1；
 * - 试算为只读 POST，成功返回逐行比例与分摊金额（尾差归最后一行）。
 */
const props = defineProps<{
  modelValue: boolean
  record: AllocationRuleVO | null
  companyId: string
}>()

const emit = defineEmits<{
  'update:modelValue': [visible: boolean]
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value)
})

interface PreviewItemForm {
  targetCompanyId: string
  targetDepartmentId: string
  targetCostCenter: string
  targetProjectCode: string
  basisValue: number | undefined
  ratio: number | undefined
}

const form = reactive<{
  totalAmount: number | undefined
  items: PreviewItemForm[]
}>({
  totalAmount: undefined,
  items: []
})

const submitting = ref(false)
const result = ref<AllocationRulePreviewVO | null>(null)

const ruleType = computed(() => props.record?.ruleType ?? '')
const ratioRequired = computed(() => {
  return ruleType.value === 'FIXED_RATIO' || ruleType.value === 'CUSTOM'
})
const basisRequired = computed(() => {
  return ruleType.value === 'QUANTITY' || ruleType.value === 'HEADCOUNT'
})

const typeHint = computed(() => {
  const label = allocationRuleTypeLabel(ruleType.value)
  switch (ruleType.value) {
    case 'EQUAL':
      return `${label}：自动平均分配比例，无需填写比例与依据数值。`
    case 'QUANTITY':
    case 'HEADCOUNT':
      return `${label}：每行必须填写大于 0 的分摊依据数值，按权重计算比例。`
    default:
      return `${label}：每行填写 0~1 比例（全部留空则尝试读取规则配置 ratios）；比例合计须等于 1。`
  }
})

function errorText(error: unknown, fallback: string): string {
  const normalized = normalizeError(error)
  const message = normalized.message || fallback
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

function createEmptyItem(): PreviewItemForm {
  return {
    targetCompanyId: '',
    targetDepartmentId: '',
    targetCostCenter: '',
    targetProjectCode: '',
    basisValue: undefined,
    ratio: undefined
  }
}

function resetForm(): void {
  form.totalAmount = undefined
  form.items = [createEmptyItem()]
  result.value = null
}

function addItem(): void {
  if (form.items.length >= 200) {
    ElMessage.warning('分摊目标行最多 200 行')
    return
  }
  if (result.value) result.value = null
  form.items.push(createEmptyItem())
}

function removeItem(index: number): void {
  if (form.items.length <= 1) {
    ElMessage.warning('至少保留一行分摊目标')
    return
  }
  if (result.value) result.value = null
  form.items.splice(index, 1)
}

function clearResult(): void {
  result.value = null
}

watch(
  () => [props.modelValue, props.record] as const,
  ([isVisible]: [boolean, AllocationRuleVO | null]) => {
    if (!isVisible) return
    resetForm()
  },
  { immediate: true }
)

async function submit(): Promise<void> {
  if (submitting.value) return
  if (!props.record) {
    ElMessage.warning('缺少分摊规则记录')
    return
  }
  if (props.companyId === '') {
    ElMessage.warning('缺少公司上下文，无法试算')
    return
  }
  if (form.totalAmount === undefined || form.totalAmount === null) {
    ElMessage.warning('请输入分摊总额')
    return
  }
  if (!Number.isFinite(form.totalAmount) || form.totalAmount <= 0) {
    ElMessage.warning('分摊总额必须大于 0')
    return
  }
  if (form.items.length === 0) {
    ElMessage.warning('至少需要一行分摊目标')
    return
  }
  if (form.items.length > 200) {
    ElMessage.warning('分摊目标行最多 200 行')
    return
  }
  const items: AllocationPreviewItemPayload[] = []
  for (let index = 0; index < form.items.length; index += 1) {
    const item = form.items[index]
    const rowNo = index + 1
    const targetCompanyId = item.targetCompanyId.trim()
    if (targetCompanyId === '') {
      ElMessage.warning(`第 ${rowNo} 行请填写承担公司ID`)
      return
    }
    if (item.targetCostCenter.trim().length > 64) {
      ElMessage.warning(`第 ${rowNo} 行承担成本中心编码不能超过 64 个字符`)
      return
    }
    if (item.targetProjectCode.trim().length > 64) {
      ElMessage.warning(`第 ${rowNo} 行承担项目编码不能超过 64 个字符`)
      return
    }
    if (item.basisValue !== undefined && item.basisValue !== null) {
      if (!Number.isFinite(item.basisValue) || item.basisValue < 0) {
        ElMessage.warning(`第 ${rowNo} 行分摊依据数值必须大于等于 0`)
        return
      }
    }
    if (basisRequired.value) {
      if (item.basisValue === undefined || item.basisValue === null || item.basisValue <= 0) {
        ElMessage.warning(`第 ${rowNo} 行按数量/人数分摊时必须填写大于 0 的分摊依据数值`)
        return
      }
    }
    if (item.ratio !== undefined && item.ratio !== null) {
      if (!Number.isFinite(item.ratio) || item.ratio < 0 || item.ratio > 1) {
        ElMessage.warning(`第 ${rowNo} 行分摊比例必须在 0 到 1 之间`)
        return
      }
    }
    items.push({
      targetCompanyId,
      targetDepartmentId: item.targetDepartmentId.trim() || null,
      targetCostCenter: item.targetCostCenter.trim() || null,
      targetProjectCode: item.targetProjectCode.trim() || null,
      basisValue: item.basisValue ?? null,
      ratio: item.ratio ?? null
    })
  }
  const providedRatioCount = items.filter((item: AllocationPreviewItemPayload) => {
    return item.ratio !== null && item.ratio !== undefined
  }).length
  if (ratioRequired.value && providedRatioCount > 0 && providedRatioCount < items.length) {
    ElMessage.warning('逐行填写比例时每一行都必须填写比例')
    return
  }
  submitting.value = true
  try {
    const preview = await previewAllocationRule({
      id: props.record.id,
      companyId: props.companyId,
      totalAmount: form.totalAmount,
      items
    })
    result.value = preview
    ElMessage.success('试算完成')
  } catch (error) {
    result.value = null
    ElMessage.error(errorText(error, '分摊规则试算失败'))
  } finally {
    submitting.value = false
  }
}

function confirmClose(): void {
  visible.value = false
}
</script>

<template>
  <el-dialog
    v-model="visible"
    title="分摊规则试算预览"
    width="980px"
    top="6vh"
    append-to-body
    :close-on-click-modal="false"
  >
    <el-alert
      type="info"
      :closable="false"
      show-icon
      class="preview-dialog__alert"
      :title="typeHint"
    />

    <el-form label-width="100px" class="preview-dialog__form">
      <el-form-item label="规则">
        <span>
          {{ record?.ruleCode || '—' }} / {{ record?.ruleName || '—' }} / v{{ record?.ruleVersion ?? 1 }}
          （{{ allocationRuleTypeLabel(ruleType) }}）
        </span>
      </el-form-item>
      <el-form-item label="分摊总额" required>
        <el-input-number
          v-model="form.totalAmount"
          :min="0.000001"
          :step="100"
          :precision="6"
          controls-position="right"
          placeholder="必须大于 0，最多 6 位小数"
          style="width: 260px"
          @change="clearResult"
        />
      </el-form-item>
    </el-form>

    <div class="preview-dialog__items-header">
      <span class="preview-dialog__items-title">分摊目标行（{{ form.items.length }} / 200）</span>
      <el-button type="primary" plain size="small" @click="addItem">添加目标行</el-button>
    </div>

    <el-table :data="form.items" border size="small" row-key="index" class="preview-dialog__table">
      <el-table-column label="行号" width="56" align="center">
        <template #default="{ $index }">
          {{ $index + 1 }}
        </template>
      </el-table-column>
      <el-table-column label="承担公司ID *" min-width="140">
        <template #default="{ row }">
          <el-input
            v-model="row.targetCompanyId"
            maxlength="19"
            placeholder="数字ID"
            @input="clearResult"
          />
        </template>
      </el-table-column>
      <el-table-column label="承担部门ID" min-width="130">
        <template #default="{ row }">
          <el-input
            v-model="row.targetDepartmentId"
            maxlength="19"
            placeholder="选填"
            @input="clearResult"
          />
        </template>
      </el-table-column>
      <el-table-column label="成本中心编码" min-width="140">
        <template #default="{ row }">
          <el-input
            v-model="row.targetCostCenter"
            maxlength="64"
            placeholder="选填"
            @input="clearResult"
          />
        </template>
      </el-table-column>
      <el-table-column label="项目编码" min-width="140">
        <template #default="{ row }">
          <el-input
            v-model="row.targetProjectCode"
            maxlength="64"
            placeholder="选填"
            @input="clearResult"
          />
        </template>
      </el-table-column>
      <el-table-column label="依据数值" width="140">
        <template #default="{ row }">
          <el-input-number
            v-model="row.basisValue"
            :min="0"
            :precision="6"
            :controls="false"
            :placeholder="basisRequired ? '>0' : '选填'"
            style="width: 120px"
            @change="clearResult"
          />
        </template>
      </el-table-column>
      <el-table-column v-if="ratioRequired" label="分摊比例(0~1)" width="140">
        <template #default="{ row }">
          <el-input-number
            v-model="row.ratio"
            :min="0"
            :max="1"
            :step="0.1"
            :precision="8"
            :controls="false"
            placeholder="选填"
            style="width: 120px"
            @change="clearResult"
          />
        </template>
      </el-table-column>
      <el-table-column label="操作" width="70" align="center" fixed="right">
        <template #default="{ $index }">
          <el-button link type="danger" size="small" @click="removeItem($index)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <div v-if="result" class="preview-dialog__result">
      <el-descriptions :column="3" border size="small">
        <el-descriptions-item label="规则编码">
          {{ result.ruleCode || '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="规则类型">
          {{ allocationRuleTypeLabel(result.ruleType) }}
        </el-descriptions-item>
        <el-descriptions-item label="规则版本">
          v{{ result.ruleVersion ?? 1 }}
        </el-descriptions-item>
        <el-descriptions-item label="分摊总额">
          {{ result.totalAmount ?? '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="比例合计">
          {{ result.ratioTotal ?? '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="金额合计">
          {{ result.amountTotal ?? '—' }}（{{ result.itemCount ?? result.lines.length }} 行）
        </el-descriptions-item>
      </el-descriptions>
      <el-table :data="result.lines" border size="small" class="preview-dialog__result-table">
        <el-table-column label="行号" prop="lineNo" width="60" align="center" />
        <el-table-column label="承担公司ID" prop="targetCompanyId" min-width="130" />
        <el-table-column label="承担部门ID" min-width="120">
          <template #default="{ row }">
            {{ row.targetDepartmentId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="成本中心" min-width="120">
          <template #default="{ row }">
            {{ row.targetCostCenter || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="项目编码" min-width="120">
          <template #default="{ row }">
            {{ row.targetProjectCode || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="分摊比例" min-width="120">
          <template #default="{ row }">
            {{ row.ratio ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="依据数值" min-width="110">
          <template #default="{ row }">
            {{ row.basisValue ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="分摊金额" min-width="130">
          <template #default="{ row }">
            {{ row.allocatedAmount ?? '—' }}
          </template>
        </el-table-column>
      </el-table>
    </div>

    <template #footer>
      <div class="preview-dialog__footer">
        <el-button @click="confirmClose">关 闭</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">试算预览</el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.preview-dialog__alert {
  margin-bottom: 12px;
}

.preview-dialog__form {
  margin-bottom: 8px;
}

.preview-dialog__items-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.preview-dialog__items-title {
  font-size: 14px;
  font-weight: 600;
}

.preview-dialog__table {
  margin-bottom: 12px;
}

.preview-dialog__result {
  margin-top: 12px;
}

.preview-dialog__result-table {
  margin-top: 8px;
}

.preview-dialog__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
