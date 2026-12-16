<script setup lang="ts" name="AssetPurchaseRelationForm">
/**
 * 采购关联表单（资产唯一）
 *
 * - 仅登记采购单号/收货单号/供应商名称快照与质保期，采购模块未提供统一选项接口
 * - 全部为空时不提交该对象（后端按 null 跳过）
 */
import type { AssetPurchaseRelation } from '@/types/api/gad/asset/base/info'

const props = defineProps<{ modelValue: AssetPurchaseRelation }>()

const model = computed(() => props.modelValue)
</script>

<template>
  <el-row :gutter="16">
    <el-col :span="8">
      <el-form-item label="采购订单号">
        <el-input v-model="model.purchaseOrderNo" placeholder="如：PO-20261202-0001" maxlength="64" />
      </el-form-item>
    </el-col>
    <el-col :span="8">
      <el-form-item label="收货单号">
        <el-input v-model="model.receiptNo" placeholder="如：RC-20261202-0001" maxlength="64" />
      </el-form-item>
    </el-col>
    <el-col :span="8">
      <el-form-item label="供应商">
        <el-input v-model="model.supplierName" placeholder="供应商名称" maxlength="128" />
      </el-form-item>
    </el-col>
    <el-col :span="8">
      <el-form-item label="质保到期日">
        <el-date-picker v-model="model.warrantyExpireDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
      </el-form-item>
    </el-col>
  </el-row>
</template>
