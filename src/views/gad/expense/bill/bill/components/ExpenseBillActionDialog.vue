<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  approveExpenseBill,
  cancelExpenseBill,
  closeExpenseBill,
  postExpenseBill,
  rejectExpenseBill,
  returnExpenseBill,
  submitExpenseBill
} from '@/api/gad/expense/bill'
import {
  FINANCE_STATUS_OPTIONS,
  expenseBillStatusLabel,
  expenseTypeLabel,
  type ExpenseBillActionPayload,
  type ExpenseBillActionType,
  type ExpenseBillVO
} from '@/types/gad/expense/bill'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

/**
 * 费用单动作弹窗（提交 / 审核通过 / 驳回 / 退回 / 作废 / 过账 / 关闭）。
 *
 * - submit：仅 DRAFT 允许提交，要求费用单金额与明细合计一致（后端校验），流转 SUBMITTED；
 * - approve：仅 SUBMITTED 允许，审核确认人不得为创建人本人，审核意见选填≤1000，流转 CONFIRMED；
 * - reject：仅 SUBMITTED 允许，驳回人不得为创建人本人，审核意见必填≤1000，流转 REJECTED；
 * - return：仅 SUBMITTED 允许，退回人不得为创建人本人，审核意见必填≤1000，退回 DRAFT 可继续编辑；
 * - cancel：仅 DRAFT/SUBMITTED/REJECTED 允许，流转 CANCELLED 终态；
 * - post：仅 CONFIRMED 允许，可选登记财务状态（FINANCE_STATUSES）与财务凭证号≤128，流转 POSTED；
 * - close：仅 POSTED 允许，流转 CLOSED 终态；
 * - 变更原因选填≤500，空则后端使用默认动作原因。
 */
const props = defineProps<{
  modelValue: boolean
  action: 'submit' | 'approve' | 'reject' | 'return' | 'cancel' | 'post' | 'close'
  record: ExpenseBillVO | null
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

interface ActionMeta {
  title: string
  confirmText: string
  hint: string
  successMessage: string
  danger: boolean
  showComment: boolean
  commentRequired: boolean
  showPost: boolean
}

const ACTION_META: Record<ExpenseBillActionType, ActionMeta> = {
  submit: {
    title: '提交费用单',
    confirmText: '确认提交',
    hint: '仅草稿(DRAFT)状态允许提交；提交前后端校验费用单金额与明细合计一致；提交后状态变更为已提交(SUBMITTED)，等待审核。',
    successMessage: '费用单已提交',
    danger: false,
    showComment: false,
    commentRequired: false,
    showPost: false
  },
  approve: {
    title: '审核通过费用单',
    confirmText: '审核通过',
    hint: '仅已提交(SUBMITTED)状态允许审核通过，审核确认人不得为费用单创建人本人；通过后状态变更为已确认(CONFIRMED)，后续可过账。',
    successMessage: '费用单已审核通过',
    danger: false,
    showComment: true,
    commentRequired: false,
    showPost: false
  },
  reject: {
    title: '驳回费用单',
    confirmText: '确认驳回',
    hint: '仅已提交(SUBMITTED)状态允许驳回，驳回人不得为费用单创建人本人；必须填写审核意见；驳回后状态变更为已驳回(REJECTED)，不可再次提交，只能作废。',
    successMessage: '费用单已驳回',
    danger: true,
    showComment: true,
    commentRequired: true,
    showPost: false
  },
  return: {
    title: '退回费用单修改',
    confirmText: '确认退回',
    hint: '仅已提交(SUBMITTED)状态允许退回修改，退回人不得为费用单创建人本人；必须填写审核意见；退回后状态回到草稿(DRAFT)，可继续编辑并重新提交。',
    successMessage: '费用单已退回修改',
    danger: false,
    showComment: true,
    commentRequired: true,
    showPost: false
  },
  cancel: {
    title: '作废费用单',
    confirmText: '确认作废',
    hint: '仅草稿(DRAFT)/已提交(SUBMITTED)/已驳回(REJECTED)状态允许作废；作废后状态变更为已取消(CANCELLED)终态，不可恢复。',
    successMessage: '费用单已作废',
    danger: true,
    showComment: false,
    commentRequired: false,
    showPost: false
  },
  post: {
    title: '过账费用单',
    confirmText: '确认过账',
    hint: '仅已确认(CONFIRMED)状态允许过账；可选择登记财务状态与财务凭证号（留空保持原值）；过账后状态变更为已过账(POSTED)，可继续关闭。',
    successMessage: '费用单已过账',
    danger: false,
    showComment: false,
    commentRequired: false,
    showPost: true
  },
  close: {
    title: '关闭费用单',
    confirmText: '确认关闭',
    hint: '仅已过账(POSTED)状态允许关闭；关闭后状态变更为已关闭(CLOSED)终态，不可再流转。',
    successMessage: '费用单已关闭',
    danger: false,
    showComment: false,
    commentRequired: false,
    showPost: false
  }
}

function resolveMeta(action: ExpenseBillActionType): ActionMeta {
  return ACTION_META[action]
}

const meta = computed<ActionMeta>(() => resolveMeta(props.action))

const formRef = ref<FormInstance>()
const submitting = ref(false)

const form = reactive({
  reason: '',
  reviewComment: '',
  financeStatus: '',
  financeDocumentNo: ''
})

function validateReviewComment(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (meta.value.commentRequired && text === '') {
    callback(new Error('请填写审核意见'))
    return
  }
  if (text.length > 1000) {
    callback(new Error('审核意见不能超过 1000 个字符'))
    return
  }
  callback()
}

const rules: FormRules = {
  reason: [{ max: 500, message: '变更原因不能超过 500 个字符', trigger: 'blur' }],
  reviewComment: [{ validator: validateReviewComment, trigger: 'blur' }],
  financeDocumentNo: [{ max: 128, message: '财务凭证号不能超过 128 个字符', trigger: 'blur' }]
}

function errorText(error: unknown, fallback: string): string {
  const normalized = normalizeError(error)
  const message = normalized.message || fallback
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

watch(
  () => [props.modelValue, props.action, props.record] as const,
  ([isVisible]: [boolean, ExpenseBillActionType, ExpenseBillVO | null]) => {
    if (!isVisible) return
    form.reason = ''
    form.reviewComment = ''
    form.financeStatus = props.action === 'post' ? (props.record?.financeStatus ?? '') : ''
    form.financeDocumentNo =
      props.action === 'post' ? (props.record?.financeDocumentNo ?? '') : ''
    void Promise.resolve().then(() => formRef.value?.clearValidate())
  },
  { immediate: true }
)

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
  if (!props.record) {
    ElMessage.warning('缺少费用单记录')
    return
  }
  if (props.companyId === '') {
    ElMessage.warning('缺少公司上下文，无法执行操作')
    return
  }
  const action = props.action
  const reviewComment = form.reviewComment.trim()
  if ((action === 'reject' || action === 'return') && reviewComment === '') {
    ElMessage.warning(action === 'reject' ? '驳回必须填写审核意见' : '退回必须填写审核意见')
    return
  }
  const payload: ExpenseBillActionPayload = {
    id: props.record.id,
    companyId: props.companyId,
    reason: form.reason.trim() || null
  }
  if (action === 'approve' || action === 'reject' || action === 'return') {
    payload.reviewComment = reviewComment || null
  }
  if (action === 'post') {
    payload.financeStatus = form.financeStatus || null
    payload.financeDocumentNo = form.financeDocumentNo.trim() || null
  }
  submitting.value = true
  try {
    if (action === 'submit') {
      await submitExpenseBill(payload)
    } else if (action === 'approve') {
      await approveExpenseBill(payload)
    } else if (action === 'reject') {
      await rejectExpenseBill(payload)
    } else if (action === 'return') {
      await returnExpenseBill(payload)
    } else if (action === 'cancel') {
      await cancelExpenseBill(payload)
    } else if (action === 'post') {
      await postExpenseBill(payload)
    } else {
      await closeExpenseBill(payload)
    }
    ElMessage.success(meta.value.successMessage)
    emit('done')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, `${meta.value.title}失败`))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-dialog
    v-model="visible"
    :title="meta.title"
    width="580px"
    append-to-body
    :close-on-click-modal="false"
  >
    <el-alert
      :type="meta.danger ? 'warning' : 'info'"
      :closable="false"
      show-icon
      class="bill-action__alert"
      :title="meta.hint"
    />
    <el-form ref="formRef" :model="form" :rules="rules" label-width="110px">
      <el-form-item label="费用单号">
        <el-input :model-value="record?.expenseNo ?? ''" disabled />
      </el-form-item>
      <el-form-item label="费用标题">
        <el-input :model-value="record?.expenseTitle ?? ''" disabled />
      </el-form-item>
      <el-form-item label="费用类型 / 金额">
        <el-input
          :model-value="`${expenseTypeLabel(record?.expenseType)} / ${record?.grossAmount ?? '0'} ${record?.currencyCode ?? ''}`"
          disabled
        />
      </el-form-item>
      <el-form-item label="当前状态">
        <el-input :model-value="expenseBillStatusLabel(record?.expenseStatus)" disabled />
      </el-form-item>
      <el-form-item v-if="meta.showComment" label="审核意见" prop="reviewComment">
        <el-input
          v-model="form.reviewComment"
          type="textarea"
          :rows="3"
          maxlength="1000"
          show-word-limit
          :placeholder="meta.commentRequired ? '必填，最多 1000 字符' : '选填，最多 1000 字符'"
        />
      </el-form-item>
      <el-form-item v-if="meta.showPost" label="财务状态" prop="financeStatus">
        <el-select
          v-model="form.financeStatus"
          clearable
          placeholder="选填，留空保持当前财务状态"
          style="width: 260px"
        >
          <el-option
            v-for="item in FINANCE_STATUS_OPTIONS"
            :key="item.value"
            :label="item.label"
            :value="item.value"
          />
        </el-select>
      </el-form-item>
      <el-form-item v-if="meta.showPost" label="财务凭证号" prop="financeDocumentNo">
        <el-input
          v-model="form.financeDocumentNo"
          maxlength="128"
          placeholder="选填，最多 128 字符"
        />
      </el-form-item>
      <el-form-item label="变更原因" prop="reason">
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
    <template #footer>
      <div class="bill-action__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button
          :type="meta.danger ? 'danger' : 'primary'"
          :loading="submitting"
          @click="submit"
        >
          {{ meta.confirmText }}
        </el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.bill-action__alert {
  margin-bottom: 12px;
}

.bill-action__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
