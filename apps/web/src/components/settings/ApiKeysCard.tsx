import { useEffect, useState, type FormEvent } from 'react';
import { Ban, Check, Copy, KeyRound, Plus, Trash2 } from 'lucide-react';
import { getErrorMessage } from '../../lib/errors.ts';
import { api } from '../../lib/api.ts';
import { copyText } from '../../lib/format.ts';
import { tr, useI18n, type AppLang } from '../../lib/i18n.tsx';
import { glassConfirm } from '../GlassDialog.tsx';
import { GlassNumberInput } from '../GlassNumberInput.tsx';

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

function getScopeLabel(scope: ApiKeyScope, lang: AppLang): string {
  switch (scope) {
    case 'otp:read':
      return tr(lang, {
        zh: '读取验证码 (otp:read)',
        'zh-TW': '讀取驗證碼 (otp:read)',
        en: 'Read OTP (otp:read)',
        ja: '認証コード読取 (otp:read)',
        ko: '인증번호 읽기 (otp:read)',
        de: 'OTP lesen (otp:read)',
        fr: 'Lire OTP (otp:read)',
        es: 'Leer OTP (otp:read)'
      });
    case 'email:read':
      return tr(lang, {
        zh: '读取邮件 (email:read)',
        'zh-TW': '讀取郵件 (email:read)',
        en: 'Read Mail (email:read)',
        ja: 'メール読取 (email:read)',
        ko: '메일 읽기 (email:read)',
        de: 'E-Mails lesen (email:read)',
        fr: 'Lire e-mails (email:read)',
        es: 'Leer correos (email:read)'
      });
    case 'user:write':
      return tr(lang, {
        zh: '创建用户 (user:write)',
        'zh-TW': '建立使用者 (user:write)',
        en: 'Create Users (user:write)',
        ja: 'ユーザー作成 (user:write)',
        ko: '사용자 생성 (user:write)',
        de: 'Benutzer erstellen (user:write)',
        fr: 'Créer utilisateurs (user:write)',
        es: 'Crear usuarios (user:write)'
      });
  }
}

export function ApiKeysCard({
  isAdmin = false,
  onNotify
}: {
  isAdmin?: boolean;
  onNotify: (msg: string, isError?: boolean) => void;
}) {
  const availableScopes = isAdmin ? ALL_SCOPES : ALL_SCOPES.filter((s) => s !== 'user:write');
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
    } catch (err: unknown) {
      onNotify(
        getErrorMessage(err, tr(lang, {
            zh: '创建失败',
            'zh-TW': '建立失敗',
            en: 'Create failed',
            ja: '作成に失敗しました',
            ko: '생성 실패',
            de: 'Erstellen fehlgeschlagen',
            fr: 'Échec de la création',
            es: 'Error al crear'
          })),
        true
      );
    } finally {
      setCreating(false);
    }
  }

  async function handleRevoke(id: string) {
    if (
      !(await glassConfirm({
        title: tr(lang, { zh: '吊销 API Key', 'zh-TW': '撤銷 API Key', en: 'Revoke API Key', ja: 'API Key の無効化', ko: 'API Key 폐기', de: 'API-Key widerrufen', fr: 'Révoquer la clé API', es: 'Revocar API Key' }),
        message: tr(lang, {
          zh: '确定吊销此 API Key 吗？吊销后使用该密钥的脚本将立即失效。',
          'zh-TW': '確定撤銷此 API Key 嗎？',
          en: 'Revoke this API key? Scripts using it will stop working immediately.',
          ja: 'この API Key を無効化しますか？',
          ko: '이 API Key를 폐기할까요?',
          de: 'Diesen API-Key widerrufen?',
          fr: 'Révoquer cette clé API ?',
          es: '¿Revocar esta API Key?'
        }),
        danger: true
      }))
    ) {
      return;
    }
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
    } catch (err: unknown) {
      onNotify(
        getErrorMessage(err, tr(lang, {
            zh: '吊销失败',
            'zh-TW': '撤銷失敗',
            en: 'Revoke failed',
            ja: '無効化に失敗しました',
            ko: '폐기 실패',
            de: 'Widerrufen fehlgeschlagen',
            fr: 'Échec de révocation',
            es: 'Error al revocar'
          })),
        true
      );
    }
  }

  async function handleDelete(id: string) {
    if (
      !(await glassConfirm({
        title: tr(lang, {
          zh: '彻底删除 API Key',
          'zh-TW': '徹底刪除 API Key',
          en: 'Delete API Key Permanently',
          ja: 'API Key を完全削除',
          ko: 'API Key 영구 삭제',
          de: 'API-Key endgültig löschen',
          fr: 'Supprimer définitivement la clé API',
          es: 'Eliminar API Key permanentemente'
        }),
        message: tr(lang, {
          zh: '确定彻底删除此 API Key 记录吗？删除后不可恢复。',
          'zh-TW': '確定徹底刪除此 API Key 紀錄嗎？刪除後無法復原。',
          en: 'Permanently delete this API key record? This cannot be undone.',
          ja: 'この API Key レコードを完全に削除しますか？元に戻せません。',
          ko: '이 API Key 기록을 영구적으로 삭제할까요? 복구할 수 없습니다.',
          de: 'Diesen API-Key-Eintrag dauerhaft löschen? Dies kann nicht rückgängig gemacht werden.',
          fr: 'Supprimer définitivement cette clé API ? Cette action est irréversible.',
          es: '¿Eliminar permanentemente esta API Key? No se puede deshacer.'
        }),
        danger: true
      }))
    ) {
      return;
    }
    try {
      await api.deleteApiKey(id);
      setKeys((prev) => prev.filter((k) => k.id !== id));
      onNotify(
        tr(lang, {
          zh: 'API Key 已彻底删除',
          'zh-TW': 'API Key 已徹底刪除',
          en: 'API Key deleted permanently',
          ja: 'API Key を完全に削除しました',
          ko: 'API Key가 영구 삭제되었습니다',
          de: 'API-Key endgültig gelöscht',
          fr: 'Clé API supprimée définitivement',
          es: 'API Key eliminada permanentemente'
        })
      );
    } catch (err: unknown) {
      onNotify(
        getErrorMessage(err, tr(lang, {
            zh: '删除失败',
            'zh-TW': '刪除失敗',
            en: 'Delete failed',
            ja: '削除に失敗しました',
            ko: '삭제 실패',
            de: 'Löschen fehlgeschlagen',
            fr: 'Échec de suppression',
            es: 'Error al eliminar'
          })),
        true
      );
    }
  }

  async function handleCopy() {
    if (!plainKey) return;
    const ok = await copyText(plainKey);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } else {
      onNotify(
        tr(lang, {
          zh: '复制失败，请手动选中复制',
          'zh-TW': '複製失敗，請手動選取複製',
          en: 'Copy failed — please copy manually',
          ja: 'コピーに失敗しました',
          ko: '복사에 실패했습니다',
          de: 'Kopieren fehlgeschlagen',
          fr: 'Échec de la copie',
          es: 'Error al copiar'
        }),
        true
      );
    }
  }

  return (
    <div className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 sm:p-6 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-[15px] font-semibold text-[var(--ink)]">
            <KeyRound className="h-4 w-4 text-[var(--accent)]" />
            <span>
              {tr(lang, {
                zh: '分级 API 密钥 (Scoped API Keys)',
                'zh-TW': '分級 API 金鑰 (Scoped API Keys)',
                en: 'Scoped API Keys',
                ja: 'スコープ付き API キー (Scoped API Keys)',
                ko: '범위 지정 API 키 (Scoped API Keys)',
                de: 'Eingeschränkte API-Schlüssel',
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
            <span>
              {copied
                ? tr(lang, { zh: '已复制', 'zh-TW': '已複製', en: 'Copied', ja: 'コピー済', ko: '복사됨', de: 'Kopiert', fr: 'Copié', es: 'Copiado' })
                : tr(lang, { zh: '复制', 'zh-TW': '複製', en: 'Copy', ja: 'コピー', ko: '복사', de: 'Kopieren', fr: 'Copier', es: 'Copiar' })}
            </span>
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
            {availableScopes.map((s) => {
              const active = scopes.includes(s);
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => toggleScope(s)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                    active
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]'
                      : 'border border-[var(--hairline-soft)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {getScopeLabel(s, lang)}
                </button>
              );
            })}
          </div>
        </div>
        <GlassNumberInput
          size="sm"
          min={1}
          max={3650}
          allowEmpty
          value={expiresInDays}
          onChange={setExpiresInDays}
          placeholder={tr(lang, { zh: '有效天数', 'zh-TW': '有效天數', en: 'Days', ja: '有効日数', ko: '유효 일수', de: 'Tage', fr: 'Jours', es: 'Días' })}
          ariaLabel={tr(lang, { zh: '有效天数', 'zh-TW': '有效天數', en: 'Days', ja: '有効日数', ko: '유효 일수', de: 'Tage', fr: 'Jours', es: 'Días' })}
          className="w-full"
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
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    {k.scopes.map((s) => (
                      <span key={s} className="rounded bg-[var(--glass-hover)] px-1.5 py-0.5 text-[10.5px] text-[var(--ink-secondary)]">
                        {getScopeLabel(s, lang)}
                      </span>
                    ))}
                    {k.expiresAt && (
                      <span className="text-[10px] text-[var(--ink-muted)]">
                        · {tr(lang, { zh: '过期', 'zh-TW': '過期', en: 'Exp', ja: '期限', ko: '만료', de: 'Ablauf', fr: 'Exp', es: 'Exp' })}: {k.expiresAt.slice(0, 10)}
                      </span>
                    )}
                    {k.lastUsedAt && (
                      <span className="text-[10px] text-[var(--ink-muted)]">
                        · {tr(lang, { zh: '最近使用', 'zh-TW': '最近使用', en: 'Used', ja: '最終利用', ko: '최근 사용', de: 'Genutzt', fr: 'Utilisée', es: 'Usada' })}: {k.lastUsedAt.slice(0, 10)}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {!revoked && (
                    <button
                      type="button"
                      onClick={() => void handleRevoke(k.id)}
                      aria-label={tr(lang, { zh: '吊销', 'zh-TW': '撤銷', en: 'Revoke', ja: '無効化', ko: '폐기', de: 'Widerrufen', fr: 'Révoquer', es: 'Revocar' })}
                      className="inline-flex h-7 items-center gap-1 rounded-lg bg-[var(--surface-chip)] px-2 text-[11px] font-medium text-[var(--ink-secondary)] hover:bg-[var(--amber-soft)] hover:text-[var(--amber)] cursor-pointer"
                    >
                      <Ban className="h-3 w-3" />
                      <span>{tr(lang, { zh: '吊销', 'zh-TW': '撤銷', en: 'Revoke', ja: '無効化', ko: '폐기', de: 'Widerrufen', fr: 'Révoquer', es: 'Revocar' })}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleDelete(k.id)}
                    aria-label={tr(lang, { zh: '彻底删除', 'zh-TW': '徹底刪除', en: 'Delete permanently', ja: '完全削除', ko: '영구 삭제', de: 'Endgültig löschen', fr: 'Supprimer', es: 'Eliminar' })}
                    className="inline-flex h-7 items-center gap-1 rounded-lg bg-[var(--danger-soft)]/70 px-2 text-[11px] font-medium text-[var(--danger)] hover:bg-[var(--danger-soft)] cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>{tr(lang, { zh: '彻底删除', 'zh-TW': '徹底刪除', en: 'Delete', ja: '完全削除', ko: '영구 삭제', de: 'Löschen', fr: 'Supprimer', es: 'Eliminar' })}</span>
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
