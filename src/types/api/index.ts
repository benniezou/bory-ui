/**
 * API 类型统一导出
 */
export * from "./common";

// 登录模块
export * from "./login";
export * from "./menu";

// System 模块
export * from "./system/user";
export * from "./system/role";
export * from "./system/menu";
export * from "./system/dept";
export * from "./system/post";
export * from "./system/dict";
export * from "./system/config";
export * from "./system/notice";
export * from "./system/coderule";
export * from "./system/number";

// monitor 模块
export * from "./monitor/cache";
export * from "./monitor/job";
export * from "./monitor/jobLog";
export * from "./monitor/logininfor";
export * from "./monitor/operlog";
export * from "./monitor/online";

// inv 模块（仓库管理）
export * from "./inv/dashboard";
export * from "./inv/stock";
export * from "./inv/receipt";

// dispatch 模块
export * from "./dispatch/corp";
export * from "./dispatch/dashboard";
export * from "./dispatch/definition";
export * from "./dispatch/info";
export * from "./dispatch/param";
export * from "./dispatch/runlog";
export * from "./dispatch/setting";
export * from "./dispatch/source";
export * from "./dispatch/standard";
// exchangeRate 模块（汇率管理）
export * from "./exchangeRate";
