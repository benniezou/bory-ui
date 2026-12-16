<script setup lang="ts" name="CustomerOwnerTab">
/**
 * 明细抽屉 - 负责人履历选项卡
 *
 * - 履历由抽屉明细下发（owners），按接任时间倒序，is_current=1 为当前负责人
 * - 移交：选择销售员后写入主档并追加履历；留空即退回公海池
 * - 归属状态取字典 erp_customer_pool（0公海池 1私海跟进中 2已成交）
 * - 事件：@change — 数据变更后通知抽屉重新拉取明细并刷新列表页
 */
import type { Customer, CustomerOwner, OwnerOption } from '@/types/api/erp/customer/info'
import { assignOwner } from '@/api/erp/customer/info/owner'
import { formatDateTime, loadOwnerOptions, ownerOptionLabel } from './shared'

const props = defineProps<{ customerId: string; owners?: CustomerOwner[] }>()
const emit = defineEmits<{ change: [] }>()
const { proxy } = getCurrentInstance()

const { erp_customer_pool } = useDict('erp_customer_pool')

/** 履历数据由抽屉明细下发，变更后由抽屉统一重新拉取 */
const list = computed(() => props.owners || [])
const submitting = ref(false)
const ownerOptions = ref<OwnerOption[]>([])

/** 移交表单：ownerUserId 为空表示退回公海池 */
const form = reactive<Customer>({ ownerUserId: null, poolStatus: '1', changeReason: '' })

/** 当前在任负责人（用于回显提示） */
const currentOwner = computed(() => list.value.find((item: CustomerOwner) => item.isCurrent === '1'))

/** 提交移交 */
function submitAssign() {
  submitting.value = true
  assignOwner({
    id: props.customerId,
    ownerUserId: form.ownerUserId || null,
    poolStatus: form.ownerUserId ? form.poolStatus || '1' : '0',
    changeReason: form.changeReason,
  })
    .then(() => {
      proxy.$modal.msgSuccess(form.ownerUserId ? '负责人已移交' : '已退回公海池')
      form.ownerUserId = null
      form.poolStatus = '1'
      form.changeReason = ''
      emit('change')
    })
    .finally(() => {
      submitting.value = false
    })
}

onMounted(() => {
  loadOwnerOptions().then((options) => {
    ownerOptions.value = options
  })
})
</script>

<template>
  <div class="tab-panel">
    <!-- 移交操作条 -->
    <div class="assign-bar">
      <el-select v-model="form.ownerUserId" placeholder="选择新负责人（留空退回公海池）" clearable filterable size="small" style="width: 240px">
        <el-option v-for="item in ownerOptions" :key="item.userId" :label="ownerOptionLabel(item)" :value="item.userId!" />
      </el-select>
      <el-select v-model="form.poolStatus" :disabled="!form.ownerUserId" placeholder="归属状态" size="small" style="width: 130px">
        <el-option v-for="item in erp_customer_pool" :key="item.value" :label="item.label" :value="item.value" />
      </el-select>
      <el-input v-model="form.changeReason" placeholder="移交原因（写入审计日志）" size="small" maxlength="255" style="width: 240px" />
      <el-button type="primary" size="small" :loading="submitting" @click="submitAssign" v-hasPermi="['customer:owner:add']">
        {{ form.ownerUserId ? '移交负责人' : '退回公海池' }}
      </el-button>
      <span class="tab-tip">当前负责人：{{ currentOwner?.ownerUserName || '公海池（无归属）' }}</span>
    </div>

    <el-table :data="list" border size="small" max-height="400">
      <el-table-column label="负责人" prop="ownerUserName" width="120" :show-overflow-tooltip="true" />
      <el-table-column label="部门" prop="ownerDeptName" min-width="140" :show-overflow-tooltip="true" />
      <el-table-column label="状态" width="95" align="center">
        <template #default="scope">
          <el-tag :type="scope.row.isCurrent === '1' ? 'success' : 'info'" effect="plain" size="small">
            {{ scope.row.isCurrent === '1' ? '当前负责' : '历史卸任' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="接任时间" width="160" align="center">
        <template #default="scope">{{ formatDateTime(scope.row.startTime) }}</template>
      </el-table-column>
      <el-table-column label="卸任时间" width="160" align="center">
        <template #default="scope">{{ formatDateTime(scope.row.endTime) }}</template>
      </el-table-column>
      <el-table-column label="移交原因" prop="handoverReason" min-width="180" :show-overflow-tooltip="true" />
    </el-table>
  </div>
</template>

<style scoped>
.assign-bar {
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
</style>
