<script setup lang="ts" name="HrmNoSequence">
/**
 * HRM 分类工号序列
 *
 * - 序列按员工分类（numberType）预先建行，本页不提供新增/删除，只允许修改前缀/位宽/状态
 * - currentValue 不可编辑，只能由取号（发号）推进
 */
import type { FormInstance, FormRules } from 'element-plus'
import type { HrmNoSequence, HrmNoSequenceQuery, HrmNoSequenceUpdateDTO } from '@/types/api/hrm'
import { listNoSequence, updateNoSequence } from '@/api/hrm/noSequence'

const { proxy } = getCurrentInstance() as any

const STATUSES = [
  { value: 'ACTIVE', label: '启用' },
  { value: 'INACTIVE', label: '停用' }
]
const statusLabel = (v?: string | null) => STATUSES.find((s) => s.value === v)?.label || v || '-'

const list = ref<HrmNoSequence[]>([])
const loading = ref(false)
const total = ref(0)
const queryRef = ref<FormInstance>()
const query = reactive<HrmNoSequenceQuery>({
  pageNum: 1,
  pageSize: 10,
  numberType: undefined,
  status: undefined
})

function getList() {
  loading.value = true
  listNoSequence(query)
    .then((res) => {
      list.value = res.rows || []
      total.value = res.total || 0
    })
    .finally(() => {
      loading.value = false
    })
}

function handleQuery() {
  query.pageNum = 1
  getList()
}

function resetQuery() {
  proxy.resetForm('queryRef')
  handleQuery()
}

/* ==================== 修改（仅前缀/位宽/状态） ==================== */

const dialogVisible = ref(false)
const submitting = ref(false)
const formRef = ref<FormInstance>()

const form = reactive({
  id: '',
  numberType: '',
  numberPrefix: '',
  currentValue: 0 as number,
  numberWidth: 4,
  status: 'ACTIVE'
})

const rules: FormRules = {
  numberPrefix: [
    { required: true, message: '号段前缀不能为空', trigger: 'blur' },
    { max: 10, message: '号段前缀长度不能超过10个字符', trigger: 'blur' }
  ],
  numberWidth: [{ required: true, message: '流水位宽不能为空', trigger: 'blur' }],
  status: [{ required: true, message: '状态不能为空', trigger: 'change' }]
}

function openEdit(row: HrmNoSequence) {
  form.id = row.id
  form.numberType = row.numberType
  form.numberPrefix = row.numberPrefix
  form.currentValue = row.currentValue == null ? 0 : Number(row.currentValue)
  form.numberWidth = row.numberWidth == null ? 4 : Number(row.numberWidth)
  form.status = row.status || 'ACTIVE'
  dialogVisible.value = true
}

function submitForm() {
  formRef.value?.validate((valid: boolean) => {
    if (!valid) return
    submitting.value = true
    const payload: HrmNoSequenceUpdateDTO = {
      id: form.id,
      numberPrefix: form.numberPrefix.trim(),
      numberWidth: form.numberWidth,
      status: form.status
    }
    updateNoSequence(payload)
      .then(() => {
        proxy.$modal.msgSuccess('工号序列已更新')
        dialogVisible.value = false
        getList()
      })
      .finally(() => (submitting.value = false))
  })
}

onMounted(getList)
</script>

<template>
  <div class="app-container">
    <el-card shadow="never">
      <el-form ref="queryRef" :model="query" :inline="true">
        <el-form-item label="序列类型" prop="numberType">
          <el-input v-model="query.numberType" placeholder="如 EMPLOYEE / LABOR" clearable style="width: 180px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="状态" prop="status">
          <el-select v-model="query.status" placeholder="全部" clearable style="width: 120px">
            <el-option v-for="s in STATUSES" :key="s.value" :label="s.label" :value="s.value" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
          <el-button icon="Refresh" @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>

      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="mb8"
        title="工号序列按员工分类预先建行；当前流水号不可手工修改，只能由发号推进"
      />

      <el-table v-loading="loading" :data="list" border size="small">
        <el-table-column prop="numberType" label="序列类型" min-width="130" show-overflow-tooltip />
        <el-table-column prop="numberPrefix" label="号段前缀" width="120" align="center" />
        <el-table-column prop="currentValue" label="当前流水号" width="110" align="center" />
        <el-table-column label="示例" width="130" align="center">
          <template #default="{ row }">{{ row.numberPrefix }}{{ String(row.currentValue + 1).padStart(row.numberWidth, '0') }}</template>
        </el-table-column>
        <el-table-column prop="numberWidth" label="流水位宽" width="90" align="center" />
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="row.status === 'ACTIVE' ? 'success' : 'info'" size="small">{{ statusLabel(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="updateTime" label="更新时间" width="160" align="center">
          <template #default="{ row }">{{ row.updateTime || '-' }}</template>
        </el-table-column>
        <el-table-column label="操作" width="100" fixed="right" align="center">
          <template #default="{ row }">
            <el-button link type="primary" icon="Edit" v-hasPermi="['hrm:employee-no-sequence:edit']" @click="openEdit(row)">修改</el-button>
          </template>
        </el-table-column>
      </el-table>

      <el-pagination
        v-show="total > 0"
        v-model:current-page="query.pageNum"
        v-model:page-size="query.pageSize"
        :total="total"
        :page-sizes="[10, 20, 50]"
        layout="total, sizes, prev, pager, next"
        class="hrm-pagination"
        @size-change="handleQuery"
        @current-change="getList"
      />
    </el-card>

    <el-dialog v-model="dialogVisible" title="修改工号序列" width="520px" append-to-body>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
        <el-form-item label="序列类型">
          <el-input v-model="form.numberType" disabled />
        </el-form-item>
        <el-form-item label="当前流水号">
          <el-input :model-value="form.currentValue" disabled />
        </el-form-item>
        <el-form-item label="号段前缀" prop="numberPrefix">
          <el-input v-model="form.numberPrefix" placeholder="如 B、L" maxlength="10" />
        </el-form-item>
        <el-form-item label="流水位宽" prop="numberWidth">
          <el-input-number v-model="form.numberWidth" controls-position="right" :min="1" :max="20" style="width: 100%" />
        </el-form-item>
        <el-form-item label="状态" prop="status">
          <el-select v-model="form.status" style="width: 100%">
            <el-option v-for="s in STATUSES" :key="s.value" :label="s.label" :value="s.value" />
          </el-select>
        </el-form-item>
        <div class="hrm-form-tip">当前流水号只能由发号推进，不可在此修改。</div>
      </el-form>
      <template #footer>
        <el-button type="primary" :loading="submitting" @click="submitForm">确 定</el-button>
        <el-button @click="dialogVisible = false">取 消</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.hrm-pagination {
  margin-top: 14px;
  justify-content: flex-end;
}
.hrm-form-tip {
  font-size: 12px;
  color: var(--erp-text-3, #909399);
}
</style>
