<script setup lang="ts" name="BomItemEditor">
/**
 * BOM 子件明细编辑器（仅草稿可保存）
 *
 * - 整表替换语义：提交的是完整明细，后端先做循环引用校验再落库
 * - 行号留空由服务端按 10 递增自动编排；手工填写时同 BOM 内不可重复
 * - 每行可维护替代料（替代组/优先级/用量系数/生效失效日期）
 * - 保存前本地先做必填与正数校验，避免无效请求；后端仍会二次校验引用关系
 * - 事件：@success — 保存成功后触发（父组件刷新明细与列表）
 */
import type { MaterialBom, MaterialBomItem, MaterialBomSubstitute } from '@/types/api/plm/bom/bom'
import type { MaterialOption, MaterialUnitOption } from '@/types/api/plm/material/info'
import { saveBomItems } from '@/api/plm/bom/bom'
import { loadMaterialOptions, loadMaterialUnitOptions, materialOptionLabel } from '../common/shared'

const emit = defineEmits<{ success: [] }>()
const { proxy } = getCurrentInstance()

const { erp_bom_supply_type } = useDict('erp_bom_supply_type')

const visible = ref(false)
const saving = ref(false)
const bomNo = ref('')
const bomId = ref('')
const items = ref<MaterialBomItem[]>([])
const materialOptions = ref<MaterialOption[]>([])
/** 发料单位下拉：value = 字典 erp_material_unit 的 dict_code，与 unit_id 同口径 */
const unitOptions = ref<MaterialUnitOption[]>([])

/** 替代料子弹窗 */
const subVisible = ref(false)
const subIndex = ref(-1)

/** 详情返回的 Long/Decimal 可能是字符串，数值控件统一转 number */
function toNumberOrUndefined(value?: number | string | null) {
  if (value === null || value === undefined || value === '') return undefined
  const num = Number(value)
  return Number.isNaN(num) ? undefined : num
}

function todayStr(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

/** 回填时补默认值：配比 1/1、损耗 0、正常领料；unitId 是雪花 ID，保持字符串不转 number */
function normalizeItem(item: MaterialBomItem): MaterialBomItem {
  return {
    ...item,
    numeratorQty: toNumberOrUndefined(item.numeratorQty) ?? 1,
    denominatorQty: toNumberOrUndefined(item.denominatorQty) ?? 1,
    scrapRate: toNumberOrUndefined(item.scrapRate) ?? 0,
    supplyType: item.supplyType || '1',
    substitutes: (item.substitutes || []).map((sub) => ({
      ...sub,
      priority: toNumberOrUndefined(sub.priority),
      replaceRatio: toNumberOrUndefined(sub.replaceRatio) ?? 1,
    })),
  }
}

/** 打开编辑器（草稿详情） */
function open(bom: MaterialBom) {
  bomId.value = bom.id || ''
  bomNo.value = bom.bomNo || ''
  items.value = (bom.items || []).map(normalizeItem)
  visible.value = true
  loadMaterialOptions().then((options) => {
    materialOptions.value = options
  })
  loadMaterialUnitOptions().then((options) => {
    unitOptions.value = options
  })
}

function addItem() {
  items.value.push({
    numeratorQty: 1,
    denominatorQty: 1,
    scrapRate: 0,
    supplyType: '1',
    substitutes: [],
  })
}

function removeItem(index: number) {
  items.value.splice(index, 1)
}

/* ========== 替代料维护 ========== */
const currentSubstitutes = computed<MaterialBomSubstitute[]>(() => {
  const item = items.value[subIndex.value]
  return item?.substitutes || []
})

function openSubstitutes(index: number) {
  subIndex.value = index
  if (!items.value[index].substitutes) {
    items.value[index].substitutes = []
  }
  subVisible.value = true
}

function addSubstitute() {
  const list = items.value[subIndex.value]?.substitutes
  if (!list) return
  list.push({
    replaceGroup: 'A',
    priority: list.length + 1,
    replaceRatio: 1,
    effectiveDate: todayStr(),
  })
}

function removeSubstitute(index: number) {
  items.value[subIndex.value]?.substitutes?.splice(index, 1)
}

/* ========== 校验与保存 ========== */
function validate(): string | null {
  const usedLineNos = new Set<number>()
  for (let i = 0; i < items.value.length; i++) {
    const item = items.value[i]
    const rowNo = i + 1
    if (!item.childMaterialId) return `第 ${rowNo} 行：请选择子件物料`
    if (!item.unitId) return `第 ${rowNo} 行：请选择发料计量单位`
    if (!item.numeratorQty || item.numeratorQty <= 0) return `第 ${rowNo} 行：用量分子必须大于0`
    if (!item.denominatorQty || item.denominatorQty <= 0) return `第 ${rowNo} 行：用量分母必须大于0`
    if (item.scrapRate !== undefined && item.scrapRate !== null && item.scrapRate < 0) {
      return `第 ${rowNo} 行：损耗率不能为负数`
    }
    if (item.lineNo !== undefined && item.lineNo !== null) {
      if (usedLineNos.has(item.lineNo)) return `第 ${rowNo} 行：行号 ${item.lineNo} 重复`
      usedLineNos.add(item.lineNo)
    }
    const seenSubMaterialIds = new Set<string>()
    for (const sub of item.substitutes || []) {
      if (!sub.subMaterialId) return `第 ${rowNo} 行替代料：请选择替代物料`
      if (seenSubMaterialIds.has(sub.subMaterialId)) return `第 ${rowNo} 行替代料：同一子件行下替代物料不能重复`
      seenSubMaterialIds.add(sub.subMaterialId)
      if (!sub.replaceRatio || sub.replaceRatio <= 0) return `第 ${rowNo} 行替代料：用量系数必须大于0`
      if (sub.expireDate && sub.effectiveDate && sub.expireDate < sub.effectiveDate) {
        return `第 ${rowNo} 行替代料：失效日期不能早于生效日期`
      }
    }
  }
  return null
}

/** 提交载荷：剔除主键，服务端整表重建 */
function toPayload(): MaterialBomItem[] {
  return items.value.map((item: MaterialBomItem) => {
    const payload: MaterialBomItem = {
      lineNo: item.lineNo,
      childMaterialId: item.childMaterialId,
      unitId: item.unitId,
      numeratorQty: item.numeratorQty,
      denominatorQty: item.denominatorQty,
      scrapRate: item.scrapRate,
      operationSeq: item.operationSeq,
      positionNo: item.positionNo,
      supplyType: item.supplyType,
      remark: item.remark,
    }
    payload.substitutes = (item.substitutes || []).map((sub: MaterialBomSubstitute) => ({
      subMaterialId: sub.subMaterialId,
      replaceGroup: sub.replaceGroup,
      priority: sub.priority,
      replaceRatio: sub.replaceRatio,
      effectiveDate: sub.effectiveDate,
      expireDate: sub.expireDate,
      remark: sub.remark,
    }))
    return payload
  })
}

function submit() {
  if (!bomId.value) return
  const error = validate()
  if (error) {
    proxy.$modal.msgError(error)
    return
  }
  saving.value = true
  saveBomItems({ bomId: bomId.value, itemList: toPayload() })
    .then(() => {
      proxy.$modal.msgSuccess('明细保存成功')
      visible.value = false
      emit('success')
    })
    .finally(() => {
      saving.value = false
    })
}

defineExpose({ open })
</script>

<template>
  <el-dialog title="维护BOM子件明细" v-model="visible" width="1240px" top="4vh" append-to-body destroy-on-close>
    <div class="editor-header">
      <span class="editor-title">BOM：{{ bomNo || '-' }}</span>
      <span class="editor-tip">整表保存：提交后以当前列表为准整体替换；行号留空由系统按 10 递增编排。</span>
    </div>

    <div class="mb8">
      <el-button type="primary" plain icon="Plus" @click="addItem">添加子件</el-button>
    </div>

    <el-table :data="items" size="small" border max-height="480">
      <el-table-column label="行号" align="center" width="90">
        <template #default="scope">
          <el-input-number
            v-model="scope.row.lineNo"
            :min="1"
            :precision="0"
            :controls="false"
            placeholder="自动"
            style="width: 100%"
          />
        </template>
      </el-table-column>
      <el-table-column label="子件物料" align="left" min-width="220">
        <template #default="scope">
          <el-select v-model="scope.row.childMaterialId" placeholder="搜索编码/名称" filterable style="width: 100%">
            <el-option
              v-for="item in materialOptions"
              :key="item.id"
              :label="materialOptionLabel(item)"
              :value="item.id"
            />
          </el-select>
        </template>
      </el-table-column>
      <el-table-column label="发料单位" align="center" width="120">
        <template #default="scope">
          <el-select v-model="scope.row.unitId" placeholder="请选择" filterable style="width: 100%">
            <el-option v-for="item in unitOptions" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </template>
      </el-table-column>
      <el-table-column label="分子" align="center" width="100">
        <template #default="scope">
          <el-input-number
            v-model="scope.row.numeratorQty"
            :min="0.000001"
            :precision="6"
            :controls="false"
            style="width: 100%"
          />
        </template>
      </el-table-column>
      <el-table-column label="分母" align="center" width="100">
        <template #default="scope">
          <el-input-number
            v-model="scope.row.denominatorQty"
            :min="0.000001"
            :precision="6"
            :controls="false"
            style="width: 100%"
          />
        </template>
      </el-table-column>
      <el-table-column label="损耗率%" align="center" width="100">
        <template #default="scope">
          <el-input-number v-model="scope.row.scrapRate" :min="0" :precision="4" :controls="false" style="width: 100%" />
        </template>
      </el-table-column>
      <el-table-column label="工序号" align="center" width="110">
        <template #default="scope">
          <el-input v-model="scope.row.operationSeq" placeholder="OP10" maxlength="32" />
        </template>
      </el-table-column>
      <el-table-column label="位号" align="center" width="120">
        <template #default="scope">
          <el-input v-model="scope.row.positionNo" placeholder="R1,R2" maxlength="255" />
        </template>
      </el-table-column>
      <el-table-column label="供应方式" align="center" width="130">
        <template #default="scope">
          <el-select v-model="scope.row.supplyType" style="width: 100%">
            <el-option v-for="item in erp_bom_supply_type" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </template>
      </el-table-column>
      <el-table-column label="替代料" align="center" width="100">
        <template #default="scope">
          <el-button link type="primary" @click="openSubstitutes(scope.$index)">
            维护({{ scope.row.substitutes?.length || 0 }})
          </el-button>
        </template>
      </el-table-column>
      <el-table-column label="操作" align="center" width="80" fixed="right">
        <template #default="scope">
          <el-button link type="danger" icon="Delete" @click="removeItem(scope.$index)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <template #footer>
      <div class="dialog-footer">
        <el-button type="primary" :loading="saving" @click="submit">保存明细</el-button>
        <el-button @click="visible = false">取 消</el-button>
      </div>
    </template>

    <!-- ==================== 替代料子弹窗 ==================== -->
    <el-dialog
      :title="`替代料维护 - 第 ${subIndex + 1} 行`"
      v-model="subVisible"
      width="900px"
      append-to-body
      destroy-on-close
    >
      <div class="mb8">
        <el-button type="primary" plain icon="Plus" @click="addSubstitute">添加替代料</el-button>
        <span class="editor-tip">同组内按优先级从小到大替换；系数表示 1 单位原物料折合的替代料数量。</span>
      </div>
      <el-table :data="currentSubstitutes" size="small" border max-height="360">
        <el-table-column label="替代物料" align="left" min-width="220">
          <template #default="scope">
            <el-select v-model="scope.row.subMaterialId" placeholder="搜索编码/名称" filterable style="width: 100%">
              <el-option
                v-for="item in materialOptions"
                :key="item.id"
                :label="materialOptionLabel(item)"
                :value="item.id"
              />
            </el-select>
          </template>
        </el-table-column>
        <el-table-column label="替代组" align="center" width="100">
          <template #default="scope">
            <el-input v-model="scope.row.replaceGroup" maxlength="16" />
          </template>
        </el-table-column>
        <el-table-column label="优先级" align="center" width="90">
          <template #default="scope">
            <el-input-number v-model="scope.row.priority" :min="1" :precision="0" :controls="false" style="width: 100%" />
          </template>
        </el-table-column>
        <el-table-column label="用量系数" align="center" width="110">
          <template #default="scope">
            <el-input-number
              v-model="scope.row.replaceRatio"
              :min="0.000001"
              :precision="6"
              :controls="false"
              style="width: 100%"
            />
          </template>
        </el-table-column>
        <el-table-column label="生效日期" align="center" width="140">
          <template #default="scope">
            <el-date-picker
              v-model="scope.row.effectiveDate"
              type="date"
              value-format="YYYY-MM-DD"
              style="width: 100%"
            />
          </template>
        </el-table-column>
        <el-table-column label="失效日期" align="center" width="140">
          <template #default="scope">
            <el-date-picker v-model="scope.row.expireDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
          </template>
        </el-table-column>
        <el-table-column label="操作" align="center" width="80">
          <template #default="scope">
            <el-button link type="danger" icon="Delete" @click="removeSubstitute(scope.$index)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
      <template #footer>
        <div class="dialog-footer">
          <el-button type="primary" @click="subVisible = false">完 成</el-button>
        </div>
      </template>
    </el-dialog>
  </el-dialog>
</template>

<style scoped>
.editor-header {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 12px;
  margin-bottom: 12px;
}
.editor-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}
.editor-tip {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>
