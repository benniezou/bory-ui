<script setup lang="ts" name="BomFormDialog">
/**
 * BOM 新增/修改草稿对话框
 *
 * - 新增只建草稿：单号由编码中心发号，状态固定草稿、非默认版本
 * - 修改仅草稿可改：成品料号不可变更，可调整类型/版本/基准数量/备注
 * - 同一成品 + 类型 + 版本唯一，重复提交由后端返回明确业务提示
 * - 事件：@success — 提交成功后触发（父组件刷新列表）
 */
import type { MaterialBom } from '@/types/api/plm/bom/bom'
import type { MaterialOption } from '@/types/api/plm/material/info'
import { addBom, getBom, updateBom } from '@/api/plm/bom/bom'
import { loadMaterialOptions, materialOptionLabel } from '../common/shared'

const emit = defineEmits<{ success: [] }>()
const { proxy } = getCurrentInstance()

const { erp_bom_type } = useDict('erp_bom_type')

const visible = ref(false)
const title = ref('')
const submitting = ref(false)
const formRef = ref()
const form = ref<MaterialBom>({})
const materialOptions = ref<MaterialOption[]>([])

const rules = reactive({
  parentMaterialId: [{ required: true, message: '请选择成品料号', trigger: 'change' }],
  bomType: [{ required: true, message: '请选择BOM类型', trigger: 'change' }],
  bomVersion: [{ required: true, message: '版本号不能为空', trigger: 'blur' }],
  baseQty: [{ required: true, message: '基准产出数量不能为空', trigger: 'blur' }],
})

/** 打开对话框（传入 row 为修改，不传为新增） */
function open(row?: MaterialBom) {
  loadMaterialOptions().then((options) => {
    materialOptions.value = options
  })
  if (row?.id) {
    getBom(row.id).then((res) => {
      const data = res.data || {}
      form.value = {
        id: data.id,
        bomNo: data.bomNo,
        parentMaterialId: data.parentMaterialId,
        bomType: data.bomType,
        bomVersion: data.bomVersion,
        baseQty: data.baseQty ?? 1,
        remark: data.remark,
      }
      title.value = '修改BOM草稿'
      visible.value = true
    })
  } else {
    form.value = {
      bomType: '1',
      bomVersion: 'V1.0',
      baseQty: 1,
    }
    title.value = '新增BOM草稿'
    visible.value = true
  }
}

/** 提交载荷：编码、状态、默认标志、生效时间由服务端决定 */
function toPayload(): MaterialBom {
  const payload: MaterialBom = { ...form.value }
  delete payload.bomStatus
  delete payload.isDefault
  delete payload.effectiveTime
  delete payload.items
  delete payload.delFlag
  if (!payload.id) {
    delete payload.bomNo
  }
  return payload
}

function submit() {
  formRef.value.validate((valid: boolean) => {
    if (!valid) return
    submitting.value = true
    const payload = toPayload()
    const action = payload.id ? updateBom(payload) : addBom(payload)
    action
      .then(() => {
        proxy.$modal.msgSuccess(payload.id ? '修改成功' : '草稿创建成功，请继续维护子件明细')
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
  <el-dialog :title="title" v-model="visible" width="720px" top="10vh" append-to-body destroy-on-close>
    <el-form ref="formRef" :model="form" :rules="rules" label-width="120px" class="bom-form-grid">
      <el-form-item label="BOM单号" prop="bomNo">
        <el-input v-model="form.bomNo" placeholder="保存时由编码中心自动生成" disabled />
      </el-form-item>
      <el-form-item label="成品料号" prop="parentMaterialId">
        <el-select
          v-model="form.parentMaterialId"
          placeholder="请输入编码/名称搜索"
          filterable
          :disabled="!!form.id"
          style="width: 100%"
        >
          <el-option
            v-for="item in materialOptions"
            :key="item.id"
            :label="materialOptionLabel(item)"
            :value="item.id"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="BOM类型" prop="bomType">
        <el-select v-model="form.bomType" placeholder="请选择BOM类型" style="width: 100%">
          <el-option v-for="item in erp_bom_type" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="版本号" prop="bomVersion">
        <el-input v-model="form.bomVersion" placeholder="如 V1.0" maxlength="32" />
      </el-form-item>
      <el-form-item label="基准产出数量" prop="baseQty">
        <el-input-number
          v-model="form.baseQty"
          :min="0.000001"
          :precision="6"
          :controls="false"
          placeholder="通常为 1"
          style="width: 100%"
        />
      </el-form-item>
      <el-form-item label="备注" prop="remark" class="form-item-full">
        <el-input v-model="form.remark" type="textarea" :rows="2" placeholder="备注信息" maxlength="500" />
      </el-form-item>
    </el-form>
    <el-alert
      v-if="form.id"
      type="info"
      :closable="false"
      show-icon
      title="修改草稿时成品料号与BOM单号不可变更；已发布版本请使用「复制升版」。"
      class="mt8"
    />
    <template #footer>
      <div class="dialog-footer">
        <el-button type="primary" :loading="submitting" @click="submit">确 定</el-button>
        <el-button @click="visible = false">取 消</el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.bom-form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: 24px;
}
.bom-form-grid .el-form-item {
  margin-bottom: 18px;
}
.form-item-full {
  grid-column: 1 / -1;
}
</style>
