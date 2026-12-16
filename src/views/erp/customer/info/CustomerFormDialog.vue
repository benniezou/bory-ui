<script setup lang="ts" name="CustomerFormDialog">
/**
 * 客户新增/修改对话框
 *
 * - 修改时先查详情回填（编码不可变更，后端会忽略回写）
 * - 校验通过后按有无 id 自动选择新增/修改接口
 * - 事件：@success — 提交成功后触发（父组件刷新列表）
 */
import type { Customer } from '@/types/api/erp/customer/info'
import { addCustomer, getCustomer, updateCustomer } from '@/api/erp/customer/info'
import CustomerBasicForm from './CustomerBasicForm.vue'

const emit = defineEmits<{ success: [] }>()
const { proxy } = getCurrentInstance()

const visible = ref(false)
const title = ref('')
const submitting = ref(false)
const form = ref<Customer>({})
const basicFormRef = ref()

/** 打开对话框（传入 row 为修改，不传为新增） */
function open(row?: Customer) {
  if (row?.id) {
    getCustomer(row.id).then((res) => {
      form.value = res.data || {}
      title.value = '修改客户'
      visible.value = true
    })
  } else {
    form.value = {
      customerType: '1',
      customerLevel: 'B',
      status: '0',
      creditLimit: 0,
      taxRate: 13,
      paymentTerm: 'NET30',
      currency: 'CNY',
      isAlsoSupplier: '0',
      poolStatus: '0',
    }
    title.value = '新增客户'
    visible.value = true
  }
}

/** 提交载荷：剔除详情附带的子表与只读字段，编码由后端发号 */
function toPayload(): Customer {
  const payload: Customer = { ...form.value }
  delete payload.contacts
  delete payload.addresses
  delete payload.banks
  delete payload.owners
  delete payload.tags
  delete payload.externalRefs
  delete payload.defaultContactName
  delete payload.defaultContactMobile
  delete payload.customerCode
  delete payload.ownerUserName
  return payload
}

/** 提交表单 */
function submit() {
  basicFormRef.value.validate((valid: boolean) => {
    if (!valid) return
    submitting.value = true
    const payload = toPayload()
    const action = payload.id ? updateCustomer(payload) : addCustomer(payload)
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
  <el-dialog :title="title" v-model="visible" width="900px" top="6vh" append-to-body destroy-on-close>
    <CustomerBasicForm ref="basicFormRef" v-model="form" />
    <template #footer>
      <div class="dialog-footer">
        <el-button type="primary" :loading="submitting" @click="submit">确 定</el-button>
        <el-button @click="visible = false">取 消</el-button>
      </div>
    </template>
  </el-dialog>
</template>
