<script setup lang="ts">
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed } from 'vue'

import {
  driverStatusLabel,
  driverStatusTagType,
  driverTypeLabel,
  qualificationStatusLabel,
  qualificationStatusTagType,
  type VehicleDriverVO
} from '@/types/gad/vehicle/driver'
import { formatDateTime } from '@/utils/gad/common/display'

const props = defineProps<{
  modelValue: boolean
  detail: VehicleDriverVO | null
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
  <el-drawer v-model="visible" title="驾驶员档案详情" size="760px" append-to-body>
    <div v-loading="loading" class="driver-detail">
      <el-descriptions v-if="detail" :column="2" border>
        <el-descriptions-item label="员工姓名">{{ detail.employeeName || '—' }}</el-descriptions-item>
        <el-descriptions-item label="员工"><GadRefLabel kind="employee" :value="detail.employeeId" :company-id="props.companyId" /></el-descriptions-item>
        <el-descriptions-item label="工号">{{ detail.employeeNo || '—' }}</el-descriptions-item>
        <el-descriptions-item label="部门"><GadRefLabel kind="department" :value="detail.departmentId" :company-id="props.companyId" /></el-descriptions-item>
        <el-descriptions-item label="站点"><GadRefLabel kind="location" :value="detail.siteId" :company-id="props.companyId" /></el-descriptions-item>
        <el-descriptions-item label="人员类型">{{ driverTypeLabel(detail.driverType) }}</el-descriptions-item>
        <el-descriptions-item label="联系电话">{{ detail.mobile || '—' }}</el-descriptions-item>
        <el-descriptions-item label="档案状态">
          <el-tag :type="driverStatusTagType(detail.driverStatus)" size="small">
            {{ driverStatusLabel(detail.driverStatus) }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="资格状态">
          <el-tag :type="qualificationStatusTagType(detail.qualificationStatus)" size="small">
            {{ qualificationStatusLabel(detail.qualificationStatus) }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="有效期">
          {{ detail.effectiveFrom || '—' }} ~ {{ detail.effectiveTo || '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="创建人"><GadRefLabel kind="person" :value="detail.createdBy" :company-id="company" /></el-descriptions-item>
        <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
        <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
        <el-descriptions-item label="备注" :span="2">{{ detail.remark || '—' }}</el-descriptions-item>
      </el-descriptions>
      <el-empty v-else description="暂无驾驶员档案详情" />
    </div>
  </el-drawer>
</template>

<style scoped>
.driver-detail {
  padding: 0 12px;
  min-height: 240px;
}
</style>
