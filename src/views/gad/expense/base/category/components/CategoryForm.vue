<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  createExpenseCategory,
  getExpenseCategory,
  updateExpenseCategory
} from '@/api/gad/expense/category'
import {
  EXPENSE_NATURE_OPTIONS,
  YES_NO_FLAG_OPTIONS,
  expenseCategoryStatusLabel,
  type ExpenseCategoryVO
} from '@/types/gad/expense/category'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

/**
 * 费用分类新增 / 编辑抽屉。
 *
 * - 新建：categoryCode 公司内唯一≤64、categoryName≤128、expenseNature 默认 OPERATING（OPERATING/CAPITAL/OTHER）、
 *   defaultTaxRate 选填 0~1≤4 位小数、requiresInvoice/requiresBudget 仅 0/1（默认 0）、sortOrder ≥0 整数（默认 0）、
 *   remark≤1000；创建默认 ACTIVE（不提交 status）；
 * - 编辑：categoryCode 不可变更、状态请走启停接口（不提交 status）；停用分类被引用时禁止修改；
 *   变更上级要求无下级且不得成环，层级最多 20 层。
 */
const props = defineProps<{
  modelValue: boolean
  mode: 'create' | 'edit'
  categoryId?: string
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
const title = computed(() => (isEdit.value ? '编辑费用分类' : '新增费用分类'))

interface CategoryFormModel {
  categoryCode: string
  categoryName: string
  parentId: string
  expenseNature: string
  defaultTaxRate: number | undefined
  requiresInvoice: number
  requiresBudget: number
  sortOrder: number | undefined
  remark: string
  reason: string
}

const formRef = ref<FormInstance>()
const loading = ref(false)
const submitting = ref(false)
const record = ref<ExpenseCategoryVO | null>(null)
let detailSeq = 0

const form = reactive<CategoryFormModel>({
  categoryCode: '',
  categoryName: '',
  parentId: '',
  expenseNature: 'OPERATING',
  defaultTaxRate: undefined,
  requiresInvoice: 0,
  requiresBudget: 0,
  sortOrder: 0,
  remark: '',
  reason: ''
})

function resetForm(): void {
  Object.assign(form, {
    categoryCode: '',
    categoryName: '',
    parentId: '',
    expenseNature: 'OPERATING',
    defaultTaxRate: undefined,
    requiresInvoice: 0,
    requiresBudget: 0,
    sortOrder: 0,
    remark: '',
    reason: ''
  })
  record.value = null
}

function errorText(error: unknown, fallback: string): string {
  const normalized = normalizeError(error)
  const message = normalized.message || fallback
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

const rules: FormRules = {
  categoryCode: [
    { required: true, message: '请输入费用分类编码', trigger: 'blur' },
    { max: 64, message: '费用分类编码不能超过 64 个字符', trigger: 'blur' }
  ],
  categoryName: [
    { required: true, message: '请输入费用分类名称', trigger: 'blur' },
    { max: 128, message: '费用分类名称不能超过 128 个字符', trigger: 'blur' }
  ],
  parentId: [{ pattern: /^\d*$/, message: '上级分类ID必须为数字', trigger: 'blur' }],
  expenseNature: [{ required: true, message: '请选择费用性质', trigger: 'change' }],
  remark: [{ max: 1000, message: '备注不能超过 1000 个字符', trigger: 'blur' }],
  reason: [{ max: 500, message: '变更原因不能超过 500 个字符', trigger: 'blur' }]
}

async function loadEditDetail(): Promise<void> {
  if (!props.categoryId) {
    throw new Error('编辑模式缺少费用分类 ID')
  }
  const seq = detailSeq + 1
  detailSeq = seq
  loading.value = true
  try {
    const detail = await getExpenseCategory(props.categoryId, props.companyId)
    if (seq !== detailSeq) return
    record.value = detail
    Object.assign(form, {
      categoryCode: detail.categoryCode ?? '',
      categoryName: detail.categoryName ?? '',
      parentId: detail.parentId ?? '',
      expenseNature: detail.expenseNature ?? 'OPERATING',
      defaultTaxRate:
        detail.defaultTaxRate === null || detail.defaultTaxRate === undefined
          ? undefined
          : Number(detail.defaultTaxRate),
      requiresInvoice: detail.requiresInvoice ?? 0,
      requiresBudget: detail.requiresBudget ?? 0,
      sortOrder: detail.sortOrder ?? 0,
      remark: detail.remark ?? '',
      reason: ''
    })
    await nextTick(() => formRef.value?.clearValidate())
  } catch (error) {
    if (seq !== detailSeq) return
    ElMessage.error(errorText(error, '费用分类详情加载失败'))
    visible.value = false
  } finally {
    if (seq === detailSeq) loading.value = false
  }
}

watch(
  () => [props.modelValue, props.mode, props.categoryId] as const,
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
    ElMessage.warning('缺少公司上下文，无法保存费用分类')
    return
  }
  if (form.defaultTaxRate !== undefined && form.defaultTaxRate !== null) {
    if (!Number.isFinite(form.defaultTaxRate) || form.defaultTaxRate < 0 || form.defaultTaxRate > 1) {
      ElMessage.warning('默认税率必须在 0 到 1 之间')
      return
    }
  }
  if (form.sortOrder !== undefined && form.sortOrder !== null) {
    if (!Number.isInteger(form.sortOrder) || form.sortOrder < 0) {
      ElMessage.warning('排序号必须为大于等于 0 的整数')
      return
    }
  }
  const parentId = form.parentId.trim()
  if (parentId !== '' && !/^\d+$/.test(parentId)) {
    ElMessage.warning('上级分类ID必须为数字')
    return
  }
  const payload = {
    companyId: props.companyId,
    categoryCode: form.categoryCode.trim(),
    categoryName: form.categoryName.trim(),
    parentId: parentId || null,
    expenseNature: form.expenseNature,
    defaultTaxRate: form.defaultTaxRate ?? null,
    requiresInvoice: form.requiresInvoice,
    requiresBudget: form.requiresBudget,
    sortOrder: form.sortOrder ?? 0,
    remark: form.remark.trim() || null,
    reason: form.reason.trim() || null
  }
  submitting.value = true
  try {
    if (isEdit.value) {
      if (!props.categoryId) throw new Error('缺少费用分类 ID')
      await updateExpenseCategory(props.categoryId, payload)
      ElMessage.success('费用分类已更新')
    } else {
      const newId = await createExpenseCategory(payload)
      ElMessage.success(`费用分类已创建（ID：${newId}），状态为启用`)
    }
    emit('saved')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, '保存费用分类失败'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-drawer
    v-model="visible"
    :title="title"
    size="660px"
    append-to-body
    :close-on-click-modal="false"
  >
    <div v-loading="loading" class="category-form">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="category-form__alert"
        title="分类编码同公司内唯一且创建后不可修改；新增默认为启用(ACTIVE)，启停请通过列表页操作；停用分类被费用政策/费用单/明细引用时禁止修改与停用；变更上级要求无下级且不得成环（最多 20 层）。"
      />

      <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
        <el-form-item label="分类编码" prop="categoryCode">
          <el-input
            v-model="form.categoryCode"
            :disabled="isEdit"
            maxlength="64"
            placeholder="如 TRAVEL / OFFICE"
          />
          <p v-if="isEdit" class="category-form__hint">费用分类编码创建后不允许修改。</p>
        </el-form-item>

        <el-form-item label="分类名称" prop="categoryName">
          <el-input v-model="form.categoryName" maxlength="128" placeholder="请输入分类名称" />
        </el-form-item>

        <el-form-item label="上级分类ID" prop="parentId">
          <el-input
            v-model="form.parentId"
            maxlength="19"
            placeholder="选填，同公司上级分类数字ID"
            style="width: 260px"
          />
          <p class="category-form__hint">
            留空表示顶级分类；上级分类须存在且同公司，不能选择自身或其下级；存在下级分类时不允许调整上级。
          </p>
        </el-form-item>

        <el-form-item label="费用性质" prop="expenseNature">
          <el-select v-model="form.expenseNature" placeholder="请选择费用性质" style="width: 220px">
            <el-option
              v-for="item in EXPENSE_NATURE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>

        <el-form-item label="默认税率" prop="defaultTaxRate">
          <el-input-number
            v-model="form.defaultTaxRate"
            :min="0"
            :max="1"
            :step="0.01"
            :precision="4"
            :controls="false"
            placeholder="选填，0~1，最多 4 位小数"
            style="width: 260px"
          />
        </el-form-item>

        <el-form-item label="要求发票" prop="requiresInvoice">
          <el-select v-model="form.requiresInvoice" style="width: 160px">
            <el-option
              v-for="item in YES_NO_FLAG_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>

        <el-form-item label="要求预算控制" prop="requiresBudget">
          <el-select v-model="form.requiresBudget" style="width: 160px">
            <el-option
              v-for="item in YES_NO_FLAG_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>

        <el-form-item label="排序号" prop="sortOrder">
          <el-input-number
            v-model="form.sortOrder"
            :min="0"
            :step="1"
            :precision="0"
            controls-position="right"
            style="width: 200px"
          />
          <p class="category-form__hint">大于等于 0 的整数，默认 0；列表按排序号升序展示。</p>
        </el-form-item>

        <el-form-item v-if="isEdit" label="当前状态">
          <el-input :model-value="expenseCategoryStatusLabel(record?.status)" disabled />
          <p class="category-form__hint">分类状态请通过列表页「启用/停用」操作维护。</p>
        </el-form-item>

        <el-form-item label="备注" prop="remark">
          <el-input
            v-model="form.remark"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="选填，最多 1000 字符"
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
    </div>

    <template #footer>
      <div class="category-form__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          {{ isEdit ? '保存修改' : '新增分类' }}
        </el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.category-form {
  padding: 0 12px;
}

.category-form__alert {
  margin-bottom: 12px;
}

.category-form__hint {
  margin: 4px 0 0;
  width: 100%;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.category-form__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
