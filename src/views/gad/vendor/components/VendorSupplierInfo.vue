<script setup lang="ts">
import type { SupplierReference } from '@/types/gad/vendor/vendor'

/**
 * 供应商主档信息（只读，GAD-FE-04.4.7.5）。
 *
 * 数据来自后端按 supplierId 回查供应商模块后的快照，页面只渲染不编辑。
 * 快照缺失时明确说明「后端未返回」，不伪造编码/名称。
 */
const props = withDefaults(
  defineProps<{
    data?: SupplierReference
    supplierId?: string
  }>(),
  {
    supplierId: ''
  }
)
</script>

<template>
  <el-card shadow="never" class="supplier-info">
    <template #header>
      <div class="supplier-info__header">
        <strong>供应商主档信息</strong>
        <el-tag type="info" size="small">只读</el-tag>
      </div>
    </template>

    <el-descriptions v-if="props.data" :column="2" border size="small">
      <el-descriptions-item label="供应商编号">
        {{ props.data.supplierCode || '—' }}
      </el-descriptions-item>
      <el-descriptions-item label="供应商名称">
        {{ props.data.supplierName || '—' }}
      </el-descriptions-item>
      <el-descriptions-item label="税号">
        {{ props.data.taxNumber || '—' }}
      </el-descriptions-item>
      <el-descriptions-item label="供应商状态">
        {{ props.data.supplierStatus || '—' }}
      </el-descriptions-item>
      <el-descriptions-item label="注册地址" :span="2">
        {{ props.data.registeredAddress || '—' }}
      </el-descriptions-item>
    </el-descriptions>

    <el-empty v-else :image-size="56">
      <template #description>
        <span>
          后端未返回供应商主档快照{{ props.supplierId ? `（供应商 ID ${props.supplierId}）` : '' }}
        </span>
      </template>
    </el-empty>

    <el-alert
      class="supplier-info__tip"
      type="info"
      :closable="false"
      title="供应商主档由供应商模块维护，GAD 只建立关联，不修改供应商信息。"
    />
  </el-card>
</template>

<style scoped>
.supplier-info {
  margin-bottom: 12px;
}

.supplier-info__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.supplier-info__tip {
  margin-top: 12px;
}
</style>
