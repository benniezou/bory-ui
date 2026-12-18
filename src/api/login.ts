import request from '@/utils/request'
import type { Register, LoginInfoResult, UserInfoResult, CaptchaInfoResult, AjaxResult } from '@/types'

// 登录方法
export function login(username: string, password: string, code: string, uuid: string): Promise<LoginInfoResult> {
  const data = {
    username,
    password,
    code,
    uuid
  }
  return request({
    url: '/login',
    headers: {
      isToken: false,
      repeatSubmit: false,
      // 登录失败重试是合理操作：不参与服务端 5 秒防重窗口，否则两次同样的
      // 失败报文会被 429 盖掉真正的失败原因（验证码关闭时两次报文完全一致）
      noDuplicateSubmit: false
    },
    method: 'post',
    data: data
  })
}

// 注册方法
export function register(data: Register): Promise<AjaxResult> {
  return request({
    url: '/register',
    headers: {
      isToken: false
    },
    method: 'post',
    data: data
  })
}

// 获取用户详细信息
export function getInfo(config?: Record<string, any>): Promise<UserInfoResult> {
  return request({
    url: '/getInfo',
    method: 'get',
    ...(config || {})
  })
}

// 解锁屏幕
export function unlockScreen(password: string) {
  return request({
    url: '/unlockscreen',
    method: 'post',
    data: { password }
  })
}

// 退出方法
export function logout(config?: Record<string, any>) {
  return request({
    url: '/logout',
    method: 'post',
    ...(config || {})
  })
}

// 获取验证码
export function getCodeImg(): Promise<CaptchaInfoResult> {
  return request({
    url: '/captchaImage',
    headers: {
      isToken: false
    },
    method: 'get',
    timeout: 20000
  })
}
