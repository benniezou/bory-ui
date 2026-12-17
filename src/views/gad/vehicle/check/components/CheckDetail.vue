<script setup lang="ts">
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed } from 'vue'

import {
  checkResultLabel,
  checkResultTagType,
  checkTypeLabel,
  vehicleRestrictedLabel,
  type VehicleCheckRecordVO
} from '@/types/gad/vehicle/check'
import { formatDateTime } from '@/utils/gad/common/display'

const props = defineProps<{
  modelValue: boolean
  detail: VehicleCheckRecordVO | null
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
  <el-drawer v-model="visible" title="车辆检查记录详情" size="760px" append-to-body>
    <div v-loading="loading" class="check-detail">
      <el-descriptions v-if="detail" :column="2" border>
        <el-descriptions-item label="检查编号">{{ detail.checkNo || '—' }}</el-descriptions-item>
        <el-descriptions-item label="检查类型">{{ checkTypeLabel(detail.checkType) }}</el-descriptions-item>
        <el-descriptions-item label="车辆ID">{{ detail.vehicleId || '—' }}</el-descriptions-item>
        <el-descriptions-item label="站点"><GadRefLabel kind="location" :value="detail.siteId" :company-id="company" /></el-descriptions-item>
        <el-descriptions-item label="检查时间">{{ formatDateTime(detail.checkAt) }}</el-descriptions-item>
        <el-descriptions-item label="检查人">
          <template v-if="detail.checkerName">{{ detail.checkerName }}</template>
          <GadRefLabel v-else kind="person" :value="detail.checkerId" :company-id="company" />
        </el-descriptions-item>
        <el-descriptions-item label="检查结果">
          <el-tag :type="checkResultTagType(detail.checkResult)" size="small">
            {{ checkResultLabel(detail.checkResult) }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="是否限制使用">
          <el-tag :type="detail.vehicleRestricted === 1 ? 'danger' : 'success'" size="small">
            {{ vehicleRestrictedLabel(detail.vehicleRestricted) }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="里程读数">{{ detail.mileageReading ?? '—' }}</el-descriptions-item>
        <el-descriptions-item label="运行小时数">{{ detail.operatingHours ?? '—' }}</el-descriptions-item>
        <el-descriptions-item label="缺陷数量">{{ detail.defectCount ?? '—' }}</el-descriptions-item>
        <el-descriptions-item label="复核状态">
          <el-tag :type="detail.confirmedBy ? 'success' : 'warning'" size="small">
            {{ detail.confirmedBy ? '已复核' : '未复核' }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="复核人"><GadRefLabel kind="person" :value="detail.confirmedBy" :company-id="company" /></el-descriptions-item>
        <el-descriptions-item label="复核时间">{{ formatDateTime(detail.confirmedAt) }}</el-descriptions-item>
        <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
        <el-descriptions-item label="备注" :span="2">{{ detail.remark || '—' }}</el-descriptions-item>
      </el-descriptions>
      <el-empty v-else description="暂无检查记录详情" />
    </div>
  </el-drawer>
</template>

<style scoped>
.check-detail {
  padding: 0 12px;
  min-height: 240px;
}
</style>
