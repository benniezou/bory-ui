<script setup lang="ts" name="AssetTemplateDialog">
/**
 * 点检模板新增/编辑对话框
 *
 * - 明细整单提交（编辑时为整体替换），至少保留一个检查项
 * - 模板编码公司内唯一；已被点检记录引用的模板仅允许停用，不允许删除
 */
import { ElMessage } from 'element-plus'
import type { AssetInspectionTemplateForm, AssetInspectionTemplateItem } from '@/types/api/asset/inspection'
import { addTemplate, getTemplate, updateTemplate } from '@/api/asset/inspection'
import TemplateItemEditor from './TemplateItemEditor.vue'

const emit = defineEmits<{ success: [] }>()

const { proxy } = getCurrentInstance()
const { erp_asset_category, erp_asset_inspection_cycle } = useDict(
  'erp_asset_category',
  'erp_asset_inspection_cycle',
)

const visible = ref(false)
const submitting = ref(false)
const loading = ref(false)
const isEdit = ref(false)
const formRef = ref()

const form = reactive<AssetInspectionTemplateForm>({
  id: undefined,
  templateCode: '',
  templateName: '',
  assetCategory: undefined,
  cycleType: undefined,
  status: '0',
  remark: '',
  items: [],
})

const rules = {
  templateCode: [{ required: true, message: '模板编码不能为空', trigger: 'blur' }],
  templateName: [{ required: true, message: '模板名称不能为空', trigger: 'blur' }],
  assetCategory: [{ required: true, message: '适用资产大类不能为空', trigger: 'change' }],
  cycleType: [{ required: true, message: '点检周期不能为空', trigger: 'change' }],
}

function resetForm() {
  Object.assign(form, {
    id: undefined,
    templateCode: '',
    templateName: '',
    assetCategory: undefined,
    cycleType: undefined,
    status: '0',
    remark: '',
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
      if (!data) return
      Object.assign(form, {
        id: data.id,
        templateCode: data.templateCode,
        templateName: data.templateName,
        assetCategory: data.assetCategory,
        cycleType: data.cycleType,
        status: data.status || '0',
        remark: data.remark,
        items: (data.items || []).map((item: AssetInspectionTemplateItem) => ({ ...item })),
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
  const names = new Set<string>()
  for (let i = 0; i < items.length; i++) {
    const row = items[i]
    const name = row.itemName?.trim()
    if (!name) {
      ElMessage.warning(`第 ${i + 1} 个检查项未填写名称`)
      return false
    }
    if (names.has(name)) {
      ElMessage.warning(`检查项名称重复：${name}`)
      return false
    }
    names.add(name)
    if (!row.valueType) {
      ElMessage.warning(`第 ${i + 1} 个检查项未选择值类型`)
      return false
    }
    if (
      row.valueType === 'NUMERIC' &&
      row.lowerLimit != null &&
      row.upperLimit != null &&
      Number(row.lowerLimit) > Number(row.upperLimit)
    ) {
      ElMessage.warning(`检查项「${name}」下限不能大于上限`)
      return false
    }
  }
  return true
}

function submitForm() {
  formRef.value
    .validate()
    .catch(() => false)
    .then((valid: boolean) => {
      if (!valid) return
      if (!validateItems()) return
      submitting.value = true
      const payload: AssetInspectionTemplateForm = {
        id: form.id,
        templateCode: form.templateCode?.trim(),
        templateName: form.templateName?.trim(),
        assetCategory: form.assetCategory,
        cycleType: form.cycleType,
        status: form.status,
        remark: form.remark,
        items: (form.items || []).map((row: AssetInspectionTemplateItem, index: number) => ({
          id: row.id,
          itemName: row.itemName?.trim(),
          checkMethod: row.checkMethod,
          valueType: row.valueType,
          lowerLimit: row.valueType === 'NUMERIC' ? row.lowerLimit : undefined,
          upperLimit: row.valueType === 'NUMERIC' ? row.upperLimit : undefined,
          unit: row.valueType === 'NUMERIC' ? row.unit : undefined,
          sortOrder: index + 1,
        })),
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
  <el-dialog v-model="visible" :title="isEdit ? '编辑点检模板' : '新增点检模板'" width="980px" append-to-body>
    <el-form ref="formRef" :model="form" :rules="rules" v-loading="loading" label-width="110px">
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
          <el-form-item label="适用大类" prop="assetCategory">
            <el-select v-model="form.assetCategory" placeholder="请选择" style="width: 100%">
              <el-option v-for="item in erp_asset_category" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="点检周期" prop="cycleType">
            <el-select v-model="form.cycleType" placeholder="请选择" style="width: 100%">
              <el-option v-for="item in erp_asset_inspection_cycle" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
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
        <el-col :span="8">
          <el-form-item label="备注">
            <el-input v-model="form.remark" placeholder="可选" maxlength="500" />
          </el-form-item>
        </el-col>
      </el-row>

      <el-divider content-position="left">检查项</el-divider>
      <TemplateItemEditor v-model="form.items" />
    </el-form>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="submitForm">保存</el-button>
    </template>
  </el-dialog>
</template>
