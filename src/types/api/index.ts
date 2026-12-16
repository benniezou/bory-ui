/**
 * API 类型统一导出
 */
export * from "./common";

// 登录模块
export * from "./login";
export * from "./menu";

// System 模块
export * from "./system/access/user";
export * from "./system/access/role";
export * from "./system/access/menu";
export * from "./system/org/dept";
export * from "./system/org/post";
export * from "./system/dict/dict";
export * from "./system/setting/config";
export * from "./system/setting/notice";
export * from "./system/setting/coderule";
export * from "./system/number/number";

// monitor 模块
export * from "./system/ops/cache";
export * from "./quartz/job";
export * from "./quartz/jobLog";
export * from "./system/audit/logininfor";
export * from "./system/audit/operlog";
export * from "./system/ops/online";

// inv 模块（仓库管理）
export * from "./erp/inv/stock/dashboard";
export * from "./erp/inv/stock/stock";
export * from "./erp/inv/operation/receipt";

// dispatch 模块
export * from "./dataproc/auth/corp";
export * from "./dataproc/dashboard/dashboard";
export * from "./dataproc/auth/definition";
export * from "./dataproc/auth/info";
export * from "./dataproc/auth/param";
export * from "./dataproc/dispatch/runlog";
export * from "./dataproc/dispatch/setting";
export * from "./dataproc/dispatch/source";
export * from "./dataproc/dispatch/standard";
// exchangeRate 模块（汇率管理）
export * from "./fms/exchangeRate";
