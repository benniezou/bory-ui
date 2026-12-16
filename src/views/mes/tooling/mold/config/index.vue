<script setup lang="ts" name="ToolingConfig">
/**
 * 模具基础配置页
 *
 * - 五类模具类型（注塑/冲压/压铸/其他模具/工装夹具）由种子固定，编码与名称不可改
 * - 可改：默认寿命方式、70/85/95 三级预警阈值、启用状态、排序号、备注
 * - 阈值必须严格递增（提醒 < 预警 < 高风险）且不超过 100%，前端与后端同规则校验
 */
import type { MoldTypeConfig } from '@/types/api/mes/tooling/mold/config'
import { listMoldTypeConfig, updateMoldTypeConfig } from '@/api/mes/tooling/mold/config'

const { proxy } = getCurrentInstance()
const { erp_mold_life_method } = useDict('erp_mold_life_method')

const list = ref<MoldTypeConfig[]>([])
const loading = ref(false)
const open = ref(false)
const submitting = ref(false)
const formRef = ref()
const allowedMethods = ref<string[]>([])

const form = reactive<MoldTypeConfig>({})

const rules = {
  lifeMethod: [{ required: true, message: '默认寿命方式不能为空', trigger: 'change' }],
  warningRate: [{ required: true, message: '提醒比例不能为空', trigger: 'blur' }],
  alarmRate: [{ required: true, message: '预警比例不能为空', trigger: 'blur' }],
  criticalRate: [{ required: true, message: '高风险比例不能为空', trigger: 'blur' }],
}

function getList() {
  loading.value = true
  listMoldTypeConfig()
    .then((res) => {
      list.value = res.data || []
    })
    .finally(() => {
      loading.value = false
    })
}

function splitMethods(raw?: string): string[] {
  if (!raw) return []
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter((item, index, array) => item !== '' && array.indexOf(item) === index)
}

function methodLabel(value?: string): string {
  return erp_mold_life_method.value.find((item: any) => item.value === value)?.label || value || '-'
}

function handleEdit(row: MoldTypeConfig) {
  form.id = row.id
  form.typeCode = row.typeCode
  form.typeName = row.typeName
  form.lifeMethod = row.lifeMethod
  form.lifeUnit = row.lifeUnit
  form.warningRate = Number(row.warningRate ?? 0)
  form.alarmRate = Number(row.alarmRate ?? 0)
  form.criticalRate = Number(row.criticalRate ?? 0)
  form.enabled = row.enabled ?? 1
  form.sortNo = row.sortNo ?? 0
  form.remark = row.remark || ''
  allowedMethods.value = splitMethods(row.allowedLifeMethods)
  open.value = true
}

function submitForm() {
  formRef.value.validate().then(() => {
    const warning = Number(form.warningRate)
    const alarm = Number(form.alarmRate)
    const critical = Number(form.criticalRate)
    if (!(warning > 0 && warning < alarm && alarm < critical && critical <= 100)) {
      proxy.$modal.msgWarning('三级阈值必须满足：提醒 < 预警 < 高风险，且不超过 100%')
      return
    }
    submitting.value = true
    updateMoldTypeConfig({ ...form })
      .then(() => {
        proxy.$modal.msgSuccess('保存成功')
        open.value = false
        getList()
      })
      .finally(() => {
        submitting.value = false
      })
  })
}

getList()
</script>

<template>
  <div class="app-container">
    <el-alert
      type="info"
      :closable="false"
      show-icon
      title="模具类型由系统预置，编码与名称不可修改；预警阈值按「提醒 < 预警 < 高风险」递增，达 100% 时上模将自动锁定。"
      class="mb8"
    />

    <el-table v-loading="loading" :data="list" @row-dblclick="handleEdit">
      <el-table-column label="类型编码" prop="typeCode" width="140" />
      <el-table-column label="类型名称" prop="typeName" min-width="120" show-overflow-tooltip />
      <el-table-column label="默认寿命方式" width="130" align="center">
        <template #default="scope">
          <el-tag size="small" :type="scope.row.lifeMethod === 'OUTPUT_QTY' ? 'success' : 'primary'">
            {{ methodLabel(scope.row.lifeMethod) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="允许的寿命方式" min-width="170">
        <template #default="scope">
          <span>{{ splitMethods(scope.row.allowedLifeMethods).map((item: string) => methodLabel(item)).join(' / ') || '-' }}</span>
        </template>
      </el-table-column>
      <el-table-column label="寿命单位" prop="lifeUnit" width="90" align="center" />
      <el-table-column label="提醒比例" width="100" align="center">
        <template #default="scope">{{ Number(scope.row.warningRate ?? 0).toFixed(2) }}%</template>
      </el-table-column>
      <el-table-column label="预警比例" width="100" align="center">
        <template #default="scope">{{ Number(scope.row.alarmRate ?? 0).toFixed(2) }}%</template>
      </el-table-column>
      <el-table-column label="高风险比例" width="110" align="center">
        <template #default="scope">{{ Number(scope.row.criticalRate ?? 0).toFixed(2) }}%</template>
      </el-table-column>
      <el-table-column label="启用" width="80" align="center">
        <template #default="scope">
          <el-tag size="small" :type="scope.row.enabled === 1 ? 'success' : 'info'">
            {{ scope.row.enabled === 1 ? '启用' : '停用' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="排序" prop="sortNo" width="70" align="center" />
      <el-table-column label="备注" prop="remark" min-width="150" show-overflow-tooltip />
      <el-table-column label="操作" width="90" align="center" fixed="right" class-name="small-padding fixed-width">
        <template #default="scope">
          <el-button link type="primary" icon="Edit" @click="handleEdit(scope.row)" v-hasPermi="['tooling:config:edit']">修改</el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-dialog :title="`修改类型配置 - ${form.typeName || ''}`" v-model="open" width="560px" append-to-body>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
        <el-form-item label="类型编码">
          <el-input v-model="form.typeCode" disabled />
        </el-form-item>
        <el-form-item label="类型名称">
          <el-input v-model="form.typeName" disabled />
        </el-form-item>
        <el-form-item label="默认寿命方式" prop="lifeMethod">
          <el-select v-model="form.lifeMethod" placeholder="请选择默认寿命方式" style="width: 100%">
            <el-option v-for="item in allowedMethods" :key="item" :label="methodLabel(item)" :value="item" />
          </el-select>
        </el-form-item>
        <el-form-item label="提醒比例(%)" prop="warningRate">
          <el-input-number v-model="form.warningRate" :min="0.01" :max="100" :precision="2" :step="1" style="width: 100%" />
        </el-form-item>
        <el-form-item label="预警比例(%)" prop="alarmRate">
          <el-input-number v-model="form.alarmRate" :min="0.01" :max="100" :precision="2" :step="1" style="width: 100%" />
        </el-form-item>
        <el-form-item label="高风险比例(%)" prop="criticalRate">
          <el-input-number v-model="form.criticalRate" :min="0.01" :max="100" :precision="2" :step="1" style="width: 100%" />
        </el-form-item>
        <el-form-item label="排序号">
          <el-input-number v-model="form.sortNo" :min="0" :max="999" :precision="0" style="width: 100%" />
        </el-form-item>
        <el-form-item label="启用">
          <el-switch v-model="form.enabled" :active-value="1" :inactive-value="0" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="500" show-word-limit />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="open = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="submitForm">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>
