import { createWebHistory, createRouter } from 'vue-router'
/* Layout */
import Layout from '@/layout/index.vue'

/**
 * Note: 路由配置项
 *
 * hidden: true                     // 当设置 true 的时候该路由不会再侧边栏出现 如401，login等页面，或者如一些编辑页面/edit/1
 * alwaysShow: true                 // 当你一个路由下面的 children 声明的路由大于1个时，自动会变成嵌套的模式--如组件页面
 *                                  // 只有一个时，会将那个子路由当做根路由显示在侧边栏--如引导页面
 *                                  // 若你想不管路由下面的 children 声明的个数都显示你的根路由
 *                                  // 你可以设置 alwaysShow: true，这样它就会忽略之前定义的规则，一直显示根路由
 * redirect: noRedirect             // 当设置 noRedirect 的时候该路由在面包屑导航中不可被点击
 * name:'router-name'               // 设定路由的名字，一定要填写不然使用<keep-alive>时会出现各种问题
 * query: '{"id": 1, "name": "ry"}' // 访问路由的默认传递参数
 * roles: ['admin', 'common']       // 访问路由的角色权限
 * permissions: ['a:a:a', 'b:b:b']  // 访问路由的菜单权限
 * meta : {
    noCache: true                   // 如果设置为true，则不会被 <keep-alive> 缓存(默认 false)
    title: 'title'                  // 设置该路由在侧边栏和面包屑中展示的名字
    icon: 'svg-name'                // 设置该路由的图标，对应路径src/assets/icons/svg
    breadcrumb: false               // 如果设置为false，则不会在breadcrumb面包屑中显示
    activeMenu: '/system/user'      // 当路由设置了该属性，则会高亮相对应的侧边栏。
  }
 */

// 公共路由
export const constantRoutes = [
  {
    path: '/redirect',
    component: Layout,
    hidden: true,
    children: [
      {
        path: '/redirect/:path(.*)',
        component: () => import('@/views/redirect/index.vue')
      }
    ]
  },
  {
    path: '/login',
    component: () => import('@/views/login.vue'),
    hidden: true
  },
  {
    path: '/register',
    component: () => import('@/views/register.vue'),
    hidden: true
  },
  {
    path: '/route-init-error',
    component: () => import('@/views/error/route-init-error.vue'),
    hidden: true,
    meta: { title: '页面加载失败' }
  },
  {
    path: "/:pathMatch(.*)*",
    component: () => import('@/views/error/404.vue'),
    hidden: true
  },
  {
    path: '/401',
    component: () => import('@/views/error/401.vue'),
    hidden: true
  },
  {
    path: '',
    component: Layout,
    redirect: '/index',
    children: [
      {
        path: '/index',
        component: () => import('@/views/index.vue'),
        name: 'Index',
        meta: { title: '首页', icon: 'dashboard', affix: true }
      }
    ]
  },
  {
    path: '/lock',
    component: () => import('@/views/lock.vue'),
    hidden: true,
    meta: { title: '锁定屏幕' }
  },
  {
    path: '/user',
    component: Layout,
    hidden: true,
    redirect: 'noredirect',
    children: [
      {
        path: 'profile/:activeTab?',
        component: () => import('@/views/system/access/user/profile/index.vue'),
        name: 'Profile',
        meta: { title: '个人中心', icon: 'user' }
      }
    ]
  },
  ...(import.meta.env.DEV
    ? [
        {
          path: '/dev/erp-kit',
          component: () => import('@/dev/erp-kit.vue'),
          hidden: true,
          meta: { title: 'ERP 组件预览' }
        }
      ]
    : []),
]

// 动态路由，基于用户权限动态去加载
export const dynamicRoutes = [
  {
    path: '/system/user-auth',
    component: Layout,
    hidden: true,
    permissions: ['system:user:edit'],
    children: [
      {
        path: 'role/:userId(\\d+)',
        component: () => import('@/views/system/access/user/authRole.vue'),
        name: 'AuthRole',
        meta: { title: '分配角色', activeMenu: '/system/user' }
      }
    ]
  },
  {
    path: '/system/role-auth',
    component: Layout,
    hidden: true,
    permissions: ['system:role:edit'],
    children: [
      {
        path: 'user/:roleId(\\d+)',
        component: () => import('@/views/system/access/role/authUser.vue'),
        name: 'AuthUser',
        meta: { title: '分配用户', activeMenu: '/system/role' }
      }
    ]
  },
  {
    path: '/system/dict-data',
    component: Layout,
    hidden: true,
    permissions: ['system:dict:list'],
    children: [
      {
        path: 'index/:dictId(\\d+)',
        component: () => import('@/views/system/dict/data.vue'),
        name: 'Data',
        meta: { title: '字典数据', activeMenu: '/system/dict' }
      }
    ]
  },
  {
    path: '/monitor/job-log',
    component: Layout,
    hidden: true,
    permissions: ['monitor:job:list'],
    children: [
      {
        path: 'index/:jobId(\\d+)',
        component: () => import('@/views/quartz/job/log.vue'),
        name: 'JobLog',
        meta: { title: '调度日志', activeMenu: '/monitor/job' }
      }
    ]
  },
  {
    // 编码规则设计器：后端菜单未下发设计器页面，这里注册隐藏路由供列表跳转
    path: '/system/number-rule-designer',
    component: Layout,
    hidden: true,
    permissions: ['system:number:list'],
    children: [
      {
        path: '',
        component: () => import('@/views/system/number/rule/designer.vue'),
        name: 'NumberRuleDesigner',
        meta: { title: '编码规则设计器', activeMenu: '/system/number-rule', noCache: true }
      }
    ]
  },
  {
    path: '/purchase/order-edit',
    component: Layout,
    hidden: true,
    permissions: ['purchase:order:add', 'purchase:order:edit'],
    children: [
      {
        path: ':id?',
        component: () => import('@/views/erp/purchase/order/edit.vue'),
        name: 'PurchaseOrderEdit',
        meta: { title: '采购订单编辑', activeMenu: '/purchase/order', noCache: true }
      }
    ]
  },
  {
    // 凭证编辑页（后端菜单仅下发列表页，编辑页在此注册供列表跳转）
    path: '/fms/voucher-edit',
    component: Layout,
    hidden: true,
    permissions: ['fms:voucher:add', 'fms:voucher:edit'],
    children: [
      {
        path: ':id?',
        component: () => import('@/views/fms/gl/voucher/edit.vue'),
        name: 'FmsVoucherEdit',
        meta: { title: '会计凭证编辑', activeMenu: '/fms/voucher', noCache: true }
      }
    ]
  },
  {
    // 员工聚合详情（后端菜单仅下发列表页，详情页在此注册隐藏路由供列表跳转）
    path: '/hrm/employee-detail',
    component: Layout,
    hidden: true,
    permissions: ['hrm:employee:list'],
    children: [
      {
        path: '',
        component: () => import('@/views/hrm/person/employee/detail.vue'),
        name: 'HrmEmployeeDetail',
        meta: { title: '员工详情', activeMenu: '/hrm/employee', noCache: true }
      }
    ]
  }
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: constantRoutes,
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) {
      return savedPosition
    }
    return { top: 0 }
  },
})

export default router
