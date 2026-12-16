<template>
  <el-dialog v-model="visible" :title="title" width="480px" append-to-body destroy-on-close>
    <el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
      <el-form-item label="分组名称" prop="name">
        <el-input v-model="form.name" placeholder="请输入分组名称" maxlength="100" />
      </el-form-item>
      <el-form-item label="上级分组">
        <el-tree-select
          v-model="form.parentId"
          :data="parentOptions"
          :props="{ label: 'name', children: 'children', value: 'id' }"
          node-key="id"
          check-strictly
          clearable
          placeholder="不选则为顶级分组"
          style="width: 100%"
        />
      </el-form-item>
      <el-form-item label="显示顺序">
        <el-input-number v-model="form.orderNum" :min="0" :max="9999" controls-position="right" />
      </el-form-item>
      <el-form-item label="状态">
        <el-radio-group v-model="form.status">
          <el-radio value="0">正常</el-radio>
          <el-radio value="1">停用</el-radio>
        </el-radio-group>
      </el-form-item>
      <el-form-item label="备注">
        <el-input v-model="form.remark" type="textarea" :rows="2" placeholder="备注(可选)" maxlength="500" />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button type="primary" :loading="loading" @click="submit">确 定</el-button>
      <el-button @click="visible = false">取 消</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts" name="DispatchGroupDialog">
import { ref, reactive } from 'vue'
import { ElMessage } from 'element-plus'
import { addDispatchGroup, updateDispatchGroup } from '@/api/dataproc/dispatch/info'

const emit = defineEmits(['saved'])

const visible = ref(false)
const title = ref('新增分组')
const loading = ref(false)
const formRef = ref<any>(null)
// 上级分组可选项(树)，由父组件传入
const parentOptions = ref<any[]>([])

const form = reactive({
  id: null as number | null,
  name: '',
  parentId: null as number | null,
  orderNum: 0,
  status: '0',
  remark: ''
})

const rules = {
  name: [{ required: true, message: '分组名称不能为空', trigger: 'blur' }]
}

/** 打开对话框；row=编辑对象(空则新增)，presetParentId=预置上级，treeData=分组树 */
function open(row: any, presetParentId: number | null, treeData: any[]) {
  parentOptions.value = treeData || []
  if (row && row.id) {
    title.value = '编辑分组'
    form.id = row.id
    form.name = row.name
    form.parentId = row.parentId && row.parentId !== 0 ? row.parentId : null
    form.orderNum = row.orderNum ?? 0
    form.status = row.status || '0'
    form.remark = row.remark || ''
  } else {
    title.value = '新增分组'
    form.id = null
    form.name = ''
    form.parentId = presetParentId ?? null
    form.orderNum = 0
    form.status = '0'
    form.remark = ''
  }
  visible.value = true
}

async function submit() {
  if (!formRef.value) return
  await formRef.value.validate()
  loading.value = true
  try {
    const payload = { ...form, parentId: form.parentId ?? 0 }
    if (form.id) {
      await updateDispatchGroup(payload)
      ElMessage.success('修改成功')
    } else {
      await addDispatchGroup(payload)
      ElMessage.success('新增成功')
    }
    visible.value = false
    emit('saved')
  } catch (e: any) {
    ElMessage.error('保存分组失败：' + (e?.msg || e?.message || '接口没有返回原因'))
  } finally {
    loading.value = false
  }
}

defineExpose({ open })
</script>
