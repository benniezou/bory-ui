/**
 * 表格行守卫工具
 *
 * 背景：Element Plus 的 el-table-column 会在 `.hidden-columns` 隐藏容器里，
 * 以 `row = {}`、`column = {}`、`$index = -1` 对单元格插槽做一次预渲染
 * （见 element-plus/es/components/table/src/table-column 的 TableColumnRenderer）。
 * 该预渲染只保留“组件类” vnode，因此插槽里若放了 el-switch 等有副作用的组件，
 * 会在页面加载时被误触发：el-switch 校验 modelValue 失败会立即 emit change，
 * 进而弹出「确认要"停用"undefined"用户吗?」这类幽灵确认框。
 *
 * DataTable 组件内部已统一处理，业务页无需关心；本函数用于尚未迁移到 DataTable
 * 的原生 el-table，在列插槽里挂载交互组件时包裹一层：
 *
 * ```vue
 * <el-table-column label="状态">
 *   <template #default="scope">
 *     <el-switch
 *       v-if="isRealRow(scope.$index)"
 *       v-model="scope.row.status"
 *       @change="handleStatusChange(scope.row)"
 *     />
 *   </template>
 * </el-table-column>
 * ```
 *
 * 注意：el-table-column 的 `#header` 插槽走 renderHeader，不经过隐藏预渲染，
 * 无需守卫；`type="expand"` 列会复用 default 插槽渲染展开内容，同样需要守卫。
 * 排查幽灵回调时，优先检查页面的 `.hidden-columns` 容器里是否挂载了交互组件。
 */
export function isRealRow($index: number | null | undefined): boolean {
  // 真实数据行的索引从 0 开始；隐藏预渲染固定传 -1
  return typeof $index === 'number' && $index >= 0
}