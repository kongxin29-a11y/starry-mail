# StarryMail 架构与开发规范

## 1. 目录与分层约定

- `packages/shared/src/`：前后端共享类型、解析器与常量（`web` 与 `worker` 均单向依赖 `shared`）。
- `apps/worker/src/`：Cloudflare Worker 后端，按路由、服务、数据访问与集成划分。
- `apps/web/src/`：React 19 + Vite 前端工作台。

## 2. 路由与安全铁律

1. **Catch-All 永远在最后**：`app.all('*', ...)` 必须注册在所有 `/api/*` 路由之后。
2. **禁止跳过权限与校验**：所有公开接口必须接入限流（`enforceRateLimit`），敏感操作必须记录审计日志（`recordAuditLog`）。
3. **D1 批量分片**：任何 `IN (...)` 查询必须使用 `chunk(ids, 80)` 分片，避免超过 D1 单语句 100 绑定参数上限。
4. **数据库迁移**：新增表或列时必须同步更新 `migrations/0001_init.sql` 与 `apps/worker/src/db/schema.ts`（`ensureSchema` 中的幂等 `CREATE TABLE IF NOT EXISTS` / `PRAGMA table_info` 检查）。
