<script setup lang="ts">
import { computed } from 'vue'

import {
  expenseCollectStatusLabel,
  expenseCollectStatusTagType,
  expenseSourceTypeLabel,
  expenseStatusLabel,
  expenseStatusTagType,
  expenseTypeLabel,
  type VehicleExpenseVO
} from '@/types/gad/vehicle/expense'
import { formatDateTime } from '@/utils/gad/common/display'

const props = defineProps<{
  modelValue: boolean
  detail: VehicleExpenseVO | null
  loading: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [visible: boolean]
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value)
})
</script>

<template>
  <el-drawer v-model="visible" title="车辆费用详情" size="800px" append-to-body>
    <div v-loading="loading" class="expense-detail">
      <el-descriptions v-if="detail" :column="2" border>
        <el-descriptions-item label="费用编号">{{ detail.expenseNo || '—' }}</el-descriptions-item>
        <el-descriptions-item label="费用状态">
          <el-tag :type="expenseStatusTagType(detail.status)" size="small">
            {{ expenseStatusLabel(detail.status) }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="费用类型">{{ expenseTypeLabel(detail.expenseType) }}</el-descriptions-item>
        <el-descriptions-item label="费用发生日期">{{ detail.expenseDate || '—' }}</el-descriptions-item>
        <el-descriptions-item label="车辆ID">{{ detail.vehicleId || '—' }}</el-descriptions-item>
        <el-descriptions-item label="站点ID">{{ detail.siteId || '—' }}</el-descriptions-item>
        <el-descriptions-item label="行程ID">{{ detail.tripId || '—' }}</el-descriptions-item>
        <el-descriptions-item label="供应商ID">{{ detail.supplierId || '—' }}</el-descriptions-item>
        <el-descriptions-item label="来源类型">{{ expenseSourceTypeLabel(detail.sourceType) }}</el-descriptions-item>
        <el-descriptions-item label="来源业务ID">{{ detail.sourceId || '—' }}</el-descriptions-item>
        <el-descriptions-item label="费用金额">
          {{ detail.amount ?? '—' }} {{ detail.currencyCode || '' }}
        </el-descriptions-item>
        <el-descriptions-item label="税额">{{ detail.taxAmount ?? '—' }}</el-descriptions-item>
        <el-descriptions-item label="费用承担部门ID">{{ detail.costDepartmentId || '—' }}</el-descriptions-item>
        <el-descriptions-item label="GAD-10 归集状态">
          <el-tag :type="expenseCollectStatusTagType(detail.gad10CollectStatus)" size="small">
            {{ expenseCollectStatusLabel(detail.gad10CollectStatus) }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="GAD-10 费用ID">{{ detail.gad10ExpenseId || '—' }}</el-descriptions-item>
        <el-descriptions-item label="确认人">{{ detail.confirmedBy || '—' }}</el-descriptions-item>
        <el-descriptions-item label="确认时间">{{ formatDateTime(detail.confirmedAt) }}</el-descriptions-item>
        <el-descriptions-item label="创建人">{{ detail.createdBy || '—' }}</el-descriptions-item>
        <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
        <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
        <el-descriptions-item label="费用说明" :span="2">{{ detail.expenseDescription || '—' }}</el-descriptions-item>
        <el-descriptions-item label="备注" :span="2">{{ detail.remark || '—' }}</el-descriptions-item>
      </el-descriptions>
      <el-empty v-else description="暂无车辆费用详情" />
    </div>
  </el-drawer>
</template>

<style scoped>
.expense-detail {
  padding: 0 12px;
  min-height: 240px;
}
</style>
