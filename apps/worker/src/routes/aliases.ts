import { Hono } from 'hono';
import { z } from '@starry-mail/shared';
import { deleteUserAlias, listUserAliases, mintAlias, updateUserAlias } from '../services/alias.ts';
import { getSettingsMap } from '../services/settings-repo.ts';
import { enforceTurnstilePolicy, extractClientIp, recordVerifyAttemptIfRule } from '../services/turnstile.ts';
import { logAudit, parseJson, type AppDeps, type AppEnv } from './shared.ts';

export function createAliasRoutes(deps?: AppDeps) {
  const app = new Hono<AppEnv>();

  app.get('/api/aliases', async (c) => {
    const aliases = await listUserAliases(c.env.DB, c.get('user').id);
    return c.json({ ok: true, aliases });
  });

  app.post('/api/aliases', async (c) => {
    const ip = extractClientIp(c.req.raw.headers);
    const [body, settings] = await Promise.all([
      parseJson(
        c.req.raw,
        z.object({
          localPart: z.string().optional(),
          domain: z.string().optional(),
          label: z.string().optional(),
          turnstileToken: z.string().optional()
        })
      ),
      getSettingsMap(c.env.DB)
    ]);
    await enforceTurnstilePolicy(c.env.DB, 'add', body.turnstileToken, ip, deps?.turnstileFetcher, settings);
    const currentUser = c.get('user');
    const preloadedRole = currentUser.effectiveRole
      ? { role: currentUser.role, roleGroup: currentUser.effectiveRole }
      : undefined;
    const alias = await mintAlias(c.env.DB, currentUser.id, body, {
      preloadedRole,
      preloadedSettings: settings
    });
    await recordVerifyAttemptIfRule(c.env.DB, 'add', ip, settings);
    const auditTask = logAudit(c, currentUser, 'alias.create', alias.address, `创建副邮箱 ${alias.address}`).catch(
      () => {}
    );
    let execCtx: { waitUntil?: (promise: Promise<unknown>) => void } | undefined;
    try {
      execCtx = c.executionCtx as { waitUntil?: (promise: Promise<unknown>) => void };
    } catch {
      execCtx = undefined;
    }
    if (execCtx && typeof execCtx.waitUntil === 'function') {
      execCtx.waitUntil(auditTask);
    } else {
      await auditTask;
    }
    return c.json({ ok: true, alias }, 201);
  });

  app.patch('/api/aliases/:id', async (c) => {
    const id = Number(c.req.param('id'));
    const body = await parseJson(
      c.req.raw,
      z.object({
        label: z.string().optional(),
        tag: z.string().optional(),
        color: z.string().optional(),
        status: z.enum(['active', 'muted']).optional(),
        pinned: z.boolean().optional()
      })
    );
    const alias = await updateUserAlias(c.env.DB, c.get('user').id, id, body);
    const changes: string[] = [];
    if (body.label !== undefined) changes.push(`备注→${body.label || '空'}`);
    if (body.tag !== undefined) changes.push(`分组→${body.tag || '无'}`);
    if (body.color !== undefined) changes.push('颜色');
    if (body.status !== undefined) changes.push(body.status === 'muted' ? '暂停收信' : '恢复收信');
    if (body.pinned !== undefined) changes.push(body.pinned ? '置顶' : '取消置顶');
    await logAudit(c, c.get('user'), 'alias.update', alias.address, changes.join('、') || '更新副邮箱设置');
    return c.json({ ok: true, alias });
  });

  app.delete('/api/aliases/:id', async (c) => {
    const id = Number(c.req.param('id'));
    const existingAlias = await c.env.DB.prepare('SELECT address FROM aliases WHERE id = ? AND user_id = ?')
      .bind(id, c.get('user').id)
      .first<{ address: string }>();
    await deleteUserAlias(c.env.DB, c.get('user').id, id);
    const addr = existingAlias?.address || `#${id}`;
    await logAudit(c, c.get('user'), 'alias.delete', addr, `删除了副邮箱 ${addr}`);
    return c.json({ ok: true });
  });

  return app;
}
