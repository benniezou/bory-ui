<script setup lang="ts" name="MoldSiteDialog">
/**
 * 位置移动弹窗（受保护操作）
 *
 * - 地点走 GET /site/selectable?onlyEnabled=true，名称快照由后端按全路径回填
 * - 变更原因必填，后端写 mold_location_log（前后地点 + 原因）
 */
import type { Mold, MoldSiteChangeForm } from '@/types/api/mes/tooling/mold/mold'
import type { SiteNode } from '@/types/api/gad/site'
import { changeMoldSite } from '@/api/mes/tooling/mold/mold'
import { querySelectableSites } from '@/api/gad/site'

const emit = defineEmits<{ success: [] }>()

const { proxy } = getCurrentInstance()

const visible = ref(false)
const submitting = ref(false)
const formRef = ref()
const mold = ref<Mold>({})
const siteOptions = ref<SiteNode[]>([])
const form = reactive<MoldSiteChangeForm>({ siteId: '', changeReason: '' })

const rules = {
  siteId: [{ required: true, message: '存放地点不能为空', trigger: 'change' }],
  changeReason: [{ required: true, message: '变更原因不能为空', trigger: 'blur' }],
}

function open(row: Mold) {
  visible.value = true
  mold.value = row
  Object.assign(form, { siteId: '', changeReason: '' })
  formRef.value?.clearValidate()
  if (siteOptions.value.length === 0) {
    querySelectableSites({ onlyEnabled: true }).then((res) => {
      siteOptions.value = res.data || []
    })
  }
}

function submit() {
  formRef.value?.validate((valid: boolean) => {
    if (!valid) return
    submitting.value = true
    changeMoldSite(mold.value.id!, { siteId: form.siteId, changeReason: form.changeReason.trim() })
      .then(() => {
        proxy?.$modal.msgSuccess('位置移动成功')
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
  <el-dialog v-model="visible" title="位置移动" width="560px" append-to-body destroy-on-close>
    <el-alert type="info" :closable="false" show-icon style="margin-bottom: 14px">
      <template #title>当前地点：{{ mold.siteName || '未设置' }}。移动留痕写入位置历史（前后地点与原因）。</template>
    </el-alert>
    <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
      <el-form-item label="新存放地点" prop="siteId">
        <el-tree-select
          v-model="form.siteId"
          :data="siteOptions"
          :props="{ label: 'siteName', value: 'id', children: 'children' }"
          node-key="id"
          check-strictly
          filterable
          clearable
          placeholder="请选择启用中的地点"
          style="width: 100%"
        />
      </el-form-item>
      <el-form-item label="变更原因" prop="changeReason">
        <el-input v-model="form.changeReason" type="textarea" :rows="3" maxlength="200" show-word-limit placeholder="如：产线调整，移至 B 车间模具库" />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="submit">确定</el-button>
    </template>
  </el-dialog>
</template>
