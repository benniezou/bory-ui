<script setup lang="ts" name="CustomerChangeLogTab">
/**
 * 明细抽屉 - 变更审计日志选项卡
 *
 * - 日志表只增不改：库端触发器禁止 UPDATE/DELETE，页面只提供查询
 * - 支持按模块过滤（MASTER/CONTACT/ADDRESS/BANK/OWNER/TAG）
 * - 展开行查看变更前后快照（JSON，敏感字段已掩码）
 */
import type { CustomerChangeLog } from '@/types/api/erp/customer/info'
import { listCustomerLogs } from '@/api/erp/customer/info'
import { formatDateTime, logModuleLabels, logOperationLabels, logOperationTagType } from './shared'

const props = defineProps<{ customerId: string; version?: number }>()

const list = ref<CustomerChangeLog[]>([])
const loading = ref(false)
const moduleType = ref<string>('')

/** 抽屉每次重新拉取明细后 version 递增，日志同步刷新 */
watch(
  () => props.version,
  () => getList(),
)

/** 模块过滤选项：以字典常量渲染，避免页面散落硬编码 */
const moduleOptions = Object.entries(logModuleLabels).map(([value, label]) => ({ value, label }))

/** 快照 JSON 美化：空值返回占位符，解析失败时回退原文 */
function formatSnapshot(snapshot?: string): string {
  if (!snapshot) return '-'
  try {
    return JSON.stringify(JSON.parse(snapshot), null, 2)
  } catch {
    return snapshot
  }
}

function getList() {
  if (!props.customerId) return
  loading.value = true
  listCustomerLogs(props.customerId, moduleType.value || undefined)
    .then((res) => {
      list.value = res.data || []
    })
    .finally(() => {
      loading.value = false
    })
}

function handleModuleChange() {
  getList()
}

onMounted(getList)
</script>

<template>
  <div class="tab-panel">
    <div class="log-bar">
      <el-select v-model="moduleType" placeholder="全部模块" clearable size="small" style="width: 150px" @change="handleModuleChange">
        <el-option v-for="item in moduleOptions" :key="item.value" :label="item.label" :value="item.value" />
      </el-select>
      <el-button size="small" icon="Refresh" @click="getList">刷新</el-button>
      <span class="tab-tip">审计日志只增不改，最多展示最近 500 条；展开行可查看变更前后快照。</span>
    </div>

    <el-table v-loading="loading" :data="list" border size="small" max-height="420">
      <el-table-column type="expand" width="36">
        <template #default="scope">
          <div class="snapshot-wrap">
            <div class="snapshot-col">
              <div class="snapshot-title">变更前</div>
              <pre class="snapshot">{{ formatSnapshot(scope.row.beforeSnapshot) }}</pre>
            </div>
            <div class="snapshot-col">
              <div class="snapshot-title">变更后</div>
              <pre class="snapshot">{{ formatSnapshot(scope.row.afterSnapshot) }}</pre>
            </div>
          </div>
        </template>
      </el-table-column>
      <el-table-column label="操作时间" width="160" align="center">
        <template #default="scope">{{ formatDateTime(scope.row.operateTime) }}</template>
      </el-table-column>
      <el-table-column label="模块" width="100" align="center">
        <template #default="scope">{{ logModuleLabels[scope.row.moduleType] || scope.row.moduleType || '-' }}</template>
      </el-table-column>
      <el-table-column label="操作类型" width="110" align="center">
        <template #default="scope">
          <el-tag :type="logOperationTagType(scope.row.operationType)" effect="plain" size="small">
            {{ logOperationLabels[scope.row.operationType] || scope.row.operationType || '-' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="操作人" prop="operator" width="110" align="center" />
      <el-table-column label="变更说明" prop="changeReason" min-width="200" :show-overflow-tooltip="true" />
    </el-table>
  </div>
</template>

<style scoped>
.log-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
  padding: 8px 10px;
  background: var(--erp-surface-2);
  border: 1px solid var(--erp-border);
}
.tab-tip {
  color: var(--erp-text-3);
  font-size: 12px;
}
.snapshot-wrap {
  display: flex;
  gap: 12px;
  padding: 8px 12px;
}
.snapshot-col {
  flex: 1;
  min-width: 0;
}
.snapshot-title {
  margin-bottom: 4px;
  font-size: 12px;
  font-weight: 600;
  color: var(--erp-heading);
}
.snapshot {
  margin: 0;
  padding: 8px;
  max-height: 220px;
  overflow: auto;
  font-family: Consolas, Monaco, monospace;
  font-size: 12px;
  line-height: 1.5;
  color: var(--erp-text-1);
  background: var(--erp-surface-2);
  border: 1px solid var(--erp-border);
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
