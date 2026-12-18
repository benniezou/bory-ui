<script setup lang="ts" name="MoCompleteDialog">
/**
 * 完工入库弹窗
 *
 * - 本次合格数量默认 = 计划数量 − 已完工，可下调分批入库
 * - 入库仓库/库区/库位默认取工单完工目标，可临时改；库区库位随仓库级联
 * - 提交后生成 PRODUCTION 入库单并走完提交→审核→过账，累计达标则整单完工并释放残留预占
 */
import type { ProductionOrder } from '@/types/api/mes/production/order/order'
import { completeMo, getMo } from '@/api/mes/production/order/order'

const { proxy } = getCurrentInstance()

const emit = defineEmits<{ (e: 'success'): void }>()

const visible = ref(false)
const loading = ref(false)
const submitting = ref(false)
const moNo = ref('')
const planQty = ref(0)
const completedQty = ref(0)

const form = reactive({
  moId: undefined as string | undefined,
  qualifiedQty: undefined as number | undefined,
  scrapQty: 0 as number | undefined,
  warehouseSiteId: undefined as string | undefined,
  zoneSiteId: undefined as string | undefined,
  locationSiteId: undefined as string | undefined,
  lotNo: undefined as string | undefined,
  productionDate: undefined as string | undefined,
  remark: undefined as string | undefined,
})

const remain = computed(() => {
  const r = planQty.value - completedQty.value
  return r > 0 ? r : 0
})

function open(id?: string) {
  if (!id) return
  moNo.value = ''
  planQty.value = 0
  completedQty.value = 0
  Object.assign(form, {
    moId: id,
    qualifiedQty: undefined,
    scrapQty: 0,
    warehouseSiteId: undefined,
    zoneSiteId: undefined,
    locationSiteId: undefined,
    lotNo: undefined,
    productionDate: undefined,
    remark: undefined,
  })
  visible.value = true
  loading.value = true
  getMo(id)
    .then((res) => {
      const detail: ProductionOrder = res.data || {}
      moNo.value = detail.moNo || ''
      planQty.value = detail.planQty ?? 0
      completedQty.value = detail.completedQty ?? 0
      form.qualifiedQty = remain.value || undefined
      form.warehouseSiteId = detail.targetWarehouseSiteId
      form.zoneSiteId = detail.targetZoneSiteId
      form.locationSiteId = detail.targetLocationSiteId
      // 批次号默认用工单号，便于生产追溯
      form.lotNo = detail.moNo
    })
    .finally(() => {
      loading.value = false
    })
}

function handleSubmit() {
  if (!form.warehouseSiteId || !form.zoneSiteId || !form.locationSiteId) {
    proxy.$modal.msgError('完工入库的仓库、库区、库位均不能为空')
    return
  }
  if (!form.qualifiedQty || form.qualifiedQty <= 0) {
    proxy.$modal.msgError('本次完工数量必须大于 0')
    return
  }
  submitting.value = true
  completeMo({ ...form })
    .then(() => {
      proxy.$modal.msgSuccess('完工入库成功')
      visible.value = false
      emit('success')
    })
    .finally(() => {
      submitting.value = false
    })
}

defineExpose({ open })
</script>

<template>
  <el-dialog :title="`完工入库${moNo ? ' - ' + moNo : ''}`" v-model="visible" width="640px" append-to-body destroy-on-close v-loading="loading">
    <el-alert type="info" :closable="false" show-icon class="mb8" :title="`计划 ${planQty}，已完工 ${completedQty}，本次可入库上限 ${remain}`" />
    <el-form :model="form" label-width="100px">
      <el-row :gutter="20">
        <el-col :span="12">
          <el-form-item label="本次合格" required>
            <el-input-number v-model="form.qualifiedQty" :min="0" :max="remain" :precision="4" :step="1" controls-position="right" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="本次报废">
            <el-input-number v-model="form.scrapQty" :min="0" :precision="4" :step="1" controls-position="right" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="入库仓库" required>
            <site-selector
              v-model="form.warehouseSiteId"
              domain-code="WAREHOUSE" usage-code="WAREHOUSE"
              placeholder="请选择仓库"
              @change="form.zoneSiteId = undefined; form.locationSiteId = undefined"
            />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="入库库区" required>
            <site-selector
              v-model="form.zoneSiteId"
              domain-code="WAREHOUSE" usage-code="ZONE"
              :parent-id="form.warehouseSiteId"
              :disabled="!form.warehouseSiteId"
              placeholder="先选仓库"
              @change="form.locationSiteId = undefined"
            />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="入库库位" required>
            <site-selector
              v-model="form.locationSiteId"
              domain-code="WAREHOUSE" usage-code="BIN"
              :parent-id="form.zoneSiteId"
              :disabled="!form.zoneSiteId"
              placeholder="先选库区"
            />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="批次号">
            <el-input v-model="form.lotNo" placeholder="启用批次管理时必填，默认工单号" maxlength="64" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="生产日期">
            <el-date-picker v-model="form.productionDate" type="date" value-format="YYYY-MM-DD" placeholder="默认今天" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="24">
          <el-form-item label="备注">
            <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="500" placeholder="默认生产完工入库-工单号" />
          </el-form-item>
        </el-col>
      </el-row>
    </el-form>

    <template #footer>
      <el-button @click="visible = false">取 消</el-button>
      <el-button type="primary" :loading="submitting" @click="handleSubmit">确认入库</el-button>
    </template>
  </el-dialog>
</template>
