<script setup lang="ts" name="AssetRepairCreateDialog">
/**
 * 手工报修对话框
 *
 * - 已报废资产不允许报修；同一资产存在未完结维修单时服务端拒绝
 * - 报修成功后资产状态置为「维修中」
 */
import type { AssetInfo } from '@/types/api/asset/info'
import { listAssetOptions } from '@/api/asset/info'
import { createRepair } from '@/api/asset/repair'

const emit = defineEmits<{ success: [] }>()

const { proxy } = getCurrentInstance()

const visible = ref(false)
const submitting = ref(false)
const assetLoading = ref(false)
const assetOptions = ref<AssetInfo[]>([])
const formRef = ref()

const form = reactive({
  assetId: undefined as string | undefined,
  faultDesc: '',
})

const rules = {
  assetId: [{ required: true, message: '请选择资产', trigger: 'change' }],
  faultDesc: [{ required: true, message: '故障描述不能为空', trigger: 'blur' }],
}

function open(assetId?: string) {
  visible.value = true
  Object.assign(form, { assetId, faultDesc: '' })
  nextTick(() => formRef.value?.clearValidate())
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

function submitForm() {
  formRef.value
    .validate()
    .catch(() => false)
    .then((valid: boolean) => {
      if (!valid) return
      submitting.value = true
      createRepair({ assetId: form.assetId, faultDesc: form.faultDesc.trim() })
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
  <el-dialog v-model="visible" title="手工报修" width="560px" append-to-body>
    <el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
      <el-form-item label="资产" prop="assetId">
        <el-select
          v-model="form.assetId"
          filterable
          remote
          :remote-method="searchAssets"
          :loading="assetLoading"
          clearable
          placeholder="按编号/名称搜索资产"
          style="width: 100%"
        >
          <el-option
            v-for="item in assetOptions"
            :key="item.id"
            :label="`${item.assetCode} ${item.assetName}`"
            :value="item.id!"
          />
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
