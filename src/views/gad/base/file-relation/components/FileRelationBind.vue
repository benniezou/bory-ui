<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import { bindFileRelations } from '@/api/gad/base/file-relation'
import type { FileRelationItemPayload } from '@/types/gad/base/file-relation'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

/**
 * 附件批量绑定抽屉。
 *
 * - 业务域/对象类型/对象ID 必填；附件列表至少一项；
 * - 后端按 (company, businessDomain, businessType, businessId, fileId, fileVersion) 唯一校验，
 *   同批重复或库内已存在都会拒绝；fileVersion 缺省 1、isCover 缺省 0；
 * - 文件大小选填，非负整数（字节）。
 */
const props = defineProps<{
  modelValue: boolean
  companyId: string
}>()

const emit = defineEmits<{
  'update:modelValue': [visible: boolean]
  saved: []
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value)
})

interface BindFileRow {
  uid: number
  fileId: string
  fileCategory: string
  fileName: string
  fileExtension: string
  mimeType: string
  fileSize: string
  fileVersion: number
  isCover: number
}

interface BindFormModel {
  businessDomain: string
  businessType: string
  businessId: string
  files: BindFileRow[]
}

const submitting = ref(false)
let uidSeed = 0

function nextUid(): number {
  uidSeed += 1
  return uidSeed
}

function newFileRow(): BindFileRow {
  return {
    uid: nextUid(),
    fileId: '',
    fileCategory: '',
    fileName: '',
    fileExtension: '',
    mimeType: '',
    fileSize: '',
    fileVersion: 1,
    isCover: 0
  }
}

const form = reactive<BindFormModel>({
  businessDomain: '',
  businessType: '',
  businessId: '',
  files: [newFileRow()]
})

function resetForm(): void {
  form.businessDomain = ''
  form.businessType = ''
  form.businessId = ''
  form.files = [newFileRow()]
}

watch(
  () => props.modelValue,
  (isVisible: boolean) => {
    if (isVisible) {
      resetForm()
    }
  },
  { immediate: true }
)

function errorText(error: unknown, fallback: string): string {
  const normalized = normalizeError(error)
  const message = normalized.message || fallback
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

function addFileRow(): void {
  form.files.push(newFileRow())
}

function removeFileRow(uid: number): void {
  if (form.files.length <= 1) {
    ElMessage.warning('至少保留一个附件')
    return
  }
  form.files = form.files.filter((item: BindFileRow) => item.uid !== uid)
}

function validate(): string | null {
  const businessDomain = form.businessDomain.trim()
  const businessType = form.businessType.trim()
  const businessId = form.businessId.trim()
  if (businessDomain === '') return '请输入业务域'
  if (businessDomain.length > 40) return '业务域不能超过 40 个字符'
  if (businessType === '') return '请输入业务对象类型'
  if (businessType.length > 80) return '业务对象类型不能超过 80 个字符'
  if (businessId === '') return '请输入业务对象ID'
  if (!/^\d+$/.test(businessId)) return '业务对象ID必须为数字'
  if (form.files.length === 0) return '请至少绑定一个附件'
  const seen = new Set<string>()
  for (let index = 0; index < form.files.length; index += 1) {
    const item = form.files[index]
    const prefix = `第 ${index + 1} 个附件`
    const fileId = item.fileId.trim()
    const fileCategory = item.fileCategory.trim()
    const fileName = item.fileName.trim()
    const fileExtension = item.fileExtension.trim()
    const mimeType = item.mimeType.trim()
    const fileSize = item.fileSize.trim()
    const fileVersion = Number(item.fileVersion)
    const isCover = Number(item.isCover)
    if (fileId === '') return `${prefix}：文件ID不能为空`
    if (!/^\d+$/.test(fileId)) return `${prefix}：文件ID必须为数字`
    if (fileCategory === '') return `${prefix}：附件分类不能为空`
    if (fileCategory.length > 40) return `${prefix}：附件分类不能超过 40 个字符`
    if (fileName === '') return `${prefix}：文件名称不能为空`
    if (fileName.length > 255) return `${prefix}：文件名称不能超过 255 个字符`
    if (fileExtension.length > 30) return `${prefix}：文件扩展名不能超过 30 个字符`
    if (mimeType.length > 120) return `${prefix}：MIME 类型不能超过 120 个字符`
    if (fileSize !== '' && !/^\d+$/.test(fileSize)) {
      return `${prefix}：文件大小必须为非负整数（字节）`
    }
    if (!Number.isInteger(fileVersion) || fileVersion < 1) {
      return `${prefix}：附件版本必须为大于 0 的整数`
    }
    if (isCover !== 0 && isCover !== 1) {
      return `${prefix}：是否封面只能为 0 或 1`
    }
    const uniqueKey = `${fileId}:${fileVersion}`
    if (seen.has(uniqueKey)) {
      return `${prefix}：与前面附件存在相同 fileId+版本（${fileId} / v${fileVersion}），请调整版本或移除`
    }
    seen.add(uniqueKey)
  }
  return null
}

async function submit(): Promise<void> {
  if (submitting.value) return
  if (!props.companyId) {
    ElMessage.warning('缺少公司上下文，无法绑定附件')
    return
  }
  const validationError = validate()
  if (validationError !== null) {
    ElMessage.warning(validationError)
    return
  }
  const files: FileRelationItemPayload[] = form.files.map((item: BindFileRow) => {
    const fileExtension = item.fileExtension.trim()
    const mimeType = item.mimeType.trim()
    const fileSize = item.fileSize.trim()
    return {
      fileId: item.fileId.trim(),
      fileCategory: item.fileCategory.trim(),
      fileName: item.fileName.trim(),
      fileExtension: fileExtension === '' ? null : fileExtension,
      mimeType: mimeType === '' ? null : mimeType,
      fileSize: fileSize === '' ? null : Number(fileSize),
      fileVersion: Number(item.fileVersion),
      isCover: Number(item.isCover) === 1 ? 1 : 0
    }
  })
  submitting.value = true
  try {
    await bindFileRelations({
      companyId: props.companyId,
      businessDomain: form.businessDomain.trim(),
      businessType: form.businessType.trim(),
      businessId: form.businessId.trim(),
      files
    })
    ElMessage.success(`附件绑定成功，共绑定 ${files.length} 个附件`)
    emit('saved')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, '附件绑定失败'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-drawer
    v-model="visible"
    title="绑定业务附件"
    size="880px"
    append-to-body
    :close-on-click-modal="false"
  >
    <div class="bind">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="bind__alert"
        title="按 (业务域, 业务对象类型, 业务对象ID, 文件ID, 文件版本) 唯一绑定；同批重复或已存在都会被后端拒绝。新绑定关系状态为 ACTIVE。"
      />

      <el-form label-width="120px" class="bind__base" @submit.prevent="submit">
        <el-form-item label="所属公司">
          <el-input :model-value="companyId || '—'" disabled />
        </el-form-item>
        <el-form-item label="业务域" required>
          <el-input
            v-model="form.businessDomain"
            maxlength="40"
            placeholder="如 GAD-01"
            style="width: 300px"
          />
        </el-form-item>
        <el-form-item label="业务对象类型" required>
          <el-input
            v-model="form.businessType"
            maxlength="80"
            placeholder="如 CONTRACT / PURCHASE_ORDER"
            style="width: 300px"
          />
        </el-form-item>
        <el-form-item label="业务对象ID" required>
          <el-input
            v-model="form.businessId"
            maxlength="19"
            placeholder="数字ID"
            style="width: 300px"
          />
        </el-form-item>
      </el-form>

      <div class="bind__files-head">
        <h4>附件列表（{{ form.files.length }}）</h4>
        <el-button type="primary" plain size="small" @click="addFileRow">新增附件</el-button>
      </div>

      <div v-for="(item, index) in form.files" :key="item.uid" class="bind__file-card">
        <div class="bind__file-head">
          <span>第 {{ Number(index) + 1 }} 个附件</span>
          <el-button
            link
            type="danger"
            size="small"
            :disabled="form.files.length <= 1"
            @click="removeFileRow(item.uid)"
          >
            移除
          </el-button>
        </div>
        <div class="bind__grid">
          <el-form-item label="文件ID" required class="bind__item">
            <el-input v-model="item.fileId" maxlength="19" placeholder="统一文件服务文件ID（数字）" />
          </el-form-item>
          <el-form-item label="附件分类" required class="bind__item">
            <el-input v-model="item.fileCategory" maxlength="40" placeholder="如 CONTRACT_SCAN" />
          </el-form-item>
          <el-form-item label="文件名称" required class="bind__item">
            <el-input v-model="item.fileName" maxlength="255" placeholder="原始文件名称" />
          </el-form-item>
          <el-form-item label="文件扩展名" class="bind__item">
            <el-input v-model="item.fileExtension" maxlength="30" placeholder="选填，如 pdf" />
          </el-form-item>
          <el-form-item label="MIME 类型" class="bind__item">
            <el-input v-model="item.mimeType" maxlength="120" placeholder="选填，如 application/pdf" />
          </el-form-item>
          <el-form-item label="文件大小(字节)" class="bind__item">
            <el-input v-model="item.fileSize" maxlength="19" placeholder="选填，非负整数" />
          </el-form-item>
          <el-form-item label="附件版本" required class="bind__item">
            <el-input-number
              v-model="item.fileVersion"
              :min="1"
              :step="1"
              :precision="0"
              controls-position="right"
              style="width: 100%"
            />
          </el-form-item>
          <el-form-item label="是否封面" class="bind__item">
            <el-select v-model="item.isCover" style="width: 100%">
              <el-option :value="0" label="否" />
              <el-option :value="1" label="是" />
            </el-select>
          </el-form-item>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="bind__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          确认绑定
        </el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.bind {
  padding: 0 12px;
}

.bind__alert {
  margin-bottom: 12px;
}

.bind__base {
  margin-bottom: 4px;
}

.bind__files-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 8px 0;
}

.bind__files-head h4 {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
}

.bind__file-card {
  margin-bottom: 12px;
  padding: 10px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
}

.bind__file-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
  font-size: 13px;
  font-weight: 600;
}

.bind__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: 16px;
}

.bind__item {
  margin-bottom: 10px;
}

.bind__item :deep(.el-form-item__label) {
  width: 110px;
}

.bind__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
