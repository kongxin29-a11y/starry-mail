import { Component, StrictMode, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { I18nProvider, getSavedLang, preloadSavedLang, tr } from './lib/i18n.tsx';
import { GlassDialogHost } from './components/GlassDialog.tsx';
import { App } from './App.tsx';

class AppErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean; message: string }> {
  state = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected rendering error' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('StarryMail UI error boundary:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      const lang = getSavedLang();
      return (
        <div className="flex h-full w-full items-center justify-center p-6 text-center">
          <div className="liquid-sheet max-w-md space-y-3 rounded-[24px] p-6">
            <h1 className="text-lg font-semibold text-[var(--ink)]">
              {tr(lang, {
                zh: '页面渲染出现异常',
                'zh-TW': '頁面渲染發生異常',
                en: 'Unexpected UI Error',
                ja: '画面の表示中にエラーが発生しました',
                ko: '화면 렌더링 오류가 발생했습니다',
                de: 'Unerwarteter Darstellungsfehler',
                fr: 'Erreur d’affichage inattendue',
                es: 'Error inesperado de interfaz'
              })}
            </h1>
            <p className="break-words text-xs text-[var(--ink-muted)]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex h-9 items-center justify-center rounded-full bg-[var(--accent)] px-5 text-xs font-semibold text-white cursor-pointer"
            >
              {tr(lang, {
                zh: '刷新页面',
                'zh-TW': '重新整理頁面',
                en: 'Reload Page',
                ja: 'ページを再読み込み',
                ko: '페이지 새로고침',
                de: 'Seite neu laden',
                fr: 'Recharger la page',
                es: 'Recargar página'
              })}
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

if ('serviceWorker' in navigator && !['localhost', '127.0.0.1'].includes(window.location.hostname)) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

void preloadSavedLang().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <AppErrorBoundary>
        <I18nProvider>
          <App />
          <GlassDialogHost />
        </I18nProvider>
      </AppErrorBoundary>
    </StrictMode>
  );
});
