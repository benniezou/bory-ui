<script setup lang="ts" name="EamInspectionTemplateDialog">
/**
 * 点检模板新增/编辑对话框
 *
 * - 明细引用检查项库（itemId），模板级可覆盖标准值/上下限/必填
 * - 模板编码公司内唯一；已被点检记录引用的模板仅允许停用，不允许删除
 */
import { ElMessage } from 'element-plus'
import type { InspectionTemplateForm, InspectionTemplateItem } from '@/types/api/gad/eam/inspection/inspection'
import { addTemplate, getTemplate, updateTemplate } from '@/api/gad/eam/inspection/inspection'
import TemplateItemEditor from './TemplateItemEditor.vue'

const emit = defineEmits<{ success: [] }>()

const { proxy } = getCurrentInstance() as any

const businessTypeOptions = [
  { label: '生产设备', value: 'EQUIPMENT' },
  { label: '服务器', value: 'SERVER' },
  { label: '电脑', value: 'COMPUTER' },
  { label: '监控', value: 'SURVEILLANCE' },
]
const inspectionTypeOptions = [
  { label: '每班', value: 'SHIFT' },
  { label: '每日', value: 'DAILY' },
  { label: '每周', value: 'WEEKLY' },
  { label: '每月', value: 'MONTHLY' },
]

const visible = ref(false)
const submitting = ref(false)
const loading = ref(false)
const isEdit = ref(false)
const formRef = ref()

const form = reactive({
  id: undefined as string | undefined,
  templateCode: '',
  templateName: '',
  businessType: 'EQUIPMENT',
  inspectionType: 'DAILY',
  templateVersion: 1,
  status: '0',
  description: '',
  version: undefined as number | undefined,
  items: [] as InspectionTemplateItem[],
})

const rules = {
  templateCode: [{ required: true, message: '模板编码不能为空', trigger: 'blur' }],
  templateName: [{ required: true, message: '模板名称不能为空', trigger: 'blur' }],
  businessType: [{ required: true, message: '请选择业务类型', trigger: 'change' }],
  inspectionType: [{ required: true, message: '请选择点检类型', trigger: 'change' }],
  templateVersion: [{ required: true, message: '模板版本号不能为空', trigger: 'blur' }],
}

function resetForm() {
  Object.assign(form, {
    id: undefined,
    templateCode: '',
    templateName: '',
    businessType: 'EQUIPMENT',
    inspectionType: 'DAILY',
    templateVersion: 1,
    status: '0',
    description: '',
    version: undefined,
    items: [],
  })
}

function open(id?: string) {
  visible.value = true
  isEdit.value = !!id
  resetForm()
  nextTick(() => formRef.value?.clearValidate())
  if (id) loadTemplate(id)
}

function loadTemplate(id: string) {
  loading.value = true
  getTemplate(id)
    .then((res) => {
      const data = res.data
      if (!data?.template) return
      Object.assign(form, {
        id: data.template.id,
        templateCode: data.template.templateCode,
        templateName: data.template.templateName,
        businessType: data.template.businessType || 'EQUIPMENT',
        inspectionType: data.template.inspectionType || 'DAILY',
        templateVersion: data.template.templateVersion ?? 1,
        status: data.template.status || '0',
        description: data.template.description,
        version: data.template.version,
        items: (data.items || []).map((item: InspectionTemplateItem) => ({ ...item })),
      })
    })
    .finally(() => {
      loading.value = false
    })
}

function validateItems(): boolean {
  const items = form.items || []
  if (items.length === 0) {
    ElMessage.warning('点检模板至少需要一个检查项')
    return false
  }
  const ids = new Set<string>()
  for (let i = 0; i < items.length; i++) {
    const row = items[i]
    if (!row.itemId) {
      ElMessage.warning(`第 ${i + 1} 个检查项未选择项目库条目`)
      return false
    }
    if (ids.has(row.itemId)) {
      ElMessage.warning(`检查项重复引用同一项目：${row.itemName || row.itemCode || row.itemId}`)
      return false
    }
    ids.add(row.itemId)
  }
  return true
}

function submitForm() {
  formRef.value
    ?.validate()
    .catch(() => false)
    .then((valid: boolean) => {
      if (!valid) return
      if (!validateItems()) return
      submitting.value = true
      // 仅提交持久化字段，剔除项目库展示回填字段
      const items: InspectionTemplateItem[] = (form.items || []).map((row: InspectionTemplateItem, index: number) => ({
        itemId: row.itemId,
        sortOrder: index + 1,
        requiredFlag: row.requiredFlag ?? 1,
        standardValue: row.standardValue || undefined,
        minValue: row.minValue,
        maxValue: row.maxValue,
      }))
      const payload: InspectionTemplateForm = {
        template: {
          id: form.id,
          templateCode: form.templateCode?.trim(),
          templateName: form.templateName?.trim(),
          businessType: form.businessType,
          inspectionType: form.inspectionType,
          templateVersion: form.templateVersion,
          status: form.status,
          description: form.description,
          version: form.version,
        },
        items,
      }
      const action = isEdit.value ? updateTemplate(payload) : addTemplate(payload)
      action
        .then(() => {
          proxy?.$modal.msgSuccess(isEdit.value ? '修改成功' : '新增成功')
          visible.value = false
          emit('success')
        })
        .finally(() => {
          submitting.value = false
        })
    })
}

defineExpose({ open })
</script>

<template>
  <el-dialog v-model="visible" :title="isEdit ? '编辑点检模板' : '新增点检模板'" width="1000px" append-to-body destroy-on-close>
    <el-form ref="formRef" :model="form" :rules="rules" v-loading="loading" label-width="96px">
      <el-row :gutter="16">
        <el-col :span="8">
          <el-form-item label="模板编码" prop="templateCode">
            <el-input v-model="form.templateCode" placeholder="公司内唯一，如 TPL-EQP-01" maxlength="64" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="模板名称" prop="templateName">
            <el-input v-model="form.templateName" placeholder="如：CNC 日常点检" maxlength="128" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="业务类型" prop="businessType">
            <el-select v-model="form.businessType" style="width: 100%">
              <el-option v-for="item in businessTypeOptions" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="点检类型" prop="inspectionType">
            <el-select v-model="form.inspectionType" style="width: 100%">
              <el-option v-for="item in inspectionTypeOptions" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="模板版本" prop="templateVersion">
            <el-input-number v-model="form.templateVersion" :min="1" :step="1" :precision="0" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="状态">
            <el-radio-group v-model="form.status">
              <el-radio value="0">正常</el-radio>
              <el-radio value="1">停用</el-radio>
            </el-radio-group>
          </el-form-item>
        </el-col>
        <el-col :span="24">
          <el-form-item label="说明">
            <el-input v-model="form.description" placeholder="模板用途说明，可选" maxlength="500" />
          </el-form-item>
        </el-col>
      </el-row>

      <el-divider content-position="left">检查项（引用检查项库，模板级可覆盖标准值/上下限）</el-divider>
      <TemplateItemEditor v-model="form.items" />
    </el-form>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="submitForm">保存</el-button>
    </template>
  </el-dialog>
</template>
