<script setup lang="ts" name="MdExchangeRateConvert">
/**
 * 人民币换算
 *
 * - 全 ERP 统一换算入口：单据保存时的本位币金额均以本页同口径服务为准
 * - 双向：外币 → CNY（/convert）、CNY → 外币（/convert-from-cny）
 * - 业务日期可落在非交易日：取该日或此前最近一个有效汇率日，结果需明确展示实际生效日
 * - 金额舍入按币种 minorUnit（金额小数位），汇率展示 6 位小数
 */
import type { ExchangeRateConvertResult, MdCurrency } from '@/types/api/fms/exchangeRate'
import { rateTypeLabel } from '@/types/api/fms/exchangeRate'
import { convertFromCny, convertToCny, getExchangeRate, listCurrencyOptions } from '@/api/fms/exchangeRate'

const { proxy } = getCurrentInstance() as any
const { erp_exchange_rate_type } = useDict('erp_exchange_rate_type')

/** 换算方向：TO_CNY 外币→人民币 / FROM_CNY 人民币→外币 */
type Direction = 'TO_CNY' | 'FROM_CNY'

const direction = ref<Direction>('TO_CNY')
const currencyOptions = ref<MdCurrency[]>([])
const converting = ref(false)

const form = reactive({
  currencyCode: undefined as string | undefined,
  amount: undefined as number | undefined,
  effectiveDate: new Date().toISOString().slice(0, 10),
  rateType: 'DAILY',
})

/** 当前所选币种档案（取符号/中文名/minorUnit） */
const selectedCurrency = computed(() => currencyOptions.value.find((item: MdCurrency) => item.currencyCode === form.currencyCode))

const rules = {
  currencyCode: [{ required: true, message: '请选择币种', trigger: 'change' }],
  amount: [{ required: true, message: '金额不能为空', trigger: 'blur' }],
  effectiveDate: [{ required: true, message: '业务日期不能为空', trigger: 'change' }],
}

const formRef = ref()

/** 换算结果（统一两个方向的结构） */
const result = ref<{
  direction: Direction
  currencyCode: string
  currencyNameCn?: string
  amount: number
  convertedAmount: number
  exchangeRate?: number
  rateDate?: string
  minorUnit: number
  symbol: string
} | null>(null)

/** 汇率统一 6 位小数 */
function formatRate(value?: number | null): string {
  if (value === null || value === undefined) return '-'
  const num = Number(value)
  return Number.isNaN(num) ? '-' : num.toFixed(6)
}

/** 金额按币种小数位展示 */
function formatAmount(value?: number | null, minorUnit = 2): string {
  if (value === null || value === undefined) return '-'
  const num = Number(value)
  return Number.isNaN(num) ? '-' : num.toFixed(minorUnit)
}

function getCurrencyOptions() {
  listCurrencyOptions().then((res) => {
    // 换算要求外币编码（CNY 除外），本位币不参与
    currencyOptions.value = (res.data || []).filter((item) => item.isBaseCurrency !== 1 && item.status === 1)
    if (!form.currencyCode && currencyOptions.value.length > 0) {
      form.currencyCode = currencyOptions.value[0].currencyCode
    }
  })
}

function handleDirectionChange() {
  result.value = null
}

function handleConvert() {
  formRef.value
    .validate()
    .catch(() => false)
    .then((valid: boolean) => {
      if (!valid) return
      const currency = selectedCurrency.value
      if (!currency) return
      if (form.amount !== undefined && form.amount < 0) {
        proxy?.$modal.msgWarning('金额不能为负数')
        return
      }
      converting.value = true
      if (direction.value === 'TO_CNY') {
        convertToCny({
          currencyCode: form.currencyCode!,
          baseCurrencyCode: 'CNY',
          amount: form.amount!,
          effectiveDate: form.effectiveDate,
          rateType: form.rateType,
        })
          .then((res) => {
            const data = res.data as ExchangeRateConvertResult
            result.value = {
              direction: 'TO_CNY',
              currencyCode: data.currencyCode || form.currencyCode!,
              currencyNameCn: data.currencyNameCn || currency.currencyNameCn,
              amount: data.amount ?? form.amount!,
              convertedAmount: data.convertedAmount ?? 0,
              exchangeRate: data.exchangeRate,
              rateDate: data.rateDate,
              minorUnit: 2,
              symbol: '¥',
            }
          })
          .finally(() => {
            converting.value = false
          })
      } else {
        convertFromCny({
          currencyCode: form.currencyCode!,
          amount: form.amount!,
          rateType: form.rateType,
          effectiveDate: form.effectiveDate,
        })
          .then((res) => {
            // /convert-from-cny 的 amount/convertedAmount 在响应顶层（非 data 内）
            result.value = {
              direction: 'FROM_CNY',
              currencyCode: form.currencyCode!,
              currencyNameCn: currency.currencyNameCn,
              amount: res.amount ?? form.amount!,
              convertedAmount: res.convertedAmount ?? 0,
              minorUnit: currency.minorUnit ?? 2,
              symbol: currency.currencySymbol || '',
            }
            // 补充展示使用的汇率与实际生效日（CNY→外币接口本身不返回；字段同样在顶层）
            return getExchangeRate({
              currencyCode: form.currencyCode!,
              rateType: form.rateType,
              effectiveDate: form.effectiveDate,
            }).then((rateRes) => {
              if (result.value && rateRes.exchangeRate != null) {
                result.value.exchangeRate = rateRes.exchangeRate
                result.value.rateDate = rateRes.effectiveDate
              }
            })
          })
          .finally(() => {
            converting.value = false
          })
      }
    })
}

getCurrencyOptions()
</script>

<template>
  <div class="app-container">
    <el-row :gutter="16">
      <!-- 换算表单 -->
      <el-col :span="14">
        <el-card shadow="never">
          <template #header>
            <span>汇率换算（本位币 CNY）</span>
          </template>
          <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
            <el-form-item label="换算方向">
              <el-radio-group v-model="direction" @change="handleDirectionChange">
                <el-radio-button value="TO_CNY">外币 → 人民币</el-radio-button>
                <el-radio-button value="FROM_CNY">人民币 → 外币</el-radio-button>
              </el-radio-group>
            </el-form-item>
            <el-form-item label="币种" prop="currencyCode">
              <el-select v-model="form.currencyCode" filterable placeholder="请选择币种" style="width: 100%">
                <el-option
                  v-for="item in currencyOptions"
                  :key="item.currencyCode"
                  :label="[item.currencyCode, item.currencyNameCn, item.currencySymbol].filter(Boolean).join(' - ')"
                  :value="item.currencyCode!"
                />
              </el-select>
            </el-form-item>
            <el-form-item :label="direction === 'TO_CNY' ? '外币金额' : '人民币金额'" prop="amount">
              <el-input-number
                v-model="form.amount"
                :min="0"
                :precision="direction === 'TO_CNY' ? (selectedCurrency?.minorUnit ?? 2) : 2"
                :controls="false"
                placeholder="请输入金额"
                style="width: 100%"
              />
            </el-form-item>
            <el-form-item label="业务日期" prop="effectiveDate">
              <el-date-picker
                v-model="form.effectiveDate"
                type="date"
                value-format="YYYY-MM-DD"
                :disabled-date="(date: Date) => date.getTime() > Date.now()"
                placeholder="请选择业务日期"
                style="width: 100%"
              />
              <div class="form-tip">允许选择历史日期；非交易日自动取此前最近一个有效汇率日</div>
            </el-form-item>
            <el-form-item label="汇率类型" prop="rateType">
              <el-select v-model="form.rateType" style="width: 100%">
                <el-option
                  v-for="dict in erp_exchange_rate_type"
                  :key="dict.value"
                  :label="dict.label"
                  :value="dict.value"
                />
              </el-select>
            </el-form-item>
            <el-form-item>
              <el-button type="primary" icon="Sort" :loading="converting" @click="handleConvert">开始换算</el-button>
            </el-form-item>
          </el-form>
        </el-card>
      </el-col>

      <!-- 结果面板 -->
      <el-col :span="10">
        <el-card shadow="never" class="result-card">
          <template #header>
            <span>换算结果</span>
          </template>
          <template v-if="result">
            <div class="result-main">
              <div class="result-label">
                {{ result.direction === 'TO_CNY' ? '人民币金额（CNY）' : result.currencyCode + ' 金额' }}
              </div>
              <div class="result-amount">
                <span class="result-symbol">{{ result.symbol }}</span>
                {{ formatAmount(result.convertedAmount, result.minorUnit) }}
              </div>
            </div>
            <el-descriptions :column="1" size="small" border>
              <el-descriptions-item label="原始金额">
                {{ formatAmount(result.amount, result.direction === 'TO_CNY' ? (selectedCurrency?.minorUnit ?? 2) : 2) }}
                {{ result.direction === 'TO_CNY' ? result.currencyCode : 'CNY' }}
              </el-descriptions-item>
              <el-descriptions-item label="使用汇率">
                1 {{ result.currencyCode }} = {{ formatRate(result.exchangeRate) }} CNY
              </el-descriptions-item>
              <el-descriptions-item label="汇率类型">
                {{ rateTypeLabel(form.rateType) }}
              </el-descriptions-item>
              <el-descriptions-item label="实际生效日期">
                <el-tag v-if="result.rateDate" size="small" type="info">{{ result.rateDate }}</el-tag>
                <span v-else>-</span>
              </el-descriptions-item>
            </el-descriptions>
            <el-alert
              v-if="result.rateDate && result.rateDate !== form.effectiveDate"
              type="warning"
              :closable="false"
              show-icon
              :title="'业务日期 ' + form.effectiveDate + ' 无有效汇率，已回退取 ' + result.rateDate + ' 的最近汇率'"
              style="margin-top: 12px"
            />
          </template>
          <el-empty v-else description="填写左侧表单后点击「开始换算」" :image-size="80" />
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<style scoped>
.result-card {
  min-height: 420px;
}

.result-main {
  text-align: center;
  padding: 18px 0 22px;
}

.result-label {
  font-size: 13px;
  color: #909399;
  margin-bottom: 6px;
}

.result-amount {
  font-size: 34px;
  font-weight: 700;
  color: var(--el-color-primary);
  font-variant-numeric: tabular-nums;
}

.result-symbol {
  font-size: 22px;
  margin-right: 2px;
}

.form-tip {
  font-size: 12px;
  color: #909399;
  line-height: 1.5;
}
</style>
