import { useEffect, useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import {
  Check,
  Copy,
  Download,
  MapPin,
  Monitor,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  X
} from 'lucide-react';
import type { AuditLogItem } from '@starry-mail/shared';
import { getErrorMessage } from '../lib/errors.ts';
import { api } from '../lib/api.ts';
import { copyText } from '../lib/format.ts';
import { downloadXlsx } from '../lib/xlsx-export.ts';
import { GlassCheckbox } from './GlassCheckbox.tsx';
import { INTL_LOCALES, localizeAuditDetail, localizeAuditTarget, localizeGeoLocation, tr, useI18n, type AppLang, type MultiLangMap } from '../lib/i18n.tsx';

interface AuditLogsPanelProps {
  logs: AuditLogItem[];
  loading: boolean;
  retentionDays?: number;
  onRefresh: () => void;
  onLogsChange: Dispatch<SetStateAction<AuditLogItem[]>>;
  onMutatingChange?: (mutating: boolean) => void;
  onNotify: (msg: string, isError?: boolean) => void;
  fallbackErrorText: string;
}

type AuditGroup = 'auth' | 'mail' | 'admin';
type AuditLevel = 'info' | 'success' | 'warn' | 'risk';

const AUDIT_ACTION_META: Record<
  string,
  { labels: MultiLangMap; group: AuditGroup; level: AuditLevel; dotColor: string; textTone: string }
> = {
  'admin.login': { labels: { zh: '管理员登录', 'zh-TW': '管理員登入', en: 'Admin Sign In', ja: '管理者ログイン', ko: '관리자 로그인', de: 'Admin-Anmeldung', fr: 'Connexion admin', es: 'Acceso admin' }, group: 'auth', level: 'info', dotColor: 'bg-[var(--accent)]', textTone: 'text-[var(--accent)]' },
  'user.login': { labels: { zh: '用户登录', 'zh-TW': '使用者登入', en: 'User Sign In', ja: 'ユーザーログイン', ko: '사용자 로그인', de: 'Anmeldung', fr: 'Connexion', es: 'Inicio de sesión' }, group: 'auth', level: 'info', dotColor: 'bg-[var(--accent)]', textTone: 'text-[var(--accent)]' },
  'login.failed': { labels: { zh: '登录失败', 'zh-TW': '登入失敗', en: 'Login Failed', ja: 'ログイン失敗', ko: '로그인 실패', de: 'Anmeldung fehlgeschlagen', fr: 'Échec connexion', es: 'Error de acceso' }, group: 'auth', level: 'risk', dotColor: 'bg-[var(--danger)]', textTone: 'text-[var(--danger)]' },
  'user.register': { labels: { zh: '用户注册', 'zh-TW': '使用者註冊', en: 'User Sign Up', ja: '新規登録', ko: '회원가입', de: 'Registrierung', fr: 'Inscription', es: 'Registro' }, group: 'auth', level: 'success', dotColor: 'bg-[var(--emerald)]', textTone: 'text-[var(--emerald)]' },
  'user.profile_update': { labels: { zh: '修改资料', 'zh-TW': '修改資料', en: 'Profile Updated', ja: 'プロフィール更新', ko: '프로필 수정', de: 'Profil aktualisiert', fr: 'Profil modifié', es: 'Perfil actualizado' }, group: 'auth', level: 'info', dotColor: 'bg-[var(--ink-muted)]', textTone: 'text-[var(--ink-secondary)]' },
  'user.password_change': { labels: { zh: '修改密码', 'zh-TW': '變更密碼', en: 'Password Changed', ja: 'パスワード変更', ko: '비밀번호 변경', de: 'Passwort geändert', fr: 'Mot de passe modifié', es: 'Contraseña cambiada' }, group: 'auth', level: 'warn', dotColor: 'bg-[var(--amber)]', textTone: 'text-[var(--amber)]' },
  'user.logout_all': { labels: { zh: '下线全部设备', 'zh-TW': '登出全部裝置', en: 'Sign Out All', ja: '全端末ログアウト', ko: '모든 기기 로그아웃', de: 'Alle abmelden', fr: 'Déconnexion totale', es: 'Cerrar sesiones' }, group: 'auth', level: 'warn', dotColor: 'bg-[var(--amber)]', textTone: 'text-[var(--amber)]' },
  'user.self_delete': { labels: { zh: '注销账号', 'zh-TW': '註銷帳號', en: 'Account Deleted', ja: 'アカウント削除', ko: '계정 탈퇴', de: 'Konto gelöscht', fr: 'Compte supprimé', es: 'Cuenta eliminada' }, group: 'auth', level: 'risk', dotColor: 'bg-[var(--danger)]', textTone: 'text-[var(--danger)]' },
  'alias.create': { labels: { zh: '创建副邮箱', 'zh-TW': '建立副信箱', en: 'Alias Created', ja: 'サブメール作成', ko: '보조 메일 생성', de: 'Alias erstellt', fr: 'Alias créé', es: 'Alias creado' }, group: 'mail', level: 'success', dotColor: 'bg-[var(--emerald)]', textTone: 'text-[var(--emerald)]' },
  'alias.update': { labels: { zh: '编辑副邮箱', 'zh-TW': '編輯副信箱', en: 'Alias Updated', ja: 'サブメール更新', ko: '보조 메일 수정', de: 'Alias bearbeitet', fr: 'Alias modifié', es: 'Alias actualizado' }, group: 'mail', level: 'info', dotColor: 'bg-[var(--ink-muted)]', textTone: 'text-[var(--ink-secondary)]' },
  'alias.delete': { labels: { zh: '删除副邮箱', 'zh-TW': '刪除副信箱', en: 'Alias Deleted', ja: 'サブメール削除', ko: '보조 메일 삭제', de: 'Alias gelöscht', fr: 'Alias supprimé', es: 'Alias eliminado' }, group: 'mail', level: 'risk', dotColor: 'bg-[var(--danger)]', textTone: 'text-[var(--danger)]' },
  'email.send': { labels: { zh: '发送邮件', 'zh-TW': '寄出郵件', en: 'Email Sent', ja: 'メール送信', ko: '메일 발송', de: 'E-Mail gesendet', fr: 'E-mail envoyé', es: 'Correo enviado' }, group: 'mail', level: 'info', dotColor: 'bg-[var(--accent)]', textTone: 'text-[var(--accent)]' },
  'email.trash': { labels: { zh: '移入回收站', 'zh-TW': '移至回收桶', en: 'Moved to Trash', ja: 'ゴミ箱へ移動', ko: '휴지통 이동', de: 'In Papierkorb', fr: 'Mis à la corbeille', es: 'Movido a papelera' }, group: 'mail', level: 'warn', dotColor: 'bg-[var(--amber)]', textTone: 'text-[var(--amber)]' },
  'email.restore': { labels: { zh: '恢复邮件', 'zh-TW': '還原郵件', en: 'Email Restored', ja: 'メール復元', ko: '메일 복구', de: 'Wiederhergestellt', fr: 'Restauré', es: 'Restaurado' }, group: 'mail', level: 'success', dotColor: 'bg-[var(--emerald)]', textTone: 'text-[var(--emerald)]' },
  'email.permanent_delete': { labels: { zh: '彻底删除', 'zh-TW': '永久刪除', en: 'Permanently Deleted', ja: '完全削除', ko: '영구 삭제', de: 'Endgültig gelöscht', fr: 'Supprimé', es: 'Eliminado' }, group: 'mail', level: 'risk', dotColor: 'bg-[var(--danger)]', textTone: 'text-[var(--danger)]' },
  'email.empty_trash': { labels: { zh: '清空回收站', 'zh-TW': '清空回收桶', en: 'Trash Emptied', ja: 'ゴミ箱を空に', ko: '휴지통 비우기', de: 'Papierkorb geleert', fr: 'Corbeille vidée', es: 'Papelera vaciada' }, group: 'mail', level: 'risk', dotColor: 'bg-[var(--danger)]', textTone: 'text-[var(--danger)]' },
  'email.cleanup': { labels: { zh: '批量清理邮件', 'zh-TW': '批次清理郵件', en: 'Bulk Email Cleanup', ja: 'メール一括削除', ko: '메일 일괄 정리', de: 'Massenbereinigung', fr: 'Nettoyage en masse', es: 'Limpieza masiva' }, group: 'admin', level: 'risk', dotColor: 'bg-[var(--danger)]', textTone: 'text-[var(--danger)]' },
  'settings.update': { labels: { zh: '修改系统设置', 'zh-TW': '更新系統設定', en: 'Settings Updated', ja: 'システム設定更新', ko: '시스템 설정 변경', de: 'Einstellungen geändert', fr: 'Paramètres mis à jour', es: 'Ajustes actualizados' }, group: 'admin', level: 'warn', dotColor: 'bg-[var(--amber)]', textTone: 'text-[var(--amber)]' },
  'role.create': { labels: { zh: '新建身份组', 'zh-TW': '新增身分群組', en: 'Role Created', ja: 'ロール作成', ko: '역할 생성', de: 'Rolle erstellt', fr: 'Rôle créé', es: 'Rol creado' }, group: 'admin', level: 'success', dotColor: 'bg-[var(--emerald)]', textTone: 'text-[var(--emerald)]' },
  'role.update': { labels: { zh: '修改身份组', 'zh-TW': '更新身分群組', en: 'Role Updated', ja: 'ロール更新', ko: '역할 수정', de: 'Rolle aktualisiert', fr: 'Rôle modifié', es: 'Rol actualizado' }, group: 'admin', level: 'info', dotColor: 'bg-[var(--accent)]', textTone: 'text-[var(--accent)]' },
  'role.default': { labels: { zh: '设默认身份组', 'zh-TW': '設為預設群組', en: 'Default Role Set', ja: '既定ロール設定', ko: '기본 역할 설정', de: 'Standardrolle gesetzt', fr: 'Rôle par défaut', es: 'Rol predeterminado' }, group: 'admin', level: 'info', dotColor: 'bg-[var(--accent)]', textTone: 'text-[var(--accent)]' },
  'role.delete': { labels: { zh: '删除身份组', 'zh-TW': '刪除身分群組', en: 'Role Deleted', ja: 'ロール削除', ko: '역할 삭제', de: 'Rolle gelöscht', fr: 'Rôle supprimé', es: 'Rol eliminado' }, group: 'admin', level: 'risk', dotColor: 'bg-[var(--danger)]', textTone: 'text-[var(--danger)]' },
  'user.create': { labels: { zh: '创建用户', 'zh-TW': '建立使用者', en: 'User Created', ja: 'ユーザー作成', ko: '사용자 생성', de: 'Benutzer erstellt', fr: 'Utilisateur créé', es: 'Usuario creado' }, group: 'admin', level: 'success', dotColor: 'bg-[var(--emerald)]', textTone: 'text-[var(--emerald)]' },
  'user.update': { labels: { zh: '修改用户', 'zh-TW': '修改使用者', en: 'User Updated', ja: 'ユーザー更新', ko: '사용자 수정', de: 'Benutzer aktualisiert', fr: 'Utilisateur modifié', es: 'Usuario actualizado' }, group: 'admin', level: 'warn', dotColor: 'bg-[var(--amber)]', textTone: 'text-[var(--amber)]' },
  'user.delete': { labels: { zh: '删除用户', 'zh-TW': '刪除使用者', en: 'User Deleted', ja: 'ユーザー削除', ko: '사용자 삭제', de: 'Benutzer gelöscht', fr: 'Utilisateur supprimé', es: 'Usuario eliminado' }, group: 'admin', level: 'risk', dotColor: 'bg-[var(--danger)]', textTone: 'text-[var(--danger)]' },
  'user.batch_delete': { labels: { zh: '批量删用户', 'zh-TW': '批次刪除使用者', en: 'Batch User Delete', ja: 'ユーザー一括削除', ko: '사용자 일괄 삭제', de: 'Massenlöschung', fr: 'Suppression lot', es: 'Eliminación lote' }, group: 'admin', level: 'risk', dotColor: 'bg-[var(--danger)]', textTone: 'text-[var(--danger)]' },
  'user.reset_quota': { labels: { zh: '重置发信额度', 'zh-TW': '重設寄信額度', en: 'Quota Reset', ja: '送信枠リセット', ko: '발송 한도 초기화', de: 'Kontingent zurückgesetzt', fr: 'Quota réinitialisé', es: 'Cuota reiniciada' }, group: 'admin', level: 'warn', dotColor: 'bg-[var(--amber)]', textTone: 'text-[var(--amber)]' },
  'user.alias_delete': { labels: { zh: '删用户副邮箱', 'zh-TW': '刪使用者副信箱', en: 'User Alias Deleted', ja: '他ユーザー別名削除', ko: '사용자 별칭 삭제', de: 'Benutzer-Alias gelöscht', fr: 'Alias utilisateur supprimé', es: 'Alias usuario eliminado' }, group: 'admin', level: 'risk', dotColor: 'bg-[var(--danger)]', textTone: 'text-[var(--danger)]' },
  'invite.create': { labels: { zh: '创建注册密钥', 'zh-TW': '建立註冊金鑰', en: 'Invite Key Created', ja: '招待キー作成', ko: '초대 키 생성', de: 'Einladung erstellt', fr: 'Invitation créée', es: 'Invitación creada' }, group: 'admin', level: 'success', dotColor: 'bg-[var(--emerald)]', textTone: 'text-[var(--emerald)]' },
  'invite.delete': { labels: { zh: '删除注册密钥', 'zh-TW': '刪除註冊金鑰', en: 'Invite Key Deleted', ja: '招待キー削除', ko: '초대 키 삭제', de: 'Einladung gelöscht', fr: 'Invitation supprimée', es: 'Invitación eliminada' }, group: 'admin', level: 'risk', dotColor: 'bg-[var(--danger)]', textTone: 'text-[var(--danger)]' },
  'invite.cleanup': { labels: { zh: '清理注册密钥', 'zh-TW': '清理註冊金鑰', en: 'Invite Keys Cleaned', ja: '招待キー整理', ko: '초대 키 정리', de: 'Einladungen bereinigt', fr: 'Invitations nettoyées', es: 'Invitaciones limpiadas' }, group: 'admin', level: 'warn', dotColor: 'bg-[var(--amber)]', textTone: 'text-[var(--amber)]' },
  'api_key.create': { labels: { zh: '创建 API Key', 'zh-TW': '建立 API Key', en: 'API Key Created', ja: 'API Key 作成', ko: 'API Key 생성', de: 'API-Schlüssel erstellt', fr: 'Clé API créée', es: 'Clave API creada' }, group: 'auth', level: 'warn', dotColor: 'bg-[var(--amber)]', textTone: 'text-[var(--amber)]' },
  'api_key.revoke': { labels: { zh: '吊销 API Key', 'zh-TW': '撤銷 API Key', en: 'API Key Revoked', ja: 'API Key 失効', ko: 'API Key 폐기', de: 'API-Schlüssel widerrufen', fr: 'Clé API révoquée', es: 'Clave API revocada' }, group: 'auth', level: 'risk', dotColor: 'bg-[var(--danger)]', textTone: 'text-[var(--danger)]' },
  'api_key.delete': { labels: { zh: '彻底删除 API Key', 'zh-TW': '徹底刪除 API Key', en: 'API Key Deleted', ja: 'API Key 完全削除', ko: 'API Key 영구 삭제', de: 'API-Schlüssel gelöscht', fr: 'Clé API supprimée', es: 'Clave API eliminada' }, group: 'auth', level: 'risk', dotColor: 'bg-[var(--danger)]', textTone: 'text-[var(--danger)]' },
  'public.token': { labels: { zh: '签发 API Token', 'zh-TW': '簽發 API Token', en: 'API Token Issued', ja: 'API トークン発行', ko: 'API 토큰 발급', de: 'API-Token ausgestellt', fr: 'Jeton API émis', es: 'Token API emitido' }, group: 'auth', level: 'info', dotColor: 'bg-[var(--accent)]', textTone: 'text-[var(--accent)]' },
  'user.password_reset': { labels: { zh: '重置登录密码', 'zh-TW': '重設登入密碼', en: 'Password Reset', ja: 'パスワード再設定', ko: '비밀번호 재설정', de: 'Passwort zurückgesetzt', fr: 'Mot de passe réinitialisé', es: 'Contraseña restablecida' }, group: 'auth', level: 'warn', dotColor: 'bg-[var(--amber)]', textTone: 'text-[var(--amber)]' },
  'user.recovery_email': { labels: { zh: '修改备用邮箱', 'zh-TW': '修改備用信箱', en: 'Recovery Email Updated', ja: '予備メール更新', ko: '복구 이메일 변경', de: 'Wiederherstellungs-E-Mail', fr: 'E-mail de secours', es: 'Correo de recuperación' }, group: 'auth', level: 'warn', dotColor: 'bg-[var(--amber)]', textTone: 'text-[var(--amber)]' },
  'user.recovery_code': { labels: { zh: '生成恢复码', 'zh-TW': '產生恢復碼', en: 'Recovery Code Generated', ja: 'リカバリーコード生成', ko: '복구 코드 생성', de: 'Wiederherstellungscode', fr: 'Code de récupération', es: 'Código de recuperación' }, group: 'auth', level: 'warn', dotColor: 'bg-[var(--amber)]', textTone: 'text-[var(--amber)]' },
  'user.totp_enable': { labels: { zh: '开启两步验证', 'zh-TW': '開啟兩步驟驗證', en: '2FA Enabled', ja: '二段階認証有効', ko: '2단계 인증 켜짐', de: '2FA aktiviert', fr: '2FA activée', es: '2FA activada' }, group: 'auth', level: 'success', dotColor: 'bg-[var(--emerald)]', textTone: 'text-[var(--emerald)]' },
  'user.totp_disable': { labels: { zh: '关闭两步验证', 'zh-TW': '關閉兩步驟驗證', en: '2FA Disabled', ja: '二段階認証無効', ko: '2단계 인증 꺼짐', de: '2FA deaktiviert', fr: '2FA désactivée', es: '2FA desactivada' }, group: 'auth', level: 'risk', dotColor: 'bg-[var(--danger)]', textTone: 'text-[var(--danger)]' }
};

function getAuditMeta(action: string, lang: AppLang) {
  const entry = AUDIT_ACTION_META[action];
  if (entry) {
    return {
      label: tr(lang, entry.labels),
      group: entry.group,
      level: entry.level,
      dotColor: entry.dotColor,
      textTone: entry.textTone
    };
  }
  return {
    label: action,
    group: (action.startsWith('admin.') || action.startsWith('settings.') || action.startsWith('user.')
      ? 'admin'
      : 'mail') as AuditGroup,
    level: 'info' as AuditLevel,
    dotColor: 'bg-[var(--accent)]',
    textTone: 'text-[var(--accent)]'
  };
}

function formatAuditTime(iso: string, lang: AppLang): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat(INTL_LOCALES[lang] || 'zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).format(d);
}

export function AuditLogsPanel({
  logs,
  loading,
  retentionDays = 7,
  onRefresh,
  onLogsChange,
  onMutatingChange,
  onNotify,
  fallbackErrorText
}: AuditLogsPanelProps) {
  const { lang } = useI18n();
  const [groupFilter, setGroupFilter] = useState<'all' | 'auth' | 'mail' | 'admin' | 'risk'>('all');
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [copiedIpKey, setCopiedIpKey] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.length === 0) return prev;
      const alive = new Set(logs.map((item) => item.id));
      const next = prev.filter((id) => alive.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [logs]);

  const stats = useMemo(() => {
    let authCount = 0;
    let mailCount = 0;
    let adminCount = 0;
    let riskCount = 0;
    const ips = new Set<string>();
    for (const log of logs) {
      const meta = getAuditMeta(log.action, lang);
      if (meta.group === 'auth') authCount++;
      else if (meta.group === 'mail') mailCount++;
      else adminCount++;
      if (meta.level === 'risk') riskCount++;
      if (log.ip) ips.add(log.ip);
    }
    return { total: logs.length, authCount, mailCount, adminCount, riskCount, uniqueIps: ips.size };
  }, [logs, lang]);

  const filteredLogs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return logs.filter((log) => {
      const meta = getAuditMeta(log.action, lang);
      const geoDisplay = localizeGeoLocation(log.ipLocation, lang);
      if (groupFilter === 'risk') {
        if (meta.level !== 'risk') return false;
      } else if (groupFilter !== 'all' && meta.group !== groupFilter) {
        return false;
      }
      if (!q) return true;
      const localizedDetail = localizeAuditDetail(log.detail, lang);
      return (
        log.actorEmail.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        meta.label.toLowerCase().includes(q) ||
        (log.target || '').toLowerCase().includes(q) ||
        (log.detail || '').toLowerCase().includes(q) ||
        localizedDetail.toLowerCase().includes(q) ||
        (log.ip || '').toLowerCase().includes(q) ||
        (log.ipLocation || '').toLowerCase().includes(q) ||
        geoDisplay.toLowerCase().includes(q) ||
        (log.userAgent || '').toLowerCase().includes(q)
      );
    });
  }, [logs, groupFilter, query, lang]);

  const allFilteredSelected =
    filteredLogs.length > 0 && filteredLogs.every((log) => selectedIds.includes(log.id));

  async function handleCopyIp(ip: string, rowId: number) {
    if (!ip) return;
    const ok = await copyText(ip);
    if (ok) {
      const key = `${rowId}-${ip}`;
      setCopiedIpKey(key);
      onNotify(`${tr(lang, { zh: '已复制 IP：', 'zh-TW': '已複製 IP：', en: 'Copied IP: ', ja: 'IPをコピー: ', ko: 'IP 복사됨: ', de: 'IP kopiert: ', fr: 'IP copiée : ', es: 'IP copiada: ' })}${ip}`);
      window.setTimeout(() => setCopiedIpKey((prev) => (prev === key ? null : prev)), 1300);
    } else {
      onNotify(tr(lang, { zh: '复制失败', 'zh-TW': '複製失敗', en: 'Copy failed', ja: 'コピー失敗', ko: '복사 실패', de: 'Kopieren fehlgeschlagen', fr: 'Échec de copie', es: 'Error al copiar' }), true);
    }
  }

  async function handleDeleteSingle(id: number) {
    const target = logs.find((item) => item.id === id);
    onMutatingChange?.(true);
    onLogsChange((prev) => prev.filter((item) => item.id !== id));
    setSelectedIds((cur) => cur.filter((x) => x !== id));
    if (expandedId === id) setExpandedId(null);
    try {
      await api.adminDeleteAuditLog(id);
      onNotify(tr(lang, { zh: '已删除该条日志', 'zh-TW': '已刪除該筆日誌', en: 'Log entry deleted', ja: 'ログを削除しました', ko: '로그가 삭제되었습니다', de: 'Eintrag gelöscht', fr: 'Entrée supprimée', es: 'Registro eliminado' }));
    } catch (err: unknown) {
      if (target) {
        onLogsChange((prev) => (prev.some((item) => item.id === target.id) ? prev : [target, ...prev].sort((a, b) => b.id - a.id)));
      }
      onNotify(getErrorMessage(err, fallbackErrorText), true);
    } finally {
      onMutatingChange?.(false);
    }
  }

  async function handleBatchDelete() {
    if (selectedIds.length === 0) return;
    const idSet = new Set(selectedIds);
    const ids = [...selectedIds];
    const removedRows = logs.filter((item) => idSet.has(item.id));
    onMutatingChange?.(true);
    onLogsChange((prev) => prev.filter((item) => !idSet.has(item.id)));
    setSelectedIds([]);
    try {
      await api.adminBatchDeleteAuditLogs(ids);
      onNotify(tr(lang, { zh: `已删除 ${ids.length} 条日志`, 'zh-TW': `已刪除 ${ids.length} 筆日誌`, en: `Deleted ${ids.length} log(s)`, ja: `${ids.length} 件のログを削除しました`, ko: `${ids.length}개의 로그가 삭제되었습니다`, de: `${ids.length} Einträge gelöscht`, fr: `${ids.length} entrées supprimées`, es: `${ids.length} registros eliminados` }));
    } catch (err: unknown) {
      if (removedRows.length > 0) {
        onLogsChange((prev) => {
          const existing = new Set(prev.map((x) => x.id));
          return [...removedRows.filter((x) => !existing.has(x.id)), ...prev].sort((a, b) => b.id - a.id);
        });
      }
      onNotify(getErrorMessage(err, fallbackErrorText), true);
    } finally {
      onMutatingChange?.(false);
    }
  }

  async function handleClearAll() {
    setConfirmClear(false);
    const snapshot = logs;
    onMutatingChange?.(true);
    onLogsChange([]);
    setSelectedIds([]);
    setExpandedId(null);
    try {
      await api.adminClearAuditLogs();
      onNotify(tr(lang, { zh: '已清空安全操作日志', 'zh-TW': '已清空安全操作日誌', en: 'Audit logs cleared', ja: '監査ログをすべて削除しました', ko: '감사 로그가 모두 삭제되었습니다', de: 'Protokolle geleert', fr: 'Journaux vidés', es: 'Registros vaciados' }));
    } catch (err: unknown) {
      onLogsChange((prev) => {
        const existing = new Set(prev.map((x) => x.id));
        return [...snapshot.filter((x) => !existing.has(x.id)), ...prev].sort((a, b) => b.id - a.id);
      });
      onNotify(getErrorMessage(err, fallbackErrorText), true);
    } finally {
      onMutatingChange?.(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Apple-style Minimal Overview Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          {
            label: tr(lang, { zh: '全部记录', 'zh-TW': '全部記錄', en: 'Total Events', ja: '総ログ数', ko: '전체 기록', de: 'Ereignisse', fr: 'Événements', es: 'Total' }),
            value: stats.total,
            hint: tr(lang, {
              zh: `近 ${retentionDays} 天保留`,
              'zh-TW': `近 ${retentionDays} 天保留`,
              en: `${retentionDays}-day retention`,
              ja: `${retentionDays}日間保持`,
              ko: `${retentionDays}일 보관`,
              de: `${retentionDays} Tage Aufbewahrung`,
              fr: `Rétention ${retentionDays} j`,
              es: `Retención ${retentionDays} días`
            }),
            danger: false
          },
          {
            label: tr(lang, { zh: '账号与登录', 'zh-TW': '帳號與登入', en: 'Auth & Account', ja: '認証・アカウント', ko: '인증 및 계정', de: 'Auth & Konto', fr: 'Auth & Compte', es: 'Acceso y cuenta' }),
            value: stats.authCount,
            hint: tr(lang, { zh: '认证 / 注册 / 改密', 'zh-TW': '認證 / 註冊 / 改密', en: 'Sign-in / Sign-up / Pwd', ja: 'ログイン / 登録 / 変更', ko: '로그인 / 가입 / 비번', de: 'Login / Konto', fr: 'Connexion / Compte', es: 'Acceso / Registro' }),
            danger: false
          },
          {
            label: tr(lang, { zh: '风险 / 删除', 'zh-TW': '風險 / 刪除', en: 'Risk & Deletes', ja: 'リスク・削除', ko: '위험 / 삭제', de: 'Risiko & Löschung', fr: 'Risques / Suppr.', es: 'Riesgo / Borrado' }),
            value: stats.riskCount,
            hint: tr(lang, { zh: '失败尝试 / 删除清理', 'zh-TW': '失敗嘗試 / 刪除清理', en: 'Failed / Deletes', ja: '失敗・削除操作', ko: '실패 / 삭제 기록', de: 'Fehler / Löschung', fr: 'Échecs / Suppr.', es: 'Fallos / Borrados' }),
            danger: stats.riskCount > 0
          },
          {
            label: tr(lang, { zh: '活跃来源 IP', 'zh-TW': '活躍來源 IP', en: 'Unique IPs', ja: '接続元 IP 数', ko: '고유 IP 수', de: 'Eindeutige IPs', fr: 'IPs uniques', es: 'IPs únicas' }),
            value: stats.uniqueIps,
            hint: tr(lang, { zh: '去重客户端地址', 'zh-TW': '去重用戶端位址', en: 'Distinct client IPs', ja: '重複除外クライアント', ko: '고유 클라이언트 주소', de: 'Eindeutige Clients', fr: 'Clients distincts', es: 'Clientes únicos' }),
            danger: false
          }
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-2xl border border-[var(--hairline)] bg-[var(--glass-subtle)] px-4 py-3.5"
          >
            <div className="text-[11.5px] font-medium text-[var(--ink-muted)]">{card.label}</div>
            <div
              className={`mt-1 text-2xl font-semibold tracking-tight tabular-nums ${
                card.danger ? 'text-[var(--danger)]' : 'text-[var(--ink)]'
              }`}
            >
              {card.value}
            </div>
            <div className="mt-0.5 text-[11px] text-[var(--ink-muted)]">{card.hint}</div>
          </div>
        ))}
      </div>

      {/* Main Console Card */}
      <div className="rounded-[22px] border border-[var(--hairline)] bg-[var(--glass-subtle)] p-5 sm:p-6 space-y-4">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Shield className="h-4 w-4 text-[var(--accent)]" />
            <h3 className="text-[15px] font-semibold tracking-tight text-[var(--ink)]">
              {tr(lang, { zh: '安全操作日志', 'zh-TW': '安全操作日誌', en: 'Security Audit Logs', ja: 'セキュリティ監査ログ', ko: '보안 감사 로그', de: 'Sicherheitsprotokoll', fr: 'Journaux de sécurité', es: 'Registros de seguridad' })}
            </h3>
            <span className="rounded-full bg-[var(--surface-chip)] px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-[var(--ink-muted)]">
              {logs.length}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {filteredLogs.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  setSelectedIds(allFilteredSelected ? [] : filteredLogs.map((item) => item.id))
                }
                className="liquid-pill inline-flex h-8 items-center rounded-full px-3 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
              >
                {allFilteredSelected
                  ? tr(lang, { zh: '取消全选', 'zh-TW': '取消全選', en: 'Unselect', ja: '選択解除', ko: '선택 해제', de: 'Abwählen', fr: 'Désélectionner', es: 'Deseleccionar' })
                  : tr(lang, { zh: '全选', 'zh-TW': '全選', en: 'Select All', ja: 'すべて選択', ko: '전체 선택', de: 'Alle wählen', fr: 'Tout sélectionner', es: 'Seleccionar todo' })}
              </button>
            )}

            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => void handleBatchDelete()}
                className="inline-flex h-8 items-center gap-1 rounded-full bg-[var(--danger-soft)] px-3.5 text-xs font-semibold text-[var(--danger)] cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>
                  {tr(lang, { zh: '删除选中', 'zh-TW': '刪除選取', en: 'Delete', ja: '選択削除', ko: '선택 삭제', de: 'Löschen', fr: 'Supprimer', es: 'Eliminar' })} ({selectedIds.length})
                </span>
              </button>
            )}

            <button
              type="button"
              disabled={loading}
              onClick={onRefresh}
              className="liquid-pill inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium text-[var(--accent)] disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{tr(lang, { zh: '刷新', 'zh-TW': '重新整理', en: 'Refresh', ja: '更新', ko: '새로고침', de: 'Aktualisieren', fr: 'Actualiser', es: 'Actualizar' })}</span>
            </button>

            {filteredLogs.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const headers = [
                    'ID',
                    tr(lang, { zh: '时间', 'zh-TW': '時間', en: 'Time', ja: '日時', ko: '시간', de: 'Zeit', fr: 'Date', es: 'Fecha' }),
                    tr(lang, { zh: '操作账号', 'zh-TW': '操作帳號', en: 'Actor', ja: '実行アカウント', ko: '실행 계정', de: 'Akteur', fr: 'Compte', es: 'Cuenta' }),
                    tr(lang, { zh: '操作类型', 'zh-TW': '操作類型', en: 'Action', ja: '操作種別', ko: '작업 유형', de: 'Aktion', fr: 'Action', es: 'Acción' }),
                    tr(lang, { zh: '目标', 'zh-TW': '目標', en: 'Target', ja: '対象', ko: '대상', de: 'Ziel', fr: 'Cible', es: 'Objetivo' }),
                    tr(lang, { zh: '详情', 'zh-TW': '詳情', en: 'Detail', ja: '詳細', ko: '상세 내용', de: 'Details', fr: 'Détails', es: 'Detalles' }),
                    tr(lang, { zh: 'IP 地址', 'zh-TW': 'IP 位址', en: 'IP', ja: 'IP アドレス', ko: 'IP 주소', de: 'IP-Adresse', fr: 'Adresse IP', es: 'IP' }),
                    tr(lang, { zh: '归属地', 'zh-TW': '歸屬地', en: 'Location', ja: '地域', ko: '위치', de: 'Standort', fr: 'Localisation', es: 'Ubicación' }),
                    tr(lang, { zh: '设备信息', 'zh-TW': '裝置資訊', en: 'Device', ja: 'デバイス', ko: '기기 정보', de: 'Gerät', fr: 'Appareil', es: 'Dispositivo' })
                  ];
                  const sheetName = tr(lang, {
                    zh: '安全操作日志',
                    'zh-TW': '安全操作日誌',
                    en: 'Audit Logs',
                    ja: '監査ログ',
                    ko: '감사 로그',
                    de: 'Protokolle',
                    fr: 'Journaux',
                    es: 'Registros'
                  });
                  const rows = filteredLogs.map((item) => [
                    item.id,
                    formatAuditTime(item.createdAt, lang),
                    item.actorEmail,
                    getAuditMeta(item.action, lang).label,
                    localizeAuditTarget(item.target, lang) || '-',
                    localizeAuditDetail(item.detail, lang) || '-',
                    item.ip || '-',
                    localizeGeoLocation(item.ipLocation, lang),
                    item.userAgent || '-'
                  ]);
                  const exportTitle = tr(lang, {
                    zh: '安全操作日志',
                    'zh-TW': '安全操作日誌',
                    en: 'Security Audit Logs',
                    ja: 'セキュリティ監査ログ',
                    ko: '보안 감사 로그',
                    de: 'Sicherheitsprotokoll',
                    fr: 'Journaux de sécurité',
                    es: 'Registros de seguridad'
                  });
                  downloadXlsx(`${exportTitle}-${new Date().toISOString().slice(0, 10)}.xlsx`, sheetName, headers, rows);
                }}
                className="liquid-pill inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{tr(lang, { zh: '导出 Excel', 'zh-TW': '匯出 Excel', en: 'Export Excel', ja: 'Excel 出力', ko: 'Excel 내보내기', de: 'Excel exportieren', fr: 'Exporter Excel', es: 'Exportar Excel' })}</span>
              </button>
            )}

            {logs.length > 0 &&
              (confirmClear ? (
                <div className="flex items-center gap-1.5 rounded-full border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-2 py-0.5">
                  <button
                    type="button"
                    onClick={() => void handleClearAll()}
                    className="rounded-full bg-[var(--danger)] px-2.5 py-0.5 text-[11px] font-semibold text-white cursor-pointer"
                  >
                    {tr(lang, { zh: '确认清空', 'zh-TW': '確認清空', en: 'Confirm', ja: '確定', ko: '확인', de: 'Bestätigen', fr: 'Confirmer', es: 'Confirmar' })}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="px-1.5 text-[11px] font-medium text-[var(--ink-secondary)] cursor-pointer"
                  >
                    {tr(lang, { zh: '取消', 'zh-TW': '取消', en: 'Cancel', ja: 'キャンセル', ko: '취소', de: 'Abbrechen', fr: 'Annuler', es: 'Cancelar' })}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex h-8 items-center gap-1 rounded-full bg-[var(--danger-soft)] px-3.5 text-xs font-medium text-[var(--danger)] cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{tr(lang, { zh: '清空', 'zh-TW': '清空', en: 'Clear', ja: 'クリア', ko: '비우기', de: 'Leeren', fr: 'Vider', es: 'Vaciar' })}</span>
                </button>
              ))}
          </div>
        </div>

        {/* Segmented Filter + Search */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--hairline-soft)] pt-3.5">
          <div className="inline-flex flex-wrap items-center gap-0.5 rounded-xl bg-[var(--surface-chip)] p-1">
            {(
              [
                { id: 'all', label: tr(lang, { zh: '全部', 'zh-TW': '全部', en: 'All', ja: 'すべて', ko: '전체', de: 'Alle', fr: 'Tout', es: 'Todo' }) },
                { id: 'auth', label: tr(lang, { zh: '登录与账号', 'zh-TW': '登入與帳號', en: 'Auth', ja: '認証', ko: '계정/로그인', de: 'Konto', fr: 'Compte', es: 'Cuenta' }) },
                { id: 'mail', label: tr(lang, { zh: '邮箱与邮件', 'zh-TW': '信箱與郵件', en: 'Mail', ja: 'メール', ko: '메일/별칭', de: 'E-Mail', fr: 'E-mail', es: 'Correo' }) },
                { id: 'admin', label: tr(lang, { zh: '管理操作', 'zh-TW': '管理操作', en: 'Admin', ja: '管理操作', ko: '관리자', de: 'Admin', fr: 'Admin', es: 'Admin' }) },
                { id: 'risk', label: tr(lang, { zh: '风险事件', 'zh-TW': '風險事件', en: 'Risks', ja: 'リスク', ko: '위험', de: 'Risiken', fr: 'Risques', es: 'Riesgos' }) }
              ] as const
            ).map((grp) => (
              <button
                key={grp.id}
                type="button"
                onClick={() => setGroupFilter(grp.id)}
                className={`h-7 rounded-lg px-3 text-xs transition cursor-pointer ${
                  groupFilter === grp.id
                    ? 'bg-[var(--glass-selected)] font-semibold text-[var(--ink)] shadow-xs'
                    : 'font-medium text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {grp.label}
              </button>
            ))}
          </div>

          <div className="flex h-8.5 min-w-[220px] max-w-[320px] flex-1 items-center gap-2 rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3">
            <Search className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tr(lang, { zh: '搜索账号、事件、IP、地区...', 'zh-TW': '搜尋帳號、事件、IP、地區...', en: 'Search account, action, IP, region...', ja: 'アカウント、操作、IP、地域を検索...', ko: '계정, 이벤트, IP, 지역 검색...', de: 'Konto, Aktion, IP, Region suchen...', fr: 'Rechercher compte, IP, région...', es: 'Buscar cuenta, evento, IP, región...' })}
              className="h-full min-w-0 flex-1 bg-transparent text-xs text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label={tr(lang, { zh: '清空搜索', 'zh-TW': '清除搜尋', en: 'Clear search', ja: '検索をクリア', ko: '검색 지우기', de: 'Suche löschen', fr: 'Effacer la recherche', es: 'Limpiar búsqueda' })}
                className="text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Clean List Table */}
        {filteredLogs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--hairline)] px-4 py-12 text-center text-xs text-[var(--ink-muted)]">
            {tr(lang, { zh: '暂无安全操作日志', 'zh-TW': '暫無安全操作日誌', en: 'No security audit logs', ja: '監査ログはありません', ko: '보안 감사 로그가 없습니다', de: 'Keine Protokolle vorhanden', fr: 'Aucun journal disponible', es: 'Sin registros de auditoría' })}
          </div>
        ) : (
          <div className="thin-scroll max-h-[560px] divide-y divide-[var(--hairline-soft)] overflow-y-auto rounded-2xl border border-[var(--hairline-soft)] bg-[var(--surface-input)]">
            {filteredLogs.map((log) => {
              const meta = getAuditMeta(log.action, lang);
              const summary = localizeAuditDetail(log.detail, lang) || localizeAuditTarget(log.target, lang) || '-';
              const geoText = localizeGeoLocation(log.ipLocation, lang);
              const isExpanded = expandedId === log.id;
              const isSelected = selectedIds.includes(log.id);
              const ipCopyId = `${log.id}-${log.ip}`;
              return (
                <div
                  key={log.id}
                  className={`transition-colors ${
                    isSelected ? 'bg-[var(--accent-soft)]/45' : 'hover:bg-[var(--glass-hover)]'
                  }`}
                >
                  <div className="flex items-start gap-3 px-4 py-3 text-xs">
                    {/* Select Checkbox */}
                    <GlassCheckbox
                      size="sm"
                      checked={isSelected}
                      ariaLabel={tr(lang, {
                        zh: `选择日志 ${log.id}`,
                        'zh-TW': `選取日誌 ${log.id}`,
                        en: `Select log ${log.id}`,
                        ja: `ログ ${log.id} を選択`,
                        ko: `로그 ${log.id} 선택`,
                        de: `Protokoll ${log.id} auswählen`,
                        fr: `Sélectionner le journal ${log.id}`,
                        es: `Seleccionar registro ${log.id}`
                      })}
                      onChange={() =>
                        setSelectedIds((prev) =>
                          prev.includes(log.id) ? prev.filter((x) => x !== log.id) : [...prev, log.id]
                        )
                      }
                      className="mt-1"
                    />

                    {/* Main Row Content */}
                    <div
                      role="button"
                      tabIndex={0}
                      aria-expanded={isExpanded}
                      onClick={() => setExpandedId((prev) => (prev === log.id ? null : log.id))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setExpandedId((prev) => (prev === log.id ? null : log.id));
                        }
                      }}
                      className="grid min-w-0 flex-1 cursor-pointer gap-2 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,0.9fr)_auto] lg:items-center lg:gap-4"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`h-2 w-2 shrink-0 rounded-full ${meta.dotColor}`} />
                          <span className={`shrink-0 text-xs font-semibold ${meta.textTone}`}>
                            {meta.label}
                          </span>
                          <span className="min-w-0 break-all text-[13px] font-medium text-[var(--ink)]">
                            {summary}
                          </span>
                        </div>
                        <div className="pl-4 font-mono text-[11px] text-[var(--ink-muted)] truncate">
                          {log.actorEmail}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pl-4 text-[11px] text-[var(--ink-muted)] lg:pl-0">
                        {log.ip && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleCopyIp(log.ip, log.id);
                            }}
                            title={tr(lang, { zh: '点击复制 IP', 'zh-TW': '點擊複製 IP', en: 'Copy IP', ja: 'IPをコピー', ko: 'IP 복사', de: 'IP kopieren', fr: 'Copier IP', es: 'Copiar IP' })}
                            className="inline-flex items-center gap-1 rounded-md bg-[var(--surface-chip)] px-2 py-0.5 font-mono text-[11px] text-[var(--ink-secondary)] hover:text-[var(--accent)] cursor-pointer"
                          >
                            {copiedIpKey === ipCopyId ? (
                              <Check className="h-2.5 w-2.5 text-[var(--emerald)]" />
                            ) : (
                              <Copy className="h-2.5 w-2.5 opacity-55" />
                            )}
                            <span>{log.ip}</span>
                          </button>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3 shrink-0 opacity-70" />
                          <span>{geoText}</span>
                        </span>
                        {log.userAgent && (
                          <span className="inline-flex items-center gap-1">
                            <Monitor className="h-3 w-3 shrink-0 opacity-70" />
                            <span className="max-w-[140px] truncate">{log.userAgent}</span>
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 pl-4 text-[11px] text-[var(--ink-muted)] lg:justify-end lg:pl-0">
                        <span className="font-mono tabular-nums">{formatAuditTime(log.createdAt, lang)}</span>
                      </div>
                    </div>

                    {/* Single-Row Delete Button */}
                    <button
                      type="button"
                      onClick={() => void handleDeleteSingle(log.id)}
                      aria-label={tr(lang, { zh: '删除此条日志', 'zh-TW': '刪除此筆日誌', en: 'Delete log', ja: 'このログを削除', ko: '이 로그 삭제', de: 'Löschen', fr: 'Supprimer', es: 'Eliminar' })}
                      title={tr(lang, { zh: '删除此条日志', 'zh-TW': '刪除此筆日誌', en: 'Delete log', ja: 'このログを削除', ko: '이 로그 삭제', de: 'Löschen', fr: 'Supprimer', es: 'Eliminar' })}
                      className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--ink-muted)] transition hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {isExpanded && (
                    <div className="border-t border-[var(--hairline-soft)] bg-[var(--surface-chip)] px-5 py-3.5 text-[11.5px] sm:px-10">
                      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                        <div className="rounded-xl border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] px-3 py-2">
                          <div className="text-[10.5px] text-[var(--ink-muted)]">
                            {tr(lang, { zh: '操作者账号', 'zh-TW': '操作者帳號', en: 'Actor Account', ja: '実行アカウント', ko: '실행 계정', de: 'Akteur', fr: 'Compte acteur', es: 'Cuenta actora' })}
                          </div>
                          <div className="mt-0.5 truncate font-mono text-[var(--ink)]">
                            {log.actorEmail} <span className="text-[var(--ink-muted)]">(#{log.actorUserId})</span>
                          </div>
                        </div>
                        <div className="rounded-xl border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] px-3 py-2">
                          <div className="text-[10.5px] text-[var(--ink-muted)]">
                            {tr(lang, { zh: '事件类型 / 代码', 'zh-TW': '事件類型 / 代碼', en: 'Action Code', ja: 'アクションコード', ko: '작업 코드', de: 'Aktionscode', fr: 'Code action', es: 'Código de acción' })}
                          </div>
                          <div className="mt-0.5 truncate font-mono text-[var(--ink)]">
                            {meta.label} <span className="text-[var(--ink-muted)]">({log.action})</span>
                          </div>
                        </div>
                        <div className="rounded-xl border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] px-3 py-2">
                          <div className="text-[10.5px] text-[var(--ink-muted)]">
                            {tr(lang, { zh: '作用目标', 'zh-TW': '作用目標', en: 'Target', ja: '対象', ko: '대상', de: 'Ziel', fr: 'Cible', es: 'Objetivo' })}
                          </div>
                          <div className="mt-0.5 truncate font-mono text-[var(--ink)]">{localizeAuditTarget(log.target, lang) || '-'}</div>
                        </div>
                        <div className="rounded-xl border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] px-3 py-2">
                          <div className="text-[10.5px] text-[var(--ink-muted)]">
                            {tr(lang, { zh: '记录 ID / 时间', 'zh-TW': '記錄 ID / 時間', en: 'Log ID & Time', ja: 'ログID / 日時', ko: '로그 ID / 시간', de: 'Log-ID & Zeit', fr: 'ID & Horodatage', es: 'ID y Hora' })}
                          </div>
                          <div className="mt-0.5 truncate font-mono text-[var(--ink)]">
                            #{log.id} · {formatAuditTime(log.createdAt, lang)}
                          </div>
                        </div>
                        <div className="rounded-xl border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] px-3 py-2 sm:col-span-2">
                          <div className="text-[10.5px] text-[var(--ink-muted)]">
                            {tr(lang, { zh: 'IP 与归属地', 'zh-TW': 'IP 與歸屬地', en: 'IP & Geo Location', ja: 'IP・地域', ko: 'IP 및 위치', de: 'IP & Standort', fr: 'IP & Localisation', es: 'IP y Ubicación' })}
                          </div>
                          <div className="mt-0.5 truncate font-mono text-[var(--ink)]">
                            {log.ip || '-'} · {geoText}
                          </div>
                        </div>
                        <div className="rounded-xl border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] px-3 py-2 sm:col-span-2">
                          <div className="text-[10.5px] text-[var(--ink-muted)]">
                            {tr(lang, { zh: '设备与浏览器 (UA)', 'zh-TW': '裝置與瀏覽器 (UA)', en: 'Device & Browser (UA)', ja: 'デバイス (UA)', ko: '기기 및 브라우저 (UA)', de: 'Gerät & Browser (UA)', fr: 'Appareil & Navigateur (UA)', es: 'Dispositivo y Navegador (UA)' })}
                          </div>
                          <div className="mt-0.5 truncate font-mono text-[var(--ink-secondary)]">
                            {log.userAgent || tr(lang, { zh: '未记录', 'zh-TW': '未記錄', en: 'Not recorded', ja: '記録なし', ko: '기록 없음', de: 'Nicht erfasst', fr: 'Non enregistré', es: 'No registrado' })}
                          </div>
                        </div>
                        <div className="rounded-xl border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] px-3 py-2 sm:col-span-2 lg:col-span-4">
                          <div className="text-[10.5px] text-[var(--ink-muted)]">
                            {tr(lang, { zh: '完整事件详情', 'zh-TW': '完整事件詳情', en: 'Event Summary', ja: 'イベント詳細', ko: '이벤트 상세', de: 'Ereignisdetails', fr: 'Détails de l’événement', es: 'Detalles del evento' })}
                          </div>
                          <div className="mt-0.5 break-all text-[var(--ink)]">{summary}</div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
