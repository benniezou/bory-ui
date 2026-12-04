<script setup lang="ts" name="QcBaselineFormDialog">
/**
 * 检验标准表单弹窗
 *
 * - 主档 + 项目明细整单保存：新增走 POST，修改走 PUT（明细全量替换）
 * - 物料/分类/供应商留空表示不限，匹配优先级由后端按「供应商 > 物料 > 分类 > 通用」裁决
 * - 编码 + 版本组合唯一，状态 2 草稿不参与匹配
 */
import type { QcBaseline, QcBaselineSaveDTO, QcItem } from '@/types/api/qc/baseline'
import type { MaterialCategoryOption, MaterialOption } from '@/types/api/material/info'
import type { Supplier } from '@/types/api/supplier/info'
import { addBaseline, getBaseline, updateBaseline } from '@/api/qc/baseline'
import { listMaterialCategoryOptions, listMaterialOptions } from '@/api/material/info'
import { listSupplierOptions } from '@/api/supplier/info'
import ItemEditor from './ItemEditor.vue'

const emit = defineEmits<{ success: [] }>()
const { proxy } = getCurrentInstance()
const { qc_insp_type, qc_sampling_plan } = useDict('qc_insp_type', 'qc_sampling_plan')

const visible = ref(false)
const submitting = ref(false)
const loading = ref(false)
const isEdit = ref(false)
const formRef = ref()
const materialOptions = ref<MaterialOption[]>([])
const categoryOptions = ref<MaterialCategoryOption[]>([])
const supplierOptions = ref<Supplier[]>([])
const items = ref<QcItem[]>([])

const form = reactive<QcBaselineSaveDTO>({})

const rules = {
  baselineCode: [{ required: true, message: '检验标准编码不能为空', trigger: 'blur' }],
  baselineName: [{ required: true, message: '检验标准名称不能为空', trigger: 'blur' }],
  inspType: [{ required: true, message: '检验类型不能为空', trigger: 'change' }],
}

function loadOptions() {
  if (materialOptions.value.length === 0) {
    listMaterialOptions().then((res) => {
      materialOptions.value = res.data || []
    })
  }
  if (categoryOptions.value.length === 0) {
    listMaterialCategoryOptions().then((res) => {
      categoryOptions.value = res.data || []
    })
  }
  if (supplierOptions.value.length === 0) {
    listSupplierOptions().then((res) => {
      supplierOptions.value = res.data || []
    })
  }
}

function open(id?: string) {
  visible.value = true
  isEdit.value = !!id
  form.id = undefined
  form.baselineCode = ''
  form.baselineName = ''
  form.inspType = 'IQC'
  form.status = '0'
  form.version = 'V1.0'
  form.samplingPlan = 'GB2828_NORMAL'
  form.materialId = undefined
  form.categoryId = undefined
  form.supplierId = undefined
  form.aqlMajor = 1
  form.aqlMinor = 2.5
  form.effectiveDate = undefined
  form.expiryDate = undefined
  form.remark = ''
  items.value = []
  loadOptions()
  if (id) {
    loadBaseline(id)
  }
}

function loadBaseline(id: string) {
  loading.value = true
  getBaseline(id)
    .then((res) => {
      const data = res.data || {}
      form.id = data.id
      form.baselineCode = data.baselineCode
      form.baselineName = data.baselineName
      form.inspType = data.inspType
      form.status = data.status
      form.version = data.version
      form.samplingPlan = data.samplingPlan
      form.materialId = data.materialId
      form.categoryId = data.categoryId
      form.supplierId = data.supplierId
      form.aqlMajor = data.aqlMajor
      form.aqlMinor = data.aqlMinor
      form.effectiveDate = data.effectiveDate
      form.expiryDate = data.expiryDate
      form.remark = data.remark
      items.value = (data.items || []).map((item: QcItem) => ({ ...item }))
    })
    .finally(() => {
      loading.value = false
    })
}

/** 项目明细前端校验：编码/名称必填且编码不重复（后端二次校验） */
function validateItems(): boolean {
  const codes = new Set<string>()
  for (let i = 0; i < items.value.length; i++) {
    const item = items.value[i]
    if (!item.itemCode || !item.itemCode.trim()) {
      proxy.$modal.msgError(`第 ${i + 1} 个检验项目的编码不能为空`)
      return false
    }
    if (!item.itemName || !item.itemName.trim()) {
      proxy.$modal.msgError(`第 ${i + 1} 个检验项目的名称不能为空`)
      return false
    }
    const code = item.itemCode.trim()
    if (codes.has(code)) {
      proxy.$modal.msgError(`检验项目编码「${code}」重复`)
      return false
    }
    codes.add(code)
  }
  return true
}

function submitForm() {
  formRef.value.validate().then(() => {
    if (!validateItems()) return
    submitting.value = true
    const payload: QcBaselineSaveDTO = {
      ...form,
      items: items.value.map((item: QcItem, index: number) => ({
        ...item,
        itemCode: item.itemCode?.trim(),
        itemName: item.itemName?.trim(),
        sortOrder: item.sortOrder ?? index + 1,
      })),
    }
    const action = isEdit.value ? updateBaseline(payload) : addBaseline(payload)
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
  <el-dialog v-model="visible" :title="isEdit ? '修改检验标准' : '新增检验标准'" width="1080px" top="5vh" destroy-on-close>
    <el-form ref="formRef" :model="form" :rules="rules" v-loading="loading" label-width="100px">
      <el-row :gutter="16">
        <el-col :span="8">
          <el-form-item label="标准编码" prop="baselineCode">
            <el-input v-model="form.baselineCode" placeholder="同一编码+版本唯一" maxlength="64" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="标准名称" prop="baselineName">
            <el-input v-model="form.baselineName" placeholder="如：来料外观检验标准" maxlength="128" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="检验类型" prop="inspType">
            <el-select v-model="form.inspType" style="width: 100%">
              <el-option v-for="item in qc_insp_type" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="版本" prop="version">
            <el-input v-model="form.version" placeholder="V1.0" maxlength="20" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="抽样方案" prop="samplingPlan">
            <el-select v-model="form.samplingPlan" style="width: 100%">
              <el-option v-for="item in qc_sampling_plan" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="状态" prop="status">
            <el-select v-model="form.status" style="width: 100%">
              <el-option label="正常" value="0" />
              <el-option label="停用" value="1" />
              <el-option label="草稿" value="2" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="适用物料" prop="materialId">
            <el-select v-model="form.materialId" filterable clearable placeholder="留空不限" style="width: 100%">
              <el-option
                v-for="item in materialOptions"
                :key="item.id"
                :label="`${item.materialCode} ${item.materialName}`"
                :value="item.id!"
              />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="物料分类" prop="categoryId">
            <el-select v-model="form.categoryId" filterable clearable placeholder="留空不限" style="width: 100%">
              <el-option v-for="item in categoryOptions" :key="item.value" :label="item.label" :value="item.value!" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="供应商" prop="supplierId">
            <el-select v-model="form.supplierId" filterable clearable placeholder="留空不限" style="width: 100%">
              <el-option
                v-for="item in supplierOptions"
                :key="item.id"
                :label="`${item.supplierCode} ${item.supplierName}`"
                :value="item.id!"
              />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="主要 AQL" prop="aqlMajor">
            <el-input-number v-model="form.aqlMajor" :min="0" :max="100" :precision="4" :controls="false" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="次要 AQL" prop="aqlMinor">
            <el-input-number v-model="form.aqlMinor" :min="0" :max="100" :precision="4" :controls="false" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="生效日期" prop="effectiveDate">
            <el-date-picker v-model="form.effectiveDate" type="date" value-format="YYYY-MM-DD" placeholder="生效日期" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="失效日期" prop="expiryDate">
            <el-date-picker v-model="form.expiryDate" type="date" value-format="YYYY-MM-DD" placeholder="失效日期" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="16">
          <el-form-item label="备注" prop="remark">
            <el-input v-model="form.remark" type="textarea" :rows="1" placeholder="可选" maxlength="500" />
          </el-form-item>
        </el-col>
      </el-row>

      <ItemEditor v-model="items" />
    </el-form>

    <template #footer>
      <div class="dialog-footer">
        <el-button @click="visible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="submitForm">保存</el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.dialog-footer {
  display: flex;
  justify-content: flex-end;
}
</style>
