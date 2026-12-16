<script setup lang="ts" name="CustomerBankTab">
/**
 * 明细抽屉 - 银行账户选项卡
 *
 * - 展示数据由抽屉的明细接口下发（banks），账号只出末四位
 * - 新增/修改通过弹窗完成；修改时账号留空表示沿用原账号，填写则重新加密落库
 * - 设为默认时后端自动降级同客户其他账户（生成列唯一守卫）
 * - 事件：@change — 数据变更后通知抽屉重新拉取明细并刷新列表页
 */
import type { CustomerBank } from '@/types/api/erp/customer/info'
import { addBank, changeDefaultBank, delBank, getBank, updateBank } from '@/api/erp/customer/info/bank'
import { currencyOptions, dictLabel, dictTagType, enableStatusOptions } from './shared'

const props = defineProps<{ customerId: string; banks?: CustomerBank[] }>()
const emit = defineEmits<{ change: [] }>()
const { proxy } = getCurrentInstance()

/** 列表数据由抽屉明细下发，变更后由抽屉统一重新拉取 */
const list = computed(() => props.banks || [])

const visible = ref(false)
const title = ref('')
const submitting = ref(false)
const form = ref<CustomerBank>({})
const formRef = ref()

const rules = {
  accountName: [{ required: true, message: '开户名称不能为空', trigger: 'blur' }],
  bankName: [{ required: true, message: '开户银行不能为空', trigger: 'blur' }],
}

/** 打开新增/修改弹窗 */
function openDialog(row?: CustomerBank) {
  if (row?.id) {
    getBank(row.id).then((res) => {
      form.value = { ...res.data, bankAccountNo: '' }
      title.value = '修改银行账户'
      visible.value = true
    })
  } else {
    form.value = { customerId: props.customerId, currency: 'CNY', isDefault: '0', status: '0' }
    title.value = '新增银行账户'
    visible.value = true
  }
}

function submit() {
  formRef.value.validate((valid: boolean) => {
    if (!valid) return
    if (!form.value.id && !form.value.bankAccountNo) {
      proxy.$modal.msgWarning('新增银行账户必须填写银行账号')
      return
    }
    submitting.value = true
    const payload: CustomerBank = { ...form.value, customerId: props.customerId }
    const action = payload.id ? updateBank(payload) : addBank(payload)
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

/** 设为默认账户 */
function handleChangeDefault(row: CustomerBank) {
  changeDefaultBank(row.id!).then(() => {
    proxy.$modal.msgSuccess('已设为默认账户')
    emit('change')
  })
}

function handleDelete(row: CustomerBank) {
  proxy.$modal
    .confirm(`是否确认删除尾号「${row.bankAccountLast4 || ''}」的银行账户？`)
    .then(() => {
      return delBank(row.id!)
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
        <el-button type="primary" plain icon="Plus" size="small" @click="openDialog()" v-hasPermi="['customer:bank:add']">新增账户</el-button>
      </el-col>
      <el-col :span="12" class="tab-tip">银行账号加密存储，页面只展示末四位；每个客户最多一个默认结算账户。</el-col>
    </el-row>

    <el-table :data="list" border size="small" max-height="420">
      <el-table-column label="开户名称" prop="accountName" min-width="150" :show-overflow-tooltip="true" />
      <el-table-column label="开户银行" prop="bankName" min-width="150" :show-overflow-tooltip="true" />
      <el-table-column label="开户支行" prop="bankBranch" min-width="150" :show-overflow-tooltip="true" />
      <el-table-column label="银行账号" width="130" align="center">
        <template #default="scope">
          <span class="erp-mono">{{ scope.row.bankAccountLast4 ? `**** **** ${scope.row.bankAccountLast4}` : '-' }}</span>
        </template>
      </el-table-column>
      <el-table-column label="币种" prop="currency" width="70" align="center" />
      <el-table-column label="默认" width="85" align="center">
        <template #default="scope">
          <el-tag v-if="scope.row.isDefault === '1'" type="success" effect="plain" size="small">默认</el-tag>
          <el-button v-else link type="primary" size="small" @click="handleChangeDefault(scope.row)" v-hasPermi="['customer:bank:edit']">设为默认</el-button>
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
          <el-button link type="primary" icon="Edit" size="small" @click="openDialog(scope.row)" v-hasPermi="['customer:bank:edit']">修改</el-button>
          <el-button link type="danger" icon="Delete" size="small" @click="handleDelete(scope.row)" v-hasPermi="['customer:bank:remove']">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <!-- 新增/修改银行账户 -->
    <el-dialog :title="title" v-model="visible" width="720px" append-to-body destroy-on-close>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="100px" size="small">
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="开户名称" prop="accountName">
              <el-input v-model="form.accountName" placeholder="默认与客户全称一致" maxlength="200" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="开户银行" prop="bankName">
              <el-input v-model="form.bankName" placeholder="如：中国工商银行" maxlength="150" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="开户支行" prop="bankBranch">
              <el-input v-model="form.bankBranch" placeholder="如：XX 支行" maxlength="150" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="银行账号" prop="bankAccountNo">
              <el-input
                v-model="form.bankAccountNo"
                :placeholder="form.id ? `留空沿用原账号（尾号 ${form.bankAccountLast4 || '****'}）` : '请输入银行账号'"
                maxlength="64"
                class="erp-mono"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="银行行号" prop="bankCode">
              <el-input v-model="form.bankCode" placeholder="联行号（可选）" maxlength="20" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="SWIFT 代码" prop="swiftCode">
              <el-input v-model="form.swiftCode" placeholder="SWIFT Code（可选）" maxlength="32" class="erp-mono" />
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
.erp-mono {
  font-family: Consolas, Monaco, monospace;
  color: var(--erp-code);
}
</style>
