<script setup lang="ts">
import type { GadRefKind } from '@/api/gad/common/ref-label'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed } from 'vue'

import {
  dataScopeTypeLabel,
  permissionStatusLabel,
  permissionStatusTagType,
  permissionTypeLabel,
  principalTypeLabel,
  type ReportPermissionVO
} from '@/types/gad/report/governance-permission'
import { formatDateTime } from '@/utils/gad/common/display'

const props = defineProps<{
  modelValue: boolean
  detail: ReportPermissionVO | null
  loading: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [visible: boolean]
}>()

function principalRefKind(type: string): GadRefKind {
  if (type === 'USER') return 'user'
  if (type === 'DEPARTMENT') return 'department'
  return 'role'
}

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value)
})
</script>

<template>
  <el-drawer v-model="visible" title="报表权限详情" size="760px" append-to-body>
    <div v-loading="loading" class="report-permission-detail">
      <el-descriptions v-if="detail" :column="2" border>
        <el-descriptions-item label="报表ID">{{ detail.reportId || '—' }}</el-descriptions-item>
        <el-descriptions-item label="授权对象类型">
          {{ principalTypeLabel(detail.principalType) }}
        </el-descriptions-item>
        <el-descriptions-item label="授权对象"><GadRefLabel :kind="principalRefKind(detail.principalType)" :value="detail.principalId" /></el-descriptions-item>
        <el-descriptions-item label="权限类型">
          {{ permissionTypeLabel(detail.permissionType) }}
        </el-descriptions-item>
        <el-descriptions-item label="数据范围">
          {{ dataScopeTypeLabel(detail.dataScopeType) }}
        </el-descriptions-item>
        <el-descriptions-item label="授权状态">
          <el-tag :type="permissionStatusTagType(detail.permissionStatus)" size="small">
            {{ permissionStatusLabel(detail.permissionStatus) }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="授权人"><GadRefLabel kind="person" :value="detail.grantedBy" /></el-descriptions-item>
        <el-descriptions-item label="生效时间">
          {{ formatDateTime(detail.effectiveFrom) }}
        </el-descriptions-item>
        <el-descriptions-item label="失效时间">
          {{ formatDateTime(detail.effectiveTo) }}
        </el-descriptions-item>
        <el-descriptions-item label="创建时间" :span="2">
          {{ formatDateTime(detail.createdAt) }}
        </el-descriptions-item>
      </el-descriptions>
      <el-empty v-else description="暂无报表权限详情" />
    </div>
  </el-drawer>
</template>

<style scoped>
.report-permission-detail {
  padding: 0 12px;
  min-height: 240px;
}
</style>
