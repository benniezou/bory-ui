<script setup lang="ts">
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed } from 'vue'

import {
  accidentResponsibilityLabel,
  accidentSeverityLabel,
  accidentSeverityTagType,
  accidentStatusLabel,
  accidentStatusTagType,
  accidentTypeLabel,
  type VehicleAccidentVO
} from '@/types/gad/vehicle/accident'
import { formatDateTime } from '@/utils/gad/common/display'

const props = defineProps<{
  modelValue: boolean
  detail: VehicleAccidentVO | null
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
  <el-drawer v-model="visible" title="事故记录详情" size="820px" append-to-body>
    <div v-loading="loading" class="accident-detail">
      <el-descriptions v-if="detail" :column="2" border>
        <el-descriptions-item label="事故编号">{{ detail.accidentNo || '—' }}</el-descriptions-item>
        <el-descriptions-item label="处理状态">
          <el-tag :type="accidentStatusTagType(detail.handlingStatus)" size="small">
            {{ accidentStatusLabel(detail.handlingStatus) }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="事故类型">{{ accidentTypeLabel(detail.accidentType) }}</el-descriptions-item>
        <el-descriptions-item label="严重程度">
          <el-tag :type="accidentSeverityTagType(detail.severityLevel)" size="small">
            {{ accidentSeverityLabel(detail.severityLevel) }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="车辆ID">{{ detail.vehicleId || '—' }}</el-descriptions-item>
        <el-descriptions-item label="站点"><GadRefLabel kind="location" :value="detail.siteId" :company-id="company" /></el-descriptions-item>
        <el-descriptions-item label="驾驶员档案"><GadRefLabel kind="driver" :value="detail.driverId" :company-id="company" /></el-descriptions-item>
        <el-descriptions-item label="行程ID">{{ detail.tripId || '—' }}</el-descriptions-item>
        <el-descriptions-item label="事故发生时间">{{ formatDateTime(detail.accidentAt) }}</el-descriptions-item>
        <el-descriptions-item label="事故地点">{{ detail.accidentLocation || '—' }}</el-descriptions-item>
        <el-descriptions-item label="财产损失金额">
          {{ detail.propertyLossAmount ?? '—' }} {{ detail.currencyCode || '' }}
        </el-descriptions-item>
        <el-descriptions-item label="责任类型">{{ accidentResponsibilityLabel(detail.responsibilityType) }}</el-descriptions-item>
        <el-descriptions-item label="事故资料附件ID">{{ detail.fileRelationId || '—' }}</el-descriptions-item>
        <el-descriptions-item label="上报人"><GadRefLabel kind="person" :value="detail.reportedBy" /></el-descriptions-item>
        <el-descriptions-item label="上报时间">{{ formatDateTime(detail.reportedAt) }}</el-descriptions-item>
        <el-descriptions-item label="处理人"><GadRefLabel kind="person" :value="detail.handledBy" /></el-descriptions-item>
        <el-descriptions-item label="结案时间">{{ formatDateTime(detail.closedAt) }}</el-descriptions-item>
        <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
        <el-descriptions-item label="事故经过及说明" :span="2">
          {{ detail.accidentDescription || '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="人员伤害情况" :span="2">
          {{ detail.injuryDescription || '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="调查结论" :span="2">
          {{ detail.investigationResult || '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="整改措施" :span="2">
          {{ detail.correctiveAction || '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="备注" :span="2">{{ detail.remark || '—' }}</el-descriptions-item>
      </el-descriptions>
      <el-empty v-else description="暂无事故记录详情" />
    </div>
  </el-drawer>
</template>

<style scoped>
.accident-detail {
  padding: 0 12px;
  min-height: 240px;
}
</style>
