import { useState } from 'react';
import { ArrowUpCircle, CheckCircle2, ExternalLink, Loader2, RefreshCw } from 'lucide-react';
import { api } from '../../lib/api.ts';
import { tr, useI18n } from '../../lib/i18n.tsx';

interface UpdateInfo {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  releaseUrl: string;
  releaseNotes: string;
  publishedAt: string | null;
  canAutoSync: boolean;
  checkError?: string;
}

export function UpdateCheckTab({ onNotify }: { onNotify: (msg: string, isError?: boolean) => void }) {
  const { lang } = useI18n();
  const [checking, setChecking] = useState(false);
  const [applying, setApplying] = useState(false);
  const [info, setInfo] = useState<UpdateInfo | null>(null);

  async function handleCheck() {
    setChecking(true);
    try {
      const res = await api.checkUpdate();
      setInfo(res);
      if (res.hasUpdate) {
        onNotify(
          tr(lang, {
            zh: `发现新版本 ${res.latestVersion}`,
            'zh-TW': `發現新版本 ${res.latestVersion}`,
            en: `New version ${res.latestVersion} available`,
            ja: `新しいバージョン ${res.latestVersion} があります`,
            ko: `새 버전 ${res.latestVersion}이 있습니다`,
            de: `Neue Version ${res.latestVersion} verfügbar`,
            fr: `Nouvelle version ${res.latestVersion} disponible`,
            es: `Nueva versión ${res.latestVersion} disponible`
          })
        );
      } else if (!res.checkError) {
        onNotify(
          tr(lang, {
            zh: `当前已是最新版本 ${res.currentVersion}`,
            'zh-TW': `目前已是最新版本 ${res.currentVersion}`,
            en: `Already on latest version ${res.currentVersion}`,
            ja: `最新バージョン ${res.currentVersion} です`,
            ko: `최신 버전 ${res.currentVersion}입니다`,
            de: `Bereits aktuell (${res.currentVersion})`,
            fr: `Déjà à jour (${res.currentVersion})`,
            es: `Ya estás en la última versión (${res.currentVersion})`
          })
        );
      }
    } catch (err: any) {
      onNotify(err?.message || 'Check failed', true);
    } finally {
      setChecking(false);
    }
  }

  async function handleApply() {
    setApplying(true);
    try {
      const res = await api.applyUpdate();
      onNotify(
        res.message ||
          tr(lang, {
            zh: '已触发同步，Cloudflare 正在自动重新构建部署',
            'zh-TW': '已觸發同步，Cloudflare 正在自動重新建置部署',
            en: 'Sync triggered; Cloudflare is rebuilding automatically',
            ja: '同期を開始しました。Cloudflare が自動再デプロイします',
            ko: '동기화가 시작되었습니다. Cloudflare가 자동 재배포합니다',
            de: 'Sync gestartet; Cloudflare baut automatisch neu',
            fr: 'Synchronisation lancée ; Cloudflare redéploie automatiquement',
            es: 'Sincronización iniciada; Cloudflare está redesplegando'
          })
      );
    } catch (err: any) {
      onNotify(err?.message || 'Update failed', true);
    } finally {
      setApplying(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-[15px] font-semibold text-[var(--ink)]">
              {tr(lang, {
                zh: '关于',
                'zh-TW': '關於',
                en: 'About',
                ja: '概要',
                ko: '정보',
                de: 'Über',
                fr: 'À propos',
                es: 'Acerca de'
              })}
            </h3>
            <p className="mt-1 text-xs text-[var(--ink-muted)]">
              StarryMail · {info?.currentVersion || 'v1.2.0'} · MIT License
            </p>
          </div>
          <a
            href="https://github.com/kongxin29-a11y/starry-mail"
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--hairline)] bg-[var(--surface-input)] px-3.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--glass-hover)]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>GitHub</span>
          </a>
        </div>
      </div>

      <div className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-[13px] text-[var(--ink-muted)]">
              {tr(lang, {
                zh: `版本 ${info?.currentVersion || 'v1.2.0'}`,
                'zh-TW': `版本 ${info?.currentVersion || 'v1.2.0'}`,
                en: `Version ${info?.currentVersion || 'v1.2.0'}`,
                ja: `バージョン ${info?.currentVersion || 'v1.2.0'}`,
                ko: `버전 ${info?.currentVersion || 'v1.2.0'}`,
                de: `Version ${info?.currentVersion || 'v1.2.0'}`,
                fr: `Version ${info?.currentVersion || 'v1.2.0'}`,
                es: `Versión ${info?.currentVersion || 'v1.2.0'}`
              })}
            </div>
            <h3 className="mt-1 text-base font-semibold text-[var(--ink)]">
              {tr(lang, {
                zh: '检查更新与自动同步',
                'zh-TW': '檢查更新與自動同步',
                en: 'Check for Updates & Auto Sync',
                ja: 'アップデート確認と自動同期',
                ko: '업데이트 확인 및 자동 동기화',
                de: 'Nach Updates suchen & Auto-Sync',
                fr: 'Vérifier les mises à jour',
                es: 'Buscar actualizaciones'
              })}
            </h3>
          </div>
          <button
            type="button"
            disabled={checking}
            onClick={() => void handleCheck()}
            className="flex h-10 items-center gap-2 rounded-full bg-[var(--accent)] px-4 text-[13px] font-medium text-white shadow-sm hover:opacity-95 disabled:opacity-60 cursor-pointer"
          >
            {checking ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            <span>
              {tr(lang, {
                zh: '检查更新',
                'zh-TW': '檢查更新',
                en: 'Check for Updates',
                ja: 'アップデートを確認',
                ko: '업데이트 확인',
                de: 'Nach Updates suchen',
                fr: 'Vérifier',
                es: 'Comprobar'
              })}
            </span>
          </button>
        </div>

        {info && (
          <div className="rounded-2xl border border-[var(--hairline-soft)] bg-[var(--surface-input)] p-4 space-y-3">
            {info.hasUpdate ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-[var(--accent)]">
                  <ArrowUpCircle className="h-5 w-5" />
                  <span>
                    {tr(lang, {
                      zh: `发现新版本 ${info.latestVersion}`,
                      'zh-TW': `發現新版本 ${info.latestVersion}`,
                      en: `New version ${info.latestVersion} available`,
                      ja: `新バージョン ${info.latestVersion} が利用可能です`,
                      ko: `새 버전 ${info.latestVersion} 사용 가능`,
                      de: `Neue Version ${info.latestVersion} verfügbar`,
                      fr: `Nouvelle version ${info.latestVersion} disponible`,
                      es: `Nueva versión ${info.latestVersion} disponible`
                    })}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {info.canAutoSync && (
                    <button
                      type="button"
                      disabled={applying}
                      onClick={() => void handleApply()}
                      className="flex h-9 items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                    >
                      {applying && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      <span>
                        {tr(lang, {
                          zh: '立即更新',
                          'zh-TW': '立即更新',
                          en: 'Update Now',
                          ja: '今すぐ更新',
                          ko: '지금 업데이트',
                          de: 'Jetzt aktualisieren',
                          fr: 'Mettre à jour',
                          es: 'Actualizar ahora'
                        })}
                      </span>
                    </button>
                  )}
                  <a
                    href={info.releaseUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex h-9 items-center gap-1.5 rounded-full border border-[var(--hairline)] px-3.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--glass-hover)]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>{tr(lang, { zh: '查看更新', 'zh-TW': '查看更新', en: 'Release Notes', ja: '詳細を見る', ko: '릴리스 보기', de: 'Details', fr: 'Voir', es: 'Ver notas' })}</span>
                  </a>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-sm text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  {info.checkError
                    ? info.checkError
                    : tr(lang, {
                        zh: `当前已是最新版本 ${info.currentVersion}`,
                        'zh-TW': `目前已是最新版本 ${info.currentVersion}`,
                        en: `Already up to date (${info.currentVersion})`,
                        ja: `最新バージョンです (${info.currentVersion})`,
                        ko: `최신 버전입니다 (${info.currentVersion})`,
                        de: `Aktuell (${info.currentVersion})`,
                        fr: `À jour (${info.currentVersion})`,
                        es: `Actualizado (${info.currentVersion})`
                      })}
                </span>
              </div>
            )}

            {!info.canAutoSync && (
              <p className="text-xs text-[var(--ink-muted)]">
                {tr(lang, {
                  zh: '提示：如需点击「立即更新」自动同步 Fork 并触发 Cloudflare 重新部署，请在 Worker 环境变量中配置 GITHUB_FORK_REPO 与 GITHUB_TOKEN。',
                  'zh-TW': '提示：如需點擊「立即更新」自動同步 Fork 並觸發 Cloudflare 重新部署，請在 Worker 環境變數中設定 GITHUB_FORK_REPO 與 GITHUB_TOKEN。',
                  en: 'Tip: Set GITHUB_FORK_REPO and GITHUB_TOKEN in Cloudflare Worker variables to enable one-click fork sync and auto-redeploy.',
                  ja: 'ヒント：ワンクリック自動同期を有効にするには Worker 環境変数に GITHUB_FORK_REPO と GITHUB_TOKEN を設定してください。',
                  ko: '팁: 원클릭 자동 동기화를 사용하려면 Worker 환경 변수에 GITHUB_FORK_REPO 및 GITHUB_TOKEN을 설정하세요.',
                  de: 'Tipp: Setzen Sie GITHUB_FORK_REPO und GITHUB_TOKEN in den Worker-Variablen für Ein-Klick-Sync.',
                  fr: 'Astuce : définissez GITHUB_FORK_REPO et GITHUB_TOKEN dans les variables du Worker pour la synchro en un clic.',
                  es: 'Consejo: configura GITHUB_FORK_REPO y GITHUB_TOKEN en las variables del Worker para sincronizar en un clic.'
                })}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
