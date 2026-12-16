<script setup lang="ts" name="EamRepairCreateDialog">
/**
 * 设备手工报修对话框
 *
 * - 设备远程搜索（选项显示 设备编码 - 设备名称 - 车间），选中的设备行带出 assetId
 * - 后端 /eam/repair 仍以 assetId 接收工单归属资产，提交前用设备行的 assetId 回填
 * - 已报废资产/设备或已有未完结工单时由服务端拦截；成功报修后资产状态置为「维修中」
 */
import type { Equipment } from '@/types/api/gad/eam/equipment/equipment'
import { listEquipment } from '@/api/gad/eam/equipment/equipment'
import { addRepair } from '@/api/gad/eam/maintenance/repair'

const emit = defineEmits<{ success: [] }>()

const { proxy } = getCurrentInstance() as any
const { erp_eam_fault_type } = useDict('erp_eam_fault_type')

const visible = ref(false)
const submitting = ref(false)
const equipLoading = ref(false)
const equipOptions = ref<Equipment[]>([])
/** 当前选中设备的行快照：远程搜索会在再次展开下拉时重置选项集，提交时不能反查 equipOptions */
const selectedEquip = ref<Equipment>()
const formRef = ref()

const form = reactive({
  equipId: undefined as string | undefined,
  faultType: undefined as string | undefined,
  faultDesc: '',
})

const rules = {
  equipId: [{ required: true, message: '请选择设备', trigger: 'change' }],
  faultDesc: [{ required: true, message: '故障描述不能为空', trigger: 'blur' }],
}

/** 设备搜索序号：先发后至的旧响应不得覆盖新关键字结果 */
let searchSeq = 0

function searchEquips(keyword: string) {
  const seq = ++searchSeq
  equipLoading.value = true
  listEquipment({ equipCode: keyword?.trim() || undefined, pageSize: 50 })
    .then((res) => {
      if (seq !== searchSeq) return
      equipOptions.value = res.rows || []
    })
    .finally(() => {
      if (seq === searchSeq) equipLoading.value = false
    })
}

const displayOptions = computed(() => {
  if (!selectedEquip.value || equipOptions.value.some((item: Equipment) => item.id === selectedEquip.value!.id)) {
    return equipOptions.value
  }
  return [selectedEquip.value, ...equipOptions.value]
})

function handleEquipChange(equipId?: string) {
  selectedEquip.value = equipId ? equipOptions.value.find((item: Equipment) => item.id === equipId) : undefined
}

function open() {
  visible.value = true
  Object.assign(form, { equipId: undefined, faultType: undefined, faultDesc: '' })
  selectedEquip.value = undefined
  nextTick(() => formRef.value?.clearValidate())
  searchEquips('')
}

function submitForm() {
  formRef.value
    .validate()
    .catch(() => false)
    .then((valid: boolean) => {
      if (!valid) return
      const assetId = selectedEquip.value?.assetId
      if (!assetId) {
        proxy?.$modal.msgWarning('该设备缺少关联资产，无法报修')
        return
      }
      submitting.value = true
      addRepair({
        assetId,
        faultType: form.faultType || undefined,
        faultDesc: form.faultDesc.trim(),
      })
        .then(() => {
          proxy?.$modal.msgSuccess('报修成功')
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
  <el-dialog v-model="visible" title="手工报修" width="580px" append-to-body>
    <el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
      <el-form-item label="设备" prop="equipId">
        <el-select
          v-model="form.equipId"
          filterable
          remote
          @change="handleEquipChange"
          :remote-method="searchEquips"
          :loading="equipLoading"
          clearable
          placeholder="按设备编码搜索"
          style="width: 100%"
        >
          <el-option
            v-for="item in displayOptions"
            :key="item.id!"
            :label="`${item.equipCode} - ${item.assetName} - ${item.workshop || ''}`"
            :value="item.id!"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="故障类型" prop="faultType">
        <el-select v-model="form.faultType" placeholder="可选" clearable style="width: 100%">
          <el-option v-for="item in erp_eam_fault_type" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="故障描述" prop="faultDesc">
        <el-input v-model="form.faultDesc" type="textarea" :rows="3" maxlength="500" placeholder="如：主轴异响、无法启动" />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="submitForm">提交报修</el-button>
    </template>
  </el-dialog>
</template>
