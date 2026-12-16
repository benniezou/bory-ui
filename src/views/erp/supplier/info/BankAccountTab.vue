<script setup lang="ts" name="SupplierBankAccountTab">
/**
 * 明细抽屉 - 银行账户选项卡
 *
 * - 进入选项卡时才按 supplierId 加载列表；账号只返回末四位
 * - 新增时必须填写完整账号（服务端加密落库）；修改时账号留空表示沿用原账号
 * - 支持设为默认结算账户（每个供应商最多一个启用默认账户）
 * - 事件：@change — 数据变更后通知父级刷新列表页
 */
import type { SupplierBankAccount } from '@/types/api/erp/supplier/info'
import {
  addBankAccount,
  changeDefaultBankAccount,
  delBankAccount,
  getBankAccount,
  listBankAccount,
  updateBankAccount,
} from '@/api/erp/supplier/bank'
import {
  currencyOptions,
  enableStatusLabel,
  enableStatusOptions,
  enableStatusTagType,
  maskBankAccount,
} from './shared'

const props = defineProps<{ supplierId: string }>()
const emit = defineEmits<{ change: [] }>()
const { proxy } = getCurrentInstance()

const list = ref<SupplierBankAccount[]>([])
const loading = ref(false)

const visible = ref(false)
const title = ref('')
const submitting = ref(false)
const form = ref<SupplierBankAccount>({})
const formRef = ref()

/** 账号：新增必填；修改留空表示沿用原账号 */
function accountNoValidator(_rule: any, value: string, callback: any) {
  if (form.value.id || value) return callback()
  callback(new Error('新增账户时银行账号不能为空'))
}

const rules = {
  accountName: [{ required: true, message: '银行账户名称不能为空', trigger: 'blur' }],
  bankName: [{ required: true, message: '开户银行名称不能为空', trigger: 'blur' }],
  bankAccountNo: [{ validator: accountNoValidator, trigger: 'blur' }],
}

function getList() {
  if (!props.supplierId) return
  loading.value = true
  listBankAccount(props.supplierId)
    .then((res) => {
      list.value = res.rows || []
    })
    .finally(() => {
      loading.value = false
    })
}

/** 打开新增/修改弹窗（修改时账号不回显，留空即沿用） */
function openDialog(row?: SupplierBankAccount) {
  if (row?.id) {
    getBankAccount(row.id).then((res) => {
      form.value = { ...(res.data || {}), bankAccountNo: '' }
      title.value = '修改银行账户'
      visible.value = true
    })
  } else {
    form.value = { supplierId: props.supplierId, currency: 'CNY', isDefault: 0, accountStatus: '0' }
    title.value = '新增银行账户'
    visible.value = true
  }
}

function submit() {
  formRef.value.validate((valid: boolean) => {
    if (!valid) return
    submitting.value = true
    const payload: SupplierBankAccount = { ...form.value, supplierId: props.supplierId }
    const action = payload.id ? updateBankAccount(payload) : addBankAccount(payload)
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

function handleChangeDefault(row: SupplierBankAccount) {
  proxy.$modal
    .confirm(`是否将「${row.bankName} ${maskBankAccount(row.bankAccountLast4)}」设为默认结算账户？`)
    .then(() => {
      return changeDefaultBankAccount(row.id!)
    })
    .then(() => {
      proxy.$modal.msgSuccess('已设为默认账户')
      getList()
      emit('change')
    })
    .catch(() => {})
}

function handleDelete(row: SupplierBankAccount) {
  proxy.$modal
    .confirm(`是否确认删除「${row.bankName}」账户？`)
    .then(() => {
      return delBankAccount(row.id!)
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
    <el-alert
      type="info"
      :closable="false"
      show-icon
      title="银行账号由服务端加密存储，列表与详情只展示末四位；修改时不填写账号表示沿用原账号。"
      class="mb8"
    />

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Plus" @click="openDialog()" v-hasPermi="['supplier:bank:add']">新增账户</el-button>
      </el-col>
    </el-row>

    <el-table v-loading="loading" :data="list" max-height="400">
      <el-table-column label="账户名称" prop="accountName" min-width="170" :show-overflow-tooltip="true" />
      <el-table-column label="开户银行" prop="bankName" min-width="150" :show-overflow-tooltip="true" />
      <el-table-column label="开户支行" prop="bankBranch" min-width="150" :show-overflow-tooltip="true" />
      <el-table-column label="银行账号" width="150" align="center">
        <template #default="scope">{{ maskBankAccount(scope.row.bankAccountLast4) }}</template>
      </el-table-column>
      <el-table-column label="币种" prop="currency" width="80" align="center" />
      <el-table-column label="默认" width="80" align="center">
        <template #default="scope">
          <el-tag v-if="scope.row.isDefault === 1" type="success" effect="plain">默认</el-tag>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column label="状态" width="80" align="center">
        <template #default="scope">
          <el-tag :type="enableStatusTagType(scope.row.accountStatus)">{{ enableStatusLabel(scope.row.accountStatus) }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="220" align="center" fixed="right">
        <template #default="scope">
          <el-button link type="primary" icon="Edit" @click="openDialog(scope.row)" v-hasPermi="['supplier:bank:edit']">修改</el-button>
          <el-button
            v-if="scope.row.isDefault !== 1 && scope.row.accountStatus === '0'"
            link
            type="warning"
            icon="Star"
            @click="handleChangeDefault(scope.row)"
            v-hasPermi="['supplier:bank:edit']"
          >设为默认</el-button>
          <el-button link type="danger" icon="Delete" @click="handleDelete(scope.row)" v-hasPermi="['supplier:bank:remove']">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <!-- 新增/修改银行账户 -->
    <el-dialog :title="title" v-model="visible" width="680px" append-to-body destroy-on-close>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="110px">
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="账户名称" prop="accountName">
              <el-input v-model="form.accountName" placeholder="通常为供应商对公名称" maxlength="200" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="开户银行" prop="bankName">
              <el-input v-model="form.bankName" placeholder="请输入开户银行名称" maxlength="150" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="开户支行" prop="bankBranch">
              <el-input v-model="form.bankBranch" placeholder="请输入开户支行" maxlength="150" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="银行联行号" prop="bankCode">
              <el-input v-model="form.bankCode" placeholder="联行号/清算代码" maxlength="20" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="银行账号" prop="bankAccountNo">
              <el-input
                v-model="form.bankAccountNo"
                :placeholder="form.id ? `留空沿用原账号（末四位 ${form.bankAccountLast4 || '----'}）` : '请输入完整银行账号（保存后只显示末四位）'"
                maxlength="64"
                show-password
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="账户币种" prop="currency">
              <el-select v-model="form.currency" placeholder="请选择币种" style="width: 100%">
                <el-option v-for="item in currencyOptions" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="默认账户" prop="isDefault">
              <el-switch v-model="form.isDefault" :active-value="1" :inactive-value="0" active-text="是" inactive-text="否" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="状态" prop="accountStatus">
              <el-radio-group v-model="form.accountStatus">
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