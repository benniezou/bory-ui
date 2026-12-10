<script setup lang="ts" name="PrintPrinterList">
/**
 * 打印机管理
 *
 * - 打印机编码唯一；默认打印机只能有一台（服务端互斥）
 * - 代理/心跳字段为本地打印代理（下一阶段）预留
 */
import type { PrintPrinter, PrintPrinterQueryParams } from '@/types/api/print/printer'
import type { ErpFilterField, ErpListColumn, ErpListQueryParams, ErpStatusTagConfig } from '@/components/Erp/types/query-list'
import { addPrinter, delPrinter, listPrinter, updatePrinter } from '@/api/print/printer'
import { checkPermi } from '@/utils/permission'
import { useErpHotkeys } from '@/composables/useErpHotkeys'
import ErpQueryListPage from '@/components/Erp/ErpQueryListPage.vue'

const { proxy } = getCurrentInstance()

const list = ref<PrintPrinter[]>([])
const loading = ref(false)
const total = ref(0)
const dialogVisible = ref(false)
const submitting = ref(false)
const formRef = ref()
const form = ref<PrintPrinter>({})
const isEdit = computed(() => !!form.value.id)

const query = reactive<PrintPrinterQueryParams>({
  pageNum: 1,
  pageSize: 20
})

const rules = reactive({
  printerCode: [{ required: true, message: '打印机编码不能为空', trigger: 'blur' }],
  printerName: [{ required: true, message: '打印机名称不能为空', trigger: 'blur' }]
})

const CONN_MAP: Record<string, ErpStatusTagConfig> = {
  LOCAL: { label: '本机', theme: 'approved' },
  SHARE: { label: '共享', theme: 'pending' },
  NETWORK: { label: '网络', theme: 'completed' }
}

const STATUS_MAP: Record<string, ErpStatusTagConfig> = {
  '0': { label: '启用', theme: 'approved' },
  '1': { label: '停用', theme: 'danger' }
}

const DEFAULT_MAP: Record<string, ErpStatusTagConfig> = {
  '1': { label: '是', theme: 'approved' },
  '0': { label: '否', theme: 'draft' }
}

const filterFields = computed<ErpFilterField[]>(() => [
  { prop: 'printerCode', label: '打印机编码', type: 'text', primary: true, width: 170 },
  { prop: 'printerName', label: '打印机名称', type: 'text', primary: true, width: 190 },
  {
    prop: 'connectionType',
    label: '连接方式',
    type: 'select',
    width: 130,
    options: Object.entries(CONN_MAP).map(([value, cfg]) => ({ label: cfg.label, value }))
  },
  {
    prop: 'status',
    label: '状态',
    type: 'select',
    width: 110,
    options: Object.entries(STATUS_MAP).map(([value, cfg]) => ({ label: cfg.label, value }))
  }
])

const columns: ErpListColumn[] = [
  { prop: 'printerCode', label: '打印机编码', type: 'docNo', width: 190 },
  { prop: 'printerName', label: '打印机名称', minWidth: 190 },
  { prop: 'connectionType', label: '连接方式', type: 'status', width: 110, align: 'center', statusMap: CONN_MAP },
  { prop: 'printerAddr', label: '打印机地址', minWidth: 180 },
  { prop: 'agentCode', label: '所属代理', width: 130 },
  { prop: 'location', label: '安装位置', minWidth: 150 },
  { prop: 'isDefault', label: '默认', type: 'status', width: 90, align: 'center', statusMap: DEFAULT_MAP },
  { prop: 'status', label: '状态', type: 'status', width: 100, align: 'center', statusMap: STATUS_MAP },
  { prop: 'lastHeartbeat', label: '最近心跳', width: 160 }
]

function getList(): void {
  loading.value = true
  listPrinter(query)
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
  query.printerCode = (params.printerCode as string) || undefined
  query.printerName = (params.printerName as string) || undefined
  query.connectionType = (params.connectionType as string) || undefined
  query.status = (params.status as string) || undefined
  getList()
}

function handleAdd(): void {
  form.value = { connectionType: 'LOCAL', isDefault: '0', status: '0' }
  dialogVisible.value = true
  nextTick(() => formRef.value?.clearValidate())
}

function handleEdit(row: PrintPrinter): void {
  form.value = { ...row }
  dialogVisible.value = true
  nextTick(() => formRef.value?.clearValidate())
}

function submit(): void {
  formRef.value?.validate((valid: boolean) => {
    if (!valid) return
    submitting.value = true
    const action = isEdit.value ? updatePrinter(form.value) : addPrinter(form.value)
    action
      .then(() => {
        proxy.$modal.msgSuccess(isEdit.value ? '修改成功' : '新增成功')
        dialogVisible.value = false
        getList()
      })
      .finally(() => {
        submitting.value = false
      })
  })
}

function handleDelete(row: PrintPrinter): void {
  proxy.$modal
    .confirm(`是否删除打印机「${row.printerName}」？`)
    .then(() => delPrinter(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('删除成功')
      getList()
    })
    .catch(() => {})
}

getList()

useErpHotkeys({
  onNew: () => handleAdd(),
  canNew: () => checkPermi(['print:printer:add'])
})
</script>

<template>
  <div class="app-container">
    <ErpQueryListPage
      title="打印机管理"
      storage-key="print-printer-list"
      :filter-fields="filterFields"
      :columns="columns"
      :rows="list"
      :total-count="total"
      :loading="loading"
      :page-sizes="[20, 50, 100]"
      :default-page-size="20"
      :show-selection="false"
      :show-action-column="true"
      :action-column-width="170"
      :show-summary="false"
      :open-drawer-on-doc-click="false"
      @query-change="handleQueryChange"
    >
      <template #toolbar-right>
        <el-button type="primary" plain icon="Plus" @click="handleAdd" v-hasPermi="['print:printer:add']">新增</el-button>
      </template>

      <template #row-actions="{ row }">
        <el-button link type="primary" icon="Edit" @click="handleEdit(row)" v-hasPermi="['print:printer:edit']">修改</el-button>
        <el-button link type="danger" icon="Delete" @click="handleDelete(row)" v-hasPermi="['print:printer:remove']">删除</el-button>
      </template>
    </ErpQueryListPage>

    <el-dialog
      v-model="dialogVisible"
      :title="isEdit ? '修改打印机' : '新增打印机'"
      width="620px"
      append-to-body
      :close-on-click-modal="false"
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="打印机编码" prop="printerCode">
              <el-input v-model="form.printerCode" :disabled="isEdit" placeholder="如 HP_M404_01" maxlength="64" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="打印机名称" prop="printerName">
              <el-input v-model="form.printerName" placeholder="如 车间标签打印机" maxlength="128" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="连接方式">
              <el-select v-model="form.connectionType" style="width: 100%">
                <el-option v-for="(cfg, value) in CONN_MAP" :key="value" :label="cfg.label" :value="value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="所属代理">
              <el-input v-model="form.agentCode" placeholder="本地打印代理编码（可空）" maxlength="64" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="打印机地址">
              <el-input v-model="form.printerAddr" placeholder="本机名 / \\共享路径 / IP:PORT" maxlength="255" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="安装位置">
              <el-input v-model="form.location" placeholder="如 二号车间" maxlength="128" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="默认打印机">
              <el-select v-model="form.isDefault" style="width: 100%">
                <el-option label="否" value="0" />
                <el-option label="是" value="1" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="状态">
              <el-select v-model="form.status" style="width: 100%">
                <el-option label="启用" value="0" />
                <el-option label="停用" value="1" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="备注">
              <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="500" />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>
