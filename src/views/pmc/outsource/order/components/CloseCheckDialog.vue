<script setup lang="ts" name="CloseCheckDialog">
/**
 * 结案「三清」校验对话框
 *
 * - closeCheck(id) 返回单证清 / 材料清 / 模具回 三项汇总与逐项明细
 * - 未通过项红字展示原因，三清全部通过后才允许调用 closeOrder
 * - 结案成功后 emit success，由列表页刷新状态与统计
 */
import type { CloseCheck } from '@/types/api/pmc/outsource/order/order'
import { closeCheck, closeOrder } from '@/api/pmc/outsource/order/order'

const emit = defineEmits<{ success: [] }>()
const { proxy } = getCurrentInstance()

const visible = ref(false)
const loading = ref(false)
const submitting = ref(false)
const orderId = ref('')
const orderNo = ref('')
const result = ref<CloseCheck>()

function open(id?: string, no?: string) {
  if (!id) return
  orderId.value = id
  orderNo.value = no || ''
  visible.value = true
  result.value = undefined
  load(id)
}

function load(id: string) {
  loading.value = true
  closeCheck(id)
    .then((res) => {
      result.value =
        res.data || { singleClear: false, materialClear: false, moldReturned: false, pass: false, details: [] }
    })
    .finally(() => {
      loading.value = false
    })
}

function handleClose() {
  if (!result.value?.pass) return
  submitting.value = true
  closeOrder(orderId.value)
    .then(() => {
      proxy.$modal.msgSuccess('订单已结案')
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
  <el-dialog v-model="visible" :title="`结案校验${orderNo ? ' - ' + orderNo : ''}`" width="680px" append-to-body destroy-on-close>
    <div v-loading="loading">
      <el-alert
        v-if="result"
        :type="result.pass ? 'success' : 'warning'"
        :title="result.pass ? '三清校验通过，可执行结案' : '存在未清项，暂不能结案'"
        :closable="false"
        show-icon
        class="mb12"
      />

      <el-row v-if="result" :gutter="12" class="mb12">
        <el-col :span="8">
          <div class="check-card">
            <span>单证清</span>
            <el-tag :type="result.singleClear ? 'success' : 'danger'" size="small">
              {{ result.singleClear ? '通过' : '未通过' }}
            </el-tag>
          </div>
        </el-col>
        <el-col :span="8">
          <div class="check-card">
            <span>材料清</span>
            <el-tag :type="result.materialClear ? 'success' : 'danger'" size="small">
              {{ result.materialClear ? '通过' : '未通过' }}
            </el-tag>
          </div>
        </el-col>
        <el-col :span="8">
          <div class="check-card">
            <span>模具回</span>
            <el-tag :type="result.moldReturned ? 'success' : 'danger'" size="small">
              {{ result.moldReturned ? '通过' : '未通过' }}
            </el-tag>
          </div>
        </el-col>
      </el-row>

      <el-table :data="result?.details || []" size="small" border>
        <el-table-column label="校验项" prop="label" width="170" />
        <el-table-column label="结果" width="90" align="center">
          <template #default="scope">
            <el-tag :type="scope.row.pass ? 'success' : 'danger'" size="small">
              {{ scope.row.pass ? '通过' : '未通过' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="说明" min-width="300">
          <template #default="scope">
            <span :class="{ 'text-danger': !scope.row.pass }">{{ scope.row.message || '-' }}</span>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <template #footer>
      <el-button @click="visible = false">取 消</el-button>
      <el-button type="primary" :disabled="!result?.pass" :loading="submitting" @click="handleClose">确认结案</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.mb12 {
  margin-bottom: 12px;
}
.check-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px;
  border: 1px solid #ebeef5;
  border-radius: 4px;
  font-size: 13px;
}
.text-danger {
  color: #f56c6c;
}
</style>
