<script setup lang="ts" name="EamInspectionExecuteDrawer">
/**
 * 执行点检抽屉（EAM 设备版）
 *
 * - 设备远程搜索（listEquipment），选中后按资产大类映射业务类型筛选启用模板
 * - 模板项引用检查项库：展示名称/检查方式/标准范围，模板级覆盖值优先
 * - 实测值超出库/模板上下限自动判异常；异常项必填描述；提交后异常自动报修
 */
import { ElMessageBox } from 'element-plus'
import useUserStore from '@/store/modules/user'
import type {
  InspectionRecord,
  InspectionRecordDetail,
  InspectionRecordForm,
  InspectionTemplate,
  InspectionTemplateItem,
} from '@/types/api/gad/eam/inspection/inspection'
import { addRecord, getTemplate, listTemplate } from '@/api/gad/eam/inspection/inspection'
import { getEquipment, listEquipment } from '@/api/gad/eam/equipment/equipment'
import type { Equipment } from '@/types/api/gad/eam/equipment/equipment'

interface ExecRow extends InspectionTemplateItem {
  actualValue?: string
  result?: 'OK' | 'NG'
  abnormalDescription?: string
}

const emit = defineEmits<{ success: [] }>()

const { proxy } = getCurrentInstance() as any
const userStore = useUserStore()

const visible = ref(false)
const submitting = ref(false)
const loading = ref(false)
const equipLoading = ref(false)
const templateLoading = ref(false)
const equipOptions = ref<Equipment[]>([])
const templates = ref<InspectionTemplate[]>([])
const execRows = ref<ExecRow[]>([])

const form = reactive({
  equipId: undefined as string | undefined,
  templateId: undefined as string | undefined,
  inspectionDate: undefined as string | undefined,
})

function resetState() {
  Object.assign(form, { equipId: undefined, templateId: undefined, inspectionDate: undefined })
  equipOptions.value = []
  templates.value = []
  execRows.value = []
}

function open() {
  resetState()
  visible.value = true
}

watch(visible, (value: boolean) => {
  if (!value) resetState()
})

/** 资产大类 → 点检业务类型（与后端 mapBusinessType 同口径，仅用于模板筛选展示） */
function mapBusinessType(assetCategory?: string): string {
  if (assetCategory === 'COMPUTER') return 'COMPUTER'
  if (assetCategory === 'SERVER') return 'SERVER'
  if (assetCategory === 'CAMERA') return 'SURVEILLANCE'
  return 'EQUIPMENT'
}

function searchEquips(keyword?: string) {
  equipLoading.value = true
  listEquipment({ pageNum: 1, pageSize: 50, equipCode: keyword || undefined })
    .then((res) => {
      equipOptions.value = res.rows || []
    })
    .finally(() => {
      equipLoading.value = false
    })
}

async function onEquipChange(equipId?: string) {
  form.templateId = undefined
  templates.value = []
  execRows.value = []
  if (!equipId) return
  templateLoading.value = true
  try {
    const detail = await getEquipment(equipId)
    const mappedType = mapBusinessType(detail.data?.asset?.assetCategory)
    const res = await listTemplate({ pageNum: 1, pageSize: 200, businessType: mappedType, status: '0' })
    templates.value = res.rows || []
    if (!templates.value.length) {
      proxy?.$modal.msgWarning(`当前设备对应业务类型（${mappedType}）暂无启用模板，请先在模板页维护`)
    }
  } finally {
    templateLoading.value = false
  }
}

async function onTemplateChange(templateId?: string) {
  execRows.value = []
  if (!templateId) return
  loading.value = true
  try {
    const res = await getTemplate(templateId)
    const items = res.data?.items || []
    execRows.value = items
      .slice()
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
      .map((item) => ({ ...item, actualValue: '', result: undefined, abnormalDescription: '' }))
  } finally {
    loading.value = false
  }
}

const effStandard = (row: ExecRow) => row.standardValue || row.itemStandardValue || ''
const effMin = (row: ExecRow) => row.minValue ?? row.itemMinValue
const effMax = (row: ExecRow) => row.maxValue ?? row.itemMaxValue
const unitOf = (row: ExecRow) => row.unit || ''
const itemCodeOf = (row: ExecRow) => row.itemCode || ''

function rangeText(row: ExecRow): string {
  const min = effMin(row)
  const max = effMax(row)
  if (min == null && max == null) return '-'
  return `${min ?? '-'} ~ ${max ?? '-'} ${unitOf(row)}`.trim()
}

function numericActual(row: ExecRow): number | undefined {
  if (row.actualValue == null || row.actualValue === '') return undefined
  const value = Number(row.actualValue)
  return Number.isFinite(value) ? value : undefined
}

function isOutOfRange(row: ExecRow): boolean {
  const value = numericActual(row)
  if (value == null) return false
  const min = effMin(row)
  const max = effMax(row)
  return (min != null && value < min) || (max != null && value > max)
}

function rowAbnormal(row: ExecRow): boolean {
  return isOutOfRange(row) || row.result === 'NG'
}

const hasAbnormal = computed(() => execRows.value.some(rowAbnormal))

function validateRows(): string | undefined {
  for (let i = 0; i < execRows.value.length; i++) {
    const row = execRows.value[i]
    const label = `第 ${i + 1} 项「${row.itemName || itemCodeOf(row) || ''}」`
    if (!row.itemName || !row.checkMethod) {
      return `${label}缺少检查项库数据（名称/检查方式），请先在模板页重新选择该检查项`
    }
    if ((effMin(row) != null || effMax(row) != null) && !row.actualValue) {
      return `${label}配置了数值上下限，需填写实测值`
    }
    if (!rowAbnormal(row) && !row.result) {
      return `${label}请选择结论`
    }
    if (rowAbnormal(row) && !row.abnormalDescription?.trim()) {
      return `${label}为异常项，请填写异常描述`
    }
  }
  return undefined
}

function submitForm() {
  if (!form.equipId) {
    proxy?.$modal.msgWarning('请选择设备')
    return
  }
  if (!form.templateId) {
    proxy?.$modal.msgWarning('请选择点检模板')
    return
  }
  const template = templates.value.find((item: InspectionTemplate) => item.id === form.templateId)
  if (!template) {
    proxy?.$modal.msgWarning('点检模板不存在，请重新选择')
    return
  }
  if (!execRows.value.length) {
    proxy?.$modal.msgWarning('该模板未配置检查项，无法执行点检')
    return
  }
  const invalid = validateRows()
  if (invalid) {
    proxy?.$modal.msgWarning(invalid)
    return
  }

  const details: InspectionRecordDetail[] = execRows.value.map((row: ExecRow) => {
    const abnormal = rowAbnormal(row)
    return {
      itemId: row.itemId,
      itemCode: itemCodeOf(row) || undefined,
      itemName: row.itemName,
      checkMethod: row.checkMethod,
      standardValue: effStandard(row) || undefined,
      actualValue: row.actualValue || undefined,
      // 明细落库口径对齐 DDL：PASS-正常 / ABNORMAL-异常
      result: abnormal ? 'ABNORMAL' : 'PASS',
      abnormalDescription: abnormal ? row.abnormalDescription?.trim() : undefined,
    }
  })
  const abnormalCount = details.filter((detail) => detail.result === 'ABNORMAL').length
  const record: InspectionRecord = {
    templateId: form.templateId,
    templateVersion: template.templateVersion ?? 1,
    inspectorId: String(userStore.id),
    inspectionStatus: 'SUBMITTED',
    inspectionResult: abnormalCount > 0 ? 'ABNORMAL' : 'PASS',
    abnormalCount,
    inspectionDate: form.inspectionDate || undefined,
  }
  const payload: InspectionRecordForm = { equipId: form.equipId, record, details }

  submitting.value = true
  addRecord(payload)
    .then(() => {
      emit('success')
      visible.value = false
      if (abnormalCount > 0) {
        ElMessageBox.alert(
          '点检已提交。存在异常项，系统已自动触发维修工单（若该资产已有在途维修单则不重复生成）。',
          '提交成功',
          { type: 'warning' },
        )
      } else {
        proxy?.$modal.msgSuccess('点检提交成功')
      }
    })
    .finally(() => {
      submitting.value = false
    })
}

defineExpose({ open })
</script>

<template>
  <el-drawer v-model="visible" title="执行点检" size="920px" append-to-body destroy-on-close>
    <el-form :model="form" label-width="90px">
      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item label="设备" required>
            <el-select
              v-model="form.equipId"
              filterable
              remote
              :remote-method="searchEquips"
              :loading="equipLoading"
              clearable
              placeholder="按设备编码搜索"
              style="width: 100%"
              @change="onEquipChange"
            >
              <el-option
                v-for="item in equipOptions"
                :key="item.id!"
                :label="`${item.equipCode} - ${item.assetName} - ${item.workshop || ''}`"
                :value="item.id!"
              />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="点检模板" required>
            <el-select
              v-model="form.templateId"
              :disabled="!form.equipId"
              :loading="templateLoading"
              filterable
              clearable
              placeholder="按设备业务类型筛选启用模板"
              style="width: 100%"
              @change="onTemplateChange"
            >
              <el-option
                v-for="item in templates"
                :key="item.id!"
                :label="`${item.templateCode} ${item.templateName} (v${item.templateVersion ?? 1})`"
                :value="item.id!"
              />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="点检时间">
            <el-date-picker
              v-model="form.inspectionDate"
              type="datetime"
              format="YYYY-MM-DD HH:mm:ss"
              value-format="YYYY-MM-DD HH:mm:ss"
              placeholder="留空取服务端当前时间"
              style="width: 100%"
            />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="总判定预览">
            <el-tag :type="hasAbnormal ? 'danger' : 'success'" size="small">{{ hasAbnormal ? '异常' : '正常' }}</el-tag>
            <span class="judge-tip">以实际提交明细为准</span>
          </el-form-item>
        </el-col>
      </el-row>

      <el-divider content-position="left">检查项</el-divider>
      <el-table :data="execRows" v-loading="loading" border size="small">
        <el-table-column label="检查项" min-width="150" show-overflow-tooltip>
          <template #default="scope">
            <div>{{ scope.row.itemName || '-' }}</div>
            <div class="item-code">{{ scope.row.itemCode || '' }}</div>
          </template>
        </el-table-column>
        <el-table-column label="检查方式" prop="checkMethod" width="100" align="center" />
        <el-table-column label="标准值" prop="standardValue" width="110" show-overflow-tooltip>
          <template #default="scope">{{ scope.row.standardValue || scope.row.itemStandardValue || '-' }}</template>
        </el-table-column>
        <el-table-column label="数值范围" width="130" align="center">
          <template #default="scope">{{ rangeText(scope.row) }}</template>
        </el-table-column>
        <el-table-column label="实测值" width="140">
          <template #default="scope">
            <el-input v-model="scope.row.actualValue" placeholder="实测值/现象" maxlength="255" :class="{ 'is-out-of-range': isOutOfRange(scope.row) }" />
            <div v-if="isOutOfRange(scope.row)" class="out-of-range-tip">超出标准范围，将判为异常</div>
          </template>
        </el-table-column>
        <el-table-column label="结论" width="130" align="center">
          <template #default="scope">
            <el-radio-group
              :model-value="isOutOfRange(scope.row) ? 'NG' : scope.row.result"
              :disabled="isOutOfRange(scope.row)"
              @update:model-value="(value: string) => (scope.row.result = value as 'OK' | 'NG')"
            >
              <el-radio value="OK">正常</el-radio>
              <el-radio value="NG">异常</el-radio>
            </el-radio-group>
          </template>
        </el-table-column>
        <el-table-column label="判定" width="70" align="center">
          <template #default="scope">
            <el-tag :type="rowAbnormal(scope.row) ? 'danger' : 'success'" size="small">{{ rowAbnormal(scope.row) ? '异常' : '正常' }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="异常描述" min-width="160">
          <template #default="scope">
            <el-input
              v-if="rowAbnormal(scope.row)"
              v-model="scope.row.abnormalDescription"
              type="textarea"
              :rows="1"
              maxlength="500"
              placeholder="异常项必填"
            />
            <span v-else class="muted">-</span>
          </template>
        </el-table-column>
      </el-table>

      <el-alert
        v-if="hasAbnormal"
        type="warning"
        :closable="false"
        show-icon
        title="存在异常项：提交后将自动生成维修工单（若该资产已有在途维修单则不重复生成）。"
        style="margin-top: 12px"
      />
    </el-form>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="submitForm">提交点检</el-button>
    </template>
  </el-drawer>
</template>

<style scoped>
.judge-tip {
  margin-left: 8px;
  color: #909399;
  font-size: 12px;
}
.muted {
  color: #c0c4cc;
}
.item-code {
  font-size: 12px;
  color: #909399;
}
.out-of-range-tip {
  margin-top: 2px;
  color: #f56c6c;
  font-size: 12px;
}
:deep(.is-out-of-range .el-input__wrapper) {
  box-shadow: 0 0 0 1px #f56c6c inset;
}
</style>
