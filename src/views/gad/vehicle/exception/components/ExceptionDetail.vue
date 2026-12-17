<script setup lang="ts">
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed } from 'vue'

import {
  exceptionSeverityLabel,
  exceptionSeverityTagType,
  exceptionStatusLabel,
  exceptionStatusTagType,
  exceptionTypeLabel,
  stopVehicleLabel,
  type VehicleExceptionVO
} from '@/types/gad/vehicle/exception'
import { formatDateTime } from '@/utils/gad/common/display'

const props = defineProps<{
  modelValue: boolean
  detail: VehicleExceptionVO | null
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
</script>

<template>
  <el-drawer v-model="visible" title="异常记录详情" size="780px" append-to-body>
    <div v-loading="loading" class="exception-detail">
      <el-descriptions v-if="detail" :column="2" border>
        <el-descriptions-item label="异常编号">{{ detail.exceptionNo || '—' }}</el-descriptions-item>
        <el-descriptions-item label="处理状态">
          <el-tag :type="exceptionStatusTagType(detail.handlingStatus)" size="small">
            {{ exceptionStatusLabel(detail.handlingStatus) }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="异常类型">{{ exceptionTypeLabel(detail.exceptionType) }}</el-descriptions-item>
        <el-descriptions-item label="严重程度">
          <el-tag :type="exceptionSeverityTagType(detail.severityLevel)" size="small">
            {{ exceptionSeverityLabel(detail.severityLevel) }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="车辆ID">{{ detail.vehicleId || '—' }}</el-descriptions-item>
        <el-descriptions-item label="站点"><GadRefLabel kind="location" :value="detail.siteId" :company-id="company" /></el-descriptions-item>
        <el-descriptions-item label="行程ID">{{ detail.tripId || '—' }}</el-descriptions-item>
        <el-descriptions-item label="关联检查记录ID">{{ detail.checkRecordId || '—' }}</el-descriptions-item>
        <el-descriptions-item label="异常发生时间">{{ formatDateTime(detail.exceptionAt) }}</el-descriptions-item>
        <el-descriptions-item label="是否要求停用车辆">{{ stopVehicleLabel(detail.stopVehicle) }}</el-descriptions-item>
        <el-descriptions-item label="关联维修保养单ID">{{ detail.maintenanceId || '—' }}</el-descriptions-item>
        <el-descriptions-item label="处理责任人"><GadRefLabel kind="person" :value="detail.responsibleId" /></el-descriptions-item>
        <el-descriptions-item label="解决时间">{{ formatDateTime(detail.resolvedAt) }}</el-descriptions-item>
        <el-descriptions-item label="上报人"><GadRefLabel kind="person" :value="detail.reportedBy" /></el-descriptions-item>
        <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
        <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
        <el-descriptions-item label="异常描述" :span="2">
          {{ detail.exceptionDescription || '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="处理结果" :span="2">
          {{ detail.resolution || '—' }}
        </el-descriptions-item>
      </el-descriptions>
      <el-empty v-else description="暂无异常记录详情" />
    </div>
  </el-drawer>
</template>

<style scoped>
.exception-detail {
  padding: 0 12px;
  min-height: 240px;
}
</style>
