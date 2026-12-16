<script setup lang="ts" name="ReleaseLifeDialog">
/**
 * 超寿命放行弹窗（design §5.4 / §11）
 *
 * - qty>0 累加到 life_release_qty；LOCKED 且额度足以覆盖超寿命量时恢复 AVAILABLE
 * - 额度不足或非锁定状态只累加额度并写留痕日志（不报错、不改状态）
 * - 从预警列表行进入时预选并锁定模具；工具栏入口可按编号/名称远程搜索
 */
import type { Mold } from '@/types/api/mes/tooling/mold/mold'
import type { ReleaseLifeForm } from '@/types/api/mes/tooling/lifecycle/life'
import { listMold } from '@/api/mes/tooling/mold/mold'
import { releaseLife } from '@/api/mes/tooling/lifecycle/life'

const emit = defineEmits<{ success: [] }>()
const { proxy } = getCurrentInstance()
const { erp_mold_status } = useDict('erp_mold_status')

const visible = ref(false)
const submitting = ref(false)
const loadingMolds = ref(false)
const moldLocked = ref(false)
const formRef = ref()
const moldOptions = ref<Mold[]>([])

const form = reactive<{ moldId: string; qty?: number; reason: string }>({
  moldId: '',
  qty: undefined,
  reason: '',
})

const selectedMold = computed(() => moldOptions.value.find((item: Mold) => item.id === form.moldId))
const currentLife = computed(() => Number(selectedMold.value?.currentLife ?? 0))
const designLife = computed(() => Number(selectedMold.value?.designLife ?? 0))
const releaseQty = computed(() => Number(selectedMold.value?.lifeReleaseQty ?? 0))
const status = computed(() => selectedMold.value?.status)

/** 超寿命量 = 累计寿命 - 设计寿命（<0 视为未超寿命） */
const overrun = computed(() => round3(Math.max(currentLife.value - designLife.value, 0)))
/** 放行后累计额度 = 已放行 + 本次 */
const releaseAfter = computed(() => round3(releaseQty.value + Number(form.qty ?? 0)))
/** 额度是否已覆盖超寿命量（与后端 current < design + release 同口径） */
const covered = computed(() => round3(overrun.value - releaseAfter.value) <= 0)
const willUnlock = computed(() => status.value === 'LOCKED' && covered.value)
/** 仍差多少额度才能解锁（仅锁定且未覆盖时展示） */
const remainGap = computed(() => round3(Math.max(overrun.value - releaseAfter.value, 0)))

const rules = {
  moldId: [{ required: true, message: '请选择模具', trigger: 'change' }],
  qty: [
    {
      validator: (_rule: unknown, value: number | undefined, callback: (error?: Error) => void) => {
        if (value === undefined || value === null) {
          callback(new Error('请填写放行数量'))
          return
        }
        if (Number(value) <= 0) {
          callback(new Error('放行数量必须大于 0'))
          return
        }
        callback()
      },
      trigger: 'blur',
    },
  ],
  reason: [{ required: true, message: '请填写放行原因', trigger: 'blur' }],
}

function open(row?: Mold) {
  Object.assign(form, { moldId: row?.id || '', qty: undefined, reason: '' })
  moldLocked.value = !!row?.id
  moldOptions.value = row ? [row] : []
  form.qty = row ? defaultQty(row) : undefined
  visible.value = true
  nextTick(() => formRef.value?.clearValidate())
  if (!row) {
    searchMolds()
  }
}

/** 默认放行量 = 超寿命量 - 已放行额度（不足 0 时留空） */
function defaultQty(mold: Mold): number | undefined {
  const gap = round3(
    Number(mold.currentLife ?? 0) - Number(mold.designLife ?? 0) - Number(mold.lifeReleaseQty ?? 0),
  )
  return gap > 0 ? gap : undefined
}

/** 远程搜索模具；保留当前已选行，避免选择器回退为雪花 ID */
function searchMolds(keyword?: string) {
  loadingMolds.value = true
  listMold({ keyword: keyword?.trim() || undefined, pageNum: 1, pageSize: 30 })
    .then((res) => {
      // listMold 响应声明为 TableDataInfo<Mold[]>（仓内历史写法），运行时 rows 为 Mold[]，需展平一层
      const rows = (res.rows || []) as unknown as Mold[]
      const selected = moldOptions.value.find((item: Mold) => item.id === form.moldId)
      moldOptions.value =
        selected && !rows.some((item: Mold) => item.id === selected.id) ? [selected, ...rows] : rows
    })
    .catch(() => {})
    .finally(() => {
      loadingMolds.value = false
    })
}

function handleMoldChange(moldId: string) {
  const mold = moldOptions.value.find((item: Mold) => item.id === moldId)
  form.qty = mold ? defaultQty(mold) : undefined
}

function submit() {
  formRef.value?.validate((valid: boolean) => {
    if (!valid || !form.moldId) return
    const payload: ReleaseLifeForm = { qty: Number(form.qty), reason: form.reason.trim() }
    submitting.value = true
    releaseLife(form.moldId, payload)
      .then((res) => {
        proxy?.$modal.msgSuccess(res.data?.status === 'AVAILABLE' ? '放行成功，模具已解锁为可用' : '放行额度已累加')
        visible.value = false
        emit('success')
      })
      .catch(() => {})
      .finally(() => {
        submitting.value = false
      })
  })
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000
}

function num(value?: number | string): string {
  if (value === null || value === undefined || value === '') return '-'
  return Number(value).toLocaleString('zh-CN', { maximumFractionDigits: 3 })
}

function statusLabel(value?: string): string {
  return erp_mold_status.value.find((item: any) => item.value === value)?.label || value || '-'
}

defineExpose({ open })
</script>

<template>
  <el-dialog v-model="visible" title="超寿命放行" width="680px" append-to-body destroy-on-close>
    <el-alert type="info" :closable="false" show-icon style="margin-bottom: 14px">
      <template #title>
        放行数量累加到模具的超寿命额度；锁定模具在额度覆盖超寿命量后自动恢复可用，其他状态仅累加并留痕。
      </template>
    </el-alert>
    <el-form ref="formRef" :model="form" :rules="rules" label-width="104px">
      <el-form-item label="模具" prop="moldId">
        <el-select
          v-model="form.moldId"
          filterable
          remote
          :remote-method="searchMolds"
          :loading="loadingMolds"
          :disabled="moldLocked"
          placeholder="输入编号/名称搜索"
          style="width: 100%"
          @change="handleMoldChange"
        >
          <el-option
            v-for="item in moldOptions"
            :key="item.id"
            :label="`${item.moldCode} ${item.moldName || ''}`"
            :value="item.id!"
          />
        </el-select>
      </el-form-item>

      <el-descriptions :column="4" border size="small" style="margin-bottom: 16px">
        <el-descriptions-item label="当前状态">{{ selectedMold ? statusLabel(status) : '-' }}</el-descriptions-item>
        <el-descriptions-item label="累计寿命">{{ selectedMold ? num(currentLife) : '-' }}</el-descriptions-item>
        <el-descriptions-item label="设计寿命">{{ selectedMold ? num(designLife) : '-' }}</el-descriptions-item>
        <el-descriptions-item label="已放行额度">{{ selectedMold ? num(releaseQty) : '-' }}</el-descriptions-item>
      </el-descriptions>

      <el-form-item label="放行数量" prop="qty">
        <el-input-number v-model="form.qty" :min="0.001" :precision="3" :step="100" style="width: 220px" />
        <span class="hint">超寿命量 {{ selectedMold ? num(overrun) : '-' }}，默认为尚缺额度</span>
      </el-form-item>
      <el-form-item label="放行预览">
        <span>
          放行后累计额度 <strong>{{ num(releaseAfter) }}</strong>
          <span class="hint">（超寿命量 {{ num(overrun) }}）</span>
        </span>
      </el-form-item>

      <el-alert v-if="willUnlock" type="success" :closable="false" show-icon style="margin-bottom: 16px">
        <template #title>保存后模具将解锁为可用（AVAILABLE），可重新上模。</template>
      </el-alert>
      <el-alert
        v-else-if="status === 'LOCKED'"
        type="warning"
        :closable="false"
        show-icon
        style="margin-bottom: 16px"
      >
        <template #title>额度仍不足，还差 {{ num(remainGap) }}，保存后模具保持锁定。</template>
      </el-alert>
      <el-alert v-else-if="selectedMold" type="info" :closable="false" show-icon style="margin-bottom: 16px">
        <template #title>
          当前状态「{{ statusLabel(status) }}」非锁定状态，保存后仅累加放行额度并写留痕日志。
        </template>
      </el-alert>

      <el-form-item label="放行原因" prop="reason">
        <el-input
          v-model="form.reason"
          type="textarea"
          :rows="3"
          maxlength="500"
          show-word-limit
          placeholder="请说明放行原因（与审批人一并写入状态日志）"
        />
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="submit">确认放行</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.hint {
  margin-left: 10px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
</style>
