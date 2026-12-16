<script setup lang="ts" name="SupplierDetailDrawer">
/**
 * 供应商明细抽屉
 *
 * - 列表页点击「详细信息」才调用 open(id)，此时才请求明细接口
 * - 选项卡组织：基本信息 / 联系人 / 银行账户，各选项卡内可新增、修改
 * - 基本信息保存后重新拉取明细并通知列表页刷新（全称等字段同步反映在列表）
 * - 事件：@refresh — 明细内任意数据变更后触发（父组件刷新列表）
 */
import type { Supplier } from '@/types/api/erp/supplier/info'
import { getSupplier, updateSupplier } from '@/api/erp/supplier/info'
import { enableStatusLabel, enableStatusTagType } from './shared'
import SupplierBasicForm from './SupplierBasicForm.vue'
import SupplierContactTab from './ContactTab.vue'
import SupplierBankAccountTab from './BankAccountTab.vue'

const emit = defineEmits<{ refresh: [] }>()
const { proxy } = getCurrentInstance()

/** 供应商类型字典：摘要区按编码回显中文标签 */
const { supplier_type } = useDict('supplier_type')

const visible = ref(false)
const loading = ref(false)
const saving = ref(false)
const activeTab = ref('basic')
const supplierId = ref('')
const detail = ref<Supplier>({})
const form = ref<Supplier>({})
const basicFormRef = ref()

/** 加载供应商明细（含联系人、银行账户子表） */
function loadDetail(id: string) {
  loading.value = true
  getSupplier(id)
    .then((res) => {
      detail.value = res.data || {}
      form.value = {
        ...detail.value,
        materialCategories: [...(detail.value.materialCategories || [])],
      }
    })
    .finally(() => {
      loading.value = false
    })
}

/** 打开抽屉（传入供应商 id） */
function open(id: string) {
  supplierId.value = id
  activeTab.value = 'basic'
  detail.value = {}
  form.value = {}
  visible.value = true
  loadDetail(id)
}

/** 基本信息提交载荷：剔除明细附带的子表，编码不可变更 */
function toBasicPayload(): Supplier {
  const payload: Supplier = { ...form.value, id: detail.value.id, supplierCode: detail.value.supplierCode }
  delete payload.contacts
  delete payload.bankAccounts
  return payload
}

/** 保存基本信息（部分更新：null 字段后端保持原值） */
function saveBasic() {
  if (!detail.value.id || !basicFormRef.value) return
  basicFormRef.value.validate((valid: boolean) => {
    if (!valid) return
    saving.value = true
    updateSupplier(toBasicPayload())
      .then(() => {
        proxy.$modal.msgSuccess('基本信息已保存')
        loadDetail(supplierId.value)
        emit('refresh')
      })
      .finally(() => {
        saving.value = false
      })
  })
}

/** 联系人/银行账户变更后通知列表页刷新 */
function handleChange() {
  emit('refresh')
}

defineExpose({ open })
</script>

<template>
  <el-drawer
    v-model="visible"
    :title="detail.supplierName ? `供应商详情 - ${detail.supplierName}` : '供应商详情'"
    size="76%"
    append-to-body
    destroy-on-close
  >
    <div v-loading="loading" class="supplier-detail">
      <!-- 主档摘要 -->
      <el-descriptions :column="4" border size="small" class="mb8">
        <el-descriptions-item label="供应商编码">{{ detail.supplierCode || '-' }}</el-descriptions-item>
        <el-descriptions-item label="供应商类型">{{ selectDictLabel(supplier_type, detail.supplierType) || '-' }}</el-descriptions-item>
        <el-descriptions-item label="供应商等级">{{ detail.supplierLevel || '-' }}</el-descriptions-item>
        <el-descriptions-item label="状态">
          <el-tag :type="enableStatusTagType(detail.status)" effect="plain">{{ enableStatusLabel(detail.status) }}</el-tag>
        </el-descriptions-item>
      </el-descriptions>

      <!-- 明细选项卡 -->
      <el-tabs v-model="activeTab">
        <el-tab-pane label="基本信息" name="basic">
          <SupplierBasicForm v-if="detail.id" ref="basicFormRef" v-model="form" />
          <div class="tab-actions">
            <el-button type="primary" :loading="saving" :disabled="!detail.id" @click="saveBasic" v-hasPermi="['supplier:info:edit']">保存基本信息</el-button>
          </div>
        </el-tab-pane>
        <el-tab-pane label="联系人" name="contact" lazy>
          <SupplierContactTab v-if="detail.id" :supplier-id="detail.id" @change="handleChange" />
        </el-tab-pane>
        <el-tab-pane label="银行账户" name="bank" lazy>
          <SupplierBankAccountTab v-if="detail.id" :supplier-id="detail.id" @change="handleChange" />
        </el-tab-pane>
      </el-tabs>
    </div>
  </el-drawer>
</template>

<style scoped>
.supplier-detail {
  min-height: 200px;
}
.tab-actions {
  padding-top: 4px;
  text-align: right;
}
</style>