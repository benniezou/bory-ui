<script setup lang="ts" name="ProjectDictSetting">
/**
 * 字典维护页（项目基础配置复用）
 *
 * 用于维护项目类型 / 任务分类 / 交付物分类等字典项；
 * 修改即时保存到 system_dict_data，对应业务页刷新后生效。
 */
import type { SysDictData } from '@/types'
import { addData, delData, listData, updateData } from '@/api/system/dict/data'

const props = defineProps<{
  dictType: string
  title: string
  description?: string
}>()

const { proxy } = getCurrentInstance() as any

const loading = ref(false)
const list = ref<SysDictData[]>([])
const total = ref(0)
const query = reactive({ pageNum: 1, pageSize: 10, dictLabel: '', status: undefined as string | undefined })

const dialogVisible = ref(false)
const dialogTitle = ref('新增字典项')
const submitting = ref(false)
const formRef = ref()
const form = reactive<SysDictData>({
  dictType: props.dictType,
  dictLabel: '',
  dictValue: '',
  dictSort: 0,
  status: '0',
  listClass: 'default',
  remark: '',
})
const rules = {
  dictLabel: [{ required: true, message: '请输入字典标签', trigger: 'blur' }],
  dictValue: [{ required: true, message: '请输入字典键值', trigger: 'blur' }],
}

function load() {
  loading.value = true
  listData({ ...query, dictType: props.dictType })
    .then((res) => {
      list.value = res.rows || []
      total.value = res.total || 0
    })
    .finally(() => {
      loading.value = false
    })
}

function handleQuery() {
  query.pageNum = 1
  load()
}

function openDialog(row?: SysDictData) {
  dialogTitle.value = row ? '编辑字典项' : '新增字典项'
  Object.assign(form, {
    dictCode: row?.dictCode,
    dictType: props.dictType,
    dictLabel: row?.dictLabel || '',
    dictValue: row?.dictValue || '',
    dictSort: row?.dictSort ?? (total.value + 1),
    status: row?.status || '0',
    listClass: row?.listClass || 'default',
    remark: row?.remark || '',
  })
  dialogVisible.value = true
  nextTick(() => formRef.value?.clearValidate())
}

function submit() {
  formRef.value
    .validate()
    .catch(() => false)
    .then((valid: boolean) => {
      if (!valid) return
      submitting.value = true
      const request = form.dictCode ? updateData(form) : addData(form)
      request
        .then(() => {
          proxy?.$modal.msgSuccess(form.dictCode ? '字典项已更新' : '字典项已新增')
          dialogVisible.value = false
          load()
        })
        .finally(() => {
          submitting.value = false
        })
    })
}

function handleDelete(row: SysDictData) {
  proxy?.$modal
    .confirm(`确认删除字典项「${row.dictLabel}」？已有业务数据引用该值时会变为未识别编码。`)
    .then(() => delData(row.dictCode!))
    .then(() => {
      proxy?.$modal.msgSuccess('字典项已删除')
      load()
    })
    .catch(() => {})
}

function tagType(value?: string) {
  const allow = ['primary', 'success', 'info', 'warning', 'danger']
  return value && allow.includes(value) ? value : 'info'
}

load()
</script>

<template>
  <div class="app-container">
    <el-alert v-if="description" type="info" :closable="false" show-icon :title="description" class="tip" />
    <div class="page-toolbar">
      <div class="toolbar-left">
        <span class="dict-type">字典类型：{{ dictType }}</span>
        <el-input v-model="query.dictLabel" placeholder="字典标签" clearable style="width: 150px" @keyup.enter="handleQuery" />
        <el-select v-model="query.status" placeholder="全部状态" clearable style="width: 110px">
          <el-option label="正常" value="0" />
          <el-option label="停用" value="1" />
        </el-select>
        <el-button type="primary" @click="handleQuery">查询</el-button>
      </div>
      <el-button type="primary" plain @click="openDialog()">新增{{ title }}</el-button>
    </div>

    <el-table v-loading="loading" :data="list" size="small" border>
      <el-table-column label="标签" min-width="160" show-overflow-tooltip prop="dictLabel" />
      <el-table-column label="键值" min-width="140" show-overflow-tooltip prop="dictValue" />
      <el-table-column label="显示样式" width="110" align="center">
        <template #default="{ row }">
          <el-tag size="small" :type="tagType(row.listClass)" effect="plain">{{ row.listClass || 'default' }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="排序" prop="dictSort" width="80" align="center" />
      <el-table-column label="状态" width="90" align="center">
        <template #default="{ row }">
          <el-tag size="small" :type="row.status === '0' ? 'success' : 'info'" effect="plain">
            {{ row.status === '0' ? '正常' : '停用' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="备注" min-width="180" show-overflow-tooltip>
        <template #default="{ row }">{{ row.remark || '-' }}</template>
      </el-table-column>
      <el-table-column label="操作" width="130" fixed="right" align="center">
        <template #default="{ row }">
          <el-button link type="primary" @click="openDialog(row)">编辑</el-button>
          <el-button link type="danger" @click="handleDelete(row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>
    <el-empty v-if="!loading && list.length === 0" :description="`暂无${title}数据`" :image-size="70" />
    <pagination
      v-show="total > 0"
      v-model:page="query.pageNum"
      v-model:limit="query.pageSize"
      :total="total"
      @pagination="load"
    />

    <el-dialog v-model="dialogVisible" :title="dialogTitle" width="500px" append-to-body>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="92px">
        <el-form-item label="字典标签" prop="dictLabel">
          <el-input v-model="form.dictLabel" maxlength="100" />
        </el-form-item>
        <el-form-item label="字典键值" prop="dictValue">
          <el-input v-model="form.dictValue" maxlength="100" :disabled="!!form.dictCode" placeholder="业务落库编码，建议大写英文" />
        </el-form-item>
        <el-form-item label="显示样式">
          <el-select v-model="form.listClass" style="width: 100%">
            <el-option label="默认" value="default" />
            <el-option label="主要" value="primary" />
            <el-option label="成功" value="success" />
            <el-option label="信息" value="info" />
            <el-option label="警告" value="warning" />
            <el-option label="危险" value="danger" />
          </el-select>
        </el-form-item>
        <el-form-item label="排序">
          <el-input-number v-model="form.dictSort" :min="0" :controls="false" style="width: 100%" />
        </el-form-item>
        <el-form-item label="状态">
          <el-radio-group v-model="form.status">
            <el-radio value="0">正常</el-radio>
            <el-radio value="1">停用</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="300" show-word-limit />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.tip {
  margin-bottom: 10px;
}

.page-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 10px 12px;
  background: #fff;
  border: 1px solid var(--el-border-color);
  margin-bottom: 10px;
}

.toolbar-left {
  display: flex;
  align-items: center;
  gap: 8px;
}

.dict-type {
  font-size: 12px;
  color: #909399;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
</style>
