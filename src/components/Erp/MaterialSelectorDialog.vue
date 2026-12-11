<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { ElMessage } from 'element-plus';
import { Search, Refresh } from '@element-plus/icons-vue';
import type {
  ErpMaterialItem,
  ErpMaterialPageResult,
  ErpMaterialQuery,
  ErpSelectOption
} from './types/editable-table';

interface Props {
  modelValue: boolean;
  fetchMaterials: (query: ErpMaterialQuery) => Promise<ErpMaterialPageResult>;
  categoryOptions?: ErpSelectOption[];
  warehouseSiteId?: string;
  multiple?: boolean;
  initialKeyword?: string;
  /** 是否展示仓库/可用库存列；采购订单无仓库上下文时传 false */
  showStock?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  categoryOptions: () => [],
  warehouseSiteId: undefined,
  multiple: true,
  initialKeyword: '',
  showStock: true
});

const emit = defineEmits<{
  (e: 'update:modelValue', val: boolean): void;
  (e: 'confirm', items: ErpMaterialItem[]): void;
}>();

const visible = computed({
  get: () => props.modelValue,
  set: (val: boolean) => emit('update:modelValue', val)
});

const loading = ref(false);
const tableData = ref<ErpMaterialItem[]>([]);
const total = ref(0);
const selectedItems = ref<ErpMaterialItem[]>([]);
const singleSelected = ref<ErpMaterialItem | null>(null);

const query = ref<ErpMaterialQuery>({
  pageNum: 1,
  pageSize: 15,
  keyword: '',
  categoryId: ''
});

let searchTimer: ReturnType<typeof setTimeout> | null = null;

const loadData = async (): Promise<void> => {
  loading.value = true;
  try {
    const res = await props.fetchMaterials({
      ...query.value,
      warehouseSiteId: props.warehouseSiteId
    });
    tableData.value = res.list ?? [];
    total.value = res.total ?? 0;
  } catch {
    ElMessage.error('获取物料主数据失败，请稍后重试');
    tableData.value = [];
    total.value = 0;
  } finally {
    loading.value = false;
  }
};

const handleSearch = (): void => {
  query.value.pageNum = 1;
  loadData();
};

const handleReset = (): void => {
  query.value.keyword = '';
  query.value.categoryId = '';
  query.value.pageNum = 1;
  loadData();
};

const handleKeywordInput = (): void => {
  if (searchTimer) clearTimeout(searchTimer);
  searchTimer = setTimeout(() => handleSearch(), 250);
};

const handleSelectionChange = (rows: ErpMaterialItem[]): void => {
  selectedItems.value = rows;
};

const handleCurrentChange = (row: ErpMaterialItem | null): void => {
  singleSelected.value = row;
};

const handleRowDblClick = (row: ErpMaterialItem): void => {
  emit('confirm', [row]);
  visible.value = false;
};

const handleConfirm = (): void => {
  const result = props.multiple
    ? selectedItems.value
    : singleSelected.value
      ? [singleSelected.value]
      : [];

  if (result.length === 0) {
    ElMessage.warning('请先选择至少一条物料记录');
    return;
  }

  emit('confirm', result);
  visible.value = false;
};

watch(
  () => props.modelValue,
  (open: boolean) => {
    if (open) {
      query.value.keyword = props.initialKeyword || '';
      query.value.pageNum = 1;
      selectedItems.value = [];
      singleSelected.value = null;
      loadData();
    }
  }
);
</script>

<template>
  <el-dialog
    v-model="visible"
    title="选择物料主数据"
    width="860px"
    destroy-on-close
    append-to-body
    class="erp-material-dialog"
  >
    <div class="filter-bar">
      <el-input
        v-model="query.keyword"
        placeholder="输入物料编码 / 物料名称 / 规格型号搜索"
        clearable
        :prefix-icon="Search"
        style="width: 300px"
        @input="handleKeywordInput"
        @keyup.enter="handleSearch"
      />
      <el-select
        v-if="categoryOptions.length > 0"
        v-model="query.categoryId"
        placeholder="全部分类"
        clearable
        style="width: 170px"
        @change="handleSearch"
      >
        <el-option
          v-for="opt in categoryOptions"
          :key="String(opt.value)"
          :label="opt.label"
          :value="opt.value"
        />
      </el-select>
      <el-button type="primary" :icon="Search" @click="handleSearch">查询</el-button>
      <el-button :icon="Refresh" @click="handleReset">重置</el-button>
    </div>

    <el-table
      v-loading="loading"
      :data="tableData"
      border
      stripe
      size="small"
      height="360"
      :highlight-current-row="!multiple"
      @selection-change="handleSelectionChange"
      @current-change="handleCurrentChange"
      @row-dblclick="handleRowDblClick"
    >
      <el-table-column v-if="multiple" type="selection" width="42" align="center" />
      <el-table-column prop="materialCode" label="物料编码" width="145" show-overflow-tooltip>
        <template #default="{ row }">
          <span class="material-code">{{ row.materialCode }}</span>
        </template>
      </el-table-column>
      <el-table-column prop="materialName" label="物料名称" min-width="160" show-overflow-tooltip />
      <el-table-column prop="spec" label="规格型号" min-width="150" show-overflow-tooltip />
      <el-table-column prop="unit" label="单位" width="68" align="center" />
      <el-table-column v-if="showStock" prop="warehouseName" label="仓库" width="110" show-overflow-tooltip />
      <el-table-column v-if="showStock" prop="availableStock" label="可用库存" width="115" align="right">
        <template #default="{ row }">
          <span
            class="tabular-nums stock-badge"
            :class="{
              'is-zero': Number(row.availableStock ?? 0) <= 0,
              'is-positive': Number(row.availableStock ?? 0) > 0
            }"
          >
            {{ Number(row.availableStock ?? 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }}
          </span>
        </template>
      </el-table-column>
      <el-table-column prop="defaultPrice" label="参考单价" width="110" align="right">
        <template #default="{ row }">
          <span class="tabular-nums">
            {{
              row.defaultPrice !== undefined
                ? Number(row.defaultPrice).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 4 })
                : '-'
            }}
          </span>
        </template>
      </el-table-column>
    </el-table>

    <div class="footer-bar">
      <div class="selected-hint">
        <template v-if="multiple">
          已勾选 <strong>{{ selectedItems.length }}</strong> 条物料（支持双击行快速带入）
        </template>
        <template v-else>双击行或点击确定带入选中物料</template>
      </div>
      <el-pagination
        v-model:current-page="query.pageNum"
        v-model:page-size="query.pageSize"
        :total="total"
        :page-sizes="[15, 30, 50]"
        layout="total, sizes, prev, pager, next"
        small
        @size-change="loadData"
        @current-change="loadData"
      />
    </div>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" @click="handleConfirm">
        确认带入{{ multiple && selectedItems.length > 0 ? ` (${selectedItems.length})` : '' }}
      </el-button>
    </template>
  </el-dialog>
</template>

<style scoped lang="scss">
@use '@/assets/styles/tokens.scss' as t;

.filter-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 10px; }
.footer-bar { display: flex; align-items: center; justify-content: space-between; margin-top: 12px; }
.selected-hint { font-size: t.$font-sm; color: var(--erp-text-3); }
.tabular-nums { font-variant-numeric: tabular-nums; }
.stock-badge { font-weight: 600; &.is-positive { color: var(--erp-success); } &.is-zero { color: var(--erp-danger); } }
.material-code { font-family: t.$font-mono; font-weight: 500; color: var(--erp-heading); }
</style>
