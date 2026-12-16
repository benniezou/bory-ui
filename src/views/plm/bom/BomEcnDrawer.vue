<script setup lang="ts" name="BomEcnDrawer">
/**
 * BOM 工程变更（ECN）历史抽屉
 *
 * - 按成品物料查询全部 ECN 记录，覆盖升版（待审）与发布（行差异）两类写入
 * - changeDetail 为 JSON 文本，展开行格式化展示，解析失败时回退原文
 * - 审批状态使用字典 erp_bom_ecn_status（0待审 1通过 2驳回）
 */
import type { BomEcnLog } from '@/types/api/plm/bom/bom'
import type { MaterialOption } from '@/types/api/plm/material/info'
import { listBomEcnLogs } from '@/api/plm/bom/bom'
import { dictLabel, dictTagType, loadMaterialOptions, materialLabelById } from '../common/shared'

const { proxy } = getCurrentInstance()

const { erp_bom_ecn_status } = useDict('erp_bom_ecn_status')

const visible = ref(false)
const loading = ref(false)
const parentMaterialId = ref('')
const ecnList = ref<BomEcnLog[]>([])
const materialOptions = ref<MaterialOption[]>([])

/** 打开抽屉（传入成品物料ID） */
function open(materialId?: string) {
  if (!materialId) {
    proxy.$modal.msgWarning('请先在列表中选择成品料号')
    return
  }
  parentMaterialId.value = materialId
  ecnList.value = []
  visible.value = true
  loadMaterialOptions().then((options) => {
    materialOptions.value = options
  })
  loadEcnList()
}

function loadEcnList() {
  loading.value = true
  listBomEcnLogs(parentMaterialId.value)
    .then((res) => {
      ecnList.value = res.data || []
    })
    .finally(() => {
      loading.value = false
    })
}

/** 变更明细格式化：正常 JSON 缩进输出，异常时原样返回 */
function formatChangeDetail(detail?: string): string {
  if (!detail) return '无变更明细'
  try {
    return JSON.stringify(JSON.parse(detail), null, 2)
  } catch {
    return detail
  }
}

defineExpose({ open })
</script>

<template>
  <el-drawer
    v-model="visible"
    :title="`ECN变更历史 - ${materialLabelById(parentMaterialId, materialOptions)}`"
    size="72%"
    append-to-body
    destroy-on-close
  >
    <div v-loading="loading" class="ecn-body">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        title="「复制升版」生成待审 ECN，「发布生效」写入子件行差异；ECN 仅作为变更留痕，不影响版本生效判断。"
        class="mb8"
      />

      <el-table :data="ecnList" size="small" border>
        <el-table-column type="expand">
          <template #default="scope">
            <div class="ecn-detail">
              <div class="ecn-detail-title">变更明细（changeDetail）</div>
              <pre class="ecn-detail-pre">{{ formatChangeDetail(scope.row.changeDetail) }}</pre>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="ECN单号" align="center" prop="ecnNo" width="180" />
        <el-table-column label="变更原因" align="left" prop="changeReason" min-width="220" :show-overflow-tooltip="true" />
        <el-table-column label="原BOM" align="center" width="180">
          <template #default="scope">{{ scope.row.sourceBomId || '-' }}</template>
        </el-table-column>
        <el-table-column label="新BOM" align="center" width="180">
          <template #default="scope">{{ scope.row.targetBomId || '-' }}</template>
        </el-table-column>
        <el-table-column label="审批状态" align="center" width="110">
          <template #default="scope">
            <el-tag v-if="scope.row.approveStatus" :type="dictTagType(erp_bom_ecn_status, scope.row.approveStatus)" effect="plain">
              {{ dictLabel(erp_bom_ecn_status, scope.row.approveStatus) }}
            </el-tag>
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column label="创建人" align="center" prop="createBy" width="110" />
        <el-table-column label="创建时间" align="center" prop="gmtCreate" width="170" />
      </el-table>

      <el-empty v-if="!loading && !ecnList.length" description="暂无变更记录" />
    </div>
  </el-drawer>
</template>

<style scoped>
.ecn-body {
  min-height: 200px;
}
.ecn-detail {
  padding: 8px 16px 8px 48px;
}
.ecn-detail-title {
  margin-bottom: 6px;
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}
.ecn-detail-pre {
  max-height: 320px;
  padding: 10px 12px;
  margin: 0;
  overflow: auto;
  font-family: var(--el-font-family-mono, monospace);
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-regular);
  background: var(--el-fill-color-light);
  border-radius: 4px;
}
</style>
