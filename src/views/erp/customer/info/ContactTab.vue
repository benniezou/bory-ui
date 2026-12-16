<script setup lang="ts" name="CustomerContactTab">
/**
 * 明细抽屉 - 联系人选项卡
 *
 * - 展示数据由抽屉的明细接口下发（contacts，受明文开关控制）
 * - 新增/修改通过弹窗完成；设为首要联系人时后端自动降级同客户其他联系人
 * - 字段口径：mobile（手机号）、gender（字典 sys_user_sex）、department、status（0启用 1停用）
 * - 事件：@change — 数据变更后通知抽屉重新拉取明细并刷新列表页
 */
import type { CustomerContact } from '@/types/api/erp/customer/info'
import { addContact, delContact, getContact, updateContact } from '@/api/erp/customer/info/contact'
import { dictLabel, dictTagType, enableStatusOptions } from './shared'

const props = defineProps<{ customerId: string; contacts?: CustomerContact[] }>()
const emit = defineEmits<{ change: [] }>()
const { proxy } = getCurrentInstance()

/** 角色定位来自 erp_contact_role；性别沿用系统字典 sys_user_sex */
const { erp_contact_role, sys_user_sex } = useDict('erp_contact_role', 'sys_user_sex')

/** 列表数据由抽屉明细下发，变更后由抽屉统一重新拉取 */
const list = computed(() => props.contacts || [])

const visible = ref(false)
const title = ref('')
const submitting = ref(false)
const form = ref<CustomerContact>({})
const formRef = ref()

/** 手机号：必填由后端保证，这里校验长度与字符即可 */
function mobileValidator(_rule: any, value: string, callback: any) {
  if (!value) return callback(new Error('手机号不能为空'))
  if (/^[\d\-+() ]{5,32}$/.test(value)) return callback()
  callback(new Error('手机号格式不正确'))
}

/** 邮箱：空值放行，有值则校验格式 */
function emailValidator(_rule: any, value: string, callback: any) {
  if (!value || /^[\w.%+-]+@[\w.-]+\.[A-Za-z]{2,}$/.test(value)) return callback()
  callback(new Error('邮箱格式不正确'))
}

const rules = {
  contactName: [{ required: true, message: '联系人姓名不能为空', trigger: 'blur' }],
  mobile: [{ validator: mobileValidator, trigger: 'blur' }],
  email: [{ validator: emailValidator, trigger: 'blur' }],
}

/** 打开新增/修改弹窗 */
function openDialog(row?: CustomerContact) {
  if (row?.id) {
    getContact(row.id).then((res) => {
      form.value = res.data || {}
      title.value = '修改联系人'
      visible.value = true
    })
  } else {
    form.value = { customerId: props.customerId, roleType: '1', isDefault: '0', status: '0' }
    title.value = '新增联系人'
    visible.value = true
  }
}

function submit() {
  formRef.value.validate((valid: boolean) => {
    if (!valid) return
    submitting.value = true
    const payload: CustomerContact = { ...form.value, customerId: props.customerId }
    const action = payload.id ? updateContact(payload) : addContact(payload)
    action
      .then(() => {
        proxy.$modal.msgSuccess(payload.id ? '修改成功' : '新增成功')
        visible.value = false
        emit('change')
      })
      .finally(() => {
        submitting.value = false
      })
  })
}

function handleDelete(row: CustomerContact) {
  proxy.$modal
    .confirm(`是否确认删除联系人「${row.contactName}」？`)
    .then(() => {
      return delContact(row.id!)
    })
    .then(() => {
      proxy.$modal.msgSuccess('删除成功')
      emit('change')
    })
    .catch(() => {})
}
</script>

<template>
  <div class="tab-panel">
    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Plus" size="small" @click="openDialog()" v-hasPermi="['customer:contact:add']">新增联系人</el-button>
      </el-col>
      <el-col :span="12" class="tab-tip">每个客户最多一个首要联系人，设为首要后其他联系人自动降级。</el-col>
    </el-row>

    <el-table :data="list" border size="small" max-height="420">
      <el-table-column label="姓名" prop="contactName" width="100" :show-overflow-tooltip="true" />
      <el-table-column label="性别" width="60" align="center">
        <template #default="scope">{{ dictLabel(sys_user_sex, scope.row.gender) || '-' }}</template>
      </el-table-column>
      <el-table-column label="部门" prop="department" width="110" :show-overflow-tooltip="true" />
      <el-table-column label="角色" width="100" align="center">
        <template #default="scope">
          <el-tag v-if="scope.row.roleType" :type="dictTagType(erp_contact_role, scope.row.roleType)" effect="plain" size="small">
            {{ dictLabel(erp_contact_role, scope.row.roleType) }}
          </el-tag>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column label="职位" prop="position" width="110" :show-overflow-tooltip="true" />
      <el-table-column label="手机号" prop="mobile" width="130" />
      <el-table-column label="微信" prop="wechat" width="110" :show-overflow-tooltip="true" />
      <el-table-column label="邮箱" prop="email" min-width="160" :show-overflow-tooltip="true" />
      <el-table-column label="首要" width="65" align="center">
        <template #default="scope">
          <el-tag v-if="scope.row.isDefault === '1'" type="success" effect="plain" size="small">首要</el-tag>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column label="状态" width="75" align="center">
        <template #default="scope">
          <el-tag :type="dictTagType(enableStatusOptions, scope.row.status)" effect="plain" size="small">
            {{ dictLabel(enableStatusOptions, scope.row.status) || '-' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="140" align="center" fixed="right">
        <template #default="scope">
          <el-button link type="primary" icon="Edit" size="small" @click="openDialog(scope.row)" v-hasPermi="['customer:contact:edit']">修改</el-button>
          <el-button link type="danger" icon="Delete" size="small" @click="handleDelete(scope.row)" v-hasPermi="['customer:contact:remove']">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <!-- 新增/修改联系人 -->
    <el-dialog :title="title" v-model="visible" width="680px" append-to-body destroy-on-close>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="90px" size="small">
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="姓名" prop="contactName">
              <el-input v-model="form.contactName" placeholder="请输入联系人姓名" maxlength="64" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="性别" prop="gender">
              <el-select v-model="form.gender" placeholder="请选择性别" clearable style="width: 100%">
                <el-option v-for="item in sys_user_sex" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="部门" prop="department">
              <el-input v-model="form.department" placeholder="如：采购部、技术部" maxlength="64" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="角色" prop="roleType">
              <el-select v-model="form.roleType" placeholder="请选择角色定位" clearable style="width: 100%">
                <el-option v-for="item in erp_contact_role" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="职位" prop="position">
              <el-input v-model="form.position" placeholder="请输入职位" maxlength="64" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="手机号" prop="mobile">
              <el-input v-model="form.mobile" placeholder="请输入手机号" maxlength="32" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="微信" prop="wechat">
              <el-input v-model="form.wechat" placeholder="请输入微信号" maxlength="64" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="邮箱" prop="email">
              <el-input v-model="form.email" placeholder="请输入邮箱" maxlength="128" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="首要联系人" prop="isDefault">
              <el-switch v-model="form.isDefault" active-value="1" inactive-value="0" active-text="是" inactive-text="否" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="状态" prop="status">
              <el-radio-group v-model="form.status">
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
          <el-button type="primary" size="small" :loading="submitting" @click="submit">确 定</el-button>
          <el-button size="small" @click="visible = false">取 消</el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.tab-tip {
  line-height: 24px;
  color: var(--erp-text-3);
  font-size: 12px;
}
</style>
