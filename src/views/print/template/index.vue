<script setup lang="ts" name="PrintTemplateList">
/**
 * 打印模板列表（受控文件：草稿 → 已批准 → 已作废）
 *
 * - 同编码只允许一个草稿；批准时服务端自动作废旧批准版
 * - 升版=以现有版本为底稿复制新草稿，历史版本永久保留
 */
import type { PrintTemplate, PrintTemplateQueryParams } from '@/types/api/print/template'
import { PRINT_BIZ_TYPES } from '@/types/api/print/template'
import type { ErpFilterField, ErpListColumn, ErpListQueryParams, ErpStatusTagConfig } from '@/components/Erp/types/query-list'
import { approveTemplate, copyTemplateVersion, delTemplate, listTemplate } from '@/api/print/template'
import { checkPermi } from '@/utils/permission'
import { useErpHotkeys } from '@/composables/useErpHotkeys'
import ErpQueryListPage from '@/components/Erp/ErpQueryListPage.vue'
import TemplateFormDialog from './TemplateFormDialog.vue'
import PrintDesignerDialog from '@/components/PrintDesigner/PrintDesignerDialog.vue'

const { proxy } = getCurrentInstance()

const list = ref<PrintTemplate[]>([])
const loading = ref(false)
const total = ref(0)
const formDialogRef = ref()
const designerRef = ref()
const query = reactive<PrintTemplateQueryParams>({
  pageNum: 1,
  pageSize: 20
})

const STAT_MAP: Record<string, ErpStatusTagConfig> = {
  '0': { label: '草稿', theme: 'draft' },
  '1': { label: '已批准', theme: 'approved' },
  '2': { label: '已作废', theme: 'danger' }
}

const TYPE_MAP: Record<string, ErpStatusTagConfig> = {
  H: { label: 'XHTML', theme: 'approved' },
  D: { label: 'Word', theme: 'pending' }
}

const BIZ_MAP: Record<string, ErpStatusTagConfig> = Object.fromEntries(
  PRINT_BIZ_TYPES.map((item) => [item.value, { label: item.label, theme: 'approved' as const }])
)

const filterFields = computed<ErpFilterField[]>(() => [
  { prop: 'templateCode', label: '模板编码', type: 'text', primary: true, width: 180 },
  { prop: 'templateName', label: '模板名称', type: 'text', primary: true, width: 190 },
  {
    prop: 'bizType',
    label: '业务类型',
    type: 'select',
    primary: true,
    width: 140,
    options: PRINT_BIZ_TYPES.map((item) => ({ label: item.label, value: item.value }))
  },
  {
    prop: 'stat',
    label: '状态',
    type: 'select',
    width: 120,
    options: Object.entries(STAT_MAP).map(([value, cfg]) => ({ label: cfg.label, value }))
  }
])

const columns: ErpListColumn[] = [
  { prop: 'templateCode', label: '模板编码', type: 'docNo', width: 200 },
  { prop: 'templateName', label: '模板名称', minWidth: 200 },
  { prop: 'bizType', label: '业务类型', type: 'status', width: 120, align: 'center', statusMap: BIZ_MAP },
  { prop: 'templateType', label: '模板类型', type: 'status', width: 110, align: 'center', statusMap: TYPE_MAP },
  { prop: 'version', label: '版本', type: 'number', width: 80, align: 'center' },
  { prop: 'paperSize', label: '纸张规格', minWidth: 140 },
  { prop: 'stat', label: '状态', type: 'status', width: 100, align: 'center', statusMap: STAT_MAP },
  { prop: 'effectiveDate', label: '生效日期', type: 'date', width: 110 },
  { prop: 'updateBy', label: '修改人', width: 110 },
  { prop: 'gmtModified', label: '修改时间', type: 'date', width: 160 }
]

function getList(): void {
  loading.value = true
  listTemplate(query)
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
  query.templateCode = (params.templateCode as string) || undefined
  query.templateName = (params.templateName as string) || undefined
  query.bizType = (params.bizType as string) || undefined
  query.stat = (params.stat as string) || undefined
  getList()
}

function handleAdd(): void {
  formDialogRef.value?.open()
}

function handleView(row: PrintTemplate): void {
  formDialogRef.value?.open(row, true)
}

function handleEdit(row: PrintTemplate): void {
  formDialogRef.value?.open(row)
}

function handleDesign(row: PrintTemplate): void {
  designerRef.value?.open(row.id)
}

function handleApprove(row: PrintTemplate): void {
  proxy.$modal
    .confirm(`是否批准模板「${row.templateName}」v${row.version}？批准后同编码旧版本自动作废，业务打印立即切换新版本。`)
    .then(() => approveTemplate(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('已批准')
      getList()
    })
    .catch(() => {})
}

function handleCopy(row: PrintTemplate): void {
  proxy.$modal
    .confirm(`是否以「${row.templateName}」v${row.version} 为底稿创建新草稿？新版本号由服务端生成。`)
    .then(() => copyTemplateVersion(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('已生成新草稿')
      getList()
    })
    .catch(() => {})
}

function handleDelete(row: PrintTemplate): void {
  proxy.$modal
    .confirm(`是否删除模板草稿「${row.templateName}」v${row.version}？已批准/已作废版本不可删除。`)
    .then(() => delTemplate(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('删除成功')
      getList()
    })
    .catch(() => {})
}

getList()

useErpHotkeys({
  onNew: () => handleAdd(),
  canNew: () => checkPermi(['print:template:add'])
})
</script>

<template>
  <div class="app-container">
    <ErpQueryListPage
      title="打印模板"
      storage-key="print-template-list"
      :filter-fields="filterFields"
      :columns="columns"
      :rows="list"
      :total-count="total"
      :loading="loading"
      :page-sizes="[20, 50, 100]"
      :default-page-size="20"
      :show-selection="false"
      :show-action-column="true"
      :action-column-width="320"
      :show-summary="false"
      :open-drawer-on-doc-click="false"
      @query-change="handleQueryChange"
      @doc-click="handleView"
    >
      <template #toolbar-right>
        <el-button type="primary" plain icon="Plus" @click="handleAdd" v-hasPermi="['print:template:add']">新增</el-button>
      </template>

      <template #row-actions="{ row }">
        <el-button link type="primary" icon="View" @click="handleView(row)" v-hasPermi="['print:template:query']">查看</el-button>
        <el-button
          v-if="row.stat === '0'"
          link
          type="primary"
          icon="Brush"
          @click="handleDesign(row)"
          v-hasPermi="['print:template:edit']"
        >
          设计
        </el-button>
        <el-button
          v-if="row.stat === '0'"
          link
          type="primary"
          icon="Edit"
          @click="handleEdit(row)"
          v-hasPermi="['print:template:edit']"
        >
          编辑
        </el-button>
        <el-button
          v-if="row.stat === '0'"
          link
          type="success"
          icon="Select"
          @click="handleApprove(row)"
          v-hasPermi="['print:template:approve']"
        >
          批准
        </el-button>
        <el-button link type="warning" icon="CopyDocument" @click="handleCopy(row)" v-hasPermi="['print:template:add']">
          升版
        </el-button>
        <el-button
          v-if="row.stat === '0'"
          link
          type="danger"
          icon="Delete"
          @click="handleDelete(row)"
          v-hasPermi="['print:template:remove']"
        >
          删除
        </el-button>
      </template>
    </ErpQueryListPage>

    <TemplateFormDialog ref="formDialogRef" @success="getList" />
    <PrintDesignerDialog ref="designerRef" @saved="getList" />
  </div>
</template>
