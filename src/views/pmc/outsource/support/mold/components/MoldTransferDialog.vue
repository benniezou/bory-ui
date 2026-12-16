<script setup lang="ts" name="MoldTransferDialog">
/**
 * 模具借出弹窗
 *
 * - 模具信息只读展示（归属/状态/累计模次），只填接收人与借出日期
 * - 借出后服务端将模具状态置 AT_SUPPLIER 并记录借出前模次
 */
import type { OsOrderMold } from '@/types/api/pmc/outsource/order/order'
import type { OsMoldTransferForm } from '@/types/api/pmc/outsource/support/mold'
import { transferMold } from '@/api/pmc/outsource/support/mold'

const emit = defineEmits<{ success: [] }>()
const { proxy } = getCurrentInstance()

const visible = ref(false)
const submitting = ref(false)
const mold = ref<OsOrderMold | null>(null)
const form = reactive<OsMoldTransferForm>({
  orderMoldId: '',
  transferDate: today(),
  receiver: '',
})

function today(): string {
  const date = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function open(target: OsOrderMold) {
  mold.value = target
  form.orderMoldId = target.id || ''
  form.transferDate = today()
  form.receiver = ''
  visible.value = true
}

function submit() {
  if (!form.orderMoldId) {
    proxy.$modal.msgWarning('模具信息缺失，请刷新后重试')
    return
  }
  if (!form.receiver || !form.receiver.trim()) {
    proxy.$modal.msgWarning('请填写接收人')
    return
  }
  if (!form.transferDate) {
    proxy.$modal.msgWarning('请选择借出日期')
    return
  }
  submitting.value = true
  transferMold({
    orderMoldId: form.orderMoldId,
    transferDate: form.transferDate,
    receiver: form.receiver.trim(),
  })
    .then(() => {
      proxy.$modal.msgSuccess('模具已借出')
      visible.value = false
      emit('success')
    })
    .finally(() => {
      submitting.value = false
    })
}

defineExpose({ open })
</script>

<template>
  <el-dialog v-model="visible" title="模具借出" width="520px" append-to-body destroy-on-close>
    <el-descriptions :column="2" border size="small" class="mb12">
      <el-descriptions-item label="资产编码">{{ mold?.assetCode || '-' }}</el-descriptions-item>
      <el-descriptions-item label="资产名称">{{ mold?.assetName || '-' }}</el-descriptions-item>
      <el-descriptions-item label="归属">{{ mold?.moldOwner === 'COMPANY' ? '公司模具' : '供应商模具' }}</el-descriptions-item>
      <el-descriptions-item label="累计模次">{{ mold?.accumulatedShots ?? 0 }} / {{ mold?.lifeShots ?? 0 }}</el-descriptions-item>
    </el-descriptions>
    <el-form :model="form" label-width="90px">
      <el-form-item label="接收人" required>
        <el-input v-model="form.receiver" maxlength="64" placeholder="外协厂接收人" />
      </el-form-item>
      <el-form-item label="借出日期" required>
        <el-date-picker v-model="form.transferDate" type="date" value-format="YYYY-MM-DD" placeholder="选择日期" style="width: 100%" />
      </el-form-item>
    </el-form>
    <div class="dialog-tip">借出后模具状态变为「外协厂」，同一模具不允许重复借出；归还后状态变为「已归还」。</div>
    <template #footer>
      <el-button @click="visible = false">取 消</el-button>
      <el-button type="primary" :loading="submitting" @click="submit">确 定</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.mb12 {
  margin-bottom: 12px;
}
.dialog-tip {
  margin: 0 0 4px 90px;
  color: #909399;
  font-size: 12px;
  line-height: 1.6;
}
</style>
