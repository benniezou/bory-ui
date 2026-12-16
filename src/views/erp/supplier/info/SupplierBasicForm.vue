<script setup lang="ts" name="SupplierBasicForm">
/**
 * 供应商基本信息表单（新增 / 修改 / 明细内编辑共用）
 *
 * - 字段与后端 Supplier 实体一一对应，名称保持驼峰一致
 * - 供应商编码由编码中心发号，表单只读
 * - 两列自适应网格布局：整行字段加 form-item-full，动态显隐时不产生空列
 */
import type { Supplier } from '@/types/api/erp/supplier/info'
import {
  currencyOptions,
  enableStatusOptions,
  supplierLevelOptions,
  taxpayerTypeOptions,
  tradeTermsOptions,
} from './shared'

const model = defineModel<Supplier>({ required: true })

/** 国家/地区选项来自字典 supplier_region（系统管理 → 字典管理 → 供应商地区） */
const { supplier_region } = useDict('supplier_region')

/** 付款条件选项来自字典 supplier_payment_terms（系统管理 → 字典管理 → 供应商付款条件） */
const { supplier_payment_terms } = useDict('supplier_payment_terms')

/** 运输方式选项来自字典 supplier_transport（系统管理 → 字典管理 → 供应商运输方式） */
const { supplier_transport } = useDict('supplier_transport')

/** 运费支付方式选项来自字典 supplier_freight_pay（系统管理 → 字典管理 → 供应商运费支付方式） */
const { supplier_freight_pay } = useDict('supplier_freight_pay')

/** 供应商类型选项来自字典 supplier_type（系统管理 → 字典管理 → 供应商类型） */
const { supplier_type } = useDict('supplier_type')

const formRef = ref()
const rules = reactive({
  supplierName: [{ required: true, message: '供应商法定全称不能为空', trigger: 'blur' }],
  creditCode: [{ max: 18, message: '统一社会信用代码最长 18 位', trigger: 'blur' }],
})

/** 校验入口：供父组件在提交前调用（回调风格，与 el-form 一致） */
function validate(callback: (valid: boolean) => void) {
  formRef.value.validate(callback)
}

defineExpose({ validate })
</script>

<template>
  <el-form ref="formRef" :model="model" :rules="rules" label-width="120px" class="supplier-form-grid">
    <div class="form-section">基本信息</div>
    <el-form-item label="供应商编码" prop="supplierCode">
      <el-input v-model="model.supplierCode" placeholder="保存时由系统自动生成" disabled />
    </el-form-item>
    <el-form-item label="供应商全称" prop="supplierName">
      <el-input v-model="model.supplierName" placeholder="请输入供应商法定全称" maxlength="200" />
    </el-form-item>
    <el-form-item label="供应商简称" prop="shortName">
      <el-input v-model="model.shortName" placeholder="请输入供应商简称" maxlength="100" />
    </el-form-item>
    <el-form-item label="供应商类型" prop="supplierType">
      <el-select v-model="model.supplierType" placeholder="请选择供应商类型" clearable filterable style="width: 100%">
        <el-option v-for="item in supplier_type" :key="item.value" :label="item.label" :value="item.value" />
      </el-select>
    </el-form-item>
    <el-form-item label="供应商等级" prop="supplierLevel">
      <el-select
        v-model="model.supplierLevel"
        placeholder="请选择或输入等级"
        clearable
        filterable
        allow-create
        default-first-option
        style="width: 100%"
      >
        <el-option v-for="item in supplierLevelOptions" :key="item.value" :label="item.label" :value="item.value" />
      </el-select>
    </el-form-item>
    <el-form-item label="供应商状态" prop="status">
      <el-radio-group v-model="model.status">
        <el-radio v-for="item in enableStatusOptions" :key="item.value" :value="item.value">{{ item.label }}</el-radio>
      </el-radio-group>
    </el-form-item>

    <div class="form-section">工商登记</div>
    <el-form-item label="信用代码" prop="creditCode">
      <el-input v-model="model.creditCode" placeholder="统一社会信用代码" maxlength="18" />
    </el-form-item>
    <el-form-item label="企业登记状态" prop="companyStatus">
      <el-input v-model="model.companyStatus" placeholder="如：存续、在业、注销" maxlength="30" />
    </el-form-item>
    <el-form-item label="成立日期" prop="establishedDate">
      <el-date-picker
        v-model="model.establishedDate"
        type="date"
        value-format="YYYY-MM-DD"
        placeholder="请选择成立日期"
        style="width: 100%"
      />
    </el-form-item>
    <el-form-item label="纳税人识别号" prop="taxpayerId">
      <el-input v-model="model.taxpayerId" placeholder="请输入纳税人识别号" maxlength="30" />
    </el-form-item>
    <el-form-item label="纳税人类型" prop="taxpayerType">
      <el-select v-model="model.taxpayerType" placeholder="请选择纳税人类型" clearable style="width: 100%">
        <el-option v-for="item in taxpayerTypeOptions" :key="item.value" :label="item.label" :value="item.value" />
      </el-select>
    </el-form-item>
    <el-form-item label="注册资本" prop="registeredCapital">
      <div class="capital-row">
        <el-input-number
          v-model="model.registeredCapital"
          :min="0"
          :precision="2"
          :controls="false"
          placeholder="金额"
          style="flex: 1"
        />
        <el-select v-model="model.registeredCapitalCurrency" placeholder="币种" style="width: 110px">
          <el-option v-for="item in currencyOptions" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </div>
    </el-form-item>
    <el-form-item label="注册地址" prop="regAddress" class="form-item-full">
      <el-input v-model="model.regAddress" placeholder="营业执照注册地址" maxlength="500" />
    </el-form-item>
    <el-form-item label="办公地址" prop="officeAddress" class="form-item-full">
      <el-input v-model="model.officeAddress" placeholder="实际办公/经营地址" maxlength="500" />
    </el-form-item>

    <div class="form-section">联系方式与结算</div>
    <el-form-item label="官方网站" prop="website">
      <el-input v-model="model.website" placeholder="如：https://www.example.com" maxlength="255" />
    </el-form-item>
    <el-form-item label="邮政编码" prop="zipCode">
      <el-input v-model="model.zipCode" placeholder="请输入邮政编码" maxlength="12" />
    </el-form-item>
    <el-form-item label="国家/地区" prop="countryCode">
      <el-select v-model="model.countryCode" placeholder="请选择国家/地区" clearable filterable style="width: 100%">
        <el-option v-for="item in supplier_region" :key="item.value" :label="item.label" :value="item.value" />
      </el-select>
    </el-form-item>
    <el-form-item label="结算币种" prop="settlementCurrency">
      <el-select v-model="model.settlementCurrency" placeholder="请选择结算币种" style="width: 100%">
        <el-option v-for="item in currencyOptions" :key="item.value" :label="item.label" :value="item.value" />
      </el-select>
    </el-form-item>
    <el-form-item label="付款条件" prop="paymentTerms">
      <el-select v-model="model.paymentTerms" placeholder="请选择付款条件" clearable filterable style="width: 100%">
        <el-option v-for="item in supplier_payment_terms" :key="item.value" :label="item.label" :value="item.value" />
      </el-select>
    </el-form-item>
    <el-form-item label="运输方式" prop="transportMode">
      <el-select v-model="model.transportMode" placeholder="请选择运输方式" clearable filterable style="width: 100%">
        <el-option v-for="item in supplier_transport" :key="item.value" :label="item.label" :value="item.value" />
      </el-select>
    </el-form-item>
    <el-form-item label="运费支付方式" prop="freightPay">
      <el-select v-model="model.freightPay" placeholder="请选择运费支付方式" clearable filterable style="width: 100%">
        <el-option v-for="item in supplier_freight_pay" :key="item.value" :label="item.label" :value="item.value" />
      </el-select>
    </el-form-item>
    <el-form-item label="贸易条款" prop="tradeTerms">
      <el-select
        v-model="model.tradeTerms"
        placeholder="请选择或输入贸易条款"
        clearable
        filterable
        allow-create
        default-first-option
        style="width: 100%"
      >
        <el-option v-for="item in tradeTermsOptions" :key="item.value" :label="item.label" :value="item.value" />
      </el-select>
    </el-form-item>

    <div class="form-section">供应能力</div>
    <el-form-item label="物料类别" prop="materialCategories" class="form-item-full">
      <el-select
        v-model="model.materialCategories"
        multiple
        filterable
        allow-create
        default-first-option
        placeholder="输入类别后回车可新增，如：电子元件"
        style="width: 100%"
      />
    </el-form-item>
    <el-form-item label="主要产品/服务" prop="coreProductsDesc" class="form-item-full">
      <el-input v-model="model.coreProductsDesc" type="textarea" :rows="3" placeholder="主要产品或服务描述" maxlength="2000" />
    </el-form-item>
    <el-form-item label="交货周期" prop="deliveryLeadTime">
      <el-input-number v-model="model.deliveryLeadTime" :min="0" :precision="0" :controls="false" placeholder="天" style="width: 100%" />
    </el-form-item>
    <el-form-item label="备注" prop="remark" class="form-item-full">
      <el-input v-model="model.remark" type="textarea" :rows="2" placeholder="备注信息" maxlength="1000" />
    </el-form-item>
  </el-form>
</template>

<style scoped>
.supplier-form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: 24px;
}
.supplier-form-grid .el-form-item {
  margin-bottom: 18px;
}
.form-section {
  grid-column: 1 / -1;
  margin: 4px 0 16px;
  padding-bottom: 6px;
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  border-bottom: 1px solid var(--el-border-color-lighter);
}
.form-item-full {
  grid-column: 1 / -1;
}
.capital-row {
  display: flex;
  gap: 8px;
  width: 100%;
  min-width: 0;
}
</style>