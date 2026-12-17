<template>
   <div class="app-container">
      <el-form :model="queryParams" ref="queryRef" :inline="true" v-show="showSearch">
         <el-form-item label="菜单名称" prop="menuName">
            <el-input
               v-model="queryParams.menuName"
               placeholder="请输入菜单名称"
               clearable
               style="width: 200px"
               @keyup.enter="handleQuery"
            />
         </el-form-item>
         <el-form-item label="状态" prop="status">
            <el-select v-model="queryParams.status" placeholder="菜单状态" clearable style="width: 200px">
               <el-option
                  v-for="dict in sys_normal_disable"
                  :key="dict.value"
                  :label="dict.label"
                  :value="dict.value"
               />
            </el-select>
         </el-form-item>
         <el-form-item>
            <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
            <el-button icon="Refresh" @click="resetQuery">重置</el-button>
         </el-form-item>
      </el-form>

      <el-row :gutter="10" class="mb8">
         <el-col :span="1.5">
            <el-button
               type="primary"
               plain
               icon="Plus"
               @click="handleAdd"
               v-hasPermi="['system:menu:add']"
            >新增</el-button>
         </el-col>
         <el-col :span="1.5">
            <el-button
               type="warning"
               plain
               icon="Check"
               @click="handleSaveSort"
               v-hasPermi="['system:menu:edit']"
            >保存排序</el-button>
         </el-col>
         <el-col :span="1.5">
            <el-button 
               type="info"
               plain
               icon="Sort"
               @click="toggleExpandAll"
            >展开/折叠</el-button>
         </el-col>
         <right-toolbar v-model:showSearch="showSearch" @queryTable="getList"></right-toolbar>
      </el-row>

      <!-- visibleRows 已是扁平可见行，tree-props 指向不存在字段避免 el-table 再按 children 递归渲染 -->
      <el-table
         v-loading="loading"
         :data="visibleRows"
         row-key="menuId"
         :tree-props="{ children: '__treeChildren', hasChildren: '__treeHasChildren' }"
      >
         <el-table-column prop="menuName" label="菜单名称" :show-overflow-tooltip="true" width="220">
            <template #default="scope">
               <span class="menu-name-cell" :style="{ paddingLeft: (scope.row.__level || 0) * 16 + 'px' }">
                  <button
                     v-if="scope.row.__hasChildren"
                     type="button"
                     class="expand-toggle"
                     :aria-label="isExpanded(scope.row) ? '折叠' : '展开'"
                     @click.stop="toggleExpand(scope.row)"
                  >
                     <span class="expand-arrow" :class="{ 'is-expanded': isExpanded(scope.row) }"></span>
                  </button>
                  <span v-else class="expand-placeholder"></span>
                  <svg class="svg-icon menu-icon" aria-hidden="true">
                     <use :xlink:href="'#icon-' + scope.row.icon" />
                  </svg>
                  <span class="ml5 menu-name-text">{{ scope.row.menuName }}</span>
               </span>
            </template>
         </el-table-column>
         <el-table-column prop="menuName" label="类型" :show-overflow-tooltip="true" width="100">
            <template #default="scope">
               <span class="menu-type-tag" :class="menuTypeClass(scope.row)">{{ menuTypeLabel(scope.row) }}</span>
            </template>
         </el-table-column>
         <el-table-column prop="orderNum" label="排序" width="200">
            <template #default="scope">
               <el-input-number
                  v-if="editingOrderMenuId === scope.row.menuId"
                  ref="orderInputRef"
                  v-model="scope.row.orderNum"
                  controls-position="right"
                  :min="0"
                  style="width: 88px"
                  @blur="finishEditOrder"
                  @keyup.enter="finishEditOrder"
               />
               <span v-else class="order-num-text" title="点击修改排序" @click="startEditOrder(scope.row)">{{ scope.row.orderNum }}</span>
            </template>
         </el-table-column>
         <el-table-column prop="perms" label="权限标识" :show-overflow-tooltip="true" />
         <el-table-column prop="component" label="组件路径" :show-overflow-tooltip="true" />
         <el-table-column prop="status" label="状态" width="80">
            <template #default="scope">
               <span class="menu-status-tag" :class="scope.row.status === '0' ? 'is-normal' : 'is-disabled'">{{ statusLabel(scope.row.status) }}</span>
            </template>
         </el-table-column>
         <el-table-column label="操作" align="center" width="210" class-name="small-padding fixed-width">
            <template #default="scope">
               <button type="button" class="row-action" @click="handleUpdate(scope.row)" v-hasPermi="['system:menu:edit']">修改</button>
               <button type="button" class="row-action" @click="handleAdd(scope.row)" v-hasPermi="['system:menu:add']">新增</button>
               <button type="button" class="row-action" @click="handleDelete(scope.row)" v-hasPermi="['system:menu:remove']">删除</button>
            </template>
         </el-table-column>
      </el-table>

      <!-- 添加或修改菜单对话框 -->
      <el-dialog :title="title" v-model="open" width="680px" append-to-body>
         <el-form ref="menuRef" :model="form" :rules="rules" label-width="100px">
            <el-row>
               <el-col :span="24">
                  <el-form-item label="上级菜单">
                     <el-tree-select
                        v-model="form.parentId"
                        :data="menuOptions"
                        :props="{ value: 'menuId', label: 'menuName', children: 'children' }"
                        value-key="menuId"
                        placeholder="选择上级菜单"
                        check-strictly
                     />
                  </el-form-item>
               </el-col>
               <el-col :span="24">
                  <el-form-item label="菜单类型" prop="menuType">
                     <el-radio-group v-model="form.menuType">
                        <el-radio value="M">目录</el-radio>
                        <el-radio value="C">菜单</el-radio>
                        <el-radio value="F">按钮</el-radio>
                     </el-radio-group>
                  </el-form-item>
               </el-col>
               <el-col :span="12" v-if="form.menuType != 'F'">
                  <el-form-item label="菜单图标" prop="icon">
                     <el-popover
                        placement="bottom-start"
                        :width="540"
                        trigger="click"
                     >
                        <template #reference>
                           <el-input v-model="form.icon" placeholder="点击选择图标" @blur="showSelectIcon" readonly>
                              <template #prefix>
                                 <svg-icon
                                    v-if="form.icon"
                                    :icon-class="form.icon"
                                    class="el-input__icon"
                                    style="height: 32px;width: 16px;"
                                 />
                                 <el-icon v-else style="height: 32px;width: 16px;"><search /></el-icon>
                              </template>
                           </el-input>
                        </template>
                        <icon-select ref="iconSelectRef" @selected="selected" :active-icon="form.icon" />
                     </el-popover>
                  </el-form-item>
               </el-col>
               <el-col :span="12">
                  <el-form-item label="显示排序" prop="orderNum">
                     <el-input-number v-model="form.orderNum" controls-position="right" :min="0" />
                  </el-form-item>
               </el-col>
               <el-col :span="12">
                  <el-form-item label="菜单名称" prop="menuName">
                     <el-input v-model="form.menuName" placeholder="请输入菜单名称" />
                  </el-form-item>
               </el-col>
               <el-col :span="12" v-if="form.menuType == 'C'">
                  <el-form-item prop="routeName">
                     <template #label>
                        <span>
                           <el-tooltip content="默认不填则和路由地址相同：如地址为：`user`，则名称为`User`（注意：因为router会删除名称相同路由，为避免名字的冲突，特殊情况下请自定义，保证唯一性）" placement="top">
                              <el-icon><question-filled /></el-icon>
                           </el-tooltip>
                           路由名称
                        </span>
                     </template>
                     <el-input v-model="form.routeName" placeholder="请输入路由名称" />
                  </el-form-item>
               </el-col>
               <el-col :span="12" v-if="form.menuType != 'F'">
                  <el-form-item>
                     <template #label>
                        <span>
                           <el-tooltip content="选择是外链则路由地址需要以`http(s)://`开头" placement="top">
                              <el-icon><question-filled /></el-icon>
                           </el-tooltip>是否外链
                        </span>
                     </template>
                     <el-radio-group v-model="form.isFrame">
                        <el-radio value="0">是</el-radio>
                        <el-radio value="1">否</el-radio>
                     </el-radio-group>
                  </el-form-item>
               </el-col>
               <el-col :span="12" v-if="form.menuType != 'F'">
                  <el-form-item prop="path">
                     <template #label>
                        <span>
                           <el-tooltip content="访问的路由地址，如：`user`，如外网地址需内链访问则以`http(s)://`开头" placement="top">
                              <el-icon><question-filled /></el-icon>
                           </el-tooltip>
                           路由地址
                        </span>
                     </template>
                     <el-input v-model="form.path" placeholder="请输入路由地址" />
                  </el-form-item>
               </el-col>
               <el-col :span="12" v-if="form.menuType == 'C'">
                  <el-form-item prop="component">
                     <template #label>
                        <span>
                           <el-tooltip content="访问的组件路径，如：`system/user/index`，默认在`views`目录下" placement="top">
                              <el-icon><question-filled /></el-icon>
                           </el-tooltip>
                           组件路径
                        </span>
                     </template>
                     <el-input v-model="form.component" placeholder="请输入组件路径" />
                  </el-form-item>
               </el-col>
               <el-col :span="12" v-if="form.menuType != 'M'">
                  <el-form-item>
                     <el-input v-model="form.perms" placeholder="请输入权限标识" maxlength="100" />
                     <template #label>
                        <span>
                           <el-tooltip content="控制器中定义的权限字符，如：@PreAuthorize(`@ss.hasPermi('system:user:list')`)" placement="top">
                              <el-icon><question-filled /></el-icon>
                           </el-tooltip>
                           权限字符
                        </span>
                     </template>
                  </el-form-item>
               </el-col>
               <el-col :span="12" v-if="form.menuType == 'C'">
                  <el-form-item>
                     <el-input v-model="form.query" placeholder="请输入路由参数" maxlength="255" />
                     <template #label>
                        <span>
                           <el-tooltip content='访问路由的默认传递参数，如：`{"id": 1, "name": "ry"}`' placement="top">
                              <el-icon><question-filled /></el-icon>
                           </el-tooltip>
                           路由参数
                        </span>
                     </template>
                  </el-form-item>
               </el-col>
               <el-col :span="12" v-if="form.menuType == 'C'">
                  <el-form-item>
                     <template #label>
                        <span>
                           <el-tooltip content="选择是则会被`keep-alive`缓存，需要匹配组件的`name`和地址保持一致" placement="top">
                              <el-icon><question-filled /></el-icon>
                           </el-tooltip>
                           是否缓存
                        </span>
                     </template>
                     <el-radio-group v-model="form.isCache">
                        <el-radio value="0">缓存</el-radio>
                        <el-radio value="1">不缓存</el-radio>
                     </el-radio-group>
                  </el-form-item>
               </el-col>
               <el-col :span="12" v-if="form.menuType != 'F'">
                  <el-form-item>
                     <template #label>
                        <span>
                           <el-tooltip content="选择隐藏则路由将不会出现在侧边栏，但仍然可以访问" placement="top">
                              <el-icon><question-filled /></el-icon>
                           </el-tooltip>
                           显示状态
                        </span>
                     </template>
                     <el-radio-group v-model="form.visible">
                        <el-radio
                           v-for="dict in sys_show_hide"
                           :key="dict.value"
                           :value="dict.value"
                        >{{ dict.label }}</el-radio>
                     </el-radio-group>
                  </el-form-item>
               </el-col>
               <el-col :span="12">
                  <el-form-item>
                     <template #label>
                        <span>
                           <el-tooltip content="选择停用则路由将不会出现在侧边栏，也不能被访问" placement="top">
                              <el-icon><question-filled /></el-icon>
                           </el-tooltip>
                           菜单状态
                        </span>
                     </template>
                     <el-radio-group v-model="form.status">
                        <el-radio
                           v-for="dict in sys_normal_disable"
                           :key="dict.value"
                           :value="dict.value"
                        >{{ dict.label }}</el-radio>
                     </el-radio-group>
                  </el-form-item>
               </el-col>
            </el-row>
         </el-form>
         <template #footer>
            <div class="dialog-footer">
               <el-button type="primary" @click="submitForm">确 定</el-button>
               <el-button @click="cancel">取 消</el-button>
            </div>
         </template>
      </el-dialog>
   </div>
</template>

<script setup lang="ts" name="Menu">
import { addMenu, delMenu, getMenu, listMenu, updateMenu, updateMenuSort, } from "@/api/system/access/menu"
import SvgIcon from "@/components/SvgIcon/index.vue"
import IconSelect from "@/components/IconSelect/index.vue"
import type { Menu, MenuQueryParams } from '@/types/api/system/access/menu'

const { proxy } = getCurrentInstance()
const { sys_show_hide, sys_normal_disable } = useDict("sys_show_hide", "sys_normal_disable")

const menuList = ref<any[]>([])
const rootMenus = ref<any[]>([])
const childrenMap = ref<Map<number, any[]>>(new Map())
const open = ref<boolean>(false)
const loading = ref<boolean>(true)
const showSearch = ref<boolean>(true)
const title = ref<string>("")
const menuOptions = ref<any[]>([])
const isExpandAll = ref<boolean>(false)
const expandedKeys = ref<Set<number>>(new Set())
const editingOrderMenuId = ref<number | null>(null)
const orderInputRef = ref<any>(null)
const iconSelectRef = ref<any | null>(null)
const originalOrders = ref<Record<number, number>>({})

const data = reactive({
  form: {} as Menu,
  queryParams: {
    menuName: undefined,
    visible: undefined
  } as MenuQueryParams,
  rules: {
    menuName: [{ required: true, message: "菜单名称不能为空", trigger: "blur" }],
    orderNum: [{ required: true, message: "菜单顺序不能为空", trigger: "blur" }],
    path: [{ required: true, message: "路由地址不能为空", trigger: "blur" }]
  },
})

const { queryParams, form, rules } = toRefs(data)

/** 构建扁平节点索引，避免表格深度监听嵌套 children 遍历整棵树 */
function buildMenuIndex(rows: any[]) {
  const idSet = new Set<number>()
  rows.forEach(row => {
    delete row.children
    idSet.add(row.menuId)
  })
  const childMap = new Map<number, any[]>()
  const roots: any[] = []
  rows.forEach(row => {
    if (idSet.has(row.parentId)) {
      const children = childMap.get(row.parentId)
      if (children) {
        children.push(row)
      } else {
        childMap.set(row.parentId, [row])
      }
    } else {
      roots.push(row)
    }
  })
  const annotate = (list: any[], level: number) => {
    list.forEach(row => {
      row.__level = level
      row.__hasChildren = childMap.has(row.menuId)
      if (row.__hasChildren) {
        annotate(childMap.get(row.menuId) || [], level + 1)
      }
    })
  }
  annotate(roots, 0)
  rootMenus.value = roots
  childrenMap.value = childMap
}

/** 收集所有可展开节点ID */
function collectExpandableIds(rows: any[]): number[] {
  return rows.filter(row => row.__hasChildren).map(row => row.menuId)
}

/** 仅收集已展开分支的可见行 */
function collectVisibleRows(nodes: any[], rows: any[] = []): any[] {
  nodes.forEach(node => {
    rows.push(node)
    if (node.__hasChildren && expandedKeys.value.has(node.menuId)) {
      const children = childrenMap.value.get(node.menuId)
      if (children) {
        collectVisibleRows(children, rows)
      }
    }
  })
  return rows
}

const visibleRows = computed(() => collectVisibleRows(rootMenus.value))

function isExpanded(row: any): boolean {
  return expandedKeys.value.has(row.menuId)
}

/** 菜单类型文案与样式 */
function menuTypeLabel(row: any): string {
  if (row.isFrame === '0' && (row.menuType === 'M' || row.menuType === 'C')) {
    return '外链'
  }
  if (row.menuType === 'M') return '目录'
  if (row.menuType === 'C') return '菜单'
  if (row.menuType === 'F') return '按钮'
  return ''
}

function menuTypeClass(row: any): string {
  if (row.isFrame === '0' && (row.menuType === 'M' || row.menuType === 'C')) return 'is-danger'
  if (row.menuType === 'M') return 'is-primary'
  if (row.menuType === 'C') return 'is-success'
  if (row.menuType === 'F') return 'is-warning'
  return ''
}

/** 状态字典文案 */
function statusLabel(value: any): string {
  const options = sys_normal_disable.value || []
  const item = options.find((dict: any) => String(dict.value) === String(value))
  return item?.label ?? value
}

/** 展开/折叠指定节点 */
function toggleExpand(row: any) {
  const next = new Set(expandedKeys.value)
  if (next.has(row.menuId)) {
    next.delete(row.menuId)
  } else {
    next.add(row.menuId)
  }
  expandedKeys.value = next
  isExpandAll.value = false
}

/** 查询菜单列表 */
function getList() {
  loading.value = true
  editingOrderMenuId.value = null
  listMenu(queryParams.value).then(response => {
    menuList.value = response.data || []
    const rows = menuList.value
    buildMenuIndex(rows)
    const expandableIdSet = new Set(collectExpandableIds(rows))
    if (isExpandAll.value) {
      expandedKeys.value = new Set(expandableIdSet)
    } else {
      const nextExpanded = new Set<number>()
      expandedKeys.value.forEach((id: number) => {
        if (expandableIdSet.has(id)) {
          nextExpanded.add(id)
        }
      })
      expandedKeys.value = nextExpanded
    }
    recordOriginalOrders(rows)
    loading.value = false
  })
}

/** 查询菜单下拉树结构 */
function getTreeselect() {
  menuOptions.value = []
  listMenu().then(response => {
    const menu = { menuId: 0, menuName: "主类目", children: [] }
    menu.children = proxy.handleTree(response.data, "menuId")
    menuOptions.value.push(menu)
  })
}

/** 取消按钮 */
function cancel() {
  open.value = false
  reset()
}

/** 表单重置 */
function reset() {
  form.value = {
    menuId: undefined,
    parentId: 0,
    menuName: undefined,
    icon: undefined,
    menuType: "M",
    orderNum: undefined,
    isFrame: "1",
    isCache: "0",
    visible: "0",
    status: "0"
  }
  proxy.resetForm("menuRef")
}

/** 展示下拉图标 */
function showSelectIcon() {
  iconSelectRef.value?.reset()
}

/** 选择图标 */
function selected(name: string) {
  form.value.icon = name
}

/** 搜索按钮操作 */
function handleQuery() {
  getList()
}

/** 重置按钮操作 */
function resetQuery() {
  proxy.resetForm("queryRef")
  handleQuery()
}

/** 新增按钮操作 */
function handleAdd(row?: Menu) {
  reset()
  getTreeselect()
  if (row != null && row.menuId) {
    form.value.parentId = row.menuId
  } else {
    form.value.parentId = 0
  }
  open.value = true
  title.value = "添加菜单"
}

/** 展开/折叠操作 */
function toggleExpandAll() {
  const expandableIds = collectExpandableIds(menuList.value)
  const allExpanded = expandableIds.length > 0 && expandableIds.every(id => expandedKeys.value.has(id))
  if (allExpanded) {
    expandedKeys.value = new Set()
    isExpandAll.value = false
  } else {
    expandedKeys.value = new Set(expandableIds)
    isExpandAll.value = true
  }
}

/** 点击排序值进入行内编辑 */
function startEditOrder(row: any) {
  editingOrderMenuId.value = row.menuId
  nextTick(() => {
    orderInputRef.value?.focus?.()
  })
}

/** 结束排序行内编辑 */
function finishEditOrder() {
  editingOrderMenuId.value = null
}

/** 修改按钮操作 */
async function handleUpdate(row: Menu) {
  reset()
  await getTreeselect()
  getMenu(row.menuId!).then(response => {
    form.value = response.data!
    open.value = true
    title.value = "修改菜单"
  })
}

/** 提交按钮 */
function submitForm() {
  proxy.$refs["menuRef"].validate((valid: boolean) => {
    if (valid) {
      if (form.value.menuId != undefined) {
        updateMenu(form.value).then(() => {
          proxy.$modal.msgSuccess("修改成功")
          open.value = false
          getList()
        })
      } else {
        addMenu(form.value).then(() => {
          proxy.$modal.msgSuccess("新增成功")
          open.value = false
          getList()
        })
      }
    }
  })
}

/** 记录原始排序 */
function recordOriginalOrders(list: Menu[]) {
  list.forEach(item => {
    originalOrders.value[item.menuId!] = item.orderNum
  })
}

/** 保存排序 */
function handleSaveSort() {
  const changedMenuIds: number[] = []
  const changedOrderNums: number[] = []
  const collectChanged = (list: Menu[]) => {
    list.forEach(item => {
      if (String(originalOrders.value[item.menuId!]) !== String(item.orderNum)) {
        changedMenuIds.push(item.menuId!)
        changedOrderNums.push(item.orderNum!)
      }
    })
  }
  collectChanged(menuList.value)
  if (changedMenuIds.length === 0) {
   proxy.$modal.msgWarning("未检测到排序修改")
    return
  }
  updateMenuSort({ menuIds: changedMenuIds.join(","), orderNums: changedOrderNums.join(",") }).then(() => {
   proxy.$modal.msgSuccess("排序保存成功")
    recordOriginalOrders(menuList.value)
  })
}

/** 删除按钮操作 */
function handleDelete(row: Menu) {
  proxy.$modal.confirm('是否确认删除名称为"' + row.menuName + '"的数据项?').then(function() {
    return delMenu(row.menuId!)
  }).then(() => {
    getList()
    proxy.$modal.msgSuccess("删除成功")
  }).catch(() => {})
}

getList()
</script>

<style lang="scss" scoped>
.menu-name-cell {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  vertical-align: middle;
}

.menu-icon {
  flex: none;
}

.menu-name-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.expand-toggle {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  margin-right: 2px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--el-text-color-secondary);
  cursor: pointer;

  &:hover {
    color: var(--el-color-primary);
  }

  .expand-arrow {
    width: 6px;
    height: 6px;
    margin-right: 1px;
    border-right: 1.5px solid currentColor;
    border-bottom: 1.5px solid currentColor;
    transform: rotate(-45deg);
    transition: transform 0.15s ease;

    &.is-expanded {
      transform: rotate(45deg);
    }
  }
}

.expand-placeholder {
  display: inline-block;
  flex: none;
  width: 18px;
  margin-right: 2px;
}

.order-num-text {
  display: inline-block;
  min-width: 48px;
  padding: 2px 8px;
  border-radius: 4px;
  background: var(--el-fill-color-light);
  color: var(--el-color-primary);
  text-align: center;
  cursor: pointer;
  user-select: none;

  &:hover {
    background: var(--el-color-primary-light-9);
  }
}

.row-action {
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--el-color-primary);
  font-family: inherit;
  font-size: 12px;
  cursor: pointer;

  & + .row-action {
    margin-left: 12px;
  }

  &:hover {
    color: var(--el-color-primary-light-3);
  }
}

.menu-type-tag,
.menu-status-tag {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 7px;
  border: 1px solid transparent;
  border-radius: 4px;
  font-size: 12px;
  line-height: 1;
  white-space: nowrap;
}

.menu-type-tag {
  &.is-primary {
    color: var(--el-color-primary);
    background: var(--el-color-primary-light-9);
    border-color: var(--el-color-primary-light-8);
  }

  &.is-success {
    color: var(--el-color-success);
    background: var(--el-color-success-light-9);
    border-color: var(--el-color-success-light-8);
  }

  &.is-warning {
    color: var(--el-color-warning);
    background: var(--el-color-warning-light-9);
    border-color: var(--el-color-warning-light-8);
  }

  &.is-danger {
    color: var(--el-color-danger);
    background: var(--el-color-danger-light-9);
    border-color: var(--el-color-danger-light-8);
  }
}

.menu-status-tag {
  &.is-normal {
    color: var(--el-color-success);
    background: var(--el-color-success-light-9);
    border-color: var(--el-color-success-light-8);
  }

  &.is-disabled {
    color: var(--el-color-danger);
    background: var(--el-color-danger-light-9);
    border-color: var(--el-color-danger-light-8);
  }
}
</style>
