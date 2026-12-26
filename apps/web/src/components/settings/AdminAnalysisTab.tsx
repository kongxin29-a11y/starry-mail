import type { FormEvent } from 'react';
import { FlaskConical, KeyRound, Mail, UserCog, Users } from 'lucide-react';
import { api } from '../../lib/api.ts';
import { tr, useI18n } from '../../lib/i18n.tsx';

export interface AdminAnalysisTabProps {
  analytics: any;
  aliases: any[];
  onNotify: (msg: string, isError?: boolean) => void;
  totpEnabled: boolean;
  setTotpEnabled: (v: boolean) => void;
  totpSecret: string;
  setTotpSecret: (v: string) => void;
  totpOtpAuth: string;
  setTotpOtpAuth: (v: string) => void;
  totpCode: string;
  setTotpCode: (v: string) => void;
  showSimLab: boolean;
  setShowSimLab: (fn: (prev: boolean) => boolean) => void;
  handleRunSimulator: (e: FormEvent) => void;
  simTo: string;
  setSimTo: (v: string) => void;
  simFrom: string;
  setSimFrom: (v: string) => void;
  simSubject: string;
  setSimSubject: (v: string) => void;
  simBody: string;
  setSimBody: (v: string) => void;
  saving: boolean;
}

export function AdminAnalysisTab({
  analytics,
  aliases,
  onNotify,
  totpEnabled,
  setTotpEnabled,
  totpSecret,
  setTotpSecret,
  totpOtpAuth: _totpOtpAuth,
  setTotpOtpAuth,
  totpCode,
  setTotpCode,
  showSimLab,
  setShowSimLab,
  handleRunSimulator,
  simTo,
  setSimTo,
  simFrom,
  setSimFrom,
  simSubject,
  setSimSubject,
  simBody,
  setSimBody,
  saving
}: AdminAnalysisTabProps) {
  const { t, lang } = useI18n();
  return (
    <>
              <div>
                <h2 className="text-xl font-semibold text-[var(--ink)]">{t('analysisPage')}</h2>
                <p className="mt-0.5 text-[13px] text-[var(--ink-muted)]">{t('analysisDesc')}</p>
              </div>

              {analytics && (
                <>
                  {/* 4 Refined Liquid Glass KPI Cards */}
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                    <div className="rounded-[24px] border border-[var(--glass-border)] bg-[var(--glass-subtle)] p-5 transition hover:-translate-y-0.5 hover:bg-[var(--glass-hover)]">
                      <div className="flex items-center justify-between text-[13px] font-medium text-[var(--ink-muted)]">
                        <span>{t('statInbound')}</span>
                        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                          <Mail className="h-4 w-4" />
                        </span>
                      </div>
                      <div className="mt-3 text-3xl font-bold tabular-nums tracking-tight text-[var(--ink)]">
                        {analytics.inboundEmails}
                      </div>
                      <div className="mt-2.5 flex items-center gap-3 text-xs">
                        <span className="text-[var(--ink-muted)]">
                          {t('statNormal')}{' '}
                          <strong className="text-[var(--emerald)]">
                            {analytics.inboundEmails - analytics.inboundTrash}
                          </strong>
                        </span>
                        <span className="text-[var(--ink-muted)]">
                          {t('statDeleted')} <strong className="text-[var(--danger)]">{analytics.inboundTrash}</strong>
                        </span>
                      </div>
                    </div>

                    <div className="rounded-[24px] border border-[var(--glass-border)] bg-[var(--glass-subtle)] p-5 transition hover:-translate-y-0.5 hover:bg-[var(--glass-hover)]">
                      <div className="flex items-center justify-between text-[13px] font-medium text-[var(--ink-muted)]">
                        <span>{t('statOutbound')}</span>
                        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--emerald-soft)] text-[var(--emerald)]">
                          <KeyRound className="h-4 w-4" />
                        </span>
                      </div>
                      <div className="mt-3 text-3xl font-bold tabular-nums tracking-tight text-[var(--ink)]">
                        {analytics.outboundEmails}
                      </div>
                      <div className="mt-2.5 flex items-center gap-3 text-xs">
                        <span className="text-[var(--ink-muted)]">
                          {t('statNormal')}{' '}
                          <strong className="text-[var(--emerald)]">
                            {analytics.outboundEmails - analytics.outboundTrash}
                          </strong>
                        </span>
                        <span className="text-[var(--ink-muted)]">
                          {t('statDeleted')}{' '}
                          <strong className="text-[var(--danger)]">{analytics.outboundTrash}</strong>
                        </span>
                      </div>
                    </div>

                    <div className="rounded-[24px] border border-[var(--glass-border)] bg-[var(--glass-subtle)] p-5 transition hover:-translate-y-0.5 hover:bg-[var(--glass-hover)]">
                      <div className="flex items-center justify-between text-[13px] font-medium text-[var(--ink-muted)]">
                        <span>{t('statAliases')}</span>
                        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-500/12 text-indigo-500 dark:text-indigo-400">
                          <Users className="h-4 w-4" />
                        </span>
                      </div>
                      <div className="mt-3 text-3xl font-bold tabular-nums tracking-tight text-[var(--ink)]">
                        {analytics.totalAliases}
                      </div>
                      <div className="mt-2.5 text-xs text-[var(--ink-muted)]">
                        {t('statOtpExtracted', { count: analytics.otpEmails })}
                      </div>
                    </div>

                    <div className="rounded-[24px] border border-[var(--glass-border)] bg-[var(--glass-subtle)] p-5 transition hover:-translate-y-0.5 hover:bg-[var(--glass-hover)]">
                      <div className="flex items-center justify-between text-[13px] font-medium text-[var(--ink-muted)]">
                        <span>{t('statUsers')}</span>
                        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--amber-soft)] text-[var(--amber)]">
                          <UserCog className="h-4 w-4" />
                        </span>
                      </div>
                      <div className="mt-3 text-3xl font-bold tabular-nums tracking-tight text-[var(--ink)]">
                        {analytics.totalUsers}
                      </div>
                      <div className="mt-2.5 flex items-center gap-3 text-xs">
                        <span className="text-[var(--ink-muted)]">
                          {t('statNormal')}{' '}
                          <strong className="text-[var(--emerald)]">{analytics.activeUsers}</strong>
                        </span>
                        <span className="text-[var(--ink-muted)]">
                          {t('statBanned')}{' '}
                          <strong className="text-[var(--danger)]">{analytics.disabledUsers}</strong>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Clean Distribution Bars */}
                  <div className="rounded-[22px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-[var(--ink)]">{t('mailCompositionTitle')}</h3>
                      <span className="text-xs text-[var(--ink-muted)]">
                        {t('totalEmailsUnit', { count: analytics.totalEmails })}
                      </span>
                    </div>

                    {[
                      { label: t('barInbound'), count: analytics.inboundEmails, color: 'bg-[var(--accent)]' },
                      { label: t('barOutbound'), count: analytics.outboundEmails, color: 'bg-[var(--emerald)]' },
                      { label: t('barOtp'), count: analytics.otpEmails, color: 'bg-indigo-500' },
                      { label: t('barTrash'), count: analytics.trashEmails, color: 'bg-[var(--amber)]' }
                    ].map((bar) => {
                      const pct = analytics.totalEmails > 0 ? Math.round((bar.count / analytics.totalEmails) * 100) : 0;
                      return (
                        <div key={bar.label} className="space-y-1 text-xs">
                          <div className="flex justify-between text-[var(--ink-secondary)]">
                            <span>{bar.label}</span>
                            <span className="tabular-nums font-semibold">
                              {bar.count} ({pct}%)
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-chip)]">
                            <div className={`h-full rounded-full ${bar.color}`} style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  {/* Daily 7-Day Trend & Top Senders */}
                  {analytics.dailyTrend && analytics.dailyTrend.length > 0 && (
                    <div className="grid gap-4 lg:grid-cols-2">
                      <div className="rounded-[22px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 space-y-3">
                        <div className="flex items-center justify-between">
                          <h3 className="text-sm font-semibold text-[var(--ink)]">
                            {tr(lang, { zh: '近 7 天收发趋势', 'zh-TW': '近 7 天收發趨勢', en: '7-Day Mail Trend', ja: '過去7日間の送受信推移', ko: '최근 7일 메일 추이', de: '7-Tage-Verlauf', fr: 'Tendance sur 7 jours', es: 'Tendencia de 7 días' })}
                          </h3>
                          <div className="flex items-center gap-3 text-[11px] text-[var(--ink-muted)]">
                            <span className="inline-flex items-center gap-1">
                              <span className="h-2 w-2 rounded-full bg-[var(--accent)]" />
                              {tr(lang, { zh: '收件', 'zh-TW': '收件', en: 'Inbound', ja: '受信', ko: '수신', de: 'Eingang', fr: 'Reçus', es: 'Entrantes' })}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <span className="h-2 w-2 rounded-full bg-[var(--emerald)]" />
                              {tr(lang, { zh: '发件', 'zh-TW': '發件', en: 'Outbound', ja: '送信', ko: '발신', de: 'Ausgang', fr: 'Envoyés', es: 'Salientes' })}
                            </span>
                          </div>
                        </div>
                        <div className="flex h-36 items-end justify-between gap-2 pt-2">
                          {(() => {
                            const maxDay = Math.max(
                              1,
                              ...analytics.dailyTrend.map((d: any) => Math.max(d.inbound, d.outbound))
                            );
                            return analytics.dailyTrend.map((d: any) => (
                              <div key={d.date} className="flex flex-1 flex-col items-center gap-1.5">
                                <div className="flex h-24 w-full items-end justify-center gap-1">
                                  <div
                                    aria-label={`${tr(lang, { zh: '收件', 'zh-TW': '收件', en: 'Inbound', ja: '受信', ko: '수신', de: 'Eingang', fr: 'Reçus', es: 'Entrantes' })} ${d.inbound}`}
                                    className="w-2.5 rounded-t bg-[var(--accent)] transition-all"
                                    style={{ height: `${Math.max(4, Math.round((d.inbound / maxDay) * 100))}%` }}
                                  />
                                  <div
                                    aria-label={`${tr(lang, { zh: '发件', 'zh-TW': '發件', en: 'Outbound', ja: '送信', ko: '발신', de: 'Ausgang', fr: 'Envoyés', es: 'Salientes' })} ${d.outbound}`}
                                    className="w-2.5 rounded-t bg-[var(--emerald)] transition-all"
                                    style={{ height: `${Math.max(4, Math.round((d.outbound / maxDay) * 100))}%` }}
                                  />
                                </div>
                                <span className="text-[10px] tabular-nums text-[var(--ink-muted)]">
                                  {d.date.slice(5)}
                                </span>
                              </div>
                            ));
                          })()}
                        </div>
                      </div>

                      <div className="rounded-[22px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 space-y-3">
                        <h3 className="text-sm font-semibold text-[var(--ink)]">
                          {tr(lang, { zh: 'Top 发件来源分布', 'zh-TW': 'Top 發件來源分佈', en: 'Top Inbound Senders', ja: '主な送信元', ko: '주요 발신처 분포', de: 'Top-Absender', fr: 'Principaux expéditeurs', es: 'Principales remitentes' })}
                        </h3>
                        {(!analytics.topSenders || analytics.topSenders.length === 0) ? (
                          <div className="py-8 text-center text-xs text-[var(--ink-muted)]">
                            {tr(lang, { zh: '暂无入站发件数据', 'zh-TW': '暫無入站發件數據', en: 'No inbound sender data yet', ja: '受信データはありません', ko: '수신 발신자 데이터가 없습니다', de: 'Noch keine Eingangsdaten', fr: 'Aucune donnée entrante', es: 'Sin datos entrantes' })}
                          </div>
                        ) : (
                          <div className="space-y-2.5">
                            {analytics.topSenders.map((item: any) => {
                              const pct =
                                analytics.inboundEmails > 0
                                  ? Math.round((item.count / analytics.inboundEmails) * 100)
                                  : 0;
                              return (
                                <div key={item.sender} className="space-y-1 text-xs">
                                  <div className="flex justify-between gap-2 text-[var(--ink-secondary)]">
                                    <span className="truncate font-mono">{item.sender}</span>
                                    <span className="shrink-0 tabular-nums font-semibold">
                                      {item.count} ({pct}%)
                                    </span>
                                  </div>
                                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-chip)]">
                                    <div
                                      className="h-full rounded-full bg-indigo-500"
                                      style={{ width: `${Math.max(4, pct)}%` }}
                                    />
                                  </div>
                                </div>
                              );
                            })}
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--hairline-soft)] bg-[var(--surface-input)] px-3.5 py-2.5">
                              <div className="text-xs text-[var(--ink-secondary)]">
                                {totpEnabled ? (
                                  <span className="font-medium text-emerald-500">
                                    {lang.startsWith('zh') ? '两步验证 (TOTP) 已开启' : 'TOTP 2FA Enabled'}
                                  </span>
                                ) : totpSecret ? (
                                  <div className="space-y-1">
                                    <div>
                                      {lang.startsWith('zh') ? '密钥：' : 'Secret: '}
                                      <code className="font-mono font-bold text-[var(--accent)]">{totpSecret}</code>
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <input
                                        type="text"
                                        value={totpCode}
                                        onChange={(e) => setTotpCode(e.target.value)}
                                        placeholder={lang.startsWith('zh') ? '输入 6 位动态码...' : '6-digit code...'}
                                        className="h-7 w-32 rounded-lg border border-[var(--hairline)] bg-[var(--surface)] px-2 text-xs text-[var(--ink)] outline-none"
                                      />
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          try {
                                            await api.totpEnable(totpCode.trim());
                                            setTotpEnabled(true);
                                            setTotpSecret('');
                                            setTotpOtpAuth('');
                                            setTotpCode('');
                                            onNotify(lang.startsWith('zh') ? '两步验证已开启' : '2FA enabled');
                                          } catch (err: any) {
                                            onNotify(err?.message || '验证失败', true);
                                          }
                                        }}
                                        className="h-7 rounded-lg bg-[var(--accent)] px-2.5 text-xs font-medium text-white cursor-pointer"
                                      >
                                        {lang.startsWith('zh') ? '确认开启' : 'Enable'}
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <span>
                                    {lang.startsWith('zh') ? '为账号绑定 TOTP 动态口令（Google/微软验证器）' : 'Bind TOTP 2FA Authenticator'}
                                  </span>
                                )}
                              </div>
                              {totpEnabled ? (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await api.totpDisable();
                                    setTotpEnabled(false);
                                    onNotify(lang.startsWith('zh') ? '两步验证已关闭' : '2FA disabled');
                                  }}
                                  className="rounded-lg bg-rose-500/15 px-2.5 py-1 text-xs font-medium text-rose-400 cursor-pointer"
                                >
                                  {lang.startsWith('zh') ? '关闭 2FA' : 'Disable 2FA'}
                                </button>
                              ) : !totpSecret ? (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const res = await api.totpSetup();
                                    setTotpSecret(res.secret);
                                    setTotpOtpAuth(res.otpauthUrl);
                                    void navigator.clipboard.writeText(res.secret);
                                    onNotify(lang.startsWith('zh') ? '已生成 TOTP 密钥并复制' : 'TOTP secret copied');
                                  }}
                                  className="rounded-lg bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-medium text-[var(--accent)] cursor-pointer"
                                >
                                  {lang.startsWith('zh') ? '开启两步验证' : 'Setup 2FA'}
                                </button>
                              ) : null}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* Collapsible Local Inbound Test Tool */}
              <div className="rounded-[22px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ink)]">
                    <FlaskConical className="h-4 w-4 text-[var(--accent)]" />
                    <span>{t('simLabTitle')}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSimLab((v) => !v)}
                    className="liquid-pill h-7 rounded-full px-3 text-[11px] font-medium text-[var(--accent)] cursor-pointer"
                  >
                    {showSimLab ? t('collapse') : t('expandTest')}
                  </button>
                </div>

                {showSimLab && (
                  <form onSubmit={handleRunSimulator} className="mt-4 space-y-3 border-t border-[var(--hairline-soft)] pt-4">
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                          {t('simRecipient')}
                        </label>
                        <input
                          type="email"
                          value={simTo}
                          onChange={(e) => setSimTo(e.target.value)}
                          placeholder="user@example.com"
                          className="h-9 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                        />
                        {aliases.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {aliases.slice(0, 4).map((a) => (
                              <button
                                key={a.id}
                                type="button"
                                onClick={() => setSimTo(a.address)}
                                className={`rounded-full px-2 py-0.5 text-[10.5px] transition cursor-pointer ${
                                  simTo === a.address
                                    ? 'bg-[var(--accent)] font-semibold text-white'
                                    : 'bg-[var(--surface-chip)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                                }`}
                              >
                                {a.address}
                              </button>
                            ))}
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--hairline-soft)] bg-[var(--surface-input)] px-3.5 py-2.5">
                              <div className="text-xs text-[var(--ink-secondary)]">
                                {totpEnabled ? (
                                  <span className="font-medium text-emerald-500">
                                    {lang.startsWith('zh') ? '两步验证 (TOTP) 已开启' : 'TOTP 2FA Enabled'}
                                  </span>
                                ) : totpSecret ? (
                                  <div className="space-y-1">
                                    <div>
                                      {lang.startsWith('zh') ? '密钥：' : 'Secret: '}
                                      <code className="font-mono font-bold text-[var(--accent)]">{totpSecret}</code>
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <input
                                        type="text"
                                        value={totpCode}
                                        onChange={(e) => setTotpCode(e.target.value)}
                                        placeholder={lang.startsWith('zh') ? '输入 6 位动态码...' : '6-digit code...'}
                                        className="h-7 w-32 rounded-lg border border-[var(--hairline)] bg-[var(--surface)] px-2 text-xs text-[var(--ink)] outline-none"
                                      />
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          try {
                                            await api.totpEnable(totpCode.trim());
                                            setTotpEnabled(true);
                                            setTotpSecret('');
                                            setTotpOtpAuth('');
                                            setTotpCode('');
                                            onNotify(lang.startsWith('zh') ? '两步验证已开启' : '2FA enabled');
                                          } catch (err: any) {
                                            onNotify(err?.message || '验证失败', true);
                                          }
                                        }}
                                        className="h-7 rounded-lg bg-[var(--accent)] px-2.5 text-xs font-medium text-white cursor-pointer"
                                      >
                                        {lang.startsWith('zh') ? '确认开启' : 'Enable'}
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <span>
                                    {lang.startsWith('zh') ? '为账号绑定 TOTP 动态口令（Google/微软验证器）' : 'Bind TOTP 2FA Authenticator'}
                                  </span>
                                )}
                              </div>
                              {totpEnabled ? (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await api.totpDisable();
                                    setTotpEnabled(false);
                                    onNotify(lang.startsWith('zh') ? '两步验证已关闭' : '2FA disabled');
                                  }}
                                  className="rounded-lg bg-rose-500/15 px-2.5 py-1 text-xs font-medium text-rose-400 cursor-pointer"
                                >
                                  {lang.startsWith('zh') ? '关闭 2FA' : 'Disable 2FA'}
                                </button>
                              ) : !totpSecret ? (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const res = await api.totpSetup();
                                    setTotpSecret(res.secret);
                                    setTotpOtpAuth(res.otpauthUrl);
                                    void navigator.clipboard.writeText(res.secret);
                                    onNotify(lang.startsWith('zh') ? '已生成 TOTP 密钥并复制' : 'TOTP secret copied');
                                  }}
                                  className="rounded-lg bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-medium text-[var(--accent)] cursor-pointer"
                                >
                                  {lang.startsWith('zh') ? '开启两步验证' : 'Setup 2FA'}
                                </button>
                              ) : null}
                            </div>
                          </div>
                        )}
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                          {t('simSender')}
                        </label>
                        <input
                          type="email"
                          value={simFrom}
                          onChange={(e) => setSimFrom(e.target.value)}
                          className="h-9 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-xs text-[var(--ink)] outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                        {t('simSubject')}
                      </label>
                      <input
                        type="text"
                        value={simSubject}
                        onChange={(e) => setSimSubject(e.target.value)}
                        className="h-9 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-xs text-[var(--ink)] outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                        {t('simBody')}
                      </label>
                      <textarea
                        rows={2}
                        value={simBody}
                        onChange={(e) => setSimBody(e.target.value)}
                        className="w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] p-2.5 text-xs text-[var(--ink)] outline-none"
                      />
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={saving}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-xs font-semibold text-white cursor-pointer"
                      >
                        <FlaskConical className="h-3.5 w-3.5" />
                        <span>{t('runSimButton')}</span>
                      </button>
                    </div>
                  </form>
                )}
              </div>
    </>
  );
}
