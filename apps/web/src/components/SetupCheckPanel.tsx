import { useEffect, useState } from 'react';
import { CheckCircle2, RefreshCw, XCircle } from 'lucide-react';
import { api } from '../lib/api.ts';
import { tr, useI18n } from '../lib/i18n.tsx';

export function SetupCheckPanel() {
  const { lang } = useI18n();
  const isZh = lang.startsWith('zh');
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<{
    jwtSecret: boolean;
    adminPassword: boolean;
    domainsConfigured: boolean;
    r2Bound: boolean;
    realtimeBound: boolean;
    brevoWebhookSecret: boolean;
    primaryDomain: string;
    dns: { mx: boolean; spf: boolean; dmarc: boolean };
  } | null>(null);

  async function runCheck() {
    setLoading(true);
    try {
      const res = await api.adminSetupCheck();
      setData(res.checks);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void runCheck();
  }, []);

  const domain = data?.primaryDomain || '-';
  const items = data
    ? [
        {
          label: tr(lang, {
            zh: 'JWT 签名密钥',
            'zh-TW': 'JWT 簽名金鑰',
            en: 'JWT Secret',
            ja: 'JWT 署名シークレット',
            ko: 'JWT 서명 시크릿',
            de: 'JWT-Signaturschlüssel',
            fr: 'Clé de signature JWT',
            es: 'Clave de firma JWT'
          }),
          ok: data.jwtSecret
        },
        {
          label: tr(lang, {
            zh: '管理员初始密码',
            'zh-TW': '管理員初始密碼',
            en: 'Admin Password',
            ja: '管理者パスワード',
            ko: '관리자 비밀번호',
            de: 'Admin-Passwort',
            fr: 'Mot de passe admin',
            es: 'Contraseña de administrador'
          }),
          ok: data.adminPassword
        },
        {
          label: tr(lang, {
            zh: '可用域名配置',
            'zh-TW': '可用網域設定',
            en: 'Domains Config',
            ja: 'ドメイン設定',
            ko: '도메인 설정',
            de: 'Domain-Konfiguration',
            fr: 'Configuration des domaines',
            es: 'Configuración de dominios'
          }),
          ok: data.domainsConfigured
        },
        {
          label: tr(lang, {
            zh: 'R2 对象存储',
            'zh-TW': 'R2 物件儲存',
            en: 'R2 Storage',
            ja: 'R2 オブジェクトストレージ',
            ko: 'R2 객체 스토리지',
            de: 'R2-Objektspeicher',
            fr: 'Stockage R2',
            es: 'Almacenamiento R2'
          }),
          ok: data.r2Bound
        },
        {
          label: tr(lang, {
            zh: '实时推送 (WebSocket)',
            'zh-TW': '即時推播 (WebSocket)',
            en: 'Realtime Hub (WS)',
            ja: 'リアルタイム配信 (WS)',
            ko: '실시간 푸시 (WS)',
            de: 'Echtzeit-Push (WS)',
            fr: 'Temps réel (WS)',
            es: 'Tiempo real (WS)'
          }),
          ok: data.realtimeBound
        },
        {
          label: tr(lang, {
            zh: 'Brevo 回调密钥（可选）',
            'zh-TW': 'Brevo 回呼金鑰（可選）',
            en: 'Brevo Webhook Secret (Optional)',
            ja: 'Brevo Webhook シークレット（任意）',
            ko: 'Brevo Webhook 시크릿(선택)',
            de: 'Brevo-Webhook-Secret (Optional)',
            fr: 'Secret Webhook Brevo (Optionnel)',
            es: 'Secreto Webhook Brevo (Opcional)'
          }),
          ok: data.brevoWebhookSecret
        },
        {
          label: tr(lang, {
            zh: `DNS MX 记录 (${domain})`,
            'zh-TW': `DNS MX 紀錄 (${domain})`,
            en: `DNS MX (${domain})`,
            ja: `DNS MX レコード (${domain})`,
            ko: `DNS MX 레코드 (${domain})`,
            de: `DNS-MX-Eintrag (${domain})`,
            fr: `Enregistrement DNS MX (${domain})`,
            es: `Registro DNS MX (${domain})`
          }),
          ok: data.dns.mx
        },
        {
          label: tr(lang, {
            zh: `DNS SPF 记录 (${domain})`,
            'zh-TW': `DNS SPF 紀錄 (${domain})`,
            en: `DNS SPF (${domain})`,
            ja: `DNS SPF レコード (${domain})`,
            ko: `DNS SPF 레코드 (${domain})`,
            de: `DNS-SPF-Eintrag (${domain})`,
            fr: `Enregistrement DNS SPF (${domain})`,
            es: `Registro DNS SPF (${domain})`
          }),
          ok: data.dns.spf
        },
        {
          label: tr(lang, {
            zh: `DNS DMARC 记录 (${domain})`,
            'zh-TW': `DNS DMARC 紀錄 (${domain})`,
            en: `DNS DMARC (${domain})`,
            ja: `DNS DMARC レコード (${domain})`,
            ko: `DNS DMARC 레코드 (${domain})`,
            de: `DNS-DMARC-Eintrag (${domain})`,
            fr: `Enregistrement DNS DMARC (${domain})`,
            es: `Registro DNS DMARC (${domain})`
          }),
          ok: data.dns.dmarc
        }
      ]
    : [];

  return (
    <div className="rounded-2xl border border-[var(--hairline-soft)] bg-[var(--surface-input)] p-4">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <div className="text-sm font-semibold text-[var(--ink)]">
            {isZh ? '部署自检与 DNS 诊断' : 'Setup Check & DNS Diagnostics'}
          </div>
          <div className="text-xs text-[var(--ink-muted)]">
            {isZh ? '实时检测环境变量、绑定与域名 MX/SPF/DMARC 记录' : 'Verify env vars, bindings, and DNS records'}
          </div>
        </div>
        <button
          type="button"
          onClick={() => void runCheck()}
          disabled={loading}
          className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[var(--hairline)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--ink)] hover:bg-[var(--glass-hover)] disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          {isZh ? '重新检测' : 'Re-check'}
        </button>
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        {items.map((it) => (
          <div
            key={it.label}
            className="flex items-center justify-between rounded-xl border border-[var(--hairline-soft)] bg-[var(--surface)] px-3 py-2 text-xs"
          >
            <span className="truncate font-medium text-[var(--ink)]">{it.label}</span>
            {it.ok ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
            ) : (
              <XCircle className="h-4 w-4 shrink-0 text-rose-500" />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
