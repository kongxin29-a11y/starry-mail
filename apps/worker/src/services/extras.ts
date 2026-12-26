import type { AuditLogItem, MailRuleAction, MailRuleItem, ReplyTemplateItem } from '@starry-mail/shared';
import { HttpError } from '../env.ts';
import { chunk } from '../lib/db-utils.ts';

interface MailRuleRow {
  id: number;
  user_id: number;
  name: string;
  match_field: 'from' | 'subject' | 'alias';
  match_value: string;
  action: MailRuleAction;
  enabled: number;
  created_at: string;
}

interface ReplyTemplateRow {
  id: number;
  user_id: number;
  title: string;
  content: string;
  created_at: string;
}

interface AuditLogRow {
  id: number;
  actor_user_id: number;
  actor_email: string;
  action: string;
  target: string;
  detail?: string;
  ip: string;
  ip_location?: string;
  user_agent?: string;
  created_at: string;
}

const COUNTRY_ZH_MAP: Record<string, string> = {
  CN: '中国',
  HK: '中国香港',
  TW: '中国台湾',
  MO: '中国澳门',
  JP: '日本',
  KR: '韩国',
  SG: '新加坡',
  US: '美国',
  CA: '加拿大',
  GB: '英国',
  DE: '德国',
  FR: '法国',
  NL: '荷兰',
  RU: '俄罗斯',
  AU: '澳大利亚',
  MY: '马来西亚',
  TH: '泰国',
  VN: '越南',
  IN: '印度',
  ID: '印度尼西亚',
  PH: '菲律宾',
  BR: '巴西',
  IT: '意大利',
  ES: '西班牙',
  SE: '瑞典',
  CH: '瑞士',
  FI: '芬兰'
};

function summarizeUserAgent(ua: string): string {
  if (!ua) return '';
  let os = '';
  if (/Windows NT/i.test(ua)) os = 'Windows';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = /iPad/i.test(ua) ? 'iPad' : 'iPhone';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = '';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Chrome\//i.test(ua)) browser = 'Chrome';
  else if (/Safari\//i.test(ua)) browser = 'Safari';
  else if (/curl/i.test(ua)) browser = 'curl';

  return [os, browser].filter(Boolean).join(' · ') || ua.slice(0, 48);
}

const GEO_PLACE_ZH_MAP: Record<string, string> = {
  Osaka: '大阪',
  Tokyo: '东京',
  Chiba: '千叶',
  Yokohama: '横滨',
  Nagoya: '名古屋',
  Fukuoka: '福冈',
  Sapporo: '札幌',
  Kyoto: '京都',
  Saitama: '埼玉',
  Narita: '成田',
  Chengdu: '成都',
  Sichuan: '四川',
  Beijing: '北京',
  Shanghai: '上海',
  Guangzhou: '广州',
  Shenzhen: '深圳',
  Guangdong: '广东',
  Hangzhou: '杭州',
  Zhejiang: '浙江',
  Nanjing: '南京',
  Jiangsu: '江苏',
  Wuhan: '武汉',
  Chongqing: '重庆',
  Xian: '西安',
  "Xi'an": '西安',
  'Hong Kong': '香港',
  Taipei: '台北',
  Singapore: '新加坡',
  Seoul: '首尔',
  Busan: '釜山',
  'Los Angeles': '洛杉矶',
  'San Jose': '圣何塞',
  'San Francisco': '旧金山',
  Seattle: '西雅图',
  'New York': '纽约',
  Ashburn: '阿什本',
  Dallas: '达拉斯',
  Chicago: '芝加哥',
  Miami: '迈阿密',
  California: '加利福尼亚',
  Virginia: '弗吉尼亚',
  Texas: '得克萨斯',
  London: '伦敦',
  Frankfurt: '法兰克福',
  Amsterdam: '阿姆斯特丹',
  Paris: '巴黎',
  Sydney: '悉尼',
  Melbourne: '墨尔本',
  Toronto: '多伦多',
  Montreal: '蒙特利尔'
};

function translateGeoPlaceZh(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  return GEO_PLACE_ZH_MAP[trimmed] || trimmed;
}

function summarizeIspZh(asnOrg: string): string {
  if (!asnOrg) return '';
  if (/Amazon Data Services|AWS/i.test(asnOrg)) return 'AWS 云节点';
  if (/Chinatelecom|China Telecom/i.test(asnOrg)) return '中国电信';
  if (/China Unicom/i.test(asnOrg)) return '中国联通';
  if (/China Mobile/i.test(asnOrg)) return '中国移动';
  if (/Google/i.test(asnOrg)) return 'Google Cloud';
  if (/Microsoft/i.test(asnOrg)) return 'Azure 云节点';
  if (/Cloudflare/i.test(asnOrg)) return 'Cloudflare';
  if (/Alibaba|Aliyun/i.test(asnOrg)) return '阿里云';
  if (/Tencent/i.test(asnOrg)) return '腾讯云';
  return asnOrg;
}

export function extractRequestAuditMeta(request: Request): {
  ip: string;
  ipLocation: string;
  userAgent: string;
} {
  const headers = request.headers;
  const ip =
    headers.get('cf-connecting-ip')?.trim() ||
    headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    headers.get('x-real-ip')?.trim() ||
    '';
  const cf = (request as unknown as { cf?: Record<string, unknown> }).cf;
  let ipLocation = '';
  if (cf && typeof cf === 'object') {
    const countryCode = typeof cf.country === 'string' ? cf.country.toUpperCase() : '';
    const countryName = countryCode ? COUNTRY_ZH_MAP[countryCode] || countryCode : '';
    const region = typeof cf.region === 'string' ? translateGeoPlaceZh(cf.region) : '';
    const city = typeof cf.city === 'string' ? translateGeoPlaceZh(cf.city) : '';
    const asnOrg = typeof cf.asOrganization === 'string' ? summarizeIspZh(cf.asOrganization.trim()) : '';
    const geoParts = [countryName];
    if (region && region !== city) geoParts.push(region);
    if (city && !geoParts.includes(city)) geoParts.push(city);
    const geoStr = geoParts.filter(Boolean).join(' · ');
    ipLocation = geoStr ? (asnOrg ? `${geoStr} (${asnOrg})` : geoStr) : asnOrg;
  } else if (ip === '127.0.0.1' || ip === '::1') {
    ipLocation = '本地回环';
  }
  const userAgent = summarizeUserAgent(headers.get('user-agent') || '');
  return { ip, ipLocation, userAgent };
}

export async function listMailRules(db: D1Database, userId: number): Promise<MailRuleItem[]> {
  const { results } = await db
    .prepare('SELECT * FROM mail_rules WHERE user_id = ? ORDER BY id DESC')
    .bind(userId)
    .all<MailRuleRow>();
  return results.map((r) => ({
    id: r.id,
    userId: r.user_id,
    name: r.name,
    matchField: r.match_field,
    matchValue: r.match_value,
    action: r.action,
    enabled: r.enabled === 1,
    createdAt: r.created_at
  }));
}

export async function createMailRule(
  db: D1Database,
  userId: number,
  input: { name: string; matchField: 'from' | 'subject' | 'alias'; matchValue: string; action: MailRuleAction }
): Promise<MailRuleItem> {
  const name = input.name.trim() || `${input.matchField}:${input.matchValue.trim()}`;
  const matchValue = input.matchValue.trim();
  if (!matchValue) throw new HttpError(400, '匹配关键词不能为空', 'RULE_VALUE_EMPTY');
  const now = new Date().toISOString();
  const res = await db
    .prepare(
      'INSERT INTO mail_rules (user_id, name, match_field, match_value, action, enabled, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)'
    )
    .bind(userId, name, input.matchField, matchValue, input.action, now)
    .run();
  return {
    id: Number(res.meta.last_row_id),
    userId,
    name,
    matchField: input.matchField,
    matchValue,
    action: input.action,
    enabled: true,
    createdAt: now
  };
}

export async function toggleMailRule(db: D1Database, userId: number, ruleId: number, enabled: boolean): Promise<void> {
  await db
    .prepare('UPDATE mail_rules SET enabled = ? WHERE id = ? AND user_id = ?')
    .bind(enabled ? 1 : 0, ruleId, userId)
    .run();
}

export async function deleteMailRule(db: D1Database, userId: number, ruleId: number): Promise<void> {
  await db.prepare('DELETE FROM mail_rules WHERE id = ? AND user_id = ?').bind(ruleId, userId).run();
}

export async function applyMailRulesOnInbound(
  db: D1Database,
  userId: number,
  emailId: number,
  meta: { fromAddress: string; subject: string; aliasAddress: string }
): Promise<void> {
  if (!userId || userId <= 0) return;
  const { results } = await db
    .prepare('SELECT match_field, match_value, action FROM mail_rules WHERE user_id = ? AND enabled = 1')
    .bind(userId)
    .all<{ match_field: 'from' | 'subject' | 'alias'; match_value: string; action: MailRuleAction }>();
  if (results.length === 0) return;

  let markRead = false;
  let star = false;
  let trash = false;
  let spam = false;

  for (const r of results) {
    const needle = r.match_value.trim().toLowerCase();
    if (!needle) continue;
    const hay =
      r.match_field === 'from'
        ? meta.fromAddress.toLowerCase()
        : r.match_field === 'subject'
          ? meta.subject.toLowerCase()
          : meta.aliasAddress.toLowerCase();
    if (!hay.includes(needle)) continue;
    if (r.action === 'mark_read') markRead = true;
    else if (r.action === 'star') star = true;
    else if (r.action === 'trash') trash = true;
    else if (r.action === 'spam') spam = true;
  }

  const sets: string[] = [];
  const binds: unknown[] = [];
  if (markRead) sets.push('is_read = 1');
  if (star) sets.push('is_starred = 1');
  if (spam) {
    sets.push('is_spam = 1');
    sets.push("spam_reason = 'rule'");
  }
  if (trash) {
    sets.push('deleted_at = ?');
    binds.push(new Date().toISOString());
  }
  if (sets.length > 0) {
    binds.push(emailId);
    await db.prepare(`UPDATE emails SET ${sets.join(', ')} WHERE id = ?`).bind(...binds).run();
  }
}

export async function listReplyTemplates(db: D1Database, userId: number): Promise<ReplyTemplateItem[]> {
  const { results } = await db
    .prepare('SELECT * FROM reply_templates WHERE user_id = ? ORDER BY id DESC')
    .bind(userId)
    .all<ReplyTemplateRow>();
  return results.map((r) => ({
    id: r.id,
    userId: r.user_id,
    title: r.title,
    content: r.content,
    createdAt: r.created_at
  }));
}

export async function createReplyTemplate(
  db: D1Database,
  userId: number,
  input: { title: string; content: string }
): Promise<ReplyTemplateItem> {
  const title = input.title.trim();
  const content = input.content.trim();
  if (!title || !content) throw new HttpError(400, '模板标题和内容不能为空', 'TEMPLATE_INVALID');
  const now = new Date().toISOString();
  const res = await db
    .prepare('INSERT INTO reply_templates (user_id, title, content, created_at) VALUES (?, ?, ?, ?)')
    .bind(userId, title, content, now)
    .run();
  return {
    id: Number(res.meta.last_row_id),
    userId,
    title,
    content,
    createdAt: now
  };
}

export async function deleteReplyTemplate(db: D1Database, userId: number, templateId: number): Promise<void> {
  await db.prepare('DELETE FROM reply_templates WHERE id = ? AND user_id = ?').bind(templateId, userId).run();
}

export async function recordAuditLog(
  db: D1Database,
  actor: { id: number; email: string },
  action: string,
  target = '',
  ip = '',
  meta?: { detail?: string; ipLocation?: string; userAgent?: string }
): Promise<void> {
  try {
    await db
      .prepare(
        'INSERT INTO audit_logs (actor_user_id, actor_email, action, target, detail, ip, ip_location, user_agent, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
      )
      .bind(
        actor.id,
        actor.email,
        action,
        target,
        meta?.detail || '',
        ip,
        meta?.ipLocation || '',
        meta?.userAgent || '',
        new Date().toISOString()
      )
      .run();
  } catch {
    // non-fatal audit logging
  }
}

export async function clearAuditLogs(db: D1Database): Promise<void> {
  await db.prepare('DELETE FROM audit_logs').run();
}

export async function deleteAuditLogById(db: D1Database, id: number): Promise<boolean> {
  const res = await db.prepare('DELETE FROM audit_logs WHERE id = ?').bind(id).run();
  return Number(res.meta.changes || 0) > 0;
}

export async function deleteAuditLogsByIds(db: D1Database, ids: number[]): Promise<number> {
  const cleanIds = Array.from(new Set(ids.filter((id) => Number.isInteger(id) && id > 0)));
  if (cleanIds.length === 0) return 0;
  let total = 0;
  for (const part of chunk(cleanIds, 80)) {
    const placeholders = part.map(() => '?').join(',');
    const res = await db.prepare(`DELETE FROM audit_logs WHERE id IN (${placeholders})`).bind(...part).run();
    total += Number(res.meta.changes || 0);
  }
  return total;
}

export async function purgeOldAuditLogs(db: D1Database, retentionDays = 90): Promise<number> {
  const safeDays = Math.max(7, retentionDays);
  const cutoff = new Date(Date.now() - safeDays * 86400 * 1000).toISOString();
  const res = await db.prepare('DELETE FROM audit_logs WHERE created_at < ?').bind(cutoff).run();
  return Number(res.meta.changes || 0);
}

export async function listAuditLogs(db: D1Database, limit = 1000): Promise<AuditLogItem[]> {
  const safeLimit = Math.min(2000, Math.max(1, limit));
  const { results } = await db
    .prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT ?')
    .bind(safeLimit)
    .all<AuditLogRow>();
  return results.map((r) => ({
    id: r.id,
    actorUserId: r.actor_user_id,
    actorEmail: r.actor_email,
    action: r.action,
    target: r.target,
    detail: r.detail || '',
    ip: r.ip,
    ipLocation: r.ip_location || '',
    userAgent: r.user_agent || '',
    createdAt: r.created_at
  }));
}
