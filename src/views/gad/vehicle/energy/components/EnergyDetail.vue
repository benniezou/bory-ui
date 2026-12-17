<script setup lang="ts">
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed } from 'vue'

import {
  energyRecordStatusLabel,
  energyRecordStatusTagType,
  energySourceTypeLabel,
  energyTypeLabel,
  type VehicleEnergyVO
} from '@/types/gad/vehicle/energy'
import { formatDateTime } from '@/utils/gad/common/display'

const props = defineProps<{
  modelValue: boolean
  detail: VehicleEnergyVO | null
  loading: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [visible: boolean]
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value)
})

const company = computed(() => (props.detail?.companyId ? String(props.detail.companyId) : ''))

function amountText(value?: string | null): string {
  return value === null || value === undefined || value.trim() === '' ? '—' : value
}
</script>

<template>
  <el-drawer v-model="visible" title="能源补给记录详情" size="780px" append-to-body>
    <div v-loading="loading" class="energy-detail">
      <el-descriptions v-if="detail" :column="2" border>
        <el-descriptions-item label="能源记录编号">{{ detail.energyRecordNo || '—' }}</el-descriptions-item>
        <el-descriptions-item label="记录状态">
          <el-tag :type="energyRecordStatusTagType(detail.recordStatus)" size="small">
            {{ energyRecordStatusLabel(detail.recordStatus) }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="车辆ID">{{ detail.vehicleId || '—' }}</el-descriptions-item>
        <el-descriptions-item label="站点"><GadRefLabel kind="location" :value="detail.siteId" :company-id="company" /></el-descriptions-item>
        <el-descriptions-item label="能源类型">{{ energyTypeLabel(detail.energyType) }}</el-descriptions-item>
        <el-descriptions-item label="来源类型">{{ energySourceTypeLabel(detail.sourceType) }}</el-descriptions-item>
        <el-descriptions-item label="加油/充电时间">{{ formatDateTime(detail.supplyAt) }}</el-descriptions-item>
        <el-descriptions-item label="补给数量">
          {{ detail.quantity ?? '—' }} {{ detail.unitCode || '' }}
        </el-descriptions-item>
        <el-descriptions-item label="单价">{{ amountText(detail.unitPrice) }}</el-descriptions-item>
        <el-descriptions-item label="总金额">
          {{ amountText(detail.totalAmount) }} {{ detail.currencyCode || '' }}
        </el-descriptions-item>
        <el-descriptions-item label="供应商ID">{{ detail.supplierId || '—' }}</el-descriptions-item>
        <el-descriptions-item label="供应商名称">{{ detail.supplierName || '—' }}</el-descriptions-item>
        <el-descriptions-item label="补给时累计里程">{{ amountText(detail.mileageReading) }}</el-descriptions-item>
        <el-descriptions-item label="补给时累计运行小时">{{ amountText(detail.operatingHours) }}</el-descriptions-item>
        <el-descriptions-item label="能源卡号">{{ detail.energyCardNo || '—' }}</el-descriptions-item>
        <el-descriptions-item label="外部交易流水号">{{ detail.externalTransactionNo || '—' }}</el-descriptions-item>
        <el-descriptions-item label="记录人"><GadRefLabel kind="person" :value="detail.recordedBy" /></el-descriptions-item>
        <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
        <el-descriptions-item label="备注" :span="2">{{ detail.remark || '—' }}</el-descriptions-item>
      </el-descriptions>
      <el-empty v-else description="暂无能源补给记录详情" />
    </div>
  </el-drawer>
</template>

<style scoped>
.energy-detail {
  padding: 0 12px;
  min-height: 240px;
}
</style>
