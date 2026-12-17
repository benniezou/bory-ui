<script setup lang="ts" name="TemplateFormDialog">
/**
 * 打印模板新增/修改对话框
 *
 * - 只有草稿可改；已批准/已作废版本以只读方式查看（受控文件不允许改历史版本）
 * - 版本号由服务端生成，这里不出现
 * - HTML 片段是渲染用产物；列表页「设计」按钮打开可视化设计器并回写 htmlContent + designJson
 */
import type { PrintTemplate } from '@/types/api/print/template'
import { PRINT_BIZ_TYPES } from '@/types/api/print/template'
import { addTemplate, updateTemplate } from '@/api/print/template'

const emit = defineEmits<{ success: [] }>()
const { proxy } = getCurrentInstance()

const visible = ref(false)
const readonly = ref(false)
const submitting = ref(false)
const formRef = ref()
const form = ref<PrintTemplate>({})
const isEdit = computed(() => !!form.value.id)

const rules = reactive({
  templateCode: [{ required: true, message: '模板编码不能为空', trigger: 'blur' }],
  templateName: [{ required: true, message: '模板名称不能为空', trigger: 'blur' }],
  bizType: [{ required: true, message: '请选择业务类型', trigger: 'change' }],
  templateType: [{ required: true, message: '请选择模板类型', trigger: 'change' }]
})

const title = computed(() => {
  if (readonly.value) return '查看模板'
  return isEdit.value ? '修改模板草稿' : '新增模板草稿'
})

function blank(): PrintTemplate {
  return {
    templateCode: '',
    templateName: '',
    bizType: 'PURCHASE_ORDER',
    templateType: 'H',
    paperSize: 'A4',
    widthMm: 210,
    heightMm: 297,
    htmlContent: '',
    remark: ''
  }
}

function open(row?: PrintTemplate, viewOnly = false): void {
  readonly.value = viewOnly
  form.value = row ? { ...row } : blank()
  visible.value = true
  nextTick(() => formRef.value?.clearValidate())
}

function submit(): void {
  formRef.value?.validate((valid: boolean) => {
    if (!valid || readonly.value) return
    submitting.value = true
    const action = isEdit.value ? updateTemplate(form.value) : addTemplate(form.value)
    action
      .then(() => {
        proxy.$modal.msgSuccess(isEdit.value ? '修改成功' : '新增成功')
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
  <el-dialog v-model="visible" :title="title" width="760px" append-to-body :close-on-click-modal="false">
    <el-form ref="formRef" :model="form" :rules="rules" label-width="96px" :disabled="readonly">
      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item label="模板编码" prop="templateCode">
            <el-input v-model="form.templateCode" :disabled="readonly || isEdit" placeholder="如 PO_PRINT_A4" maxlength="64" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="模板名称" prop="templateName">
            <el-input v-model="form.templateName" placeholder="如 采购订单打印模板" maxlength="128" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="业务类型" prop="bizType">
            <el-select v-model="form.bizType" placeholder="请选择业务类型" style="width: 100%">
              <el-option v-for="item in PRINT_BIZ_TYPES" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="模板类型" prop="templateType">
            <el-select v-model="form.templateType" style="width: 100%">
              <el-option label="XHTML 内嵌模板" value="H" />
              <el-option label="Word 模板（.docx）" value="D" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="纸张规格">
            <el-input v-model="form.paperSize" placeholder="如 A4 / 100x150 标签纸" maxlength="64" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="宽(mm)" label-width="72px">
            <el-input-number v-model="form.widthMm" :min="1" :max="2000" :precision="0" controls-position="right" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="高(mm)" label-width="72px">
            <el-input-number v-model="form.heightMm" :min="1" :max="2000" :precision="0" controls-position="right" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col v-if="isEdit" :span="12">
          <el-form-item label="版本 / 状态">
            <span class="meta-text">
              v{{ form.version ?? 1 }} ・
              {{ form.stat === '0' ? '草稿' : form.stat === '1' ? '已批准' : '已作废' }}
            </span>
          </el-form-item>
        </el-col>
        <el-col :span="24">
          <el-form-item label="HTML 片段">
            <el-input
              v-model="form.htmlContent"
              type="textarea"
              :rows="12"
              placeholder="单张标签/单据的 XHTML 片段（不含 @page）。支持占位符：{{date}} {{partNo}} {{supplier}} {{quantity}} {{remark}} {{qrCode}} {{logo}} {{companyName}}"
            />
            <div class="form-tip">
              建议使用列表「设计」按钮可视化编排（自动回写 HTML 片段与画布快照）；此处保留受控 HTML 片段供高级场景直接编辑，渲染引擎仅支持 CSS 2.1。
            </div>
          </el-form-item>
        </el-col>
        <el-col :span="24">
          <el-form-item label="备注">
            <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="500" placeholder="变更说明（建议填写，便于版本追溯）" />
          </el-form-item>
        </el-col>
      </el-row>
    </el-form>
    <template #footer>
      <el-button @click="visible = false">{{ readonly ? '关闭' : '取消' }}</el-button>
      <el-button v-if="!readonly" type="primary" :loading="submitting" @click="submit">保存草稿</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.meta-text {
  color: var(--el-text-color-secondary);
}
.form-tip {
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
}
</style>
