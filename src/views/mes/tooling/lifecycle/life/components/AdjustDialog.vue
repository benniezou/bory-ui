<script setup lang="ts" name="AdjustLifeDialog">
/**
 * 寿命调整弹窗（design §5.4 / §11）
 *
 * - 调整累计寿命：写 ADJUST:<雪花> 台账，changeQty 可正可负，调整后不得为负；
 *   不自动解锁（锁定态需走放行）
 * - 修改设计寿命：重算 remaining_life/life_rate/warning_life/预警等级并写留痕日志，
 *   不改变模具状态
 * - 从预警列表行进入时预选并锁定模具；工具栏进入可按编号/名称远程搜索
 */
import type { Mold } from '@/types/api/mes/tooling/mold/mold'
import type { AdjustLifeForm, ChangeDesignLifeForm } from '@/types/api/mes/tooling/lifecycle/life'
import { listMold } from '@/api/mes/tooling/mold/mold'
import { adjustLife, changeDesignLife } from '@/api/mes/tooling/lifecycle/life'

type AdjustMode = 'ADJUST' | 'DESIGN'

const emit = defineEmits<{ success: [] }>()
const { proxy } = getCurrentInstance()

const visible = ref(false)
const submitting = ref(false)
const loadingMolds = ref(false)
const moldLocked = ref(false)
const formRef = ref()
const moldOptions = ref<Mold[]>([])

const form = reactive<{
  mode: AdjustMode
  moldId: string
  changeQty?: number
  designLife?: number
  reason: string
}>({
  mode: 'ADJUST',
  moldId: '',
  changeQty: undefined,
  designLife: undefined,
  reason: '',
})

const selectedMold = computed(() => moldOptions.value.find((item: Mold) => item.id === form.moldId))
const currentLife = computed(() => Number(selectedMold.value?.currentLife ?? 0))
const designLife = computed(() => Number(selectedMold.value?.designLife ?? 0))
const releaseQty = computed(() => Number(selectedMold.value?.lifeReleaseQty ?? 0))

/** 调整后累计寿命预览；负数视为越界 */
const afterLife = computed(() => {
  if (!selectedMold.value || form.changeQty === undefined || form.changeQty === null) return undefined
  return currentLife.value + Number(form.changeQty)
})
const afterLifeInvalid = computed(() => afterLife.value !== undefined && afterLife.value < 0)
const afterRatePreview = computed(() => {
  if (afterLife.value === undefined || designLife.value <= 0) return undefined
  return (afterLife.value * 100) / designLife.value
})

/** 设计寿命修改后的剩余寿命与寿命率预览（提醒值由后端按类型阈值重算） */
const remainingPreview = computed(() => {
  if (!selectedMold.value || !form.designLife) return undefined
  return Number(form.designLife) - currentLife.value
})
const ratePreview = computed(() => {
  if (!selectedMold.value || !form.designLife || Number(form.designLife) <= 0) return undefined
  return (currentLife.value * 100) / Number(form.designLife)
})

const rules = {
  moldId: [{ required: true, message: '请选择模具', trigger: 'change' }],
  changeQty: [
    {
      validator: (_rule: unknown, value: number | undefined, callback: (error?: Error) => void) => {
        if (form.mode !== 'ADJUST') {
          callback()
          return
        }
        if (value === undefined || value === null) {
          callback(new Error('请填写调整数量'))
          return
        }
        if (Number(value) === 0) {
          callback(new Error('调整数量不能为 0'))
          return
        }
        if (afterLifeInvalid.value) {
          callback(new Error('调整后累计寿命不能为负数'))
          return
        }
        callback()
      },
      trigger: 'blur',
    },
  ],
  designLife: [
    {
      validator: (_rule: unknown, value: number | undefined, callback: (error?: Error) => void) => {
        if (form.mode !== 'DESIGN') {
          callback()
          return
        }
        if (value === undefined || value === null) {
          callback(new Error('请填写设计寿命'))
          return
        }
        if (Number(value) <= 0) {
          callback(new Error('设计寿命必须大于 0'))
          return
        }
        callback()
      },
      trigger: 'blur',
    },
  ],
  reason: [{ required: true, message: '请填写原因', trigger: 'blur' }],
}

watch(
  () => form.mode,
  () => nextTick(() => formRef.value?.clearValidate()),
)

function open(row?: Mold) {
  Object.assign(form, {
    mode: 'ADJUST',
    moldId: row?.id || '',
    changeQty: undefined,
    designLife: row?.designLife === undefined ? undefined : Number(row.designLife),
    reason: '',
  })
  moldLocked.value = !!row?.id
  moldOptions.value = row ? [row] : []
  visible.value = true
  nextTick(() => formRef.value?.clearValidate())
  if (!row) {
    searchMolds()
  }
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

/** 切换模具：预填当前设计寿命，清空调整数量 */
function handleMoldChange(moldId: string) {
  const mold = moldOptions.value.find((item: Mold) => item.id === moldId)
  form.changeQty = undefined
  form.designLife = mold?.designLife === undefined ? undefined : Number(mold.designLife)
}

function submit() {
  formRef.value?.validate((valid: boolean) => {
    if (!valid || !form.moldId) return
    submitting.value = true
    if (form.mode === 'ADJUST') {
      const payload: AdjustLifeForm = {
        moldId: form.moldId,
        changeQty: Number(form.changeQty),
        reason: form.reason.trim(),
      }
      adjustLife(payload)
        .then((res) => {
          const after = res.data?.afterLife
          proxy?.$modal.msgSuccess(after === undefined ? '调整成功' : `调整成功，当前累计寿命 ${num(after)}`)
          visible.value = false
          emit('success')
        })
        .catch(() => {})
        .finally(() => {
          submitting.value = false
        })
    } else {
      const payload: ChangeDesignLifeForm = {
        moldId: form.moldId,
        designLife: Number(form.designLife),
        reason: form.reason.trim(),
      }
      changeDesignLife(payload)
        .then(() => {
          proxy?.$modal.msgSuccess('设计寿命已更新')
          visible.value = false
          emit('success')
        })
        .catch(() => {})
        .finally(() => {
          submitting.value = false
        })
    }
  })
}

function num(value?: number | string): string {
  if (value === null || value === undefined || value === '') return '-'
  return Number(value).toLocaleString('zh-CN', { maximumFractionDigits: 3 })
}

defineExpose({ open })
</script>

<template>
  <el-dialog v-model="visible" title="寿命调整" width="720px" append-to-body destroy-on-close>
    <el-alert type="info" :closable="false" show-icon style="margin-bottom: 14px">
      <template #title>
        调整累计寿命会写入 ADJUST 台账且不自动解锁；修改设计寿命只重算剩余寿命/寿命率/提醒值并留痕，不改变状态。
      </template>
    </el-alert>
    <el-form ref="formRef" :model="form" :rules="rules" label-width="104px">
      <el-row :gutter="16">
        <el-col :span="12">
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
        </el-col>
        <el-col :span="12">
          <el-form-item label="调整方式">
            <el-radio-group v-model="form.mode">
              <el-radio-button value="ADJUST">调整累计寿命</el-radio-button>
              <el-radio-button value="DESIGN">修改设计寿命</el-radio-button>
            </el-radio-group>
          </el-form-item>
        </el-col>
      </el-row>

      <el-descriptions :column="3" border size="small" style="margin-bottom: 16px">
        <el-descriptions-item label="当前累计寿命">
          {{ selectedMold ? `${num(currentLife)} ${selectedMold.lifeUnit || ''}` : '-' }}
        </el-descriptions-item>
        <el-descriptions-item label="设计寿命">
          {{ selectedMold ? `${num(designLife)} ${selectedMold.lifeUnit || ''}` : '-' }}
        </el-descriptions-item>
        <el-descriptions-item label="放行额度">{{ selectedMold ? num(releaseQty) : '-' }}</el-descriptions-item>
      </el-descriptions>

      <template v-if="form.mode === 'ADJUST'">
        <el-form-item label="调整数量" prop="changeQty">
          <el-input-number v-model="form.changeQty" :precision="3" :step="100" style="width: 220px" />
          <span class="hint">正数增加累计寿命，负数修正高估</span>
        </el-form-item>
        <el-form-item label="调整预览">
          <span v-if="afterLife === undefined" class="hint">填写调整数量后显示调整结果</span>
          <span v-else>
            调整后累计寿命
            <span :class="{ 'text-danger': afterLifeInvalid }">{{ num(afterLife) }}</span>
            <span v-if="afterLifeInvalid" class="text-danger">（不能为负数）</span>
            <span v-else class="hint">
              （调整前 {{ num(currentLife) }}，
              <template v-if="afterRatePreview !== undefined">
                寿命率 {{ afterRatePreview.toFixed(1) }}%
              </template>
              ）
            </span>
          </span>
        </el-form-item>
      </template>

      <template v-else>
        <el-form-item label="新设计寿命" prop="designLife">
          <el-input-number v-model="form.designLife" :min="0.001" :precision="3" :step="100" style="width: 220px" />
          <span class="hint">分母变更，按当前累计寿命重算比例</span>
        </el-form-item>
        <el-form-item label="重算预览">
          <span v-if="remainingPreview === undefined" class="hint">填写新设计寿命后显示重算结果</span>
          <span v-else>
            剩余寿命
            <span :class="{ 'text-danger': remainingPreview < 0 }">{{ num(remainingPreview) }}</span>，
            寿命率 <span :class="{ 'text-danger': (ratePreview ?? 0) >= 100 }">{{ (ratePreview ?? 0).toFixed(1) }}%</span>
            <span class="hint">（提醒值由后端按类型阈值重算）</span>
          </span>
        </el-form-item>
      </template>

      <el-form-item label="原因" prop="reason">
        <el-input
          v-model="form.reason"
          type="textarea"
          :rows="3"
          maxlength="500"
          show-word-limit
          placeholder="请说明调整/修改原因（写入台账或状态日志）"
        />
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="submit">
        {{ form.mode === 'ADJUST' ? '确认调整' : '保存设计寿命' }}
      </el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.hint {
  margin-left: 10px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.text-danger {
  color: var(--el-color-danger);
}
</style>
