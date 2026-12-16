<script setup lang="ts" name="MoldProductDialog">
/**
 * 适用产品新增/编辑弹窗
 *
 * - 物料走 listMaterialOptions（编码/名称下拉）；BOM 按所选物料加载，可不绑定
 * - 置默认时后端先清同模具其他默认行，保证仅一条 is_default=1
 * - 同模具 + 物料 + BOM 唯一由后端预检与 uk_mold_material_bom 双重拦截
 */
import type { MaterialBom } from '@/types/api/plm/bom/bom'
import type { MaterialOption } from '@/types/api/plm/material/info'
import type { MoldProduct, MoldProductForm } from '@/types/api/mes/tooling/mold/mold'
import { addMoldProduct, updateMoldProduct } from '@/api/mes/tooling/mold/mold'
import { listBom } from '@/api/plm/bom/bom'
import { listMaterialOptions } from '@/api/plm/material/info'

const emit = defineEmits<{ success: [] }>()

const { proxy } = getCurrentInstance()

const visible = ref(false)
const submitting = ref(false)
const formRef = ref()
const moldId = ref('')
const editingId = ref('')
const materialOptions = ref<MaterialOption[]>([])
const bomOptions = ref<MaterialBom[]>([])
const form = reactive<MoldProductForm>({})

const title = computed(() => (editingId.value ? '编辑适用产品' : '新增适用产品'))

const rules = {
  materialId: [{ required: true, message: '适用物料不能为空', trigger: 'change' }],
  expiryDate: [{ validator: validateExpiry, trigger: 'change' }],
}

function open(id: string, row?: MoldProduct) {
  visible.value = true
  moldId.value = id
  editingId.value = row?.id || ''
  Object.assign(form, {
    materialId: row?.materialId || '',
    bomId: row?.bomId || '',
    cavityCount: row?.cavityCount ?? undefined,
    standardCycleTime: row?.standardCycleTime ?? undefined,
    standardOutput: row?.standardOutput ?? undefined,
    isDefault: row?.isDefault ?? 0,
    effectiveDate: row?.effectiveDate || '',
    expiryDate: row?.expiryDate || '',
    enabled: row?.enabled ?? 1,
    remark: row?.remark || '',
  })
  formRef.value?.clearValidate()
  ensureMaterialOptions()
  if (form.materialId) {
    loadBoms(form.materialId)
  } else {
    bomOptions.value = []
  }
}

function ensureMaterialOptions() {
  if (materialOptions.value.length > 0) return
  listMaterialOptions().then((res) => {
    materialOptions.value = res.data || []
  })
}

function loadBoms(materialId: string) {
  listBom({ parentMaterialId: materialId, pageNum: 1, pageSize: 100 }).then((res) => {
    bomOptions.value = res.rows || []
  })
}

function handleMaterialChange() {
  form.bomId = ''
  if (form.materialId) {
    loadBoms(form.materialId)
  } else {
    bomOptions.value = []
  }
}

function bomOptionLabel(bom: MaterialBom): string {
  return bom.bomVersion ? `${bom.bomNo}（${bom.bomVersion}）` : bom.bomNo || '-'
}

function validateExpiry(_rule: any, value: string, callback: (error?: Error) => void) {
  if (value && form.effectiveDate && value < form.effectiveDate) {
    callback(new Error('失效日期不能早于生效日期'))
  } else {
    callback()
  }
}

function submit() {
  formRef.value?.validate((valid: boolean) => {
    if (!valid) return
    submitting.value = true
    const payload: MoldProductForm = { ...form, bomId: form.bomId || undefined }
    const task = editingId.value
      ? updateMoldProduct(moldId.value, editingId.value, payload)
      : addMoldProduct(moldId.value, payload)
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
      <template #title>
        同一模具 + 物料 + BOM 仅允许一条配置；默认产品同模具仅一条，置默认会自动清除其他行。
      </template>
    </el-alert>
    <el-form ref="formRef" :model="form" :rules="rules" label-width="110px">
      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item label="适用物料" prop="materialId">
            <el-select
              v-model="form.materialId"
              filterable
              clearable
              placeholder="请选择物料"
              style="width: 100%"
              @change="handleMaterialChange"
            >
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
          <el-form-item label="绑定 BOM">
            <el-select v-model="form.bomId" filterable clearable placeholder="不绑定 BOM（可空）" style="width: 100%">
              <el-option v-for="item in bomOptions" :key="item.id" :label="bomOptionLabel(item)" :value="item.id" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="穴数">
            <el-input-number v-model="form.cavityCount" :min="1" :precision="0" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="标准循环时间">
            <el-input-number v-model="form.standardCycleTime" :min="0" :precision="3" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="标准产量">
            <el-input-number v-model="form.standardOutput" :min="0" :precision="3" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="生效日期">
            <el-date-picker v-model="form.effectiveDate" type="date" value-format="YYYY-MM-DD" placeholder="可不填" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="失效日期" prop="expiryDate">
            <el-date-picker v-model="form.expiryDate" type="date" value-format="YYYY-MM-DD" placeholder="可不填" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="默认适用" label-width="80px">
            <el-switch v-model="form.isDefault" :active-value="1" :inactive-value="0" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="启用" label-width="60px">
            <el-switch v-model="form.enabled" :active-value="1" :inactive-value="0" />
          </el-form-item>
        </el-col>
      </el-row>
      <el-form-item label="备注">
        <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="500" show-word-limit placeholder="如：XX 客户专供，优先排产" />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="submit">确定</el-button>
    </template>
  </el-dialog>
</template>
