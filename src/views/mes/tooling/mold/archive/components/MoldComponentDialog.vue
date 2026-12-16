<script setup lang="ts" name="MoldComponentDialog">
/**
 * 组件新增/编辑弹窗
 *
 * - component_code 模具内唯一（后端预检 + uk_mold_component 兜底）
 * - status 只允许 NORMAL/REPLACED/DISABLED；current_life 不在入参内（新增归零、编辑不动）
 * - 备件物料仅记录，不扣库存，可不选
 */
import type { MaterialOption } from '@/types/api/plm/material/info'
import type { MoldComponent, MoldComponentForm } from '@/types/api/mes/tooling/mold/mold'
import { MOLD_COMPONENT_STATUS_LABELS } from '@/types/api/mes/tooling/mold/mold'
import { addMoldComponent, updateMoldComponent } from '@/api/mes/tooling/mold/mold'
import { listMaterialOptions } from '@/api/plm/material/info'

const emit = defineEmits<{ success: [] }>()

const { proxy } = getCurrentInstance()
const { erp_mold_life_method } = useDict('erp_mold_life_method')

const visible = ref(false)
const submitting = ref(false)
const formRef = ref()
const moldId = ref('')
const editingId = ref('')
const materialOptions = ref<MaterialOption[]>([])
const form = reactive<MoldComponentForm>({})

const title = computed(() => (editingId.value ? '编辑组件' : '新增组件'))

const statusOptions = Object.entries(MOLD_COMPONENT_STATUS_LABELS).map(([value, label]) => ({ value, label }))

const rules = {
  componentCode: [{ required: true, message: '组件编号不能为空', trigger: 'blur' }],
  componentName: [{ required: true, message: '组件名称不能为空', trigger: 'blur' }],
}

function open(id: string, row?: MoldComponent) {
  visible.value = true
  moldId.value = id
  editingId.value = row?.id || ''
  Object.assign(form, {
    componentCode: row?.componentCode || '',
    componentName: row?.componentName || '',
    componentType: row?.componentType || '',
    materialId: row?.materialId || '',
    specification: row?.specification || '',
    quantity: row?.quantity ?? 1,
    lifeMethod: row?.lifeMethod || '',
    designLife: row?.designLife ?? undefined,
    status: row?.status || 'NORMAL',
    remark: row?.remark || '',
  })
  formRef.value?.clearValidate()
  if (materialOptions.value.length === 0) {
    listMaterialOptions().then((res) => {
      materialOptions.value = res.data || []
    })
  }
}

function submit() {
  formRef.value?.validate((valid: boolean) => {
    if (!valid) return
    submitting.value = true
    const payload: MoldComponentForm = { ...form, materialId: form.materialId || undefined }
    const task = editingId.value
      ? updateMoldComponent(moldId.value, editingId.value, payload)
      : addMoldComponent(moldId.value, payload)
    task
      .then(() => {
        proxy?.$modal.msgSuccess(editingId.value ? '修改成功' : '新增成功')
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
  <el-dialog v-model="visible" :title="title" width="680px" append-to-body destroy-on-close>
    <el-alert type="info" :closable="false" show-icon style="margin-bottom: 14px">
      <template #title>组件编号在本模具内唯一；当前寿命由寿命链路维护，不在本表单修改。</template>
    </el-alert>
    <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item label="组件编号" prop="componentCode">
            <el-input v-model="form.componentCode" maxlength="64" placeholder="如 C-001" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="组件名称" prop="componentName">
            <el-input v-model="form.componentName" maxlength="150" placeholder="如 前模仁" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="组件类型">
            <el-input v-model="form.componentType" maxlength="50" placeholder="如 模仁/镶件/顶针/滑块" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="备件物料">
            <el-select v-model="form.materialId" filterable clearable placeholder="可不绑定" style="width: 100%">
              <el-option
                v-for="item in materialOptions"
                :key="item.id"
                :label="`${item.materialCode || ''} ${item.materialName || ''}`"
                :value="item.id"
              />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="规格">
            <el-input v-model="form.specification" maxlength="200" placeholder="如 120×80×35mm" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="数量">
            <el-input-number v-model="form.quantity" :min="0" :precision="2" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="寿命方式">
            <el-select v-model="form.lifeMethod" clearable placeholder="可不填" style="width: 100%">
              <el-option v-for="item in erp_mold_life_method" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="设计寿命">
            <el-input-number v-model="form.designLife" :min="0" :precision="3" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="状态">
            <el-select v-model="form.status" style="width: 100%">
              <el-option v-for="item in statusOptions" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
        </el-col>
      </el-row>
      <el-form-item label="备注">
        <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="500" show-word-limit />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="submit">确定</el-button>
    </template>
  </el-dialog>
</template>
