import type { User } from '@/types/api/system/access/user'
import { listUser } from '@/api/system/access/user'

const users = ref<User[]>([])
let requested = false

function ensureUsers() {
  if (requested) return
  requested = true
  listUser({ pageNum: 1, pageSize: 500, status: '0' })
    .then((res) => {
      users.value = res.rows || []
    })
    .catch(() => {
      requested = false
    })
}

/**
 * 用户显示名解析（负责人/成员/评审人）
 * 无 system:user:list 权限时接口失败，回退为原始用户ID，不阻断业务页面
 */
export function useUserOptions() {
  onMounted(ensureUsers)

  function userName(userId?: string | number | null): string {
    if (userId === undefined || userId === null || userId === '') return '-'
    const hit = users.value.find((item: User) => String(item.userId) === String(userId))
    return hit ? hit.cnName || hit.userName || String(userId) : String(userId)
  }

  return { users, userName }
}
