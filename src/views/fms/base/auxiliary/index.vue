<script setup lang="ts" name="FmsAuxiliary">
/**
 * 辅助核算档案（左：核算类型 / 右：类型下的档案）
 *
 * - 类型不参与分页；档案按选中类型分页查询（keyword 同时匹配编码/名称）
 * - 类型被档案引用时后端拒绝删除；档案被凭证引用时同样拒绝
 */
import type { FmAuxiliaryItem, FmAuxiliaryType } from '@/types/api/fms/base'
import Pagination from '@/components/Pagination/index.vue'
import {
  addAuxiliaryItem,
  addAuxiliaryType,
  delAuxiliaryItem,
  delAuxiliaryType,
  listAuxiliaryItem,
  listAuxiliaryTypes,
  updateAuxiliaryItem,
  updateAuxiliaryType
} from '@/api/fms/base'

const { proxy } = getCurrentInstance()!

/* ---------------- 类型 ---------------- */

const types = ref<FmAuxiliaryType[]>([])
const activeTypeId = ref<string>()
const typeLoading = ref(false)
const typeDialogVisible = ref(false)
const typeSaving = ref(false)
const typeFormRef = ref()
const typeForm = reactive<Record<string, any>>({})
const isTypeEdit = computed(() => Boolean(typeForm.id))
const activeType = computed(() => types.value.find((item: FmAuxiliaryType) => String(item.id) === activeTypeId.value))

function loadTypes(): void {
  typeLoading.value = true
  listAuxiliaryTypes()
    .then((res) => {
      types.value = res.data ?? []
      if (!activeTypeId.value && types.value.length > 0) {
        activeTypeId.value = String(types.value[0].id)
        loadItems()
      }
    })
    .finally(() => {
      typeLoading.value = false
    })
}

function handleTypeClick(row: FmAuxiliaryType): void {
  if (String(row.id) === activeTypeId.value) return
  activeTypeId.value = String(row.id)
  itemQuery.pageNum = 1
  loadItems()
}

function resetTypeForm(): void {
  Object.keys(typeForm).forEach((key) => delete typeForm[key])
  typeForm.enabled = 1
}

function handleTypeAdd(): void {
  resetTypeForm()
  typeDialogVisible.value = true
}

function handleTypeEdit(row: FmAuxiliaryType): void {
  resetTypeForm()
  Object.assign(typeForm, row)
  typeDialogVisible.value = true
}

function handleTypeSubmit(): void {
  typeFormRef.value?.validate().then(() => {
    typeSaving.value = true
    const payload: FmAuxiliaryType = {
      id: typeForm.id,
      typeCode: typeForm.typeCode,
      typeName: typeForm.typeName,
      enabled: typeForm.enabled,
      remark: typeForm.remark,
      version: typeForm.version
    }
    const request = isTypeEdit.value ? updateAuxiliaryType(payload) : addAuxiliaryType(payload)
    request
      .then(() => {
        proxy.$modal.msgSuccess(isTypeEdit.value ? '修改成功' : '新增成功')
        typeDialogVisible.value = false
        loadTypes()
      })
      .finally(() => {
        typeSaving.value = false
      })
  }).catch(() => {})
}

function handleTypeDelete(row: FmAuxiliaryType): void {
  proxy.$modal
    .confirm(`是否确认删除辅助核算类型「${row.typeName}」？存在档案或凭证引用时不允许删除。`)
    .then(() => delAuxiliaryType(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('删除成功')
      if (String(row.id) === activeTypeId.value) {
        activeTypeId.value = undefined
        items.value = []
        itemTotal.value = 0
      }
      loadTypes()
    })
    .catch(() => {})
}

/* ---------------- 档案 ---------------- */

const items = ref<FmAuxiliaryItem[]>([])
const itemTotal = ref(0)
const itemLoading = ref(false)
const keyword = ref('')
const itemQuery = reactive({ pageNum: 1, pageSize: 20 })
const itemDialogVisible = ref(false)
const itemSaving = ref(false)
const itemFormRef = ref()
const itemForm = reactive<Record<string, any>>({})
const isItemEdit = computed(() => Boolean(itemForm.id))

function loadItems(): void {
  if (!activeTypeId.value) {
    items.value = []
    itemTotal.value = 0
    return
  }
  itemLoading.value = true
  listAuxiliaryItem({
    typeId: activeTypeId.value,
    keyword: keyword.value || undefined,
    pageNum: itemQuery.pageNum,
    pageSize: itemQuery.pageSize
  })
    .then((res) => {
      items.value = res.rows
      itemTotal.value = res.total
    })
    .finally(() => {
      itemLoading.value = false
    })
}

function handleItemSearch(): void {
  itemQuery.pageNum = 1
  loadItems()
}

function resetItemForm(): void {
  Object.keys(itemForm).forEach((key) => delete itemForm[key])
  itemForm.enabled = 1
}

function handleItemAdd(): void {
  if (!activeTypeId.value) {
    proxy.$modal.msgWarning('请先在左侧选择辅助核算类型')
    return
  }
  resetItemForm()
  itemForm.typeId = activeTypeId.value
  itemDialogVisible.value = true
}

function handleItemEdit(row: FmAuxiliaryItem): void {
  resetItemForm()
  Object.assign(itemForm, row)
  itemDialogVisible.value = true
}

function handleItemSubmit(): void {
  itemFormRef.value?.validate().then(() => {
    itemSaving.value = true
    const payload: FmAuxiliaryItem = {
      id: itemForm.id,
      typeId: itemForm.typeId,
      itemCode: itemForm.itemCode,
      itemName: itemForm.itemName,
      sourceType: itemForm.sourceType || undefined,
      sourceId: itemForm.sourceId || undefined,
      enabled: itemForm.enabled,
      remark: itemForm.remark,
      version: itemForm.version
    }
    const request = isItemEdit.value ? updateAuxiliaryItem(payload) : addAuxiliaryItem(payload)
    request
      .then(() => {
        proxy.$modal.msgSuccess(isItemEdit.value ? '修改成功' : '新增成功')
        itemDialogVisible.value = false
        loadItems()
      })
      .finally(() => {
        itemSaving.value = false
      })
  }).catch(() => {})
}

function handleItemDelete(row: FmAuxiliaryItem): void {
  proxy.$modal
    .confirm(`是否确认删除辅助核算档案「${row.itemCode} ${row.itemName}」？`)
    .then(() => delAuxiliaryItem(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('删除成功')
      loadItems()
    })
    .catch(() => {})
}

loadTypes()
</script>

<template>
  <div class="app-container fms-aux">
    <section class="aux-panel type-panel">
      <div class="panel-toolbar">
        <span class="panel-title">核算类型</span>
        <el-button size="small" type="primary" plain icon="Plus" v-hasPermi="['fms:aux:add']" @click="handleTypeAdd">新增</el-button>
      </div>
      <el-table
        v-loading="typeLoading"
        :data="types"
        size="small"
        row-key="id"
        highlight-current-row
        :current-row-key="activeTypeId"
        @row-click="handleTypeClick"
      >
        <el-table-column prop="typeCode" label="编码" width="110" />
        <el-table-column prop="typeName" label="名称" min-width="120" show-overflow-tooltip />
        <el-table-column prop="enabled" label="状态" width="70" align="center">
          <template #default="{ row }">
            <el-tag size="small" :type="row.enabled === 1 ? 'success' : 'info'">{{ row.enabled === 1 ? '启用' : '停用' }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="110" align="center">
          <template #default="{ row }">
            <el-button link type="primary" v-hasPermi="['fms:aux:edit']" @click.stop="handleTypeEdit(row)">编辑</el-button>
            <el-button link type="danger" v-hasPermi="['fms:aux:remove']" @click.stop="handleTypeDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </section>

    <section class="aux-panel item-panel">
      <div class="panel-toolbar">
        <span class="panel-title">
          核算档案
          <span v-if="activeType" class="panel-sub">（{{ activeType.typeCode }} {{ activeType.typeName }}）</span>
        </span>
        <div class="toolbar-right">
          <el-input
            v-model="keyword"
            placeholder="编码/名称"
            clearable
            style="width: 180px"
            @keyup.enter="handleItemSearch"
            @clear="handleItemSearch"
          />
          <el-button icon="Search" @click="handleItemSearch">查询</el-button>
          <el-button type="primary" plain icon="Plus" v-hasPermi="['fms:aux:add']" @click="handleItemAdd">新增</el-button>
        </div>
      </div>
      <el-table v-loading="itemLoading" :data="items" size="small" row-key="id">
        <el-table-column prop="itemCode" label="档案编码" width="140" />
        <el-table-column prop="itemName" label="档案名称" min-width="160" show-overflow-tooltip />
        <el-table-column prop="sourceType" label="来源类型" width="120" />
        <el-table-column prop="sourceId" label="来源ID" width="120" show-overflow-tooltip />
        <el-table-column prop="enabled" label="状态" width="70" align="center">
          <template #default="{ row }">
            <el-tag size="small" :type="row.enabled === 1 ? 'success' : 'info'">{{ row.enabled === 1 ? '启用' : '停用' }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="120" align="center">
          <template #default="{ row }">
            <el-button link type="primary" v-hasPermi="['fms:aux:edit']" @click="handleItemEdit(row)">编辑</el-button>
            <el-button link type="danger" v-hasPermi="['fms:aux:remove']" @click="handleItemDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
      <div class="item-pagination">
        <Pagination
          v-model:page="itemQuery.pageNum"
          v-model:limit="itemQuery.pageSize"
          :total="itemTotal"
          :page-sizes="[20, 50, 100]"
          @pagination="loadItems"
        />
      </div>
    </section>

    <el-dialog v-model="typeDialogVisible" :title="isTypeEdit ? '编辑核算类型' : '新增核算类型'" width="480px" append-to-body destroy-on-close>
      <el-form ref="typeFormRef" :model="typeForm" label-width="90px">
        <el-form-item label="类型编码" prop="typeCode" :rules="[{ required: true, message: '请输入类型编码', trigger: 'blur' }]">
          <el-input v-model="typeForm.typeCode" maxlength="30" placeholder="如 DEPT" />
        </el-form-item>
        <el-form-item label="类型名称" prop="typeName" :rules="[{ required: true, message: '请输入类型名称', trigger: 'blur' }]">
          <el-input v-model="typeForm.typeName" maxlength="60" placeholder="如 部门" />
        </el-form-item>
        <el-form-item label="状态">
          <el-radio-group v-model="typeForm.enabled">
            <el-radio :value="1">启用</el-radio>
            <el-radio :value="0">停用</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="typeForm.remark" type="textarea" :rows="2" maxlength="200" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="typeDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="typeSaving" @click="handleTypeSubmit">确定</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="itemDialogVisible" :title="isItemEdit ? '编辑核算档案' : '新增核算档案'" width="520px" append-to-body destroy-on-close>
      <el-form ref="itemFormRef" :model="itemForm" label-width="90px">
        <el-form-item label="所属类型">
          <el-input :model-value="activeType ? `${activeType.typeCode} ${activeType.typeName}` : ''" disabled />
        </el-form-item>
        <el-form-item label="档案编码" prop="itemCode" :rules="[{ required: true, message: '请输入档案编码', trigger: 'blur' }]">
          <el-input v-model="itemForm.itemCode" maxlength="40" />
        </el-form-item>
        <el-form-item label="档案名称" prop="itemName" :rules="[{ required: true, message: '请输入档案名称', trigger: 'blur' }]">
          <el-input v-model="itemForm.itemName" maxlength="80" />
        </el-form-item>
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="来源类型">
              <el-input v-model="itemForm.sourceType" maxlength="40" placeholder="可空，如 DEPT" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="来源ID">
              <el-input v-model="itemForm.sourceId" maxlength="40" placeholder="可空" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="状态">
          <el-radio-group v-model="itemForm.enabled">
            <el-radio :value="1">启用</el-radio>
            <el-radio :value="0">停用</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="itemForm.remark" type="textarea" :rows="2" maxlength="200" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="itemDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="itemSaving" @click="handleItemSubmit">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/tokens.scss' as t;

.fms-aux {
  display: grid;
  grid-template-columns: 380px minmax(0, 1fr);
  gap: 8px;
  align-items: start;
  background-color: var(--erp-page-bg);
}

.aux-panel {
  background-color: var(--erp-surface);
  border: 1px solid var(--erp-border);
  border-radius: t.$radius-sm;
  padding: 8px 10px;
}

.panel-toolbar {
  display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; margin-bottom: 8px;
  .panel-title { font-size: t.$font-base; font-weight: 700; color: var(--erp-heading); }
  .panel-sub { font-size: t.$font-sm; font-weight: 400; color: var(--erp-text-3); }
  .toolbar-right { display: flex; align-items: center; gap: 8px; }
}

.item-pagination { display: flex; justify-content: flex-end; margin-top: 8px; }
</style>
