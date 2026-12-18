<script setup lang="ts" name="CustomerBasicForm">
/**
 * 客户基本信息表单（新增 / 修改 / 明细内编辑共用）
 *
 * - 字段与后端 Customer 实体一一对应，名称保持驼峰一致
 * - 客户编码由编码中心发号，表单只读
 * - 结算账期走字典 erp_customer_payment_term（COD/NET30/NET60/NET90）
 * - 客商同体置为「否」时清空关联供应商；默认发货地点选 site 主数据（用途 WAREHOUSE）
 * - 归属销售员清空时同步把归属状态置为公海池（后端按 owner 是否为空推导）
 * - 两列自适应网格布局：整行字段加 form-item-full，动态显隐时不产生空列
 */
import type { Customer, OwnerOption } from '@/types/api/erp/customer/info'
import type { Supplier } from '@/types/api/erp/supplier/info'
import { listSupplierOptions } from '@/api/erp/supplier/info'
import { currencyOptions, loadOwnerOptions, ownerOptionLabel } from './shared'

const model = defineModel<Customer>({ required: true })

/** 客户类型 / 分级 / 状态 / 结算账期选项来自系统字典（erp_ 前缀，系统管理 → 字典管理） */
const { erp_customer_type, erp_customer_level, erp_customer_status, erp_customer_payment_term } = useDict(
  'erp_customer_type',
  'erp_customer_level',
  'erp_customer_status',
  'erp_customer_payment_term',
)

const ownerOptions = ref<OwnerOption[]>([])
const supplierOptions = ref<Supplier[]>([])
const formRef = ref()

const rules = reactive({
  customerName: [{ required: true, message: '客户全称不能为空', trigger: 'blur' }],
  creditCode: [{ max: 64, message: '统一社会信用代码最长 64 位', trigger: 'blur' }],
  invoiceTitle: [{ max: 200, message: '开票抬头最长 200 位', trigger: 'blur' }],
})

/** 归属销售员与归属状态联动：无归属即公海池，有归属且原为公海池则进入私海跟进中 */
watch(
  () => model.value.ownerUserId,
  (value: string | null | undefined) => {
    if (value) {
      if (!model.value.poolStatus || model.value.poolStatus === '0') {
        model.value.poolStatus = '1'
      }
    } else {
      model.value.poolStatus = '0'
    }
  },
)

/** 客商同体开关：置为「否」时清空关联供应商，避免脏数据 */
watch(
  () => model.value.isAlsoSupplier,
  (value: string | undefined) => {
    if (value !== '1') {
      model.value.linkedSupplierId = undefined
    }
  },
)

/** 关联供应商展示名：编码 + 全称 */
function supplierOptionLabel(item: Supplier): string {
  return item.supplierCode ? `${item.supplierCode} - ${item.supplierName || ''}` : item.supplierName || ''
}

onMounted(() => {
  loadOwnerOptions().then((options) => {
    ownerOptions.value = options
  })
  listSupplierOptions().then((res) => {
    supplierOptions.value = res.data || []
  })
})

/** 校验入口：供父组件在提交前调用（回调风格，与 el-form 一致） */
function validate(callback: (valid: boolean) => void) {
  formRef.value.validate(callback)
}

defineExpose({ validate })
</script>

<template>
  <el-form ref="formRef" :model="model" :rules="rules" label-width="120px" size="small" class="customer-form-grid">
    <div class="form-section">基本信息</div>
    <el-form-item label="客户编码" prop="customerCode">
      <el-input v-model="model.customerCode" placeholder="保存时由系统自动生成" disabled class="erp-mono" />
    </el-form-item>
    <el-form-item label="客户全称" prop="customerName">
      <el-input v-model="model.customerName" placeholder="请输入客户全称" maxlength="128" />
    </el-form-item>
    <el-form-item label="客户简称" prop="shortName">
      <el-input v-model="model.shortName" placeholder="请输入客户简称" maxlength="64" />
    </el-form-item>
    <el-form-item label="客户类型" prop="customerType">
      <el-select v-model="model.customerType" placeholder="请选择客户类型" clearable style="width: 100%">
        <el-option v-for="item in erp_customer_type" :key="item.value" :label="item.label" :value="item.value" />
      </el-select>
    </el-form-item>
    <el-form-item label="客户分级" prop="customerLevel">
      <el-select v-model="model.customerLevel" placeholder="请选择客户分级" clearable style="width: 100%">
        <el-option v-for="item in erp_customer_level" :key="item.value" :label="item.label" :value="item.value" />
      </el-select>
    </el-form-item>
    <el-form-item label="客户状态" prop="status">
      <el-radio-group v-model="model.status">
        <el-radio v-for="item in erp_customer_status" :key="item.value" :value="item.value">{{ item.label }}</el-radio>
      </el-radio-group>
    </el-form-item>
    <el-form-item label="所属行业" prop="industry">
      <el-input v-model="model.industry" placeholder="如：汽车零部件、消费电子" maxlength="64" />
    </el-form-item>
    <el-form-item label="统一社会信用代码" prop="creditCode">
      <el-input v-model="model.creditCode" placeholder="统一社会信用代码" maxlength="64" class="erp-mono" />
    </el-form-item>

    <div class="form-section">开票与结算</div>
    <el-form-item label="开票抬头" prop="invoiceTitle">
      <el-input v-model="model.invoiceTitle" placeholder="默认与客户全称一致，可单独维护" maxlength="200" />
    </el-form-item>
    <el-form-item label="默认税率(%)" prop="taxRate">
      <el-input-number v-model="model.taxRate" :min="0" :max="100" :precision="2" :controls="false" placeholder="13.00" style="width: 100%" />
    </el-form-item>
    <el-form-item label="授信额度" prop="creditLimit">
      <el-input-number v-model="model.creditLimit" :min="0" :precision="2" :controls="false" placeholder="0.00" style="width: 100%" />
    </el-form-item>
    <el-form-item label="结算账期" prop="paymentTerm">
      <el-select v-model="model.paymentTerm" placeholder="请选择结算账期" style="width: 100%">
        <el-option v-for="item in erp_customer_payment_term" :key="item.value" :label="item.label" :value="item.value" />
      </el-select>
    </el-form-item>
    <el-form-item label="交易币种" prop="currency">
      <el-select v-model="model.currency" placeholder="请选择交易币种" style="width: 100%">
        <el-option v-for="item in currencyOptions" :key="item.value" :label="item.label" :value="item.value" />
      </el-select>
    </el-form-item>
    <el-form-item label="默认发货地点" prop="defaultWarehouseSiteId">
      <SiteSelector v-model="model.defaultWarehouseSiteId" domain-code="WAREHOUSE" usage-code="WAREHOUSE" placeholder="请选择默认发货仓库" />
    </el-form-item>

    <div class="form-section">客商关系</div>
    <el-form-item label="客商同体" prop="isAlsoSupplier">
      <el-switch v-model="model.isAlsoSupplier" active-value="1" inactive-value="0" active-text="是" inactive-text="否" />
    </el-form-item>
    <el-form-item label="关联供应商" prop="linkedSupplierId">
      <el-select
        v-model="model.linkedSupplierId"
        placeholder="客商同体时选择对应供应商"
        :disabled="model.isAlsoSupplier !== '1'"
        clearable
        filterable
        style="width: 100%"
      >
        <el-option v-for="item in supplierOptions" :key="item.id" :label="supplierOptionLabel(item)" :value="item.id!" />
      </el-select>
    </el-form-item>

    <div class="form-section">归属与备注</div>
    <el-form-item label="归属销售员" prop="ownerUserId">
      <el-select v-model="model.ownerUserId" placeholder="留空表示进入公海池" clearable filterable style="width: 100%">
        <el-option v-for="item in ownerOptions" :key="item.userId" :label="ownerOptionLabel(item)" :value="item.userId!" />
      </el-select>
    </el-form-item>
    <el-form-item label="备注" prop="remark" class="form-item-full">
      <el-input v-model="model.remark" type="textarea" :rows="2" placeholder="备注信息" maxlength="500" />
    </el-form-item>
  </el-form>
</template>

<style scoped>
.customer-form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: 24px;
}
.customer-form-grid .el-form-item {
  margin-bottom: 18px;
}
.form-section {
  grid-column: 1 / -1;
  margin: 4px 0 16px;
  padding-bottom: 6px;
  font-size: 13px;
  font-weight: 600;
  color: var(--erp-heading);
  border-bottom: 1px solid var(--erp-border);
}
.form-item-full {
  grid-column: 1 / -1;
}
.erp-mono :deep(.el-input__inner) {
  font-family: Consolas, Monaco, monospace;
  color: var(--erp-code);
}
</style>
