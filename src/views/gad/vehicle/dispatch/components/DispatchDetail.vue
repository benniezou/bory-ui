<script setup lang="ts">
import { computed } from 'vue'

import {
  dispatchSourceLabel,
  dispatchStatusLabel,
  dispatchStatusTagType,
  dispatchTypeLabel,
  type VehicleDispatchVO
} from '@/types/gad/vehicle/dispatch'
import { formatDateTime } from '@/utils/gad/common/display'

const props = defineProps<{
  modelValue: boolean
  detail: VehicleDispatchVO | null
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
  <el-drawer v-model="visible" title="派车单详情" size="780px" append-to-body>
    <div v-loading="loading" class="dispatch-detail">
      <el-descriptions v-if="detail" :column="2" border>
        <el-descriptions-item label="派车单编号">{{ detail.dispatchNo || '—' }}</el-descriptions-item>
        <el-descriptions-item label="派车状态">
          <el-tag :type="dispatchStatusTagType(detail.dispatchStatus)" size="small">
            {{ dispatchStatusLabel(detail.dispatchStatus) }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="派车类型">{{ dispatchTypeLabel(detail.dispatchType) }}</el-descriptions-item>
        <el-descriptions-item label="派车来源">{{ dispatchSourceLabel(detail.dispatchSource) }}</el-descriptions-item>
        <el-descriptions-item label="车辆ID">{{ detail.vehicleId || '—' }}</el-descriptions-item>
        <el-descriptions-item label="驾驶员ID">{{ detail.driverId || '—' }}</el-descriptions-item>
        <el-descriptions-item label="关联申请ID">{{ detail.applicationId || '—' }}</el-descriptions-item>
        <el-descriptions-item label="站点ID">{{ detail.siteId || '—' }}</el-descriptions-item>
        <el-descriptions-item label="派车日期">{{ detail.dispatchDate || '—' }}</el-descriptions-item>
        <el-descriptions-item label="计划出发时间">{{ formatDateTime(detail.plannedDepartureAt) }}</el-descriptions-item>
        <el-descriptions-item label="计划返回时间">{{ formatDateTime(detail.plannedReturnAt) }}</el-descriptions-item>
        <el-descriptions-item label="出发地点ID">{{ detail.startLocationId || '—' }}</el-descriptions-item>
        <el-descriptions-item label="目的地ID">{{ detail.destinationLocationId || '—' }}</el-descriptions-item>
        <el-descriptions-item label="确认人">{{ detail.confirmedBy || '—' }}</el-descriptions-item>
        <el-descriptions-item label="确认时间">{{ formatDateTime(detail.confirmedAt) }}</el-descriptions-item>
        <el-descriptions-item label="版本号">v{{ detail.version ?? 0 }}</el-descriptions-item>
        <el-descriptions-item label="创建人">{{ detail.createdBy || '—' }}</el-descriptions-item>
        <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
        <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
        <el-descriptions-item label="派车事由" :span="2">{{ detail.dispatchPurpose || '—' }}</el-descriptions-item>
        <el-descriptions-item label="随车人员快照" :span="2">{{ detail.passengerSnapshot || '—' }}</el-descriptions-item>
        <el-descriptions-item label="备注" :span="2">{{ detail.remark || '—' }}</el-descriptions-item>
      </el-descriptions>
      <el-empty v-else description="暂无派车单详情" />
    </div>
  </el-drawer>
</template>

<style scoped>
.dispatch-detail {
  padding: 0 12px;
  min-height: 240px;
}
</style>
