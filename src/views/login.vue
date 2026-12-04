<template>
  <div class="login-page">
    <!-- ==================== 左侧：制造现场品牌区 ==================== -->
    <section class="login-brand">
      <div class="brand-photo" :class="{ 'is-loaded': bgLoaded }">
        <img
          src="@/assets/images/login-bg.jpg"
          alt=""
          loading="lazy"
          decoding="async"
          @load="bgLoaded = true"
        />
      </div>
      <div class="brand-scrim" />
      <div class="brand-grid" />

      <div class="brand-inner">
        <div class="brand-lockup">
          <div class="brand-mark">
            <img src="@/assets/images/logo.svg" alt="BORY"192.07378mis />
          </div>
          <div class="brand-name">BORY · AERPS</div>
        </div>

        <h1 class="brand-title">{{ title }}</h1>
        <p class="brand-slogan">连接制造 · 管理生产</p>
        <p class="brand-desc">
          物料、采购、仓储、生产、设备与项目<br />
          一体化协同管理
        </p>
        <div class="brand-rule" />

        <ul class="cap-grid">
          <li>物料管理</li>
          <li>BOM 管理</li>
          <li>采购管理</li>
          <li>生产管理</li>
          <li>设备管理</li>
          <li>项目管理</li>
        </ul>
      </div>

      <div class="brand-foot">
        © {{ year }} BORY Manufacturing Systems · 内部网络访问
      </div>
    </section>

    <!-- ==================== 右侧：登录面板 ==================== -->
    <section class="login-panel">
      <div class="login-card">
        <h2>用户登录</h2>
        <p class="sub">请输入您的系统账号信息</p>
        <div class="divider" />

        <el-form
          ref="loginRef"
          :model="loginForm"
          :rules="loginRules"
          label-position="top"
          class="login-form"
          @submit.prevent
        >
          <el-form-item prop="username" label="用户账号">
            <el-input
              v-model="loginForm.username"
              size="large"
              auto-complete="off"
              placeholder="请输入用户名"
            >
              <template #prefix><svg-icon icon-class="user" class="input-icon" /></template>
            </el-input>
          </el-form-item>

          <el-form-item prop="password" label="登录密码">
            <el-input
              v-model="loginForm.password"
              type="password"
              size="large"
              auto-complete="off"
              placeholder="请输入密码"
              @keyup.enter="handleLogin"
            >
              <template #prefix><svg-icon icon-class="password" class="input-icon" /></template>
            </el-input>
          </el-form-item>

          <el-form-item v-if="captchaEnabled" prop="code" label="验证码">
            <div class="captcha-row">
              <el-input
                v-model="loginForm.code"
                size="large"
                auto-complete="off"
                placeholder="请输入验证码"
                maxlength="4"
                @keyup.enter="handleLogin"
              >
                <template #prefix><svg-icon icon-class="validCode" class="input-icon" /></template>
              </el-input>
              <div class="captcha-img" title="点击刷新" @click="getCode">
                <img v-if="codeUrl" :src="codeUrl" alt="验证码" />
                <span v-else>点击获取</span>
              </div>
            </div>
          </el-form-item>

          <div class="form-meta">
            <el-checkbox v-model="loginForm.rememberMe">记住密码</el-checkbox>
            <router-link v-if="register" class="link" to="/register">立即注册</router-link>
            <span v-else class="link link--muted">忘记密码请联系管理员</span>
          </div>

          <el-button
            type="primary"
            class="btn-login"
            :loading="loading"
            :disabled="loading"
            @click.prevent="handleLogin"
          >
            {{ loading ? '正在登录' : '登录系统' }}
          </el-button>
        </el-form>

        <div class="login-foot">
          <span>{{ footerContent }}</span>
          <span>v1.0.0</span>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { getCodeImg } from "@/api/login"
import Cookies from "js-cookie"
import { encrypt, decrypt } from "@/utils/jsencrypt"
import useUserStore from '@/store/modules/user'
import defaultSettings from '@/settings'
import type { CaptchaInfoResult } from '@/types/api/login'
import type { LoginForm } from '@/types/api/login'

const title = import.meta.env.VITE_APP_TITLE
const footerContent = defaultSettings.footerContent
const userStore = useUserStore()
const route = useRoute()
const router = useRouter()
const { proxy } = getCurrentInstance()

const year = new Date().getFullYear()
// 背景图加载完成后再淡入，弱网下先显示纯色底
const bgLoaded = ref(false)

const loginForm = ref<LoginForm>({
  username: "admin",
  password: "admin123",
  rememberMe: false,
  code: "",
  uuid: ""
})

const loginRules = {
  username: [{ required: true, trigger: "blur", message: "请输入您的账号" }],
  password: [{ required: true, trigger: "blur", message: "请输入您的密码" }],
  code: [{ required: true, trigger: "change", message: "请输入验证码" }]
}

const codeUrl = ref("")
const loading = ref(false)
// 验证码开关
const captchaEnabled = ref(true)
// 注册开关
const register = ref(false)
const redirect = ref<string | undefined>(undefined)

watch(route, (newRoute: any) => {
    redirect.value = (newRoute.query && newRoute.query.redirect) as string | undefined
}, { immediate: true })

function handleLogin(): void {
  proxy.$refs.loginRef.validate((valid: boolean) => {
    if (valid) {
      loading.value = true
      // 勾选了需要记住密码设置在 cookie 中设置记住用户名和密码
      if (loginForm.value.rememberMe) {
        Cookies.set("username", loginForm.value.username, { expires: 30 })
        Cookies.set("password", encrypt(loginForm.value.password), { expires: 30 })
        Cookies.set("rememberMe", loginForm.value.rememberMe, { expires: 30 })
      } else {
        // 否则移除
        Cookies.remove("username")
        Cookies.remove("password")
        Cookies.remove("rememberMe")
      }
      // 调用action的登录方法
      userStore.login(loginForm.value).then(() => {
        const query = route.query
        const otherQueryParams = Object.keys(query).reduce((acc: Record<string, any>, cur) => {
          if (cur !== "redirect") {
            acc[cur] = query[cur]
          }
          return acc
        }, {})
        router.push({ path: redirect.value || "/", query: otherQueryParams })
      }).catch(() => {
        loading.value = false
        // 重新获取验证码
        if (captchaEnabled.value) {
          getCode()
        }
      })
    }
  })
}

function getCode(): void {
  getCodeImg().then(res => {
    captchaEnabled.value = res.captchaEnabled === undefined ? true : res.captchaEnabled
    if (captchaEnabled.value) {
      codeUrl.value = "data:image/gif;base64," + res.img
      loginForm.value.uuid = res.uuid
    }
  })
}

function getCookie(): void {
  const username = Cookies.get("username")
  const password = Cookies.get("password")
  const rememberMe = Cookies.get("rememberMe")
  loginForm.value = {
    username: username === undefined ? loginForm.value.username : username,
    password: password === undefined ? loginForm.value.password : decrypt(password),
    rememberMe: rememberMe === undefined ? false : Boolean(rememberMe)
  }
}

getCode()
getCookie()
</script>

<style lang="scss" scoped>
@use '@/assets/styles/tokens.scss' as t;

.login-page {
  display: grid;
  grid-template-columns: 55fr 45fr;
  height: 100vh;
  background: t.$brand-800;
}

/* -------- 左侧品牌区 -------- */
.login-brand {
  position: relative;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 56px 64px 40px;
}

.brand-photo {
  position: absolute;
  inset: 0;
  background: t.$brand-800;      // 图片未就绪前先给色底
  opacity: 0;
  transition: opacity .5s ease;

  &.is-loaded { opacity: 1; }

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: center 62%;
    filter: saturate(.72) contrast(.96) brightness(.86);
  }
}

.brand-scrim {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    105deg,
    rgba(19, 36, 52, .94) 0%,
    rgba(23, 43, 64, .78) 52%,
    rgba(23, 43, 64, .62) 100%
  );
}

/* 工业网格纹理：纯 CSS，不增加图片请求 */
.brand-grid {
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(rgba(255, 255, 255, .045) 1px, transparent 1px),
    linear-gradient(90deg, rgba(255, 255, 255, .045) 1px, transparent 1px);
  background-size: 52px 52px;
  -webkit-mask-image: linear-gradient(165deg, #000 8%, rgba(0, 0, 0, .35) 46%, transparent 78%);
  mask-image: linear-gradient(165deg, #000 8%, rgba(0, 0, 0, .35) 46%, transparent 78%);
}

.brand-inner {
  position: relative;
  z-index: 2;
  margin-block: auto;
}

.brand-lockup {
  display: flex;
  align-items: center;
  gap: 14px;
}

.brand-mark {
  width: 42px;
  height: 42px;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid rgba(255, 255, 255, .30);
  border-radius: t.$radius-sm;
  background: rgba(255, 255, 255, .05);

  img { width: 22px; height: 22px; object-fit: contain; }
}

.brand-name {
  font-size: 13px;
  letter-spacing: 2.4px;
  text-transform: uppercase;
  color: rgba(255, 255, 255, .58);
}

.brand-title {
  margin-top: 38px;
  font-size: 30px;
  font-weight: 600;
  letter-spacing: 1.5px;
  line-height: 1.3;
  color: #fff;
}

.brand-slogan {
  margin-top: 14px;
  font-size: 15px;
  letter-spacing: .6px;
  color: rgba(255, 255, 255, .80);
}

.brand-desc {
  margin-top: 8px;
  font-size: 13px;
  line-height: 1.7;
  color: rgba(255, 255, 255, .50);
}

.brand-rule {
  width: 56px;
  height: 2px;
  margin-top: 26px;
  background: t.$accent-500;
}

.cap-grid {
  margin-top: 44px;
  max-width: 420px;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  list-style: none;
  padding: 0;

  li {
    height: 38px;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 12px;
    border: 1px solid rgba(255, 255, 255, .13);
    border-radius: t.$radius-sm;
    background: rgba(255, 255, 255, .035);
    font-size: 12px;
    letter-spacing: .3px;
    color: rgba(255, 255, 255, .66);

    &::before {
      content: '';
      width: 5px;
      height: 5px;
      flex: none;
      background: t.$accent-500;
    }
  }
}

.brand-foot {
  position: relative;
  z-index: 2;
  font-size: 11.5px;
  letter-spacing: .4px;
  color: rgba(255, 255, 255, .34);
}

/* -------- 右侧登录面板 -------- */
.login-panel {
  display: flex;
  align-items: center;
  justify-content: center;
  background: t.$surface;
}

.login-card {
  width: 420px;
  max-width: calc(100% - 64px);

  h2 {
    font-size: 22px;
    font-weight: 600;
    letter-spacing: .5px;
    color: t.$heading;
  }

  .sub {
    margin-top: 8px;
    font-size: 13px;
    color: t.$text-3;
  }

  .divider {
    height: 1px;
    margin: 24px 0 26px;
    background: t.$border;
  }
}

/* Element 表单外观对齐工业风 */
.login-form {
  :deep(.el-form-item) {
    display: block;
    margin-bottom: 16px;
  }

  :deep(.el-form-item__label) {
    display: block;
    margin-bottom: 7px;
    padding: 0;
    font-size: 12.5px;
    line-height: 1.4;
    letter-spacing: .2px;
    color: t.$text-2;
  }

  :deep(.el-form-item__content) {
    display: block;
    line-height: normal;
  }

  :deep(.el-form-item__error) {
    padding-top: 3px;
    font-size: 11.5px;
  }

  :deep(.el-input) {
    width: 100%;
  }

  :deep(.input-icon) {
    width: 14px;
    height: 14px;
    color: t.$text-3;
  }
}

.captcha-row {
  display: flex;
  gap: 10px;

  :deep(.el-input) { flex: 1; }
}

.captcha-img {
  width: 104px;
  height: t.$h-control;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border: 1px solid t.$border;
  border-radius: t.$radius;
  background: t.$surface-2;
  font-size: 12px;
  color: t.$text-4;
  cursor: pointer;
  transition: border-color .15s;

  &:hover { border-color: t.$accent-600; }

  img { width: 100%; height: 100%; object-fit: contain; }
}

.form-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 4px 0 22px;

  .link {
    font-size: 12.5px;
    color: t.$accent-600;
  }

  .link--muted {
    color: t.$text-4;
  }
}

.btn-login {
  width: 100%;
  height: 40px;
  font-size: 14px;
  letter-spacing: 2px;
}

.login-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 30px;
  padding-top: 18px;
  border-top: 1px solid t.$border;
  font-size: 11.5px;
  color: t.$text-4;
}

/* 窄屏：左右分栏改为上下，品牌区压缩为顶部条 */
@media (max-width: 960px) {
  .login-page { grid-template-columns: 1fr; }

  .login-brand {
    padding: 32px 32px 24px;

    .brand-title { margin-top: 20px; font-size: 22px; }
    .cap-grid { margin-top: 20px; }
    .brand-foot { margin-top: 24px; }
  }

  .login-panel { padding: 40px 0 56px; }
}
</style>