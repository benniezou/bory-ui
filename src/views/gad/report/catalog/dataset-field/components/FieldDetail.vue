<script setup lang="ts">
import { computed } from 'vue'

import {
  aggregationTypeLabel,
  fieldFlagLabel,
  fieldRoleLabel,
  fieldStatusLabel,
  fieldStatusTagType,
  fieldTypeLabel,
  type ReportDatasetFieldVO
} from '@/types/gad/report/catalog-dataset-field'
import { formatDateTime } from '@/utils/gad/common/display'

const props = defineProps<{
  modelValue: boolean
  detail: ReportDatasetFieldVO | null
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
  <el-drawer v-model="visible" title="数据集字段详情" size="760px" append-to-body>
    <div v-loading="loading" class="report-dataset-field-detail">
      <el-descriptions v-if="detail" :column="2" border>
        <el-descriptions-item label="所属数据集ID">{{ detail.datasetId || '—' }}</el-descriptions-item>
        <el-descriptions-item label="字段编码">{{ detail.fieldCode || '—' }}</el-descriptions-item>
        <el-descriptions-item label="字段名称">{{ detail.fieldName || '—' }}</el-descriptions-item>
        <el-descriptions-item label="来源字段">{{ detail.sourceField || '—' }}</el-descriptions-item>
        <el-descriptions-item label="字段类型">{{ fieldTypeLabel(detail.fieldType) }}</el-descriptions-item>
        <el-descriptions-item label="字段角色">{{ fieldRoleLabel(detail.fieldRole) }}</el-descriptions-item>
        <el-descriptions-item label="聚合类型">
          {{ aggregationTypeLabel(detail.aggregationType) }}
        </el-descriptions-item>
        <el-descriptions-item label="排序">{{ detail.sortOrder ?? '—' }}</el-descriptions-item>
        <el-descriptions-item label="可筛选">{{ fieldFlagLabel(detail.isFilterable) }}</el-descriptions-item>
        <el-descriptions-item label="可排序">{{ fieldFlagLabel(detail.isSortable) }}</el-descriptions-item>
        <el-descriptions-item label="可导出">{{ fieldFlagLabel(detail.isExportable) }}</el-descriptions-item>
        <el-descriptions-item label="敏感字段">{{ fieldFlagLabel(detail.isSensitive) }}</el-descriptions-item>
        <el-descriptions-item label="脱敏规则">{{ detail.maskRule || '—' }}</el-descriptions-item>
        <el-descriptions-item label="字段状态">
          <el-tag :type="fieldStatusTagType(detail.fieldStatus)" size="small">
            {{ fieldStatusLabel(detail.fieldStatus) }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
        <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
      </el-descriptions>
      <el-empty v-else description="暂无数据集字段详情" />
    </div>
  </el-drawer>
</template>

<style scoped>
.report-dataset-field-detail {
  padding: 0 12px;
  min-height: 240px;
}
</style>
