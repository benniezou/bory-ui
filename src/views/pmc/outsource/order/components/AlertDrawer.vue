<script setup lang="ts" name="AlertDrawer">
/**
 * 订单预警抽屉
 *
 * - 仅展示该订单未处理（UNHANDLED）的交付/缺料/超损/模具寿命预警
 * - 处理后刷新本列表并通知列表页刷新统计卡（交付逾期数）
 */
import type { OsAlertLog } from '@/types/api/pmc/outsource/order/order'
import { handleAlert, listAlerts } from '@/api/pmc/outsource/order/order'

const emit = defineEmits<{ success: [] }>()
const { proxy } = getCurrentInstance()
const { erp_os_alert_type, erp_os_alert_level, erp_os_alert_status } = useDict(
  'erp_os_alert_type',
  'erp_os_alert_level',
  'erp_os_alert_status',
)

const visible = ref(false)
const loading = ref(false)
const list = ref<OsAlertLog[]>([])
const orderId = ref('')
const orderNo = ref('')

function open(id?: string, no?: string) {
  if (!id) return
  orderId.value = id
  orderNo.value = no || ''
  visible.value = true
  getList()
}

function getList() {
  if (!orderId.value) return
  loading.value = true
  listAlerts({ pageNum: 1, pageSize: 100, orderId: orderId.value, handleStatus: 'UNHANDLED' })
    .then((res) => (list.value = res.rows || []))
    .finally(() => {
      loading.value = false
    })
}

function handle(row: OsAlertLog) {
  proxy.$modal
    .confirm(`是否将预警「${row.alertNo}」标记为已处理？`)
    .then(() => handleAlert(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('已处理')
      getList()
      emit('success')
    })
    .catch(() => {})
}

defineExpose({ open })
</script>

<template>
  <el-drawer v-model="visible" :title="`订单预警${orderNo ? ' - ' + orderNo : ''}`" size="60%" destroy-on-close>
    <el-table v-loading="loading" :data="list" size="small" border>
      <el-table-column label="预警单号" prop="alertNo" width="180" show-overflow-tooltip />
      <el-table-column label="类型" width="110" align="center">
        <template #default="scope">
          <dict-tag :options="erp_os_alert_type" :value="scope.row.alertType" />
        </template>
      </el-table-column>
      <el-table-column label="级别" width="90" align="center">
        <template #default="scope">
          <dict-tag :options="erp_os_alert_level" :value="scope.row.alertLevel" />
        </template>
      </el-table-column>
      <el-table-column label="预警内容" prop="alertMessage" min-width="240" show-overflow-tooltip />
      <el-table-column label="预警日期" prop="alertDate" width="110" align="center" />
      <el-table-column label="处理状态" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="erp_os_alert_status" :value="scope.row.handleStatus" />
        </template>
      </el-table-column>
      <el-table-column label="操作" width="90" align="center">
        <template #default="scope">
          <el-button link type="primary" icon="Check" v-hasPermi="['outsource:order:edit']" @click="handle(scope.row)">处理</el-button>
        </template>
      </el-table-column>
      <template #empty>
        <el-empty description="暂无未处理预警" />
      </template>
    </el-table>
  </el-drawer>
</template>
