<script setup lang="ts" name="FmsSubject">
/**
 * 会计科目（树表）
 *
 * - 树形展示全部科目（含停用）；新增明细科目时类别/余额方向必须与上级一致（表单自动继承并锁定）
 * - 科目已有凭证/余额时，后端拒绝修改类别与方向；已有下级科目不能被删除
 * - 辅助核算规则：按核算类型勾选，可标记必填
 */
import type { FmAuxiliaryType } from '@/types/api/fms/base'
import type { FmGlSubject } from '@/types/api/fms/gl'
import { listAuxiliaryTypes } from '@/api/fms/base'
import {
  addSubject,
  changeSubjectEnabled,
  delSubject,
  getSubjectAuxRules,
  saveSubjectAuxRules,
  subjectTree,
  updateSubject
} from '@/api/fms/gl'

const { proxy } = getCurrentInstance()!

const CATEGORY_OPTIONS = [
  { label: '资产', value: 'ASSET' },
  { label: '负债', value: 'LIABILITY' },
  { label: '权益', value: 'EQUITY' },
  { label: '损益', value: 'PROFIT' },
  { label: '成本', value: 'COST' }
]

const DIRECTION_OPTIONS = [
  { label: '借', value: 'DEBIT' },
  { label: '贷', value: 'CREDIT' }
]

const loading = ref(false)
const tree = ref<FmGlSubject[]>([])
const expandAll = ref(false)
const tableKey = ref(0)

const dialogVisible = ref(false)
const saving = ref(false)
const formRef = ref()
const form = reactive<Record<string, any>>({})
const parentSubject = ref<FmGlSubject>()
const isEdit = computed(() => Boolean(form.id))

const auxDialogVisible = ref(false)
const auxSaving = ref(false)
const auxSubject = ref<FmGlSubject>()
const auxTypes = ref<FmAuxiliaryType[]>([])
const auxRules = ref<Record<string, boolean>>({})

function categoryLabel(value?: string): string {
  return CATEGORY_OPTIONS.find((item) => item.value === value)?.label ?? (value || '—')
}

function directionLabel(value?: string): string {
  return DIRECTION_OPTIONS.find((item) => item.value === value)?.label ?? (value || '—')
}

function loadTree(): void {
  loading.value = true
  subjectTree(false)
    .then((res) => {
      tree.value = res.data ?? []
      tableKey.value += 1
    })
    .finally(() => {
      loading.value = false
    })
}

function toggleExpand(): void {
  expandAll.value = !expandAll.value
  tableKey.value += 1
}

function resetForm(): void {
  Object.keys(form).forEach((key) => delete form[key])
  form.enabled = 1
  form.currencyCheck = 0
  form.auxiliaryCheck = 0
  form.cashFlowCheck = 0
  parentSubject.value = undefined
}

function handleAddRoot(): void {
  resetForm()
  form.subjectCategory = 'ASSET'
  form.balanceDirection = 'DEBIT'
  dialogVisible.value = true
}

function handleAddChild(row: FmGlSubject): void {
  resetForm()
  parentSubject.value = row
  form.parentId = row.id
  form.subjectCategory = row.subjectCategory
  form.balanceDirection = row.balanceDirection
  dialogVisible.value = true
}

function handleEdit(row: FmGlSubject): void {
  resetForm()
  Object.assign(form, {
    id: row.id,
    version: row.version,
    parentId: row.parentId,
    subjectCode: row.subjectCode,
    subjectName: row.subjectName,
    subjectCategory: row.subjectCategory,
    balanceDirection: row.balanceDirection,
    currencyCheck: row.currencyCheck ?? 0,
    auxiliaryCheck: row.auxiliaryCheck ?? 0,
    cashFlowCheck: row.cashFlowCheck ?? 0,
    enabled: row.enabled,
    remark: row.remark
  })
  const parentId = row.parentId
  if (parentId) {
    findSubject(tree.value, String(parentId))
      .then((parent) => {
        parentSubject.value = parent
      })
      .catch(() => {})
  }
  dialogVisible.value = true
}

function findSubject(nodes: FmGlSubject[], id: string): Promise<FmGlSubject | undefined> {
  return new Promise((resolve) => {
    const walk = (list: FmGlSubject[]): FmGlSubject | undefined => {
      for (const node of list) {
        if (String(node.id) === id) return node
        const hit = node.children ? walk(node.children) : undefined
        if (hit) return hit
      }
      return undefined
    }
    resolve(walk(nodes))
  })
}

function handleSubmit(): void {
  formRef.value?.validate().then(() => {
    saving.value = true
    const payload: FmGlSubject = {
      id: form.id,
      version: form.version,
      parentId: form.parentId ?? null,
      subjectCode: form.subjectCode,
      subjectName: form.subjectName,
      subjectCategory: form.subjectCategory,
      balanceDirection: form.balanceDirection,
      currencyCheck: form.currencyCheck ? 1 : 0,
      auxiliaryCheck: form.auxiliaryCheck ? 1 : 0,
      cashFlowCheck: form.cashFlowCheck ? 1 : 0,
      enabled: form.enabled,
      remark: form.remark
    }
    const request = isEdit.value ? updateSubject(payload) : addSubject(payload)
    request
      .then(() => {
        proxy.$modal.msgSuccess(isEdit.value ? '修改成功' : '新增成功')
        dialogVisible.value = false
        loadTree()
      })
      .finally(() => {
        saving.value = false
      })
  }).catch(() => {})
}

function handleToggleEnabled(row: FmGlSubject): void {
  const target = row.enabled === 1 ? 0 : 1
  const action = target === 1 ? '启用' : '停用'
  proxy.$modal
    .confirm(`是否确认${action}科目「${row.subjectCode} ${row.subjectName}」？停用后不能再用于新凭证。`)
    .then(() => changeSubjectEnabled(row.id!, target))
    .then(() => {
      proxy.$modal.msgSuccess(`${action}成功`)
      loadTree()
    })
    .catch(() => {})
}

function handleDelete(row: FmGlSubject): void {
  proxy.$modal
    .confirm(`是否确认删除科目「${row.subjectCode} ${row.subjectName}」？存在下级科目或凭证引用时不允许删除。`)
    .then(() => delSubject(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('删除成功')
      loadTree()
    })
    .catch(() => {})
}

function openAuxDialog(row: FmGlSubject): void {
  auxSubject.value = row
  auxRules.value = {}
  auxDialogVisible.value = true
  Promise.all([listAuxiliaryTypes(), getSubjectAuxRules(row.id!)])
    .then(([typeRes, ruleRes]) => {
      auxTypes.value = (typeRes.data ?? []).filter((item) => item.enabled === 1)
      for (const rule of ruleRes.data ?? []) {
        if (rule.auxiliaryTypeId) {
          auxRules.value[String(rule.auxiliaryTypeId)] = rule.requiredFlag === 1
        }
      }
    })
    .catch(() => {})
}

function toggleAuxType(typeId: string, enabled: boolean): void {
  if (enabled) {
    if (auxRules.value[typeId] === undefined) auxRules.value[typeId] = false
  } else {
    delete auxRules.value[typeId]
  }
}

function toggleAuxRequired(typeId: string, required: boolean): void {
  if (auxRules.value[typeId] === undefined) return
  auxRules.value[typeId] = required
}

function handleAuxSubmit(): void {
  if (!auxSubject.value) return
  auxSaving.value = true
  const rules = auxTypes.value
    .filter((type: FmAuxiliaryType) => auxRules.value[String(type.id)] !== undefined)
    .map((type: FmAuxiliaryType) => ({
      auxiliaryTypeId: type.id,
      requiredFlag: auxRules.value[String(type.id)] ? 1 : 0
    }))
  saveSubjectAuxRules(auxSubject.value.id!, rules)
    .then(() => {
      proxy.$modal.msgSuccess('辅助核算规则已保存')
      auxDialogVisible.value = false
    })
    .finally(() => {
      auxSaving.value = false
    })
}

loadTree()
</script>

<template>
  <div class="app-container fms-subject">
    <section class="subject-card">
      <div class="subject-toolbar">
        <span class="toolbar-title">会计科目</span>
        <div class="toolbar-actions">
          <el-button size="small" icon="Sort" @click="toggleExpand">{{ expandAll ? '收起全部' : '展开全部' }}</el-button>
          <el-button size="small" icon="Refresh" @click="loadTree">刷新</el-button>
          <el-button size="small" type="primary" plain icon="Plus" v-hasPermi="['fms:subject:add']" @click="handleAddRoot">新增一级科目</el-button>
        </div>
      </div>
      <el-table
        :key="tableKey"
        v-loading="loading"
        :data="tree"
        size="small"
        row-key="id"
        :default-expand-all="expandAll"
        :tree-props="{ children: 'children' }"
      >
        <el-table-column prop="subjectCode" label="科目编码" width="140" />
        <el-table-column prop="subjectName" label="科目名称" min-width="200" show-overflow-tooltip />
        <el-table-column prop="levelNo" label="级次" width="70" align="center" />
        <el-table-column label="类别" width="90" align="center">
          <template #default="{ row }">{{ categoryLabel(row.subjectCategory) }}</template>
        </el-table-column>
        <el-table-column label="余额方向" width="90" align="center">
          <template #default="{ row }">{{ directionLabel(row.balanceDirection) }}</template>
        </el-table-column>
        <el-table-column label="末级" width="70" align="center">
          <template #default="{ row }">
            <el-tag size="small" :type="row.isLeaf === 1 ? 'success' : 'info'">{{ row.isLeaf === 1 ? '是' : '否' }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="外币" width="70" align="center">
          <template #default="{ row }">{{ row.currencyCheck === 1 ? '是' : '—' }}</template>
        </el-table-column>
        <el-table-column label="辅助核算" width="90" align="center">
          <template #default="{ row }">
            <el-button v-if="row.auxiliaryCheck === 1" link type="primary" @click="openAuxDialog(row)">配置</el-button>
            <span v-else>—</span>
          </template>
        </el-table-column>
        <el-table-column label="现金流" width="80" align="center">
          <template #default="{ row }">{{ row.cashFlowCheck === 1 ? '是' : '—' }}</template>
        </el-table-column>
        <el-table-column label="状态" width="80" align="center">
          <template #default="{ row }">
            <el-tag size="small" :type="row.enabled === 1 ? 'success' : 'info'">{{ row.enabled === 1 ? '启用' : '停用' }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="260" align="center" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" v-hasPermi="['fms:subject:add']" @click="handleAddChild(row)">新增下级</el-button>
            <el-button link type="primary" v-hasPermi="['fms:subject:edit']" @click="handleEdit(row)">编辑</el-button>
            <el-button
              link
              :type="row.enabled === 1 ? 'warning' : 'success'"
              v-hasPermi="['fms:subject:edit']"
              @click="handleToggleEnabled(row)"
            >
              {{ row.enabled === 1 ? '停用' : '启用' }}
            </el-button>
            <el-button link type="danger" v-hasPermi="['fms:subject:remove']" @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </section>

    <el-dialog v-model="dialogVisible" :title="isEdit ? '编辑会计科目' : '新增会计科目'" width="580px" append-to-body destroy-on-close>
      <el-form ref="formRef" :model="form" label-width="100px">
        <el-form-item v-if="parentSubject" label="上级科目">
          <el-input :model-value="`${parentSubject.subjectCode} ${parentSubject.subjectName}`" disabled />
        </el-form-item>
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="科目编码" prop="subjectCode" :rules="[{ required: true, message: '请输入科目编码', trigger: 'blur' }]">
              <el-input v-model="form.subjectCode" maxlength="30" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="科目名称" prop="subjectName" :rules="[{ required: true, message: '请输入科目名称', trigger: 'blur' }]">
              <el-input v-model="form.subjectName" maxlength="80" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="科目类别" prop="subjectCategory" :rules="[{ required: true, message: '请选择科目类别', trigger: 'change' }]">
              <el-select v-model="form.subjectCategory" :disabled="Boolean(parentSubject)" style="width: 100%">
                <el-option v-for="opt in CATEGORY_OPTIONS" :key="opt.value" :label="opt.label" :value="opt.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="余额方向" prop="balanceDirection" :rules="[{ required: true, message: '请选择余额方向', trigger: 'change' }]">
              <el-select v-model="form.balanceDirection" :disabled="Boolean(parentSubject)" style="width: 100%">
                <el-option v-for="opt in DIRECTION_OPTIONS" :key="opt.value" :label="opt.label" :value="opt.value" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="核算选项">
          <el-checkbox v-model="form.currencyCheck" :true-value="1" :false-value="0">外币核算</el-checkbox>
          <el-checkbox v-model="form.auxiliaryCheck" :true-value="1" :false-value="0">辅助核算</el-checkbox>
          <el-checkbox v-model="form.cashFlowCheck" :true-value="1" :false-value="0">现金流量</el-checkbox>
        </el-form-item>
        <el-form-item label="状态">
          <el-radio-group v-model="form.enabled">
            <el-radio :value="1">启用</el-radio>
            <el-radio :value="0">停用</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="200" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSubmit">确定</el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="auxDialogVisible"
      :title="`辅助核算规则 - ${auxSubject?.subjectCode ?? ''} ${auxSubject?.subjectName ?? ''}`"
      width="480px"
      append-to-body
      destroy-on-close
    >
      <el-alert type="info" :closable="false" show-icon title="勾选的核算类型在凭证分录中必须录入对应的辅助核算档案" style="margin-bottom: 12px" />
      <div v-if="auxTypes.length === 0" class="aux-empty">暂无启用的辅助核算类型，请先在“辅助核算”中维护。</div>
      <div v-for="type in auxTypes" :key="type.id" class="aux-rule-row">
        <span class="aux-rule-name">{{ type.typeCode }} {{ type.typeName }}</span>
        <div class="aux-rule-flags">
          <el-checkbox
            :model-value="auxRules[String(type.id)] !== undefined"
            @update:model-value="(val: string | number | boolean) => toggleAuxType(String(type.id), Boolean(val))"
          >
            启用
          </el-checkbox>
          <el-checkbox
            :model-value="auxRules[String(type.id)] === true"
            :disabled="auxRules[String(type.id)] === undefined"
            @update:model-value="(val: string | number | boolean) => toggleAuxRequired(String(type.id), Boolean(val))"
          >
            必填
          </el-checkbox>
        </div>
      </div>
      <template #footer>
        <el-button @click="auxDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="auxSaving" @click="handleAuxSubmit">保存规则</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/tokens.scss' as t;

.fms-subject { background-color: var(--erp-page-bg); }

.subject-card {
  background-color: var(--erp-surface);
  border: 1px solid var(--erp-border);
  border-radius: t.$radius-sm;
  padding: 8px 10px;
}

.subject-toolbar {
  display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; margin-bottom: 8px;
  .toolbar-title { font-size: t.$font-base; font-weight: 700; color: var(--erp-heading); }
  .toolbar-actions { display: flex; align-items: center; gap: 8px; }
}

.aux-empty { color: var(--erp-text-3); font-size: t.$font-sm; padding: 12px 0; }

.aux-rule-row {
  display: flex; align-items: center; justify-content: space-between; padding: 6px 4px;
  border-bottom: 1px dashed var(--erp-border-light);
  &:last-child { border-bottom: none; }
  .aux-rule-name { font-size: t.$font-sm; color: var(--erp-heading); }
  .aux-rule-flags { display: flex; align-items: center; gap: 12px; }
}
</style>
