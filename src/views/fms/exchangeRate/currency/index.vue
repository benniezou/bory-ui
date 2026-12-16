<script setup lang="ts" name="MdCurrency">
/**
 * 币种档案
 *
 * - 17 种贸易币种由初始化脚本落库，V1.0 不支持新增/删除
 * - 可维护项：启用状态、排序号、备注；CNY 为本位币，服务端禁止停用
 * - 停用币种不参与汇率同步，但历史汇率与换算记录保留
 */
import type { CurrencyEditForm, MdCurrency } from '@/types/api/fms/exchangeRate'
import { listCurrency, updateCurrency } from '@/api/fms/exchangeRate'

const { proxy } = getCurrentInstance() as any

const loading = ref(false)
const showSearch = ref(true)
const list = ref<MdCurrency[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  currencyCode: undefined as string | undefined,
  currencyNameCn: undefined as string | undefined,
  status: undefined as number | undefined,
})

function getList() {
  loading.value = true
  listCurrency({ ...query })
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
  proxy?.resetForm('queryRef')
  handleQuery()
}

// ===== 编辑弹窗 =====
const editVisible = ref(false)
const editSubmitting = ref(false)
const editFormRef = ref()
const editTarget = ref<MdCurrency>({})

const editForm = reactive<CurrencyEditForm>({
  id: '',
  status: 1,
  sortOrder: 0,
  remark: '',
})

const isBaseCurrency = computed(() => editTarget.value?.isBaseCurrency === 1)

const editRules = {
  sortOrder: [{ required: true, message: '排序号不能为空', trigger: 'blur' }],
}

function handleEdit(row: MdCurrency) {
  editTarget.value = row
  Object.assign(editForm, {
    id: row.id!,
    status: row.status,
    sortOrder: row.sortOrder,
    remark: row.remark || '',
  })
  editVisible.value = true
  nextTick(() => editFormRef.value?.clearValidate())
}

function submitEdit() {
  editFormRef.value
    .validate()
    .catch(() => false)
    .then((valid: boolean) => {
      if (!valid) return
      if (isBaseCurrency.value && editForm.status !== 1) {
        proxy?.$modal.msgWarning('本位币 CNY 不可停用')
        return
      }
      editSubmitting.value = true
      updateCurrency({ ...editForm })
        .then(() => {
          proxy?.$modal.msgSuccess('修改成功')
          editVisible.value = false
          getList()
        })
        .finally(() => {
          editSubmitting.value = false
        })
    })
}
</script>

<template>
  <div class="app-container">
    <el-form ref="queryRef" v-show="showSearch" :model="query" inline>
      <el-form-item label="币种编码" prop="currencyCode">
        <el-input
          v-model="query.currencyCode"
          placeholder="如 USD"
          clearable
          style="width: 130px"
          @keyup.enter="handleQuery"
        />
      </el-form-item>
      <el-form-item label="中文名称" prop="currencyNameCn">
        <el-input
          v-model="query.currencyNameCn"
          placeholder="如 美元"
          clearable
          style="width: 150px"
          @keyup.enter="handleQuery"
        />
      </el-form-item>
      <el-form-item label="状态" prop="status">
        <el-select v-model="query.status" placeholder="全部" clearable style="width: 120px">
          <el-option label="启用" :value="1" />
          <el-option label="停用" :value="0" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        title="币种由系统预置（17 种常用贸易币种），本位币为 CNY；停用后该币种不再参与汇率同步。"
        style="flex: 1"
      />
      <right-toolbar v-model:show-search="showSearch" @query-table="getList" />
    </el-row>

    <el-table v-loading="loading" :data="list" border>
      <el-table-column label="币种编码" prop="currencyCode" width="100" align="center" />
      <el-table-column label="中文名称" prop="currencyNameCn" width="120" />
      <el-table-column label="英文名称" prop="currencyName" min-width="160" show-overflow-tooltip />
      <el-table-column label="符号" prop="currencySymbol" width="70" align="center" />
      <el-table-column label="数字编码" prop="numericCode" width="90" align="center" />
      <el-table-column label="金额小数位" prop="minorUnit" width="100" align="center" />
      <el-table-column label="本位币" width="80" align="center">
        <template #default="scope">
          <el-tag v-if="scope.row.isBaseCurrency === 1" type="warning" size="small">本位币</el-tag>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column label="排序号" prop="sortOrder" width="80" align="center" />
      <el-table-column label="状态" width="80" align="center">
        <template #default="scope">
          <el-tag :type="scope.row.status === 1 ? 'success' : 'info'" size="small">
            {{ scope.row.status === 1 ? '启用' : '停用' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="备注" prop="remark" min-width="140" show-overflow-tooltip />
      <el-table-column label="操作" width="90" align="center" fixed="right">
        <template #default="scope">
          <el-button v-hasPermi="['md:currency:edit']" link type="primary" @click="handleEdit(scope.row)">
            编辑
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination
      v-show="total > 0"
      v-model:page="query.pageNum"
      v-model:limit="query.pageSize"
      :total="total"
      @pagination="getList"
    />

    <!-- 编辑弹窗 -->
    <el-dialog v-model="editVisible" title="编辑币种" width="520px" append-to-body>
      <el-descriptions :column="2" size="small" border class="summary">
        <el-descriptions-item label="币种">
          {{ editTarget.currencyCode }} {{ editTarget.currencyNameCn }}
        </el-descriptions-item>
        <el-descriptions-item label="符号">{{ editTarget.currencySymbol || '-' }}</el-descriptions-item>
        <el-descriptions-item label="英文名称">{{ editTarget.currencyName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="金额小数位">{{ editTarget.minorUnit }}</el-descriptions-item>
      </el-descriptions>
      <el-alert
        v-if="isBaseCurrency"
        type="warning"
        :closable="false"
        show-icon
        title="CNY 为本位币，不可停用"
        style="margin-bottom: 12px"
      />
      <el-form ref="editFormRef" :model="editForm" :rules="editRules" label-width="90px">
        <el-form-item label="状态" prop="status">
          <el-radio-group v-model="editForm.status" :disabled="isBaseCurrency">
            <el-radio :value="1">启用</el-radio>
            <el-radio :value="0">停用</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="排序号" prop="sortOrder">
          <el-input-number v-model="editForm.sortOrder" :min="0" :max="9999" :precision="0" :controls="false" style="width: 100%" />
          <div class="form-tip">数字越小越靠前（汇率档案、下拉选项均按此排序）</div>
        </el-form-item>
        <el-form-item label="备注" prop="remark">
          <el-input v-model="editForm.remark" type="textarea" :rows="2" maxlength="200" show-word-limit />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editVisible = false">取消</el-button>
        <el-button type="primary" :loading="editSubmitting" @click="submitEdit">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.summary {
  margin-bottom: 14px;
}

.form-tip {
  font-size: 12px;
  color: #909399;
  line-height: 1.5;
}
</style>
