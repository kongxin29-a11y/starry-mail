import { Hono } from 'hono';
import { z } from '@starry-mail/shared';
import {
  batchDeleteAdminUsers,
  cleanupUnusedInviteCodes,
  createAdminUser,
  createInviteCode,
  deleteAdminUser,
  deleteInviteCode,
  deleteUserAliasForAdmin,
  diagnoseBrevoKeys,
  getAdminAnalytics,
  listAdminEmailDirectory,
  listInviteCodes,
  listInviteUsages,
  listUserAliasesForAdmin,
  listUsers,
  resetUserSendQuota,
  sendBrevoDiagnosticTest,
  setUserStatusOrRole,
  updateSystemConfig
} from '../services/admin.ts';
import { clearAuditLogs, deleteAuditLogById, deleteAuditLogsByIds, listAuditLogs } from '../services/extras.ts';
import { cleanupAdminEmails, ingestInboundEmail } from '../services/message.ts';
import { createRoleGroup, deleteRoleGroup, listRoleGroups, setDefaultRoleGroup, updateRoleGroup } from '../services/rbac.ts';
import { getPublicConfig } from '../services/settings-repo.ts';
import { extractClientIp } from '../services/turnstile.ts';
import { logAudit, parseJson, parsePositiveIntId, type AppDeps, type AppEnv } from './shared.ts';

const SETTING_LABEL_ZH: Record<string, string> = {
  siteName: '站点名称',
  domains: '可用域名',
  brevoApiKeys: 'Brevo API 密钥',
  resendApiKey: 'Resend API 密钥',
  allowRegister: '开放注册',
  requireInviteCode: '注册密钥开关',
  allowMintAlias: '允许创建副邮箱',
  reservedPrefixes: '保留前缀',
  otpAutoExtract: '验证码识别',
  workersAiOtpEnabled: 'Workers AI 验证码识别',
  autoTranslate: '自动翻译',
  translateProvider: '翻译引擎',
  translateOpenaiBaseUrl: 'OpenAI 翻译接口地址',
  translateOpenaiModel: 'OpenAI 翻译模型',
  translateOpenaiApiKey: 'OpenAI 翻译 API Key',
  translateDeeplApiKey: 'DeepL API Key',
  defaultTheme: '默认主题',
  defaultLang: '默认语言',
  trashRetentionDays: '回收站保留天数',
  auditLogRetentionDays: '审计日志保留天数',
  noticeEnabled: '公告开关',
  noticeTitle: '公告标题',
  noticeContent: '公告内容',
  noticeSpeed: '公告速度',
  allowCatchAll: '全局收信',
  internalDirectSend: '站内直发',
  minEmailPrefix: '最短前缀长度',
  globalBanSenders: '全局屏蔽发件人',
  receiveEnabled: '收信总开关',
  sendEnabled: '发信总开关',
  registerVerify: '注册验证策略',
  loginVerify: '登录验证策略',
  addVerify: '新建邮箱验证策略',
  registerVerifyCount: '注册触发阈值',
  loginVerifyCount: '登录触发阈值',
  addVerifyCount: '新建邮箱触发阈值',
  turnstileSiteKey: 'Turnstile 公钥',
  turnstileSecretKey: 'Turnstile 私钥',
  tgBotEnabled: 'Telegram 通知开关',
  tgBotToken: 'Telegram Bot Token',
  tgChatId: 'Telegram Chat ID',
  forwardEnabled: '邮件转发开关',
  forwardEmails: '转发目标邮箱',
  forwardRuleMode: '转发规则模式',
  forwardRuleEmails: '转发规则名单',
  customWebhookEnabled: 'Webhook 开关',
  customWebhookUrl: 'Webhook 地址',
  customWebhookSecret: 'Webhook 密钥'
};

export function createAdminRoutes(deps?: AppDeps) {
  const app = new Hono<AppEnv>();

  app.get('/api/admin/config', async (c) => {
    const ip = extractClientIp(c.req.raw.headers);
    const config = await getPublicConfig(c.env, { hasR2Storage: Boolean(c.env.R2), clientIp: ip });
    return c.json({ ok: true, config });
  });

  app.put('/api/admin/config', async (c) => {
    const ip = extractClientIp(c.req.raw.headers);
    const body = await parseJson(
      c.req.raw,
      z.object({
        siteName: z.string().max(120).optional(),
        allowRegister: z.boolean().optional(),
        requireInviteCode: z.boolean().optional(),
        allowMintAlias: z.boolean().optional(),
        reservedPrefixes: z.array(z.string().max(64)).max(500).optional(),
        otpAutoExtract: z.boolean().optional(),
        workersAiOtpEnabled: z.boolean().optional(),
        autoTranslate: z.boolean().optional(),
        translateProvider: z.enum(['auto', 'openai', 'deepl', 'workers_ai', 'free']).optional(),
        translateOpenaiBaseUrl: z.string().max(300).optional(),
        translateOpenaiModel: z.string().max(120).optional(),
        translateOpenaiApiKey: z.string().max(500).optional(),
        translateDeeplApiKey: z.string().max(500).optional(),
        defaultTheme: z.enum(['light', 'dark']).optional(),
        defaultLang: z.enum(['zh', 'zh-TW', 'en', 'ja', 'ko', 'de', 'fr', 'es']).optional(),
        noticeEnabled: z.boolean().optional(),
        noticeSpeed: z.number().min(4).max(60).optional(),
        noticeTitle: z.string().max(200).optional(),
        noticeContent: z.string().max(4000).optional(),
        domains: z.array(z.string().max(253)).max(200).optional(),
        brevoApiKeys: z.array(z.string().max(500)).max(50).optional(),
        resendApiKey: z.string().max(500).optional(),
        trashRetentionDays: z.number().int().min(1).max(365).optional(),
        auditLogRetentionDays: z.number().int().min(1).max(365).optional(),
        allowCatchAll: z.boolean().optional(),
        internalDirectSend: z.boolean().optional(),
        minEmailPrefix: z.number().int().min(1).max(32).optional(),
        globalBanSenders: z.array(z.string().max(254)).max(1000).optional(),
        receiveEnabled: z.boolean().optional(),
        sendEnabled: z.boolean().optional(),
        registerVerify: z.enum(['open', 'close', 'rule']).optional(),
        loginVerify: z.enum(['open', 'close', 'rule']).optional(),
        addVerify: z.enum(['open', 'close', 'rule']).optional(),
        registerVerifyCount: z.number().int().min(1).max(100).optional(),
        loginVerifyCount: z.number().int().min(1).max(100).optional(),
        addVerifyCount: z.number().int().min(1).max(100).optional(),
        turnstileSiteKey: z.string().max(300).optional(),
        turnstileSecretKey: z.string().max(500).optional(),
        tgBotEnabled: z.boolean().optional(),
        tgBotToken: z.string().max(200).optional(),
        tgChatId: z.string().max(100).optional(),
        forwardEnabled: z.boolean().optional(),
        forwardEmails: z.array(z.string().max(254)).max(100).optional(),
        forwardRuleMode: z.enum(['all', 'rule']).optional(),
        forwardRuleEmails: z.array(z.string().max(254)).max(500).optional(),
        customWebhookEnabled: z.boolean().optional(),
        customWebhookUrl: z.string().max(500).optional(),
        customWebhookSecret: z.string().max(500).optional()
      })
    );
    const config = await updateSystemConfig(c.env, body, {
      hasR2Storage: Boolean(c.env.R2),
      clientIp: ip
    });
    const changedLabels = Object.keys(body).map((k) => SETTING_LABEL_ZH[k] || k);
    await logAudit(
      c,
      c.get('user'),
      'settings.update',
      `${changedLabels.length} 项设置`,
      `修改系统设置：${changedLabels.join('、')}`
    );
    return c.json({ ok: true, config });
  });

  const roleSchema = z.object({
    name: z.string().min(1).max(64),
    description: z.string().max(256).optional(),
    permissions: z
      .array(
        z.enum([
          'alias:mint',
          'alias:delete',
          'email:send',
          'email:trash_restore',
          'email:permanent_delete',
          'email:translate',
          'user:delete',
          'admin:console'
        ])
      )
      .optional(),
    maxAliases: z.number().int().min(0).max(99999).optional(),
    sendMode: z.enum(['unlimited', 'count', 'day', 'internal', 'ban']).optional(),
    sendLimit: z.number().int().min(0).max(99999).optional(),
    availDomains: z.array(z.string()).optional(),
    banPatterns: z.array(z.string()).optional(),
    sortOrder: z.number().int().min(0).max(9999).optional()
  });

  app.get('/api/admin/roles', async (c) => {
    const roles = await listRoleGroups(c.env.DB);
    return c.json({ ok: true, roles });
  });

  app.post('/api/admin/roles', async (c) => {
    const body = await parseJson(c.req.raw, roleSchema);
    const role = await createRoleGroup(c.env.DB, body);
    await logAudit(c, c.get('user'), 'role.create', role.name, `新建身份组「${role.name}」`);
    return c.json({ ok: true, role }, 201);
  });

  app.put('/api/admin/roles/:id', async (c) => {
    const id = parsePositiveIntId(c.req.param('id'), '无效身份组 ID');
    const body = await parseJson(c.req.raw, roleSchema.partial());
    const role = await updateRoleGroup(c.env.DB, id, body);
    await logAudit(c, c.get('user'), 'role.update', role.name, `调整身份组「${role.name}」权限或配额`);
    return c.json({ ok: true, role });
  });

  app.patch('/api/admin/roles/:id/default', async (c) => {
    const id = parsePositiveIntId(c.req.param('id'), '无效身份组 ID');
    const roleRow = await c.env.DB.prepare('SELECT name FROM role_groups WHERE id = ?').bind(id).first<{ name: string }>();
    await setDefaultRoleGroup(c.env.DB, id);
    const label = roleRow?.name || `#${id}`;
    await logAudit(c, c.get('user'), 'role.default', label, `将身份组「${label}」设为新用户默认组`);
    return c.json({ ok: true });
  });

  app.delete('/api/admin/roles/:id', async (c) => {
    const id = parsePositiveIntId(c.req.param('id'), '无效身份组 ID');
    const roleRow = await c.env.DB.prepare('SELECT name FROM role_groups WHERE id = ?').bind(id).first<{ name: string }>();
    await deleteRoleGroup(c.env.DB, id);
    const label = roleRow?.name || `#${id}`;
    await logAudit(c, c.get('user'), 'role.delete', label, `删除身份组「${label}」`);
    return c.json({ ok: true });
  });

  app.get('/api/admin/users', async (c) => {
    const sort = c.req.query('sort') === 'asc' ? 'asc' : 'desc';
    const users = await listUsers(c.env.DB, sort);
    return c.json({ ok: true, users });
  });

  app.post('/api/admin/users', async (c) => {
    const body = await parseJson(
      c.req.raw,
      z.object({
        localPart: z.string().min(1).max(64),
        domain: z.string().max(128).optional(),
        password: z.string().min(6).max(128),
        name: z.string().max(64).optional(),
        roleId: z.number().int().positive().optional(),
        role: z.enum(['admin', 'member']).optional()
      })
    );
    const user = await createAdminUser(c.env.DB, body);
    await logAudit(c, c.get('user'), 'user.create', user.email, `管理员创建账号 ${user.email}`);
    return c.json({ ok: true, user }, 201);
  });

  app.patch('/api/admin/users/:id', async (c) => {
    const id = parsePositiveIntId(c.req.param('id'), '无效用户 ID');
    const body = await parseJson(
      c.req.raw,
      z.object({
        status: z.enum(['active', 'disabled']).optional(),
        role: z.enum(['admin', 'member']).optional(),
        roleId: z.number().int().positive().optional(),
        password: z.string().min(6).max(128).optional()
      })
    );
    const targetUser = await c.env.DB.prepare('SELECT email FROM users WHERE id = ?').bind(id).first<{ email: string }>();
    const targetRole = body.roleId
      ? await c.env.DB.prepare('SELECT name FROM role_groups WHERE id = ?').bind(body.roleId).first<{ name: string }>()
      : null;
    await setUserStatusOrRole(c.env.DB, c.get('user').id, id, body);
    if (body.password || body.status === 'disabled') {
      const { disconnectRealtimeUser } = await import('../lib/realtime.ts');
      await disconnectRealtimeUser(c.env, id);
    }
    const desc: string[] = [];
    if (body.status) desc.push(body.status === 'disabled' ? '封禁账号' : '启用账号');
    if (body.roleId) desc.push(`调整身份组为「${targetRole?.name || `#${body.roleId}`}」`);
    if (body.password) desc.push('重置密码');
    const targetEmail = targetUser?.email || `#${id}`;
    await logAudit(c, c.get('user'), 'user.update', targetEmail, `修改用户 ${targetEmail}：${desc.join('、') || '资料'}`);
    return c.json({ ok: true });
  });

  app.delete('/api/admin/users/:id', async (c) => {
    const id = parsePositiveIntId(c.req.param('id'), '无效用户 ID');
    const targetUser = await c.env.DB.prepare('SELECT email FROM users WHERE id = ?').bind(id).first<{ email: string }>();
    await deleteAdminUser(c.env, c.get('user').id, id);
    const targetEmail = targetUser?.email || `#${id}`;
    await logAudit(c, c.get('user'), 'user.delete', targetEmail, `管理员删除账号 ${targetEmail}`);
    return c.json({ ok: true });
  });

  app.post('/api/admin/users/batch-delete', async (c) => {
    const body = await parseJson(
      c.req.raw,
      z.object({ ids: z.array(z.number().int().positive()).min(1).max(200) })
    );
    const { chunk } = await import('../lib/db-utils.ts');
    const emailList: string[] = [];
    for (const part of chunk(body.ids, 80)) {
      const placeholders = part.map(() => '?').join(',');
      const targetRows = await c.env.DB.prepare(`SELECT email FROM users WHERE id IN (${placeholders})`)
        .bind(...part)
        .all<{ email: string }>();
      for (const r of targetRows.results) emailList.push(r.email);
    }
    const result = await batchDeleteAdminUsers(c.env, c.get('user').id, body.ids);
    const label = emailList.length > 0 ? emailList.join('、') : body.ids.join(', ');
    await logAudit(c, c.get('user'), 'user.batch_delete', `${body.ids.length} 个账号`, `批量删除用户：${label}`);
    return c.json({ ok: true, ...result });
  });

  app.post('/api/admin/users/:id/reset-send', async (c) => {
    const id = parsePositiveIntId(c.req.param('id'), '无效用户 ID');
    const targetUser = await c.env.DB.prepare('SELECT email FROM users WHERE id = ?').bind(id).first<{ email: string }>();
    const resetAt = await resetUserSendQuota(c.env.DB, id);
    const targetEmail = targetUser?.email || `#${id}`;
    await logAudit(c, c.get('user'), 'user.reset_quota', targetEmail, `重置用户 ${targetEmail} 的发信额度计数`);
    return c.json({ ok: true, resetAt });
  });

  app.get('/api/admin/users/:id/aliases', async (c) => {
    const id = parsePositiveIntId(c.req.param('id'), '无效用户 ID');
    const aliases = await listUserAliasesForAdmin(c.env.DB, id);
    return c.json({ ok: true, aliases });
  });

  app.delete('/api/admin/users/:id/aliases/:aliasId', async (c) => {
    const userId = parsePositiveIntId(c.req.param('id'), '无效用户 ID');
    const aliasId = parsePositiveIntId(c.req.param('aliasId'), '无效邮箱 ID');
    const [targetUser, targetAlias] = await Promise.all([
      c.env.DB.prepare('SELECT email FROM users WHERE id = ?').bind(userId).first<{ email: string }>(),
      c.env.DB.prepare('SELECT address FROM aliases WHERE id = ? AND user_id = ?').bind(aliasId, userId).first<{ address: string }>()
    ]);
    await deleteUserAliasForAdmin(c.env.DB, userId, aliasId);
    const aliasAddr = targetAlias?.address || `#${aliasId}`;
    const ownerEmail = targetUser?.email || `#${userId}`;
    await logAudit(c, c.get('user'), 'user.alias_delete', aliasAddr, `管理员删除用户 ${ownerEmail} 的副邮箱 ${aliasAddr}`);
    return c.json({ ok: true });
  });

  app.get('/api/admin/analytics', async (c) => {
    const analytics = await getAdminAnalytics(c.env.DB);
    return c.json({ ok: true, analytics });
  });

  app.get('/api/admin/email-directory', async (c) => {
    const directory = await listAdminEmailDirectory(c.env.DB);
    return c.json({ ok: true, directory });
  });

  app.post('/api/admin/emails/cleanup', async (c) => {
    const body = await parseJson(
      c.req.raw,
      z.object({
        sender: z.string().optional(),
        recipient: z.string().optional(),
        subject: z.string().optional(),
        ownerUserId: z.number().int().min(0).optional(),
        onlyDeleted: z.boolean().optional(),
        startDate: z.string().optional(),
        endDate: z.string().optional(),
        matchMode: z.enum(['eq', 'prefix', 'contains']).optional()
      })
    );
    const result = await cleanupAdminEmails(c.env, body);
    await logAudit(c, c.get('user'), 'email.cleanup', '批量清理', `管理员按条件清理了 ${result.deleted} 封邮件`);
    return c.json({ ok: true, ...result });
  });

  app.post('/api/admin/brevo/check', async (c) => {
    const body = await parseJson(c.req.raw, z.object({ keys: z.array(z.string()).optional() }));
    const diagnostics = await diagnoseBrevoKeys(c.env, body.keys, deps?.brevoFetcher);
    return c.json({ ok: true, diagnostics });
  });

  app.post('/api/admin/brevo/test-send', async (c) => {
    const body = await parseJson(
      c.req.raw,
      z.object({ fromAddress: z.string().email(), toAddress: z.string().email() })
    );
    const result = await sendBrevoDiagnosticTest(c.env, body, deps?.brevoFetcher);
    return c.json({ ok: true, ...result });
  });

  app.post('/api/admin/translate/test', async (c) => {
    const body = await parseJson(
      c.req.raw,
      z.object({
        targetLang: z.string().optional(),
        text: z.string().min(1).max(400).optional()
      })
    );
    const { getSettingsMap } = await import('../services/settings-repo.ts');
    const { normalizeTargetLang } = await import('../services/translate.ts');
    const { translateViaDeepL, translateViaOpenAiCompatible, translateViaWorkersAi } = await import(
      '../services/translate-providers.ts'
    );
    const sample = body.text?.trim() || 'Sign in to Claude. Your verification code is 123456.';
    const targetLang = normalizeTargetLang(body.targetLang || 'zh-CN');
    const settings = await getSettingsMap(c.env).catch(() => ({} as Record<string, string>));
    const mode = settings.translate_provider || 'auto';
    const openaiKey = (settings.translate_openai_api_key || '').trim();
    const deeplKey = (settings.translate_deepl_api_key || '').trim();
    const openaiBaseUrl = (settings.translate_openai_base_url || '').trim();
    const openaiModel = (settings.translate_openai_model || '').trim();
    const fetcher = deps?.translateFetcher || fetch;
    const started = Date.now();
    let provider = '';
    let translated = '';
    let fallbackNote = '';
    const aiBound = Boolean(c.env.AI);

    if (openaiKey && (mode === 'auto' || mode === 'openai')) {
      const m = await translateViaOpenAiCompatible(
        [sample],
        targetLang,
        { baseUrl: openaiBaseUrl, model: openaiModel, apiKey: openaiKey },
        fetcher
      );
      if (m) {
        provider = `openai:${openaiModel || 'gpt-4o-mini'}`;
        translated = m.get(sample) || '';
      } else {
        fallbackNote = 'OpenAI 兼容接口调用失败，已自动降级';
      }
    }
    if (!translated && deeplKey && (mode === 'auto' || mode === 'deepl')) {
      const m = await translateViaDeepL([sample], targetLang, deeplKey, fetcher);
      if (m) {
        provider = 'deepl';
        translated = m.get(sample) || '';
      } else {
        fallbackNote = fallbackNote || 'DeepL API 调用失败，已自动降级';
      }
    }
    if (!translated && c.env.AI && (mode === 'auto' || mode === 'workers_ai')) {
      const m = await translateViaWorkersAi([sample], targetLang, c.env.AI, (reason) => {
        fallbackNote = reason;
      });
      if (m) {
        provider = 'workers-ai';
        translated = m.get(sample) || '';
      }
    } else if (!translated && !c.env.AI && (mode === 'auto' || mode === 'workers_ai')) {
      fallbackNote = fallbackNote || '未检测到 Workers AI 绑定 (env.AI)';
    }
    if (!translated && (mode === 'auto' || mode === 'free')) {
      // Free MT probe only when mode allows automatic fallback or is explicitly set to free
      const { restoreMistranslatedBrands } = await import('../services/translate-providers.ts');
      try {
        const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(sample)}`;
        const res = await fetcher(url, { signal: AbortSignal.timeout(8_000) });
        if (res.ok) {
          const data = (await res.json()) as unknown[];
          const segs = Array.isArray(data?.[0]) ? (data[0] as unknown[][]) : [];
          const raw = segs.map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : '')).join('').trim();
          if (raw) {
            provider = 'google-gtx';
            translated = restoreMistranslatedBrands(sample, raw, targetLang);
          }
        }
      } catch {
        // leave translated empty
      }
    }
    const latencyMs = Date.now() - started;
    if (!translated) {
      return c.json(
        {
          ok: false,
          code: 'TRANSLATE_UNAVAILABLE',
          message: fallbackNote || '当前翻译引擎测试失败，请检查密钥、接口地址或 AI 绑定',
          mode,
          aiBound,
          latencyMs
        },
        502
      );
    }
    return c.json({ ok: true, mode, aiBound, provider, latencyMs, sample, translated, ...(fallbackNote ? { fallbackNote } : {}) });
  });

  app.post('/api/admin/notify/test', async (c) => {
    const body = await parseJson(
      c.req.raw,
      z.object({ channel: z.enum(['telegram', 'webhook']) })
    );
    const { getSettingsMap } = await import('../services/settings-repo.ts');
    const { isSafeExternalHttpsUrl } = await import('../lib/net.ts');
    const settings = await getSettingsMap(c.env).catch(() => ({} as Record<string, string>));
    const fetcher = deps?.notificationFetcher || fetch;

    if (body.channel === 'telegram') {
      const token = (settings.tg_bot_token || '').trim();
      const chatId = (settings.tg_chat_id || '').trim();
      if (!token || !chatId || !/^\d+:[A-Za-z0-9_-]{20,}$/.test(token)) {
        return c.json({ ok: false, code: 'VALIDATION_ERROR', message: 'Telegram Bot Token 或 Chat ID 未配置或格式无效' }, 400);
      }
      const res = await fetcher(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        signal: AbortSignal.timeout(5_000),
        body: JSON.stringify({
          chat_id: chatId,
          text: '✅ StarryMail Telegram 推送测试成功',
          disable_web_page_preview: true
        })
      }).catch(() => null);
      if (!res || !res.ok) {
        return c.json({ ok: false, code: 'UPSTREAM_ERROR', message: `Telegram 推送失败${res ? ` (HTTP ${res.status})` : ''}` }, 502);
      }
      return c.json({ ok: true, channel: 'telegram' });
    }

    const url = (settings.custom_webhook_url || '').trim();
    if (!url || !isSafeExternalHttpsUrl(url)) {
      return c.json({ ok: false, code: 'VALIDATION_ERROR', message: 'Webhook URL 必须为合法的外网 HTTPS 地址' }, 400);
    }
    const secret = (settings.custom_webhook_secret || '').trim();
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (secret) {
      headers['x-starrymail-webhook-secret'] = secret;
    }
    const res = await fetcher(url, {
      method: 'POST',
      headers,
      redirect: 'manual',
      signal: AbortSignal.timeout(5_000),
      body: JSON.stringify({
        event: 'webhook.test',
        site: settings.site_name || 'StarryMail',
        timestamp: new Date().toISOString()
      })
    }).catch(() => null);
    if (!res || !res.ok) {
      return c.json({ ok: false, code: 'UPSTREAM_ERROR', message: `Webhook 推送失败${res ? ` (HTTP ${res.status})` : ''}` }, 502);
    }
    return c.json({ ok: true, channel: 'webhook', status: res.status });
  });

  app.get('/api/admin/invites', async (c) => {
    const invites = await listInviteCodes(c.env.DB);
    return c.json({ ok: true, invites });
  });

  app.post('/api/admin/invites', async (c) => {
    const body = await parseJson(
      c.req.raw,
      z.object({
        code: z.string().optional(),
        roleId: z.number().int().positive().nullable().optional(),
        maxUses: z.number().int().min(0).max(99999).optional(),
        expiresInDays: z.number().int().min(1).optional(),
        expiresAt: z.string().nullable().optional()
      })
    );
    const invite = await createInviteCode(c.env.DB, body);
    await logAudit(
      c,
      c.get('user'),
      'invite.create',
      invite.code,
      invite.maxUses === 0
        ? `创建注册密钥 ${invite.code}（无限次）`
        : `创建注册密钥 ${invite.code}（上限 ${invite.maxUses} 次）`
    );
    return c.json({ ok: true, invite }, 201);
  });

  app.delete('/api/admin/invites/cleanup', async (c) => {
    const result = await cleanupUnusedInviteCodes(c.env.DB);
    await logAudit(c, c.get('user'), 'invite.cleanup', '注册密钥', `清理未使用的过期/空余注册密钥（共 ${result.count} 个）`);
    return c.json({ ok: true, ...result });
  });

  app.get('/api/admin/invites/:id/history', async (c) => {
    const id = parsePositiveIntId(c.req.param('id'), '无效密钥 ID');
    const history = await listInviteUsages(c.env.DB, id);
    return c.json({ ok: true, history });
  });

  app.delete('/api/admin/invites/:id', async (c) => {
    const inviteId = parsePositiveIntId(c.req.param('id'), '无效密钥 ID');
    const inv = await c.env.DB.prepare('SELECT code FROM invite_codes WHERE id = ?').bind(inviteId).first<{ code: string }>();
    await deleteInviteCode(c.env.DB, inviteId);
    const code = inv?.code || `#${inviteId}`;
    await logAudit(c, c.get('user'), 'invite.delete', code, `删除注册密钥 ${code}`);
    return c.json({ ok: true });
  });

  app.get('/api/admin/audit-logs', async (c) => {
    const rawLimit = Number(c.req.query('limit') || 1000);
    const limit = Number.isFinite(rawLimit) ? Math.min(2000, Math.max(1, Math.trunc(rawLimit))) : 1000;
    const logs = await listAuditLogs(c.env.DB, limit);
    return c.json({ ok: true, logs });
  });

  app.delete('/api/admin/audit-logs', async (c) => {
    await clearAuditLogs(c.env.DB);
    return c.json({ ok: true });
  });

  app.delete('/api/admin/audit-logs/:id', async (c) => {
    const id = parsePositiveIntId(c.req.param('id'), '无效日志 ID');
    await deleteAuditLogById(c.env.DB, id);
    return c.json({ ok: true });
  });

  app.post('/api/admin/audit-logs/batch-delete', async (c) => {
    const body = await parseJson(
      c.req.raw,
      z.object({ ids: z.array(z.number().int().positive()).min(1).max(200) })
    );
    const deleted = await deleteAuditLogsByIds(c.env.DB, body.ids);
    return c.json({ ok: true, deleted });
  });

  app.post('/api/admin/simulate-inbound', async (c) => {
    const body = await parseJson(
      c.req.raw,
      z.object({
        toAddress: z.string().email().max(254),
        fromName: z.string().max(128).optional(),
        fromAddress: z.string().email().max(254),
        subject: z.string().min(1).max(500),
        textBody: z.string().default(''),
        htmlBody: z.string().optional()
      })
    );
    const result = await ingestInboundEmail(c.env, body, { notificationFetcher: deps?.notificationFetcher });
    return c.json({ ok: true, ...result });
  });

  app.get('/api/admin/setup-check', async (c) => {
    const { getConfiguredDomains } = await import('../services/settings-repo.ts');
    const configuredDomains = await getConfiguredDomains(c.env.DB);
    const envDomains = (c.env.DOMAINS || '')
      .split(/[\s,;]+/)
      .map((d) => d.trim().toLowerCase())
      .filter(Boolean);
    const domains = configuredDomains.length > 0 ? configuredDomains : envDomains;
    const primaryDomain = domains[0] || '';
    const dns: Record<string, boolean> = { mx: false, spf: false, dmarc: false };
    if (primaryDomain) {
      const queryDoh = async (name: string, type: string, matchPrefix?: string) => {
        try {
          const res = await fetch(
            `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`,
            { headers: { accept: 'application/dns-json' }, signal: AbortSignal.timeout(3000) }
          );
          if (!res.ok) return false;
          const data = (await res.json()) as { Answer?: Array<{ data: string }> };
          if (!Array.isArray(data.Answer) || data.Answer.length === 0) return false;
          if (!matchPrefix) return true;
          return data.Answer.some((a) => String(a.data || '').replace(/^"|"$/g, '').toLowerCase().includes(matchPrefix));
        } catch {
          return false;
        }
      };
      const [mxOk, spfOk, dmarcOk] = await Promise.all([
        queryDoh(primaryDomain, 'MX'),
        queryDoh(primaryDomain, 'TXT', 'v=spf1'),
        queryDoh(`_dmarc.${primaryDomain}`, 'TXT', 'v=dmarc1')
      ]);
      dns.mx = mxOk;
      dns.spf = spfOk;
      dns.dmarc = dmarcOk;
    }
    return c.json({
      ok: true,
      checks: {
        jwtSecret: Boolean(c.env.JWT_SECRET?.trim()),
        adminPassword: Boolean(c.env.ADMIN_PASSWORD?.trim()),
        domainsConfigured: domains.length > 0,
        r2Bound: Boolean(c.env.R2),
        aiBound: Boolean(c.env.AI),
        realtimeBound: Boolean(c.env.REALTIME_HUB),
        brevoWebhookSecret: Boolean(c.env.BREVO_WEBHOOK_SECRET?.trim()),
        primaryDomain,
        dns
      }
    });
  });

  return app;
}
