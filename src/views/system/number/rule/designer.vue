<template>
  <div class="app-container number-designer">
    <div class="designer-header">
      <div class="title-wrap">
        <el-button link icon="ArrowLeft" @click="goBack">返回列表</el-button>
        <span class="title">{{ isEdit ? `编辑规则 ${rule.ruleCode} V${rule.version}` : '新增编码规则' }}</span>
        <el-tag v-if="rule.status !== undefined" :type="statusTagType" size="small">{{ statusLabel }}</el-tag>
      </div>
      <div class="action-wrap">
        <el-button icon="CircleCheck" @click="handleValidate">校验规则</el-button>
        <el-button type="primary" icon="DocumentChecked" :disabled="isLockedVersion && !isAdmin" @click="handleSave">
          {{ isLockedVersion ? '保存修改' : '保存草稿' }}
        </el-button>
        <el-button v-if="!isLockedVersion" type="success" icon="Upload" :disabled="!rule.id" @click="handlePublish">发布</el-button>
      </div>
    </div>

    <!-- 已发布/停用版本：管理员可原地修订并立即生效；其他用户只能复制为新版本 -->
    <el-alert v-if="isLockedVersion" class="alert-bar" :closable="false" show-icon
              :type="isAdmin ? 'warning' : 'info'"
              :title="isAdmin
                ? `修订模式：保存将直接覆盖 V${rule.version} 的配置并立即影响后续取号，已生成单号不受影响。`
                : '已发布/停用版本仅管理员可直接修改，请返回列表复制为新版本。'" />

    <el-row :gutter="12">
      <!-- 左侧配置区 -->
      <el-col :span="16">
        <!-- 区域 A：基本信息 -->
        <el-card shadow="never" class="section-card">
          <template #header><span class="section-title">A · 基本信息</span></template>
          <el-form :model="rule" label-width="96px" size="default" class="compact-form">
            <el-row :gutter="12">
              <el-col :span="12">
                <el-form-item label="规则标识" required>
                  <el-input v-model="rule.ruleCode" :disabled="isEdit" placeholder="如 PURCHASE_ORDER" maxlength="64" />
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="规则名称" required>
                  <el-input v-model="rule.ruleName" placeholder="如 采购订单编码规则" maxlength="100" />
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="业务类型" required>
                  <el-select v-model="rule.businessType" filterable allow-create default-first-option
                             placeholder="如 PURCHASE_ORDER" style="width: 100%" @change="onBusinessTypeChange">
                    <el-option v-for="item in businessOptions" :key="item.value" :label="item.label" :value="item.value" />
                  </el-select>
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="优先级">
                  <el-input-number v-model="rule.priority" :min="0" :max="9999" controls-position="right" style="width: 100%" />
                  <div class="field-tip">数字越小优先级越高，同优先级多条规则命中会拒绝发号</div>
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="生效时间">
                  <el-date-picker v-model="rule.effectiveTime" type="datetime" value-format="YYYY-MM-DD HH:mm:ss"
                                  placeholder="留空立即生效" style="width: 100%" />
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="失效时间">
                  <el-date-picker v-model="rule.expireTime" type="datetime" value-format="YYYY-MM-DD HH:mm:ss"
                                  placeholder="留空长期有效" style="width: 100%" />
                </el-form-item>
              </el-col>
            </el-row>

            <el-divider content-position="left">适用条件（按业务上下文自动选择规则）</el-divider>
            <el-row v-for="(cond, idx) in conditions" :key="cond._key" :gutter="8" class="condition-row">
              <el-col :span="8">
                <el-select v-model="cond.field" filterable placeholder="选择条件字段" style="width: 100%">
                  <el-option v-for="f in conditionFields" :key="f.field" :label="`${f.label} (${f.field})`" :value="f.field" />
                </el-select>
              </el-col>
              <el-col :span="6">
                <el-select v-model="cond.operator" style="width: 100%">
                  <el-option label="等于" value="EQ" />
                  <el-option label="不等于" value="NE" />
                  <el-option label="属于" value="IN" />
                  <el-option label="不属于" value="NOT_IN" />
                  <el-option label="为空" value="IS_NULL" />
                  <el-option label="不为空" value="NOT_NULL" />
                </el-select>
              </el-col>
              <el-col :span="8">
                <el-input v-model="cond.value" :disabled="cond.operator === 'IS_NULL' || cond.operator === 'NOT_NULL'"
                          placeholder="值（IN 用英文逗号分隔）" />
              </el-col>
              <el-col :span="2">
                <el-button link type="danger" icon="Delete" @click="conditions.splice(idx, 1)" />
              </el-col>
            </el-row>
            <el-button link type="primary" icon="Plus" @click="addCondition">添加条件</el-button>
            <div class="field-tip">留空表示无条件匹配（默认规则）；字段必须来自编码字段目录。</div>
          </el-form>
        </el-card>

        <!-- 区域 B：片段编辑器 -->
        <el-card shadow="never" class="section-card">
          <template #header>
            <div class="card-header-row">
              <span class="section-title">B · 编码片段（按顺序拼接）</span>
              <el-button type="primary" plain size="small" icon="Plus" @click="segmentDialog.visible = true">添加片段</el-button>
            </div>
          </template>
          <el-table :data="segments" border size="small" row-key="segmentCode">
            <el-table-column label="#" prop="segmentOrder" width="50" align="center" />
            <el-table-column label="类型" width="110" align="center">
              <template #default="scope">
                <el-tag size="small" :type="segmentTagType(scope.row.segmentType)">{{ labelOf(segmentTypes, scope.row.segmentType) }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="参数" min-width="260">
              <template #default="scope">
                <!-- FIXED -->
                <el-input v-if="scope.row.segmentType === 'FIXED'" v-model="scope.row.segmentValue" size="small" maxlength="50" placeholder="固定文本，如 PO" />
                <!-- SEPARATOR -->
                <el-select v-else-if="scope.row.segmentType === 'SEPARATOR'" v-model="scope.row.segmentValue" size="small" style="width: 100%">
                  <el-option v-for="sep in separators" :key="sep" :label="sep" :value="sep" />
                </el-select>
                <!-- DATE -->
                <el-select v-else-if="scope.row.segmentType === 'DATE'" v-model="scope.row.formatPattern" size="small" style="width: 100%">
                  <el-option v-for="item in dateFormats" :key="item.value" :label="`${item.value} (${item.label})`" :value="item.value" />
                </el-select>
                <!-- 字段类片段 -->
                <div v-else-if="fieldSegmentTypes.includes(scope.row.segmentType || '')" class="param-group">
                  <el-select v-model="scope.row.sourceField" size="small" filterable placeholder="来源字段" style="width: 60%">
                    <el-option v-for="f in fieldOptions" :key="f.field" :label="`${f.label} (${f.field})`" :value="f.field" />
                  </el-select>
                  <el-button v-if="scope.row.segmentType === 'MAPPING'" link type="primary" size="small" @click="openMapping(scope.row)">映射字典</el-button>
                </div>
                <!-- SEQUENCE -->
                <span v-else-if="scope.row.segmentType === 'SEQUENCE'" class="tip-text">长度/起始/步长在区域 C 配置</span>
              </template>
            </el-table-column>
            <el-table-column label="启用" width="70" align="center">
              <template #default="scope">
                <el-switch v-model="scope.row.enabled" :active-value="1" :inactive-value="0" size="small" />
              </template>
            </el-table-column>
            <el-table-column label="操作" width="150" align="center">
              <template #default="scope">
                <el-button link icon="Top" :disabled="scope.$index === 0" @click="moveSegment(scope.$index, -1)" />
                <el-button link icon="Bottom" :disabled="scope.$index === segments.length - 1" @click="moveSegment(scope.$index, 1)" />
                <el-button link type="danger" icon="Delete" @click="removeSegment(scope.$index)" />
              </template>
            </el-table-column>
          </el-table>
          <el-alert class="mt8" type="info" :closable="false" show-icon
                    title="必须有且只有一个流水号片段；日期片段粒度不得粗于重置周期（如按月重置需包含 MM）。" />
        </el-card>

        <!-- 区域 C：流水号配置 -->
        <el-card shadow="never" class="section-card">
          <template #header><span class="section-title">C · 流水号配置</span></template>
          <el-form :model="rule" label-width="96px" size="default" class="compact-form">
            <el-row :gutter="12">
              <el-col :span="8">
                <el-form-item label="重置周期">
                  <el-select v-model="rule.resetType" style="width: 100%">
                    <el-option v-for="item in resetTypes" :key="item.value" :label="item.label" :value="item.value" />
                  </el-select>
                </el-form-item>
              </el-col>
              <el-col :span="8">
                <el-form-item label="流水范围">
                  <el-select v-model="rule.sequenceScope" style="width: 100%">
                    <el-option v-for="item in sequenceScopes" :key="item.value" :label="item.label" :value="item.value" />
                  </el-select>
                </el-form-item>
              </el-col>
              <el-col :span="8">
                <el-form-item label="起始值">
                  <el-input-number v-model="rule.sequenceStart" :min="1" controls-position="right" style="width: 100%" />
                </el-form-item>
              </el-col>
              <el-col :span="8">
                <el-form-item label="递增步长">
                  <el-input-number v-model="rule.sequenceStep" :min="1" controls-position="right" style="width: 100%" />
                </el-form-item>
              </el-col>
              <el-col :span="8">
                <el-form-item label="显示长度">
                  <el-input-number v-model="rule.sequenceLength" :min="1" :max="18" controls-position="right" style="width: 100%" />
                </el-form-item>
              </el-col>
              <el-col :span="8">
                <el-form-item label="最大值">
                  <el-input-number v-model="rule.sequenceMax" :min="1" controls-position="right"
                                   placeholder="留空不限" style="width: 100%" />
                </el-form-item>
              </el-col>
              <el-col :span="8">
                <el-form-item label="超长策略">
                  <el-select v-model="rule.overflowPolicy" style="width: 100%">
                    <el-option label="报错（ERROR）" value="ERROR" />
                    <el-option label="扩展位数（EXPAND）" value="EXPAND" />
                  </el-select>
                </el-form-item>
              </el-col>
              <el-col :span="16" v-if="rule.sequenceScope === 'CUSTOM'">
                <el-form-item label="范围字段">
                  <el-select v-model="scopeFields" multiple filterable placeholder="选择参与流水隔离的字段" style="width: 100%">
                    <el-option v-for="f in scopeFieldOptions" :key="f.field" :label="`${f.label} (${f.field})`" :value="f.field" />
                  </el-select>
                </el-form-item>
              </el-col>
            </el-row>
          </el-form>
        </el-card>
      </el-col>

      <!-- 右侧预览区 -->
      <el-col :span="8">
        <el-card shadow="never" class="section-card preview-card">
          <template #header><span class="section-title">D · 实时预览（不消耗流水号）</span></template>
          <div class="preview-result">
            <span class="preview-code">{{ previewCode || '—' }}</span>
          </div>
          <el-alert v-if="previewError" type="error" :title="previewError" :closable="false" show-icon class="mt8" />

          <el-divider content-position="left">模拟业务上下文</el-divider>
          <el-form label-width="110px" size="small" class="compact-form">
            <el-form-item v-for="f in previewContextFields" :key="f.field" :label="f.label">
              <el-input v-model="contextValues[f.field]" :placeholder="`[${f.field}]`" @input="schedulePreview" />
            </el-form-item>
          </el-form>
          <div class="field-tip">未填写的字段在预览中显示为 [field] 占位符，属正常现象。</div>

          <el-divider content-position="left">片段拆解</el-divider>
          <div class="segment-pieces">
            <el-tag v-for="piece in previewPieces" :key="piece.key" size="small" class="piece-tag" :type="piece.type">
              {{ piece.value }}
            </el-tag>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <!-- 添加片段对话框 -->
    <el-dialog v-model="segmentDialog.visible" title="添加编码片段" width="420px" append-to-body>
      <el-form label-width="80px">
        <el-form-item label="片段类型">
          <el-select v-model="segmentDialog.type" style="width: 100%">
            <el-option v-for="item in segmentTypes" :key="item.value" :label="`${item.label}（${item.value}）`" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-alert v-if="segmentDialog.type === 'SEQUENCE' && hasSequence" type="warning" :closable="false" show-icon
                  title="已存在流水号片段，每条规则只允许一个。" />
      </el-form>
      <template #footer>
        <el-button @click="segmentDialog.visible = false">取消</el-button>
        <el-button type="primary" @click="addSegment">添加</el-button>
      </template>
    </el-dialog>

    <!-- 映射字典对话框 -->
    <el-dialog v-model="mappingDialog.visible" title="映射字典（原值 → 编码值）" width="460px" append-to-body>
      <el-table :data="mappingDialog.rows" border size="small">
        <el-table-column label="业务原值">
          <template #default="scope"><el-input v-model="scope.row.key" size="small" /></template>
        </el-table-column>
        <el-table-column label="编码值">
          <template #default="scope"><el-input v-model="scope.row.value" size="small" /></template>
        </el-table-column>
        <el-table-column width="60" align="center">
          <template #default="scope">
            <el-button link type="danger" icon="Delete" @click="mappingDialog.rows.splice(scope.$index, 1)" />
          </template>
        </el-table-column>
      </el-table>
      <el-button link type="primary" icon="Plus" class="mt8" @click="mappingDialog.rows.push({ key: '', value: '' })">添加映射</el-button>
      <template #footer>
        <el-button @click="mappingDialog.visible = false">取消</el-button>
        <el-button type="primary" @click="applyMapping">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts" name="NumberRuleDesigner">
import { addRule, getDateFormats, getResetTypes, getRule, getSegmentTypes, getSequenceScopes,
         listBusinessTypes, listFields, previewNumber, publishRule, updateRule, validateRule } from '@/api/system/number/number'
import type { NumberCondition, NumberConditionConfig, NumberOption, NumberFieldOption,
              NumberRule, NumberRuleSegment } from '@/types'
import { RULE_STATUS } from '@/types'
import useUserStore from '@/store/modules/user'

/** 列表页实际访问路径（设计器不走菜单，见 router/index.ts dynamicRoutes） */
const LIST_PATH = '/system/number-rule'

const route = useRoute()
const router = useRouter()
const { proxy } = getCurrentInstance()
const userStore = useUserStore()

/** 与后端 isAdminOperator 同口径：超级管理员 userId=1 或 admin 角色可直接修订已发布/停用版本 */
const isAdmin = computed(() => String(userStore.id) === '1' || userStore.roles.includes('admin'))

const separators = ['-', '_', '.', '/']
const fieldSegmentTypes = ['COMPANY', 'SITE', 'DEPARTMENT', 'CATEGORY', 'FIELD', 'MAPPING']

const ruleId = ref<string>(route.query.id ? String(route.query.id) : '')
const isEdit = computed(() => !!rule.id)

const rule = reactive<NumberRule>(defaultRule())
const segments = ref<NumberRuleSegment[]>([])
type ConditionRow = NumberCondition & { _key: string }
const conditions = ref<ConditionRow[]>([])
let conditionKeySeq = 0

function nextConditionKey(): string {
  conditionKeySeq += 1
  return `cond-${conditionKeySeq}`
}
const scopeFields = ref<string[]>([])

const segmentTypes = ref<NumberOption[]>([])
const dateFormats = ref<NumberOption[]>([])
const resetTypes = ref<NumberOption[]>([])
const sequenceScopes = ref<NumberOption[]>([])
const businessOptions = ref<NumberOption[]>([])
const fieldOptions = ref<NumberFieldOption[]>([])

const previewCode = ref<string>('')
const previewError = ref<string>('')
const previewPieces = ref<Array<{ key: string; value: string; type: string }>>([])
const contextValues = reactive<Record<string, string>>({})

const segmentDialog = reactive<{ visible: boolean; type: string }>({ visible: false, type: 'FIXED' })
const mappingDialog = reactive<{ visible: boolean; rows: Array<{ key: string; value: string }>; target: NumberRuleSegment | null }>({
  visible: false,
  rows: [],
  target: null
})

const hasSequence = computed(() => segments.value.some((s: NumberRuleSegment) => s.segmentType === 'SEQUENCE'))
const conditionFields = computed(() => fieldOptions.value.filter((f: NumberFieldOption) => f.conditionField !== false))
const scopeFieldOptions = computed(() => fieldOptions.value.filter((f: NumberFieldOption) => f.scopeField !== false))
const previewContextFields = computed(() => fieldOptions.value.slice(0, 6))
const statusLabel = computed(() => ({ 0: '草稿', 1: '启用', 2: '停用' } as Record<number, string>)[rule.status ?? -1] || '-')
const statusTagType = computed(() => (rule.status === 1 ? 'success' : rule.status === 2 ? 'info' : 'warning'))
/** 已发布/停用版本：默认冻结，仅管理员可原地修订（保存后状态不变、立即生效） */
const isLockedVersion = computed(() => rule.status === RULE_STATUS.ENABLED || rule.status === RULE_STATUS.DISABLED)

function defaultRule(): NumberRule {
  return {
    ruleCode: '',
    ruleName: '',
    businessType: '',
    priority: 100,
    resetType: 'MONTHLY',
    sequenceScope: 'GLOBAL',
    sequenceStart: 1,
    sequenceStep: 1,
    sequenceLength: 4,
    sequenceMax: null,
    overflowPolicy: 'ERROR',
    effectiveTime: null,
    expireTime: null
  }
}

// ---------------- 加载 ----------------
function loadRule() {
  if (!ruleId.value) return
  getRule(ruleId.value).then(response => {
    if (!response.data) {
      proxy.$modal.msgError('规则不存在或已删除')
      router.push({ path: LIST_PATH })
      return
    }
    Object.assign(rule, response.data)
    // segments 由后端平铺在响应顶层，不在 data 内
    segments.value = response.segments || []
    conditions.value = parseConditions(rule.conditionConfig)
    scopeFields.value = parseScopeFields(rule.scopeFields)
    loadFields(rule.businessType).then(() => {
      segments.value.forEach(fillDefaultField)
      schedulePreview()
    })
  })
}

function loadFields(businessType?: string) {
  return listFields(businessType).then(response => {
    fieldOptions.value = response.data || []
  })
}

function onBusinessTypeChange(value: string) {
  loadFields(value)
  schedulePreview()
}

function parseConditions(json?: string | null): ConditionRow[] {
  if (!json) return []
  try {
    const config = JSON.parse(json) as NumberConditionConfig
    return (config.conditions || []).map(c => ({
      ...c,
      _key: nextConditionKey(),
      value: Array.isArray(c.value) ? (c.value as unknown as string[]).join(',') : (c.value ?? '')
    }))
  } catch {
    return []
  }
}

function buildConditionJson(): string | null {
  const list = conditions.value
    .filter((c: NumberCondition) => c.field)
    .map((c: NumberCondition) => {
      const item: Omit<NumberCondition, 'value'> & { value?: string | string[] } = { field: c.field, operator: c.operator }
      if (c.operator === 'IN' || c.operator === 'NOT_IN') {
        item.value = String(c.value || '').split(',').map(v => v.trim()).filter(Boolean)
      } else if (c.operator !== 'IS_NULL' && c.operator !== 'NOT_NULL') {
        item.value = c.value
      }
      return item
    })
  return list.length ? JSON.stringify({ operator: 'AND', conditions: list }) : null
}

function parseScopeFields(json?: string | null): string[] {
  if (!json) return []
  try {
    return JSON.parse(json).fields || []
  } catch {
    return []
  }
}

function buildScopeFieldsJson(): string | null {
  return rule.sequenceScope === 'CUSTOM' && scopeFields.value.length
    ? JSON.stringify({ fields: scopeFields.value })
    : null
}

// ---------------- 片段编辑 ----------------
function addSegment() {
  const type = segmentDialog.type
  if (type === 'SEQUENCE' && hasSequence.value) {
    proxy.$modal.msgWarning('每条规则只允许一个流水号片段')
    return
  }
  const segment: NumberRuleSegment = {
    segmentCode: nextSegmentCode(type),
    segmentName: labelOf(segmentTypes.value, type),
    segmentType: type,
    segmentValue: defaultSegmentValue(type),
    formatPattern: type === 'DATE' ? 'yyyyMMdd' : null,
    sourceField: null,
    segmentOrder: segments.value.length + 1,
    enabled: 1
  }
  segments.value.push(segment)
  fillDefaultField(segment)
  segmentDialog.visible = false
  renumber()
}

/** 片段标识在规则内唯一：删除片段后按长度编号会撞号，这里循环避让 */
function nextSegmentCode(type: string) {
  const used = new Set(segments.value.map((s: NumberRuleSegment) => s.segmentCode))
  let seq = segments.value.length + 1
  while (used.has(`S${seq}_${type}`)) {
    seq++
  }
  return `S${seq}_${type}`
}

function defaultSegmentValue(type: string) {
  if (type === 'FIXED') return ''
  if (type === 'SEPARATOR') return '-'
  return null
}

function fillDefaultField(segment: NumberRuleSegment) {
  if (fieldSegmentTypes.includes(segment.segmentType || '') && !segment.sourceField && fieldOptions.value.length) {
    segment.sourceField = fieldOptions.value[0].field
  }
}

function removeSegment(index: number) {
  segments.value.splice(index, 1)
  renumber()
}

function moveSegment(index: number, offset: number) {
  const target = index + offset
  if (target < 0 || target >= segments.value.length) return
  const list = segments.value
  ;[list[index], list[target]] = [list[target], list[index]]
  renumber()
}

function renumber() {
  segments.value.forEach((s: NumberRuleSegment, idx: number) => { s.segmentOrder = idx + 1 })
}

function openMapping(segment: NumberRuleSegment) {
  let rows: Array<{ key: string; value: string }> = []
  try {
    const map = segment.mappingConfig ? JSON.parse(segment.mappingConfig) : {}
    rows = Object.entries(map).map(([key, value]) => ({ key, value: String(value) }))
  } catch {
    rows = []
  }
  if (!rows.length) rows = [{ key: '', value: '' }]
  mappingDialog.rows = rows
  mappingDialog.target = segment
  mappingDialog.visible = true
}

function applyMapping() {
  const map: Record<string, string> = {}
  mappingDialog.rows.forEach((row: { key: string; value: string }) => {
    if (row.key) map[row.key] = row.value
  })
  if (mappingDialog.target) {
    mappingDialog.target.mappingConfig = Object.keys(map).length ? JSON.stringify(map) : null
  }
  mappingDialog.visible = false
}

function addCondition() {
  conditions.value.push({ _key: nextConditionKey(), field: '', operator: 'EQ', value: '' })
}

// ---------------- 预览 ----------------
let previewTimer: ReturnType<typeof setTimeout> | null = null

function schedulePreview() {
  if (previewTimer) clearTimeout(previewTimer)
  previewTimer = setTimeout(doPreview, 500)
}

function doPreview() {
  // 没有任何片段时不请求：后端会抛「预览规则没有编码片段」
  if (!segments.value.length) return
  const context: Record<string, unknown> = {}
  Object.keys(contextValues).forEach(key => {
    if (contextValues[key] !== '' && contextValues[key] !== undefined) context[key] = contextValues[key]
  })
  const payloadSegments = prepareSegments()
  previewNumber({ rule: buildRulePayload(), segments: payloadSegments, context })
    .then(response => {
      previewCode.value = response.msg
      previewError.value = ''
      previewPieces.value = splitPieces(payloadSegments)
    })
    .catch((err: any) => {
      previewError.value = err?.response?.data?.msg || err?.message || '预览失败'
    })
}

/** 按顺序把片段拆成展示块（近似可视化；精确拆解以服务端渲染器为准） */
function splitPieces(payloadSegments: NumberRuleSegment[]) {
  return payloadSegments
    .filter(s => s.enabled !== 0)
    .map((s, index) => ({
      key: String(s.segmentCode || s.id || index),
      value: s.segmentType === 'SEQUENCE'
        ? `#${s.segmentOrder}`
        : (s.segmentValue || s.formatPattern || s.sourceField || s.segmentType || ''),
      type: s.segmentType === 'SEQUENCE' ? 'danger' : 'info'
    }))
}

// ---------------- 保存 / 校验 / 发布 ----------------
function buildRulePayload(): NumberRule {
  return {
    ...rule,
    conditionConfig: buildConditionJson(),
    scopeFields: buildScopeFieldsJson()
  }
}

function prepareSegments(): NumberRuleSegment[] {
  return segments.value.map((s: NumberRuleSegment, idx: number) => ({ ...s, segmentOrder: idx + 1, enabled: s.enabled === 0 ? 0 : 1 }))
}

function handleValidate() {
  validateRule({ rule: buildRulePayload(), segments: prepareSegments() }).then(response => {
    proxy.$modal.msgSuccess(response.msg || '校验通过')
  })
}

function handleSave() {
  const save = () => {
    const payload = { rule: buildRulePayload(), segments: prepareSegments() }
    const action = rule.id ? updateRule(payload) : addRule(payload)
    action.then(() => {
      if (rule.id) {
        // 已发布/停用版本保存后状态不变，改动立即参与取号
        proxy.$modal.msgSuccess(isLockedVersion.value ? '修改已保存，立即生效' : '保存草稿成功')
        loadRule()
      } else {
        // 新增接口返回受影响行数、不返回新 id：回列表重新进入，避免再次保存时新增下一版本草稿
        proxy.$modal.msgSuccess('保存草稿成功，请在列表中进入编辑')
        router.push({ path: LIST_PATH })
      }
    })
  }
  if (isLockedVersion.value) {
    proxy.$modal.confirm('该版本已发布/停用，保存将直接覆盖原版本配置并立即影响后续取号（已生成单号不受影响）。是否继续？')
      .then(save).catch(() => {})
    return
  }
  save()
}

function handlePublish() {
  if (!rule.id) {
    proxy.$modal.msgWarning('请先保存草稿再发布')
    return
  }
  proxy.$modal.confirm('发布后该版本立即生效，同规则旧版本自动停用；发布后仅管理员可直接修订。是否继续？').then(() => publishRule(rule.id!))
    .then(() => {
      proxy.$modal.msgSuccess('发布成功')
      router.push({ path: LIST_PATH })
    }).catch(() => {})
}

function goBack() {
  router.push({ path: LIST_PATH })
}

/** 目录枚举在 api 层已归一化为 {value,label}；未识别的值原样显示 */
function labelOf(options: NumberOption[], value?: string | number): string {
  const hit = options.find(item => String(item.value) === String(value))
  return hit ? hit.label : String(value ?? '')
}

function segmentTagType(type?: string) {
  if (type === 'SEQUENCE') return 'danger'
  if (type === 'DATE') return 'warning'
  return 'info'
}

watch(segments, schedulePreview, { deep: true })
watch([() => rule.resetType, () => rule.sequenceScope, () => rule.sequenceLength, () => rule.sequenceStart], schedulePreview)

onMounted(() => {
  getSegmentTypes().then(response => { segmentTypes.value = response.data || [] })
  getDateFormats().then(response => { dateFormats.value = response.data || [] })
  getResetTypes().then(response => { resetTypes.value = response.data || [] })
  getSequenceScopes().then(response => { sequenceScopes.value = response.data || [] })
  listBusinessTypes().then(response => { businessOptions.value = response.data || [] })
  if (ruleId.value) {
    loadRule()
  } else {
    // 新增时也要先加载字段目录（无条件公共字段），否则片段来源字段/条件字段下拉为空
    loadFields()
  }
})
</script>

<style scoped>
.designer-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
.designer-header .title { font-size: 15px; font-weight: 600; margin: 0 10px; }
.section-card { margin-bottom: 10px; }
.section-title { font-weight: 600; font-size: 13px; }
.card-header-row { display: flex; justify-content: space-between; align-items: center; }
.compact-form :deep(.el-form-item) { margin-bottom: 10px; }
.condition-row { margin-bottom: 8px; }
.field-tip { color: var(--el-text-color-secondary); font-size: 12px; line-height: 1.4; margin-top: 2px; }
.param-group { display: flex; align-items: center; gap: 8px; }
.preview-card { position: sticky; top: 10px; }
.preview-result { text-align: center; padding: 14px 6px; background: var(--el-fill-color-lighter); }
.preview-code { font-family: var(--el-font-family-mono, monospace); font-size: 22px; font-weight: 700; letter-spacing: 1.5px; word-break: break-all; }
.segment-pieces { display: flex; flex-wrap: wrap; gap: 6px; }
.piece-tag { max-width: 100%; }
.mt8 { margin-top: 8px; }
.alert-bar { margin-bottom: 10px; }
</style>
