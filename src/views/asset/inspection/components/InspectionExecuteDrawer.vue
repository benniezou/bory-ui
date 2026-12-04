<script setup lang="ts" name="AssetInspectionExecuteDrawer">
/**
 * 执行点检抽屉
 *
 * - 选资产后按大类加载启用模板，选模板带出检查项
 * - NUMERIC 必填实测值，越界时服务端强制异常（前端红字预提示）；BOOLEAN 必选结论
 * - 异常项必填描述；提交后回查记录，异常会提示已自动生成维修工单
 */
import { ElMessage, ElMessageBox } from 'element-plus'
import type { AssetInfo } from '@/types/api/asset/info'
import type {
  AssetInspectionExecuteForm,
  AssetInspectionItemResult,
  AssetInspectionTemplate,
} from '@/types/api/asset/inspection'
import { addRecord, getRecord, getTemplate, listTemplate } from '@/api/asset/inspection'
import { listAssetOptions } from '@/api/asset/info'

interface ExecRow extends AssetInspectionItemResult {
  itemName?: string
  checkMethod?: string
  valueType?: string
  unit?: string
  lowerLimit?: number
  upperLimit?: number
}

const emit = defineEmits<{ success: [] }>()

const { proxy } = getCurrentInstance()
const { erp_asset_value_type } = useDict('erp_asset_value_type')

const visible = ref(false)
const submitting = ref(false)
const loading = ref(false)
const assetLoading = ref(false)
const assetOptions = ref<AssetInfo[]>([])
const templates = ref<AssetInspectionTemplate[]>([])
const execRows = ref<ExecRow[]>([])

const form = reactive({
  assetId: undefined as string | undefined,
  templateId: undefined as string | undefined,
  inspectTime: undefined as string | undefined,
})

const selectedAsset = computed(() => assetOptions.value.find((item: AssetInfo) => item.id === form.assetId))

function resetForm() {
  Object.assign(form, { assetId: undefined, templateId: undefined, inspectTime: undefined })
  templates.value = []
  execRows.value = []
}

function open() {
  visible.value = true
  resetForm()
  searchAssets('')
}

/** 资产下拉服务端只回 50 条，必须走远程搜索，否则编号靠后的资产无法选中 */
function searchAssets(keyword: string) {
  assetLoading.value = true
  listAssetOptions(keyword?.trim() || undefined)
    .then((res) => {
      assetOptions.value = res.data || []
    })
    .finally(() => {
      assetLoading.value = false
    })
}

function onAssetChange() {
  form.templateId = undefined
  execRows.value = []
  templates.value = []
  const category = selectedAsset.value?.assetCategory
  if (!category) return
  listTemplate({ pageNum: 1, pageSize: 100, status: '0', assetCategory: category }).then((res) => {
    templates.value = res.rows || []
  })
}

function onTemplateChange() {
  execRows.value = []
  if (!form.templateId) return
  loading.value = true
  getTemplate(form.templateId)
    .then((res) => {
      const items = res.data?.items || []
      execRows.value = items.map((item) => ({
        templateItemId: item.id,
        itemName: item.itemName,
        checkMethod: item.checkMethod,
        valueType: item.valueType,
        unit: item.unit,
        lowerLimit: item.lowerLimit,
        upperLimit: item.upperLimit,
        measuredVal: undefined,
        checkResult: item.valueType === 'BOOLEAN' ? undefined : 'NORMAL',
        abnormalDesc: '',
      }))
    })
    .finally(() => {
      loading.value = false
    })
}

function dictLabel(valueType?: string): string {
  return erp_asset_value_type.value?.find((item: any) => item.value === valueType)?.label || valueType || '-'
}

function isOutOfRange(row: ExecRow): boolean {
  if (row.valueType !== 'NUMERIC') return false
  if (row.measuredVal === null || row.measuredVal === undefined) return false
  const value = Number(row.measuredVal)
  if (row.lowerLimit != null && value < Number(row.lowerLimit)) return true
  if (row.upperLimit != null && value > Number(row.upperLimit)) return true
  return false
}

function rowAbnormal(row: ExecRow): boolean {
  return row.checkResult === 'ABNORMAL' || isOutOfRange(row)
}

const hasAbnormal = computed(() => execRows.value.some((row: ExecRow) => rowAbnormal(row)))

function rangeText(row: ExecRow): string {
  if (row.valueType !== 'NUMERIC') return '-'
  const unit = row.unit || ''
  if (row.lowerLimit == null && row.upperLimit == null) return `数值（${unit || '无范围'}）`
  return `${row.lowerLimit ?? '-∞'} ~ ${row.upperLimit ?? '+∞'} ${unit}`
}

function validateRows(): boolean {
  if (!form.assetId) {
    ElMessage.warning('请选择资产')
    return false
  }
  if (!form.templateId) {
    ElMessage.warning('请选择点检模板')
    return false
  }
  if (execRows.value.length === 0) {
    ElMessage.warning('点检模板未配置检查项')
    return false
  }
  for (const row of execRows.value) {
    if (row.valueType === 'NUMERIC' && (row.measuredVal === null || row.measuredVal === undefined)) {
      ElMessage.warning(`请填写「${row.itemName}」的实测值`)
      return false
    }
    if (row.valueType === 'BOOLEAN' && !row.checkResult) {
      ElMessage.warning(`请选择「${row.itemName}」的检查结论`)
      return false
    }
    if (rowAbnormal(row) && !row.abnormalDesc?.trim()) {
      ElMessage.warning(`请填写「${row.itemName}」的异常描述`)
      return false
    }
  }
  return true
}

function submitForm() {
  if (!validateRows()) return
  submitting.value = true
  const payload: AssetInspectionExecuteForm = {
    assetId: form.assetId,
    templateId: form.templateId,
    inspectTime: form.inspectTime || undefined,
    items: execRows.value.map((row: ExecRow) => ({
      templateItemId: row.templateItemId,
      measuredVal: row.valueType === 'NUMERIC' ? row.measuredVal : undefined,
      checkResult: row.valueType === 'BOOLEAN' ? row.checkResult : row.checkResult === 'ABNORMAL' ? 'ABNORMAL' : undefined,
      // 越界项即使未选 ABNORMAL，也属于异常，手填的异常描述不能被丢弃
      abnormalDesc: rowAbnormal(row) ? row.abnormalDesc?.trim() || undefined : undefined,
    })),
  }
  addRecord(payload)
    .then((res) => {
      const recordId = res.data
      visible.value = false
      emit('success')
      if (!recordId) return
      getRecord(recordId).then((detailRes) => {
        const record = detailRes.data?.record
        if (record?.overallResult === 'ABNORMAL') {
          ElMessageBox.alert(
            record.triggeredRepairId
              ? '本次点检存在异常项，系统已自动生成维修工单。'
              : '本次点检存在异常项，请及时处理。',
            '点检结果：异常',
            { type: 'warning', confirmButtonText: '知道了' },
          ).catch(() => {})
        } else {
          proxy?.$modal.msgSuccess('点检完成，全部正常')
        }
      })
    })
    .finally(() => {
      submitting.value = false
    })
}

defineExpose({ open })
</script>

<template>
  <el-drawer v-model="visible" title="执行点检" size="860px" destroy-on-close>
    <el-form :model="form" label-width="90px">
      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item label="资产" required>
            <el-select
              v-model="form.assetId"
              filterable
              remote
              :remote-method="searchAssets"
              :loading="assetLoading"
              clearable
              placeholder="按编号/名称搜索资产"
              style="width: 100%"
              @change="onAssetChange"
            >
              <el-option
                v-for="item in assetOptions"
                :key="item.id"
                :label="`${item.assetCode} ${item.assetName}`"
                :value="item.id!"
              />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="点检模板" required>
            <el-select
              v-model="form.templateId"
              :disabled="!form.assetId"
              filterable
              clearable
              placeholder="按资产大类筛选启用模板"
              style="width: 100%"
              @change="onTemplateChange"
            >
              <el-option
                v-for="item in templates"
                :key="item.id"
                :label="`${item.templateCode} ${item.templateName}`"
                :value="item.id!"
              />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="点检时间">
            <el-date-picker
              v-model="form.inspectTime"
              type="datetime"
              format="YYYY-MM-DD HH:mm"
              value-format="YYYY-MM-DDTHH:mm:ss"
              placeholder="留空取当前时间"
              style="width: 100%"
            />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="总判定预览">
            <el-tag :type="hasAbnormal ? 'danger' : 'success'" size="small">
              {{ hasAbnormal ? '存在异常' : '待填写' }}
            </el-tag>
            <span class="judge-tip">以服务端判定为准</span>
          </el-form-item>
        </el-col>
      </el-row>

      <el-divider content-position="left">检查项</el-divider>
      <el-table :data="execRows" v-loading="loading" border size="small">
        <el-table-column label="检查项" prop="itemName" min-width="150" show-overflow-tooltip />
        <el-table-column label="点检方法" prop="checkMethod" min-width="130" show-overflow-tooltip />
        <el-table-column label="值类型" width="100" align="center">
          <template #default="scope">
            <el-tag size="small" type="info">{{ dictLabel(scope.row.valueType) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="标准范围" width="150" align="center">
          <template #default="scope">{{ rangeText(scope.row) }}</template>
        </el-table-column>
        <el-table-column label="实测值 / 结论" width="230">
          <template #default="scope">
            <template v-if="scope.row.valueType === 'NUMERIC'">
              <el-input-number
                v-model="scope.row.measuredVal"
                :precision="2"
                :controls="false"
                placeholder="实测值"
                style="width: 100%"
                :class="{ 'is-out-of-range': isOutOfRange(scope.row) }"
              />
              <div v-if="isOutOfRange(scope.row)" class="out-of-range-tip">超出标准范围，提交后判定为异常</div>
            </template>
            <el-radio-group v-else v-model="scope.row.checkResult">
              <el-radio value="NORMAL">正常</el-radio>
              <el-radio value="ABNORMAL">异常</el-radio>
            </el-radio-group>
          </template>
        </el-table-column>
        <el-table-column label="结论" width="90" align="center">
          <template #default="scope">
            <el-tag :type="rowAbnormal(scope.row) ? 'danger' : 'success'" size="small">
              {{ rowAbnormal(scope.row) ? '异常' : '正常' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="异常描述" min-width="180">
          <template #default="scope">
            <el-input
              v-if="rowAbnormal(scope.row)"
              v-model="scope.row.abnormalDesc"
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
        title="存在异常项：提交后将自动生成维修工单，资产状态置为「维修中」。"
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
.out-of-range-tip {
  margin-top: 2px;
  color: #f56c6c;
  font-size: 12px;
}
</style>
