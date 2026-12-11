<script setup lang="ts" name="PrintJobList">
/**
 * 打印任务列表
 *
 * - 新建任务只允许选择「已批准」模板；模板编码/版本由服务端快照，后续升版不影响已建任务
 * - 任务状态：0待打印 → 1已发送 → 2成功 / 3失败；4已取消
 * - 上报/重打由打印代理或管理员操作；页面提供手动入口
 */
import type { AjaxResult } from '@/types/api/common'
import type { PrintJob, PrintJobQueryParams } from '@/types/api/print/job'
import type { PrintTemplate } from '@/types/api/print/template'
import { PRINT_BIZ_TYPES } from '@/types/api/print/template'
import type { PrintPrinter } from '@/types/api/print/printer'
import type { ErpFilterField, ErpListColumn, ErpListQueryParams, ErpStatusTagConfig } from '@/components/Erp/types/query-list'
import { addJob, cancelJob, downloadJobPdf, getJob, listJob, renderJob, reprintJob, reportJob } from '@/api/print/job'
import { listTemplate } from '@/api/print/template'
import { printerOptions } from '@/api/print/printer'
import { checkPermi } from '@/utils/permission'
import { useErpHotkeys } from '@/composables/useErpHotkeys'
import ErpQueryListPage from '@/components/Erp/ErpQueryListPage.vue'

const { proxy } = getCurrentInstance()

const list = ref<PrintJob[]>([])
const loading = ref(false)
const total = ref(0)
const query = reactive<PrintJobQueryParams>({
  pageNum: 1,
  pageSize: 20
})

const activeTemplates = ref<PrintTemplate[]>([])
const printers = ref<PrintPrinter[]>([])

const createVisible = ref(false)
const creating = ref(false)
const createForm = reactive<PrintJob>({ copies: 1 })

const detailVisible = ref(false)
const detail = ref<PrintJob>({})

const STATUS_MAP: Record<string, ErpStatusTagConfig> = {
  '0': { label: '待打印', theme: 'pending' },
  '1': { label: '已发送', theme: 'approved' },
  '2': { label: '成功', theme: 'completed' },
  '3': { label: '失败', theme: 'danger' },
  '4': { label: '已取消', theme: 'draft' }
}

const BIZ_MAP: Record<string, ErpStatusTagConfig> = Object.fromEntries(
  PRINT_BIZ_TYPES.map((item) => [item.value, { label: item.label, theme: 'approved' as const }])
)

const REPRINT_MAP: Record<string, ErpStatusTagConfig> = {
  '1': { label: '重打', theme: 'pending' },
  '0': { label: '首次', theme: 'draft' }
}

const filterFields = computed<ErpFilterField[]>(() => [
  { prop: 'jobNo', label: '任务号', type: 'text', primary: true, width: 170 },
  { prop: 'bizNo', label: '业务单号', type: 'text', primary: true, width: 170 },
  {
    prop: 'status',
    label: '任务状态',
    type: 'select',
    primary: true,
    width: 120,
    options: Object.entries(STATUS_MAP).map(([value, cfg]) => ({ label: cfg.label, value }))
  },
  {
    prop: 'bizType',
    label: '业务类型',
    type: 'select',
    width: 140,
    options: PRINT_BIZ_TYPES.map((item) => ({ label: item.label, value: item.value }))
  },
  { prop: 'templateCode', label: '模板编码', type: 'text', width: 170 },
  {
    prop: 'printerCode',
    label: '打印机',
    type: 'select',
    width: 160,
    options: printers.value.map((item: PrintPrinter) => ({
      label: item.printerName ?? item.printerCode ?? '-',
      value: item.printerCode ?? ''
    }))
  }
])

const columns: ErpListColumn[] = [
  { prop: 'jobNo', label: '任务号', type: 'docNo', width: 190 },
  { prop: 'templateCode', label: '模板编码', width: 170 },
  { prop: 'bizType', label: '业务类型', type: 'status', width: 120, align: 'center', statusMap: BIZ_MAP },
  { prop: 'bizNo', label: '业务单号', minWidth: 160 },
  { prop: 'copies', label: '份数', type: 'number', width: 80, align: 'center' },
  { prop: 'printerCode', label: '打印机', width: 150 },
  { prop: 'status', label: '状态', type: 'status', width: 100, align: 'center', statusMap: STATUS_MAP },
  { prop: 'reprintFlag', label: '重打', type: 'status', width: 90, align: 'center', statusMap: REPRINT_MAP },
  { prop: 'printTime', label: '打印时间', type: 'date', width: 160 },
  { prop: 'createBy', label: '发起人', width: 110 },
  { prop: 'gmtCreate', label: '创建时间', type: 'date', width: 160 }
]

function getList(): void {
  loading.value = true
  listJob(query)
    .then((res) => {
      list.value = res.rows
      total.value = res.total
    })
    .finally(() => {
      loading.value = false
    })
}

function handleQueryChange(params: ErpListQueryParams): void {
  query.pageNum = Number(params.pageNum ?? 1)
  query.pageSize = Number(params.pageSize ?? 20)
  query.jobNo = (params.jobNo as string) || undefined
  query.bizNo = (params.bizNo as string) || undefined
  query.status = (params.status as string) || undefined
  query.bizType = (params.bizType as string) || undefined
  query.templateCode = (params.templateCode as string) || undefined
  query.printerCode = (params.printerCode as string) || undefined
  getList()
}

function loadOptions(): void {
  listTemplate({ pageNum: 1, pageSize: 200, stat: '1' }).then((res) => {
    activeTemplates.value = res.rows
  })
  printerOptions().then((res) => {
    printers.value = res.data || []
  })
}

function handleAdd(): void {
  Object.assign(createForm, {
    id: undefined,
    templateId: undefined,
    templateCode: undefined,
    bizType: undefined,
    bizId: undefined,
    bizNo: undefined,
    paramsJson: undefined,
    copies: 1,
    printerCode: undefined,
    remark: undefined
  })
  createVisible.value = true
  loadOptions()
  printerOptions()
    .then((res) => {
      printers.value = res.data || []
      const preferred = (res.data || []).find((item) => item.isDefault === '1' && item.status === '0')
      if (preferred && !createForm.printerCode) {
        createForm.printerCode = preferred.printerCode
      }
    })
    .catch(() => {})
}

function handleTemplateChange(templateId: string): void {
  const template = activeTemplates.value.find((item: PrintTemplate) => item.id === templateId)
  if (template) {
    createForm.bizType = template.bizType
  }
}

function submitCreate(): void {
  if (!createForm.templateId) {
    proxy.$modal.msgError('请选择打印模板')
    return
  }
  if (createForm.paramsJson) {
    try {
      JSON.parse(createForm.paramsJson)
    } catch {
      proxy.$modal.msgError('渲染参数不是合法 JSON，请检查')
      return
    }
  }
  creating.value = true
  addJob(createForm)
    .then((res) => {
      proxy.$modal.msgSuccess(`已创建打印任务${res.data?.jobNo ? '：' + res.data.jobNo : ''}`)
      createVisible.value = false
      getList()
    })
    .finally(() => {
      creating.value = false
    })
}

function openDetail(row: PrintJob): void {
  detail.value = { ...row }
  detailVisible.value = true
  getJob(row.id!)
    .then((res) => {
      if (res.data) detail.value = res.data
    })
    .catch(() => {})
}

function handleCancel(row: PrintJob): void {
  proxy.$modal
    .prompt('请输入取消原因（可留空）')
    .then((res: { value?: string }) => {
      proxy.$modal
        .confirm(`是否确认取消打印任务「${row.jobNo}」？`)
        .then(() => cancelJob(row.id!, res?.value))
        .then(() => {
          proxy.$modal.msgSuccess('已取消')
          getList()
        })
    })
    .catch(() => {})
}

function handleReportSuccess(row: PrintJob): void {
  proxy.$modal
    .confirm(`确认任务「${row.jobNo}」已打印成功？上报后将归档为成功状态，不可再修改。`)
    .then(() => reportJob(row.id!, { status: '2' }))
    .then(() => {
      proxy.$modal.msgSuccess('已上报成功')
      getList()
    })
    .catch(() => {})
}

function handleReprint(row: PrintJob): void {
  proxy.$modal
    .confirm(`是否重打任务「${row.jobNo}」？将生成一条新任务并回指原任务。`)
    .then(() => reprintJob(row.id!))
    .then((res: AjaxResult<PrintJob>) => {
      proxy.$modal.msgSuccess(`已生成重打任务${res.data?.jobNo ? '：' + res.data.jobNo : ''}`)
      getList()
    })
    .catch(() => {})
}

function handleRender(row: PrintJob): void {
  renderJob(row.id!)
    .then((res) => {
      proxy.$modal.msgSuccess(`PDF 已生成${res.data?.pdfPath ? '：' + res.data.pdfPath : ''}`)
      getList()
    })
    .catch(() => {})
}

function handleDownloadPdf(row: PrintJob): void {
  downloadJobPdf(row.id!, `${row.jobNo || 'print-job'}.pdf`)
}

function statusLabel(status?: string): string {
  return status ? STATUS_MAP[status]?.label ?? status : '-'
}

getList()
loadOptions()

useErpHotkeys({
  onNew: () => handleAdd(),
  canNew: () => checkPermi(['print:job:add'])
})
</script>

<template>
  <div class="app-container">
    <ErpQueryListPage
      title="打印任务"
      storage-key="print-job-list"
      :filter-fields="filterFields"
      :columns="columns"
      :rows="list"
      :total-count="total"
      :loading="loading"
      :page-sizes="[20, 50, 100, 200]"
      :default-page-size="20"
      :show-selection="false"
      :show-action-column="true"
      :action-column-width="330"
      :show-summary="false"
      :open-drawer-on-doc-click="false"
      @query-change="handleQueryChange"
      @doc-click="openDetail"
    >
      <template #toolbar-right>
        <el-button type="primary" plain icon="Plus" @click="handleAdd" v-hasPermi="['print:job:add']">新建打印任务</el-button>
      </template>

      <template #row-actions="{ row }">
        <el-button link type="primary" icon="View" @click="openDetail(row)" v-hasPermi="['print:job:query']">详情</el-button>
        <el-button link type="primary" icon="Printer" @click="handleRender(row)" v-hasPermi="['print:job:render']">生成PDF</el-button>
        <el-button link type="primary" icon="Download" @click="handleDownloadPdf(row)" v-hasPermi="['print:job:download']">
          下载PDF
        </el-button>
        <el-button
          v-if="row.status === '0'"
          link
          type="warning"
          icon="CircleClose"
          @click="handleCancel(row)"
          v-hasPermi="['print:job:cancel']"
        >
          取消
        </el-button>
        <el-button
          v-if="row.status === '0' || row.status === '1'"
          link
          type="success"
          icon="Select"
          @click="handleReportSuccess(row)"
          v-hasPermi="['print:job:report']"
        >
          上报成功
        </el-button>
        <el-button
          v-if="row.status === '2' || row.status === '3' || row.status === '4'"
          link
          type="primary"
          icon="RefreshRight"
          @click="handleReprint(row)"
          v-hasPermi="['print:job:reprint']"
        >
          重打
        </el-button>
      </template>
    </ErpQueryListPage>

    <el-dialog v-model="createVisible" title="新建打印任务" width="680px" append-to-body :close-on-click-modal="false">
      <el-form :model="createForm" label-width="100px">
        <el-form-item label="打印模板" required>
          <el-select
            v-model="createForm.templateId"
            filterable
            placeholder="仅显示已批准模板"
            style="width: 100%"
            @change="handleTemplateChange"
          >
            <el-option
              v-for="t in activeTemplates"
              :key="t.id"
              :label="`${t.templateName}（${t.templateCode} v${t.version}）`"
              :value="t.id!"
            />
          </el-select>
        </el-form-item>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="业务类型">
              <el-select v-model="createForm.bizType" clearable placeholder="默认取模板业务类型" style="width: 100%">
                <el-option v-for="item in PRINT_BIZ_TYPES" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="业务单号">
              <el-input v-model="createForm.bizNo" placeholder="如 PO-20261210-0001" maxlength="64" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="打印份数">
              <el-input-number v-model="createForm.copies" :min="1" :max="99" controls-position="right" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="打印机">
              <el-select v-model="createForm.printerCode" clearable filterable placeholder="默认打印机" style="width: 100%">
                <el-option
                  v-for="p in printers"
                  :key="p.printerCode"
                  :label="`${p.printerName}（${p.printerCode}）`"
                  :value="p.printerCode!"
                  :disabled="p.status !== '0'"
                />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="渲染参数">
          <el-input
            v-model="createForm.paramsJson"
            type="textarea"
            :rows="6"
            placeholder='JSON 对象，如 {"poNo":"PO-20261210-0001","supplier":"昆山高晟"}'
          />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="createForm.remark" type="textarea" :rows="2" maxlength="500" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">取消</el-button>
        <el-button type="primary" :loading="creating" @click="submitCreate">创建任务</el-button>
      </template>
    </el-dialog>

    <el-drawer v-model="detailVisible" title="打印任务详情" size="58%" append-to-body>
      <el-descriptions :column="2" border>
        <el-descriptions-item label="任务号">{{ detail.jobNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="状态">{{ statusLabel(detail.status) }}</el-descriptions-item>
        <el-descriptions-item label="模板">
          {{ detail.templateCode || '-' }}{{ detail.templateVersion ? ` v${detail.templateVersion}` : '' }}
        </el-descriptions-item>
        <el-descriptions-item label="业务类型">
          {{ detail.bizType ? BIZ_MAP[detail.bizType]?.label ?? detail.bizType : '-' }}
        </el-descriptions-item>
        <el-descriptions-item label="业务单号">{{ detail.bizNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="打印份数">{{ detail.copies ?? '-' }}</el-descriptions-item>
        <el-descriptions-item label="打印机">{{ detail.printerCode || '-' }}</el-descriptions-item>
        <el-descriptions-item label="是否重打">{{ detail.reprintFlag === '1' ? '是' : '否' }}</el-descriptions-item>
        <el-descriptions-item label="发起人">{{ detail.createBy || '-' }}</el-descriptions-item>
        <el-descriptions-item label="发起时间">{{ detail.gmtCreate || '-' }}</el-descriptions-item>
        <el-descriptions-item label="打印时间">{{ detail.printTime || '-' }}</el-descriptions-item>
        <el-descriptions-item label="执行代理">{{ detail.agentCode || '-' }}</el-descriptions-item>
        <el-descriptions-item label="失败原因" :span="2">{{ detail.errorMsg || '-' }}</el-descriptions-item>
        <el-descriptions-item label="PDF 归档路径" :span="2">{{ detail.pdfPath || '-' }}</el-descriptions-item>
        <el-descriptions-item label="PDF SHA-256" :span="2">{{ detail.pdfSha256 || '-' }}</el-descriptions-item>
        <el-descriptions-item label="备注" :span="2">{{ detail.remark || '-' }}</el-descriptions-item>
      </el-descriptions>
      <div class="params-title">渲染参数快照</div>
      <pre class="params-json">{{ detail.paramsJson || '（无）' }}</pre>
    </el-drawer>
  </div>
</template>

<style scoped>
.params-title {
  margin: 18px 0 8px;
  font-weight: 600;
}
.params-json {
  margin: 0;
  padding: 12px;
  background: var(--el-fill-color-lighter);
  border-radius: 4px;
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
