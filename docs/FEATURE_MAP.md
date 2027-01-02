# StarryMail 全项目文件归类与定位表

以后任何功能出现问题或需要修改，直接按下方功能模块定位对应的前后端文件，无需全局搜索。

---

## 1. 认证、安全与找回密码
- **前端界面**：[AuthView.tsx](../apps/web/src/components/AuthView.tsx)（登录、注册、恢复码弹窗、4 行找回密码、TOTP 2FA 输入）
- **前端 API**：[api.ts](../apps/web/src/lib/api.ts)（`login`, `register`, `forgotPassword`, `resetPassword`, `updateRecoveryEmail`, `totpSetup`, `totpEnable`, `totpCancel`, `totpDisable`, `generateRecoveryCode`, `logoutAllSessions`）
- **后端路由**：[auth.ts](../apps/worker/src/routes/auth.ts)、[me.ts](../apps/worker/src/routes/me.ts)（`/api/auth/*`, `/api/me/totp/*`, `/api/me/recovery-code`, `/api/me/recovery-email`, `/api/me/api-keys`）
- **后端服务**：[auth.ts](../apps/worker/src/services/auth.ts)、[totp.ts](../apps/worker/src/lib/totp.ts)、[turnstile.ts](../apps/worker/src/services/turnstile.ts)
- **数据表**：`users`、`password_reset_tokens`、`api_keys`

## 2. 邮箱别名与身份池
- **前端界面**：[IdentityShelfPod.tsx](../apps/web/src/components/IdentityShelfPod.tsx)（造号、标签/颜色、置顶、暂停收信、批量删除）
- **后端路由**：[aliases.ts](../apps/worker/src/routes/aliases.ts)（`/api/aliases/*`）
- **后端服务**：[alias.ts](../apps/worker/src/services/alias.ts)（含 `purgeExpiredAliases`）
- **数据表**：`aliases`

## 3. 邮件收信、列表、验证码库与精读导出
- **前端界面**：
  - 列表与工具栏：[StagePod.tsx](../apps/web/src/components/StagePod.tsx)
  - 验证码库：[OtpVaultView.tsx](../apps/web/src/components/OtpVaultView.tsx)
  - 精读弹窗 / 附件预览 / 导出 PDF·Word·EML：[ReadingModalSheet.tsx](../apps/web/src/components/ReadingModalSheet.tsx)、[ShadowHtml.tsx](../apps/web/src/components/ShadowHtml.tsx)、[sanitize.ts](../apps/web/src/lib/sanitize.ts)
- **后端入口与服务**：
  - 入站解析与定时任务：[index.ts](../apps/worker/src/index.ts)、[parser.ts](../packages/shared/src/parser.ts)
  - 邮件路由 / 读写 / 回收站 / 导出：[emails.ts](../apps/worker/src/routes/emails.ts)、[message.ts](../apps/worker/src/services/message.ts)
  - 附件存储（R2 + D1）：[attachments.ts](../apps/worker/src/services/attachments.ts)
  - 邮件翻译引擎（OpenAI 兼容 LLM / DeepL / Workers AI / 免费机翻降级与品牌词还原）：[translate.ts](../apps/worker/src/services/translate.ts)、[translate-providers.ts](../apps/worker/src/services/translate-providers.ts)
- **数据表**：`emails`、`email_attachments`、`email_events`、`email_provider_messages`

## 4. 撰写与发信（Brevo / Resend）
- **前端界面**：[ComposerModal.tsx](../apps/web/src/components/ComposerModal.tsx)、[RichFormatToolbar.tsx](../apps/web/src/components/RichFormatToolbar.tsx)、[compose-helpers.ts](../apps/web/src/lib/compose-helpers.ts)
- **后端服务**：[send.ts](../apps/worker/src/services/send.ts)、[mail-provider.ts](../apps/worker/src/lib/mail-provider.ts)、[brevo.ts](../apps/worker/src/lib/brevo.ts)、[webhook.ts](../apps/worker/src/services/webhook.ts)

## 5. 个人设置与管理后台（分析 / 用户 / 权限 / 密钥 / 系统 / 自检 / 审计）
- **前端界面**：
  - 主工作区：[SettingsWorkspace.tsx](../apps/web/src/components/SettingsWorkspace.tsx)
  - 拆分标签页：`apps/web/src/components/settings/*.tsx`
  - 部署自检与 DNS 诊断：[SetupCheckPanel.tsx](../apps/web/src/components/SetupCheckPanel.tsx)
  - 审计日志：[AuditLogsPanel.tsx](../apps/web/src/components/AuditLogsPanel.tsx)
  - 全部邮件目录：[AdminMailDirectoryPod.tsx](../apps/web/src/components/AdminMailDirectoryPod.tsx)
  - 规则与模板：[MailToolsPanel.tsx](../apps/web/src/components/MailToolsPanel.tsx)
- **后端路由与服务**：[admin.ts](../apps/worker/src/routes/admin.ts)、[admin.ts](../apps/worker/src/services/admin.ts)、[rbac.ts](../apps/worker/src/services/rbac.ts)、[extras.ts](../apps/worker/src/services/extras.ts)、[settings-repo.ts](../apps/worker/src/services/settings-repo.ts)
- **数据表**：`role_groups`、`invite_codes`、`invite_usages`、`system_settings`、`audit_logs`、`mail_rules`、`reply_templates`

## 6. 基础设施、实时推送、多语言与测试
- **前端壳与导航**：[App.tsx](../apps/web/src/App.tsx)、[NavigationPod.tsx](../apps/web/src/components/NavigationPod.tsx)、[CommandPalette.tsx](../apps/web/src/components/CommandPalette.tsx)
- **8 国语言词典与接口错误本地化**：[i18n.tsx](../apps/web/src/lib/i18n.tsx)、`apps/web/src/lib/locales/{zh,zh-TW,en,ja,ko,de,fr,es}.ts`（按需动态分包）、[i18n-errors.ts](../apps/web/src/lib/i18n-errors.ts)
- **Liquid Glass 自定义表单与弹窗组件**：`apps/web/src/components/Glass*.tsx`（`GlassSelect`、`GlassDatePicker`、`GlassNumberInput`、`GlassRangeSlider`、`GlassCheckbox`、`GlassTextarea`、`GlassDialog`）
- **实时 WebSocket**：[realtime.ts](../apps/worker/src/lib/realtime.ts)、[realtime-hub.ts](../apps/worker/src/lib/realtime-hub.ts)
- **数据库初始化与测试**：[schema.ts](../apps/worker/src/db/schema.ts)、[seed.ts](../apps/worker/src/db/seed.ts)、[worker.test.ts](../apps/worker/test/worker.test.ts)、[parser.test.ts](../apps/worker/test/parser.test.ts)、[desktop-1280.spec.ts](../e2e/desktop-1280.spec.ts)
