<template>
   <el-form ref="userRef" :model="form" :rules="rules" label-width="80px">
      <el-form-item label="中文名" prop="cnName">
         <el-input v-model="form.cnName" maxlength="30" />
      </el-form-item>
      <el-form-item label="手机号码" prop="phoneNumber">
         <el-input v-model="form.phoneNumber" maxlength="11" />
      </el-form-item>
      <el-form-item label="邮箱" prop="email">
         <el-input v-model="form.email" maxlength="50" />
      </el-form-item>
      <el-form-item label="性别">
         <el-radio-group v-model="form.sex">
            <el-radio value="0">男</el-radio>
            <el-radio value="1">女</el-radio>
         </el-radio-group>
      </el-form-item>
      <el-form-item>
      <el-button type="primary" @click="submit">保存</el-button>
      <el-button type="danger" @click="close">关闭</el-button>
      </el-form-item>
   </el-form>
</template>

<script setup lang="ts">
import { updateUserProfile } from "@/api/system/access/user"
import type { User } from '@/types/api/system/access/user'

interface Props {
  user?: User
}

const props = defineProps<Props>()

const { proxy } = getCurrentInstance()

const form = ref<User>({})
const rules = {
  cnName: [{ required: true, message: "中文名不能为空", trigger: "blur" }],
  email: [{ required: true, message: "邮箱地址不能为空", trigger: "blur" }, { type: "email", message: "请输入正确的邮箱地址", trigger: ["blur", "change"] }],
  phoneNumber: [{ required: true, message: "手机号码不能为空", trigger: "blur" }, { pattern: /^1[3|4|5|6|7|8|9][0-9]\d{8}$/, message: "请输入正确的手机号码", trigger: "blur" }],
}

/** 提交按钮 */
function submit() {
  proxy.$refs.userRef.validate((valid: boolean) => {
    if (valid) {
      updateUserProfile(form.value).then(() => {
        proxy.$modal.msgSuccess("修改成功")
        if (props.user) {
          props.user.phoneNumber = form.value.phoneNumber
          props.user.email = form.value.email
        }
      })
    }
  })
}

/** 关闭按钮 */
function close() {
  proxy.$tab.closePage()
}

// 回显当前登录用户信息
watch(() => props.user, (user: User) => {
  if (user) {
    form.value = { cnName: user.cnName, phoneNumber: user.phoneNumber, email: user.email, sex: user.sex }
  }
},{ immediate: true })
</script>
