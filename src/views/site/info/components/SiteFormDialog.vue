<template>
  <el-dialog
    v-model="visible"
    :title="isEdit ? `编辑地点档案 · ${form.siteCode}` : '新增地点档案'"
    width="620px"
    :close-on-click-modal="false"
    append-to-body
  >
    <el-form ref="formRef" :model="form" :rules="rules" label-width="95px">
      <el-form-item label="上级地点">
        <el-input :model-value="parentDisplay" disabled />
      </el-form-item>
      <el-row :gutter="12">
        <el-col :span="12">
          <el-form-item label="地点编码" prop="siteCode">
            <el-input v-model="form.siteCode" :disabled="isEdit" placeholder="如 WH01-Z01-L01" maxlength="48" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="地点名称" prop="siteName">
            <el-input v-model="form.siteName" placeholder="请输入地点名称" maxlength="120" />
          </el-form-item>
        </el-col>
      </el-row>
      <el-row :gutter="12">
        <el-col :span="12">
          <el-form-item label="主要用途" prop="primaryUsage">
            <el-select v-model="form.primaryUsage" placeholder="请选择主要用途" style="width: 100%">
              <el-option v-for="item in erp_site_usage" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="同级排序" prop="sortOrder">
            <el-input-number v-model="form.sortOrder" :min="0" :max="9999" controls-position="right" style="width: 100%" />
          </el-form-item>
        </el-col>
      </el-row>
      <el-row :gutter="12">
        <el-col :span="12">
          <el-form-item label="负责人" prop="managerName">
            <el-input v-model="form.managerName" placeholder="选填" maxlength="64" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="启用状态" prop="status">
            <el-radio-group v-model="form.status">
              <el-radio v-for="item in erp_site_status" :key="item.value" :value="item.value">{{ item.label }}</el-radio>
            </el-radio-group>
          </el-form-item>
        </el-col>
      </el-row>
      <el-form-item label="物理位置" prop="address">
        <el-input v-model="form.address" placeholder="楼栋/楼层/坐标描述" maxlength="255" />
      </el-form-item>
      <el-form-item label="备注" prop="remark">
        <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="500" show-word-limit />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="saving" @click="submit">保存</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts" name="SiteFormDialog">
/**
 * 地点新增/修改弹窗
 *
 * - 新增：可指定父节点（顶级传 undefined），主要用途默认取字典默认值 GENERAL
 * - 修改：编码不可变更（后端同样忽略入参 siteCode）；状态变更走与启停接口一致的父子守卫
 * - 主用途变更会同步用途子表，后端追加 USAGE_CHANGE 审计日志
 */
import { addSite, updateSite } from '@/api/site'
import type { SiteForm, SiteNode, SiteStatusCode, SiteUsageCode } from '@/types/api/site'

const { proxy } = getCurrentInstance()

/** 用途与状态字典 */
const { erp_site_usage, erp_site_status } = useDict('erp_site_usage', 'erp_site_status')

const emit = defineEmits<{ (e: 'saved'): void }>()

const visible = ref(false)
const isEdit = ref(false)
const saving = ref(false)
const parentDisplay = ref('顶级根节点 (Root)')
const formRef = ref()

const form = reactive<SiteForm>({
  siteCode: '',
  siteName: '',
  parentId: '0',
  sortOrder: 10,
  primaryUsage: 'GENERAL',
  address: '',
  managerName: '',
  status: 'ENABLED',
  remark: '',
})

const rules = reactive({
  siteCode: [{ required: true, message: '请输入地点编码', trigger: 'blur' }],
  siteName: [{ required: true, message: '请输入地点名称', trigger: 'blur' }],
  primaryUsage: [{ required: true, message: '请选择主要用途', trigger: 'change' }],
})

function resetForm() {
  Object.assign(form, {
    siteCode: '',
    siteName: '',
    parentId: '0',
    sortOrder: 10,
    primaryUsage: 'GENERAL' as SiteUsageCode,
    address: '',
    managerName: '',
    status: 'ENABLED' as SiteStatusCode,
    remark: '',
  })
  formRef.value?.clearValidate()
}

/** 新增：parent 为空表示新增顶级地点 */
function openCreate(parent?: SiteNode) {
  isEdit.value = false
  resetForm()
  if (parent) {
    form.parentId = parent.id || '0'
    parentDisplay.value = `${parent.siteCode} - ${parent.siteName} (L${parent.nodeLevel})`
  } else {
    parentDisplay.value = '顶级根节点 (Root)'
  }
  visible.value = true
}

/** 修改：parentLabel 由列表页按当前树反查后传入 */
function openEdit(node: SiteNode, parentLabel?: string) {
  isEdit.value = true
  resetForm()
  Object.assign(form, {
    siteCode: node.siteCode || '',
    siteName: node.siteName || '',
    parentId: node.parentId || '0',
    sortOrder: node.sortOrder ?? 10,
    primaryUsage: (node.primaryUsage || 'GENERAL') as SiteUsageCode,
    address: node.address || '',
    managerName: node.managerName || '',
    status: (node.status || 'ENABLED') as SiteStatusCode,
    remark: node.remark || '',
  })
  parentDisplay.value =
    node.parentId === '0' || !node.parentId ? '顶级根节点 (Root)' : parentLabel || `上级ID: ${node.parentId}`
  visible.value = true
}

function submit() {
  formRef.value?.validate((valid: boolean) => {
    if (!valid) return
    saving.value = true
    const request = isEdit.value && form.id ? updateSite(form.id, form) : addSite(form)
    request
      .then(() => {
        proxy?.$modal.msgSuccess(isEdit.value ? '地点档案已更新' : '地点档案创建成功')
        visible.value = false
        emit('saved')
      })
      .finally(() => {
        saving.value = false
      })
  })
}

defineExpose({ openCreate, openEdit })
</script>
