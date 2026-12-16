<script setup lang="ts" name="EamRepairCompleteDialog">
/**
 * 设备维修完结核验对话框
 *
 * - 仅 PENDING / REPAIRING 工单可完结；完结后工单 COMPLETED、资产按是否有保管人恢复「在用 / 闲置」
 * - 维修人/其他费用/处理方案均可选填；维修费用由服务端汇总备件成本
 */
import type { RepairRecord } from '@/types/api/gad/eam/maintenance/repair'
import { completeRepair } from '@/api/gad/eam/maintenance/repair'

const emit = defineEmits<{ success: [] }>()

const { proxy } = getCurrentInstance() as any

const visible = ref(false)
const submitting = ref(false)
const current = ref<RepairRecord>({})

const form = reactive({
  repairPersonName: '',
  otherCost: undefined as number | undefined,
  solutionDesc: '',
})

function open(row: RepairRecord) {
  current.value = row
  Object.assign(form, {
    repairPersonName: row.repairPersonName || '',
    // 维修费用 = 其他费用 + 已过账备件成本，由服务端计算；此处只回填人工/外包部分（未完结为 null，输入框置空）
    otherCost: row.otherCost ?? undefined,
    solutionDesc: row.solutionDesc || '',
  })
  visible.value = true
}

function submitForm() {
  submitting.value = true
  completeRepair(current.value.id!, {
    repairPersonName: form.repairPersonName?.trim() || undefined,
    otherCost: form.otherCost,
    solutionDesc: form.solutionDesc?.trim() || undefined,
  })
    .then(() => {
      proxy?.$modal.msgSuccess('完结核验成功，资产状态已按保管人情况恢复')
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
  <el-dialog v-model="visible" title="维修完结核验" width="580px" append-to-body>
    <el-descriptions :column="1" size="small" border class="summary">
      <el-descriptions-item label="维修单号">{{ current.repairNo || '-' }}</el-descriptions-item>
      <el-descriptions-item label="资产">{{ current.assetCode }} {{ current.assetName }}</el-descriptions-item>
      <el-descriptions-item label="故障描述">{{ current.faultDesc || '-' }}</el-descriptions-item>
    </el-descriptions>

    <el-alert
      type="info"
      :closable="false"
      show-icon
      title="此处只填人工/外包等非备件费用；备件成本由服务端按已过账领料单自动汇总。"
      style="margin-bottom: 12px"
    />

    <el-form :model="form" label-width="90px">
      <el-form-item label="维修人">
        <el-input v-model="form.repairPersonName" placeholder="可选" maxlength="64" />
      </el-form-item>
      <el-form-item label="其他费用">
        <el-input-number v-model="form.otherCost" :min="0" :precision="2" :controls="false" style="width: 100%" />
      </el-form-item>
      <el-form-item label="处理方案">
        <el-input v-model="form.solutionDesc" type="textarea" :rows="3" maxlength="500" placeholder="可选" />
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="submitForm">确认完结</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.summary {
  margin-bottom: 14px;
}
</style>
