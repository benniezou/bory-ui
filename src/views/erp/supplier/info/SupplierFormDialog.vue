<script setup lang="ts" name="SupplierFormDialog">
/**
 * 供应商新增/修改对话框
 *
 * - 修改时先查详情回填（编码不可变更，后端会忽略回写）
 * - 校验通过后按有无 id 自动选择新增/修改接口
 * - 事件：@success — 提交成功后触发（父组件刷新列表）
 */
import type { Supplier } from '@/types/api/erp/supplier/info'
import { addSupplier, getSupplier, updateSupplier } from '@/api/erp/supplier/info'
import SupplierBasicForm from './SupplierBasicForm.vue'

const emit = defineEmits<{ success: [] }>()
const { proxy } = getCurrentInstance()

const visible = ref(false)
const title = ref('')
const submitting = ref(false)
const form = ref<Supplier>({})
const basicFormRef = ref()

/** 打开对话框（传入 row 为修改，不传为新增） */
function open(row?: Supplier) {
  if (row?.id) {
    getSupplier(row.id).then((res) => {
      form.value = res.data || {}
      title.value = '修改供应商'
      visible.value = true
    })
  } else {
    form.value = {
      status: '0',
      countryCode: 'ROC',
      settlementCurrency: 'CNY',
      registeredCapitalCurrency: 'CNY',
      materialCategories: [],
    }
    title.value = '新增供应商'
    visible.value = true
  }
}

/** 提交表单 */
function submit() {
  basicFormRef.value.validate((valid: boolean) => {
    if (!valid) return
    submitting.value = true
    const action = form.value.id ? updateSupplier(form.value) : addSupplier(form.value)
    action
      .then(() => {
        proxy.$modal.msgSuccess(form.value.id ? '修改成功' : '新增成功')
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
  <el-dialog :title="title" v-model="visible" width="900px" top="6vh" append-to-body destroy-on-close>
    <SupplierBasicForm ref="basicFormRef" v-model="form" />
    <template #footer>
      <div class="dialog-footer">
        <el-button type="primary" :loading="submitting" @click="submit">确 定</el-button>
        <el-button @click="visible = false">取 消</el-button>
      </div>
    </template>
  </el-dialog>
</template>