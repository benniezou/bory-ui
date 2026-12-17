<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  createReportCategory,
  getReportCategory,
  updateReportCategory
} from '@/api/gad/report/catalog-category'
import {
  REPORT_SCOPE_OPTIONS,
  type ReportCategoryScopeType,
  type ReportCategoryUpsertPayload
} from '@/types/gad/report/catalog-category'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

const props = defineProps<{
  modelValue: boolean
  mode: 'create' | 'edit'
  recordId?: string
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
const title = computed(() => (isEdit.value ? '编辑报表分类' : '新增报表分类'))

interface CategoryFormModel {
  scopeType: ReportCategoryScopeType
  categoryCode: string
  categoryName: string
  parentId: string
  sortOrder: number
  remark: string
  reason: string
}

const formRef = ref<FormInstance>()
const loading = ref(false)
const submitting = ref(false)
const loadedCompanyId = ref<string | null>(null)
let detailSeq = 0

const form = reactive<CategoryFormModel>({
  scopeType: 'COMPANY',
  categoryCode: '',
  categoryName: '',
  parentId: '',
  sortOrder: 0,
  remark: '',
  reason: ''
})

function resetForm(): void {
  loadedCompanyId.value = null
  Object.assign(form, {
    scopeType: 'COMPANY' as ReportCategoryScopeType,
    categoryCode: '',
    categoryName: '',
    parentId: '',
    sortOrder: 0,
    remark: '',
    reason: ''
  })
}

function errorText(error: unknown, fallback: string): string {
  const normalized = normalizeError(error)
  const message = normalized.message || fallback
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

function validateParentId(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (text === '' || text === '0') {
    callback()
    return
  }
  if (!/^[1-9]\d*$/.test(text)) {
    callback(new Error('上级分类ID必须为正整数（留空或 0 表示根分类）'))
    return
  }
  if (isEdit.value && props.recordId && text === String(props.recordId)) {
    callback(new Error('上级分类不能为分类自身'))
    return
  }
  callback()
}

function validateSortOrder(
  _rule: unknown,
  value: number | undefined,
  callback: (error?: string | Error) => void
): void {
  const resolved = value ?? 0
  if (!Number.isInteger(resolved) || resolved < 0) {
    callback(new Error('排序必须为不小于 0 的整数'))
    return
  }
  callback()
}

const rules: FormRules = {
  scopeType: [{ required: true, message: '请选择归属范围', trigger: 'change' }],
  categoryCode: [
    { required: true, message: '请输入分类编码', trigger: 'blur' },
    { max: 64, message: '分类编码不能超过 64 个字符', trigger: 'blur' }
  ],
  categoryName: [
    { required: true, message: '请输入分类名称', trigger: 'blur' },
    { max: 128, message: '分类名称不能超过 128 个字符', trigger: 'blur' }
  ],
  parentId: [{ validator: validateParentId, trigger: 'blur' }],
  sortOrder: [{ validator: validateSortOrder, trigger: 'change' }],
  remark: [{ max: 1000, message: '备注不能超过 1000 个字符', trigger: 'blur' }],
  reason: [{ max: 1000, message: '操作原因不能超过 1000 个字符', trigger: 'blur' }]
}

async function loadEditDetail(): Promise<void> {
  if (!props.recordId) {
    throw new Error('编辑模式缺少报表分类ID')
  }
  if (props.companyId.trim() === '') {
    throw new Error('缺少公司上下文，无法加载报表分类详情')
  }
  const seq = detailSeq + 1
  detailSeq = seq
  loading.value = true
  try {
    const detail = await getReportCategory(props.recordId, props.companyId)
    if (seq !== detailSeq) return
    loadedCompanyId.value = detail.companyId ?? null
    Object.assign(form, {
      scopeType: (detail.scopeType || 'COMPANY') as ReportCategoryScopeType,
      categoryCode: detail.categoryCode ?? '',
      categoryName: detail.categoryName ?? '',
      parentId: detail.parentId ?? '',
      sortOrder: detail.sortOrder ?? 0,
      remark: detail.remark ?? '',
      reason: ''
    })
    await nextTick(() => formRef.value?.clearValidate())
  } catch (error) {
    if (seq !== detailSeq) return
    ElMessage.error(errorText(error, '报表分类详情加载失败'))
    visible.value = false
  } finally {
    if (seq === detailSeq) loading.value = false
  }
}

watch(
  () => [props.modelValue, props.mode, props.recordId, props.companyId] as const,
  async (
    [isVisible, mode]: [boolean, 'create' | 'edit', string | undefined, string]
  ) => {
    if (!isVisible) {
      detailSeq += 1
      loading.value = false
      return
    }
    resetForm()
    await nextTick()
    formRef.value?.clearValidate()
    if (props.companyId.trim() === '') {
      ElMessage.warning('缺少公司上下文，无法保存报表分类')
      visible.value = false
      return
    }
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
  const scopeType = form.scopeType
  const targetCompanyId = scopeType === 'GROUP'
    ? null
    : isEdit.value
      ? loadedCompanyId.value
      : props.companyId
  if (scopeType === 'COMPANY' && (targetCompanyId === null || targetCompanyId.trim() === '')) {
    ElMessage.warning('缺少公司上下文，无法保存公司专属分类')
    return
  }
  submitting.value = true
  try {
    const payload: ReportCategoryUpsertPayload = {
      scopeType,
      companyId: targetCompanyId,
      categoryCode: form.categoryCode.trim(),
      categoryName: form.categoryName.trim(),
      parentId: form.parentId.trim() || null,
      sortOrder: form.sortOrder ?? 0,
      remark: form.remark.trim() || null,
      reason: form.reason.trim() || null
    }
    if (isEdit.value) {
      if (!props.recordId) throw new Error('缺少报表分类ID')
      await updateReportCategory(props.recordId, payload)
      ElMessage.success('报表分类已更新')
    } else {
      await createReportCategory(payload)
      ElMessage.success('报表分类已创建')
    }
    emit('saved')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, '保存报表分类失败'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-drawer
    v-model="visible"
    :title="title"
    size="640px"
    append-to-body
    :close-on-click-modal="false"
  >
    <div v-loading="loading" class="report-category-form">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="report-category-form__alert"
        title="集团公共分类对所有公司可见；公司专属分类仅归属公司可用。分类编码与归属范围创建后不可修改，上级分类须与当前分类同归属范围。"
      />

      <el-form ref="formRef" :model="form" :rules="rules" label-width="110px">
        <el-form-item label="归属范围" prop="scopeType">
          <el-select v-model="form.scopeType" :disabled="isEdit" style="width: 220px">
            <el-option
              v-for="item in REPORT_SCOPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="分类编码" prop="categoryCode">
          <el-input
            v-model="form.categoryCode"
            :disabled="isEdit"
            maxlength="64"
            placeholder="请输入分类编码（同归属范围唯一）"
          />
        </el-form-item>
        <el-form-item label="分类名称" prop="categoryName">
          <el-input v-model="form.categoryName" maxlength="128" placeholder="请输入分类名称" />
        </el-form-item>
        <el-form-item label="上级分类ID" prop="parentId">
          <el-input
            v-model="form.parentId"
            maxlength="19"
            placeholder="选填，留空或 0 表示根分类"
            style="width: 260px"
          />
        </el-form-item>
        <el-form-item label="排序" prop="sortOrder">
          <el-input-number
            v-model="form.sortOrder"
            :min="0"
            :step="1"
            step-strictly
            controls-position="right"
            style="width: 180px"
          />
        </el-form-item>
        <el-form-item label="备注" prop="remark">
          <el-input
            v-model="form.remark"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="选填"
          />
        </el-form-item>
        <el-form-item label="操作原因" prop="reason">
          <el-input
            v-model="form.reason"
            type="textarea"
            :rows="2"
            maxlength="1000"
            show-word-limit
            placeholder="选填，记录本次操作原因"
          />
        </el-form-item>
      </el-form>
    </div>

    <template #footer>
      <div class="report-category-form__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          {{ isEdit ? '保存修改' : '新增分类' }}
        </el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.report-category-form {
  padding: 0 12px;
}

.report-category-form__alert {
  margin-bottom: 12px;
}

.report-category-form__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
