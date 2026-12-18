<script setup lang="ts" name="CountFormDialog">
/**
 * 盘点单创建对话框
 *
 * - 整仓盘点：快照该仓库全部在库余额行；按库区盘点：限定库区子树
 * - 盲盘（isBlind=1）录入实盘时隐藏账面数量与差异，避免先入为主
 * - 账面明细由后端在创建时快照生成，前端只提交范围与基准日期
 */
import type { InventoryCount } from '@/types/api/erp/inv/operation/count'
import { addCount } from '@/api/erp/inv/operation/count'

const emit = defineEmits<{ success: [] }>()
const { proxy } = getCurrentInstance()

/** 盘点范围选项（无字典，后端枚举固定） */
const scopeOptions = [
  { value: 'WAREHOUSE', label: '整仓盘点' },
  { value: 'ZONE', label: '按库区盘点' },
]

const visible = ref(false)
const submitting = ref(false)

const form = reactive<InventoryCount>({})

function today(): string {
  const now = new Date()
  const month = `${now.getMonth() + 1}`.padStart(2, '0')
  const day = `${now.getDate()}`.padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

function open() {
  visible.value = true
  form.countScope = 'WAREHOUSE'
  form.isBlind = 0
  form.warehouseSiteId = undefined
  form.zoneSiteId = undefined
  form.countDate = today()
  form.remark = ''
}

/** 仓库变化：清空库区，避免层级错配 */
function handleWarehouseChange() {
  form.zoneSiteId = undefined
}

function submit() {
  if (!form.countScope) {
    proxy.$modal.msgWarning('请选择盘点范围')
    return
  }
  if (!form.warehouseSiteId) {
    proxy.$modal.msgWarning('请选择盘点仓库')
    return
  }
  if (form.countScope === 'ZONE' && !form.zoneSiteId) {
    proxy.$modal.msgWarning('按库区盘点时请选择盘点库区')
    return
  }
  if (!form.countDate) {
    proxy.$modal.msgWarning('请选择盘点基准日期')
    return
  }
  const payload: InventoryCount = {
    countScope: form.countScope,
    isBlind: form.isBlind ? 1 : 0,
    warehouseSiteId: form.warehouseSiteId,
    zoneSiteId: form.countScope === 'ZONE' ? form.zoneSiteId : undefined,
    countDate: form.countDate,
    remark: form.remark,
  }
  submitting.value = true
  addCount(payload)
    .then(() => {
      proxy.$modal.msgSuccess('创建成功，已按范围快照账面明细')
      visible.value = false
      emit('success')
    })
    .finally(() => {
      submitting.value = false
    })
}

defineExpose({ open })
</script>

<template>
  <el-dialog title="新建盘点单" v-model="visible" width="620px" append-to-body destroy-on-close>
    <el-form :model="form" label-width="100px">
      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item label="盘点范围" required>
            <el-select v-model="form.countScope" placeholder="盘点范围" style="width: 100%" @change="handleWarehouseChange">
              <el-option v-for="item in scopeOptions" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="是否盲盘">
            <el-switch v-model="form.isBlind" :active-value="1" :inactive-value="0" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="盘点仓库" required>
            <site-selector v-model="form.warehouseSiteId" domain-code="WAREHOUSE" usage-code="WAREHOUSE" placeholder="请选择盘点仓库" @change="handleWarehouseChange" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="盘点库区" :required="form.countScope === 'ZONE'">
            <site-selector
              v-if="form.countScope === 'ZONE'"
              v-model="form.zoneSiteId"
              domain-code="WAREHOUSE" usage-code="ZONE"
              :parent-id="form.warehouseSiteId"
              placeholder="请选择盘点库区"
            />
            <el-input v-else disabled placeholder="整仓盘点无需选择" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="基准日期" required>
            <el-date-picker v-model="form.countDate" type="date" value-format="YYYY-MM-DD" placeholder="盘点基准日期" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="24">
          <el-form-item label="备注">
            <el-input v-model="form.remark" type="textarea" :rows="2" placeholder="备注（选填）" maxlength="500" />
          </el-form-item>
        </el-col>
      </el-row>
      <el-alert
        type="info"
        :closable="false"
        show-icon
        title="创建后按范围快照在库余额行生成盘点明细；盲盘在录入实盘时隐藏账面数量，防止先入为主。"
      />
    </el-form>

    <template #footer>
      <div class="dialog-footer">
        <el-button type="primary" :loading="submitting" @click="submit">创建盘点单</el-button>
        <el-button @click="visible = false">取 消</el-button>
      </div>
    </template>
  </el-dialog>
</template>
