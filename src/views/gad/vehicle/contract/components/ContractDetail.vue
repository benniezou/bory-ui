<script setup lang="ts">
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed } from 'vue'

import {
  contractSettlementLabel,
  contractStatusLabel,
  contractStatusTagType,
  contractTypeLabel,
  type VehicleContractVO
} from '@/types/gad/vehicle/contract'
import { formatDateTime } from '@/utils/gad/common/display'

const props = defineProps<{
  modelValue: boolean
  detail: VehicleContractVO | null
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
  <el-drawer v-model="visible" title="车辆合同详情" size="760px" append-to-body>
    <div v-loading="loading" class="contract-detail">
      <el-descriptions v-if="detail" :column="2" border>
        <el-descriptions-item label="合同编号">{{ detail.contractNo || '—' }}</el-descriptions-item>
        <el-descriptions-item label="合同状态">
          <el-tag :type="contractStatusTagType(detail.contractStatus)" size="small">
            {{ contractStatusLabel(detail.contractStatus) }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="合同类型">{{ contractTypeLabel(detail.contractType) }}</el-descriptions-item>
        <el-descriptions-item label="车辆ID">{{ detail.vehicleId || '—' }}</el-descriptions-item>
        <el-descriptions-item label="站点"><GadRefLabel kind="location" :value="detail.siteId" :company-id="company" /></el-descriptions-item>
        <el-descriptions-item label="供应商ID">{{ detail.supplierId || '—' }}</el-descriptions-item>
        <el-descriptions-item label="供应商名称">{{ detail.supplierName || '—' }}</el-descriptions-item>
        <el-descriptions-item label="结算方式">{{ contractSettlementLabel(detail.settlementMethod) }}</el-descriptions-item>
        <el-descriptions-item label="开始日期">{{ detail.startDate || '—' }}</el-descriptions-item>
        <el-descriptions-item label="结束日期">{{ detail.endDate || '—' }}</el-descriptions-item>
        <el-descriptions-item label="合同金额">{{ detail.contractAmount ?? '—' }}</el-descriptions-item>
        <el-descriptions-item label="币种编码">{{ detail.currencyCode || '—' }}</el-descriptions-item>
        <el-descriptions-item label="附件关系ID">{{ detail.fileRelationId || '—' }}</el-descriptions-item>
        <el-descriptions-item label="创建人"><GadRefLabel kind="person" :value="detail.createdBy" :company-id="company" /></el-descriptions-item>
        <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
        <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
        <el-descriptions-item label="备注" :span="2">{{ detail.remark || '—' }}</el-descriptions-item>
      </el-descriptions>
      <el-empty v-else description="暂无合同详情" />
    </div>
  </el-drawer>
</template>

<style scoped>
.contract-detail {
  padding: 0 12px;
  min-height: 240px;
}
</style>
