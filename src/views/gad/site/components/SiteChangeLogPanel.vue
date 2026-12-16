<template>
  <div>
    <div class="log-tip">
      审计合规提示：地点变更日志为只追加不可变记录（Immutable），系统与数据库层均禁止修改或删除。
    </div>

    <el-table v-loading="loading" :data="logs" border size="small" max-height="400">
      <el-table-column label="操作类型" width="115" align="center">
        <template #default="scope">
          <el-tag size="small" :type="siteLogTagType(scope.row.operationType)">
            {{ opLabel(scope.row.operationType) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="操作人" prop="operator" width="110" align="center" />
      <el-table-column label="操作时间" prop="operateTime" width="165" align="center" />
      <el-table-column label="变更原因" prop="changeReason" min-width="150" show-overflow-tooltip />
      <el-table-column label="变更快照" width="100" align="center">
        <template #default="scope">
          <el-button link type="primary" @click="viewSnapshot(scope.row)">查看快照</el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination
      v-show="total > 0"
      :total="total"
      v-model:page="query.pageNum"
      v-model:limit="query.pageSize"
      @pagination="load"
    />

    <el-dialog v-model="snapVisible" title="变更前后快照详情（只读）" width="720px" append-to-body>
      <el-row v-if="activeLog" :gutter="12">
        <el-col :span="12">
          <div class="snap-title">变更前 (Before)</div>
          <pre class="snap-box">{{ formatJson(activeLog.beforeSnapshot) }}</pre>
        </el-col>
        <el-col :span="12">
          <div class="snap-title">变更后 (After)</div>
          <pre class="snap-box">{{ formatJson(activeLog.afterSnapshot) }}</pre>
        </el-col>
      </el-row>
    </el-dialog>
  </div>
</template>

<script setup lang="ts" name="SiteChangeLogPanel">
/**
 * 地点变更审计日志面板
 *
 * - 日志只追加不可变：库层触发器拒绝 UPDATE/DELETE，页面只提供查看
 * - 快照为业务字段 JSON，格式化后左右对照展示
 */
import { listSiteChangeLogs } from '@/api/gad/site'
import { SITE_LOG_OPERATION_LABELS, siteLogTagType, type SiteChangeLog, type SiteChangeLogQuery } from '@/types/api/gad/site'

const props = defineProps<{ siteId: string }>()

const loading = ref(false)
const logs = ref<SiteChangeLog[]>([])
const total = ref(0)
const snapVisible = ref(false)
const activeLog = ref<SiteChangeLog>()

const query = reactive<SiteChangeLogQuery>({
  pageNum: 1,
  pageSize: 10,
})

function opLabel(op?: string): string {
  return op ? SITE_LOG_OPERATION_LABELS[op] || op : '-'
}

function formatJson(raw?: string): string {
  if (!raw) return '无'
  try {
    return JSON.stringify(JSON.parse(raw), null, 2)
  } catch {
    return raw
  }
}

function viewSnapshot(row: SiteChangeLog) {
  activeLog.value = row
  snapVisible.value = true
}

function load() {
  if (!props.siteId) return
  loading.value = true
  listSiteChangeLogs(props.siteId, query)
    .then((res) => {
      logs.value = res.rows || []
      total.value = res.total || 0
    })
    .finally(() => {
      loading.value = false
    })
}

watch(
  () => props.siteId,
  () => {
    query.pageNum = 1
    load()
  },
  { immediate: true }
)
</script>

<style scoped>
.log-tip {
  margin-bottom: 8px;
  font-size: 12px;
  color: #6b7280;
}

.snap-title {
  margin-bottom: 6px;
  font-size: 12px;
  font-weight: 600;
}

.snap-box {
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  padding: 8px;
  margin: 0;
  font-size: 12px;
  max-height: 320px;
  overflow: auto;
}
</style>
