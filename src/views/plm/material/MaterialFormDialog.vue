<script setup lang="ts" name="MaterialFormDialog">
/**
 * 物料新增/修改对话框
 *
 * - 修改时先查详情回填（编码不可变更，后端会忽略回写）
 * - 新增时默认属性=原材料、状态=正常、批次/序列号=否
 * - 材料类别下拉取字典 erp_material_category 的 dict_code，留空落 0（未分类）；基本单位必填
 * - 基本单位取字典 erp_material_unit 的 dict_code（useDict 只有 dictValue，改用 loadMaterialUnitOptions），
 *   雪花 ID 全程用字符串，不做数值转换
 * - 事件：@success — 提交成功后触发（父组件刷新列表）
 */
import type { Material, MaterialCategoryOption, MaterialUnitOption } from '@/types/api/plm/material/info'
import { addMaterial, getMaterial, updateMaterial } from '@/api/plm/material/info'
import { loadMaterialCategoryOptions, loadMaterialUnitOptions, yesNoOptions } from '../common/shared'

const emit = defineEmits<{ success: [] }>()
const { proxy } = getCurrentInstance()

const { erp_material_type, erp_material_status } = useDict('erp_material_type', 'erp_material_status')

const visible = ref(false)
const title = ref('')
const submitting = ref(false)
const formRef = ref()
const form = ref<Material>({})

/** 分类下拉：value = 字典 erp_material_category 的 dict_code */
const categoryOptions = ref<MaterialCategoryOption[]>([])
const categoryLoaded = ref(false)

/** 基本单位下拉：value = 字典 erp_material_unit 的 dict_code，与 baseUnitId 同口径 */
const unitOptions = ref<MaterialUnitOption[]>([])

const rules = reactive({
  materialName: [{ required: true, message: '物料名称不能为空', trigger: 'blur' }],
  materialType: [{ required: true, message: '请选择物料属性', trigger: 'change' }],
  baseUnitId: [{ required: true, message: '请选择基本单位', trigger: 'change' }],
})

/** 分类选项只加载一次：字典低频变更，模块级缓存 */
function ensureCategoryOptions() {
  if (categoryLoaded.value) return
  categoryLoaded.value = true
  loadMaterialCategoryOptions().then((options) => (categoryOptions.value = options))
  // 单位选项模块级缓存，重复打开不再请求
  loadMaterialUnitOptions().then((options) => (unitOptions.value = options))
}

function toFormValue(data: Material): Material {
  // 单位是雪花 ID 保持字符串；分类 0 视为未分类，置空交给下拉 placeholder 展示
  const categoryId = data.categoryId === 0 || data.categoryId === '0' ? undefined : data.categoryId
  return { ...data, categoryId }
}

/** 打开对话框（传入 row 为修改，不传为新增） */
function open(row?: Material) {
  ensureCategoryOptions()
  if (row?.id) {
    getMaterial(row.id).then((res) => {
      form.value = toFormValue(res.data || {})
      title.value = '修改物料'
      visible.value = true
    })
  } else {
    form.value = {
      materialType: '1',
      status: '0',
      isBatch: '0',
      isSerial: '0',
    }
    title.value = '新增物料'
    visible.value = true
  }
}

/** 提交载荷：剔除只读字段，编码由后端发号 */
function toPayload(): Material {
  const payload: Material = { ...form.value }
  delete payload.materialCode
  delete payload.delFlag
  if (payload.categoryId === undefined || payload.categoryId === null || payload.categoryId === '') {
    // 库列 NOT NULL，未选分类时显式落 0
    payload.categoryId = '0'
  }
  return payload
}

/** 提交表单 */
function submit() {
  formRef.value.validate((valid: boolean) => {
    if (!valid) return
    submitting.value = true
    const payload = toPayload()
    const action = payload.id ? updateMaterial(payload) : addMaterial(payload)
    action
      .then(() => {
        proxy.$modal.msgSuccess(payload.id ? '修改成功' : '新增成功')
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
  <el-dialog :title="title" v-model="visible" width="760px" top="8vh" append-to-body destroy-on-close>
    <el-form ref="formRef" :model="form" :rules="rules" label-width="120px" class="material-form-grid">
      <div class="form-section">基本信息</div>
      <el-form-item label="物料编码" prop="materialCode">
        <el-input v-model="form.materialCode" placeholder="保存时由编码中心自动生成" disabled />
      </el-form-item>
      <el-form-item label="物料名称" prop="materialName">
        <el-input v-model="form.materialName" placeholder="请输入物料名称" maxlength="128" />
      </el-form-item>
      <el-form-item label="规格型号" prop="specModel">
        <el-input v-model="form.specModel" placeholder="请输入规格型号" maxlength="255" />
      </el-form-item>
      <el-form-item label="物料属性" prop="materialType">
        <el-select v-model="form.materialType" placeholder="请选择物料属性" style="width: 100%">
          <el-option v-for="item in erp_material_type" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>

      <div class="form-section">计量与分类</div>
      <el-form-item label="基本单位" prop="baseUnitId">
        <el-select v-model="form.baseUnitId" placeholder="请选择基本单位" filterable style="width: 100%">
          <el-option v-for="item in unitOptions" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="材料类别" prop="categoryId">
        <el-select
          v-model="form.categoryId"
          placeholder="请选择材料类别（留空未分类）"
          filterable
          clearable
          style="width: 100%"
        >
          <el-option v-for="item in categoryOptions" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>

      <div class="form-section">管理属性</div>
      <el-form-item label="批次管理" prop="isBatch">
        <el-radio-group v-model="form.isBatch">
          <el-radio v-for="item in yesNoOptions" :key="item.value" :value="item.value">{{ item.label }}</el-radio>
        </el-radio-group>
      </el-form-item>
      <el-form-item label="序列号管理" prop="isSerial">
        <el-radio-group v-model="form.isSerial">
          <el-radio v-for="item in yesNoOptions" :key="item.value" :value="item.value">{{ item.label }}</el-radio>
        </el-radio-group>
      </el-form-item>
      <el-form-item label="物料状态" prop="status">
        <el-radio-group v-model="form.status">
          <el-radio v-for="item in erp_material_status" :key="item.value" :value="item.value">{{ item.label }}</el-radio>
        </el-radio-group>
      </el-form-item>
      <el-form-item label="备注" prop="remark" class="form-item-full">
        <el-input v-model="form.remark" type="textarea" :rows="2" placeholder="备注信息" maxlength="500" />
      </el-form-item>
    </el-form>
    <template #footer>
      <div class="dialog-footer">
        <el-button type="primary" :loading="submitting" @click="submit">确 定</el-button>
        <el-button @click="visible = false">取 消</el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.material-form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: 24px;
}
.material-form-grid .el-form-item {
  margin-bottom: 18px;
}
.form-section {
  grid-column: 1 / -1;
  margin: 4px 0 16px;
  padding-bottom: 6px;
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  border-bottom: 1px solid var(--el-border-color-lighter);
}
.form-item-full {
  grid-column: 1 / -1;
}
</style>
