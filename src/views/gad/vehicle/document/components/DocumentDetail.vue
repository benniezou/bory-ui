<script setup lang="ts">
import { computed } from 'vue'

import {
  documentStatusLabel,
  documentStatusTagType,
  documentTypeLabel,
  type VehicleDocumentVO
} from '@/types/gad/vehicle/document'
import { formatDateTime } from '@/utils/gad/common/display'

const props = defineProps<{
  modelValue: boolean
  detail: VehicleDocumentVO | null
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
  <el-drawer v-model="visible" title="车辆证照详情" size="760px" append-to-body>
    <div v-loading="loading" class="doc-detail">
      <el-descriptions v-if="detail" :column="2" border>
        <el-descriptions-item label="证照名称">{{ detail.documentName || '—' }}</el-descriptions-item>
        <el-descriptions-item label="证照编号">{{ detail.documentNo || '—' }}</el-descriptions-item>
        <el-descriptions-item label="证照类型">{{ documentTypeLabel(detail.documentType) }}</el-descriptions-item>
        <el-descriptions-item label="证照状态">
          <el-tag :type="documentStatusTagType(detail.documentStatus)" size="small">
            {{ documentStatusLabel(detail.documentStatus) }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="车辆ID">{{ detail.vehicleId || '—' }}</el-descriptions-item>
        <el-descriptions-item label="发证机关">{{ detail.issuingAuthority || '—' }}</el-descriptions-item>
        <el-descriptions-item label="签发日期">{{ detail.issueDate || '—' }}</el-descriptions-item>
        <el-descriptions-item label="截止日期">{{ detail.expiryDate || '—' }}</el-descriptions-item>
        <el-descriptions-item label="附件关系ID">{{ detail.fileRelationId || '—' }}</el-descriptions-item>
        <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
        <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
        <el-descriptions-item label="备注" :span="2">{{ detail.remark || '—' }}</el-descriptions-item>
      </el-descriptions>
      <el-empty v-else description="暂无证照详情" />
    </div>
  </el-drawer>
</template>

<style scoped>
.doc-detail {
  padding: 0 12px;
  min-height: 240px;
}
</style>
