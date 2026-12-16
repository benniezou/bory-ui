<script setup lang="ts" name="AgreementFormDrawer">
/**
 * 厂商合约新增/修改抽屉
 *
 * - 合约编号、状态、版本由服务端维护，表单只写业务字段
 * - 物料范围为全量提交：保存时服务端按新列表替换旧范围，并补物料编码/名称/规格快照
 * - 已批准及之后的合约不允许在此修改，需走变更流程（后端会拦截）
 */
import type { MaterialOption } from '@/types/api/plm/material/info'
import type { Supplier } from '@/types/api/erp/supplier/info'
import type { Agreement, AgreementItem } from '@/types/api/erp/purchase/sourcing/agreement'
import { addAgreement, getAgreement, updateAgreement } from '@/api/erp/purchase/sourcing/agreement'
import { listPurchaseMaterialOptions, listPurchaseSupplierOptions } from '@/api/erp/purchase/sourcing/option'

const emit = defineEmits<{ success: [] }>()
const { proxy } = getCurrentInstance()
const { erp_agreement_type, supplier_payment_terms, supplier_freight_pay } = useDict(
  'erp_agreement_type',
  'supplier_payment_terms',
  'supplier_freight_pay',
)

const visible = ref(false)
const title = ref('')
const submitting = ref(false)
const formRef = ref()
const form = ref<Agreement>({ items: [] })

const materialOptions = ref<MaterialOption[]>([])
const supplierOptions = ref<Supplier[]>([])
const optionsLoaded = ref(false)

const rules = reactive({
  agreementName: [{ required: true, message: '合约名称不能为空', trigger: 'blur' }],
  supplierId: [{ required: true, message: '请选择供应商', trigger: 'change' }],
  agreementType: [{ required: true, message: '请选择合约类型', trigger: 'change' }],
  effectiveDate: [{ required: true, message: '生效日期不能为空', trigger: 'change' }],
  expiryDate: [{ required: true, message: '终止日期不能为空', trigger: 'change' }],
})

function ensureOptions() {
  if (optionsLoaded.value) return
  optionsLoaded.value = true
  listPurchaseMaterialOptions().then((res) => (materialOptions.value = res.data || []))
  listPurchaseSupplierOptions().then((res) => (supplierOptions.value = res.data || []))
}

function today(): string {
  const now = new Date()
  return `${now.getFullYear()}-${`${now.getMonth() + 1}`.padStart(2, '0')}-${`${now.getDate()}`.padStart(2, '0')}`
}

function oneYearLater(): string {
  const now = new Date()
  const next = new Date(now.getFullYear() + 1, now.getMonth(), now.getDate())
  return `${next.getFullYear()}-${`${next.getMonth() + 1}`.padStart(2, '0')}-${`${next.getDate()}`.padStart(2, '0')}`
}

function newItem(): AgreementItem {
  return { itemStatus: 'ACTIVE', effectiveDate: today(), expiryDate: oneYearLater() }
}

function open(row?: Agreement) {
  ensureOptions()
  if (row?.id) {
    getAgreement(row.id).then((res) => {
      const data = res.data || {}
      form.value = { ...data, items: (data.items || []).map((item: AgreementItem) => ({ ...item })) }
      title.value = `修改厂商合约 ${data.agreementNo || ''}`
      visible.value = true
    })
  } else {
    form.value = {
      agreementType: 'FRAMEWORK',
      currency: 'CNY',
      taxRate: 13,
      effectiveDate: today(),
      expiryDate: oneYearLater(),
      items: [newItem()],
    }
    title.value = '新增厂商合约'
    visible.value = true
  }
}

/** 选中物料时回填编码/名称/规格，便于提交前预览 */
function handleMaterialChange(row: AgreementItem, materialId: string) {
  const material = materialOptions.value.find((item: MaterialOption) => item.id === materialId)
  row.materialCode = material?.materialCode
  row.materialName = material?.materialName
  row.specModel = material?.specModel
  row.baseUnitId = material?.baseUnitId
}

function addItem() {
  form.value.items = [...(form.value.items || []), newItem()]
}

function removeItem(index: number) {
  form.value.items = (form.value.items || []).filter((_: AgreementItem, idx: number) => idx !== index)
}

function submitForm() {
  formRef.value?.validate((valid: boolean) => {
    if (!valid) return
    if (!form.value.items || form.value.items.length === 0) {
      proxy.$modal.msgWarning('请至少维护一条覆盖物料')
      return
    }
    if (form.value.items.some((item: AgreementItem) => !item.materialId)) {
      proxy.$modal.msgWarning('存在未选择物料的明细行')
      return
    }
    submitting.value = true
    const request = form.value.id ? updateAgreement(form.value) : addAgreement(form.value)
    request
      .then(() => {
        proxy.$modal.msgSuccess(form.value.id ? '修改成功' : '新增成功，合约号已生成')
        visible.value = false
        emit('success')
      })
      .finally(() => {
        submitting.value = false
      })
  })
}

defineExpose({ open })
</script>

<template>
  <el-drawer v-model="visible" :title="title" size="62%" append-to-body destroy-on-close>
    <el-form ref="formRef" :model="form" :rules="rules" label-width="104px">
      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item label="合约名称" prop="agreementName">
            <el-input v-model="form.agreementName" maxlength="200" placeholder="如：2026 年度钢材框架合约" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="供应商" prop="supplierId">
            <el-select v-model="form.supplierId" placeholder="请选择供应商" filterable style="width: 100%">
              <el-option
                v-for="supplier in supplierOptions"
                :key="supplier.id"
                :label="`${supplier.supplierCode || ''} ${supplier.supplierName || ''}`"
                :value="supplier.id!"
              />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="合约类型" prop="agreementType">
            <el-select v-model="form.agreementType" style="width: 100%">
              <el-option
                v-for="dict in erp_agreement_type"
                :key="dict.value"
                :label="dict.label"
                :value="dict.value"
              />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="商务合同号">
            <el-input v-model="form.externalContractNo" maxlength="64" placeholder="双方签署的纸质合同编号" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="签署日期">
            <el-date-picker
              v-model="form.signedDate"
              type="date"
              value-format="YYYY-MM-DD"
              placeholder="签署日期"
              style="width: 100%"
            />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="有效期" prop="effectiveDate">
            <el-date-picker
              v-model="form.effectiveDate"
              type="date"
              value-format="YYYY-MM-DD"
              placeholder="生效日期"
              style="width: 48%"
            />
            <span style="margin: 0 6px">至</span>
            <el-date-picker
              v-model="form.expiryDate"
              type="date"
              value-format="YYYY-MM-DD"
              placeholder="终止日期"
              style="width: 48%"
            />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="付款条件">
            <el-select v-model="form.paymentTerms" clearable filterable style="width: 100%">
              <el-option
                v-for="dict in supplier_payment_terms"
                :key="dict.value"
                :label="dict.label"
                :value="dict.value"
              />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="运费承担">
            <el-select v-model="form.freightPay" clearable style="width: 100%">
              <el-option
                v-for="dict in supplier_freight_pay"
                :key="dict.value"
                :label="dict.label"
                :value="dict.value"
              />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="交货条件">
            <el-input v-model="form.deliveryTerms" maxlength="100" placeholder="如：送货至厂区仓库" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="币别">
            <el-input v-model="form.currency" maxlength="8" placeholder="CNY" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="默认税率">
            <el-input-number
              v-model="form.taxRate"
              :min="0"
              :max="100"
              :precision="2"
              :controls="false"
              style="width: 100%"
            />
          </el-form-item>
        </el-col>
        <el-col :span="24">
          <el-form-item label="备注">
            <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="1000" />
          </el-form-item>
        </el-col>
      </el-row>

      <el-divider content-position="left">覆盖物料范围</el-divider>
      <el-table :data="form.items" size="small" border>
        <el-table-column label="物料" min-width="240">
          <template #default="{ row }">
            <el-select
              v-model="row.materialId"
              placeholder="选择物料"
              filterable
              style="width: 100%"
              @change="(value: string) => handleMaterialChange(row, value)"
            >
              <el-option
                v-for="material in materialOptions"
                :key="material.id"
                :label="`${material.materialCode} ${material.materialName}`"
                :value="material.id!"
              />
            </el-select>
          </template>
        </el-table-column>
        <el-table-column label="规格型号" prop="specModel" min-width="120" show-overflow-tooltip />
        <el-table-column label="纳入日期" width="150">
          <template #default="{ row }">
            <el-date-picker
              v-model="row.effectiveDate"
              type="date"
              value-format="YYYY-MM-DD"
              style="width: 100%"
            />
          </template>
        </el-table-column>
        <el-table-column label="退出日期" width="150">
          <template #default="{ row }">
            <el-date-picker
              v-model="row.expiryDate"
              type="date"
              value-format="YYYY-MM-DD"
              style="width: 100%"
            />
          </template>
        </el-table-column>
        <el-table-column label="状态" width="110">
          <template #default="{ row }">
            <el-select v-model="row.itemStatus">
              <el-option label="生效" value="ACTIVE" />
              <el-option label="停用" value="INACTIVE" />
            </el-select>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="70" align="center">
          <template #default="{ $index }">
            <el-button link type="danger" @click="removeItem($index)">移除</el-button>
          </template>
        </el-table-column>
      </el-table>
      <el-button class="add-item" type="primary" plain @click="addItem">添加物料</el-button>
    </el-form>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="submitForm">确定</el-button>
    </template>
  </el-drawer>
</template>

<style scoped>
.add-item {
  margin-top: 10px;
  width: 100%;
  border-style: dashed;
}
</style>
