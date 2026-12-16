<script setup lang="ts">
import type { SupplierReference } from '@/types/gad/vendor/vendor'

/**
 * 供应商主档只读面板（GAD-FE-04.4.7.4）。
 *
 * 数据来源只有一个：后端按 `supplierId` 回查供应商模块后返回的快照
 * （详情里的 `supplierReference`）。前端**不**直接调供应商模块的
 * `/supplier/v1/...`：那套接口当前不存在，写上去就是假接口。
 *
 * 因此新建态在保存前拿不到快照，面板会明确说明「保存后由后端回查」，
 * 而不是显示一片空白让人以为加载失败。
 */
const props = withDefaults(
  defineProps<{
    supplier?: SupplierReference
    loading?: boolean
    /** 已选供应商 ID，用于「还没拿到快照」时给一句可核对的话 */
    supplierId?: string
  }>(),
  {
    loading: false,
    supplierId: ''
  }
)

const emptyTip = '尚未加载供应商主档信息；保存后由后端按 supplierId 回查供应商模块'
</script>

<template>
  <el-card shadow="never" class="supplier-panel" v-loading="props.loading">
    <template #header>
      <div class="supplier-panel__header">
        <strong>供应商主档信息（只读）</strong>
        <el-tag v-if="props.supplier?.supplierStatus" size="small" type="info">
          {{ props.supplier.supplierStatus }}
        </el-tag>
      </div>
    </template>

    <el-descriptions v-if="props.supplier" :column="2" border size="small">
      <el-descriptions-item label="供应商编号">
        {{ props.supplier.supplierCode || '—' }}
      </el-descriptions-item>
      <el-descriptions-item label="供应商名称">
        {{ props.supplier.supplierName || '—' }}
      </el-descriptions-item>
      <el-descriptions-item label="税号">
        {{ props.supplier.taxNumber || '—' }}
      </el-descriptions-item>
      <el-descriptions-item label="供应商状态">
        {{ props.supplier.supplierStatus || '—' }}
      </el-descriptions-item>
      <el-descriptions-item label="注册地址" :span="2">
        {{ props.supplier.registeredAddress || '—' }}
      </el-descriptions-item>
    </el-descriptions>

    <el-empty v-else :image-size="60" :description="emptyTip">
      <p v-if="props.supplierId" class="supplier-panel__id">
        当前供应商 ID：{{ props.supplierId }}
      </p>
    </el-empty>

    <el-alert
      class="supplier-panel__tip"
      type="info"
      :closable="false"
      title="供应商主档由供应商模块维护，行政管理模块仅建立关联，不修改供应商主档。"
    />
  </el-card>
</template>

<style scoped>
.supplier-panel {
  margin: 0 0 18px;
}

.supplier-panel__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.supplier-panel__id {
  margin: 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.supplier-panel__tip {
  margin-top: 12px;
}
</style>
