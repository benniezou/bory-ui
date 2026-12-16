<script setup lang="ts" name="SupplierContactTab">
/**
 * 明细抽屉 - 联系人选项卡
 *
 * - 进入选项卡时才按 supplierId 加载列表
 * - 新增/修改通过弹窗完成；设为主要联系人时后端自动降级其他联系人
 * - 事件：@change — 数据变更后通知父级刷新列表页
 */
import type { SupplierContact } from '@/types/api/erp/supplier/info'
import { addContact, delContact, getContact, listContact, updateContact } from '@/api/erp/supplier/contact'
import {
  contactRoleLabel,
  contactRoleOptions,
  enableStatusLabel,
  enableStatusOptions,
  enableStatusTagType,
} from './shared'

const props = defineProps<{ supplierId: string }>()
const emit = defineEmits<{ change: [] }>()
const { proxy } = getCurrentInstance() as any

const list = ref<SupplierContact[]>([])
const loading = ref(false)
/** 是否持有联系方式明文权限：列表默认脱敏；编辑弹窗仅对有权限者取明文，避免掩码回写 */
const canUnmask = proxy?.$auth?.hasPermi('supplier:contact:unmask') ?? false
const unmask = ref(false)

const visible = ref(false)
const title = ref('')
const submitting = ref(false)
const form = ref<SupplierContact>({})
const formRef = ref()

/** 手机号：空值与掩码占位放行，有值则校验格式 */
function mobileValidator(_rule: any, value: string, callback: any) {
  if (!value || value.includes('***') || /^1[3-9]\d{9}$/.test(value)) return callback()
  callback(new Error('手机号格式不正确'))
}

/** 邮箱：空值与掩码占位放行，有值则校验格式 */
function emailValidator(_rule: any, value: string, callback: any) {
  if (!value || value.includes('***') || /^[\w.%+-]+@[\w.-]+\.[A-Za-z]{2,}$/.test(value)) return callback()
  callback(new Error('邮箱格式不正确'))
}

const rules = {
  contactName: [{ required: true, message: '联系人姓名不能为空', trigger: 'blur' }],
  mobile: [{ validator: mobileValidator, trigger: 'blur' }],
  email: [{ validator: emailValidator, trigger: 'blur' }],
}

function getList() {
  if (!props.supplierId) return
  loading.value = true
  listContact(props.supplierId, unmask.value)
    .then((res) => {
      list.value = res.rows || []
    })
    .finally(() => {
      loading.value = false
    })
}

/** 切换联系方式明文显示：重新拉取列表（后端另校验 supplier:contact:unmask 并落审计） */
function toggleUnmask() {
  unmask.value = !unmask.value
  getList()
}

/** 打开新增/修改弹窗 */
function openDialog(row?: SupplierContact) {
  if (row?.id) {
    getContact(row.id, canUnmask).then((res) => {
      form.value = res.data || {}
      title.value = '修改联系人'
      visible.value = true
    })
  } else {
    form.value = { supplierId: props.supplierId, isPrimary: 0, contactStatus: '0' }
    title.value = '新增联系人'
    visible.value = true
  }
}

function submit() {
  formRef.value.validate((valid: boolean) => {
    if (!valid) return
    submitting.value = true
    const payload: SupplierContact = { ...form.value, supplierId: props.supplierId }
    const action = payload.id ? updateContact(payload) : addContact(payload)
    action
      .then(() => {
        proxy.$modal.msgSuccess(payload.id ? '修改成功' : '新增成功')
        visible.value = false
        getList()
        emit('change')
      })
      .finally(() => {
        submitting.value = false
      })
  })
}

function handleDelete(row: SupplierContact) {
  proxy.$modal
    .confirm(`是否确认删除联系人「${row.contactName}」？`)
    .then(() => {
      return delContact(row.id!)
    })
    .then(() => {
      proxy.$modal.msgSuccess('删除成功')
      getList()
      emit('change')
    })
    .catch(() => {})
}

getList()
</script>

<template>
  <div class="tab-panel">
    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Plus" @click="openDialog()" v-hasPermi="['supplier:contact:add']">新增联系人</el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button type="info" plain icon="View" @click="toggleUnmask" v-hasPermi="['supplier:contact:unmask']">
          {{ unmask ? '隐藏联系方式' : '查看联系方式明文' }}
        </el-button>
      </el-col>
      <el-col :span="12" class="tab-tip">每个供应商最多一个启用的主要联系人，设为主要后其他联系人自动降级。</el-col>
    </el-row>

    <el-table v-loading="loading" :data="list" max-height="420">
      <el-table-column label="姓名" prop="contactName" width="110" :show-overflow-tooltip="true" />
      <el-table-column label="职务" prop="contactPosition" width="110" :show-overflow-tooltip="true" />
      <el-table-column label="角色" width="90" align="center">
        <template #default="scope">{{ contactRoleLabel(scope.row.contactRole) }}</template>
      </el-table-column>
      <el-table-column label="部门" prop="departmentName" width="120" :show-overflow-tooltip="true" />
      <el-table-column label="手机" prop="mobile" width="130" />
      <el-table-column label="邮箱" prop="email" min-width="160" :show-overflow-tooltip="true" />
      <el-table-column label="主要" width="70" align="center">
        <template #default="scope">
          <el-tag v-if="scope.row.isPrimary === 1" type="success" effect="plain">主要</el-tag>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column label="状态" width="80" align="center">
        <template #default="scope">
          <el-tag :type="enableStatusTagType(scope.row.contactStatus)">{{ enableStatusLabel(scope.row.contactStatus) }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="150" align="center" fixed="right">
        <template #default="scope">
          <el-button link type="primary" icon="Edit" @click="openDialog(scope.row)" v-hasPermi="['supplier:contact:edit']">修改</el-button>
          <el-button link type="danger" icon="Delete" @click="handleDelete(scope.row)" v-hasPermi="['supplier:contact:remove']">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <!-- 新增/修改联系人 -->
    <el-dialog :title="title" v-model="visible" width="640px" append-to-body destroy-on-close>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="姓名" prop="contactName">
              <el-input v-model="form.contactName" placeholder="请输入联系人姓名" maxlength="80" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="职务" prop="contactPosition">
              <el-input v-model="form.contactPosition" placeholder="请输入职务" maxlength="80" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="角色" prop="contactRole">
              <el-select v-model="form.contactRole" placeholder="请选择角色" clearable style="width: 100%">
                <el-option v-for="item in contactRoleOptions" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="部门" prop="departmentName">
              <el-input v-model="form.departmentName" placeholder="所属部门" maxlength="100" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="联系电话" prop="phone">
              <el-input v-model="form.phone" placeholder="座机/其他电话" maxlength="30" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="手机号码" prop="mobile">
              <el-input v-model="form.mobile" placeholder="请输入手机号码" maxlength="30" :disabled="!canUnmask" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="电子邮箱" prop="email">
              <el-input v-model="form.email" placeholder="请输入电子邮箱" maxlength="120" :disabled="!canUnmask" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="传真" prop="fax">
              <el-input v-model="form.fax" placeholder="请输入传真" maxlength="30" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="主要联系人" prop="isPrimary">
              <el-switch v-model="form.isPrimary" :active-value="1" :inactive-value="0" active-text="是" inactive-text="否" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="状态" prop="contactStatus">
              <el-radio-group v-model="form.contactStatus">
                <el-radio v-for="item in enableStatusOptions" :key="item.value" :value="item.value">{{ item.label }}</el-radio>
              </el-radio-group>
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="备注" prop="remark">
              <el-input v-model="form.remark" type="textarea" :rows="2" placeholder="备注信息" maxlength="500" />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
      <template #footer>
        <div class="dialog-footer">
          <el-button type="primary" :loading="submitting" @click="submit">确 定</el-button>
          <el-button @click="visible = false">取 消</el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.tab-tip {
  line-height: 32px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
</style>