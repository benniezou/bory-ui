<script setup lang="ts" name="MoFormDialog">
/**
 * 生产工单建单 / 修改弹窗（仅草稿可改）
 *
 * - 用料行二选一：自动展开默认 BOM（不传 materials），或手工录入行（传 materials，服务端按单耗×损耗重算需求）
 * - 工单号、状态、完工/报废数量均由服务端维护，弹窗不提交
 * - 目标入库仓库/库区/库位用 site-selector 级联（parentId 收窄可选范围）
 */
import type { ProductionOrder, ProductionOrderMaterial } from '@/types/api/mes/production/order/order'
import type { MaterialOption } from '@/types/api/plm/material/info'
import { addMo, getMo, updateMo } from '@/api/mes/production/order/order'
import { listMaterialOptions } from '@/api/plm/material/info'

const { proxy } = getCurrentInstance()
const { erp_mo_type } = useDict('erp_mo_type')

const emit = defineEmits<{ (e: 'success'): void }>()

const visible = ref(false)
const submitting = ref(false)
const title = ref('新建生产工单')
const materialOptions = ref<MaterialOption[]>([])

// 用料行录入模式：auto=按默认 BOM 展开，manual=手工行
const lineMode = ref<'auto' | 'manual'>('auto')

const form = reactive<ProductionOrder>({
  id: undefined,
  moType: 'STANDARD',
  productId: undefined,
  planQty: undefined,
  priority: 5,
  workshopSiteId: undefined,
  targetWarehouseSiteId: undefined,
  targetZoneSiteId: undefined,
  targetLocationSiteId: undefined,
  planStartDate: undefined,
  planEndDate: undefined,
  remark: undefined,
  materials: [],
})

const rules = {
  productId: [{ required: true, message: '请选择产出物料', trigger: 'change' }],
  planQty: [{ required: true, message: '计划数量必须大于 0', trigger: 'blur', type: 'number', min: 0.0001 }],
}

function resetForm() {
  form.id = undefined
  form.moType = 'STANDARD'
  form.productId = undefined
  form.planQty = undefined
  form.priority = 5
  form.workshopSiteId = undefined
  form.targetWarehouseSiteId = undefined
  form.targetZoneSiteId = undefined
  form.targetLocationSiteId = undefined
  form.planStartDate = undefined
  form.planEndDate = undefined
  form.remark = undefined
  form.materials = []
  lineMode.value = 'auto'
}

function open(id?: string) {
  resetForm()
  visible.value = true
  if (!materialOptions.value.length) {
    listMaterialOptions().then((res) => (materialOptions.value = res.data || []))
  }
  if (id) {
    title.value = '修改生产工单'
    getMo(id).then((res) => {
      const data = res.data || {}
      Object.assign(form, {
        id: data.id,
        moType: data.moType,
        productId: data.productId,
        planQty: data.planQty,
        priority: data.priority,
        workshopSiteId: data.workshopSiteId,
        targetWarehouseSiteId: data.targetWarehouseSiteId,
        targetZoneSiteId: data.targetZoneSiteId,
        targetLocationSiteId: data.targetLocationSiteId,
        planStartDate: data.planStartDate,
        planEndDate: data.planEndDate,
        remark: data.remark,
      })
      // 已有用料行则默认切到手工模式回填
      if (data.materials && data.materials.length) {
        lineMode.value = 'manual'
        form.materials = data.materials.map((line: ProductionOrderMaterial) => ({
          materialId: line.materialId,
          unitUsageQty: line.unitUsageQty,
          scrapRate: line.scrapRate,
          issueWarehouseSiteId: line.issueWarehouseSiteId,
        }))
      }
    })
  } else {
    title.value = '新建生产工单'
  }
}

function addLine() {
  ;(form.materials as ProductionOrderMaterial[]).push({
    materialId: undefined,
    unitUsageQty: 1,
    scrapRate: 0,
    issueWarehouseSiteId: undefined,
  })
}

function removeLine(index: number) {
  ;(form.materials as ProductionOrderMaterial[]).splice(index, 1)
}

function handleSubmit() {
  proxy.$refs.moFormRef.validate((valid: boolean) => {
    if (!valid) return
    if (lineMode.value === 'manual') {
      const lines = (form.materials as ProductionOrderMaterial[]).filter((line: ProductionOrderMaterial) => !!line.materialId)
      if (!lines.length) {
        proxy.$modal.msgError('手工录入模式下至少需要一行有效用料')
        return
      }
      form.materials = lines
    } else {
      form.materials = []
    }
    submitting.value = true
    const payload: ProductionOrder = { ...form }
    const req = payload.id ? updateMo(payload) : addMo(payload)
    req
      .then(() => {
        proxy.$modal.msgSuccess(payload.id ? '保存成功' : '建单成功')
        visible.value = false
        emit('success')
      })
      .finally(() => {
        submitting.value = false
      })
  })
}

defineExpose({ open })
</script>

<template>
  <el-dialog :title="title" v-model="visible" width="900px" append-to-body destroy-on-close>
    <el-form :model="form" ref="moFormRef" :rules="rules" label-width="100px">
      <el-row :gutter="20">
        <el-col :span="12">
          <el-form-item label="产出物料" prop="productId">
            <el-select v-model="form.productId" placeholder="请选择产成品/半成品" filterable clearable style="width: 100%">
              <el-option
                v-for="item in materialOptions"
                :key="item.id"
                :label="`${item.materialCode} ${item.materialName}`"
                :value="item.id!"
              />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="工单类型" prop="moType">
            <el-select v-model="form.moType" placeholder="工单类型" style="width: 100%">
              <el-option v-for="item in erp_mo_type" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="计划数量" prop="planQty">
            <el-input-number v-model="form.planQty" :min="0.0001" :precision="4" :step="1" controls-position="right" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="优先级" prop="priority">
            <el-input-number v-model="form.priority" :min="1" :max="10" :step="1" controls-position="right" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="生产车间" prop="workshopSiteId">
            <site-selector v-model="form.workshopSiteId" domain-code="PRODUCTION" usage-code="PRODUCTION" placeholder="请选择车间/产线" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="计划开工" prop="planStartDate">
            <el-date-picker v-model="form.planStartDate" type="date" value-format="YYYY-MM-DD" placeholder="默认今天" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="计划完工" prop="planEndDate">
            <el-date-picker v-model="form.planEndDate" type="date" value-format="YYYY-MM-DD" placeholder="默认开工当天" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="完工仓库" prop="targetWarehouseSiteId">
            <site-selector
              v-model="form.targetWarehouseSiteId"
              domain-code="WAREHOUSE" usage-code="WAREHOUSE"
              placeholder="完工入库仓库"
              @change="form.targetZoneSiteId = undefined; form.targetLocationSiteId = undefined"
            />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="完工库区" prop="targetZoneSiteId">
            <site-selector
              v-model="form.targetZoneSiteId"
              domain-code="WAREHOUSE" usage-code="ZONE"
              :parent-id="form.targetWarehouseSiteId"
              :disabled="!form.targetWarehouseSiteId"
              placeholder="先选仓库"
              @change="form.targetLocationSiteId = undefined"
            />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="完工库位" prop="targetLocationSiteId">
            <site-selector
              v-model="form.targetLocationSiteId"
              domain-code="WAREHOUSE" usage-code="BIN"
              :parent-id="form.targetZoneSiteId"
              :disabled="!form.targetZoneSiteId"
              placeholder="先选库区"
            />
          </el-form-item>
        </el-col>
        <el-col :span="24">
          <el-form-item label="备注" prop="remark">
            <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="500" show-word-limit placeholder="选填" />
          </el-form-item>
        </el-col>
      </el-row>

      <el-divider content-position="left">用料行</el-divider>
      <el-radio-group v-model="lineMode" class="mb8">
        <el-radio-button label="auto">按默认 BOM 自动展开</el-radio-button>
        <el-radio-button label="manual">手工录入用料行</el-radio-button>
      </el-radio-group>

      <el-alert
        v-if="lineMode === 'auto'"
        type="info"
        :closable="false"
        show-icon
        title="保存时由服务端按产品「已发布默认制造 BOM」单层展开用料行；若无可用 BOM 将提示改用手工录入。"
        class="mb8"
      />

      <template v-else>
        <el-table :data="form.materials" border size="small">
          <el-table-column label="物料" min-width="220">
            <template #default="scope">
              <el-select v-model="scope.row.materialId" placeholder="选择物料" filterable clearable style="width: 100%">
                <el-option
                  v-for="item in materialOptions"
                  :key="item.id"
                  :label="`${item.materialCode} ${item.materialName}`"
                  :value="item.id!"
                />
              </el-select>
            </template>
          </el-table-column>
          <el-table-column label="单耗" width="140" align="center">
            <template #default="scope">
              <el-input-number v-model="scope.row.unitUsageQty" :min="0" :precision="6" :step="0.1" controls-position="right" style="width: 120px" />
            </template>
          </el-table-column>
          <el-table-column label="损耗率(%)" width="130" align="center">
            <template #default="scope">
              <el-input-number v-model="scope.row.scrapRate" :min="0" :max="100" :precision="2" :step="0.5" controls-position="right" style="width: 110px" />
            </template>
          </el-table-column>
          <el-table-column label="发料仓库" min-width="180">
            <template #default="scope">
              <site-selector v-model="scope.row.issueWarehouseSiteId" domain-code="WAREHOUSE" usage-code="WAREHOUSE" placeholder="默认用工单仓库" />
            </template>
          </el-table-column>
          <el-table-column label="操作" width="70" align="center">
            <template #default="scope">
              <el-button link type="danger" icon="Delete" @click="removeLine(scope.$index)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
        <el-button type="primary" plain icon="Plus" class="mt8" @click="addLine">添加用料行</el-button>
      </template>
    </el-form>

    <template #footer>
      <el-button @click="visible = false">取 消</el-button>
      <el-button type="primary" :loading="submitting" @click="handleSubmit">确 定</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.mt8 {
  margin-top: 8px;
}
</style>
