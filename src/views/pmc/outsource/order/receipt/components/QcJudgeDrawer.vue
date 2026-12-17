<script setup lang="ts" name="QcJudgeDrawer">
/**
 * 委外质检判定抽屉
 *
 * - 仅 PENDING 记录可判定；已判定记录只读展示处置与责任方
 * - 实时校验：合格 + 不良 = 报检量；报废 ≤ 不良；不良 > 0 必选责任方与处置方式
 * - 判定提交后由后端统一放行（库存分流/倒冲/费用/模具模次），前端只刷新列表
 */
import type { OsQcRecord, OsQcRecordDetailVO, OsQcJudgeForm } from '@/types/api/pmc/outsource/order/receipt'
import { getQcRecord, judgeQc } from '@/api/pmc/outsource/order/receipt'

const emit = defineEmits<{ success: [] }>()
const { proxy } = getCurrentInstance()
const { erp_os_qc_result, erp_os_duty_party, erp_os_dispose_method } = useDict(
  'erp_os_qc_result',
  'erp_os_duty_party',
  'erp_os_dispose_method',
)

const visible = ref(false)
const loading = ref(false)
const submitting = ref(false)
const record = ref<OsQcRecord | null>(null)
const detailVO = ref<OsQcRecordDetailVO>({})

const form = reactive<OsQcJudgeForm>({
  qualifiedQty: 0,
  rejectedQty: 0,
  scrapQty: 0,
  dutyParty: undefined,
  disposeMethod: undefined,
  remark: undefined,
})

const readonly = computed(() => !!record.value && record.value.qcResult !== 'PENDING')
const inspectionQty = computed(() => Number(record.value?.inspectionQty || 0))
const qualifiedQty = computed(() => num(form.qualifiedQty))
const rejectedQty = computed(() => num(form.rejectedQty))
/** 报废量由处置方式派生：判废 = 不良量，其余处置 = 0（与 OutsourceQtyCalculator.split 一致） */
const scrapQty = computed(() => (form.disposeMethod === 'SCRAP' ? rejectedQty.value : 0))

function num(value?: number | string | null): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function fmtQty(value?: number | string | null): string {
  if (value === null || value === undefined || value === '') return '0'
  return String(Number(Number(value).toFixed(6)))
}

/** 合格 + 不良 与报检量的差额（容差 1e-6） */
const qtyDiff = computed(() => Number((qualifiedQty.value + rejectedQty.value - inspectionQty.value).toFixed(6)))

/** 校验错误列表：无错误才允许提交 */
const errors = computed(() => {
  const list: string[] = []
  if (readonly.value) return list
  if (qualifiedQty.value < 0 || rejectedQty.value < 0) {
    list.push('数量不能为负数')
  }
  if (qtyDiff.value !== 0) {
    list.push(`合格 + 不良必须等于报检量（当前差 ${fmtQty(qtyDiff.value)}）`)
  }
  if (form.disposeMethod === 'SCRAP' && rejectedQty.value <= 0) {
    list.push('判废数量必须大于 0')
  }
  if (rejectedQty.value > 0 && !form.disposeMethod) {
    list.push('存在不良时必须选择处置方式')
  }
  if (rejectedQty.value > 0 && !form.dutyParty) {
    list.push('存在不良时必须选择责任方')
  }
  return list
})

/** 一键按「全部合格」填充 */
function fillAllQualified() {
  form.qualifiedQty = inspectionQty.value
  form.rejectedQty = 0
  form.dutyParty = undefined
  form.disposeMethod = undefined
}

function open(target: OsQcRecord) {
  visible.value = true
  record.value = target
  detailVO.value = { record: target }
  if (target.id) {
    loadDetail(target.id)
  }
}

function loadDetail(id: string) {
  loading.value = true
  getQcRecord(id)
    .then((res) => {
      const vo: OsQcRecordDetailVO = res.data || {}
      detailVO.value = vo
      record.value = vo.record || record.value
      if (record.value) {
        form.qualifiedQty = num(record.value.qualifiedQty)
        form.rejectedQty = num(record.value.rejectedQty)
        form.dutyParty = record.value.dutyParty || undefined
        form.disposeMethod = record.value.disposeMethod || undefined
        form.remark = undefined
      }
    })
    .finally(() => {
      loading.value = false
    })
}

function submit() {
  if (!record.value?.id || readonly.value) return
  if (errors.value.length) {
    proxy.$modal.msgWarning(errors.value[0])
    return
  }
  proxy.$modal
    .confirm(
      `确认提交质检判定？合格 ${fmtQty(qualifiedQty.value)} / 不良 ${fmtQty(rejectedQty.value)} / 报废 ${fmtQty(scrapQty.value)}。` +
        '判定后将统一放行库存并按处置方式处理不良品。',
    )
    .then(() => {
      submitting.value = true
      const payload: OsQcJudgeForm = {
        qualifiedQty: qualifiedQty.value,
        rejectedQty: rejectedQty.value,
        scrapQty: scrapQty.value,
        dutyParty: form.dutyParty || undefined,
        disposeMethod: form.disposeMethod || undefined,
        remark: form.remark,
      }
      return judgeQc(record.value!.id!, payload)
        .then(() => {
          proxy.$modal.msgSuccess('判定完成')
          visible.value = false
          emit('success')
        })
        .finally(() => {
          submitting.value = false
        })
    })
    .catch(() => {})
}

defineExpose({ open })
</script>

<template>
  <el-drawer v-model="visible" title="委外质检判定" size="560px" append-to-body destroy-on-close>
    <div v-loading="loading" class="qc-body">
      <el-descriptions :column="2" border size="small" class="mb12">
        <el-descriptions-item label="质检单号" :span="2">{{ record?.qcNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="物料编码">{{ record?.materialCode || '-' }}</el-descriptions-item>
        <el-descriptions-item label="物料名称">{{ record?.materialName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="报检量">{{ fmtQty(inspectionQty) }}</el-descriptions-item>
        <el-descriptions-item label="质检结果">
          <dict-tag :options="erp_os_qc_result" :value="record?.qcResult" />
        </el-descriptions-item>
        <el-descriptions-item label="收货单号">{{ detailVO.receipt?.receiptNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="订单明细">
          {{ detailVO.orderDetail?.materialCode || '-' }}
        </el-descriptions-item>
      </el-descriptions>

      <el-alert
        v-if="readonly"
        type="info"
        :closable="false"
        show-icon
        title="该记录已完成判定，以下内容只读"
        class="mb8"
      />
      <div v-if="readonly" class="fee-tip">费用与扣款明细请在月度对账单查看（质检详情不返回费用）。</div>

      <el-form :model="form" label-width="100px" :disabled="readonly">
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="合格数量" required>
              <el-input-number v-model="form.qualifiedQty" :min="0" :precision="6" :controls="false" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="不良数量" required>
              <el-input-number v-model="form.rejectedQty" :min="0" :precision="6" :controls="false" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="报废数量（派生）">
              <el-input :model-value="fmtQty(scrapQty)" disabled />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="责任方" :required="rejectedQty > 0">
              <el-select v-model="form.dutyParty" placeholder="不良时必选" clearable style="width: 100%">
                <el-option v-for="item in erp_os_duty_party" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="处置方式" :required="rejectedQty > 0">
              <el-select v-model="form.disposeMethod" placeholder="不良时必选" clearable style="width: 100%">
                <el-option v-for="item in erp_os_dispose_method" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="判定备注">
              <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="255" placeholder="选填" />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>

      <template v-if="!readonly">
        <el-alert
          v-for="(item, index) in errors"
          :key="item + '-' + index"
          type="error"
          :closable="false"
          show-icon
          :title="item"
          class="mb8"
        />
        <div class="qc-tip">
          <el-button link type="primary" icon="MagicStick" @click="fillAllQualified">全部合格</el-button>
          <span class="text-muted">合格 + 不良 = 报检量；判定后不可修改。</span>
        </div>
      </template>
    </div>

    <template #footer>
      <div class="drawer-footer">
        <el-button @click="visible = false">{{ readonly ? '关 闭' : '取 消' }}</el-button>
        <el-button v-if="!readonly" type="primary" :loading="submitting" :disabled="errors.length > 0" @click="submit">
          提交判定
        </el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.qc-body {
  padding: 0 4px 16px;
}
.mb12 {
  margin-bottom: 12px;
}
.mb8 {
  margin-bottom: 8px;
}
.qc-tip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 4px;
}
.text-muted {
  color: #909399;
  font-size: 12px;
}
.fee-tip {
  margin: -4px 0 12px;
  color: #909399;
  font-size: 12px;
}
.drawer-footer {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
}
</style>
