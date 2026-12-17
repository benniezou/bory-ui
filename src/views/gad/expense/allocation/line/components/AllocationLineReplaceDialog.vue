<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import { replaceAllocationLines } from '@/api/gad/expense/allocation-line'
import type { AllocationLineItemPayload } from '@/types/gad/expense/allocation-line'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

/**
 * 分摊明细整体替换弹窗。
 *
 * - 仅草稿(DRAFT)分摊单允许整批替换；提交项按顺序由后端自动重排 1..n 行号，最多 200 行；
 * - 允许提交空列表（将清空该分摊单全部分摊明细）；整体明细分摊金额合计不得超过分摊单分摊总额；
 * - 每行校验：承担公司必填、比例 0~1≤8 位、依据数值≥0≤6 位、分摊金额>0≤6 位、币种 3 位字母、备注≤1000。
 */
const props = defineProps<{
  modelValue: boolean
  allocationId: string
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

interface ReplaceItemForm {
  targetCompanyId: string
  targetDepartmentId: string
  targetCostCenter: string
  targetProjectCode: string
  allocationRatio: number | undefined
  allocationBasisValue: number | undefined
  allocatedAmount: number | undefined
  currencyCode: string
  lineRemark: string
}

const submitting = ref(false)

const form = reactive<{
  items: ReplaceItemForm[]
  reason: string
}>({
  items: [],
  reason: ''
})

function errorText(error: unknown, fallback: string): string {
  const normalized = normalizeError(error)
  const message = normalized.message || fallback
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

function createEmptyItem(): ReplaceItemForm {
  return {
    targetCompanyId: '',
    targetDepartmentId: '',
    targetCostCenter: '',
    targetProjectCode: '',
    allocationRatio: undefined,
    allocationBasisValue: undefined,
    allocatedAmount: undefined,
    currencyCode: '',
    lineRemark: ''
  }
}

function addItem(): void {
  if (form.items.length >= 200) {
    ElMessage.warning('分摊明细行最多 200 行')
    return
  }
  form.items.push(createEmptyItem())
}

function removeItem(index: number): void {
  form.items.splice(index, 1)
}

watch(
  () => [props.modelValue, props.allocationId] as const,
  ([isVisible]: [boolean, string]) => {
    if (!isVisible) return
    form.items = []
    form.reason = ''
  },
  { immediate: true }
)

async function submit(): Promise<void> {
  if (submitting.value) return
  if (props.companyId === '') {
    ElMessage.warning('缺少公司上下文，无法整体替换')
    return
  }
  if (props.allocationId.trim() === '') {
    ElMessage.warning('缺少分摊单ID')
    return
  }
  if (form.items.length > 200) {
    ElMessage.warning('分摊明细行最多 200 行')
    return
  }
  const items: AllocationLineItemPayload[] = []
  for (let index = 0; index < form.items.length; index += 1) {
    const item = form.items[index]
    const rowNo = index + 1
    const targetCompanyId = item.targetCompanyId.trim()
    if (targetCompanyId === '') {
      ElMessage.warning(`第 ${rowNo} 行请填写承担公司ID`)
      return
    }
    if (!/^\d+$/.test(targetCompanyId)) {
      ElMessage.warning(`第 ${rowNo} 行承担公司ID必须为数字`)
      return
    }
    if (item.targetDepartmentId.trim() !== '' && !/^\d+$/.test(item.targetDepartmentId.trim())) {
      ElMessage.warning(`第 ${rowNo} 行承担部门ID必须为数字`)
      return
    }
    if (item.targetCostCenter.trim().length > 64) {
      ElMessage.warning(`第 ${rowNo} 行成本中心编码不能超过 64 个字符`)
      return
    }
    if (item.targetProjectCode.trim().length > 64) {
      ElMessage.warning(`第 ${rowNo} 行项目编码不能超过 64 个字符`)
      return
    }
    if (item.allocationRatio !== undefined && item.allocationRatio !== null) {
      if (!Number.isFinite(item.allocationRatio) || item.allocationRatio < 0 || item.allocationRatio > 1) {
        ElMessage.warning(`第 ${rowNo} 行分摊比例必须在 0 到 1 之间`)
        return
      }
    }
    if (item.allocationBasisValue !== undefined && item.allocationBasisValue !== null) {
      if (!Number.isFinite(item.allocationBasisValue) || item.allocationBasisValue < 0) {
        ElMessage.warning(`第 ${rowNo} 行分摊依据数值必须大于等于 0`)
        return
      }
    }
    if (item.allocatedAmount === undefined || item.allocatedAmount === null) {
      ElMessage.warning(`第 ${rowNo} 行请填写分摊金额`)
      return
    }
    if (!Number.isFinite(item.allocatedAmount) || item.allocatedAmount <= 0) {
      ElMessage.warning(`第 ${rowNo} 行分摊金额必须大于 0`)
      return
    }
    const currencyCode = item.currencyCode.trim().toUpperCase()
    if (!/^[A-Z]{3}$/.test(currencyCode)) {
      ElMessage.warning(`第 ${rowNo} 行币种必须为 3 位字母代码，如 CNY`)
      return
    }
    if (item.lineRemark.trim().length > 1000) {
      ElMessage.warning(`第 ${rowNo} 行明细备注不能超过 1000 个字符`)
      return
    }
    items.push({
      targetCompanyId,
      targetDepartmentId: item.targetDepartmentId.trim() || null,
      targetCostCenter: item.targetCostCenter.trim() || null,
      targetProjectCode: item.targetProjectCode.trim() || null,
      allocationRatio: item.allocationRatio ?? null,
      allocationBasisValue: item.allocationBasisValue ?? null,
      allocatedAmount: item.allocatedAmount,
      currencyCode,
      lineRemark: item.lineRemark.trim() || null
    })
  }
  if (items.length === 0) {
    try {
      await ElMessageBox.confirm(
        '当前明细列表为空，提交后将清空该分摊单的全部分摊明细，是否继续？',
        '空列表整体替换',
        { type: 'warning', confirmButtonText: '继续提交', cancelButtonText: '取 消' }
      )
    } catch {
      return
    }
  }
  submitting.value = true
  try {
    const count = await replaceAllocationLines({
      companyId: props.companyId,
      allocationId: props.allocationId.trim(),
      items,
      reason: form.reason.trim() || null
    })
    ElMessage.success(`分摊明细已整体替换，共 ${count} 行，分摊单金额已重算`)
    emit('done')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, '整体替换分摊明细失败'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-drawer
    v-model="visible"
    title="整体替换分摊明细"
    size="1080px"
    append-to-body
    :close-on-click-modal="false"
  >
    <div class="replace-dialog">
      <el-alert
        type="warning"
        :closable="false"
        show-icon
        class="replace-dialog__alert"
        title="整体替换会删除当前分摊单的全部旧明细并按以下顺序重新生成（行号自动 1..n）；仅草稿状态允许操作，行数最多 200 行，全部明细金额合计不得超过分摊单分摊总额；若列表为空提交将清空全部明细。"
      />

      <div class="replace-dialog__toolbar">
        <span>所属分摊单ID：{{ allocationId || '—' }}（共 {{ form.items.length }} 行）</span>
        <el-button type="primary" plain size="small" @click="addItem">添加明细行</el-button>
      </div>

      <el-table :data="form.items" border size="small" class="replace-dialog__table">
        <el-table-column label="行号" width="56" align="center">
          <template #default="{ $index }">
            {{ $index + 1 }}
          </template>
        </el-table-column>
        <el-table-column label="承担公司ID *" min-width="130">
          <template #default="{ row }">
            <el-input v-model="row.targetCompanyId" maxlength="19" placeholder="数字ID" />
          </template>
        </el-table-column>
        <el-table-column label="承担部门ID" min-width="120">
          <template #default="{ row }">
            <el-input v-model="row.targetDepartmentId" maxlength="19" placeholder="选填" />
          </template>
        </el-table-column>
        <el-table-column label="成本中心编码" min-width="130">
          <template #default="{ row }">
            <el-input v-model="row.targetCostCenter" maxlength="64" placeholder="选填" />
          </template>
        </el-table-column>
        <el-table-column label="项目编码" min-width="130">
          <template #default="{ row }">
            <el-input v-model="row.targetProjectCode" maxlength="64" placeholder="选填" />
          </template>
        </el-table-column>
        <el-table-column label="分摊比例(0~1)" width="135">
          <template #default="{ row }">
            <el-input-number
              v-model="row.allocationRatio"
              :min="0"
              :max="1"
              :step="0.1"
              :precision="8"
              :controls="false"
              placeholder="选填"
              style="width: 115px"
            />
          </template>
        </el-table-column>
        <el-table-column label="依据数值" width="125">
          <template #default="{ row }">
            <el-input-number
              v-model="row.allocationBasisValue"
              :min="0"
              :precision="6"
              :controls="false"
              placeholder="选填"
              style="width: 105px"
            />
          </template>
        </el-table-column>
        <el-table-column label="分摊金额 *" width="145">
          <template #default="{ row }">
            <el-input-number
              v-model="row.allocatedAmount"
              :min="0.000001"
              :precision="6"
              :controls="false"
              placeholder=">0"
              style="width: 125px"
            />
          </template>
        </el-table-column>
        <el-table-column label="币种 *" width="105">
          <template #default="{ row }">
            <el-input v-model="row.currencyCode" maxlength="3" placeholder="CNY" />
          </template>
        </el-table-column>
        <el-table-column label="明细备注" min-width="150">
          <template #default="{ row }">
            <el-input v-model="row.lineRemark" maxlength="1000" placeholder="选填" />
          </template>
        </el-table-column>
        <el-table-column label="操作" width="70" align="center" fixed="right">
          <template #default="{ $index }">
            <el-button link type="danger" size="small" @click="removeItem($index)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>

      <el-form label-width="100px" class="replace-dialog__reason">
        <el-form-item label="变更原因">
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
      <div class="replace-dialog__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">确认整体替换</el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.replace-dialog {
  padding: 0 8px;
}

.replace-dialog__alert {
  margin-bottom: 12px;
}

.replace-dialog__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.replace-dialog__table {
  margin-bottom: 12px;
}

.replace-dialog__reason {
  margin-top: 4px;
}

.replace-dialog__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
