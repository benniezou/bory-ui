<script setup lang="ts" name="CustomerAddressTab">
/**
 * 明细抽屉 - 地址簿选项卡
 *
 * - 展示数据由抽屉的明细接口下发（addresses）
 * - 新增/修改通过弹窗完成；设为默认时后端按「同客户同地址类型」自动降级
 * - 字段口径：receiverMobile（收货电话）、postalCode、internalSiteId（寄售/驻厂内部地点）、status
 * - 事件：@change — 数据变更后通知抽屉重新拉取明细并刷新列表页
 */
import type { CustomerAddress } from '@/types/api/erp/customer/info'
import { addAddress, delAddress, getAddress, updateAddress } from '@/api/erp/customer/info/address'
import { dictLabel, dictTagType, enableStatusOptions, formatAddress } from './shared'

const props = defineProps<{ customerId: string; addresses?: CustomerAddress[] }>()
const emit = defineEmits<{ change: [] }>()
const { proxy } = getCurrentInstance()

/** 地址类型选项来自系统字典 erp_address_type（1收货 2开票注册 3发票邮寄 4寄售驻厂点） */
const { erp_address_type } = useDict('erp_address_type')

/** 列表数据由抽屉明细下发，变更后由抽屉统一重新拉取 */
const list = computed(() => props.addresses || [])

const visible = ref(false)
const title = ref('')
const submitting = ref(false)
const form = ref<CustomerAddress>({})
const formRef = ref()

const rules = {
  addressType: [{ required: true, message: '地址类型不能为空', trigger: 'change' }],
  receiverName: [{ required: true, message: '收件人不能为空', trigger: 'blur' }],
  receiverMobile: [{ required: true, message: '收货电话不能为空', trigger: 'blur' }],
  detailAddress: [{ required: true, message: '详细地址不能为空', trigger: 'blur' }],
}

/** 打开新增/修改弹窗 */
function openDialog(row?: CustomerAddress) {
  if (row?.id) {
    getAddress(row.id).then((res) => {
      form.value = res.data || {}
      title.value = '修改地址'
      visible.value = true
    })
  } else {
    form.value = { customerId: props.customerId, addressType: '1', isDefault: '0', status: '0' }
    title.value = '新增地址'
    visible.value = true
  }
}

function submit() {
  formRef.value.validate((valid: boolean) => {
    if (!valid) return
    submitting.value = true
    const payload: CustomerAddress = { ...form.value, customerId: props.customerId }
    const action = payload.id ? updateAddress(payload) : addAddress(payload)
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

function handleDelete(row: CustomerAddress) {
  proxy.$modal
    .confirm(`是否确认删除「${row.receiverName}」的地址？`)
    .then(() => {
      return delAddress(row.id!)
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
        <el-button type="primary" plain icon="Plus" size="small" @click="openDialog()" v-hasPermi="['customer:address:add']">新增地址</el-button>
      </el-col>
      <el-col :span="12" class="tab-tip">同一客户同一地址类型只保留一个默认地址，设为默认后其他同类型地址自动降级。</el-col>
    </el-row>

    <el-table :data="list" border size="small" max-height="420">
      <el-table-column label="类型" width="115" align="center">
        <template #default="scope">
          <el-tag v-if="scope.row.addressType" :type="dictTagType(erp_address_type, scope.row.addressType)" effect="plain" size="small">
            {{ dictLabel(erp_address_type, scope.row.addressType) }}
          </el-tag>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column label="收件人" prop="receiverName" width="100" :show-overflow-tooltip="true" />
      <el-table-column label="收货电话" prop="receiverMobile" width="125" />
      <el-table-column label="地址" min-width="240" :show-overflow-tooltip="true">
        <template #default="scope">
          {{ formatAddress(scope.row.province, scope.row.city, scope.row.district, scope.row.detailAddress) }}
        </template>
      </el-table-column>
      <el-table-column label="邮编" prop="postalCode" width="80" />
      <el-table-column label="默认" width="65" align="center">
        <template #default="scope">
          <el-tag v-if="scope.row.isDefault === '1'" type="success" effect="plain" size="small">默认</el-tag>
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
          <el-button link type="primary" icon="Edit" size="small" @click="openDialog(scope.row)" v-hasPermi="['customer:address:edit']">修改</el-button>
          <el-button link type="danger" icon="Delete" size="small" @click="handleDelete(scope.row)" v-hasPermi="['customer:address:remove']">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <!-- 新增/修改地址 -->
    <el-dialog :title="title" v-model="visible" width="720px" append-to-body destroy-on-close>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="90px" size="small">
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="地址类型" prop="addressType">
              <el-select v-model="form.addressType" placeholder="请选择地址类型" style="width: 100%">
                <el-option v-for="item in erp_address_type" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="收件人" prop="receiverName">
              <el-input v-model="form.receiverName" placeholder="请输入收件/收货人" maxlength="64" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="收货电话" prop="receiverMobile">
              <el-input v-model="form.receiverMobile" placeholder="请输入收货电话" maxlength="32" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="邮政编码" prop="postalCode">
              <el-input v-model="form.postalCode" placeholder="请输入邮政编码" maxlength="16" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="省" prop="province">
              <el-input v-model="form.province" placeholder="省" maxlength="32" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="市" prop="city" label-width="40px">
              <el-input v-model="form.city" placeholder="市" maxlength="32" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="区/县" prop="district" label-width="56px">
              <el-input v-model="form.district" placeholder="区/县" maxlength="32" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="详细地址" prop="detailAddress">
              <el-input v-model="form.detailAddress" type="textarea" :rows="2" placeholder="街道、门牌号、楼层等" maxlength="255" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="关联地点" prop="internalSiteId">
              <SiteSelector v-model="form.internalSiteId" placeholder="寄售/驻厂场景可关联内部地点" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="默认地址" prop="isDefault">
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
