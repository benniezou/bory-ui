<script setup lang="ts" name="ProdInspPlanFormDialog">
/**
 * 巡检计划新建 / 修改弹窗
 *
 * - 计划号由编码中心发号，保存后展示；修改不允许改编号
 * - 巡检对象二选一：生产工单 / 物料；只提交 targetId，targetCode/名称等快照由服务端按主档回填
 * - 检验方案必选：服务端校验方案已发布且有检验项目
 * - 时间规则三选一：固定间隔 / 每日固定时间 / 按班次；固定时间与班次以 JSON 数组提交
 */
import type { ProdInspPlanSaveDTO } from '@/types/api/mes/production/order/inspection'
import { addInspPlan, getInspPlan, previewInspPlanSchedule, updateInspPlan } from '@/api/mes/production/order/inspection'
import { listMo } from '@/api/mes/production/order/order'
import { listMaterialOptions } from '@/api/plm/material/info'
import { listPlan } from '@/api/qms/inspection/plan'
import { listUser } from '@/api/system/access/user'

const { proxy } = getCurrentInstance()
const { prod_insp_plan_type, prod_insp_plan_status, prod_insp_target_type, prod_insp_rule_type, prod_insp_interval_unit, prod_insp_overdue_policy } =
  useDict(
    'prod_insp_plan_type',
    'prod_insp_plan_status',
    'prod_insp_target_type',
    'prod_insp_rule_type',
    'prod_insp_interval_unit',
    'prod_insp_overdue_policy',
  )

const emit = defineEmits<{ (e: 'success'): void }>()

const visible = ref(false)
const submitting = ref(false)
const title = ref('新建巡检计划')
const previewVisible = ref(false)
const previewLoading = ref(false)
const previewTimes = ref<string[]>([])

/** 下拉选项 */
const moOptions = ref<any[]>([])
const materialOptions = ref<any[]>([])
const baselineOptions = ref<any[]>([])
const userOptions = ref<any[]>([])

const form = reactive<Record<string, any>>({
  id: undefined,
  planName: undefined,
  planType: 'PRODUCT',
  targetType: 'PROD_ORDER',
  targetId: undefined,
  baselineId: undefined,
  ruleType: 'INTERVAL',
  intervalValue: 2,
  intervalUnit: 'HOUR',
  fixedTimesArr: [] as string[],
  shiftArr: [] as string[],
  firstExecTime: undefined,
  effectiveStart: undefined,
  effectiveEnd: undefined,
  allowDelayMinutes: 30,
  ownerId: undefined,
  ownerName: undefined,
  overduePolicy: 'REMIND',
  planStatus: 'DRAFT',
  remark: undefined,
})

const rules = {
  planName: [{ required: true, message: '计划名称不能为空', trigger: 'blur' }],
  targetType: [{ required: true, message: '请选择巡检对象类型', trigger: 'change' }],
  targetId: [{ required: true, message: '请选择巡检对象', trigger: 'change' }],
  baselineId: [{ required: true, message: '请选择检验方案', trigger: 'change' }],
  ruleType: [{ required: true, message: '请选择时间规则', trigger: 'change' }],
  ownerId: [{ required: true, message: '请选择计划负责人', trigger: 'change' }],
  firstExecTime: [{ required: true, message: '请选择首次执行时间', trigger: 'change' }],
  effectiveStart: [{ required: true, message: '请选择生效开始日期', trigger: 'change' }],
}

function resetForm() {
  form.id = undefined
  form.planName = undefined
  form.planType = 'PRODUCT'
  form.targetType = 'PROD_ORDER'
  form.targetId = undefined
  form.baselineId = undefined
  form.ruleType = 'INTERVAL'
  form.intervalValue = 2
  form.intervalUnit = 'HOUR'
  form.fixedTimesArr = []
  form.shiftArr = []
  form.firstExecTime = undefined
  form.effectiveStart = undefined
  form.effectiveEnd = undefined
  form.allowDelayMinutes = 30
  form.ownerId = undefined
  form.ownerName = undefined
  form.overduePolicy = 'REMIND'
  form.planStatus = 'DRAFT'
  form.remark = undefined
  previewTimes.value = []
}

/** 加载下拉选项：工单/物料/检验标准/负责人；每次加载完成都补齐编辑回显项 */
function loadOptions() {
  listMo({ pageNum: 1, pageSize: 200 }).then((res) => {
    moOptions.value = res.rows || []
    ensureSelectedOption()
  })
  listMaterialOptions().then((res) => {
    materialOptions.value = res.data || []
    ensureSelectedOption()
  })
  listPlan({ pageNum: 1, pageSize: 200, status: 'PUBLISHED' }).then((res) => {
    baselineOptions.value = res.rows || []
    ensureSelectedOption()
  })
  listUser({ pageNum: 1, pageSize: 100, status: '0' }).then((res) => {
    userOptions.value = res.rows || []
  })
}

/** 编辑回显时若快照项不在下拉列表里，补一条避免显示为空 */
function ensureSelectedOption() {
  if (form.targetType === 'PROD_ORDER' && form.targetId) {
    const exists = moOptions.value.some((item: Record<string, any>) => String(item.id) === String(form.targetId))
    if (!exists) {
      moOptions.value.push({ id: form.targetId, moNo: form.targetCode, productName: form.targetName })
    }
  }
  if (form.targetType === 'MATERIAL' && form.targetId) {
    const exists = materialOptions.value.some((item: Record<string, any>) => String(item.id) === String(form.targetId))
    if (!exists) {
      materialOptions.value.push({ id: form.targetId, materialCode: form.targetCode, materialName: form.targetName })
    }
  }
  const baseline = baselineOptions.value.some((item: Record<string, any>) => String(item.id) === String(form.baselineId))
  if (!baseline && form.baselineId) {
    baselineOptions.value.push({ id: form.baselineId, planCode: '', planName: form.baselineName })
  }
}

function parseJsonArray(text?: string): string[] {
  if (!text) return []
  try {
    const value = JSON.parse(text)
    return Array.isArray(value) ? value.map((item) => String(item)) : []
  } catch (e) {
    return []
  }
}

function open(id?: string) {
  resetForm()
  visible.value = true
  loadOptions()
  if (!id) {
    title.value = '新建巡检计划'
    return
  }
  title.value = '修改巡检计划'
  getInspPlan(id).then((res) => {
    const data = res.data || {}
    Object.assign(form, {
      id: data.id,
      planName: data.planName,
      planType: data.planType || 'PRODUCT',
      targetType: data.targetType,
      targetId: data.targetId,
      baselineId: data.baselineId,
      ruleType: data.ruleType,
      intervalValue: data.intervalValue ?? 2,
      intervalUnit: data.intervalUnit || 'HOUR',
      fixedTimesArr: parseJsonArray(data.fixedTimes),
      shiftArr: parseJsonArray(data.shiftCodes),
      firstExecTime: data.firstExecTime,
      effectiveStart: data.effectiveStart,
      effectiveEnd: data.effectiveEnd,
      allowDelayMinutes: data.allowDelayMinutes ?? 30,
      ownerId: data.ownerId,
      ownerName: data.ownerName,
      overduePolicy: data.overduePolicy || 'REMIND',
      planStatus: data.planStatus || 'DRAFT',
      remark: data.remark,
    })
    // 快照字段用于补下拉项，避免选项加载时序导致空显示
    ensureSelectedOption()
  })
}

function handleTargetTypeChange() {
  form.targetId = undefined
}

function handleOwnerChange(ownerId: string) {
  const user = userOptions.value.find((item: Record<string, any>) => String(item.userId) === String(ownerId))
  form.ownerName = user?.cnName || user?.userName
}

function validateRule(): boolean {
  if (form.ruleType === 'INTERVAL') {
    if (!form.intervalValue || form.intervalValue <= 0) {
      proxy.$modal.msgError('固定间隔必须为正整数')
      return false
    }
  }
  if (form.ruleType === 'FIXED_TIME' && form.fixedTimesArr.length === 0) {
    proxy.$modal.msgError('请至少添加一个每日固定时间点')
    return false
  }
  if (form.ruleType === 'SHIFT' && form.shiftArr.length === 0) {
    proxy.$modal.msgError('请至少选择一个班次')
    return false
  }
  if (form.effectiveEnd && form.effectiveStart && form.effectiveEnd < form.effectiveStart) {
    proxy.$modal.msgError('生效结束日期不能早于生效开始日期')
    return false
  }
  return true
}

function buildPayload(): ProdInspPlanSaveDTO {
  return {
    id: form.id,
    planName: form.planName,
    planType: 'PRODUCT',
    targetType: form.targetType,
    targetId: form.targetId,
    baselineId: form.baselineId,
    ruleType: form.ruleType,
    intervalValue: form.ruleType === 'INTERVAL' ? form.intervalValue : undefined,
    intervalUnit: form.ruleType === 'INTERVAL' ? form.intervalUnit : undefined,
    fixedTimes: form.ruleType === 'FIXED_TIME' ? JSON.stringify(form.fixedTimesArr) : undefined,
    shiftCodes: form.ruleType === 'SHIFT' ? JSON.stringify(form.shiftArr) : undefined,
    execCondition: 'CALENDAR',
    firstExecTime: form.firstExecTime,
    effectiveStart: form.effectiveStart,
    effectiveEnd: form.effectiveEnd || undefined,
    allowDelayMinutes: form.allowDelayMinutes,
    assignMode: 'USER',
    ownerId: form.ownerId,
    ownerName: form.ownerName,
    overduePolicy: form.overduePolicy,
    planStatus: form.planStatus,
    remark: form.remark,
  }
}

function handleSubmit() {
  proxy.$refs.planFormRef.validate((valid: boolean) => {
    if (!valid || !validateRule()) return
    submitting.value = true
    const payload = buildPayload()
    const req = payload.id ? updateInspPlan(payload) : addInspPlan(payload)
    req
      .then(() => {
        proxy.$modal.msgSuccess(payload.id ? '保存成功' : '新建成功')
        visible.value = false
        emit('success')
      })
      .finally(() => {
        submitting.value = false
      })
  })
}

/** 排程预览：保存过的计划才可调用（依赖计划已落库） */
function handlePreview() {
  if (!form.id) {
    proxy.$modal.msgWarning('请先保存计划后再预览排程')
    return
  }
  previewLoading.value = true
  previewVisible.value = true
  previewInspPlanSchedule(form.id, 24)
    .then((res) => {
      previewTimes.value = res.data || []
    })
    .finally(() => {
      previewLoading.value = false
    })
}

defineExpose({ open })
</script>

<template>
  <el-dialog :title="title" v-model="visible" width="820px" append-to-body destroy-on-close>
    <el-form :model="form" ref="planFormRef" :rules="rules" label-width="110px">
      <el-row :gutter="20">
        <el-col :span="16">
          <el-form-item label="计划名称" prop="planName">
            <el-input v-model="form.planName" placeholder="例如：A 线产品外观巡检" maxlength="128" show-word-limit />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="计划状态" prop="planStatus">
            <el-select v-model="form.planStatus" style="width: 100%">
              <el-option v-for="item in prod_insp_plan_status" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
        </el-col>

        <el-col :span="8">
          <el-form-item label="计划类型" prop="planType">
            <el-select v-model="form.planType" style="width: 100%" disabled>
              <el-option v-for="item in prod_insp_plan_type" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="对象类型" prop="targetType">
            <el-select v-model="form.targetType" style="width: 100%" @change="handleTargetTypeChange">
              <el-option v-for="item in prod_insp_target_type" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="巡检对象" prop="targetId">
            <el-select v-if="form.targetType === 'PROD_ORDER'" v-model="form.targetId" filterable placeholder="选择生产工单" style="width: 100%">
              <el-option
                v-for="item in moOptions"
                :key="item.id"
                :label="`${item.moNo || '-'}｜${item.productName || '-'}`"
                :value="item.id"
              />
            </el-select>
            <el-select v-else v-model="form.targetId" filterable placeholder="选择物料" style="width: 100%">
              <el-option
                v-for="item in materialOptions"
                :key="item.id"
                :label="`${item.materialCode || '-'}｜${item.materialName || '-'}`"
                :value="item.id"
              />
            </el-select>
          </el-form-item>
        </el-col>

        <el-col :span="12">
          <el-form-item label="检验方案" prop="baselineId">
            <el-select v-model="form.baselineId" filterable placeholder="选择已发布的检验方案" style="width: 100%">
              <el-option
                v-for="item in baselineOptions"
                :key="item.id"
                :label="`${item.planCode || ''} ${item.planName || ''}`"
                :value="item.id"
              />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="计划负责人" prop="ownerId">
            <el-select v-model="form.ownerId" filterable placeholder="选择执行负责人" style="width: 100%" @change="handleOwnerChange">
              <el-option
                v-for="item in userOptions"
                :key="item.userId"
                :label="`${item.cnName || item.userName || '-'}（${item.userName || '-'}）`"
                :value="item.userId"
              />
            </el-select>
          </el-form-item>
        </el-col>

        <el-col :span="24">
          <el-divider content-position="left">时间规则</el-divider>
        </el-col>
        <el-col :span="24">
          <el-form-item label="规则类型" prop="ruleType">
            <el-radio-group v-model="form.ruleType">
              <el-radio v-for="item in prod_insp_rule_type" :key="item.value" :label="item.value">{{ item.label }}</el-radio>
            </el-radio-group>
          </el-form-item>
        </el-col>
        <el-col v-if="form.ruleType === 'INTERVAL'" :span="24">
          <el-form-item label="执行间隔" required>
            <el-input-number v-model="form.intervalValue" :min="1" :max="9999" style="width: 160px" />
            <el-select v-model="form.intervalUnit" style="width: 120px; margin-left: 8px">
              <el-option v-for="item in prod_insp_interval_unit" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
            <span class="rule-hint">每隔该时长生成一次巡检任务（自首次执行时间起算）</span>
          </el-form-item>
        </el-col>
        <el-col v-if="form.ruleType === 'FIXED_TIME'" :span="24">
          <el-form-item label="每日时间点" required>
            <el-select
              v-model="form.fixedTimesArr"
              multiple
              filterable
              allow-create
              default-first-option
              placeholder="输入 HH:mm 后回车添加，如 08:30"
              style="width: 100%"
            >
              <el-option label="08:30" value="08:30" />
              <el-option label="14:30" value="14:30" />
              <el-option label="20:30" value="20:30" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col v-if="form.ruleType === 'SHIFT'" :span="24">
          <el-form-item label="班次" required>
            <el-checkbox-group v-model="form.shiftArr">
              <el-checkbox label="EARLY">早班 08:30</el-checkbox>
              <el-checkbox label="MIDDLE">中班 16:30</el-checkbox>
              <el-checkbox label="NIGHT">晚班 00:30</el-checkbox>
            </el-checkbox-group>
          </el-form-item>
        </el-col>

        <el-col :span="8">
          <el-form-item label="首次执行" prop="firstExecTime">
            <el-date-picker
              v-model="form.firstExecTime"
              type="datetime"
              value-format="YYYY-MM-DD HH:mm:ss"
              placeholder="首次执行基准时间"
              style="width: 100%"
            />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="生效开始" prop="effectiveStart">
            <el-date-picker v-model="form.effectiveStart" type="date" value-format="YYYY-MM-DD" placeholder="生效日期" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="生效结束" prop="effectiveEnd">
            <el-date-picker v-model="form.effectiveEnd" type="date" value-format="YYYY-MM-DD" placeholder="空=长期有效" style="width: 100%" />
          </el-form-item>
        </el-col>

        <el-col :span="12">
          <el-form-item label="允许延迟(分)" prop="allowDelayMinutes">
            <el-input-number v-model="form.allowDelayMinutes" :min="0" :max="1440" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="逾期策略" prop="overduePolicy">
            <el-select v-model="form.overduePolicy" style="width: 100%">
              <el-option v-for="item in prod_insp_overdue_policy" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="24">
          <el-form-item label="备注" prop="remark">
            <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="500" show-word-limit placeholder="选填" />
          </el-form-item>
        </el-col>
      </el-row>
    </el-form>

    <template #footer>
      <el-button @click="handlePreview" :disabled="!form.id">排程预览</el-button>
      <el-button @click="visible = false">取 消</el-button>
      <el-button type="primary" :loading="submitting" @click="handleSubmit">确 定</el-button>
    </template>

    <el-dialog title="未来 24 小时排程预览" v-model="previewVisible" width="420px" append-to-body>
      <div v-loading="previewLoading">
        <el-empty v-if="!previewTimes.length" description="窗口内没有待执行时间点" />
        <el-tag v-for="time in previewTimes" :key="time" class="preview-tag">{{ time }}</el-tag>
      </div>
      <template #footer>
        <el-button type="primary" @click="previewVisible = false">知道了</el-button>
      </template>
    </el-dialog>
  </el-dialog>
</template>

<style scoped>
.rule-hint {
  margin-left: 8px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.preview-tag {
  margin: 0 8px 8px 0;
}
</style>
