<template>
  <el-dialog :title="title" v-model="visible" :width="result ? '820px' : '480px'" append-to-body @close="reset">
    <!-- ==================== 上传区 ==================== -->
    <template v-if="!result">
      <el-upload
        ref="uploadRef"
        :limit="1"
        accept=".xlsx, .xls"
        :headers="headers"
        :action="uploadUrl"
        :disabled="uploading"
        :on-progress="handleProgress"
        :on-change="handleFileChange"
        :on-remove="handleFileRemove"
        :on-success="handleSuccess"
        :on-error="handleError"
        :auto-upload="false"
        drag
      >
        <el-icon class="el-icon--upload"><upload-filled /></el-icon>
        <div class="el-upload__text">将文件拖到此处，或<em>点击上传</em></div>
        <template #tip>
          <div class="el-upload__tip text-center">
            <span>仅允许导入 xls、xlsx 格式文件。</span>
            <el-link
              v-if="templateAction"
              type="primary"
              underline="never"
              style="font-size: var(--erp-font-sm); vertical-align: baseline"
              @click="handleDownloadTemplate"
            >
              下载模板
            </el-link>
          </div>
        </template>
      </el-upload>
      <el-alert v-if="hint" :title="hint" type="info" :closable="false" show-icon class="import-hint" />
    </template>

    <!-- ==================== 结果区 ==================== -->
    <template v-else>
      <el-result
        :icon="result.success ? 'success' : 'error'"
        :title="result.success ? '导入成功' : '导入失败，本次未写入任何数据'"
        :sub-title="result.success ? `已将单据写入系统，共 ${result.lineCount ?? 0} 行明细` : '请按下方错误行修正后重新导入'"
      />

      <el-descriptions v-if="result.success" :column="3" border size="small" class="import-summary">
        <el-descriptions-item v-for="field in summaryFields" :key="field.key" :label="field.label">
          {{ result[field.key] ?? '-' }}
        </el-descriptions-item>
      </el-descriptions>

      <template v-if="issues.length">
        <div class="import-issue-head">
          <span>校验明细（{{ issues.length }} 条）</span>
          <el-button size="small" icon="Download" @click="downloadIssues">下载错误行报告</el-button>
        </div>
        <el-table :data="issues" border size="small" max-height="320">
          <el-table-column label="类型" width="72" align="center">
            <template #default="scope">
              <el-tag :type="scope.row.type === '错误' ? 'danger' : 'warning'" effect="plain" size="small">
                {{ scope.row.type }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="Excel行号" prop="rowNo" width="90" align="center" />
          <el-table-column label="物料料号" prop="materialCode" width="150" show-overflow-tooltip>
            <template #default="scope">{{ scope.row.materialCode || '-' }}</template>
          </el-table-column>
          <el-table-column label="说明" prop="reason" min-width="360" show-overflow-tooltip />
        </el-table>
      </template>
    </template>

    <template #footer>
      <div class="dialog-footer">
        <template v-if="result">
          <el-button type="primary" @click="continueImport">继续导入</el-button>
          <el-button @click="visible = false">完 成</el-button>
        </template>
        <template v-else>
          <el-button type="primary" :loading="uploading" @click="submit">开始导入</el-button>
          <el-button @click="visible = false">取 消</el-button>
        </template>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts" name="ResultImportDialog">
/**
 * 结构化结果导入对话框
 *
 * - 后端 importData 返回 { success, lineCount, errors[], warnings[] }，整单原子：
 *   errors 非空时没有任何写入，仅回显逐行错误
 * - 校验通过后可一键导出「错误行报告」（CSV，含行号/物料料号/原因）
 * - 模板下载走后端 importTemplate（POST 文件流）
 */
import { getToken } from '@/utils/auth'

/** 行级问题（错误或提示） */
interface ImportRowIssue {
  rowNo: number
  materialCode?: string
  reason: string
}

/** 后端导入结果 */
interface ImportResult {
  success: boolean
  lineCount?: number
  errors?: ImportRowIssue[]
  warnings?: ImportRowIssue[]
  [key: string]: any
}

const props = defineProps({
  /** 对话框标题 */
  title: {
    type: String,
    default: '数据导入'
  },
  /** 上传接口地址（必传） */
  action: {
    type: String,
    required: true
  },
  /** 模板下载接口地址，不传则不显示下载模板链接 */
  templateAction: {
    type: String,
    default: ''
  },
  /** 模板与报告文件名前缀 */
  templateFileName: {
    type: String,
    default: 'import'
  },
  /** 导入规则说明 */
  hint: {
    type: String,
    default: ''
  },
  /** 成功结果的摘要字段（key 对应后端返回字段） */
  summaryFields: {
    type: Array as PropType<{ label: string; key: string }[]>,
    default: () => []
  }
})

const emit = defineEmits(['success'])

const { proxy } = getCurrentInstance()

const uploadRef = ref<any>()
const visible = ref(false)
const uploading = ref(false)
const selectedFile = ref<any>(null)
const result = ref<ImportResult | null>(null)
const headers = { Authorization: 'Bearer ' + getToken() }

const uploadUrl = computed(() => import.meta.env.VITE_APP_BASE_API + props.action)

/** 错误 + 提示合并展示 */
const issues = computed(() => {
  if (!result.value) return [] as Array<ImportRowIssue & { type: string }>
  const errors = (result.value.errors || []).map((item: ImportRowIssue) => ({ ...item, type: '错误' }))
  const warnings = (result.value.warnings || []).map((item: ImportRowIssue) => ({ ...item, type: '提示' }))
  return [...errors, ...warnings]
})

/** 打开对话框 */
function open(): void {
  visible.value = true
  uploading.value = false
  result.value = null
  nextTick(() => {
    selectedFile.value = null
    uploadRef.value?.clearFiles()
  })
}

function reset(): void {
  uploading.value = false
  selectedFile.value = null
  result.value = null
  uploadRef.value?.clearFiles()
}

/** 下载导入模板（后端为 POST 文件流） */
function handleDownloadTemplate(): void {
  proxy.download(props.templateAction, {}, `${props.templateFileName}_${new Date().getTime()}.xlsx`)
}

function handleProgress(): void {
  uploading.value = true
}

function handleFileChange(file: any): void {
  selectedFile.value = file
}

function handleFileRemove(): void {
  selectedFile.value = null
}

/** 上传成功：保留对话框回显结构化结果 */
function handleSuccess(response: any): void {
  uploading.value = false
  uploadRef.value?.clearFiles()
  selectedFile.value = null
  if (!response || response.code !== 200) {
    proxy.$modal.msgError(response?.msg || '导入失败，请联系管理员')
    return
  }
  result.value = (response.data || null) as ImportResult | null
  if (!result.value) {
    proxy.$modal.msgError('导入接口未返回结果，请检查后端日志')
    return
  }
  if (result.value.success) {
    emit('success')
  }
}

function handleError(): void {
  uploading.value = false
  proxy.$modal.msgError('上传失败，请检查网络或文件格式')
}

/** 提交上传 */
function submit(): void {
  const file = selectedFile.value
  if (!file || (!file.name.toLowerCase().endsWith('.xls') && !file.name.toLowerCase().endsWith('.xlsx'))) {
    proxy.$modal.msgError('请选择后缀为 “xls”或“xlsx”的文件。')
    return
  }
  uploading.value = true
  uploadRef.value.submit()
}

/** 继续导入：清空结果回到上传态 */
function continueImport(): void {
  result.value = null
  nextTick(() => {
    selectedFile.value = null
    uploadRef.value?.clearFiles()
  })
}

/** 导出错误行报告（CSV，带 BOM 便于 Excel 直接打开） */
function downloadIssues(): void {
  if (!issues.value.length) return
  const escape = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`
  const rows = [
    ['类型', 'Excel行号', '物料料号', '说明'],
    ...issues.value.map((item: ImportRowIssue & { type: string }) => [item.type, item.rowNo, item.materialCode || '', item.reason])
  ]
  const csv = '\uFEFF' + rows.map((row) => row.map(escape).join(',')).join('\r\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${props.templateFileName}_错误行_${new Date().getTime()}.csv`
  link.click()
  URL.revokeObjectURL(url)
}

defineExpose({ open })
</script>

<style scoped>
.import-hint {
  margin-top: 12px;
}
.import-summary {
  margin-bottom: 12px;
}
.import-issue-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin: 4px 0 8px;
  font-size: 13px;
  color: var(--el-text-color-regular);
}
</style>
