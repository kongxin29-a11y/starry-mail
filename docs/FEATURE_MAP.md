# StarryMail 全项目文件归类与定位表

以后任何功能出现问题或需要修改，直接按下方功能模块定位对应的前后端文件，无需全局搜索。

---

## 1. 认证、安全与找回密码
- **前端界面**：[AuthView.tsx](file:///D:/StarryMail/apps/web/src/components/AuthView.tsx)（登录、注册、恢复码弹窗、4 行找回密码、TOTP 2FA 输入）
- **前端 API**：[api.ts](file:///D:/StarryMail/apps/web/src/lib/api.ts)（`login`, `register`, `forgotPassword`, `resetPassword`, `totpSetup`, `totpEnable`, `totpDisable`, `generateRecoveryCode`）
- **后端路由**：[api.ts](file:///D:/StarryMail/apps/worker/src/routes/api.ts)（`/api/auth/*`, `/api/me/totp/*`, `/api/me/recovery-code`）
- **后端服务**：[auth.ts](file:///D:/StarryMail/apps/worker/src/services/auth.ts)、[totp.ts](file:///D:/StarryMail/apps/worker/src/lib/totp.ts)、[turnstile.ts](file:///D:/StarryMail/apps/worker/src/services/turnstile.ts)
- **数据表**：`users`、`password_reset_tokens`

## 2. 邮箱别名与身份池
- **前端界面**：[IdentityShelfPod.tsx](file:///D:/StarryMail/apps/web/src/components/IdentityShelfPod.tsx)（造号、标签/颜色、置顶、暂停收信、批量删除）
- **后端路由**：[api.ts](file:///D:/StarryMail/apps/worker/src/routes/api.ts)（`/api/aliases/*`）
- **后端服务**：[alias.ts](file:///D:/StarryMail/apps/worker/src/services/alias.ts)（含 `purgeExpiredAliases`）
- **数据表**：`aliases`

## 3. 邮件收信、列表、验证码库与精读导出
- **前端界面**：
  - 列表与工具栏：[StagePod.tsx](file:///D:/StarryMail/apps/web/src/components/StagePod.tsx)
  - 验证码库：[OtpVaultView.tsx](file:///D:/StarryMail/apps/web/src/components/OtpVaultView.tsx)
  - 精读弹窗 / 附件预览 / 导出 PDF·Word·EML：[ReadingModalSheet.tsx](file:///D:/StarryMail/apps/web/src/components/ReadingModalSheet.tsx)、[ShadowHtml.tsx](file:///D:/StarryMail/apps/web/src/components/ShadowHtml.tsx)、[sanitize.ts](file:///D:/StarryMail/apps/web/src/lib/sanitize.ts)
- **后端入口与服务**：
  - 入站解析与定时任务：[index.ts](file:///D:/StarryMail/apps/worker/src/index.ts)、[parser.ts](file:///D:/StarryMail/packages/shared/src/parser.ts)
  - 邮件读写 / 回收站 / 导出：[message.ts](file:///D:/StarryMail/apps/worker/src/services/message.ts)
  - 附件存储（R2 + D1）：[attachments.ts](file:///D:/StarryMail/apps/worker/src/services/attachments.ts)
  - 双语翻译：[translate.ts](file:///D:/StarryMail/apps/worker/src/services/translate.ts)
- **数据表**：`emails`、`email_attachments`、`email_events`

## 4. 撰写与发信（Brevo）
- **前端界面**：[ComposerModal.tsx](file:///D:/StarryMail/apps/web/src/components/ComposerModal.tsx)、[RichFormatToolbar.tsx](file:///D:/StarryMail/apps/web/src/components/RichFormatToolbar.tsx)、[compose-helpers.ts](file:///D:/StarryMail/apps/web/src/lib/compose-helpers.ts)
- **后端服务**：[send.ts](file:///D:/StarryMail/apps/worker/src/services/send.ts)、[brevo.ts](file:///D:/StarryMail/apps/worker/src/lib/brevo.ts)、[webhook.ts](file:///D:/StarryMail/apps/worker/src/services/webhook.ts)

## 5. 个人设置与管理后台（分析 / 用户 / 权限 / 密钥 / 系统 / 自检 / 审计）
- **前端界面**：
  - 主工作区：[SettingsWorkspace.tsx](file:///D:/StarryMail/apps/web/src/components/SettingsWorkspace.tsx)
  - 部署自检与 DNS 诊断：[SetupCheckPanel.tsx](file:///D:/StarryMail/apps/web/src/components/SetupCheckPanel.tsx)
  - 审计日志：[AuditLogsPanel.tsx](file:///D:/StarryMail/apps/web/src/components/AuditLogsPanel.tsx)
  - 全部邮件目录：[AdminMailDirectoryPod.tsx](file:///D:/StarryMail/apps/web/src/components/AdminMailDirectoryPod.tsx)
  - 规则与模板：[MailToolsPanel.tsx](file:///D:/StarryMail/apps/web/src/components/MailToolsPanel.tsx)
- **后端服务**：[admin.ts](file:///D:/StarryMail/apps/worker/src/services/admin.ts)、[rbac.ts](file:///D:/StarryMail/apps/worker/src/services/rbac.ts)、[extras.ts](file:///D:/StarryMail/apps/worker/src/services/extras.ts)、[settings-repo.ts](file:///D:/StarryMail/apps/worker/src/services/settings-repo.ts)
- **数据表**：`role_groups`、`invite_codes`、`invite_usages`、`system_settings`、`audit_logs`、`mail_rules`、`reply_templates`

## 6. 基础设施、实时推送、多语言与测试
- **前端壳与导航**：[App.tsx](file:///D:/StarryMail/apps/web/src/App.tsx)、[NavigationPod.tsx](file:///D:/StarryMail/apps/web/src/components/NavigationPod.tsx)、[CommandPalette.tsx](file:///D:/StarryMail/apps/web/src/components/CommandPalette.tsx)
- **8 国语言词典**：[i18n.tsx](file:///D:/StarryMail/apps/web/src/lib/i18n.tsx)、[i18n-extra.ts](file:///D:/StarryMail/apps/web/src/lib/i18n-extra.ts)、[i18n-extra-admin.ts](file:///D:/StarryMail/apps/web/src/lib/i18n-extra-admin.ts)
- **实时 WebSocket**：[realtime.ts](file:///D:/StarryMail/apps/worker/src/lib/realtime.ts)、[realtime-hub.ts](file:///D:/StarryMail/apps/worker/src/lib/realtime-hub.ts)
- **数据库初始化与测试**：[schema.ts](file:///D:/StarryMail/apps/worker/src/db/schema.ts)、[seed.ts](file:///D:/StarryMail/apps/worker/src/db/seed.ts)、[worker.test.ts](file:///D:/StarryMail/apps/worker/test/worker.test.ts)、[parser.test.ts](file:///D:/StarryMail/apps/worker/test/parser.test.ts)
