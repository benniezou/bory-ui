<script setup lang="ts" name="StandardItemDialog">
/**
 * 数据标准项（三级树第二级）新增/编辑对话框
 *
 * 填写说明：
 * - 选择数据源类型(如 MYSQL/ORACLE) → 数据源下拉仅展示该类型的已登记数据源
 * - 选中数据源后自动带出「数据源类型」「数据库/模式名」
 * - 标准项名称作为左侧树第二级节点显示文本
 *
 * 事件：@success — 提交成功后触发（父组件刷新树）
 */
import type { DispatchStandard } from '@/types/api/dataproc/dispatch/standard'
import type { DispatchSource } from '@/types/api/dataproc/dispatch/source'
import { addStandardItem, updateStandardItem, getStandardItem } from '@/api/dataproc/dispatch/standard'
import { listAllSource } from '@/api/dataproc/dispatch/source'
import { dbTypeOptions } from '../source/shared'

const emit = defineEmits<{ success: [] }>()
const { proxy } = getCurrentInstance()

const visible = ref(false)
const title = ref('')
const formRef = ref()
const sourceList = ref<DispatchSource[]>([])

const form = ref<DispatchStandard>({} as DispatchStandard)
const rules = reactive({
  name: [{ required: true, message: '标准项名称不能为空', trigger: 'blur' }],
  sourceType: [{ required: true, message: '请选择数据源类型', trigger: 'change' }],
  sourceId: [{ required: true, message: '请选择数据源', trigger: 'change' }]
})

/** 按已选类型过滤数据源 */
const filteredSources = computed(() => {
  if (!form.value.sourceType) return sourceList.value
  return sourceList.value.filter((s: DispatchSource) => s.dbType === form.value.sourceType)
})

/** 打开对话框（传入 row 为编辑，不传为新增） */
function open(row?: DispatchStandard) {
  listAllSource().then(res => { sourceList.value = res.data || [] })
  if (row?.id) {
    getStandardItem(row.id).then(res => {
      form.value = res.data
      title.value = '修改数据标准项'
      visible.value = true
    })
  } else {
    form.value = { status: '0', sortOrder: 0 } as DispatchStandard
    title.value = '添加数据标准项'
    visible.value = true
  }
}

/** 选择数据源后带出类型与库名 */
function onSourceChange(sourceId: number) {
  const src = sourceList.value.find((s: DispatchSource) => s.id === sourceId)
  if (src) {
    form.value.sourceType = src.dbType
    if (!form.value.dbSchema) form.value.dbSchema = src.name
  }
}

/** 类型切换时清空不属于该类型的数据源 */
function onTypeChange() {
  const src = sourceList.value.find((s: DispatchSource) => s.id === form.value.sourceId)
  if (src && src.dbType !== form.value.sourceType) form.value.sourceId = undefined
}

function submit() {
  formRef.value.validate((valid: boolean) => {
    if (!valid) return
    const action = form.value.id ? updateStandardItem(form.value) : addStandardItem(form.value)
    action.then(() => {
      proxy.$modal.msgSuccess(form.value.id ? '修改成功' : '新增成功')
      visible.value = false
      emit('success')
    })
  })
}

defineExpose({ open })
</script>

<template>
  <el-dialog :title="title" v-model="visible" width="560px" append-to-body>
    <el-form ref="formRef" :model="form" :rules="rules" label-width="110px">
      <el-form-item label="标准项名称" prop="name">
        <el-input v-model="form.name" placeholder="左侧树第二级节点显示文本" />
      </el-form-item>
      <el-form-item label="数据源类型" prop="sourceType">
        <el-select v-model="form.sourceType" placeholder="如 MySQL / Oracle" style="width: 100%" @change="onTypeChange">
          <el-option v-for="item in dbTypeOptions" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="数据源" prop="sourceId">
        <el-select v-model="form.sourceId" placeholder="选择已登记的数据源" style="width: 100%" filterable @change="onSourceChange">
          <el-option v-for="item in filteredSources" :key="item.id" :label="item.name + '（' + item.code + '）'" :value="item.id!" />
        </el-select>
      </el-form-item>
      <el-form-item label="数据库/模式" prop="dbSchema">
        <el-input v-model="form.dbSchema" placeholder="数据库或模式名(选数据源后自动带出，可修改)" />
      </el-form-item>
      <el-form-item label="排序号" prop="sortOrder">
        <el-input-number v-model="form.sortOrder" :min="0" :max="9999" controls-position="right" />
      </el-form-item>
      <el-form-item label="状态" prop="status">
        <el-radio-group v-model="form.status">
          <el-radio value="0">正常</el-radio>
          <el-radio value="1">停用</el-radio>
        </el-radio-group>
      </el-form-item>
      <el-form-item label="备注" prop="remark">
        <el-input v-model="form.remark" type="textarea" placeholder="请输入内容" />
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
