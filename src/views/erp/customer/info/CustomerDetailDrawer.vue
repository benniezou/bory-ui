<script setup lang="ts" name="CustomerDetailDrawer">
/**
 * 客户档案明细抽屉
 *
 * - 列表页点击「详细信息」才调用 open(id)，此时才请求明细接口
 * - 顶部摘要条：等级 / 币种账期 / 税号 / 标签 + 敏感明文切换（unmask 透传详情接口）
 * - 选项卡组织：基本信息 / 联系人 / 地址簿 / 银行账户 / 负责人履历 / 变更审计日志
 * - 子表页签数据由明细接口统一下发，子表内变更后重新拉取明细并通知列表页刷新
 * - 事件：@refresh — 明细内任意数据变更后触发（父组件刷新列表）
 */
import type { Customer, CustomerTag } from '@/types/api/erp/customer/info'
import { bindCustomerTags, getCustomer, updateCustomer } from '@/api/erp/customer/info'
import { listTagOptions } from '@/api/erp/customer/info/tag'
import { dictLabel, dictTagType, tagStyle } from './shared'
import CustomerBasicForm from './CustomerBasicForm.vue'
import CustomerContactTab from './ContactTab.vue'
import CustomerAddressTab from './AddressTab.vue'
import CustomerBankTab from './BankTab.vue'
import CustomerOwnerTab from './OwnerTab.vue'
import CustomerChangeLogTab from './ChangeLogTab.vue'

const emit = defineEmits<{ refresh: [] }>()
const { proxy } = getCurrentInstance()

/** 摘要区字典：分级 / 归属状态 / 结算账期 */
const { erp_customer_level, erp_customer_pool, erp_customer_payment_term } = useDict(
  'erp_customer_level',
  'erp_customer_pool',
  'erp_customer_payment_term',
)

const visible = ref(false)
const loading = ref(false)
const saving = ref(false)
const unmask = ref(false)
const activeTab = ref('basic')
const customerId = ref('')
const detail = ref<Customer>({})
const form = ref<Customer>({})
const basicFormRef = ref()
/** 明细刷新版本号：每次重拉明细递增，变更日志页签据此刷新 */
const logVersion = ref(0)

/** 标签编辑 */
const tagDialogVisible = ref(false)
const tagOptions = ref<CustomerTag[]>([])
const selectedTagIds = ref<string[]>([])
const tagSubmitting = ref(false)

/** 加载客户明细（含联系人、地址、银行、负责人履历、标签、外部编码） */
function loadDetail(id: string) {
  loading.value = true
  getCustomer(id, unmask.value)
    .then((res) => {
      detail.value = res.data || {}
      form.value = { ...detail.value }
      selectedTagIds.value = (detail.value.tags || []).map((item: CustomerTag) => item.id!)
      logVersion.value += 1
    })
    .finally(() => {
      loading.value = false
    })
}

/** 打开抽屉（传入客户 id） */
function open(id: string) {
  customerId.value = id
  activeTab.value = 'basic'
  unmask.value = false
  detail.value = {}
  form.value = {}
  selectedTagIds.value = []
  visible.value = true
  loadDetail(id)
}

/** 切换联系人手机号明文显示：重新拉取明细（银行账号始终只出末四位） */
function toggleUnmask() {
  if (!detail.value.id) return
  unmask.value = !unmask.value
  loadDetail(detail.value.id)
}

/** 基本信息提交载荷：剔除明细附带的子表与只读字段，编码不可变更 */
function toBasicPayload(): Customer {
  const payload: Customer = { ...form.value, id: detail.value.id }
  delete payload.contacts
  delete payload.addresses
  delete payload.banks
  delete payload.owners
  delete payload.tags
  delete payload.externalRefs
  delete payload.defaultContactName
  delete payload.defaultContactMobile
  delete payload.customerCode
  delete payload.ownerUserName
  return payload
}

/** 保存基本信息（部分更新：null 字段后端保持原值） */
function saveBasic() {
  if (!detail.value.id || !basicFormRef.value) return
  basicFormRef.value.validate((valid: boolean) => {
    if (!valid) return
    saving.value = true
    updateCustomer(toBasicPayload())
      .then(() => {
        proxy.$modal.msgSuccess('基本信息已保存')
        loadDetail(customerId.value)
        emit('refresh')
      })
      .finally(() => {
        saving.value = false
      })
  })
}

/** 打开标签编辑弹窗 */
function openTagDialog() {
  if (!detail.value.id) return
  selectedTagIds.value = (detail.value.tags || []).map((item: CustomerTag) => item.id!)
  tagDialogVisible.value = true
  listTagOptions().then((res) => {
    tagOptions.value = res.rows || []
  })
}

/** 保存标签绑定（全量覆盖） */
function saveTags() {
  if (!detail.value.id) return
  tagSubmitting.value = true
  bindCustomerTags(detail.value.id, selectedTagIds.value)
    .then(() => {
      proxy.$modal.msgSuccess('标签已更新')
      tagDialogVisible.value = false
      loadDetail(customerId.value)
      emit('refresh')
    })
    .finally(() => {
      tagSubmitting.value = false
    })
}

/** 子表变更：重新拉取明细（同步摘要/标签/日志）并通知列表页刷新 */
function handleChange() {
  loadDetail(customerId.value)
  emit('refresh')
}

defineExpose({ open })
</script>

<template>
  <el-drawer
    v-model="visible"
    :title="detail.customerCode ? `客户档案详情 · ${detail.customerCode} ${detail.customerName || ''}` : '客户档案详情'"
    size="76%"
    append-to-body
    destroy-on-close
  >
    <div v-loading="loading" class="customer-detail">
      <!-- 顶部摘要与敏感信息脱敏切换 -->
      <div class="summary-bar">
        <div class="summary-left">
          <span>
            等级：
            <el-tag v-if="detail.customerLevel" :type="dictTagType(erp_customer_level, detail.customerLevel)" effect="plain" size="small">
              {{ dictLabel(erp_customer_level, detail.customerLevel) }}
            </el-tag>
            <span v-else>-</span>
          </span>
          <el-divider direction="vertical" />
          <span>
            币种/账期：
            <strong>{{ detail.currency || '-' }} / {{ dictLabel(erp_customer_payment_term, detail.paymentTerm) || '-' }}</strong>
          </span>
          <el-divider direction="vertical" />
          <span>税号：<span class="erp-mono">{{ detail.creditCode || '-' }}</span></span>
          <el-divider direction="vertical" />
          <span>
            归属：
            <el-tag v-if="detail.poolStatus" :type="dictTagType(erp_customer_pool, detail.poolStatus)" effect="plain" size="small">
              {{ dictLabel(erp_customer_pool, detail.poolStatus) }}
            </el-tag>
            <span v-else>-</span>
            <span class="owner-name">{{ detail.ownerUserName || '公海池' }}</span>
          </span>
        </div>
        <div class="summary-right">
          <el-button size="small" @click="toggleUnmask" v-hasPermi="['customer:info:unmask']">
            {{ unmask ? '隐藏敏感明文' : '查看手机号明文' }}
          </el-button>
        </div>
      </div>

      <!-- 标签条 -->
      <div class="tag-bar">
        <span class="tag-label">标签：</span>
        <template v-if="detail.tags && detail.tags.length">
          <el-tag v-for="tag in detail.tags" :key="tag.id" :style="tagStyle(tag)" effect="plain" size="small" class="tag-item">
            {{ tag.tagName }}
          </el-tag>
        </template>
        <span v-else class="tag-empty">暂无标签</span>
        <el-button link type="primary" size="small" @click="openTagDialog" v-hasPermi="['customer:tag:edit']">编辑标签</el-button>
      </div>

      <!-- 明细选项卡 -->
      <el-tabs v-model="activeTab">
        <el-tab-pane label="基本信息" name="basic">
          <CustomerBasicForm v-if="detail.id" ref="basicFormRef" v-model="form" />
          <div class="tab-actions">
            <el-button type="primary" size="small" :loading="saving" :disabled="!detail.id" @click="saveBasic" v-hasPermi="['customer:info:edit']">
              保存基本信息
            </el-button>
          </div>
        </el-tab-pane>
        <el-tab-pane label="联系人" name="contact">
          <CustomerContactTab v-if="detail.id" :customer-id="detail.id" :contacts="detail.contacts" @change="handleChange" />
        </el-tab-pane>
        <el-tab-pane label="地址簿" name="address">
          <CustomerAddressTab v-if="detail.id" :customer-id="detail.id" :addresses="detail.addresses" @change="handleChange" />
        </el-tab-pane>
        <el-tab-pane label="银行账户" name="bank">
          <CustomerBankTab v-if="detail.id" :customer-id="detail.id" :banks="detail.banks" @change="handleChange" />
        </el-tab-pane>
        <el-tab-pane label="负责人履历" name="owner">
          <CustomerOwnerTab v-if="detail.id" :customer-id="detail.id" :owners="detail.owners" @change="handleChange" />
        </el-tab-pane>
        <el-tab-pane label="变更审计日志" name="log" lazy>
          <CustomerChangeLogTab v-if="detail.id" :customer-id="detail.id" :version="logVersion" />
        </el-tab-pane>
      </el-tabs>

      <!-- 标签编辑弹窗 -->
      <el-dialog title="编辑客户标签" v-model="tagDialogVisible" width="480px" append-to-body destroy-on-close>
        <el-select v-model="selectedTagIds" multiple filterable placeholder="请选择标签（提交空即清空）" size="small" style="width: 100%">
          <el-option v-for="item in tagOptions" :key="item.id" :label="item.tagName" :value="item.id!">
            <span :style="tagStyle(item)">{{ item.tagName }}</span>
          </el-option>
        </el-select>
        <template #footer>
          <div class="dialog-footer">
            <el-button type="primary" size="small" :loading="tagSubmitting" @click="saveTags">确 定</el-button>
            <el-button size="small" @click="tagDialogVisible = false">取 消</el-button>
          </div>
        </template>
      </el-dialog>
    </div>
  </el-drawer>
</template>

<style scoped>
.customer-detail {
  min-height: 200px;
}
.summary-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
  padding: 8px 12px;
  font-size: 13px;
  background: var(--erp-surface-2);
  border: 1px solid var(--erp-border);
}
.summary-left {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 2px;
  color: var(--erp-text-1);
}
.summary-left strong {
  color: var(--erp-heading);
}
.owner-name {
  margin-left: 6px;
  color: var(--erp-heading);
}
.tag-bar {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 10px;
  padding: 6px 12px;
  background: var(--erp-surface);
  border: 1px solid var(--erp-border-light);
}
.tag-label {
  font-size: 13px;
  color: var(--erp-text-2);
}
.tag-item {
  margin-right: 2px;
}
.tag-empty {
  font-size: 12px;
  color: var(--erp-text-4);
}
.tab-actions {
  padding-top: 4px;
  text-align: right;
}
.erp-mono {
  font-family: Consolas, Monaco, monospace;
  color: var(--erp-code);
}
</style>
