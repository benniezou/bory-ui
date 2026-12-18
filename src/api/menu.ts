import request from '@/utils/request'
import type { RouterVo, AjaxResult } from '@/types'

// 获取路由
export const getRouters = (config?: Record<string, any>): Promise<AjaxResult<RouterVo>> => {
  return request({
    url: '/getRouters',
    method: 'get',
    ...(config || {})
  })
}
