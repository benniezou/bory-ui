<script setup lang="ts" name="MoldFileDialog">
/**
 * 附件上传弹窗
 *
 * - 文件本体走项目通用上传接口 /common/upload，本弹窗只登记元数据
 * - 上传成功后可在详情「附件」tab 下载；删除为物理删除（不删磁盘文件）
 */
import type { UploadFileResult } from '@/types/api/common'
import type { MoldFileForm } from '@/types/api/mes/tooling/mold/mold'
import { MOLD_FILE_CATEGORY_LABELS } from '@/types/api/mes/tooling/mold/mold'
import { addMoldFile } from '@/api/mes/tooling/mold/mold'
import { getToken } from '@/utils/auth'

const emit = defineEmits<{ success: [] }>()

const { proxy } = getCurrentInstance()

const visible = ref(false)
const submitting = ref(false)
const moldId = ref('')
const uploadRef = ref()
const selected = ref<Pick<MoldFileForm, 'fileName' | 'fileUrl' | 'fileType' | 'fileSize'> | null>(null)
const form = reactive<Pick<MoldFileForm, 'fileCategory' | 'versionNo' | 'remark'>>({})

const uploadUrl = import.meta.env.VITE_APP_BASE_API + '/common/upload'
const uploadHeaders = { Authorization: 'Bearer ' + getToken() }

function open(id: string) {
  visible.value = true
  moldId.value = id
  selected.value = null
  Object.assign(form, { fileCategory: undefined, versionNo: '', remark: '' })
  uploadRef.value?.clearFiles()
}

function handleBeforeUpload(file: File): boolean {
  if (file.size / 1024 / 1024 >= 100) {
    proxy?.$modal.msgError('文件大小不能超过 100MB')
    return false
  }
  return true
}

function handleUploadSuccess(res: UploadFileResult, file: any) {
  if (res.code !== 200) {
    proxy?.$modal.msgError(res.msg || '上传失败')
    return
  }
  const name = res.originalFilename || res.newFileName || res.fileName
  selected.value = {
    fileName: name,
    fileUrl: res.fileName,
    fileType: name.includes('.') ? name.split('.').pop() : undefined,
    fileSize: file?.size,
  }
  proxy?.$modal.msgSuccess('文件上传成功，请补充信息后保存')
}

function handleUploadError() {
  proxy?.$modal.msgError('上传文件失败')
}

function handleRemove() {
  selected.value = null
  uploadRef.value?.clearFiles()
}

function submit() {
  if (!selected.value) {
    proxy?.$modal.msgWarning('请先上传文件')
    return
  }
  submitting.value = true
  addMoldFile(moldId.value, {
    fileName: selected.value.fileName,
    fileUrl: selected.value.fileUrl,
    fileType: selected.value.fileType,
    fileSize: selected.value.fileSize,
    fileCategory: form.fileCategory,
    versionNo: form.versionNo,
    remark: form.remark,
  })
    .then(() => {
      proxy?.$modal.msgSuccess('保存成功')
      visible.value = false
      emit('success')
    })
    .finally(() => {
      submitting.value = false
    })
}

defineExpose({ open })
</script>

<template>
  <el-dialog v-model="visible" title="上传附件" width="560px" append-to-body destroy-on-close>
    <el-upload
      ref="uploadRef"
      :action="uploadUrl"
      :headers="uploadHeaders"
      :show-file-list="false"
      :on-success="handleUploadSuccess"
      :on-error="handleUploadError"
      :before-upload="handleBeforeUpload"
    >
      <el-button type="primary" plain icon="Upload">选取文件</el-button>
      <template #tip>
        <div class="el-upload__tip">单文件不超过 100MB；上传成功后仅登记元数据，可在附件列表下载。</div>
      </template>
    </el-upload>
    <div v-if="selected" class="selected-file">
      <span class="selected-file-name">{{ selected.fileName }}</span>
      <el-button link type="danger" @click="handleRemove">移除</el-button>
    </div>
    <el-form label-width="80px" style="margin-top: 12px">
      <el-form-item label="分类">
        <el-select v-model="form.fileCategory" clearable placeholder="可不填" style="width: 100%">
          <el-option v-for="(label, value) in MOLD_FILE_CATEGORY_LABELS" :key="value" :label="label" :value="value" />
        </el-select>
      </el-form-item>
      <el-form-item label="版本号">
        <el-input v-model="form.versionNo" maxlength="50" placeholder="如 V1.0" />
      </el-form-item>
      <el-form-item label="备注">
        <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="500" show-word-limit />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="submit">确定</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.selected-file {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 10px;
  padding: 6px 10px;
  background: #f5f7fa;
  border-radius: 4px;
}
.selected-file-name {
  color: #303133;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
