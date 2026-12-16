<script setup lang="ts" name="StartUsageDialog">
/**
 * 上模登记弹窗（design §5.1 / §11）
 *
 * - 候选模具只来自可用模具接口（enabled=1、AVAILABLE、无 USING）；
 *   选择工单/物料/BOM 后由后端按适用产品清单与有效期再过滤
 * - PRODUCTION 必须绑工单，选工单自动带出产出物料与 BOM
 * - 模次计量（COUNTER）模具必须填写开始计数器读数，产量计量（OUTPUT_QTY）不填
 */
import type { MaterialOption } from '@/types/api/plm/material/info'
import type { MaterialBom } from '@/types/api/plm/bom/bom'
import type { ProductionOrder } from '@/types/api/mes/production/order/order'
import type { Mold } from '@/types/api/mes/tooling/mold/mold'
import type { StartUsageForm } from '@/types/api/mes/tooling/lifecycle/usage'
import { listMaterialOptions } from '@/api/plm/material/info'
import { listBom } from '@/api/plm/bom/bom'
import { listMo } from '@/api/mes/production/order/order'
import { listAvailableMolds, startUsage } from '@/api/mes/tooling/lifecycle/usage'

/** 与后端 STARTABLE_MO_STATUSES 对齐（设计 §5.1 的 PARTIAL 实际为 PARTIAL_COMPLETED） */
const MO_STARTABLE = ['RELEASED', 'IN_PROGRESS', 'PARTIAL_COMPLETED']

const emit = defineEmits<{ success: [] }>()
const { proxy } = getCurrentInstance()
const { erp_mold_usage_type } = useDict('erp_mold_usage_type')

const visible = ref(false)
const submitting = ref(false)
const loadingMolds = ref(false)
const formRef = ref()

const materialOptions = ref<MaterialOption[]>([])
const moOptions = ref<ProductionOrder[]>([])
const bomOptions = ref<MaterialBom[]>([])
const moldOptions = ref<Mold[]>([])

const form = reactive<StartUsageForm>({
  moldId: '',
  usageType: 'PRODUCTION',
  materialId: undefined,
  bomId: undefined,
  productionOrderId: undefined,
  operationSeq: undefined,
  equipmentCode: '',
  equipmentName: '',
  startCounter: undefined,
  remark: '',
})

const isProduction = computed(() => form.usageType === 'PRODUCTION')
const selectedMold = computed(() => moldOptions.value.find((item: Mold) => item.id === form.moldId))
const needCounter = computed(() => selectedMold.value?.lifeMethod === 'COUNTER')

const rules = {
  moldId: [{ required: true, message: '请选择模具', trigger: 'change' }],
  usageType: [{ required: true, message: '请选择使用类型', trigger: 'change' }],
  productionOrderId: [
    {
      validator: (_rule: unknown, value: string | undefined, callback: (error?: Error) => void) => {
        if (isProduction.value && !value) {
          callback(new Error('生产上模必须选择工单'))
        } else {
          callback()
        }
      },
      trigger: 'change',
    },
  ],
  startCounter: [
    {
      validator: (_rule: unknown, value: number | undefined, callback: (error?: Error) => void) => {
        if (needCounter.value && (value === undefined || value === null)) {
          callback(new Error('模次计量的模具必须填写开始计数器读数'))
        } else {
          callback()
        }
      },
      trigger: 'blur',
    },
  ],
}

function open() {
  Object.assign(form, {
    moldId: '',
    usageType: 'PRODUCTION',
    materialId: undefined,
    bomId: undefined,
    productionOrderId: undefined,
    operationSeq: undefined,
    equipmentCode: '',
    equipmentName: '',
    startCounter: undefined,
    remark: '',
  })
  bomOptions.value = []
  moldOptions.value = []
  visible.value = true
  nextTick(() => formRef.value?.clearValidate())
  loadMaterialOptions()
  loadMoOptions()
}

function loadMaterialOptions() {
  listMaterialOptions().then((res) => {
    materialOptions.value = res.data || []
  })
}

/** 工单选择器按可上模状态分别拉取，避免单次上限漏掉较早的工单 */
function loadMoOptions() {
  Promise.all(
    MO_STARTABLE.map((status) =>
      listMo({ pageNum: 1, pageSize: 200, moStatus: status }).then((res) => {
        // TableDataInfo<T> 已声明 rows: T[]，此处泛型按仓内惯例写成 T[]，需展平一层
        return (res.rows || []) as unknown as ProductionOrder[]
      }),
    ),
  ).then((groups) => {
    moOptions.value = groups.flat()
  })
}

/** 拉取该物料已发布的 BOM 版本；选中工单时优先命中工单上的 BOM */
function loadBomOptions(materialId?: string, preferredBomId?: string, preferredVersion?: string) {
  bomOptions.value = []
  if (!materialId) {
    form.bomId = undefined
    loadMolds()
    return
  }
  listBom({ parentMaterialId: materialId, bomStatus: '2', pageNum: 1, pageSize: 100 })
    .then((res) => {
      bomOptions.value = res.rows || []
      if (preferredBomId) {
        if (!bomOptions.value.some((item: MaterialBom) => item.id === preferredBomId)) {
          bomOptions.value.unshift({ id: preferredBomId, bomVersion: preferredVersion || '工单BOM' })
        }
        form.bomId = preferredBomId
      } else {
        form.bomId = undefined
      }
    })
    .finally(() => {
      loadMolds()
    })
}

/** 可用模具随物料/BOM 变化重查；后端按适用产品有效期过滤 */
function loadMolds() {
  loadingMolds.value = true
  listAvailableMolds({ materialId: form.materialId, bomId: form.bomId })
    .then((res) => {
      moldOptions.value = res.data || []
      if (form.moldId && !moldOptions.value.some((item: Mold) => item.id === form.moldId)) {
        form.moldId = ''
      }
    })
    .finally(() => {
      loadingMolds.value = false
    })
}

function handleUsageTypeChange() {
  if (!isProduction.value) {
    form.productionOrderId = undefined
  }
}

function handleOrderChange(orderId?: string) {
  const order = moOptions.value.find((item: ProductionOrder) => item.id === orderId)
  if (!order) return
  form.materialId = order.productId
  loadBomOptions(order.productId, order.bomId, order.bomVersion)
}

function handleMaterialChange() {
  form.productionOrderId = undefined
  loadBomOptions(form.materialId)
}

function submit() {
  formRef.value?.validate((valid: boolean) => {
    if (!valid) return
    const payload: StartUsageForm = {
      moldId: form.moldId,
      usageType: form.usageType,
      materialId: form.materialId || undefined,
      bomId: form.bomId || undefined,
      productionOrderId: isProduction.value ? form.productionOrderId : undefined,
      operationSeq: form.operationSeq ?? undefined,
      equipmentCode: form.equipmentCode?.trim() || undefined,
      equipmentName: form.equipmentName?.trim() || undefined,
      startCounter: needCounter.value ? form.startCounter : undefined,
      remark: form.remark?.trim() || undefined,
    }
    submitting.value = true
    startUsage(payload)
      .then(() => {
        proxy?.$modal.msgSuccess('上模成功')
        visible.value = false
        emit('success')
      })
      .catch(() => {})
      .finally(() => {
        submitting.value = false
      })
  })
}

defineExpose({ open })
</script>

<template>
  <el-dialog v-model="visible" title="上模登记" width="680px" append-to-body destroy-on-close>
    <el-alert type="info" :closable="false" show-icon style="margin-bottom: 14px">
      <template #title>
        只列出可用模具（启用且未被占用）；选定工单/物料/BOM 后自动按适用产品清单与有效期过滤。
      </template>
    </el-alert>
    <el-form ref="formRef" :model="form" :rules="rules" label-width="102px">
      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item label="使用类型" prop="usageType">
            <el-select v-model="form.usageType" style="width: 100%" @change="handleUsageTypeChange">
              <el-option
                v-for="item in erp_mold_usage_type"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="模具" prop="moldId">
            <el-select
              v-model="form.moldId"
              filterable
              :loading="loadingMolds"
              placeholder="请选择可用模具"
              style="width: 100%"
            >
              <el-option
                v-for="item in moldOptions"
                :key="item.id"
                :label="`${item.moldCode} ${item.moldName || ''}`"
                :value="item.id!"
              >
                <span>{{ item.moldCode }} {{ item.moldName || '' }}</span>
                <span style="float: right; color: var(--el-text-color-secondary); font-size: 12px">
                  {{ item.lifeMethod === 'COUNTER' ? '模次计量' : '产量计量' }}
                </span>
              </el-option>
            </el-select>
          </el-form-item>
        </el-col>
      </el-row>
      <el-row :gutter="16">
        <el-col v-if="isProduction" :span="12">
          <el-form-item label="生产工单" prop="productionOrderId">
            <el-select
              v-model="form.productionOrderId"
              filterable
              placeholder="请选择已下达工单"
              style="width: 100%"
              @change="handleOrderChange"
            >
              <el-option
                v-for="item in moOptions"
                :key="item.id"
                :label="`${item.moNo} ${item.productName || ''}`"
                :value="item.id!"
              >
                <span>{{ item.moNo }} {{ item.productName || '' }}</span>
                <span style="float: right; color: var(--el-text-color-secondary); font-size: 12px">
                  {{ item.moStatus }}
                </span>
              </el-option>
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="产出物料" prop="materialId">
            <el-select
              v-model="form.materialId"
              filterable
              clearable
              :disabled="isProduction"
              placeholder="请选择产出物料"
              style="width: 100%"
              @change="handleMaterialChange"
            >
              <el-option
                v-for="item in materialOptions"
                :key="item.id"
                :label="`${item.materialCode} ${item.materialName || ''}`"
                :value="item.id!"
              />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="BOM 版本" prop="bomId">
            <el-select
              v-model="form.bomId"
              filterable
              clearable
              placeholder="可不选"
              style="width: 100%"
              @change="loadMolds"
            >
              <el-option
                v-for="item in bomOptions"
                :key="item.id"
                :label="`${item.bomVersion || item.bomNo || ''}${item.isDefault === '1' ? '（默认）' : ''}`"
                :value="item.id!"
              />
            </el-select>
          </el-form-item>
        </el-col>
      </el-row>
      <el-row :gutter="16">
        <el-col :span="8">
          <el-form-item label="工序号" prop="operationSeq">
            <el-input-number v-model="form.operationSeq" :min="1" :precision="0" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="设备编码" prop="equipmentCode">
            <el-input v-model="form.equipmentCode" maxlength="64" placeholder="如 EQ-001" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="设备名称" prop="equipmentName">
            <el-input v-model="form.equipmentName" maxlength="100" placeholder="设备名称" />
          </el-form-item>
        </el-col>
      </el-row>
      <el-form-item v-if="needCounter" label="开始读数" prop="startCounter">
        <el-input-number v-model="form.startCounter" :min="0" :precision="3" style="width: 220px" />
        <span style="margin-left: 10px; color: var(--el-text-color-secondary); font-size: 12px">
          模次计量模具必填，下模时按读数差值结算
        </span>
      </el-form-item>
      <el-form-item label="备注" prop="remark">
        <el-input
          v-model="form.remark"
          type="textarea"
          :rows="2"
          maxlength="200"
          show-word-limit
          placeholder="上模说明（可选）"
        />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="submit">确认上模</el-button>
    </template>
  </el-dialog>
</template>
