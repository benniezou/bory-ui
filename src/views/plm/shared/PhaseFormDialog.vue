<script setup lang="ts" name="ProjectPhaseFormDialog">
/**
 * 阶段新增/编辑弹窗（workbench 阶段页签与阶段计划页共用）
 * 阶段编号/顺序由服务端发号，前端只提交业务字段
 */
import type { ProjectPhase, ProjectPhaseSaveForm } from '@/types/api/plm/phase'
import { addPhase, updatePhase } from '@/api/plm/phase'
import { useUserOptions } from './useUserOptions'

const props = defineProps<{ projectId: string }>()
const emit = defineEmits<{ (e: 'saved'): void }>()

const { users } = useUserOptions()
const { proxy } = getCurrentInstance() as any
const { erp_pm_phase_status } = useDict('erp_pm_phase_status')

const visible = ref(false)
const submitting = ref(false)
const formRef = ref()
const editing = ref<ProjectPhase>({})

const form = reactive<ProjectPhaseSaveForm>({})
const rules = {
  phaseName: [{ required: true, message: '请输入阶段名称', trigger: 'blur' }],
}

function open(phase?: ProjectPhase) {
  editing.value = phase || {}
  Object.assign(form, {
    id: phase?.id,
    version: (phase as any)?.version,
    projectId: props.projectId,
    phaseCode: phase?.phaseCode,
    phaseName: phase?.phaseName || '',
    phaseOrder: phase?.phaseOrder,
    plannedStartDate: phase?.plannedStartDate,
    plannedEndDate: phase?.plannedEndDate,
    ownerUserId: phase?.ownerUserId,
    progressPercent: phase?.progressPercent ?? 0,
    gateRequired: phase?.gateRequired ?? 0,
    completionCriteria: (phase as any)?.completionCriteria || '',
    remark: (phase as any)?.remark || '',
  })
  visible.value = true
  nextTick(() => formRef.value?.clearValidate())
}

function submit() {
  formRef.value
    .validate()
    .catch(() => false)
    .then((valid: boolean) => {
      if (!valid) return
      submitting.value = true
      const payload: ProjectPhaseSaveForm = { ...form, projectId: props.projectId }
      const request = payload.id ? updatePhase(payload) : addPhase(payload)
      request
        .then(() => {
          proxy?.$modal.msgSuccess(payload.id ? '阶段已更新' : '阶段已创建')
          visible.value = false
          emit('saved')
        })
        .finally(() => {
          submitting.value = false
        })
    })
}

defineExpose({ open })
</script>

<template>
  <el-dialog
    v-model="visible"
    :title="form.id ? '编辑阶段' : '新增阶段'"
    width="620px"
    append-to-body
    :close-on-click-modal="false"
  >
    <el-form ref="formRef" :model="form" :rules="rules" label-width="96px">
      <el-row :gutter="12">
        <el-col :span="12">
          <el-form-item label="阶段名称" prop="phaseName">
            <el-input v-model="form.phaseName" placeholder="如：方案设计" maxlength="80" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="阶段编号">
            <el-input :model-value="form.phaseCode || '保存后自动生成'" disabled />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="计划开始">
            <el-date-picker v-model="form.plannedStartDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="计划结束">
            <el-date-picker v-model="form.plannedEndDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="负责人">
            <el-select v-model="form.ownerUserId" filterable clearable placeholder="请选择阶段负责人" style="width: 100%">
              <el-option
                v-for="item in users"
                :key="item.userId!"
                :label="item.cnName || item.userName || '-'"
                :value="String(item.userId)"
              />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="需要评审">
            <el-switch v-model="form.gateRequired" :active-value="1" :inactive-value="0" />
            <span class="form-hint">开启后完成阶段前需登记评审结果</span>
          </el-form-item>
        </el-col>
      </el-row>
      <el-form-item label="完成标准">
        <el-input v-model="form.completionCriteria" type="textarea" :rows="2" maxlength="500" placeholder="阶段完成的判定标准" />
      </el-form-item>
      <el-form-item label="备注">
        <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="500" />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="submit">保存</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.form-hint {
  margin-left: 8px;
  font-size: 12px;
  color: #909399;
}
</style>
