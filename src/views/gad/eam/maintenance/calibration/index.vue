<script setup lang="ts" name="EamCalibration">
/**
 * 设备校准台账
 *
 * - 一台设备一条有效台账（服务端唯一约束），到期日 = 上次校准日 + 周期月，由服务端计算
 * - 状态为服务端瞬态字段：VALID（有效期内）/ EXPIRING_SOON（30 天内到期）/ EXPIRED（已超期）
 * - 续期只更新上次校准日期（+ 可选证书/机构/精度），服务端按台账周期重算到期日
 * - 状态/到期区间查询与后端 buildQueryWrapper 口径对齐（到期日 ge/le）
 * - 设备搜索后端不支持按资产分类过滤，选项提示选择 B08 仪器仪表 / B09 计量标准器具 分类设备
 */
import type { Equipment } from '@/types/api/gad/eam/equipment/equipment'
import type { CalibrationQuery, CalibrationRecord } from '@/types/api/gad/eam/maintenance/calibration'
import { listEquipment } from '@/api/gad/eam/equipment/equipment'
import { addCalibration, listCalibration, renewCalibration } from '@/api/gad/eam/maintenance/calibration'

const { proxy } = getCurrentInstance() as any

const statusOptions = [
  { label: '有效期内', value: 'VALID', elTagType: 'success' },
  { label: '即将到期', value: 'EXPIRING_SOON', elTagType: 'warning' },
  { label: '已超期', value: 'EXPIRED', elTagType: 'danger' },
]

const loading = ref(false)
const showSearch = ref(true)
const list = ref<CalibrationRecord[]>([])
const total = ref(0)
const dateRange = ref<string[]>([])

const query = reactive<CalibrationQuery>({
  pageNum: 1,
  pageSize: 10,
  equipId: undefined,
  status: undefined,
  beginNextCalDate: undefined,
  endNextCalDate: undefined,
})

/**
 * 设备远程搜索（查询栏与新建表单各一份实例）
 * 选中行快照：远程搜索在再次展开下拉时会重置选项集，提交/回显不能依赖 options 反查
 */
function useEquipSearch() {
  const options = ref<Equipment[]>([])
  const equipLoading = ref(false)
  const selected = ref<Equipment>()
  let seq = 0

  function search(keyword: string) {
    const cur = ++seq
    equipLoading.value = true
    listEquipment({ equipCode: keyword?.trim() || undefined, pageSize: 50 })
      .then((res) => {
        if (cur !== seq) return
        options.value = res.rows || []
      })
      .finally(() => {
        if (cur === seq) equipLoading.value = false
      })
  }

  function onChange(id?: string) {
    selected.value = id ? options.value.find((item: Equipment) => item.id === id) : undefined
  }

  /** 选项渲染列表：搜索重置结果集后，仍保留当前选中设备用于回显 label */
  const displayOptions = computed(() => {
    if (!selected.value || options.value.some((item: Equipment) => item.id === selected.value!.id)) {
      return options.value
    }
    return [selected.value, ...options.value]
  })

  function reset() {
    selected.value = undefined
  }

  return { displayOptions, equipLoading, selected, search, onChange, reset }
}

const queryEquip = useEquipSearch()
const formEquip = useEquipSearch()

function statusLabel(status?: string): string {
  return statusOptions.find((item) => item.value === status)?.label || status || '-'
}

function statusTagType(status?: string): 'success' | 'warning' | 'danger' {
  const found = statusOptions.find((item) => item.value === status)
  return (found?.elTagType as 'success' | 'warning' | 'danger') || 'danger'
}

/** 月份加法：向月末夹取，与服务端 LocalDate.plusMonths 同口径（1/31 + 1 月 → 2/28 或 2/29） */
function addMonthsClamped(dateStr: string, months: number): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const base = new Date(y, m - 1 + months, 1)
  const lastDay = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate()
  base.setDate(Math.min(d, lastDay))
  const mm = String(base.getMonth() + 1).padStart(2, '0')
  const dd = String(base.getDate()).padStart(2, '0')
  return `${base.getFullYear()}-${mm}-${dd}`
}

function getList() {
  loading.value = true
  query.beginNextCalDate = dateRange.value?.[0] || undefined
  query.endNextCalDate = dateRange.value?.[1] || undefined
  listCalibration({ ...query })
    .then((res) => {
      list.value = res.rows || []
      total.value = res.total || 0
    })
    .finally(() => {
      loading.value = false
    })
}

function handleQuery() {
  query.pageNum = 1
  getList()
}

function resetQuery() {
  dateRange.value = []
  queryEquip.reset()
  proxy?.resetForm('queryRef')
  handleQuery()
}

// ===== 新建弹窗 =====
const addVisible = ref(false)
const addSubmitting = ref(false)
const addFormRef = ref()

const addForm = reactive({
  equipId: undefined as string | undefined,
  certNo: '',
  accuracyClass: '',
  cycleMonths: undefined as number | undefined,
  lastCalDate: undefined as string | undefined,
  agency: '',
})

const addRules = {
  equipId: [{ required: true, message: '请选择设备', trigger: 'change' }],
  certNo: [{ required: true, message: '证书编号不能为空', trigger: 'blur' }],
  cycleMonths: [{ required: true, message: '校准周期不能为空', trigger: 'change' }],
  lastCalDate: [{ required: true, message: '上次校准日期不能为空', trigger: 'change' }],
}

/** 前端预览到期日（提交后以服务端计算为准） */
const addNextPreview = computed(() => {
  if (!addForm.lastCalDate || !addForm.cycleMonths || addForm.cycleMonths < 1) return '-'
  return addMonthsClamped(addForm.lastCalDate, addForm.cycleMonths)
})

function handleAdd() {
  Object.assign(addForm, {
    equipId: undefined,
    certNo: '',
    accuracyClass: '',
    cycleMonths: undefined,
    lastCalDate: undefined,
    agency: '',
  })
  formEquip.reset()
  addVisible.value = true
  formEquip.search('')
  nextTick(() => addFormRef.value?.clearValidate())
}

function submitAdd() {
  addFormRef.value
    .validate()
    .catch(() => false)
    .then((valid: boolean) => {
      if (!valid) return
      addSubmitting.value = true
      addCalibration({
        equipId: addForm.equipId,
        certNo: addForm.certNo.trim(),
        accuracyClass: addForm.accuracyClass?.trim() || undefined,
        calibrationCycleMonths: addForm.cycleMonths,
        lastCalDate: addForm.lastCalDate,
        agency: addForm.agency?.trim() || undefined,
      })
        .then(() => {
          proxy?.$modal.msgSuccess('新建校准台账成功')
          addVisible.value = false
          getList()
        })
        .finally(() => {
          addSubmitting.value = false
        })
    })
}

// ===== 续期弹窗 =====
const renewVisible = ref(false)
const renewSubmitting = ref(false)
const renewFormRef = ref()
const renewTarget = ref<CalibrationRecord>({})

const renewForm = reactive({
  certNo: '',
  lastCalDate: undefined as string | undefined,
  agency: '',
  accuracyClass: '',
})

const renewRules = {
  lastCalDate: [{ required: true, message: '本次校准日期不能为空', trigger: 'change' }],
}

/** 续期后到期日预览（上次校准日 + 台账周期） */
const renewNextPreview = computed(() => {
  if (!renewForm.lastCalDate || !renewTarget.value.calibrationCycleMonths) return '-'
  return addMonthsClamped(renewForm.lastCalDate, renewTarget.value.calibrationCycleMonths)
})

function handleRenew(row: CalibrationRecord) {
  renewTarget.value = row
  Object.assign(renewForm, {
    certNo: row.certNo || '',
    lastCalDate: undefined,
    agency: row.agency || '',
    accuracyClass: row.accuracyClass || '',
  })
  renewVisible.value = true
  nextTick(() => renewFormRef.value?.clearValidate())
}

function submitRenew() {
  renewFormRef.value
    .validate()
    .catch(() => false)
    .then((valid: boolean) => {
      if (!valid) return
      renewSubmitting.value = true
      renewCalibration(renewTarget.value.id!, {
        lastCalDate: renewForm.lastCalDate!,
        certNo: renewForm.certNo?.trim() || undefined,
        agency: renewForm.agency?.trim() || undefined,
        accuracyClass: renewForm.accuracyClass?.trim() || undefined,
      })
        .then(() => {
          proxy?.$modal.msgSuccess('校准续期成功，到期日已按周期重算')
          renewVisible.value = false
          getList()
        })
        .finally(() => {
          renewSubmitting.value = false
        })
    })
}

getList()
</script>

<template>
  <div class="app-container">
    <el-form ref="queryRef" v-show="showSearch" :model="query" inline>
      <el-form-item label="设备" prop="equipId">
        <el-select
          v-model="query.equipId"
          filterable
          remote
          clearable
          :remote-method="queryEquip.search"
          :loading="queryEquip.equipLoading.value"
          placeholder="按设备编码搜索"
          style="width: 220px"
          @change="queryEquip.onChange"
        >
          <el-option
            v-for="item in queryEquip.displayOptions.value"
            :key="item.id!"
            :label="`${item.equipCode} - ${item.assetName}`"
            :value="item.id!"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="状态" prop="status">
        <el-select v-model="query.status" placeholder="全部" clearable style="width: 130px">
          <el-option v-for="item in statusOptions" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="到期区间">
        <el-date-picker
          v-model="dateRange"
          type="daterange"
          value-format="YYYY-MM-DD"
          range-separator="-"
          start-placeholder="开始日期"
          end-placeholder="结束日期"
          style="width: 240px"
        />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button v-hasPermi="['eam:calibration:add']" type="primary" plain icon="Plus" @click="handleAdd">新建台账</el-button>
      </el-col>
      <right-toolbar v-model:show-search="showSearch" @query-table="getList" />
    </el-row>

    <el-table v-loading="loading" :data="list" border>
      <el-table-column label="设备编号" prop="equipCode" width="120" />
      <el-table-column label="设备名称" prop="equipName" min-width="150" show-overflow-tooltip />
      <el-table-column label="证书号" prop="certNo" width="150" show-overflow-tooltip />
      <el-table-column label="精度等级" prop="accuracyClass" width="130" show-overflow-tooltip />
      <el-table-column label="周期(月)" prop="calibrationCycleMonths" width="90" align="center" />
      <el-table-column label="上次校准" prop="lastCalDate" width="110" align="center" />
      <el-table-column label="下次校准" prop="nextCalDate" width="110" align="center" />
      <el-table-column label="校准机构" prop="agency" min-width="150" show-overflow-tooltip />
      <el-table-column label="状态" width="110" align="center">
        <template #default="scope">
          <el-tag size="small" :type="statusTagType(scope.row.status)">{{ statusLabel(scope.row.status) }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="110" align="center" fixed="right">
        <template #default="scope">
          <el-button v-hasPermi="['eam:calibration:renew']" link type="primary" @click="handleRenew(scope.row)">续期</el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination
      v-show="total > 0"
      v-model:page="query.pageNum"
      v-model:limit="query.pageSize"
      :total="total"
      @pagination="getList"
    />

    <!-- 新建台账弹窗 -->
    <el-dialog v-model="addVisible" title="新建校准台账" width="620px" append-to-body>
      <el-alert
        type="info"
        :closable="false"
        show-icon
        title="一台设备只能建一条有效台账；建议选择 B08 仪器仪表 / B09 计量标准器具 分类下的设备。"
        style="margin-bottom: 12px"
      />
      <el-form ref="addFormRef" :model="addForm" :rules="addRules" label-width="110px">
        <el-form-item label="设备" prop="equipId">
          <el-select
            v-model="addForm.equipId"
            filterable
            remote
            :remote-method="formEquip.search"
            :loading="formEquip.equipLoading.value"
            placeholder="按设备编码搜索"
            style="width: 100%"
            @change="formEquip.onChange"
          >
            <el-option
              v-for="item in formEquip.displayOptions.value"
              :key="item.id!"
              :label="[item.equipCode, item.assetName, item.categoryName].filter(Boolean).join(' - ')"
              :value="item.id!"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="证书编号" prop="certNo">
          <el-input v-model="addForm.certNo" placeholder="如 CAL-2026-0001" maxlength="64" />
        </el-form-item>
        <el-form-item label="精度等级" prop="accuracyClass">
          <el-input v-model="addForm.accuracyClass" placeholder="可选，如 0.02 级 / ±0.5%" maxlength="64" />
        </el-form-item>
        <el-form-item label="校准周期" prop="cycleMonths">
          <el-input-number v-model="addForm.cycleMonths" :min="1" :max="120" :precision="0" :controls="false" placeholder="单位：月" style="width: 100%" />
        </el-form-item>
        <el-form-item label="上次校准日期" prop="lastCalDate">
          <el-date-picker v-model="addForm.lastCalDate" type="date" value-format="YYYY-MM-DD" placeholder="请选择上次校准日期" style="width: 100%" />
        </el-form-item>
        <el-form-item label="下次到期日">
          <el-input :model-value="addNextPreview" disabled />
          <div class="form-tip">前端预览仅供参考，提交后以服务端计算为准</div>
        </el-form-item>
        <el-form-item label="校准机构" prop="agency">
          <el-input v-model="addForm.agency" placeholder="可选，如 市计量检定所" maxlength="128" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="addVisible = false">取消</el-button>
        <el-button type="primary" :loading="addSubmitting" @click="submitAdd">确定</el-button>
      </template>
    </el-dialog>

    <!-- 续期弹窗 -->
    <el-dialog v-model="renewVisible" title="校准续期" width="580px" append-to-body>
      <el-descriptions :column="1" size="small" border class="summary">
        <el-descriptions-item label="设备">{{ renewTarget.equipCode }} {{ renewTarget.equipName }}</el-descriptions-item>
        <el-descriptions-item label="当前到期日">{{ renewTarget.nextCalDate || '-' }}</el-descriptions-item>
        <el-descriptions-item label="台账周期">{{ renewTarget.calibrationCycleMonths }} 个月</el-descriptions-item>
      </el-descriptions>
      <el-form ref="renewFormRef" :model="renewForm" :rules="renewRules" label-width="110px">
        <el-form-item label="本次校准日期" prop="lastCalDate">
          <el-date-picker v-model="renewForm.lastCalDate" type="date" value-format="YYYY-MM-DD" placeholder="请选择本次校准日期" style="width: 100%" />
        </el-form-item>
        <el-form-item label="续期后到期日">
          <el-input :model-value="renewNextPreview" disabled />
        </el-form-item>
        <el-form-item label="新证书编号" prop="certNo">
          <el-input v-model="renewForm.certNo" placeholder="不填保留原证书号" maxlength="64" />
        </el-form-item>
        <el-form-item label="校准机构" prop="agency">
          <el-input v-model="renewForm.agency" placeholder="不填保留原值" maxlength="128" />
        </el-form-item>
        <el-form-item label="精度等级" prop="accuracyClass">
          <el-input v-model="renewForm.accuracyClass" placeholder="不填保留原值" maxlength="64" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="renewVisible = false">取消</el-button>
        <el-button type="primary" :loading="renewSubmitting" @click="submitRenew">确认续期</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.summary {
  margin-bottom: 14px;
}

.form-tip {
  font-size: 12px;
  color: #909399;
  line-height: 1.5;
}
</style>
