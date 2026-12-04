<script setup lang="ts" name="NcrDisposeDialog">
/**
 * NCR 处置弹窗
 *
 * - 处置方式直接决定库存去向：RTV/SCRAP → REJECTED，CONCESSION/DOWNGRADE → AVAILABLE
 * - REWORK 不移动库存：NCR 关闭后冻结数量保留在桥接行，由复检批继续跟踪
 * - 提交后单据关闭且不可重复处置，处置意见留痕
 */
import type { QcNcr } from '@/types/api/qc/ncr'
import { disposeNcr } from '@/api/qc/ncr'

const emit = defineEmits<{ success: [] }>()
const { proxy } = getCurrentInstance()
const { qc_defect_level } = useDict('qc_defect_level')

const DISPOSITION_OPTIONS = [
  { value: 'RTV', label: '退货供应商（RTV）', effect: '冻结库存转为 REJECTED，等待退货出库' },
  { value: 'REWORK', label: '返工 / 挑选（REWORK）', effect: '库存保持 HOLD，关闭 NCR 后由复检批跟踪处置结果' },
  { value: 'CONCESSION', label: '让步接收（CONCESSION）', effect: '冻结库存转为 AVAILABLE，可参与后续生产' },
  { value: 'SCRAP', label: '报废（SCRAP）', effect: '冻结库存转为 REJECTED，按报废流程处理' },
  { value: 'DOWNGRADE', label: '降级使用（DOWNGRADE）', effect: '冻结库存转为 AVAILABLE，按降级用途使用' },
]

const visible = ref(false)
const submitting = ref(false)
const ncr = ref<QcNcr>({})

const form = reactive({
  dispositionType: '',
  dispositionOpinion: '',
})

const currentEffect = computed(
  () => DISPOSITION_OPTIONS.find((item) => item.value === form.dispositionType)?.effect || '',
)

function fmt(value?: number | string): string {
  if (value === null || value === undefined || value === '') return '0'
  return Number(value).toFixed(3)
}

function open(row: QcNcr) {
  ncr.value = row || {}
  form.dispositionType = ''
  form.dispositionOpinion = ''
  visible.value = true
}

function submit() {
  if (!form.dispositionType) {
    proxy.$modal.msgWarning('请选择处置方式')
    return
  }
  if (!form.dispositionOpinion.trim()) {
    proxy.$modal.msgWarning('请填写处置意见')
    return
  }
  submitting.value = true
  disposeNcr(ncr.value.id!, {
    dispositionType: form.dispositionType,
    dispositionOpinion: form.dispositionOpinion,
  })
    .then(() => {
      proxy.$modal.msgSuccess(form.dispositionType === 'REWORK' ? '已关闭，库存保持冻结待复检' : '处置完成，库存已转换')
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
  <el-dialog title="不合格品处置" v-model="visible" width="640px" append-to-body destroy-on-close>
    <el-descriptions :column="2" border size="small" class="mb16">
      <el-descriptions-item label="NCR单号">{{ ncr.ncrNo || '-' }}</el-descriptions-item>
      <el-descriptions-item label="物料">
        {{ ncr.materialCode || '-' }} {{ ncr.materialName || '' }}
      </el-descriptions-item>
      <el-descriptions-item label="批次号">{{ ncr.batchNo || '无批次' }}</el-descriptions-item>
      <el-descriptions-item label="缺陷等级">
        <dict-tag :options="qc_defect_level" :value="ncr.defectLevel" />
      </el-descriptions-item>
      <el-descriptions-item label="不合格数量">{{ fmt(ncr.qtyNg) }}</el-descriptions-item>
      <el-descriptions-item label="当前冻结数量">{{ fmt(ncr.qtyHold) }}</el-descriptions-item>
      <el-descriptions-item label="不合格现象" :span="2">{{ ncr.defectSummary || '-' }}</el-descriptions-item>
    </el-descriptions>

    <el-form :model="form" label-width="90px">
      <el-form-item label="处置方式" required>
        <el-select v-model="form.dispositionType" placeholder="请选择处置方式" style="width: 100%">
          <el-option v-for="item in DISPOSITION_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item v-if="currentEffect" label-width="90px">
        <span class="effect-tip">{{ currentEffect }}</span>
      </el-form-item>
      <el-form-item label="处置意见" required>
        <el-input
          v-model="form.dispositionOpinion"
          type="textarea"
          :rows="3"
          maxlength="500"
          show-word-limit
          placeholder="填写 MRB 评审结论与处置依据"
        />
      </el-form-item>
    </el-form>

    <el-alert
      v-if="form.dispositionType === 'REWORK'"
      type="warning"
      :closable="false"
      title="返工处置不移动库存，NCR 关闭后冻结数量保留，需创建复检批完成闭环"
    />

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="submit">确认处置并关闭</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.mb16 {
  margin-bottom: 16px;
}
.effect-tip {
  font-size: 12px;
  color: #909399;
}
</style>
