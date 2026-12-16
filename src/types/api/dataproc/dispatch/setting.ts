/** 配置中心 · 调度配置项（sys_config 的 di.* 键，键名由后端白名单固定，不随目录改名） */
export interface DispatchSettingConfig {
  /** 是否启用缓存 */
  'di.cache.enabled'?: string;
  /** 缓存TTL(秒) */
  'di.cache.ttl'?: string;
  /** 同步并发线程数 */
  'di.sync.threads'?: string;
  /** 连接池协调提示 */
  hint?: string;
}
