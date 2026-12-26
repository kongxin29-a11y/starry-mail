import { useEffect, useState, type FormEvent } from 'react';
import { Check, Copy, KeyRound, Plus, Trash2 } from 'lucide-react';
import { api } from '../../lib/api.ts';
import { tr, useI18n } from '../../lib/i18n.tsx';

type ApiKeyScope = 'email:read' | 'otp:read' | 'user:write';

interface ApiKeyItem {
  id: string;
  name: string;
  keyPrefix: string;
  scopes: ApiKeyScope[];
  expiresAt: string | null;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

const ALL_SCOPES: ApiKeyScope[] = ['otp:read', 'email:read', 'user:write'];

export function ApiKeysCard({ onNotify }: { onNotify: (msg: string, isError?: boolean) => void }) {
  const { lang } = useI18n();
  const [keys, setKeys] = useState<ApiKeyItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [scopes, setScopes] = useState<ApiKeyScope[]>(['otp:read', 'email:read']);
  const [expiresInDays, setExpiresInDays] = useState('90');
  const [plainKey, setPlainKey] = useState('');
  const [copied, setCopied] = useState(false);

  async function loadKeys() {
    setLoading(true);
    try {
      const res = await api.listApiKeys();
      setKeys(res.keys || []);
    } catch {
      // ignore initial load errors silently
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadKeys();
  }, []);

  function toggleScope(scope: ApiKeyScope) {
    setScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
    );
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!name.trim() || scopes.length === 0) return;
    setCreating(true);
    try {
      const days = Number.parseInt(expiresInDays, 10);
      const res = await api.createApiKey({
        name: name.trim(),
        scopes,
        ...(Number.isFinite(days) && days > 0 ? { expiresInDays: days } : {})
      });
      setPlainKey(res.key.plainKey);
      setName('');
      onNotify(
        tr(lang, {
          zh: 'API Key 已创建，请立即复制保存',
          'zh-TW': 'API Key 已建立，請立即複製保存',
          en: 'API Key created — copy it now',
          ja: 'API Key を作成しました。今すぐコピーしてください',
          ko: 'API Key가 생성되었습니다. 지금 복사하세요',
          de: 'API-Key erstellt — jetzt kopieren',
          fr: 'Clé API créée — copiez-la maintenant',
          es: 'API Key creada — cópiala ahora'
        })
      );
      void loadKeys();
    } catch (err: any) {
      onNotify(err?.message || 'Create failed', true);
    } finally {
      setCreating(false);
    }
  }

  async function handleRevoke(id: string) {
    try {
      await api.revokeApiKey(id);
      setKeys((prev) =>
        prev.map((k) => (k.id === id ? { ...k, revokedAt: new Date().toISOString() } : k))
      );
      onNotify(
        tr(lang, {
          zh: 'API Key 已吊销',
          'zh-TW': 'API Key 已撤銷',
          en: 'API Key revoked',
          ja: 'API Key を無効化しました',
          ko: 'API Key가 폐기되었습니다',
          de: 'API-Key widerrufen',
          fr: 'Clé API révoquée',
          es: 'API Key revocada'
        })
      );
    } catch (err: any) {
      onNotify(err?.message || 'Revoke failed', true);
    }
  }

  async function handleCopy() {
    if (!plainKey) return;
    await navigator.clipboard.writeText(plainKey);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 sm:p-6 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-[15px] font-semibold text-[var(--ink)]">
            <KeyRound className="h-4 w-4 text-[var(--accent)]" />
            <span>
              {tr(lang, {
                zh: 'Scoped API Keys',
                'zh-TW': 'Scoped API Keys',
                en: 'Scoped API Keys',
                ja: 'Scoped API Keys',
                ko: 'Scoped API Keys',
                de: 'Scoped API Keys',
                fr: 'Clés API limitées',
                es: 'API Keys con alcance'
              })}
            </span>
          </h3>
          <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
            {tr(lang, {
              zh: '为自动化脚本创建最小权限、可随时吊销的密钥（替代主密码换 Token）',
              'zh-TW': '為自動化腳本建立最小權限、可隨時撤銷的金鑰（替代主密碼換 Token）',
              en: 'Create revocable, least-privilege keys for scripts instead of sharing your password',
              ja: 'スクリプト用に最小権限でいつでも無効化できるキーを作成します',
              ko: '비밀번호 대신 스크립트용 최소 권한·폐기 가능 키를 생성합니다',
              de: 'Erstellen Sie widerrufbare Keys mit minimalen Rechten für Skripte',
              fr: 'Créez des clés révocables à privilèges minimaux pour vos scripts',
              es: 'Crea claves revocables de privilegio mínimo para tus scripts'
            })}
          </p>
        </div>
      </div>

      {plainKey && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
          <code className="min-w-0 flex-1 truncate font-mono text-xs text-emerald-700 dark:text-emerald-300">
            {plainKey}
          </code>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="flex shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700 cursor-pointer"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'OK' : tr(lang, { zh: '复制', 'zh-TW': '複製', en: 'Copy', ja: 'コピー', ko: '복사', de: 'Kopieren', fr: 'Copier', es: 'Copiar' })}</span>
          </button>
        </div>
      )}

      <form onSubmit={(e) => void handleCreate(e)} className="grid gap-3 sm:grid-cols-[1fr_110px_auto] sm:items-end">
        <div className="space-y-1.5">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={tr(lang, {
              zh: '密钥名称（如 CI 测试）',
              'zh-TW': '金鑰名稱（如 CI 測試）',
              en: 'Key name (e.g. CI Runner)',
              ja: 'キー名（例：CI テスト）',
              ko: '키 이름(예: CI 테스트)',
              de: 'Schlüsselname',
              fr: 'Nom de la clé',
              es: 'Nombre de la clave'
            })}
            className="h-9 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
          />
          <div className="flex flex-wrap gap-1.5">
            {ALL_SCOPES.map((s) => {
              const active = scopes.includes(s);
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => toggleScope(s)}
                  className={`rounded-full px-2 py-0.5 font-mono text-[10.5px] transition cursor-pointer ${
                    active
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]'
                      : 'border border-[var(--hairline-soft)] text-[var(--ink-muted)]'
                  }`}
                >
                  {s}
                </button>
              );
            })}
          </div>
        </div>
        <input
          type="number"
          min={1}
          max={3650}
          value={expiresInDays}
          onChange={(e) => setExpiresInDays(e.target.value)}
          placeholder="Days"
          className="h-9 rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
        />
        <button
          type="submit"
          disabled={creating || !name.trim() || scopes.length === 0}
          className="flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 text-xs font-medium text-white disabled:opacity-50 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{tr(lang, { zh: '创建', 'zh-TW': '建立', en: 'Create', ja: '作成', ko: '생성', de: 'Erstellen', fr: 'Créer', es: 'Crear' })}</span>
        </button>
      </form>

      <div className="space-y-2">
        {loading && keys.length === 0 ? (
          <div className="text-xs text-[var(--ink-muted)]">...</div>
        ) : keys.length === 0 ? (
          <div className="text-xs text-[var(--ink-muted)]">
            {tr(lang, { zh: '暂无 API Key', 'zh-TW': '尚無 API Key', en: 'No API keys yet', ja: 'API Key はまだありません', ko: 'API Key가 없습니다', de: 'Noch keine API-Keys', fr: 'Aucune clé API', es: 'Aún no hay API Keys' })}
          </div>
        ) : (
          keys.map((k) => {
            const revoked = Boolean(k.revokedAt);
            return (
              <div
                key={k.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-[var(--hairline-soft)] bg-[var(--surface-input)] px-3 py-2.5 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className={`font-medium ${revoked ? 'line-through text-[var(--ink-muted)]' : 'text-[var(--ink)]'}`}>
                      {k.name}
                    </span>
                    <code className="font-mono text-[10.5px] text-[var(--ink-muted)]">{k.keyPrefix}…</code>
                    {revoked && (
                      <span className="rounded-full bg-[var(--danger-soft)] px-1.5 py-0.5 text-[10px] text-[var(--danger)]">
                        {tr(lang, { zh: '已吊销', 'zh-TW': '已撤銷', en: 'Revoked', ja: '無効化済', ko: '폐기됨', de: 'Widerrufen', fr: 'Révoquée', es: 'Revocada' })}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {k.scopes.map((s) => (
                      <span key={s} className="rounded bg-[var(--glass-hover)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-secondary)]">
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
                {!revoked && (
                  <button
                    type="button"
                    onClick={() => void handleRevoke(k.id)}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] cursor-pointer"
                    aria-label="Revoke"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
