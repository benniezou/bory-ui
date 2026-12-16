<script setup lang="ts">
import { ref, watch } from 'vue'

import { listVendorContracts } from '@/api/gad/vendor/vendor'
import type { VendorContractItem } from '@/types/gad/vendor/vendor'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import {
  vendorContractAmountText,
  vendorContractDateRange
} from '../vendor-page'

/**
 * 关联合同（只读，GAD-FE-04.4.7.5）。
 *
 * 合同归 GAD 合同模块维护，这里只做聚合查询：不提供新建、变更、续签、终止入口。
 * 请求带序号：切换服务商时旧响应不得覆盖新记录。
 */
const props = defineProps<{
  vendorId: string
  companyId: string
}>()

const loading = ref(false)
const rows = ref<VendorContractItem[]>([])
const total = ref(0)
const pageNum = ref(1)
const pageSize = ref(10)
const errorMessage = ref('')

let requestSeq = 0

async function loadContracts(): Promise<void> {
  if (props.vendorId === '' || props.companyId === '') return

  const seq = requestSeq + 1
  requestSeq = seq
  loading.value = true
  errorMessage.value = ''

  try {
    const result = await listVendorContracts(props.vendorId, props.companyId, {
      pageNum: pageNum.value,
      pageSize: pageSize.value
    })
    if (seq !== requestSeq) return
    rows.value = result.rows
    total.value = result.total
  } catch (error) {
    if (seq !== requestSeq) return
    rows.value = []
    total.value = 0
    errorMessage.value = normalizeError(error).message
  } finally {
    if (seq === requestSeq) loading.value = false
  }
}

function onPageChange(page: number): void {
  pageNum.value = page
  void loadContracts()
}

function onSizeChange(size: number): void {
  pageSize.value = size
  pageNum.value = 1
  void loadContracts()
}

watch(
  () => [props.vendorId, props.companyId],
  () => {
    pageNum.value = 1
    rows.value = []
    total.value = 0
    errorMessage.value = ''
    requestSeq += 1
    void loadContracts()
  },
  { immediate: true }
)
</script>

<template>
  <el-card shadow="never" class="contract-list">
    <template #header>
      <div class="contract-list__header">
        <strong>关联合同</strong>
        <el-tag type="info" size="small">只读 · 合同由合同模块维护</el-tag>
      </div>
    </template>

    <el-empty
      v-if="!loading && errorMessage !== ''"
      :image-size="64"
      :description="errorMessage"
    >
      <el-button size="small" @click="loadContracts">重试</el-button>
    </el-empty>

    <template v-else>
      <el-table v-loading="loading" :data="rows" row-key="contractId" border size="small">
        <el-table-column prop="contractNo" label="合同编号" min-width="150" show-overflow-tooltip />
        <el-table-column prop="contractName" label="合同名称" min-width="180" show-overflow-tooltip />
        <el-table-column prop="contractTypeName" label="合同类型" min-width="120" />
        <el-table-column label="有效期" min-width="200">
          <template #default="{ row }">
            {{ vendorContractDateRange(row) }}
          </template>
        </el-table-column>
        <el-table-column label="金额" width="150" align="right">
          <template #default="{ row }">
            {{ vendorContractAmountText(row) }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="110">
          <template #default="{ row }">
            <el-tag size="small">{{ row.statusName || row.status || '—' }}</el-tag>
          </template>
        </el-table-column>

        <template #empty>
          <el-empty :image-size="64" description="暂无关联合同" />
        </template>
      </el-table>

      <div v-if="total > 0" class="contract-list__pagination">
        <el-pagination
          :current-page="pageNum"
          :page-size="pageSize"
          :total="total"
          :page-sizes="[10, 20, 50]"
          layout="total, sizes, prev, pager, next"
          small
          @current-change="onPageChange"
          @size-change="onSizeChange"
        />
      </div>
    </template>
  </el-card>
</template>

<style scoped>
.contract-list {
  margin-bottom: 12px;
}

.contract-list__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.contract-list__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
</style>
