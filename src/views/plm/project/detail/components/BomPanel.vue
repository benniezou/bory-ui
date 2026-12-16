<script setup lang="ts" name="ProjectBomPanel">
/**
 * 工作台-BOM 关联
 * V1 规则：一个项目只允许一条生效 BOM 关联；再次关联视为替换（必须填写替换原因），不关联采购订单
 */
import { ElMessage } from 'element-plus'
import type { ProjectBomLinkForm, ProjectRdDetail } from '@/types/api/plm/rd'
import { getRdDetail, linkBom, unlinkBom } from '@/api/plm/rd'
import { dictLabel, toDateText } from '../../../shared/utils'

const props = defineProps<{ projectId: string }>()
const { proxy } = getCurrentInstance() as any
const { erp_pm_bom_relation_status } = useDict('erp_pm_bom_relation_status')

const loading = ref(false)
const detail = ref<ProjectRdDetail>({})

function load() {
  loading.value = true
  getRdDetail(props.projectId)
    .then((res) => {
      detail.value = res.data || {}
    })
    .finally(() => {
      loading.value = false
    })
}

/* ==================== 关联 / 替换 ==================== */

const linkVisible = ref(false)
const linkSubmitting = ref(false)
const linkFormRef = ref()
const linkForm = reactive<ProjectBomLinkForm>({})

const positiveId = (_rule: any, value: string, callback: (error?: Error) => void) => {
  if (!value) return callback(new Error('请输入正整数ID'))
  if (!/^[1-9]\d*$/.test(String(value))) return callback(new Error('必须为正整数ID'))
  callback()
}

const linkRules = {
  bomId: [{ required: true, validator: positiveId, trigger: 'blur' }],
  bomVersionId: [{ required: true, validator: positiveId, trigger: 'blur' }],
}

function openLink() {
  const link = detail.value.bomLink
  Object.assign(linkForm, {
    projectId: props.projectId,
    bomId: link?.bomId,
    bomVersionId: link?.bomVersionId,
    changeNo: undefined,
    changeReason: undefined,
    remark: undefined,
  })
  linkVisible.value = true
  nextTick(() => linkFormRef.value?.clearValidate())
}

function submitLink() {
  linkFormRef.value
    .validate()
    .catch(() => false)
    .then((valid: boolean) => {
      if (!valid) return
      if (detail.value.bomLink?.id && !linkForm.changeReason?.trim()) {
        ElMessage.warning('替换已生效的 BOM 关联必须填写替换原因')
        return
      }
      linkSubmitting.value = true
      linkBom({ ...linkForm, projectId: props.projectId })
        .then(() => {
          proxy?.$modal.msgSuccess('BOM 关联已保存')
          linkVisible.value = false
          load()
        })
        .finally(() => {
          linkSubmitting.value = false
        })
    })
}

function handleUnlink() {
  proxy?.$modal
    .confirm('确认解除项目与 BOM 的关联？服务端将写入一条「取消BOM关联」履历。')
    .then(() => unlinkBom(props.projectId))
    .then(() => {
      proxy?.$modal.msgSuccess('BOM 关联已解除')
      load()
    })
    .catch(() => {})
}

load()
</script>

<template>
  <div v-loading="loading">
    <div class="panel-toolbar">
      <el-button type="primary" plain @click="openLink">
        {{ detail.bomLink ? '替换 BOM' : '关联 BOM' }}
      </el-button>
      <el-button v-if="detail.bomLink" type="danger" plain @click="handleUnlink">解除关联</el-button>
      <span class="toolbar-tip">一个项目只允许一条生效 BOM；替换必须填写原因并留履历；V1 不关联采购订单</span>
    </div>

    <el-descriptions :column="4" border size="small">
      <el-descriptions-item label="BOM 主档ID">{{ detail.bomLink?.bomId || '-' }}</el-descriptions-item>
      <el-descriptions-item label="BOM 版本ID">{{ detail.bomLink?.bomVersionId || '-' }}</el-descriptions-item>
      <el-descriptions-item label="关联状态">
        {{ dictLabel(erp_pm_bom_relation_status, detail.bomLink?.relationStatus) }}
      </el-descriptions-item>
      <el-descriptions-item label="关联时间">{{ detail.bomLink?.linkedAt || '-' }}</el-descriptions-item>
    </el-descriptions>

    <div class="panel-title" style="margin-top: 14px">BOM 变更履历</div>
    <el-table :data="detail.bomHistories || []" size="small" border>
      <el-table-column label="变更前版本" prop="fromBomVersionId" width="130" align="center" />
      <el-table-column label="变更后版本" prop="toBomVersionId" width="130" align="center" />
      <el-table-column label="关联变更单" prop="changeNo" width="150" show-overflow-tooltip />
      <el-table-column label="变更原因" prop="changeReason" min-width="180" show-overflow-tooltip />
      <el-table-column label="变更时间" width="150" align="center">
        <template #default="{ row }">{{ toDateText(row.changedAt) }}</template>
      </el-table-column>
    </el-table>
    <el-empty v-if="!loading && (detail.bomHistories || []).length === 0" description="暂无 BOM 变更履历" :image-size="60" />

    <el-dialog v-model="linkVisible" :title="detail.bomLink ? '替换 BOM 关联' : '关联 BOM'" width="520px" append-to-body>
      <el-form ref="linkFormRef" :model="linkForm" :rules="linkRules" label-width="110px">
        <el-form-item label="BOM 主档ID" prop="bomId">
          <el-input v-model="linkForm.bomId" placeholder="唯一BOM主档ID（正整数）" maxlength="20" />
        </el-form-item>
        <el-form-item label="BOM 版本ID" prop="bomVersionId">
          <el-input v-model="linkForm.bomVersionId" placeholder="使用BOM版本ID（正整数）" maxlength="20" />
        </el-form-item>
        <el-form-item label="关联变更单号">
          <el-input v-model="linkForm.changeNo" placeholder="可选" maxlength="40" />
        </el-form-item>
        <el-form-item v-if="detail.bomLink" label="替换原因" required>
          <el-input v-model="linkForm.changeReason" type="textarea" :rows="3" maxlength="500" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="linkForm.remark" type="textarea" :rows="2" maxlength="500" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="linkVisible = false">取消</el-button>
        <el-button type="primary" :loading="linkSubmitting" @click="submitLink">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.panel-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}

.toolbar-tip {
  font-size: 12px;
  color: #909399;
}

.panel-title {
  margin-bottom: 8px;
  font-weight: 600;
  color: #303133;
}
</style>
