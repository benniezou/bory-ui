<script setup lang="ts">
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed } from 'vue'

import {
  applicationStatusLabel,
  applicationStatusTagType,
  applicationTypeLabel,
  reviewResultLabel,
  reviewResultTagType,
  type VehicleApplicationDetailVO
} from '@/types/gad/vehicle/application'
import { formatDateTime } from '@/utils/gad/common/display'

const props = defineProps<{
  modelValue: boolean
  detail: VehicleApplicationDetailVO | null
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
  <el-drawer v-model="visible" title="用车申请详情" size="820px" append-to-body>
    <div v-loading="loading" class="app-detail">
      <template v-if="detail">
        <el-descriptions :column="2" border>
          <el-descriptions-item label="申请编号">{{ detail.applicationNo || '—' }}</el-descriptions-item>
          <el-descriptions-item label="申请状态">
            <el-tag :type="applicationStatusTagType(detail.applicationStatus)" size="small">
              {{ applicationStatusLabel(detail.applicationStatus) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="申请人">
            <template v-if="detail.applicantName">{{ detail.applicantName }}</template>
            <GadRefLabel v-else kind="person" :value="detail.applicantId" :company-id="company" />
          </el-descriptions-item>
          <el-descriptions-item label="部门">
            <template v-if="detail.departmentName">{{ detail.departmentName }}</template>
            <GadRefLabel v-else kind="department" :value="detail.departmentId" :company-id="company" />
          </el-descriptions-item>
          <el-descriptions-item label="联系电话">{{ detail.contactMobile || '—' }}</el-descriptions-item>
          <el-descriptions-item label="用车类型">{{ applicationTypeLabel(detail.applicationType) }}</el-descriptions-item>
          <el-descriptions-item label="乘车人数">{{ detail.passengerCount ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="站点"><GadRefLabel kind="location" :value="detail.siteId" :company-id="company" /></el-descriptions-item>
          <el-descriptions-item label="用车事由" :span="2">{{ detail.travelPurpose || '—' }}</el-descriptions-item>
          <el-descriptions-item label="出发地点">
            {{ detail.departureAddress || '—' }}
            <template v-if="detail.departureLocationId">（<GadRefLabel kind="location" :value="detail.departureLocationId" :company-id="company" />）</template>
          </el-descriptions-item>
          <el-descriptions-item label="目的地">
            {{ detail.destinationAddress || '—' }}
            <template v-if="detail.destinationLocationId">（<GadRefLabel kind="location" :value="detail.destinationLocationId" :company-id="company" />）</template>
          </el-descriptions-item>
          <el-descriptions-item label="计划出发时间">{{ formatDateTime(detail.plannedDepartureAt) }}</el-descriptions-item>
          <el-descriptions-item label="计划返回时间">{{ formatDateTime(detail.plannedReturnAt) }}</el-descriptions-item>
          <el-descriptions-item label="车型分类ID">{{ detail.vehicleCategoryId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="指派车辆ID">{{ detail.assignedVehicleId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="指派驾驶员"><GadRefLabel kind="driver" :value="detail.assignedDriverId" :company-id="company" /></el-descriptions-item>
          <el-descriptions-item label="审核轮次">{{ detail.reviewLevel ?? 0 }}</el-descriptions-item>
          <el-descriptions-item label="审核结果">
            <el-tag :type="reviewResultTagType(detail.reviewResult)" size="small">
              {{ reviewResultLabel(detail.reviewResult) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="审核人"><GadRefLabel kind="person" :value="detail.reviewedBy" :company-id="company" /></el-descriptions-item>
          <el-descriptions-item label="审核时间">{{ formatDateTime(detail.reviewedAt) }}</el-descriptions-item>
          <el-descriptions-item label="提交时间">{{ formatDateTime(detail.submittedAt) }}</el-descriptions-item>
          <el-descriptions-item label="审核意见" :span="2">{{ detail.reviewComment || '—' }}</el-descriptions-item>
          <el-descriptions-item label="创建人"><GadRefLabel kind="person" :value="detail.createdBy" :company-id="company" /></el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
          <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
          <el-descriptions-item label="版本号">v{{ detail.version ?? 0 }}</el-descriptions-item>
          <el-descriptions-item label="备注" :span="2">{{ detail.remark || '—' }}</el-descriptions-item>
        </el-descriptions>

        <div class="app-detail__section-title">审核记录</div>
        <el-table :data="detail.reviews ?? []" border stripe row-key="id" empty-text="暂无审核记录">
          <el-table-column label="轮次" width="70" align="center">
            <template #default="{ row }">
              {{ row.reviewLevel ?? '—' }}
            </template>
          </el-table-column>
          <el-table-column label="审核人" min-width="110">
            <template #default="{ row }">
              <template v-if="row.reviewerName">{{ row.reviewerName }}</template>
              <GadRefLabel v-else kind="person" :value="row.reviewerId" :company-id="company" />
            </template>
          </el-table-column>
          <el-table-column label="审核结果" width="110" align="center">
            <template #default="{ row }">
              <el-tag :type="reviewResultTagType(row.reviewResult)" size="small">
                {{ reviewResultLabel(row.reviewResult) }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="审核意见" min-width="180" show-overflow-tooltip>
            <template #default="{ row }">
              {{ row.reviewComment || '—' }}
            </template>
          </el-table-column>
          <el-table-column label="审核时间" width="165">
            <template #default="{ row }">
              {{ formatDateTime(row.reviewedAt) }}
            </template>
          </el-table-column>
          <el-table-column label="快照" min-width="160" show-overflow-tooltip>
            <template #default="{ row }">
              {{ row.reviewSnapshot || '—' }}
            </template>
          </el-table-column>
        </el-table>
      </template>
      <el-empty v-else description="暂无用车申请详情" />
    </div>
  </el-drawer>
</template>

<style scoped>
.app-detail {
  padding: 0 12px;
  min-height: 240px;
}

.app-detail__section-title {
  margin: 16px 0 8px;
  font-size: 14px;
  font-weight: 600;
}
</style>
