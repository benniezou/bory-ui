<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { ElMessage } from 'element-plus';
import { Plus, Delete, MagicStick, Search, Refresh } from '@element-plus/icons-vue';
import MaterialSelectorDialog from './MaterialSelectorDialog.vue';
import type {
  ErpBatchStockItem,
  ErpBatchStockQuery,
  ErpBatchStockResult,
  ErpDetailRow,
  ErpEditableColumn,
  ErpMaterialItem,
  ErpMaterialPageResult,
  ErpMaterialQuery,
  ErpSelectOption
} from './types/editable-table';

interface Props {
  columns: ErpEditableColumn[];
  quantityField?: string;
  unitPriceField?: string;
  amountField?: string;
  availableStockField?: string;
  showAvailableStock?: boolean;
  availableStockWidth?: number | string;
  stockPrecision?: number;
  amountPrecision?: number;
  readonly?: boolean;
  height?: string | number;
  autoAppendRow?: boolean;
  createDefaultRow?: () => Partial<ErpDetailRow>;
  fetchMaterials?: (query: ErpMaterialQuery) => Promise<ErpMaterialPageResult>;
  fetchBatchStock?: (query: ErpBatchStockQuery) => Promise<ErpBatchStockResult>;
  autoRefreshStockOnWarehouseChange?: boolean;
  materialCategoryOptions?: ErpSelectOption[];
  warehouseSiteId?: string;
  mapMaterialToRow?: (material: ErpMaterialItem, currentRow: ErpDetailRow) => Partial<ErpDetailRow>;
}

const props = withDefaults(defineProps<Props>(), {
  quantityField: 'quantity',
  unitPriceField: 'unitPrice',
  amountField: 'amount',
  availableStockField: 'availableStock',
  showAvailableStock: true,
  availableStockWidth: 115,
  stockPrecision: 2,
  amountPrecision: 2,
  readonly: false,
  height: 360,
  autoAppendRow: true,
  createDefaultRow: () => ({}),
  fetchMaterials: undefined,
  fetchBatchStock: undefined,
  autoRefreshStockOnWarehouseChange: true,
  materialCategoryOptions: () => [],
  warehouseSiteId: undefined,
  mapMaterialToRow: undefined
});

const modelValue = defineModel<ErpDetailRow[]>({ default: () => [] });

const emit = defineEmits<{
  (e: 'row-add', row: ErpDetailRow, index: number): void;
  (e: 'row-remove', row: ErpDetailRow, index: number): void;
  (e: 'cell-change', payload: { row: ErpDetailRow; rowIndex: number; prop: string; value: unknown }): void;
  (e: 'select-change', payload: { row: ErpDetailRow; rowIndex: number; prop: string; option?: ErpSelectOption }): void;
  (e: 'material-select', payload: { materials: ErpMaterialItem[]; rowIndex: number; row: ErpDetailRow }): void;
  (e: 'open-material-selector', payload: { rowIndex: number; row: ErpDetailRow; keyword: string }): void;
  (e: 'stock-refreshed', payload: { warehouseSiteId?: string; updatedCount: number; rows: ErpDetailRow[] }): void;
}>();

const tableWrapperRef = ref<HTMLElement | null>(null);
const selectedRows = ref<ErpDetailRow[]>([]);
const invalidCells = ref<Set<string>>(new Set());
const stockRefreshing = ref(false);
let stockRefreshSeq = 0;

const materialDialogVisible = ref(false);
const activeMaterialRowIndex = ref<number>(0);
const activeMaterialKeyword = ref<string>('');

const canRefreshStock = computed(() =>
  Boolean(props.fetchBatchStock || (props.fetchMaterials && props.showAvailableStock))
);
const editableColumns = computed(() =>
  props.columns.filter((col: ErpEditableColumn) => col.editable !== false && col.prop !== props.amountField)
);

const generateRowId = (): string =>
  `row_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

const roundNumber = (val: number, precision: number): number => {
  const factor = Math.pow(10, precision);
  return Math.round((val + Number.EPSILON) * factor) / factor;
};

const formatNumber = (val: unknown, precision: number): string => {
  const num = Number(val ?? 0);
  const safeNum = Number.isFinite(num) ? num : 0;
  return roundNumber(safeNum, precision).toLocaleString('zh-CN', {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision
  });
};

const recalculateRowAmount = (row: ErpDetailRow): void => {
  const qty = Number(row[props.quantityField] ?? 0);
  const price = Number(row[props.unitPriceField] ?? 0);
  row[props.amountField] = roundNumber((Number.isFinite(qty) ? qty : 0) * (Number.isFinite(price) ? price : 0), props.amountPrecision);
};

const buildRow = (partial?: Partial<ErpDetailRow>): ErpDetailRow => {
  const newRow: ErpDetailRow = {
    _rowId: generateRowId(),
    [props.availableStockField]: 0,
    [props.quantityField]: 1,
    [props.unitPriceField]: 0,
    [props.amountField]: 0,
    ...props.createDefaultRow(),
    ...partial
  };
  recalculateRowAmount(newRow);
  return newRow;
};

const addRow = async (focusFirstCell = true): Promise<ErpDetailRow> => {
  const newRow = buildRow();
  const nextList = [...modelValue.value, newRow];
  modelValue.value = nextList;
  const newIndex = nextList.length - 1;
  emit('row-add', newRow, newIndex);

  if (focusFirstCell && !props.readonly && editableColumns.value.length > 0) {
    await nextTick();
    focusCell(newIndex, editableColumns.value[0].prop);
  }
  return newRow;
};

const removeRow = (index: number): void => {
  if (props.readonly) return;
  const target = modelValue.value[index];
  if (!target) return;
  modelValue.value = modelValue.value.filter((_: ErpDetailRow, idx: number) => idx !== index);
  emit('row-remove', target, index);
};

const batchRemoveRows = (): void => {
  if (props.readonly || selectedRows.value.length === 0) return;
  const targetIds = new Set(selectedRows.value.map((r: ErpDetailRow) => r._rowId));
  modelValue.value.forEach((row: ErpDetailRow, index: number) => {
    if (targetIds.has(row._rowId)) emit('row-remove', row, index);
  });
  modelValue.value = modelValue.value.filter((r: ErpDetailRow) => !targetIds.has(r._rowId));
  selectedRows.value = [];
};

const handleSelectionChange = (rows: ErpDetailRow[]): void => {
  selectedRows.value = rows;
};

const focusCell = (rowIndex: number, prop: string): boolean => {
  const container = tableWrapperRef.value as HTMLElement | null;
  if (!container) return false;
  const cellEl = container.querySelector<HTMLElement>(
    `[data-erp-row="${rowIndex}"][data-erp-prop="${prop}"]`
  );
  if (!cellEl) return false;

  const focusable =
    cellEl.querySelector<HTMLInputElement>('input:not([disabled]), textarea:not([disabled])') ||
    cellEl.querySelector<HTMLElement>('[tabindex]');
  if (focusable) {
    focusable.focus();
    if (focusable instanceof HTMLInputElement && focusable.type === 'text') {
      focusable.select();
    }
    return true;
  }
  return false;
};

const handleFieldChange = (row: ErpDetailRow, rowIndex: number, prop: string, val: unknown): void => {
  const cellKey = `${row._rowId}:${prop}`;
  if (invalidCells.value.has(cellKey) && val !== '' && val !== null && val !== undefined) {
    invalidCells.value.delete(cellKey);
  }
  row[prop] = val;
  if (prop === props.quantityField || prop === props.unitPriceField) {
    recalculateRowAmount(row);
  }
  emit('cell-change', { row, rowIndex, prop, value: val });
};

const handleSelectChange = (
  row: ErpDetailRow,
  rowIndex: number,
  prop: string,
  val: string | number,
  options?: ErpSelectOption[]
): void => {
  const matched = options?.find((item) => item.value === val);
  handleFieldChange(row, rowIndex, prop, val);
  emit('select-change', { row, rowIndex, prop, option: matched });
};

const triggerMaterialSelector = (rowIndex: number, row: ErpDetailRow, keyword = ''): void => {
  if (props.readonly) return;
  activeMaterialRowIndex.value = rowIndex;
  activeMaterialKeyword.value = keyword;

  if (props.fetchMaterials) {
    materialDialogVisible.value = true;
  } else {
    emit('open-material-selector', { rowIndex, row, keyword });
  }
};

const defaultMapMaterial = (material: ErpMaterialItem, currentRow: ErpDetailRow): Partial<ErpDetailRow> => {
  const nextQty = Number(currentRow[props.quantityField] ?? 1) || 1;
  const nextPrice =
    material.defaultPrice !== undefined
      ? Number(material.defaultPrice)
      : Number(currentRow[props.unitPriceField] ?? 0);

  return {
    materialId: material.id,
    materialCode: material.materialCode,
    materialName: material.materialName,
    spec: material.spec ?? '',
    unit: material.unit ?? '',
    [props.availableStockField]: Number(material.availableStock ?? 0),
    [props.quantityField]: nextQty,
    [props.unitPriceField]: nextPrice,
    [props.amountField]: roundNumber(nextQty * nextPrice, props.amountPrecision)
  };
};

const handleMaterialConfirm = async (materials: ErpMaterialItem[]): Promise<void> => {
  if (materials.length === 0) return;
  const startIdx = activeMaterialRowIndex.value;
  const list = [...modelValue.value];
  const baseRow = list[startIdx] ?? buildRow();

  const mappedFirst = props.mapMaterialToRow
    ? props.mapMaterialToRow(materials[0], baseRow)
    : defaultMapMaterial(materials[0], baseRow);

  const updatedFirstRow = buildRow({ ...baseRow, ...mappedFirst });
  list[startIdx] = updatedFirstRow;

  const extraRows: ErpDetailRow[] = [];
  for (let i = 1; i < materials.length; i++) {
    const mappedExtra = props.mapMaterialToRow
      ? props.mapMaterialToRow(materials[i], buildRow())
      : defaultMapMaterial(materials[i], buildRow());
    extraRows.push(buildRow(mappedExtra));
  }

  if (extraRows.length > 0) {
    list.splice(startIdx + 1, 0, ...extraRows);
  }

  modelValue.value = list;
  invalidCells.value.delete(`${updatedFirstRow._rowId}:materialCode`);

  emit('material-select', { materials, rowIndex: startIdx, row: updatedFirstRow });
  await nextTick();
  focusCell(startIdx, props.quantityField);
};

const parseBatchStockMap = (
  rawResult: ErpBatchStockResult
): { byId: Map<string, number>; byCode: Map<string, number> } => {
  const byId = new Map<string, number>();
  const byCode = new Map<string, number>();

  if (Array.isArray(rawResult)) {
    for (const item of rawResult) {
      const stock = Number(item.availableStock ?? 0);
      const safeStock = Number.isFinite(stock) ? stock : 0;
      if (item.materialId !== undefined && item.materialId !== null && String(item.materialId) !== '') {
        byId.set(String(item.materialId), safeStock);
      }
      if (item.materialCode) {
        byCode.set(String(item.materialCode).trim().toLowerCase(), safeStock);
      }
    }
    return { byId, byCode };
  }

  for (const [key, val] of Object.entries(rawResult ?? {})) {
    const stock = typeof val === 'number' ? val : Number(val?.availableStock ?? 0);
    const safeStock = Number.isFinite(stock) ? stock : 0;
    byId.set(key.trim(), safeStock);
    byCode.set(key.trim().toLowerCase(), safeStock);
  }
  return { byId, byCode };
};

const refreshAllStock = async (targetWarehouseCode?: string): Promise<number> => {
  const effectiveWarehouse = targetWarehouseCode ?? props.warehouseSiteId;
  const rows = modelValue.value;

  const validRows = rows.filter((r: ErpDetailRow) => {
    const code = String(r.materialCode ?? '').trim();
    const id = r.materialId;
    return Boolean(code) || (id !== undefined && id !== null && String(id).trim() !== '');
  });

  if (validRows.length === 0 || (!props.fetchBatchStock && !props.fetchMaterials)) {
    return 0;
  }

  const currentSeq = ++stockRefreshSeq;
  stockRefreshing.value = true;

  try {
    const materialCodes = Array.from(
      new Set(validRows.map((r: ErpDetailRow) => String(r.materialCode ?? '').trim()).filter(Boolean))
    );
    const materialIds = Array.from(
      new Set(
        validRows
          .map((r: ErpDetailRow) => r.materialId)
          .filter((id: unknown): id is string | number => id !== undefined && id !== null && String(id).trim() !== '')
      )
    );

    let byId = new Map<string, number>();
    let byCode = new Map<string, number>();

    if (props.fetchBatchStock) {
      const res = await props.fetchBatchStock({
        warehouseSiteId: effectiveWarehouse,
        materialCodes,
        materialIds
      });
      const parsed = parseBatchStockMap(res);
      byId = parsed.byId;
      byCode = parsed.byCode;
    } else if (props.fetchMaterials) {
      const res = await props.fetchMaterials({
        pageNum: 1,
        pageSize: Math.max(materialCodes.length * 2, 50),
        keyword: materialCodes.join(' '),
        warehouseSiteId: effectiveWarehouse
      });
      const listAsStock: ErpBatchStockItem[] = (res.list ?? []).map((m: ErpMaterialItem) => ({
        materialId: m.id,
        materialCode: m.materialCode,
        availableStock: m.availableStock
      }));
      const parsed = parseBatchStockMap(listAsStock);
      byId = parsed.byId;
      byCode = parsed.byCode;
    }

    if (currentSeq !== stockRefreshSeq) return 0;

    let updatedCount = 0;
    const nextRows = modelValue.value.map((row: ErpDetailRow) => {
      const idKey = row.materialId !== undefined && row.materialId !== null ? String(row.materialId).trim() : '';
      const codeKey = String(row.materialCode ?? '').trim().toLowerCase();

      let matchedStock: number | undefined;
      if (idKey && byId.has(idKey)) matchedStock = byId.get(idKey);
      else if (codeKey && byCode.has(codeKey)) matchedStock = byCode.get(codeKey);

      if (matchedStock !== undefined) {
        updatedCount++;
        return {
          ...row,
          [props.availableStockField]: roundNumber(matchedStock, props.stockPrecision)
        };
      }
      return row;
    });

    modelValue.value = nextRows;
    emit('stock-refreshed', { warehouseSiteId: effectiveWarehouse, updatedCount, rows: nextRows });
    return updatedCount;
  } catch {
    if (currentSeq === stockRefreshSeq) ElMessage.error('批量刷新物料可用库存失败');
    return 0;
  } finally {
    if (currentSeq === stockRefreshSeq) stockRefreshing.value = false;
  }
};

watch(
  () => props.warehouseSiteId,
  (newWh?: string, oldWh?: string) => {
    if (!props.autoRefreshStockOnWarehouseChange || newWh === oldWh || !newWh) return;
    refreshAllStock(newWh);
  }
);

const getStockStatusClass = (row: ErpDetailRow): string => {
  const stock = Number(row[props.availableStockField] ?? 0);
  const qty = Number(row[props.quantityField] ?? 0);
  if (stock <= 0) return 'is-stock-empty';
  if (qty > stock) return 'is-stock-shortage';
  return 'is-stock-ok';
};

const handleCellKeydown = async (
  event: KeyboardEvent | Event,
  rowIndex: number,
  prop: string
): Promise<void> => {
  const kbEvent = event as KeyboardEvent;
  if (kbEvent.isComposing) return;
  if (kbEvent.key !== 'Enter' || props.readonly) return;

  kbEvent.preventDefault();
  kbEvent.stopPropagation();

  const cols = editableColumns.value;
  const colIdx = cols.findIndex((c: ErpEditableColumn) => c.prop === prop);
  if (colIdx === -1) return;

  if (kbEvent.shiftKey) {
    if (colIdx > 0) focusCell(rowIndex, cols[colIdx - 1].prop);
    else if (rowIndex > 0) focusCell(rowIndex - 1, cols[cols.length - 1].prop);
    return;
  }

  if (colIdx < cols.length - 1) {
    focusCell(rowIndex, cols[colIdx + 1].prop);
    return;
  }

  const isLastRow = rowIndex === modelValue.value.length - 1;
  if (isLastRow && props.autoAppendRow) await addRow(true);
  else if (!isLastRow) focusCell(rowIndex + 1, cols[0].prop);
};

const getSummaries = (param: { columns: Array<{ property?: string }>; data: ErpDetailRow[] }): string[] => {
  const { columns: tableCols, data } = param;
  return tableCols.map((tCol, idx) => {
    if (idx === 0) return '合计';
    const prop = tCol.property;
    if (!prop) return '';

    if (props.showAvailableStock && prop === props.availableStockField) {
      const totalStock = data.reduce((acc, item) => acc + (Number(item[prop] ?? 0) || 0), 0);
      return formatNumber(totalStock, props.stockPrecision);
    }

    const colDef = props.columns.find((c: ErpEditableColumn) => c.prop === prop);
    if (!colDef || colDef.summary !== 'sum') return '';

    const total = data.reduce((acc, item) => {
      const num = Number(item[prop] ?? 0);
      return acc + (Number.isFinite(num) ? num : 0);
    }, 0);

    const precision = prop === props.amountField ? props.amountPrecision : (colDef.precision ?? 2);
    return `${colDef.summaryPrefix ?? ''}${formatNumber(total, precision)}`;
  });
};

const validateRows = (): boolean => {
  invalidCells.value.clear();
  let valid = true;
  const firstInvalid = { rowIndex: -1, prop: '' };

  modelValue.value.forEach((row: ErpDetailRow, rIdx: number) => {
    props.columns.forEach((col: ErpEditableColumn) => {
      if (!col.required) return;
      const val = row[col.prop];
      const isEmpty = val === undefined || val === null || String(val).trim() === '';
      if (isEmpty) {
        valid = false;
        invalidCells.value.add(`${row._rowId}:${col.prop}`);
        if (firstInvalid.rowIndex < 0) {
          firstInvalid.rowIndex = rIdx;
          firstInvalid.prop = col.prop;
        }
      }
    });
  });

  if (firstInvalid.rowIndex >= 0) {
    const { rowIndex, prop } = firstInvalid;
    nextTick(() => focusCell(rowIndex, prop));
  }
  if (!valid) ElMessage.warning('请完善明细表中标红的必填项');
  return valid;
};

defineExpose({
  addRow,
  removeRow,
  batchRemoveRows,
  focusCell,
  validateRows,
  triggerMaterialSelector,
  refreshAllStock
});
</script>

<template>
  <div ref="tableWrapperRef" class="erp-editable-table">
    <div v-if="!readonly" class="erp-table-toolbar">
      <div class="toolbar-left">
        <el-button type="primary" size="small" :icon="Plus" @click="addRow(true)">新增行</el-button>
        <el-button
          v-if="fetchMaterials"
          type="success"
          plain
          size="small"
          :icon="Search"
          @click="triggerMaterialSelector(Math.max(modelValue.length - 1, 0), modelValue[Math.max(modelValue.length - 1, 0)] ?? buildRow(), '')"
        >
          检索物料
        </el-button>
        <el-button
          v-if="canRefreshStock && showAvailableStock"
          type="info"
          plain
          size="small"
          :icon="Refresh"
          :loading="stockRefreshing"
          @click="refreshAllStock(warehouseSiteId)"
        >
          刷新库存
        </el-button>
        <el-button
          type="danger"
          plain
          size="small"
          :icon="Delete"
          :disabled="selectedRows.length === 0"
          @click="batchRemoveRows"
        >
          删除选中 ({{ selectedRows.length }})
        </el-button>
        <slot name="toolbar-extra" />
      </div>
      <div class="toolbar-right">
        <span v-if="stockRefreshing" class="refresh-status">正在同步仓库库存...</span>
        <span class="shortcut-tip">
          <el-icon><MagicStick /></el-icon>
          Enter 跳转下一格，末格回车自动增行
        </span>
      </div>
    </div>

    <el-table
      v-loading="stockRefreshing"
      :data="modelValue"
      row-key="_rowId"
      border
      stripe
      size="small"
      :height="height"
      show-summary
      :summary-method="getSummaries"
      class="erp-grid-table"
      @selection-change="handleSelectionChange"
    >
      <el-table-column v-if="!readonly" type="selection" width="40" align="center" fixed="left" />
      <el-table-column type="index" label="#" width="48" align="center" fixed="left" />

      <template v-for="col in columns" :key="col.prop">
        <el-table-column
          :prop="col.prop"
          :label="col.label"
          :width="col.width"
          :min-width="col.minWidth ?? 120"
          :align="col.align ?? (col.type === 'number' || col.prop === amountField ? 'right' : 'left')"
        >
          <template #header>
            <span :class="{ 'is-required': col.required }">{{ col.label }}</span>
          </template>

          <template #default="{ row, $index }">
            <span v-if="col.prop === amountField" class="erp-amount-cell tabular-nums">
              {{ formatNumber(row[amountField], amountPrecision) }}
            </span>

            <span
              v-else-if="readonly || col.editable === false"
              class="erp-readonly-cell"
              :class="{ 'tabular-nums': col.type === 'number' }"
            >
              {{ row[col.prop] ?? '-' }}
            </span>

            <div
              v-else
              :data-erp-row="$index"
              :data-erp-prop="col.prop"
              class="erp-cell-editor"
              :class="{ 'is-invalid': invalidCells.has(`${row._rowId}:${col.prop}`) }"
              @keydown="handleCellKeydown($event, $index, col.prop)"
            >
              <el-input
                v-if="col.type === 'material'"
                :model-value="String(row[col.prop] ?? '')"
                placeholder="编码/名称，点击搜索"
                clearable
                @update:model-value="(v: unknown) => handleFieldChange(row, $index, col.prop, v)"
              >
                <template #append>
                  <el-button
                    :icon="Search"
                    title="搜索物料主数据"
                    @click.stop="triggerMaterialSelector($index, row, String(row[col.prop] ?? ''))"
                  />
                </template>
              </el-input>

              <el-input-number
                v-else-if="col.type === 'number'"
                :model-value="Number(row[col.prop] ?? 0)"
                :controls="false"
                :precision="col.precision ?? 2"
                :min="col.min ?? 0"
                class="erp-number-input tabular-nums"
                @update:model-value="(v: unknown) => handleFieldChange(row, $index, col.prop, v ?? 0)"
              />

              <el-select
                v-else-if="col.type === 'select'"
                :model-value="row[col.prop]"
                filterable
                clearable
                placeholder="请选择"
                class="w-full"
                @update:model-value="(v: string | number) => handleSelectChange(row, $index, col.prop, v, col.options)"
              >
                <el-option
                  v-for="opt in col.options ?? []"
                  :key="String(opt.value)"
                  :label="opt.label"
                  :value="opt.value"
                />
              </el-select>

              <el-date-picker
                v-else-if="col.type === 'date'"
                :model-value="row[col.prop]"
                type="date"
                value-format="YYYY-MM-DD"
                placeholder="选择日期"
                class="w-full"
                @update:model-value="(v: unknown) => handleFieldChange(row, $index, col.prop, v)"
              />

              <el-input
                v-else
                :model-value="String(row[col.prop] ?? '')"
                placeholder="请输入"
                @update:model-value="(v: unknown) => handleFieldChange(row, $index, col.prop, v)"
              />
            </div>
          </template>
        </el-table-column>

        <el-table-column
          v-if="showAvailableStock && col.type === 'material'"
          :key="`${col.prop}_stock`"
          :prop="availableStockField"
          label="可用库存"
          :width="availableStockWidth"
          align="right"
        >
          <template #default="{ row }">
            <el-tooltip
              v-if="Number(row[quantityField] ?? 0) > Number(row[availableStockField] ?? 0)"
              content="当前录入数量大于可用库存"
              placement="top"
            >
              <span class="erp-stock-cell tabular-nums" :class="getStockStatusClass(row)">
                {{ formatNumber(row[availableStockField], stockPrecision) }}
              </span>
            </el-tooltip>
            <span v-else class="erp-stock-cell tabular-nums" :class="getStockStatusClass(row)">
              {{ formatNumber(row[availableStockField], stockPrecision) }}
            </span>
          </template>
        </el-table-column>
      </template>

      <el-table-column v-if="!readonly" label="操作" width="64" align="center" fixed="right">
        <template #default="{ $index }">
          <el-button link type="danger" size="small" @click="removeRow($index)">删行</el-button>
        </template>
      </el-table-column>
    </el-table>

    <MaterialSelectorDialog
      v-if="fetchMaterials"
      v-model="materialDialogVisible"
      :fetch-materials="fetchMaterials"
      :category-options="materialCategoryOptions"
      :warehouse-site-id="warehouseSiteId"
      :show-stock="showAvailableStock"
      :initial-keyword="activeMaterialKeyword"
      :multiple="true"
      @confirm="handleMaterialConfirm"
    />
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/tokens.scss' as t;

.erp-editable-table { border: 1px solid var(--erp-border); border-radius: t.$radius; background-color: var(--erp-surface); }
.erp-table-toolbar {
  display: flex; align-items: center; justify-content: space-between;
  padding: 6px 10px; background-color: var(--erp-surface-2); border-bottom: 1px solid var(--erp-border-light);
  .toolbar-left { display: flex; align-items: center; gap: 8px; }
  .toolbar-right { display: flex; align-items: center; gap: 10px; }
  .refresh-status { font-size: t.$font-sm; font-weight: 500; color: var(--erp-accent); }
  .shortcut-tip { display: inline-flex; align-items: center; gap: 4px; font-size: t.$font-sm; color: var(--erp-text-3); }
}
.tabular-nums { font-variant-numeric: tabular-nums; }
.is-required::before { content: '*'; color: var(--erp-danger); margin-right: 3px; }
.erp-amount-cell { font-weight: 600; color: var(--erp-heading); }
.erp-readonly-cell { color: var(--erp-text-2); }
.erp-stock-cell { font-weight: 600; &.is-stock-ok { color: var(--erp-success); } &.is-stock-shortage, &.is-stock-empty { color: var(--erp-danger); } }
.erp-cell-editor { width: 100%; &.is-invalid :deep(.el-input__wrapper) { box-shadow: 0 0 0 1px var(--erp-danger) inset !important; background-color: var(--erp-danger-bg); } }
.w-full { width: 100%; }
.erp-number-input { width: 100%; :deep(.el-input__inner) { text-align: right; } }
:deep(.el-table__cell) { padding: 2px 6px !important; }
:deep(.el-table__footer-wrapper .cell) { font-weight: 600; color: var(--erp-heading); font-variant-numeric: tabular-nums; }
</style>
