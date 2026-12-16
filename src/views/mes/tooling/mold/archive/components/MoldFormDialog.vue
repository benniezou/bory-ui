<script setup lang="ts" name="MoldFormDialog">
/**
 * 模具建档 / 主档编辑弹窗
 *
 * - 建档：状态固定 DRAFT，后端同事务写 INIT 寿命台账
 * - 编辑：编号/所有权/固定资产/存放地点只读（后端拒绝变更，走专用受保护操作）
 * - 寿命方式与设计寿命仅在「草稿且无寿命消耗」时可改（与后端 lifeConfigLocked 同口径）
 * - 类型切换时按类型配置自动带出默认寿命方式与单位，提醒寿命值留空由后端按阈值推算
 */
import type { Mold, MoldForm } from '@/types/api/mes/tooling/mold/mold'
import type { MoldTypeOption } from '@/types/api/mes/tooling/mold/config'
import type { SiteNode } from '@/types/api/gad/site'
import { addMold, getMold, updateMold } from '@/api/mes/tooling/mold/mold'
import { listMoldTypeOptions } from '@/api/mes/tooling/mold/config'
import { querySelectableSites } from '@/api/gad/site'

const emit = defineEmits<{ success: [] }>()

const { proxy } = getCurrentInstance()
const { erp_mold_ownership, erp_mold_life_method } = useDict('erp_mold_ownership', 'erp_mold_life_method')

const visible = ref(false)
const submitting = ref(false)
const loading = ref(false)
const isEdit = ref(false)
const status = ref<string>()
const currentLife = ref(0)
const formRef = ref()
const typeOptions = ref<MoldTypeOption[]>([])
const siteOptions = ref<SiteNode[]>([])

const form = reactive<MoldForm>({})

/** 寿命配置是否锁定：非草稿或已有寿命消耗（与后端 updateMold 的 lifeConfigLocked 一致） */
const lifeLocked = computed(() => isEdit.value && (status.value !== 'DRAFT' || currentLife.value > 0))

const currentType = computed(() =>
  typeOptions.value.find((item: MoldTypeOption) => item.typeCode === form.typeCode),
)
const allowedMethods = computed(() => currentType.value?.allowedLifeMethods || [])
const warningRate = computed(() => Number(currentType.value?.warningRate ?? 70))
const warningPreview = computed(() => {
  const design = Number(form.designLife ?? 0)
  if (!design) return '-'
  return ((design * warningRate.value) / 100).toFixed(3)
})

const rules = {
  moldCode: [{ required: true, message: '模具编号不能为空', trigger: 'blur' }],
  moldName: [{ required: true, message: '模具名称不能为空', trigger: 'blur' }],
  typeCode: [{ required: true, message: '模具类型不能为空', trigger: 'change' }],
  ownershipType: [{ required: true, message: '所有权不能为空', trigger: 'change' }],
  designLife: [{ required: true, message: '设计寿命不能为空', trigger: 'blur' }],
}

function resetForm() {
  Object.assign(form, {
    id: undefined,
    moldCode: '',
    moldName: '',
    typeCode: '',
    moldCategory: '',
    specification: '',
    moldModel: '',
    drawingNo: '',
    ownershipType: 'COMPANY',
    ownerPartyType: undefined,
    ownerPartyId: undefined,
    ownerPartyName: '',
    leaseStartDate: undefined,
    leaseEndDate: undefined,
    contractNo: '',
    assetId: undefined,
    supplierId: undefined,
    manufacturer: '',
    purchaseDate: undefined,
    lifeMethod: undefined,
    lifeUnit: undefined,
    designLife: undefined,
    warningLife: undefined,
    cavityCount: 1,
    siteId: undefined,
    storagePosition: '',
    weight: undefined,
    weightUnit: 'kg',
    remark: '',
  })
  status.value = undefined
  currentLife.value = 0
}

function loadOptions() {
  if (typeOptions.value.length === 0) {
    listMoldTypeOptions().then((res) => {
      typeOptions.value = res.data || []
    })
  }
  if (siteOptions.value.length === 0) {
    querySelectableSites({ onlyEnabled: true }).then((res) => {
      siteOptions.value = res.data || []
    })
  }
}

function open(id?: string) {
  visible.value = true
  isEdit.value = !!id
  resetForm()
  loadOptions()
  if (id) {
    loadMold(id)
  }
}

function toNumber(value?: number | string): number | undefined {
  if (value === null || value === undefined || value === '') return undefined
  const parsed = Number(value)
  return Number.isNaN(parsed) ? undefined : parsed
}

function loadMold(id: string) {
  loading.value = true
  getMold(id)
    .then((res) => {
      const mold: Mold | undefined = res.data?.mold
      if (!mold) return
      status.value = mold.status
      currentLife.value = Number(mold.currentLife ?? 0)
      Object.assign(form, {
        id: mold.id,
        moldCode: mold.moldCode,
        moldName: mold.moldName,
        typeCode: mold.typeCode,
        moldCategory: mold.moldCategory,
        specification: mold.specification,
        moldModel: mold.moldModel,
        drawingNo: mold.drawingNo,
        ownershipType: mold.ownershipType,
        ownerPartyType: mold.ownerPartyType,
        ownerPartyId: mold.ownerPartyId,
        ownerPartyName: mold.ownerPartyName,
        leaseStartDate: mold.leaseStartDate,
        leaseEndDate: mold.leaseEndDate,
        contractNo: mold.contractNo,
        assetId: mold.assetId,
        supplierId: mold.supplierId,
        manufacturer: mold.manufacturer,
        purchaseDate: mold.purchaseDate,
        lifeMethod: mold.lifeMethod,
        lifeUnit: mold.lifeUnit,
        designLife: toNumber(mold.designLife),
        warningLife: toNumber(mold.warningLife),
        cavityCount: mold.cavityCount ?? 1,
        siteId: mold.siteId,
        storagePosition: mold.storagePosition,
        weight: toNumber(mold.weight),
        weightUnit: mold.weightUnit,
        remark: mold.remark,
      })
    })
    .finally(() => {
      loading.value = false
    })
}

function lifeMethodLabel(value?: string): string {
  return erp_mold_life_method.value.find((item: any) => item.value === value)?.label || value || '-'
}

/** 类型切换：寿命方式不在新类型允许范围时回落到类型默认值 */
function handleTypeChange(typeCode: string) {
  const config = typeOptions.value.find((item: MoldTypeOption) => item.typeCode === typeCode)
  if (!config) return
  if (!form.lifeMethod || !config.allowedLifeMethods.includes(form.lifeMethod)) {
    form.lifeMethod = config.defaultLifeMethod
  }
  if (!lifeLocked.value) {
    form.lifeUnit = config.lifeUnit
  }
}

/** 非公司所有权不允许挂固定资产（与后端 validateOwnership 同规则） */
function handleOwnershipChange(ownershipType: string) {
  if (ownershipType !== 'COMPANY') {
    form.assetId = undefined
  }
}

/** 条件必填校验：非 COMPANY 必须填所有方（子字段无独立 el-form-item，提交前手工校验） */
function validateOwnership(): boolean {
  if (form.ownershipType === 'COMPANY') return true
  if (!form.ownerPartyType) {
    proxy?.$modal.msgError('请选择所有方类型')
    return false
  }
  if (!form.ownerPartyId || !String(form.ownerPartyId).trim()) {
    proxy?.$modal.msgError('请填写所有方ID')
    return false
  }
  if (form.assetId) {
    proxy?.$modal.msgError('客户/供应商/租赁模具不允许关联固定资产')
    return false
  }
  return true
}

function buildPayload(): MoldForm {
  const isCompany = form.ownershipType === 'COMPANY'
  const payload: MoldForm = {
    moldCode: form.moldCode?.trim(),
    moldName: form.moldName,
    typeCode: form.typeCode,
    moldCategory: form.moldCategory,
    specification: form.specification,
    moldModel: form.moldModel,
    drawingNo: form.drawingNo,
    ownershipType: form.ownershipType,
    ownerPartyType: isCompany ? undefined : form.ownerPartyType,
    ownerPartyId: isCompany ? undefined : form.ownerPartyId,
    ownerPartyName: isCompany ? undefined : form.ownerPartyName,
    leaseStartDate: form.leaseStartDate,
    leaseEndDate: form.leaseEndDate,
    contractNo: form.contractNo,
    assetId: isCompany ? form.assetId : undefined,
    supplierId: form.supplierId,
    manufacturer: form.manufacturer,
    purchaseDate: form.purchaseDate,
    lifeMethod: form.lifeMethod,
    lifeUnit: form.lifeUnit,
    designLife: form.designLife,
    warningLife: form.warningLife,
    cavityCount: form.cavityCount,
    siteId: form.siteId,
    storagePosition: form.storagePosition,
    weight: form.weight,
    weightUnit: form.weightUnit,
    remark: form.remark,
  }
  if (isEdit.value) payload.id = form.id
  return payload
}

function submitForm() {
  formRef.value
    .validate()
    .catch(() => false)
    .then((valid: boolean) => {
      if (!valid) return
      if (!validateOwnership()) return
      submitting.value = true
      const action = isEdit.value ? updateMold(buildPayload()) : addMold(buildPayload())
      action
        .then(() => {
          proxy?.$modal.msgSuccess(isEdit.value ? '修改成功' : '建档成功')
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
  <el-dialog
    v-model="visible"
    :title="isEdit ? '编辑模具' : '模具建档'"
    width="880px"
    append-to-body
    destroy-on-close
  >
    <el-alert
      v-if="lifeLocked"
      type="warning"
      :closable="false"
      show-icon
      title="模具已提交验收或已有寿命消耗：寿命方式与设计寿命不可修改。"
      style="margin-bottom: 12px"
    />
    <el-alert
      v-else-if="isEdit"
      type="info"
      :closable="false"
      show-icon
      title="编号不可变更；所有权/固定资产请通过「所有权变更」操作调整，存放地点请通过「位置移动」操作调整。"
      style="margin-bottom: 12px"
    />
    <el-alert
      v-else
      type="info"
      :closable="false"
      show-icon
      title="建档后状态为「草稿」，需提交验收并通过后才可用于上模；寿命提醒值留空时按类型的提醒比例自动推算。"
      style="margin-bottom: 12px"
    />

    <el-form ref="formRef" :model="form" :rules="rules" v-loading="loading" label-width="110px">
      <el-divider content-position="left">基础信息</el-divider>
      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item label="模具编号" prop="moldCode">
            <el-input v-model="form.moldCode" :disabled="isEdit" placeholder="如：MU2026120001" maxlength="64" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="模具名称" prop="moldName">
            <el-input v-model="form.moldName" placeholder="如：前保险杠注塑模" maxlength="150" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="模具类型" prop="typeCode">
            <el-select
              v-model="form.typeCode"
              :disabled="lifeLocked"
              placeholder="请选择模具类型"
              style="width: 100%"
              @change="handleTypeChange"
            >
              <el-option v-for="item in typeOptions" :key="item.typeCode" :label="item.typeName" :value="item.typeCode" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="模具分类" prop="moldCategory">
            <el-input v-model="form.moldCategory" placeholder="可选" maxlength="50" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="规格型号" prop="specification">
            <el-input v-model="form.specification" placeholder="可选" maxlength="200" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="模具型号" prop="moldModel">
            <el-input v-model="form.moldModel" placeholder="可选" maxlength="100" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="图纸编号" prop="drawingNo">
            <el-input v-model="form.drawingNo" placeholder="可选" maxlength="100" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="穴数/工位数" prop="cavityCount">
            <el-input-number v-model="form.cavityCount" :min="1" :precision="0" :controls="false" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="重量" prop="weight">
            <el-input-number v-model="form.weight" :min="0" :precision="3" :controls="false" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="重量单位" prop="weightUnit">
            <el-input v-model="form.weightUnit" placeholder="默认：kg" maxlength="20" />
          </el-form-item>
        </el-col>
      </el-row>

      <el-divider content-position="left">所有权与来源</el-divider>
      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item label="所有权" prop="ownershipType">
            <el-select
              v-model="form.ownershipType"
              :disabled="isEdit"
              placeholder="请选择所有权"
              style="width: 100%"
              @change="handleOwnershipChange"
            >
              <el-option v-for="item in erp_mold_ownership" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col v-if="form.ownershipType === 'COMPANY'" :span="12">
          <el-form-item label="固定资产ID" prop="assetId">
            <el-input v-model="form.assetId" :disabled="isEdit" placeholder="可选，关联资产主档ID" />
          </el-form-item>
        </el-col>
        <el-col v-else :span="12">
          <el-form-item label="所有方类型" prop="ownerPartyType">
            <el-select v-model="form.ownerPartyType" :disabled="isEdit" placeholder="请选择所有方类型" style="width: 100%">
              <el-option label="客户" value="CUSTOMER" />
              <el-option label="供应商" value="SUPPLIER" />
            </el-select>
          </el-form-item>
        </el-col>
        <template v-if="form.ownershipType !== 'COMPANY'">
          <el-col :span="12">
            <el-form-item label="所有方ID" prop="ownerPartyId">
              <el-input v-model="form.ownerPartyId" :disabled="isEdit" placeholder="客户/供应商主档ID（字符串）" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="所有方名称" prop="ownerPartyName">
              <el-input v-model="form.ownerPartyName" :disabled="isEdit" placeholder="名称快照" maxlength="150" />
            </el-form-item>
          </el-col>
        </template>
        <template v-if="form.ownershipType === 'LEASED'">
          <el-col :span="12">
            <el-form-item label="租赁开始" prop="leaseStartDate">
              <el-date-picker
                v-model="form.leaseStartDate"
                type="date"
                value-format="YYYY-MM-DD"
                :disabled="isEdit"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="租赁结束" prop="leaseEndDate">
              <el-date-picker
                v-model="form.leaseEndDate"
                type="date"
                value-format="YYYY-MM-DD"
                :disabled="isEdit"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
        </template>
        <el-col :span="12">
          <el-form-item label="合同编号" prop="contractNo">
            <el-input v-model="form.contractNo" :disabled="isEdit" placeholder="可选" maxlength="100" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="供应商ID" prop="supplierId">
            <el-input v-model="form.supplierId" placeholder="可选，制造商/采购供应商ID" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="制造商" prop="manufacturer">
            <el-input v-model="form.manufacturer" placeholder="可选" maxlength="150" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="采购日期" prop="purchaseDate">
            <el-date-picker v-model="form.purchaseDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
          </el-form-item>
        </el-col>
      </el-row>

      <el-divider content-position="left">寿命配置</el-divider>
      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item label="寿命方式" prop="lifeMethod">
            <el-select v-model="form.lifeMethod" :disabled="lifeLocked" placeholder="请选择寿命方式" style="width: 100%">
              <el-option
                v-for="item in allowedMethods"
                :key="item"
                :label="lifeMethodLabel(item)"
                :value="item"
              />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="寿命单位" prop="lifeUnit">
            <el-input v-model="form.lifeUnit" :disabled="lifeLocked" placeholder="默认按类型配置" maxlength="20" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="设计寿命" prop="designLife">
            <el-input-number
              v-model="form.designLife"
              :min="0.001"
              :precision="3"
              :controls="false"
              :disabled="lifeLocked"
              style="width: 100%"
            />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="提醒寿命值" prop="warningLife">
            <el-input-number
              v-model="form.warningLife"
              :min="0"
              :precision="3"
              :controls="false"
              :disabled="lifeLocked"
              placeholder="留空自动推算"
              style="width: 100%"
            />
            <div class="field-tip">留空按类型提醒比例（{{ warningRate }}%）推算：约 {{ warningPreview }}</div>
          </el-form-item>
        </el-col>
      </el-row>

      <el-divider content-position="left">存放信息</el-divider>
      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item label="存放地点" prop="siteId">
            <el-tree-select
              v-model="form.siteId"
              :data="siteOptions"
              :props="{ label: 'siteName', value: 'id', children: 'children' }"
              node-key="id"
              check-strictly
              filterable
              clearable
              :disabled="isEdit"
              placeholder="可选（编辑走位置移动）"
              style="width: 100%"
            />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="具体位置" prop="storagePosition">
            <el-input v-model="form.storagePosition" placeholder="如：A 区模具架 3 层" maxlength="150" />
          </el-form-item>
        </el-col>
        <el-col :span="24">
          <el-form-item label="备注" prop="remark">
            <el-input v-model="form.remark" type="textarea" :rows="2" placeholder="可选" maxlength="1000" show-word-limit />
          </el-form-item>
        </el-col>
      </el-row>
    </el-form>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="submitForm">保存</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.field-tip {
  color: #909399;
  font-size: 12px;
  line-height: 18px;
}
</style>
