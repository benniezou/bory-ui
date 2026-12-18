<script setup lang="ts" name="OutsideWarehouseDialog">
/**
 * 外协仓映射新增/修改弹窗
 *
 * - 供应商与 WAREHOUSE 地点一对一绑定；同一供应商或仓库已被占用时服务端报错并 toast
 * - 修改时若换绑或停用，服务端会校验旧绑定的在途订单
 */
import type { OsOutsideWarehouse } from '@/types/api/pmc/outsource/support/warehouse'
import type { Supplier } from '@/types/api/erp/supplier/info'
import { addOutsideWarehouse, updateOutsideWarehouse } from '@/api/pmc/outsource/support/warehouse'
import { listSupplierOptions } from '@/api/erp/supplier/info'

const emit = defineEmits<{ success: [] }>()
const { proxy } = getCurrentInstance()

const visible = ref(false)
const submitting = ref(false)
const supplierOptions = ref<Supplier[]>([])
const form = reactive({
  id: undefined as string | undefined,
  supplierId: '',
  warehouseSiteId: '',
  status: 'ENABLED',
  remark: undefined as string | undefined,
})

function loadSuppliers() {
  if (supplierOptions.value.length) return
  listSupplierOptions().then((res) => (supplierOptions.value = res.data || []))
}

function open(row?: OsOutsideWarehouse) {
  loadSuppliers()
  form.id = row?.id
  form.supplierId = row?.supplierId || ''
  form.warehouseSiteId = row?.warehouseSiteId || ''
  form.status = row?.status || 'ENABLED'
  form.remark = row?.remark
  visible.value = true
}

function submit() {
  if (!form.supplierId) {
    proxy.$modal.msgWarning('请选择供应商')
    return
  }
  if (!form.warehouseSiteId) {
    proxy.$modal.msgWarning('请选择外协仓地点')
    return
  }
  if (!form.status) {
    proxy.$modal.msgWarning('请选择状态')
    return
  }
  submitting.value = true
  const payload = {
    supplierId: form.supplierId,
    warehouseSiteId: form.warehouseSiteId,
    status: form.status,
    remark: form.remark,
  }
  const request = form.id ? updateOutsideWarehouse(form.id, payload) : addOutsideWarehouse(payload)
  request
    .then(() => {
      proxy.$modal.msgSuccess('保存成功')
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
  <el-dialog v-model="visible" :title="form.id ? '修改外协仓映射' : '新增外协仓映射'" width="540px" append-to-body destroy-on-close>
    <el-form :model="form" label-width="100px">
      <el-form-item label="供应商" required>
        <el-select v-model="form.supplierId" placeholder="选择供应商" filterable style="width: 100%">
          <el-option v-for="item in supplierOptions" :key="item.id" :label="item.supplierName || ''" :value="item.id!" />
        </el-select>
      </el-form-item>
      <el-form-item label="外协仓地点" required>
        <site-selector v-model="form.warehouseSiteId" domain-code="WAREHOUSE" usage-code="WAREHOUSE" placeholder="选择 WAREHOUSE 用途地点" />
      </el-form-item>
      <el-form-item label="状态" required>
        <el-select v-model="form.status" style="width: 100%">
          <el-option label="启用" value="ENABLED" />
          <el-option label="停用" value="DISABLED" />
        </el-select>
      </el-form-item>
      <el-form-item label="备注">
        <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="255" placeholder="选填" />
      </el-form-item>
    </el-form>
    <div class="dialog-tip">一个供应商与一个外协仓地点只能各绑定一次；存在在途订单时不允许停用或更换绑定。</div>
    <template #footer>
      <el-button @click="visible = false">取 消</el-button>
      <el-button type="primary" :loading="submitting" @click="submit">确 定</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.dialog-tip {
  margin: 0 0 4px 100px;
  color: #909399;
  font-size: 12px;
  line-height: 1.6;
}
</style>
