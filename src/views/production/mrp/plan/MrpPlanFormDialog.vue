<script setup lang="ts" name="MrpPlanFormDialog">
/**
 * MRP 计划新建 / 修改弹窗
 *
 * - 计划号由编码中心发号，弹窗只读展示；修改时不允许改计划号
 * - 展望期可空；两端都填时校验先后（后端同样校验，前端提前拦截）
 * - 运算中的计划服务端禁止停用，提交后若被拒绝按后端提示处理
 */
import type { MrpPlan } from '@/types/api/production/mrpPlan'
import { addMrpPlan, getMrpPlan, updateMrpPlan } from '@/api/production/mrpPlan'

const { proxy } = getCurrentInstance()
const { erp_mrp_plan_status } = useDict('erp_mrp_plan_status')

const emit = defineEmits<{ (e: 'success'): void }>()

const visible = ref(false)
const submitting = ref(false)
const title = ref('新建 MRP 计划')

const form = reactive<MrpPlan>({
  id: undefined,
  planNo: undefined,
  planName: undefined,
  status: 'ACTIVE',
  horizonStart: undefined,
  horizonEnd: undefined,
  remark: undefined,
})

const rules = {
  planName: [{ required: true, message: '计划名称不能为空', trigger: 'blur' }],
}

function resetForm() {
  form.id = undefined
  form.planNo = undefined
  form.planName = undefined
  form.status = 'ACTIVE'
  form.horizonStart = undefined
  form.horizonEnd = undefined
  form.remark = undefined
}

function open(id?: string) {
  resetForm()
  visible.value = true
  if (id) {
    title.value = '修改 MRP 计划'
    getMrpPlan(id).then((res) => {
      const data = res.data || {}
      Object.assign(form, {
        id: data.id,
        planNo: data.planNo,
        planName: data.planName,
        status: data.status,
        horizonStart: data.horizonStart,
        horizonEnd: data.horizonEnd,
        remark: data.remark,
      })
    })
  } else {
    title.value = '新建 MRP 计划'
  }
}

function validateHorizon(): boolean {
  if (form.horizonStart && form.horizonEnd && form.horizonEnd < form.horizonStart) {
    proxy.$modal.msgError('展望期结束日期不能早于开始日期')
    return false
  }
  return true
}

function handleSubmit() {
  proxy.$refs.planFormRef.validate((valid: boolean) => {
    if (!valid || !validateHorizon()) return
    submitting.value = true
    const payload: MrpPlan = {
      id: form.id,
      planName: form.planName,
      status: form.status,
      horizonStart: form.horizonStart,
      horizonEnd: form.horizonEnd,
      remark: form.remark,
    }
    const req = payload.id ? updateMrpPlan(payload) : addMrpPlan(payload)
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

defineExpose({ open })
</script>

<template>
  <el-dialog :title="title" v-model="visible" width="620px" append-to-body destroy-on-close>
    <el-form :model="form" ref="planFormRef" :rules="rules" label-width="100px">
      <el-row :gutter="20">
        <el-col :span="12">
          <el-form-item label="计划号">
            <el-input :model-value="form.planNo || '保存后自动生成'" disabled />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="状态" prop="status">
            <el-radio-group v-model="form.status">
              <el-radio v-for="item in erp_mrp_plan_status" :key="item.value" :label="item.value">
                {{ item.label }}
              </el-radio>
            </el-radio-group>
          </el-form-item>
        </el-col>
        <el-col :span="24">
          <el-form-item label="计划名称" prop="planName">
            <el-input v-model="form.planName" placeholder="例如：2026 年 12 月主生产计划" maxlength="128" show-word-limit />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="展望期起" prop="horizonStart">
            <el-date-picker v-model="form.horizonStart" type="date" value-format="YYYY-MM-DD" placeholder="可空" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="展望期止" prop="horizonEnd">
            <el-date-picker v-model="form.horizonEnd" type="date" value-format="YYYY-MM-DD" placeholder="可空" style="width: 100%" />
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
      <el-button @click="visible = false">取 消</el-button>
      <el-button type="primary" :loading="submitting" @click="handleSubmit">确 定</el-button>
    </template>
  </el-dialog>
</template>
