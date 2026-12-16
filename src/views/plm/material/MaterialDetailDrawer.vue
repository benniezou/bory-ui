<script setup lang="ts" name="MaterialDetailDrawer">
/**
 * 物料详情抽屉
 *
 * - 列表页点击「详情」才调用 open(id)，此时才请求详情接口
 * - 只读展示主档全部字段与审计信息；维护入口在列表页的修改弹窗
 */
import type { Material, MaterialCategoryOption } from '@/types/api/plm/material/info'
import { getMaterial } from '@/api/plm/material/info'
import { categoryLabelById, dictLabel, dictTagType, loadMaterialCategoryOptions, yesNoLabel } from '../common/shared'

/** 详情页可直接跳转图纸管理，便于在物料上下文中上传/查看版本 */
const emit = defineEmits<{ drawing: [Material] }>()

/** 打开图纸管理并收起详情，避免两层弹层叠加 */
function handleDrawing() {
  emit('drawing', detail.value)
  visible.value = false
}

const { erp_material_type, erp_material_status } = useDict('erp_material_type', 'erp_material_status')

const visible = ref(false)
const loading = ref(false)
const detail = ref<Material>({})
const categoryOptions = ref<MaterialCategoryOption[]>([])

/** 打开抽屉并加载物料详情 */
function open(id?: string) {
  if (!id) return
  detail.value = {}
  visible.value = true
  loading.value = true
  loadMaterialCategoryOptions().then((options) => (categoryOptions.value = options))
  getMaterial(id)
    .then((res) => {
      detail.value = res.data || {}
    })
    .finally(() => {
      loading.value = false
    })
}

defineExpose({ open })
</script>

<template>
  <el-drawer
    v-model="visible"
    :title="detail.materialName ? `物料详情 - ${detail.materialName}` : '物料详情'"
    size="60%"
    append-to-body
    destroy-on-close
  >
    <div v-loading="loading" class="material-detail">
      <el-descriptions :column="3" border size="small" class="mb8">
        <el-descriptions-item label="物料编码">{{ detail.materialCode || '-' }}</el-descriptions-item>
        <el-descriptions-item label="物料名称">{{ detail.materialName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="规格型号">{{ detail.specModel || '-' }}</el-descriptions-item>
        <el-descriptions-item label="物料属性">
          <el-tag v-if="detail.materialType" :type="dictTagType(erp_material_type, detail.materialType)" effect="plain">
            {{ dictLabel(erp_material_type, detail.materialType) }}
          </el-tag>
          <span v-else>-</span>
        </el-descriptions-item>
        <el-descriptions-item label="物料状态">
          <el-tag v-if="detail.status" :type="dictTagType(erp_material_status, detail.status)" effect="plain">
            {{ dictLabel(erp_material_status, detail.status) }}
          </el-tag>
          <span v-else>-</span>
        </el-descriptions-item>
        <el-descriptions-item label="基本单位">{{ detail.baseUnitName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="材料类别">{{ categoryLabelById(detail.categoryId, categoryOptions) }}</el-descriptions-item>
        <el-descriptions-item label="批次管理">{{ yesNoLabel(detail.isBatch) }}</el-descriptions-item>
        <el-descriptions-item label="序列号管理">{{ yesNoLabel(detail.isSerial) }}</el-descriptions-item>
        <el-descriptions-item label="创建人">{{ detail.createBy || '-' }}</el-descriptions-item>
        <el-descriptions-item label="创建时间">{{ detail.gmtCreate || '-' }}</el-descriptions-item>
        <el-descriptions-item label="更新时间">{{ detail.gmtModified || '-' }}</el-descriptions-item>
        <el-descriptions-item label="备注" :span="3">{{ detail.remark || '-' }}</el-descriptions-item>
      </el-descriptions>

      <el-alert
        type="info"
        :closable="false"
        show-icon
        title="物料编码由编码中心统一发号，永久唯一且不可变更；被 BOM 作为成品料号、子件或替代料引用时禁止删除。"
      />
    </div>
    <template #footer>
      <el-button type="primary" icon="Document" @click="handleDrawing" v-hasPermi="['material:drawing:list']">图纸管理</el-button>
      <el-button @click="visible = false">关 闭</el-button>
    </template>
  </el-drawer>
</template>

<style scoped>
.material-detail {
  min-height: 200px;
}
</style>
