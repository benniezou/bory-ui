<script setup lang="ts" name="MoldOwnershipDialog">
/**
 * 所有权变更弹窗（受保护操作）
 *
 * - 非 COMPANY 必须填所有方类型/ID（客户或供应商）；离开 COMPANY 时后端强制清空固定资产
 * - 变更原因必填，后端写 mold_status_log（source_type=MANUAL，change_reason 记录旧→新）
 */
import type { Mold, MoldOwnershipForm } from '@/types/api/mes/tooling/mold/mold'
import { changeMoldOwnership } from '@/api/mes/tooling/mold/mold'

const emit = defineEmits<{ success: [] }>()

const { proxy } = getCurrentInstance()
const { erp_mold_ownership } = useDict('erp_mold_ownership')

const visible = ref(false)
const submitting = ref(false)
const formRef = ref()
const mold = ref<Mold>({})
const form = reactive<MoldOwnershipForm>({ ownershipType: 'COMPANY', changeReason: '' })

const isCompany = computed(() => form.ownershipType === 'COMPANY')

const rules = {
  ownershipType: [{ required: true, message: '所有权不能为空', trigger: 'change' }],
  changeReason: [{ required: true, message: '变更原因不能为空', trigger: 'blur' }],
}

function open(row: Mold) {
  visible.value = true
  mold.value = row
  Object.assign(form, {
    ownershipType: row.ownershipType || 'COMPANY',
    ownerPartyType: row.ownerPartyType,
    ownerPartyId: row.ownerPartyId,
    ownerPartyName: row.ownerPartyName,
    assetId: row.assetId,
    changeReason: '',
  })
  formRef.value?.clearValidate()
}

/** 公司所有权清空所有方；非公司所有权清空固定资产（与后端同口径） */
function handleOwnershipChange() {
  if (isCompany.value) {
    form.ownerPartyType = undefined
    form.ownerPartyId = undefined
    form.ownerPartyName = undefined
  } else {
    form.assetId = undefined
  }
}

function submit() {
  formRef.value?.validate((valid: boolean) => {
    if (!valid) return
    if (!isCompany.value) {
      if (!form.ownerPartyType) {
        proxy?.$modal.msgError('请选择所有方类型')
        return
      }
      if (!form.ownerPartyId || !String(form.ownerPartyId).trim()) {
        proxy?.$modal.msgError('请填写所有方ID')
        return
      }
    }
    submitting.value = true
    changeMoldOwnership(mold.value.id!, {
      ...form,
      changeReason: form.changeReason.trim(),
      ownerPartyId: isCompany.value ? undefined : String(form.ownerPartyId).trim(),
    })
      .then(() => {
        proxy?.$modal.msgSuccess('所有权变更成功')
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
  <el-dialog v-model="visible" title="所有权变更" width="560px" append-to-body destroy-on-close>
    <el-alert type="warning" :closable="false" show-icon style="margin-bottom: 14px">
      <template #title>
        当前：{{ mold.moldCode }} {{ mold.moldName }}。离开「公司」时固定资产关联会被清空；变更留痕写入状态日志。
      </template>
    </el-alert>
    <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
      <el-form-item label="所有权" prop="ownershipType">
        <el-select v-model="form.ownershipType" placeholder="请选择所有权" style="width: 100%" @change="handleOwnershipChange">
          <el-option v-for="item in erp_mold_ownership" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item v-if="isCompany" label="固定资产ID" prop="assetId">
        <el-input v-model="form.assetId" placeholder="可选，关联资产主档ID" />
      </el-form-item>
      <template v-else>
        <el-form-item label="所有方类型" prop="ownerPartyType">
          <el-select v-model="form.ownerPartyType" placeholder="请选择所有方类型" style="width: 100%">
            <el-option label="客户" value="CUSTOMER" />
            <el-option label="供应商" value="SUPPLIER" />
          </el-select>
        </el-form-item>
        <el-form-item label="所有方ID" prop="ownerPartyId">
          <el-input v-model="form.ownerPartyId" placeholder="客户/供应商主档ID（字符串）" />
        </el-form-item>
        <el-form-item label="所有方名称" prop="ownerPartyName">
          <el-input v-model="form.ownerPartyName" placeholder="名称快照" maxlength="150" />
        </el-form-item>
      </template>
      <el-form-item label="变更原因" prop="changeReason">
        <el-input v-model="form.changeReason" type="textarea" :rows="3" maxlength="200" show-word-limit placeholder="如：模具转售给客户 XX" />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="submit">确定</el-button>
    </template>
  </el-dialog>
</template>
