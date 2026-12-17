<script setup lang="ts">
import { computed } from 'vue'

import {
  categoryStatusLabel,
  categoryStatusTagType,
  scopeTypeLabel,
  type ReportCategoryVO
} from '@/types/gad/report/catalog-category'
import { formatDateTime } from '@/utils/gad/common/display'

const props = defineProps<{
  modelValue: boolean
  detail: ReportCategoryVO | null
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
  <el-drawer v-model="visible" title="报表分类详情" size="760px" append-to-body>
    <div v-loading="loading" class="report-category-detail">
      <el-descriptions v-if="detail" :column="2" border>
        <el-descriptions-item label="分类编码">{{ detail.categoryCode || '—' }}</el-descriptions-item>
        <el-descriptions-item label="分类名称">{{ detail.categoryName || '—' }}</el-descriptions-item>
        <el-descriptions-item label="归属范围">{{ scopeTypeLabel(detail.scopeType) }}</el-descriptions-item>
        <el-descriptions-item label="归属公司">{{ detail.companyId || '集团公共' }}</el-descriptions-item>
        <el-descriptions-item label="上级分类ID">{{ detail.parentId || '根分类' }}</el-descriptions-item>
        <el-descriptions-item label="分类层级">{{ detail.categoryLevel ?? '—' }}</el-descriptions-item>
        <el-descriptions-item label="分类路径" :span="2">
          {{ detail.categoryPath || '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="排序">{{ detail.sortOrder ?? '—' }}</el-descriptions-item>
        <el-descriptions-item label="状态">
          <el-tag :type="categoryStatusTagType(detail.status)" size="small">
            {{ categoryStatusLabel(detail.status) }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="创建人">{{ detail.createdBy || '—' }}</el-descriptions-item>
        <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
        <el-descriptions-item label="更新人">{{ detail.updatedBy || '—' }}</el-descriptions-item>
        <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
        <el-descriptions-item label="备注" :span="2">{{ detail.remark || '—' }}</el-descriptions-item>
      </el-descriptions>
      <el-empty v-else description="暂无报表分类详情" />
    </div>
  </el-drawer>
</template>

<style scoped>
.report-category-detail {
  padding: 0 12px;
  min-height: 240px;
}
</style>
