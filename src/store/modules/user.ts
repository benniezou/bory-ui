import router from '@/router'
import cache from '@/plugins/cache'
import { ElMessageBox } from 'element-plus'
import { login, logout, getInfo } from '@/api/login'
import { getToken, setToken, removeToken } from '@/utils/auth'
import { isHttp, isEmpty } from "@/utils/validate"
import { STORAGE_KEYS } from '@/utils/storage'
import { resetDynamicRoutes } from '@/store/modules/permission'
import useLockStore from '@/store/modules/lock'
import defAva from '@/assets/images/profile.jpg'

interface UserState {
  token: string | undefined
  id: string | number
  name: string
  cnName: string
  avatar: string
  roles: string[]
  permissions: string[]
}

const useUserStore = defineStore(
  'user',
  {
    state: (): UserState => ({
      token: getToken(),
      id: '',
      name: '',
      cnName: '',
      avatar: '',
      roles: [],
      permissions: []
    }),
    actions: {
      // 登录
      login(userInfo: { username: string; password: string; code: string; uuid: string }) {
        const username = userInfo.username.trim()
        const password = userInfo.password
        const code = userInfo.code
        const uuid = userInfo.uuid
        return new Promise<void>((resolve, reject) => {
          login(username, password, code, uuid).then(res => {
            setToken(res.token)
            this.token = res.token
            useLockStore().unlockScreen()
            resolve()
          }).catch(error => {
            reject(error)
          })
        })
      },
      // 获取用户信息
      getInfo(options?: Record<string, any>) {
        return new Promise<any>((resolve, reject) => {
          getInfo(options).then(res => {
            const user = res.user
            let avatar = user.avatar || ''
            if (!isHttp(avatar)) {
              avatar = (isEmpty(avatar)) ? defAva : import.meta.env.VITE_APP_BASE_API + avatar
            }
            if (res.roles && res.roles.length > 0) { // 验证返回的roles是否是一个非空数组
              this.roles = res.roles
              this.permissions = res.permissions
            } else {
              this.roles = ['ROLE_DEFAULT']
            }
            this.id = user.userId || ''
            this.name = user.userName || ''
            this.cnName = user.cnName || ''
            this.avatar = avatar
            cache.session.set(STORAGE_KEYS.PWR_CHRTYPE, res.pwdChrtype ?? '0')
            /* 初始密码提示 */
            if(res.isDefaultModifyPwd) {
              ElMessageBox.confirm('您的密码还是初始密码，请修改密码！',  '安全提示', {  confirmButtonText: '确定',  cancelButtonText: '取消',  type: 'warning' }).then(() => {
                router.push({ name: 'Profile', params: { activeTab: 'resetPwd' } })
              }).catch(() => {})
            }
            /* 过期密码提示 */
            if(!res.isDefaultModifyPwd && res.isPasswordExpired) {
              ElMessageBox.confirm('您的密码已过期，请尽快修改密码！',  '安全提示', {  confirmButtonText: '确定',  cancelButtonText: '取消',  type: 'warning' }).then(() => {
                router.push({ name: 'Profile', params: { activeTab: 'resetPwd' } })
              }).catch(() => {})
            }
            resolve(res)
          }).catch(error => {
            reject(error)
          })
        })
      },
      // 仅清理本地会话与动态路由，不依赖服务端 /logout 结果
      clearLocalSession(): void {
        this.token = ''
        this.id = ''
        this.name = ''
        this.cnName = ''
        this.avatar = ''
        this.roles = []
        this.permissions = []
        removeToken()
        cache.session.remove(STORAGE_KEYS.PWR_CHRTYPE)
        cache.session.remove(STORAGE_KEYS.SESSION_REQUEST)
        resetDynamicRoutes()
      },
      // 退出系统：服务端退出失败也必须完成本地清理
      async logOut(): Promise<void> {
        try {
          await logout({ silentAuthDialog: true, silentErrorMessage: true, timeout: 5000 })
        } catch (error) {
          // 服务端退出失败不阻塞本地会话清理
        } finally {
          this.clearLocalSession()
        }
      }
    }
  })

export default useUserStore
