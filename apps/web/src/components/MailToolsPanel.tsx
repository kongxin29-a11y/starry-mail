import { useEffect, useState } from 'react';
import { FileText, Filter, Plus, Trash2 } from 'lucide-react';
import type { MailRuleAction, MailRuleItem, ReplyTemplateItem, UserSummary } from '@starry-mail/shared';
import { getErrorMessage } from '../lib/errors.ts';
import { api } from '../lib/api.ts';
import { tr, useI18n, type AppLang } from '../lib/i18n.tsx';
import { GlassSelect } from './GlassSelect.tsx';
import { GlassTextarea } from './GlassTextarea.tsx';

interface MailToolsPanelProps {
  user: UserSummary;
  isAdmin: boolean;
  section?: 'all' | 'rules' | 'signature';
  onUserUpdated: (user: UserSummary) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

function getActionLabel(action: MailRuleAction, lang: AppLang): string {
  switch (action) {
    case 'mark_read':
      return tr(lang, { zh: '自动已读', 'zh-TW': '自動已讀', en: 'Mark read', ja: '自動既読', ko: '자동 읽음', de: 'Als gelesen', fr: 'Marquer lu', es: 'Marcar leído' });
    case 'star':
      return tr(lang, { zh: '自动标星', 'zh-TW': '自動星號', en: 'Star', ja: '自動スター', ko: '자동 별표', de: 'Markieren', fr: 'Favori', es: 'Destacar' });
    case 'trash':
      return tr(lang, { zh: '移入回收站', 'zh-TW': '移至回收桶', en: 'Move to Trash', ja: 'ゴミ箱へ', ko: '휴지통 이동', de: 'Papierkorb', fr: 'Corbeille', es: 'Papelera' });
    case 'spam':
      return tr(lang, { zh: '标为垃圾', 'zh-TW': '標為垃圾', en: 'Mark Spam', ja: '迷惑メール', ko: '스팸 처리', de: 'Als Spam', fr: 'Spam', es: 'Spam' });
  }
}

function getMatchFieldLabel(field: 'from' | 'subject' | 'alias', lang: AppLang): string {
  switch (field) {
    case 'from':
      return tr(lang, { zh: '发件人包含', 'zh-TW': '寄件人包含', en: 'From contains', ja: '送信元に含む', ko: '보낸사람 포함', de: 'Von enthält', fr: 'De contient', es: 'De contiene' });
    case 'subject':
      return tr(lang, { zh: '主题包含', 'zh-TW': '主旨包含', en: 'Subject contains', ja: '件名に含む', ko: '제목 포함', de: 'Betreff enthält', fr: 'Objet contient', es: 'Asunto contiene' });
    case 'alias':
      return tr(lang, { zh: '收件别名包含', 'zh-TW': '收件別名包含', en: 'Alias contains', ja: '受信アドレスに含む', ko: '별칭 포함', de: 'Alias enthält', fr: 'Alias contient', es: 'Alias contiene' });
  }
}

export function MailToolsPanel({ user, section = 'all', onUserUpdated, onNotify }: MailToolsPanelProps) {
  const { lang } = useI18n();
  const [rules, setRules] = useState<MailRuleItem[]>([]);
  const [ruleField, setRuleField] = useState<'from' | 'subject' | 'alias'>('from');
  const [ruleValue, setRuleValue] = useState('');
  const [ruleAction, setRuleAction] = useState<MailRuleAction>('mark_read');

  const [templates, setTemplates] = useState<ReplyTemplateItem[]>([]);
  const [tplTitle, setTplTitle] = useState('');
  const [tplContent, setTplContent] = useState('');

  const [signature, setSignature] = useState(user.signature || '');
  const [savingSig, setSavingSig] = useState(false);

  useEffect(() => {
    setSignature(user.signature || '');
  }, [user.signature]);

  useEffect(() => {
    void api.getMailRules().then((r) => setRules(r.rules)).catch(() => {});
    void api.getReplyTemplates().then((r) => setTemplates(r.templates)).catch(() => {});
  }, [user.id]);

  async function handleAddRule() {
    if (!ruleValue.trim()) return;
    try {
      const res = await api.createMailRule({
        name: `${getMatchFieldLabel(ruleField, lang)} "${ruleValue.trim()}"`,
        matchField: ruleField,
        matchValue: ruleValue.trim(),
        action: ruleAction
      });
      setRules((prev) => [res.rule, ...prev]);
      setRuleValue('');
      onNotify(tr(lang, { zh: '自动过滤规则已添加', 'zh-TW': '已新增自動過濾規則', en: 'Filter rule added', ja: 'フィルタールールを追加しました', ko: '필터 규칙이 추가되었습니다', de: 'Filterregel hinzugefügt', fr: 'Règle ajoutée', es: 'Regla añadida' }));
    } catch (err: unknown) {
      onNotify(getErrorMessage(err, tr(lang, { zh: '添加失败', 'zh-TW': '新增失敗', en: 'Add failed', ja: '追加に失敗しました', ko: '추가 실패', de: 'Fehler', fr: 'Échec', es: 'Error' })), true);
    }
  }

  async function handleAddTemplate() {
    if (!tplTitle.trim() || !tplContent.trim()) return;
    try {
      const res = await api.createReplyTemplate({ title: tplTitle.trim(), content: tplContent.trim() });
      setTemplates((prev) => [res.template, ...prev]);
      setTplTitle('');
      setTplContent('');
      window.dispatchEvent(new Event('starrymail:templates-changed'));
      onNotify(tr(lang, { zh: '发信模板已保存', 'zh-TW': '已儲存範本', en: 'Template saved', ja: 'テンプレートを保存しました', ko: '템플릿이 저장되었습니다', de: 'Vorlage gespeichert', fr: 'Modèle enregistré', es: 'Plantilla guardada' }));
    } catch (err: unknown) {
      onNotify(getErrorMessage(err, tr(lang, { zh: '保存失败', 'zh-TW': '儲存失敗', en: 'Save failed', ja: '保存に失敗しました', ko: '저장 실패', de: 'Fehler', fr: 'Échec', es: 'Error' })), true);
    }
  }

  async function handleSaveSignature() {
    setSavingSig(true);
    try {
      const res = await api.updateProfile({ signature });
      onUserUpdated(res.user);
      onNotify(tr(lang, { zh: '默认签名已保存', 'zh-TW': '已儲存預設簽名', en: 'Signature saved', ja: '署名を保存しました', ko: '서명이 저장되었습니다', de: 'Signatur gespeichert', fr: 'Signature enregistrée', es: 'Firma guardada' }));
    } catch (err: unknown) {
      onNotify(getErrorMessage(err, tr(lang, { zh: '保存失败', 'zh-TW': '儲存失敗', en: 'Save failed', ja: '保存に失敗しました', ko: '저장 실패', de: 'Fehler', fr: 'Échec', es: 'Error' })), true);
    } finally {
      setSavingSig(false);
    }
  }

  const showRules = section === 'all' || section === 'rules';
  const showSignature = section === 'all' || section === 'signature';

  return (
    <div className="space-y-4">
      {/* Mail Auto Filter Rules */}
      {showRules && (
      <div className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 sm:p-6 space-y-4">
        <div>
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-[var(--accent)]" />
            <h3 className="text-[15px] font-semibold text-[var(--ink)]">
              {tr(lang, { zh: '邮件自动过滤规则', 'zh-TW': '郵件自動過濾規則', en: 'Auto Filter Rules', ja: '自動振り分けルール', ko: '자동 필터 규칙', de: 'Filterregeln', fr: 'Règles de filtrage', es: 'Reglas de filtro' })}
            </h3>
          </div>
          <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
            {tr(lang, { zh: '新邮件到达时自动按发件人、主题或收件别名执行已读、标星、回收站或垃圾分类', 'zh-TW': '新郵件到達時自動依寄件人、主旨或別名執行已讀、星號、回收桶或垃圾分類', en: 'Automatically mark read, star, trash or spam incoming emails matching sender, subject or alias', ja: '受信時に送信元・件名・受信アドレスに応じて自動で既読/スター/ゴミ箱等へ振り分けます', ko: '수신 시 발신자, 제목, 별칭 조건에 따라 자동으로 읽음, 별표, 휴지통, 스팸 처리를 수행합니다', de: 'Eingehende E-Mails automatisch anhand von Absender, Betreff oder Alias sortieren', fr: 'Classer automatiquement les e-mails entrants selon l’expéditeur, l’objet ou l’alias', es: 'Clasificar automáticamente correos entrantes según remitente, asunto o alias' })}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <GlassSelect
            value={ruleField}
            onChange={(v) => setRuleField(v as 'from' | 'subject' | 'alias')}
            size="sm"
            minMenuWidth={142}
            ariaLabel={tr(lang, { zh: '匹配字段', 'zh-TW': '比對欄位', en: 'Match field', ja: '対象項目', ko: '일치 필드', de: 'Feld', fr: 'Champ', es: 'Campo' })}
            options={[
              { value: 'from', label: getMatchFieldLabel('from', lang) },
              { value: 'subject', label: getMatchFieldLabel('subject', lang) },
              { value: 'alias', label: getMatchFieldLabel('alias', lang) }
            ]}
          />
          <input
            type="text"
            value={ruleValue}
            onChange={(e) => setRuleValue(e.target.value)}
            placeholder={tr(lang, { zh: '关键词，如 newsletter / github', 'zh-TW': '關鍵字，如 newsletter / github', en: 'Keyword, e.g. newsletter / github', ja: 'キーワード（例: github）', ko: '키워드 (예: newsletter)', de: 'Stichwort, z. B. github', fr: 'Mot-clé, ex. github', es: 'Palabra clave, ej. github' })}
            className="h-9 min-w-[180px] flex-1 rounded-full border border-[var(--hairline)] bg-[var(--surface-input)] px-3.5 text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
          />
          <GlassSelect
            value={ruleAction}
            onChange={(v) => setRuleAction(v as MailRuleAction)}
            size="sm"
            minMenuWidth={132}
            ariaLabel={tr(lang, { zh: '执行动作', 'zh-TW': '執行動作', en: 'Action', ja: '実行アクション', ko: '실행 작업', de: 'Aktion', fr: 'Action', es: 'Acción' })}
            options={[
              { value: 'mark_read', label: getActionLabel('mark_read', lang) },
              { value: 'star', label: getActionLabel('star', lang) },
              { value: 'trash', label: getActionLabel('trash', lang) },
              { value: 'spam', label: getActionLabel('spam', lang) }
            ]}
          />
          <button
            type="button"
            onClick={() => void handleAddRule()}
            className="inline-flex h-9 items-center gap-1 rounded-full bg-[var(--accent)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{tr(lang, { zh: '添加规则', 'zh-TW': '新增規則', en: 'Add rule', ja: 'ルール追加', ko: '규칙 추가', de: 'Regel hinzufügen', fr: 'Ajouter', es: 'Añadir' })}</span>
          </button>
        </div>
        {rules.length > 0 && (
          <div className="divide-y divide-[var(--hairline-soft)] rounded-2xl border border-[var(--hairline-soft)]">
            {rules.map((rule) => (
              <div key={rule.id} className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                <div className="min-w-0 flex-1">
                  <span className="font-medium text-[var(--ink)]">{getMatchFieldLabel(rule.matchField, lang)} </span>
                  <span className="rounded bg-[var(--surface-chip)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--accent)]">
                    {rule.matchValue}
                  </span>
                  <span className="mx-1.5 text-[var(--ink-muted)]">→</span>
                  <span className="font-semibold text-[var(--emerald)]">{getActionLabel(rule.action, lang)}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      const prevEnabled = rule.enabled;
                      const next = !prevEnabled;
                      setRules((prev) => prev.map((r) => (r.id === rule.id ? { ...r, enabled: next } : r)));
                      try {
                        await api.toggleMailRule(rule.id, next);
                      } catch (err: unknown) {
                        setRules((prev) => prev.map((r) => (r.id === rule.id ? { ...r, enabled: prevEnabled } : r)));
                        onNotify(getErrorMessage(err, tr(lang, { zh: '操作失败', 'zh-TW': '操作失敗', en: 'Action failed', ja: '操作に失敗しました', ko: '작업 실패', de: 'Fehlgeschlagen', fr: 'Échec', es: 'Error' })), true);
                      }
                    }}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold cursor-pointer ${
                      rule.enabled ? 'bg-[var(--emerald-soft)] text-[var(--emerald)]' : 'bg-[var(--surface-chip)] text-[var(--ink-muted)]'
                    }`}
                  >
                    {rule.enabled
                      ? tr(lang, { zh: '已启用', 'zh-TW': '已啟用', en: 'Active', ja: '有効', ko: '활성', de: 'Aktiv', fr: 'Actif', es: 'Activo' })
                      : tr(lang, { zh: '已停用', 'zh-TW': '已停用', en: 'Paused', ja: '停止中', ko: '중지됨', de: 'Pausiert', fr: 'En pause', es: 'Pausado' })}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const target = rule;
                      setRules((prev) => prev.filter((r) => r.id !== target.id));
                      try {
                        await api.deleteMailRule(target.id);
                      } catch (err: unknown) {
                        setRules((prev) => (prev.some((r) => r.id === target.id) ? prev : [target, ...prev]));
                        onNotify(getErrorMessage(err, tr(lang, { zh: '删除失败', 'zh-TW': '刪除失敗', en: 'Delete failed', ja: '削除に失敗しました', ko: '삭제 실패', de: 'Löschen fehlgeschlagen', fr: 'Échec', es: 'Error al eliminar' })), true);
                      }
                    }}
                    className="text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      )}

      {/* Personal Signature & Reply Templates */}
      {showSignature && (
        <div className="space-y-5">
          <div className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 sm:p-6 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-[var(--accent)]" />
                  <h3 className="text-[15px] font-semibold text-[var(--ink)]">
                    {tr(lang, { zh: '默认发信签名', 'zh-TW': '預設寄信簽名', en: 'Default Signature', ja: 'デフォルト署名', ko: '기본 서명', de: 'Standardsignatur', fr: 'Signature par défaut', es: 'Firma predeterminada' })}
                  </h3>
                </div>
                <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                  {tr(lang, { zh: '新建、回复或转发邮件时自动附在正文末尾，可随时在写信框里临时修改', 'zh-TW': '撰寫、回覆或轉寄郵件時自動附在正文末尾，可隨時於寫信框修改', en: 'Automatically appended when composing, replying or forwarding emails', ja: '新規作成・返信・転送時に本文末尾へ自動挿入されます', ko: '새 메일 작성, 답장 또는 전달 시 본문 끝에 자동으로 추가됩니다', de: 'Wird beim Verfassen, Antworten oder Weiterleiten automatisch angehängt', fr: 'Ajoutée automatiquement lors de la rédaction ou réponse', es: 'Se añade automáticamente al redactar, responder o reenviar' })}
                </p>
              </div>
              <button
                type="button"
                disabled={savingSig}
                onClick={() => void handleSaveSignature()}
                className="inline-flex h-8 shrink-0 items-center rounded-full bg-[var(--accent)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50 cursor-pointer"
              >
                {tr(lang, { zh: '保存签名', 'zh-TW': '儲存簽名', en: 'Save', ja: '保存', ko: '저장', de: 'Speichern', fr: 'Enregistrer', es: 'Guardar' })}
              </button>
            </div>
            <GlassTextarea
              rows={3}
              value={signature}
              onChange={(e) => setSignature(e.target.value)}
              placeholder={tr(lang, { zh: '写信时自动附加的默认签名...', 'zh-TW': '寫信時自動附加的預設簽名...', en: 'Default email signature...', ja: 'デフォルトの署名を入力...', ko: '기본 이메일 서명 입력...', de: 'Standardsignatur eingeben...', fr: 'Signature par défaut...', es: 'Firma predeterminada...' })}
              className="w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3.5 py-2.5 text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 sm:p-6 space-y-3.5">
            <div>
              <h3 className="text-[15px] font-semibold text-[var(--ink)]">
                {tr(lang, { zh: '常用回复模板', 'zh-TW': '常用回覆範本', en: 'Reply Templates', ja: '返信テンプレート', ko: '답장 템플릿', de: 'Antwortvorlagen', fr: 'Modèles de réponse', es: 'Plantillas de respuesta' })}
              </h3>
              <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                {tr(lang, { zh: '保存后可在写信窗「模板」下拉里一键插入，跨设备云端同步', 'zh-TW': '儲存後可於寫信視窗「範本」選單一鍵插入，跨裝置同步', en: 'Insert quickly from the Composer template menu, synced across devices', ja: '作成画面のテンプレートメニューからワンクリック挿入、クラウド同期対応', ko: '작성 창의 템플릿 메뉴에서 한 번에 삽입할 수 있으며 기기 간 동기화됩니다', de: 'Schnell über das Vorlagen-Menü im Editor einfügen', fr: 'Insérer rapidement depuis le menu Modèles du compositeur', es: 'Inserta rápido desde el menú de plantillas del redactor' })}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={tplTitle}
                onChange={(e) => setTplTitle(e.target.value)}
                placeholder={tr(lang, { zh: '模板标题', 'zh-TW': '範本標題', en: 'Template title', ja: 'テンプレート名', ko: '템플릿 제목', de: 'Titel', fr: 'Titre', es: 'Título' })}
                className="h-9 w-40 rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
              />
              <input
                type="text"
                value={tplContent}
                onChange={(e) => setTplContent(e.target.value)}
                placeholder={tr(lang, { zh: '模板正文...', 'zh-TW': '範本內容...', en: 'Template content...', ja: '本文...', ko: '템플릿 내용...', de: 'Inhalt...', fr: 'Contenu...', es: 'Contenido...' })}
                className="h-9 min-w-[200px] flex-1 rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
              />
              <button
                type="button"
                onClick={() => void handleAddTemplate()}
                className="liquid-pill inline-flex h-9 shrink-0 items-center gap-1 rounded-xl px-3.5 text-xs font-semibold text-[var(--accent)] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{tr(lang, { zh: '新增模板', 'zh-TW': '新增範本', en: 'Add template', ja: '追加', ko: '추가', de: 'Hinzufügen', fr: 'Ajouter', es: 'Añadir' })}</span>
              </button>
            </div>
            {templates.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--hairline)] px-4 py-4 text-center text-xs text-[var(--ink-muted)]">
                {tr(lang, { zh: '暂未创建云端回复模板', 'zh-TW': '尚未建立雲端回覆範本', en: 'No cloud reply templates yet', ja: 'クラウドテンプレートはまだありません', ko: '저장된 클라우드 템플릿이 없습니다', de: 'Noch keine Vorlagen erstellt', fr: 'Aucun modèle enregistré', es: 'Aún no hay plantillas guardadas' })}
              </div>
            ) : (
              <div className="max-h-48 divide-y divide-[var(--hairline-soft)] overflow-y-auto thin-scroll rounded-xl border border-[var(--hairline-soft)]">
                {templates.map((tpl) => (
                  <div key={tpl.id} className="flex items-start justify-between gap-2 px-3.5 py-2.5 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-[var(--ink)]">{tpl.title}</div>
                      <div className="mt-0.5 truncate text-[var(--ink-muted)]">{tpl.content}</div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const target = tpl;
                        setTemplates((prev) => prev.filter((t) => t.id !== target.id));
                        try {
                          await api.deleteReplyTemplate(target.id);
                          window.dispatchEvent(new Event('starrymail:templates-changed'));
                        } catch (err: unknown) {
                          setTemplates((prev) => (prev.some((t) => t.id === target.id) ? prev : [target, ...prev]));
                          onNotify(getErrorMessage(err, tr(lang, { zh: '删除失败', 'zh-TW': '刪除失敗', en: 'Delete failed', ja: '削除に失敗しました', ko: '삭제 실패', de: 'Löschen fehlgeschlagen', fr: 'Échec', es: 'Error al eliminar' })), true);
                        }
                      }}
                      className="shrink-0 text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
