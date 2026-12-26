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
import { logAudit, parseJson, type AppDeps, type AppEnv } from './shared.ts';

const SETTING_LABEL_ZH: Record<string, string> = {
  siteName: '站点名称',
  domains: '可用域名',
  brevoApiKeys: 'Brevo API 密钥',
  resendApiKey: 'Resend API 密钥',
  s3Enabled: 'S3 存储开关',
  s3Endpoint: 'S3 Endpoint',
  s3Region: 'S3 区域',
  s3Bucket: 'S3 Bucket',
  s3AccessKeyId: 'S3 Access Key ID',
  s3SecretAccessKey: 'S3 Secret Access Key',
  allowRegister: '开放注册',
  requireInviteCode: '注册密钥开关',
  allowMintAlias: '允许创建副邮箱',
  reservedPrefixes: '保留前缀',
  otpAutoExtract: '验证码识别',
  workersAiOtpEnabled: 'Workers AI 验证码识别',
  autoTranslate: '自动翻译',
  defaultTheme: '默认主题',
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
  turnstileEnabled: 'Turnstile 开关',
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
    const config = await getPublicConfig(c.env.DB, { hasR2Storage: Boolean(c.env.R2), clientIp: ip });
    return c.json({ ok: true, config });
  });

  app.put('/api/admin/config', async (c) => {
    const ip = extractClientIp(c.req.raw.headers);
    const body = await parseJson(
      c.req.raw,
      z.object({
        siteName: z.string().optional(),
        allowRegister: z.boolean().optional(),
        requireInviteCode: z.boolean().optional(),
        allowMintAlias: z.boolean().optional(),
        reservedPrefixes: z.array(z.string()).optional(),
        otpAutoExtract: z.boolean().optional(),
        workersAiOtpEnabled: z.boolean().optional(),
        autoTranslate: z.boolean().optional(),
        defaultTheme: z.enum(['light', 'dark']).optional(),
        noticeEnabled: z.boolean().optional(),
        noticeSpeed: z.number().min(4).max(60).optional(),
        noticeTitle: z.string().optional(),
        noticeContent: z.string().optional(),
        domains: z.array(z.string()).optional(),
        brevoApiKeys: z.array(z.string()).optional(),
        resendApiKey: z.string().optional(),
        s3Enabled: z.boolean().optional(),
        s3Endpoint: z.string().optional(),
        s3Region: z.string().optional(),
        s3Bucket: z.string().optional(),
        s3AccessKeyId: z.string().optional(),
        s3SecretAccessKey: z.string().optional(),
        trashRetentionDays: z.number().int().min(1).max(365).optional(),
        auditLogRetentionDays: z.number().int().min(1).max(365).optional(),
        allowCatchAll: z.boolean().optional(),
        internalDirectSend: z.boolean().optional(),
        minEmailPrefix: z.number().int().min(1).max(32).optional(),
        globalBanSenders: z.array(z.string()).optional(),
        receiveEnabled: z.boolean().optional(),
        sendEnabled: z.boolean().optional(),
        registerVerify: z.enum(['open', 'close', 'rule']).optional(),
        loginVerify: z.enum(['open', 'close', 'rule']).optional(),
        addVerify: z.enum(['open', 'close', 'rule']).optional(),
        registerVerifyCount: z.number().int().min(1).max(100).optional(),
        loginVerifyCount: z.number().int().min(1).max(100).optional(),
        addVerifyCount: z.number().int().min(1).max(100).optional(),
        turnstileEnabled: z.boolean().optional(),
        turnstileSiteKey: z.string().optional(),
        turnstileSecretKey: z.string().optional(),
        tgBotEnabled: z.boolean().optional(),
        tgBotToken: z.string().optional(),
        tgChatId: z.string().optional(),
        forwardEnabled: z.boolean().optional(),
        forwardEmails: z.array(z.string()).optional(),
        forwardRuleMode: z.enum(['all', 'rule']).optional(),
        forwardRuleEmails: z.array(z.string()).optional(),
        customWebhookEnabled: z.boolean().optional(),
        customWebhookUrl: z.string().optional(),
        customWebhookSecret: z.string().optional()
      })
    );
    const config = await updateSystemConfig(c.env.DB, body, {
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
    name: z.string().min(1),
    description: z.string().optional(),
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
    const id = Number(c.req.param('id'));
    const body = await parseJson(c.req.raw, roleSchema.partial());
    const role = await updateRoleGroup(c.env.DB, id, body);
    await logAudit(c, c.get('user'), 'role.update', role.name, `调整身份组「${role.name}」权限或配额`);
    return c.json({ ok: true, role });
  });

  app.patch('/api/admin/roles/:id/default', async (c) => {
    const id = Number(c.req.param('id'));
    const roleRow = await c.env.DB.prepare('SELECT name FROM role_groups WHERE id = ?').bind(id).first<{ name: string }>();
    await setDefaultRoleGroup(c.env.DB, id);
    const label = roleRow?.name || `#${id}`;
    await logAudit(c, c.get('user'), 'role.default', label, `将身份组「${label}」设为新用户默认组`);
    return c.json({ ok: true });
  });

  app.delete('/api/admin/roles/:id', async (c) => {
    const id = Number(c.req.param('id'));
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
        localPart: z.string().min(1),
        domain: z.string().optional(),
        password: z.string().min(6),
        name: z.string().optional(),
        roleId: z.number().int().positive().optional(),
        role: z.enum(['admin', 'member']).optional()
      })
    );
    const user = await createAdminUser(c.env.DB, body);
    await logAudit(c, c.get('user'), 'user.create', user.email, `管理员创建账号 ${user.email}`);
    return c.json({ ok: true, user }, 201);
  });

  app.patch('/api/admin/users/:id', async (c) => {
    const id = Number(c.req.param('id'));
    const body = await parseJson(
      c.req.raw,
      z.object({
        status: z.enum(['active', 'disabled']).optional(),
        role: z.enum(['admin', 'member']).optional(),
        roleId: z.number().int().positive().optional(),
        password: z.string().min(6).optional()
      })
    );
    const targetUser = await c.env.DB.prepare('SELECT email FROM users WHERE id = ?').bind(id).first<{ email: string }>();
    const targetRole = body.roleId
      ? await c.env.DB.prepare('SELECT name FROM role_groups WHERE id = ?').bind(body.roleId).first<{ name: string }>()
      : null;
    await setUserStatusOrRole(c.env.DB, c.get('user').id, id, body);
    const desc: string[] = [];
    if (body.status) desc.push(body.status === 'disabled' ? '封禁账号' : '启用账号');
    if (body.roleId) desc.push(`调整身份组为「${targetRole?.name || `#${body.roleId}`}」`);
    if (body.password) desc.push('重置密码');
    const targetEmail = targetUser?.email || `#${id}`;
    await logAudit(c, c.get('user'), 'user.update', targetEmail, `修改用户 ${targetEmail}：${desc.join('、') || '资料'}`);
    return c.json({ ok: true });
  });

  app.delete('/api/admin/users/:id', async (c) => {
    const id = Number(c.req.param('id'));
    const targetUser = await c.env.DB.prepare('SELECT email FROM users WHERE id = ?').bind(id).first<{ email: string }>();
    await deleteAdminUser(c.env, c.get('user').id, id);
    const targetEmail = targetUser?.email || `#${id}`;
    await logAudit(c, c.get('user'), 'user.delete', targetEmail, `管理员删除账号 ${targetEmail}`);
    return c.json({ ok: true });
  });

  app.post('/api/admin/users/batch-delete', async (c) => {
    const body = await parseJson(
      c.req.raw,
      z.object({ ids: z.array(z.number().int().positive()).min(1) })
    );
    const placeholders = body.ids.map(() => '?').join(',');
    const targetRows = await c.env.DB.prepare(`SELECT email FROM users WHERE id IN (${placeholders})`)
      .bind(...body.ids)
      .all<{ email: string }>();
    const emailList = targetRows.results.map((r) => r.email);
    const result = await batchDeleteAdminUsers(c.env, c.get('user').id, body.ids);
    const label = emailList.length > 0 ? emailList.join('、') : body.ids.join(', ');
    await logAudit(c, c.get('user'), 'user.batch_delete', `${body.ids.length} 个账号`, `批量删除用户：${label}`);
    return c.json({ ok: true, ...result });
  });

  app.post('/api/admin/users/:id/reset-send', async (c) => {
    const id = Number(c.req.param('id'));
    const targetUser = await c.env.DB.prepare('SELECT email FROM users WHERE id = ?').bind(id).first<{ email: string }>();
    const resetAt = await resetUserSendQuota(c.env.DB, id);
    const targetEmail = targetUser?.email || `#${id}`;
    await logAudit(c, c.get('user'), 'user.reset_quota', targetEmail, `重置用户 ${targetEmail} 的发信额度计数`);
    return c.json({ ok: true, resetAt });
  });

  app.get('/api/admin/users/:id/aliases', async (c) => {
    const id = Number(c.req.param('id'));
    const aliases = await listUserAliasesForAdmin(c.env.DB, id);
    return c.json({ ok: true, aliases });
  });

  app.delete('/api/admin/users/:id/aliases/:aliasId', async (c) => {
    const userId = Number(c.req.param('id'));
    const aliasId = Number(c.req.param('aliasId'));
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
    const diagnostics = await diagnoseBrevoKeys(c.env.DB, body.keys, deps?.brevoFetcher);
    return c.json({ ok: true, diagnostics });
  });

  app.post('/api/admin/brevo/test-send', async (c) => {
    const body = await parseJson(
      c.req.raw,
      z.object({ fromAddress: z.string().email(), toAddress: z.string().email() })
    );
    const result = await sendBrevoDiagnosticTest(c.env.DB, body, deps?.brevoFetcher);
    return c.json({ ok: true, ...result });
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
        maxUses: z.number().int().min(1).optional(),
        expiresInDays: z.number().int().min(1).optional(),
        expiresAt: z.string().nullable().optional()
      })
    );
    const invite = await createInviteCode(c.env.DB, body);
    await logAudit(c, c.get('user'), 'invite.create', invite.code, `创建注册密钥 ${invite.code}（上限 ${invite.maxUses} 次）`);
    return c.json({ ok: true, invite }, 201);
  });

  app.delete('/api/admin/invites/cleanup', async (c) => {
    const result = await cleanupUnusedInviteCodes(c.env.DB);
    await logAudit(c, c.get('user'), 'invite.cleanup', '注册密钥', `清理未使用的过期/空余注册密钥（共 ${result.count} 个）`);
    return c.json({ ok: true, ...result });
  });

  app.get('/api/admin/invites/:id/history', async (c) => {
    const id = Number(c.req.param('id'));
    const history = await listInviteUsages(c.env.DB, id);
    return c.json({ ok: true, history });
  });

  app.delete('/api/admin/invites/:id', async (c) => {
    const inviteId = Number(c.req.param('id'));
    const inv = await c.env.DB.prepare('SELECT code FROM invite_codes WHERE id = ?').bind(inviteId).first<{ code: string }>();
    await deleteInviteCode(c.env.DB, inviteId);
    const code = inv?.code || `#${inviteId}`;
    await logAudit(c, c.get('user'), 'invite.delete', code, `删除注册密钥 ${code}`);
    return c.json({ ok: true });
  });

  app.get('/api/admin/audit-logs', async (c) => {
    const limit = Number(c.req.query('limit') || 1000);
    const logs = await listAuditLogs(c.env.DB, limit);
    return c.json({ ok: true, logs });
  });

  app.delete('/api/admin/audit-logs', async (c) => {
    await clearAuditLogs(c.env.DB);
    return c.json({ ok: true });
  });

  app.delete('/api/admin/audit-logs/:id', async (c) => {
    const id = Number(c.req.param('id'));
    if (!Number.isInteger(id) || id <= 0) {
      return c.json({ error: { message: '无效日志 ID' } }, 400);
    }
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
        toAddress: z.string().email(),
        fromName: z.string().optional(),
        fromAddress: z.string().email(),
        subject: z.string().min(1),
        textBody: z.string().default(''),
        htmlBody: z.string().optional()
      })
    );
    const result = await ingestInboundEmail(c.env, body, { notificationFetcher: deps?.notificationFetcher });
    return c.json({ ok: true, ...result });
  });

  app.get('/api/admin/setup-check', async (c) => {
    const domains = (c.env.DOMAINS || '')
      .split(/[\s,;]+/)
      .map((d) => d.trim().toLowerCase())
      .filter(Boolean);
    const primaryDomain = domains[0] || '';
    const dns: Record<string, boolean> = { mx: false, spf: false, dmarc: false };
    if (primaryDomain) {
      const queryDoh = async (name: string, type: string) => {
        try {
          const res = await fetch(
            `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`,
            { headers: { accept: 'application/dns-json' }, signal: AbortSignal.timeout(3000) }
          );
          if (!res.ok) return false;
          const data = (await res.json()) as { Answer?: Array<{ data: string }> };
          return Array.isArray(data.Answer) && data.Answer.length > 0;
        } catch {
          return false;
        }
      };
      const [mxOk, spfOk, dmarcOk] = await Promise.all([
        queryDoh(primaryDomain, 'MX'),
        queryDoh(primaryDomain, 'TXT'),
        queryDoh(`_dmarc.${primaryDomain}`, 'TXT')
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
        realtimeBound: Boolean(c.env.REALTIME_HUB),
        brevoWebhookSecret: Boolean(c.env.BREVO_WEBHOOK_SECRET?.trim()),
        primaryDomain,
        dns
      }
    });
  });

  const CURRENT_VERSION = 'v1.2.0';
  const UPSTREAM_REPO = 'kongxin29-a11y/starry-mail';

  app.get('/api/admin/update/check', async (c) => {
    const canAutoSync = Boolean(c.env.GITHUB_FORK_REPO?.trim() && c.env.GITHUB_TOKEN?.trim());
    try {
      const ghHeaders: Record<string, string> = {
        'user-agent': 'StarryMail-Update-Checker',
        accept: 'application/vnd.github+json'
      };
      if (c.env.GITHUB_TOKEN?.trim()) {
        ghHeaders.authorization = `Bearer ${c.env.GITHUB_TOKEN.trim()}`;
      }
      const res = await fetch(`https://api.github.com/repos/${UPSTREAM_REPO}/releases/latest`, {
        headers: ghHeaders,
        signal: AbortSignal.timeout(5000)
      });
      let latestVersion = CURRENT_VERSION;
      let releaseUrl = `https://github.com/${UPSTREAM_REPO}/releases`;
      let releaseNotes = '';
      let publishedAt: string | null = null;
      if (res.ok) {
        const data = (await res.json()) as {
          tag_name?: string;
          html_url?: string;
          body?: string;
          published_at?: string;
        };
        latestVersion = (data.tag_name || CURRENT_VERSION).trim();
        releaseUrl = data.html_url || releaseUrl;
        releaseNotes = data.body || '';
        publishedAt = data.published_at || null;
      } else {
        // Fallback: follow releases/latest redirect (no GitHub API rate limit!)
        const redir = await fetch(`https://github.com/${UPSTREAM_REPO}/releases/latest`, {
          redirect: 'manual',
          headers: { 'user-agent': 'StarryMail-Update-Checker' },
          signal: AbortSignal.timeout(5000)
        });
        const loc = redir.headers.get('location') || '';
        const match = loc.match(/\/releases\/tag\/([^/?#]+)/);
        if (match?.[1]) {
          latestVersion = decodeURIComponent(match[1]);
          releaseUrl = `https://github.com/${UPSTREAM_REPO}/releases/tag/${encodeURIComponent(latestVersion)}`;
        } else {
          return c.json({
            ok: true,
            currentVersion: CURRENT_VERSION,
            latestVersion: CURRENT_VERSION,
            hasUpdate: false,
            releaseUrl,
            releaseNotes: '',
            publishedAt: null,
            canAutoSync,
            checkError: `GitHub API HTTP ${res.status}`
          });
        }
      }
      const norm = (v: string) => v.replace(/^v/i, '').split('.').map((n) => Number.parseInt(n, 10) || 0);
      const curParts = norm(CURRENT_VERSION);
      const latParts = norm(latestVersion);
      let hasUpdate = false;
      for (let i = 0; i < Math.max(curParts.length, latParts.length); i += 1) {
        const a = curParts[i] || 0;
        const b = latParts[i] || 0;
        if (b > a) {
          hasUpdate = true;
          break;
        }
        if (b < a) break;
      }
      return c.json({
        ok: true,
        currentVersion: CURRENT_VERSION,
        latestVersion,
        hasUpdate,
        releaseUrl,
        releaseNotes,
        publishedAt,
        canAutoSync
      });
    } catch (err) {
      return c.json({
        ok: true,
        currentVersion: CURRENT_VERSION,
        latestVersion: CURRENT_VERSION,
        hasUpdate: false,
        releaseUrl: `https://github.com/${UPSTREAM_REPO}/releases`,
        releaseNotes: '',
        publishedAt: null,
        canAutoSync,
        checkError: err instanceof Error ? err.message : String(err)
      });
    }
  });

  app.post('/api/admin/update/apply', async (c) => {
    const forkRepo = c.env.GITHUB_FORK_REPO?.trim();
    const ghToken = c.env.GITHUB_TOKEN?.trim();
    if (!forkRepo || !ghToken) {
      return c.json(
        {
          ok: false,
          message: '未配置 GITHUB_FORK_REPO 或 GITHUB_TOKEN，请前往 GitHub 点击 Sync fork 手动同步'
        },
        400
      );
    }
    const res = await fetch(`https://api.github.com/repos/${forkRepo}/merge-upstream`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${ghToken}`,
        'user-agent': 'StarryMail-Auto-Updater',
        accept: 'application/vnd.github+json',
        'content-type': 'application/json'
      },
      body: JSON.stringify({ branch: 'main' }),
      signal: AbortSignal.timeout(8000)
    });
    const data = (await res.json().catch(() => ({}))) as { message?: string; merge_type?: string };
    if (!res.ok) {
      return c.json(
        { ok: false, message: data.message || `GitHub API HTTP ${res.status}` },
        502
      );
    }
    await logAudit(c, c.get('user'), 'system.update_apply', forkRepo, data.message || '已触发 Fork 同步更新');
    return c.json({
      ok: true,
      mergeType: data.merge_type || 'merged',
      message: data.message || '已同步最新代码，Cloudflare 正在自动重新构建部署'
    });
  });

  return app;
}
