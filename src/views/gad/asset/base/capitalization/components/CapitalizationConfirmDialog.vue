<script setup lang="ts" name="AssetCapitalizationConfirmDialog">
/**
 * 转固确认对话框：按数量拆成 N 张资产卡
 *
 * - 数量必须是正整数且不超过剩余可转固量；原值与大类以池行为准
 * - 资产名称留空时服务端按物料名自动加 -01/-02 序号
 * - 部门/保管人/地点选填，折旧规则必填（默认值与资产建档一致）
 */
import type { SiteNode } from '@/types/api/gad/site'
import type { User, TreeSelect } from '@/types'
import type {
  AssetCapitalization,
  AssetCapitalizationConfirmForm,
  AssetCapitalizationDetail,
} from '@/types/api/gad/asset/base/capitalization'
import { confirmCapitalization, getCapitalization } from '@/api/gad/asset/base/capitalization'
import { querySelectableSites } from '@/api/gad/site'
import { deptTreeSelect, listUser } from '@/api/system/access/user'

const emit = defineEmits<{ success: [] }>()

const { proxy } = getCurrentInstance()
const { erp_asset_depreciation_method, erp_asset_source_type } = useDict(
  'erp_asset_depreciation_method',
  'erp_asset_source_type',
)

const visible = ref(false)
const submitting = ref(false)
const loading = ref(false)
const formRef = ref()
const current = ref<AssetCapitalization>({})
const detail = ref<AssetCapitalizationDetail>({})
const siteOptions = ref<SiteNode[]>([])
const deptOptions = ref<TreeSelect[]>([])
const userOptions = ref<User[]>([])

const form = reactive<AssetCapitalizationConfirmForm>({})

/** 对话框实例序号：异步响应回来时校验，避免跨行切换串数据/误关闭新对话框 */
let openSeq = 0

const rules = {
  qty: [{ required: true, message: '转固数量不能为空', trigger: 'blur' }],
  usefulLifeMonths: [{ required: true, message: '使用寿命不能为空', trigger: 'blur' }],
  residualRate: [{ required: true, message: '残值率不能为空', trigger: 'blur' }],
  acquisitionType: [{ required: true, message: '请选择取得方式', trigger: 'change' }],
}

const remainQty = computed(() => {
  if (detail.value.remainQty != null) return Number(detail.value.remainQty)
  const pool = detail.value.pool || current.value
  return Number(pool.qualifiedQty ?? 0) - Number(pool.capitalizedQty ?? 0)
})

const unitPrice = computed(() => Number((detail.value.pool || current.value).unitPrice ?? 0))

function resetForm() {
  Object.assign(form, {
    qty: undefined,
    deptId: undefined,
    custodianId: undefined,
    siteId: undefined,
    enableDate: undefined,
    // 采购收货以国内采购为主：默认内购，可按实际改为外购/投入
    acquisitionType: 'DOMESTIC',
    usefulLifeMonths: 60,
    residualRate: 5,
    depreciationMethod: 'STRAIGHT_LINE',
    warrantyExpireDate: undefined,
    assetName: '',
    specModel: '',
    serialNo: '',
    brand: '',
  })
}

function loadOptions() {
  if (siteOptions.value.length === 0) {
    querySelectableSites({ onlyEnabled: true }).then((res) => {
      siteOptions.value = res.data || []
    })
  }
  if (deptOptions.value.length === 0) {
    deptTreeSelect().then((res) => {
      deptOptions.value = (res.data as unknown as TreeSelect[]) || []
    })
  }
  if (userOptions.value.length === 0) {
    listUser({ pageNum: 1, pageSize: 200, status: '0' }).then((res) => {
      userOptions.value = res.rows || []
    })
  }
}

function open(row: AssetCapitalization) {
  const seq = ++openSeq
  visible.value = true
  loading.value = true
  // 新实例不得继承上一实例的提交态（否则旧响应被序号丢弃后按钮永久禁用）
  submitting.value = false
  current.value = row
  detail.value = { pool: row }
  resetForm()
  form.assetName = row.materialName || ''
  form.specModel = row.specModel || ''
  // 后端不回落启用日期（空即 null，会导致折旧永不候选），默认取验收日期
  form.enableDate = row.receiptDate || undefined
  loadOptions()
  nextTick(() => formRef.value?.clearValidate())
  getCapitalization(row.id!)
    .then((res) => {
      if (seq !== openSeq) return
      detail.value = res.data || { pool: row }
      form.assetName = detail.value.pool?.materialName || form.assetName
      form.specModel = detail.value.pool?.specModel || form.specModel
    })
    .finally(() => {
      if (seq === openSeq) loading.value = false
    })
}

function submitForm() {
  const seq = openSeq
  formRef.value
    .validate()
    .catch(() => false)
    .then((valid: boolean) => {
      if (!valid) return
      // validate 是异步的，等待期间对话框可能已切换
      if (seq !== openSeq) return
      const qty = Number(form.qty ?? 0)
      if (!Number.isInteger(qty) || qty <= 0) {
        proxy?.$modal.msgWarning('转固数量必须为正整数')
        return
      }
      if (qty > remainQty.value) {
        proxy?.$modal.msgWarning(`转固数量不能超过剩余可转固量 ${remainQty.value}`)
        return
      }
      if (Number(form.usefulLifeMonths ?? 0) < 1) {
        proxy?.$modal.msgWarning('使用寿命必须大于 0')
        return
      }
      submitting.value = true
      confirmCapitalization(current.value.id!, {
        qty,
        deptId: form.deptId || undefined,
        custodianId: form.custodianId || undefined,
        siteId: form.siteId || undefined,
        enableDate: form.enableDate,
        acquisitionType: form.acquisitionType,
        usefulLifeMonths: form.usefulLifeMonths,
        residualRate: form.residualRate,
        depreciationMethod: form.depreciationMethod,
        warrantyExpireDate: form.warrantyExpireDate,
        assetName: form.assetName?.trim() || undefined,
        specModel: form.specModel?.trim() || undefined,
        serialNo: form.serialNo?.trim() || undefined,
        brand: form.brand?.trim() || undefined,
      })
        .then((res) => {
          // 列表刷新与实例无关，恒执行；只守卫「关闭当前实例」
          proxy?.$modal.msgSuccess(`转固成功，已生成 ${(res.data || []).length} 张资产卡`)
          emit('success')
          if (seq === openSeq) visible.value = false
        })
        .finally(() => {
          if (seq === openSeq) submitting.value = false
        })
    })
}

function handleBeforeClose(done: () => void) {
  // 提交中禁止 X/ESC 关闭：否则关闭后重开同行会复位 submitting，形成重复提交窗口
  if (submitting.value) return
  done()
}

defineExpose({ open })
</script>

<template>
  <el-dialog
    v-model="visible"
    title="转固确认"
    width="720px"
    append-to-body
    :close-on-click-modal="false"
    :before-close="handleBeforeClose"
  >
    <div v-loading="loading">
      <el-descriptions :column="2" border size="small" class="summary">
        <el-descriptions-item label="收货单号">{{ (detail.pool || current).receiptNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="物料">
          {{ (detail.pool || current).materialCode }} {{ (detail.pool || current).materialName }}
        </el-descriptions-item>
        <el-descriptions-item label="剩余可转固量">{{ remainQty }}</el-descriptions-item>
        <el-descriptions-item label="资产原值（单价）">{{ unitPrice.toFixed(2) }}</el-descriptions-item>
      </el-descriptions>

      <el-form ref="formRef" :model="form" :rules="rules" label-width="110px">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="转固数量" prop="qty">
              <el-input-number
                v-model="form.qty"
                :min="1"
                :max="remainQty"
                :precision="0"
                :controls="false"
                placeholder="按台数拆卡"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="资产名称">
              <el-input v-model="form.assetName" placeholder="留空按物料名自动编号" maxlength="128" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="规格型号">
              <el-input v-model="form.specModel" maxlength="128" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="序列号">
              <el-input
                v-model="form.serialNo"
                maxlength="64"
                :disabled="Number(form.qty ?? 0) > 1"
                :placeholder="Number(form.qty ?? 0) > 1 ? '多台会丢弃序列号，请逐台补录' : '可选'"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="品牌">
              <el-input v-model="form.brand" maxlength="64" placeholder="可选" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="取得方式" prop="acquisitionType">
              <el-select v-model="form.acquisitionType" style="width: 100%">
                <el-option v-for="item in erp_asset_source_type" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="启用日期">
              <el-date-picker v-model="form.enableDate" type="date" value-format="YYYY-MM-DD" placeholder="默认收货日期" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="使用部门">
              <el-tree-select
                v-model="form.deptId"
                :data="deptOptions"
                :props="{ label: 'label', value: 'id', children: 'children' }"
                node-key="id"
                check-strictly
                filterable
                clearable
                placeholder="可选"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="保管人">
              <el-select v-model="form.custodianId" filterable clearable placeholder="可选" style="width: 100%">
                <el-option
                  v-for="item in userOptions"
                  :key="item.userId"
                  :label="`${item.cnName || item.userName || '-'}（${item.userName || '-'}）`"
                  :value="item.userId"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="存放地点">
              <el-tree-select
                v-model="form.siteId"
                :data="siteOptions"
                :props="{ label: 'siteName', value: 'id', children: 'children' }"
                node-key="id"
                check-strictly
                filterable
                clearable
                placeholder="可选"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="质保到期日">
              <el-date-picker v-model="form.warrantyExpireDate" type="date" value-format="YYYY-MM-DD" placeholder="可选" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="使用寿命(月)" prop="usefulLifeMonths">
              <el-input-number v-model="form.usefulLifeMonths" :min="1" :precision="0" :controls="false" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="残值率(%)" prop="residualRate">
              <el-input-number v-model="form.residualRate" :min="0" :max="100" :precision="2" :controls="false" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="折旧方法">
              <el-select v-model="form.depreciationMethod" style="width: 100%">
                <el-option v-for="item in erp_asset_depreciation_method" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
    </div>

    <template #footer>
      <el-button :disabled="submitting" @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="submitForm">确认转固</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.summary {
  margin-bottom: 14px;
}
</style>
