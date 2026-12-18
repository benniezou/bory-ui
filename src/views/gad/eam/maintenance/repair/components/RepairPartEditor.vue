<script setup lang="ts" name="EamRepairPartEditor">
/**
 * 维修备件登记对话框
 *
 * - 一次登记只允许一个出库仓库（后端一张领料草稿只有一个 warehouseSiteId）
 * - 接口是追加式：已生成草稿的行不会被覆盖，仓管过账后自动带出实领成本
 * - 物料下拉走远程搜索，避免默认 50 条截断
 */
import type { MaterialOption } from '@/types/api/plm/material/info'
import type { RepairPartLine, RepairRecord } from '@/types/api/gad/eam/maintenance/repair'
import { addRepairPart } from '@/api/gad/eam/maintenance/repair'
import { listMaterialOptions } from '@/api/plm/material/info'

interface PartRow extends RepairPartLine {
  materialCode?: string
  materialName?: string
  specModel?: string
}

const emit = defineEmits<{ success: [] }>()

const { proxy } = getCurrentInstance() as any

const visible = ref(false)
const submitting = ref(false)
const materialLoading = ref(false)
const materialOptions = ref<MaterialOption[]>([])
const current = ref<RepairRecord>({})
const warehouseSiteId = ref<string>()
const rows = ref<PartRow[]>([])

/** 对话框实例序号：旧工单的异步响应不得关闭/污染新实例 */
let openSeq = 0
/** 物料搜索序号：先发后至的旧响应不得覆盖新关键字结果 */
let searchSeq = 0

function searchMaterials(keyword: string) {
  const kw = keyword?.trim() || undefined
  const seq = ++searchSeq
  materialLoading.value = true
  // 后端 options 接口按字段 AND 过滤，编码/名称分别检索后合并去重，才能同时支持两种输入
  const queries = kw
    ? [listMaterialOptions({ materialCode: kw }), listMaterialOptions({ materialName: kw })]
    : [listMaterialOptions()]
  Promise.all(queries)
    .then((results) => {
      if (seq !== searchSeq) return
      const seen = new Set<string>()
      materialOptions.value = results
        .flatMap((res) => res.data || [])
        .filter((item: MaterialOption) => {
          if (!item.id || seen.has(item.id)) return false
          seen.add(item.id)
          return true
        })
    })
    .finally(() => {
      if (seq === searchSeq) materialLoading.value = false
    })
}

function emptyRow(): PartRow {
  return { materialId: '', planQty: 1 }
}

function open(row: RepairRecord) {
  openSeq++
  current.value = row
  visible.value = true
  // 新实例不得继承上一实例的提交态
  submitting.value = false
  warehouseSiteId.value = undefined
  rows.value = [emptyRow()]
  searchMaterials('')
}

/** 仓库变化：清空全部行的库区/库位，避免层级错配 */
function handleWarehouseChange() {
  rows.value.forEach((row: PartRow) => {
    row.zoneSiteId = undefined
    row.locationSiteId = undefined
  })
}

function handleRowZoneChange(row: PartRow) {
  row.locationSiteId = undefined
}

function handleMaterialChange(row: PartRow) {
  const option = materialOptions.value.find((item: MaterialOption) => item.id === row.materialId)
  // 清空物料时同步清掉快照，避免规格型号残留上一次选择
  row.materialCode = option?.materialCode
  row.materialName = option?.materialName
  row.specModel = option?.specModel
}

function addRow() {
  rows.value.push(emptyRow())
}

function removeRow(index: number) {
  rows.value.splice(index, 1)
}

function submitForm() {
  if (!warehouseSiteId.value) {
    proxy?.$modal.msgWarning('请选择出库仓库')
    return
  }
  // 过滤空行时保留原始行号，避免提示与表格行错位
  const validRows: { row: PartRow; line: number }[] = rows.value
    .map((row: PartRow, index: number): { row: PartRow; line: number } => ({ row, line: index + 1 }))
    .filter((item: { row: PartRow; line: number }) => !!item.row.materialId)
  if (validRows.length === 0) {
    proxy?.$modal.msgWarning('请至少添加一条备件')
    return
  }
  for (const { row, line } of validRows) {
    if (!row.planQty || Number(row.planQty) <= 0) {
      proxy?.$modal.msgWarning(`第 ${line} 行：计划领用量必须大于 0`)
      return
    }
    if (!row.zoneSiteId) {
      proxy?.$modal.msgWarning(`第 ${line} 行：请选择库区`)
      return
    }
    if (!row.locationSiteId) {
      proxy?.$modal.msgWarning(`第 ${line} 行：请选择库位`)
      return
    }
  }
  const seq = openSeq
  submitting.value = true
  addRepairPart(current.value.id!, {
    items: validRows.map(({ row }) => ({
      materialId: row.materialId,
      planQty: row.planQty,
      warehouseSiteId: warehouseSiteId.value,
      zoneSiteId: row.zoneSiteId,
      locationSiteId: row.locationSiteId,
      lotNo: row.lotNo?.trim() || undefined,
    })),
  })
    .then((res) => {
      // 成功提示与刷新恒执行，仅关闭动作受实例序号守卫（旧响应不得关掉新对话框）
      proxy?.$modal.msgSuccess(`备件已登记，领料草稿：${res.data || '-'}`)
      emit('success')
      if (seq === openSeq) {
        visible.value = false
      }
    })
    .finally(() => {
      if (seq === openSeq) {
        submitting.value = false
      }
    })
}

/** 提交中禁止 X/ESC/遮罩关闭，避免关闭后重开造成重复登记 */
function handleBeforeClose(done: () => void) {
  if (submitting.value) return
  done()
}

defineExpose({ open })
</script>

<template>
  <el-dialog
    v-model="visible"
    title="登记维修备件"
    width="1000px"
    append-to-body
    destroy-on-close
    :close-on-click-modal="false"
    :before-close="handleBeforeClose"
  >
    <el-descriptions :column="2" border size="small" class="summary">
      <el-descriptions-item label="维修单号">{{ current.repairNo || '-' }}</el-descriptions-item>
      <el-descriptions-item label="资产">{{ current.assetCode }} {{ current.assetName }}</el-descriptions-item>
    </el-descriptions>

    <el-form label-width="90px">
      <el-form-item label="出库仓库" required>
        <site-selector v-model="warehouseSiteId" domain-code="WAREHOUSE" usage-code="WAREHOUSE" placeholder="请选择出库仓库" @change="handleWarehouseChange" />
      </el-form-item>
    </el-form>

    <el-table :data="rows" border size="small">
      <el-table-column label="物料" min-width="240">
        <template #default="scope">
          <el-select
            v-model="scope.row.materialId"
            filterable
            remote
            :remote-method="searchMaterials"
            :loading="materialLoading"
            clearable
            placeholder="按编码/名称搜索物料"
            style="width: 100%"
            @change="handleMaterialChange(scope.row as PartRow)"
          >
            <el-option
              v-for="material in materialOptions"
              :key="material.id"
              :label="`${material.materialCode || ''} ${material.materialName || ''}`"
              :value="material.id!"
            >
              <span>{{ material.materialCode }} {{ material.materialName }}</span>
              <span class="option-sub">{{ material.specModel }}</span>
            </el-option>
          </el-select>
        </template>
      </el-table-column>
      <el-table-column label="规格型号" width="130" show-overflow-tooltip>
        <template #default="scope">{{ scope.row.specModel || '-' }}</template>
      </el-table-column>
      <el-table-column label="计划领用" width="110">
        <template #default="scope">
          <el-input-number v-model="scope.row.planQty" :min="0" :precision="3" :controls="false" style="width: 100%" />
        </template>
      </el-table-column>
      <el-table-column label="库区" width="180">
        <template #default="scope">
          <site-selector
            v-if="warehouseSiteId"
            v-model="scope.row.zoneSiteId"
            domain-code="WAREHOUSE" usage-code="ZONE"
            :parent-id="warehouseSiteId"
            placeholder="选择库区"
            @change="handleRowZoneChange(scope.row as PartRow)"
          />
          <el-input v-else disabled placeholder="请先选仓库" />
        </template>
      </el-table-column>
      <el-table-column label="库位" width="180">
        <template #default="scope">
          <site-selector
            v-if="scope.row.zoneSiteId"
            v-model="scope.row.locationSiteId"
            domain-code="WAREHOUSE" usage-code="BIN"
            :parent-id="scope.row.zoneSiteId"
            placeholder="选择库位"
          />
          <el-input v-else disabled placeholder="请先选库区" />
        </template>
      </el-table-column>
      <el-table-column label="批次号" width="130">
        <template #default="scope">
          <el-input v-model="scope.row.lotNo" placeholder="选填" maxlength="64" />
        </template>
      </el-table-column>
      <el-table-column label="操作" width="70" align="center">
        <template #default="scope">
          <el-button link type="danger" icon="Delete" @click="removeRow(scope.$index)" />
        </template>
      </el-table-column>
    </el-table>

    <el-button class="add-line" type="primary" plain icon="Plus" size="small" @click="addRow">添加备件行</el-button>

    <template #footer>
      <el-button :disabled="submitting" @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="submitForm">登记并生成领料草稿</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.summary {
  margin-bottom: 14px;
}
.add-line {
  margin-top: 10px;
}
.option-sub {
  float: right;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
</style>
