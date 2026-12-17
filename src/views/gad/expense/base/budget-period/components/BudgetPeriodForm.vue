<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  createBudgetPeriod,
  getBudgetPeriod,
  updateBudgetPeriod
} from '@/api/gad/expense/budget-period'
import {
  BUDGET_PERIOD_TYPE_OPTIONS,
  budgetPeriodStatusLabel,
  type BudgetPeriodVO
} from '@/types/gad/expense/budget-period'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

/**
 * 费用预算期间新增 / 编辑抽屉。
 *
 * - 新建：periodCode 公司内唯一≤32、periodName≤128、periodType 必填 MONTH/QUARTER/YEAR、
 *   startDate/endDate 必填且 endDate≥startDate、同公司日期区间不可重叠；状态固定 OPEN（不提交 status）；
 * - 编辑：仅 OPEN 可改，periodCode 不可变更，同样校验日期区间与重叠。
 */
const props = defineProps<{
  modelValue: boolean
  mode: 'create' | 'edit'
  periodId?: string
  companyId: string
}>()

const emit = defineEmits<{
  'update:modelValue': [visible: boolean]
  saved: []
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value)
})

const isEdit = computed(() => props.mode === 'edit')
const title = computed(() => (isEdit.value ? '编辑预算期间' : '新增预算期间'))

interface PeriodFormModel {
  periodCode: string
  periodName: string
  periodType: string
  startDate: string
  endDate: string
  reason: string
}

const formRef = ref<FormInstance>()
const loading = ref(false)
const submitting = ref(false)
const record = ref<BudgetPeriodVO | null>(null)
let detailSeq = 0

const form = reactive<PeriodFormModel>({
  periodCode: '',
  periodName: '',
  periodType: 'MONTH',
  startDate: '',
  endDate: '',
  reason: ''
})

function resetForm(): void {
  Object.assign(form, {
    periodCode: '',
    periodName: '',
    periodType: 'MONTH',
    startDate: '',
    endDate: '',
    reason: ''
  })
  record.value = null
}

function errorText(error: unknown, fallback: string): string {
  const normalized = normalizeError(error)
  const message = normalized.message || fallback
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

function validateEndDate(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const end = (value ?? '').trim()
  const start = form.startDate.trim()
  if (end === '') {
    callback(new Error('请选择结束日期'))
    return
  }
  if (start !== '' && end < start) {
    callback(new Error('结束日期不能早于开始日期'))
    return
  }
  callback()
}

const rules: FormRules = {
  periodCode: [
    { required: true, message: '请输入期间编码', trigger: 'blur' },
    { max: 32, message: '期间编码不能超过 32 个字符', trigger: 'blur' }
  ],
  periodName: [
    { required: true, message: '请输入期间名称', trigger: 'blur' },
    { max: 128, message: '期间名称不能超过 128 个字符', trigger: 'blur' }
  ],
  periodType: [{ required: true, message: '请选择期间类型', trigger: 'change' }],
  startDate: [{ required: true, message: '请选择开始日期', trigger: 'change' }],
  endDate: [{ validator: validateEndDate, trigger: 'change' }],
  reason: [{ max: 500, message: '变更原因不能超过 500 个字符', trigger: 'blur' }]
}

async function loadEditDetail(): Promise<void> {
  if (!props.periodId) {
    throw new Error('编辑模式缺少预算期间 ID')
  }
  const seq = detailSeq + 1
  detailSeq = seq
  loading.value = true
  try {
    const detail = await getBudgetPeriod(props.periodId, props.companyId)
    if (seq !== detailSeq) return
    record.value = detail
    Object.assign(form, {
      periodCode: detail.periodCode ?? '',
      periodName: detail.periodName ?? '',
      periodType: detail.periodType ?? 'MONTH',
      startDate: detail.startDate ?? '',
      endDate: detail.endDate ?? '',
      reason: ''
    })
    await nextTick(() => formRef.value?.clearValidate())
  } catch (error) {
    if (seq !== detailSeq) return
    ElMessage.error(errorText(error, '预算期间详情加载失败'))
    visible.value = false
  } finally {
    if (seq === detailSeq) loading.value = false
  }
}

watch(
  () => [props.modelValue, props.mode, props.periodId] as const,
  async ([isVisible, mode]: [boolean, 'create' | 'edit', string | undefined]) => {
    if (!isVisible) {
      detailSeq += 1
      loading.value = false
      return
    }
    resetForm()
    await nextTick()
    formRef.value?.clearValidate()
    if (mode === 'edit') {
      await loadEditDetail()
    }
  },
  { immediate: true }
)

watch(
  () => form.startDate,
  () => {
    void nextTick(() => formRef.value?.clearValidate(['endDate']))
  }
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
  if (props.companyId === '') {
    ElMessage.warning('缺少公司上下文，无法保存预算期间')
    return
  }
  if (form.startDate !== '' && form.endDate !== '' && form.endDate < form.startDate) {
    ElMessage.warning('结束日期不能早于开始日期')
    return
  }
  const payload = {
    companyId: props.companyId,
    periodCode: form.periodCode.trim(),
    periodName: form.periodName.trim(),
    periodType: form.periodType,
    startDate: form.startDate,
    endDate: form.endDate,
    reason: form.reason.trim() || null
  }
  submitting.value = true
  try {
    if (isEdit.value) {
      if (!props.periodId) throw new Error('缺少预算期间 ID')
      await updateBudgetPeriod(props.periodId, payload)
      ElMessage.success('预算期间已更新')
    } else {
      const newId = await createBudgetPeriod(payload)
      ElMessage.success(`预算期间已创建（ID：${newId}），状态为开放`)
    }
    emit('saved')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, '保存预算期间失败'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-drawer
    v-model="visible"
    :title="title"
    size="620px"
    append-to-body
    :close-on-click-modal="false"
  >
    <div v-loading="loading" class="period-form">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="period-form__alert"
        title="期间编码同公司内唯一且创建后不可修改；新建默认开放(OPEN)；同公司内预算期间日期区间不可重叠；关闭后不可修改。"
      />

      <el-form ref="formRef" :model="form" :rules="rules" label-width="110px">
        <el-form-item label="期间编码" prop="periodCode">
          <el-input
            v-model="form.periodCode"
            :disabled="isEdit"
            maxlength="32"
            placeholder="如 2026-01 或 2026Q1"
          />
          <p v-if="isEdit" class="period-form__hint">预算期间编码创建后不允许修改。</p>
        </el-form-item>

        <el-form-item label="期间名称" prop="periodName">
          <el-input v-model="form.periodName" maxlength="128" placeholder="请输入期间名称" />
        </el-form-item>

        <el-form-item label="期间类型" prop="periodType">
          <el-select v-model="form.periodType" placeholder="请选择期间类型" style="width: 220px">
            <el-option
              v-for="item in BUDGET_PERIOD_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>

        <el-form-item label="开始日期" prop="startDate">
          <el-date-picker
            v-model="form.startDate"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="请选择开始日期"
            style="width: 220px"
          />
        </el-form-item>

        <el-form-item label="结束日期" prop="endDate">
          <el-date-picker
            v-model="form.endDate"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="请选择结束日期"
            style="width: 220px"
          />
        </el-form-item>

        <el-form-item v-if="isEdit" label="当前状态">
          <el-input :model-value="budgetPeriodStatusLabel(record?.periodStatus)" disabled />
          <p class="period-form__hint">预算期间状态请通过列表页「关闭」操作维护。</p>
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
    </div>

    <template #footer>
      <div class="period-form__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          {{ isEdit ? '保存修改' : '新增预算期间' }}
        </el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.period-form {
  padding: 0 12px;
}

.period-form__alert {
  margin-bottom: 12px;
}

.period-form__hint {
  margin: 4px 0 0;
  width: 100%;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.period-form__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
