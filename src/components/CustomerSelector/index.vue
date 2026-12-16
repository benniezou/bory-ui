<script setup lang="ts" name="CustomerSelector">
/**
 * 全局统一客户选择器
 *
 * - 供销售报价、销售订单、发货出库等模块复用，与客户主档维护页面分离
 * - 选项来自 /customer/info/options（仅正常状态，最多 200 条），本地过滤编码/全称/简称
 * - change 事件回传完整客户对象，便于调用方带出币种、账期等默认值
 */
import type { Customer } from '@/types/api/erp/customer/info'
import { listCustomerOptions } from '@/api/erp/customer/info'

const props = withDefaults(
  defineProps<{
    modelValue?: string
    /** 仅启用客户（服务端 options 已固定过滤正常状态，保留参数用于语义对齐） */
    onlyEnabled?: boolean
    placeholder?: string
    disabled?: boolean
    clearable?: boolean
  }>(),
  {
    onlyEnabled: true,
    clearable: true,
  },
)

const emit = defineEmits<{
  (e: 'update:modelValue', val?: string): void
  (e: 'change', customer?: Customer): void
}>()

const loading = ref(false)
const options = ref<Customer[]>([])

/** 加载客户选项（模块级只请求一次，刷新时手动调用 refresh） */
function loadOptions() {
  loading.value = true
  listCustomerOptions()
    .then((res) => {
      options.value = res.data || []
    })
    .finally(() => {
      loading.value = false
    })
}

/** 选中：回传 id 与完整客户对象 */
function onSelect(val?: string) {
  emit('update:modelValue', val)
  emit('change', val ? options.value.find((item: Customer) => item.id === val) : undefined)
}

onMounted(loadOptions)

defineExpose({ refresh: loadOptions })
</script>

<template>
  <el-select
    :model-value="props.modelValue"
    :placeholder="props.placeholder || '输入客户编码或名称搜索'"
    :disabled="props.disabled"
    :clearable="props.clearable"
    filterable
    style="width: 100%"
    @update:model-value="onSelect"
  >
    <el-option v-for="item in options" :key="item.id" :label="`${item.customerCode} - ${item.customerName}`" :value="item.id!">
      <div class="customer-option">
        <span>
          <strong class="customer-code">{{ item.customerCode }}</strong>
          <span class="customer-name">{{ item.customerName }}</span>
        </span>
        <span class="customer-meta">{{ item.currency || '-' }} · {{ item.paymentTerm || '-' }}</span>
      </div>
    </el-option>
  </el-select>
</template>

<style scoped>
.customer-option {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 13px;
}
.customer-code {
  font-family: Consolas, Monaco, monospace;
  color: #1e3a5f;
}
.customer-name {
  margin-left: 8px;
}
.customer-meta {
  color: #6b7280;
  font-size: 12px;
}
</style>
