/** 模块类型声明 */
declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent<{}, {}, any>
  export default component
}

/** Vite 环境变量类型 */
interface ImportMetaEnv {
  readonly VITE_APP_TITLE: string
  readonly VITE_APP_BASE_API: string
  readonly VITE_APP_ENV: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

// element-plus（实验：移除裸声明，走真实类型）

// vue
// 说明：本文件是全局脚本（无顶层 import/export），此处的 declare module 'vue' 会被 TypeScript
// 当作「完整模块声明」而非「模块增强」，从而覆盖 vue 的真实导出。因此必须在此显式补齐
// 项目中被 import 的成员，否则 import { ref } from 'vue' 会报 TS2305 (has no exported member)。
// 之所以不改成真正的模块增强：项目开启 strict，且存在 200+ 处 proxy.xxx 直接访问，
// 恢复 ComponentInternalInstance.proxy 的真实类型（ComponentPublicInstance | null）
// 会引发大面积 TS2339 / TS18047，故保留 proxy: any 并在此做完整 shim。
declare module 'vue' {
  interface ComponentInternalInstance { proxy: any }

  // 组合式 API
  export function ref<T = any>(value?: T): any
  export function shallowRef<T = any>(value?: T): any
  export function reactive<T = any>(target: T): any
  export function shallowReactive<T = any>(target: T): any
  export function readonly<T = any>(target: T): any
  export function computed<T = any, U = any, V = any>(...args: any[]): any
  export function watch<T = any, U = any, V = any>(...args: any[]): any
  export function watchEffect<T = any, U = any, V = any>(...args: any[]): any
  export function nextTick<T = any, U = any, V = any>(...args: any[]): any
  export function toRef<T = any, U = any, V = any>(...args: any[]): any
  export function toRefs<T = any, U = any, V = any>(...args: any[]): any
  export function toRaw<T = any, U = any, V = any>(...args: any[]): any
  export function markRaw<T = any, U = any, V = any>(...args: any[]): any
  export function isRef<T = any, U = any, V = any>(...args: any[]): any
  export function isReactive<T = any, U = any, V = any>(...args: any[]): any
  export function unref<T = any, U = any, V = any>(...args: any[]): any
  export function h<T = any, U = any, V = any>(...args: any[]): any
  export function provide<T = any, U = any, V = any>(...args: any[]): any
  export function inject<T = any, U = any, V = any>(...args: any[]): any
  export function onMounted<T = any, U = any, V = any>(...args: any[]): any
  export function onUnmounted<T = any, U = any, V = any>(...args: any[]): any
  export function onBeforeMount<T = any, U = any, V = any>(...args: any[]): any
  export function onBeforeUnmount<T = any, U = any, V = any>(...args: any[]): any
  export function onActivated<T = any, U = any, V = any>(...args: any[]): any
  export function onDeactivated<T = any, U = any, V = any>(...args: any[]): any
  export function onUpdated<T = any, U = any, V = any>(...args: any[]): any
  export function onErrorCaptured<T = any, U = any, V = any>(...args: any[]): any

  // 组件与应用实例
  // 注意：不要在此声明 defineComponent / defineAsyncComponent。
  // 声明为 any 会让 vue-tsc 无法从 defineComponent({...}) 推断组件实例类型，
  // 导致 <script> 写法的组件模板访问 setup 返回值时报 TS2339（如 SvgIcon）。
  // 保持未声明（auto-import 下为 any 行为）才是现有代码的兼容基线。
  export function getCurrentInstance<T = any, U = any, V = any>(...args: any[]): any
  export function useSlots<T = any, U = any, V = any>(...args: any[]): any
  export function useAttrs<T = any, U = any, V = any>(...args: any[]): any
  export function useTemplateRef<T = any, U = any, V = any>(...args: any[]): any
  export function createApp<T = any, U = any, V = any>(...args: any[]): any
  export function createRenderer<T = any, U = any, V = any>(...args: any[]): any
  export const version: string

  // 常用类型
  export type App = any
  export type DefineComponent<P = any, B = any, D = any, C = any, M = any, E = any, S = any, K = any, O = any> = any
  export type Ref<T = any> = any
  export type ComputedRef<T = any> = any
  export type WritableComputedRef<T = any> = any
  export type ComponentPublicInstance = any
  export type PropType<T = any> = any
  export type ObjectDirective<HostElement = any, Value = any> = any
  export type DirectiveBinding<V = any> = any
}

// nprogress
declare module 'nprogress' {
  export interface NProgressOptions {
    minimum?: number
    template?: string
    easing?: string
    speed?: number
    trickle?: boolean
    trickleSpeed?: number
    showSpinner?: boolean
    parent?: string
    barSelector?: string
  }

  export interface NProgress {
    start(): NProgress
    set(n: number): NProgress
    inc(amount?: number): NProgress
    done(force?: boolean): NProgress
    remove(): void
    configure(options: NProgressOptions): NProgress
    status: number | null
  }

  const nprogress: NProgress
  export default nprogress
}

// js-cookie
declare module 'js-cookie' {
  export default Cookies
}

// file-saver
declare module 'file-saver' {
  export function saveAs(data: Blob | string, filename?: string, options?: any): void
  export function saveAs(data: Blob | string, filename?: string, disableAutoBOM?: boolean): void
  export default saveAs
}

// jsencrypt
declare module 'jsencrypt/bin/jsencrypt.min' {
  import JSEncrypt from 'jsencrypt'
  export default JSEncrypt
}

// axios
declare module 'axios'

// vue-quill
declare module '@vueup/vue-quill'

// sortablejs
declare module 'sortablejs' {
  export interface SortableEvent {
    oldIndex: number;
    newIndex: number;
  }
  
  export interface SortableOptions {
    ghostClass?: string;
    onEnd?: (evt: SortableEvent) => void;
  }
  
  export default class Sortable {
    static create(el: HTMLElement, options: SortableOptions): Sortable;
  }
}

// fuse
declare module 'fuse.js' {
  export interface FuseOptions<T> {
    keys: string[];
    threshold?: number;
    includeScore?: boolean;
    includeMatches?: boolean;
    minMatchCharLength?: number;
    shouldSort?: boolean;
    // 添加其他你需要的选项
  }
  
  export default class Fuse<T> {
    constructor(list: T[], options?: FuseOptions<T>)
    search(pattern: string): T[]
  }
}

// vuedraggable
declare module 'vuedraggable/dist/vuedraggable.common' {
  import { DefineComponent } from 'vue'
  const draggable: DefineComponent
  export default draggable
}

// vue-cropper
declare module 'vue-cropper' {
  import { DefineComponent } from 'vue'
  const VueCropper: DefineComponent
  export { VueCropper }
}

// splitpanes
declare module 'splitpanes' {
  import { DefineComponent } from 'vue'
  
  export const Splitpanes: DefineComponent
  export const Pane: DefineComponent
}
