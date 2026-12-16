<script setup lang="ts" name="StandardTableDialog">
/**
 * 数据标准 · 登记表（三级树第三级）新增对话框
 *
 * 填写说明：
 * - 表名从所选数据源的远程库实时拉取（getRemoteTables），下拉可搜索
 * - 选中表后自动带出「表注释」
 * - 主键列从远程列信息中挑选（getRemoteTableColumns）
 * - sourceId / stdId 由父级标准项带入
 *
 * 事件：@success — 提交成功后触发（父组件刷新树）
 */
import type { DispatchSourceTable } from '@/types/api/dataproc/dispatch/standard'
import type { RemoteTableInfo, RemoteColumnInfo } from '@/types/api/dataproc/dispatch/source'
import { addStandardTable } from '@/api/dataproc/dispatch/standard'
import { getRemoteTables, getRemoteTableColumns, getRemoteDatabases } from '@/api/dataproc/dispatch/source'

const emit = defineEmits<{ success: [] }>()
const { proxy } = getCurrentInstance()

const visible = ref(false)
const formRef = ref()
const loadingDatabases = ref(false)
const loadingTables = ref(false)
const loadingColumns = ref(false)
const databases = ref<string[]>([])
const selectedDatabase = ref('')
const remoteTables = ref<RemoteTableInfo[]>([])
const pkOptions = ref<RemoteColumnInfo[]>([])

/** 当前标准项带入的上下文 */
const ctx = reactive<{ stdId?: number; name?: string; sourceId?: number }>({})

const form = ref<DispatchSourceTable>({} as DispatchSourceTable)
const rules = reactive({
  code: [{ required: true, message: '请选择表名', trigger: 'change' }]
})

/** 打开对话框：parentStd 提供 sourceId / stdId / name */
function open(parentStd: { id: number; sourceId?: number; name?: string }) {
  ctx.stdId = parentStd.id
  ctx.name = parentStd.name
  ctx.sourceId = parentStd.sourceId
  form.value = {} as DispatchSourceTable
  pkOptions.value = []
  remoteTables.value = []
  selectedDatabase.value = ''
  databases.value = []
  visible.value = true
  if (ctx.sourceId) loadRemoteDatabases()
}

/** 先拉库列表：仅一个库时自动选中并加载表 */
function loadRemoteDatabases() {
  loadingDatabases.value = true
  getRemoteDatabases(ctx.sourceId!).then(res => {
    databases.value = res.data || []
    if (databases.value.length === 1) {
      selectedDatabase.value = databases.value[0]
      loadRemoteTables()
    }
  }).finally(() => { loadingDatabases.value = false })
}

/** 切换数据库：重置表与主键，重新拉表 */
function onDatabaseChange() {
  form.value.code = undefined
  form.value.tableComment = undefined
  form.value.pkColumn = undefined
  remoteTables.value = []
  pkOptions.value = []
  if (ctx.sourceId) loadRemoteTables()
}

function loadRemoteTables() {
  loadingTables.value = true
  getRemoteTables(ctx.sourceId!, selectedDatabase.value || undefined).then(res => {
    remoteTables.value = res.data || []
  }).finally(() => { loadingTables.value = false })
}

/** 选择表名后：带出注释 + 加载主键候选列 */
function onTableChange(tableName: string) {
  const t = remoteTables.value.find((x: RemoteTableInfo) => x.tableName === tableName)
  form.value.tableComment = t?.remarks
  form.value.pkColumn = undefined
  pkOptions.value = []
  if (!ctx.sourceId || !tableName) return
  loadingColumns.value = true
  getRemoteTableColumns(ctx.sourceId, selectedDatabase.value || undefined, tableName).then(res => {
    const cols = res.data || []
    // 主键候选：优先标记 isPk 的列；若无则全部列可选
    const pks = cols.filter(c => c.isPk)
    pkOptions.value = pks.length ? pks : cols
    if (pks.length === 1) form.value.pkColumn = pks[0].columnName
  }).finally(() => { loadingColumns.value = false })
}

function submit() {
  formRef.value.validate((valid: boolean) => {
    if (!valid) return
    const payload: DispatchSourceTable = {
      ...form.value,
      sourceId: ctx.sourceId,
      stdId: ctx.stdId,
      sourceDatabase: selectedDatabase.value || undefined
    }
    addStandardTable(payload).then(() => {
      proxy.$modal.msgSuccess('登记成功')
      visible.value = false
      emit('success')
    })
  })
}

defineExpose({ open })
</script>

<template>
  <el-dialog title="登记数据表" v-model="visible" width="560px" append-to-body>
    <el-alert
      v-if="ctx.name"
      :title="`将登记到标准项：${ctx.name}`"
      type="info" :closable="false" class="mb8"
    />
    <el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
      <el-form-item label="数据库">
        <el-select
          v-model="selectedDatabase"
          placeholder="选择数据库(库/schema)"
          style="width: 100%"
          filterable
          clearable
          :loading="loadingDatabases"
          @change="onDatabaseChange"
        >
          <el-option v-for="db in databases" :key="db" :label="db" :value="db" />
        </el-select>
      </el-form-item>
      <el-form-item label="表名" prop="code">
        <el-select
          v-model="form.code"
          placeholder="从数据源实时拉取，可搜索"
          style="width: 100%"
          filterable
          :loading="loadingTables"
          @change="onTableChange"
        >
          <el-option
            v-for="t in remoteTables"
            :key="t.tableName"
            :label="t.tableName + (t.remarks ? ' — ' + t.remarks : '')"
            :value="t.tableName"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="表注释" prop="tableComment">
        <el-input v-model="form.tableComment" placeholder="选中表后自动带出，可修改" />
      </el-form-item>
      <el-form-item label="主键" prop="pkColumn">
        <el-select
          v-model="form.pkColumn"
          placeholder="选择主键列"
          style="width: 100%"
          filterable
          clearable
          :loading="loadingColumns"
        >
          <el-option v-for="c in pkOptions" :key="c.columnName" :label="c.columnName + ' (' + c.typeName + ')'" :value="c.columnName" />
        </el-select>
      </el-form-item>
    </el-form>
    <template #footer>
      <div class="dialog-footer">
        <el-button type="primary" @click="submit">确 定</el-button>
        <el-button @click="visible = false">取 消</el-button>
      </div>
    </template>
  </el-dialog>
</template>
