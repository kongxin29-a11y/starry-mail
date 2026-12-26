import type { ExtraI18nRow } from './i18n-extra.ts';

export const EXTRA_I18N_ADMIN: Record<string, ExtraI18nRow> = {
  loadAdminFailed: {
    'zh-TW': '載入管理資料失敗',
    ja: '管理データの読み込みに失敗しました',
    ko: '관리 데이터를 불러오지 못했습니다',
    de: 'Admindaten konnten nicht geladen werden',
    fr: 'Échec du chargement des données admin',
    es: 'Error al cargar datos de administración'
  },
  aliasQuotaLabel: {
    'zh-TW': '信箱數量',
    ja: 'エイリアス数',
    ko: '별칭 수량',
    de: 'Aliase',
    fr: 'Alias',
    es: 'Alias'
  },
  aliasUnitSuffix: {
    'zh-TW': '{count} 個',
    ja: '{count} 件',
    ko: '{count}개',
    de: '{count}',
    fr: '{count}',
    es: '{count}'
  },
  mailSendQuotaLabel: {
    'zh-TW': '郵件發送',
    ja: '送信上限',
    ko: '발신 할당량',
    de: 'Sendelimit',
    fr: 'Quota d’envoi',
    es: 'Cuota de envío'
  },
  sendQuotaCountSuffix: {
    'zh-TW': ' ({count} 封)',
    ja: ' ({count} 通)',
    ko: ' ({count}통)',
    de: ' ({count})',
    fr: ' ({count})',
    es: ' ({count})'
  },
  sendModeUnlimited: {
    'zh-TW': '無限制',
    ja: '無制限',
    ko: '무제한',
    de: 'Unbegrenzt',
    fr: 'Illimité',
    es: 'Ilimitado'
  },
  sendModeDay: {
    'zh-TW': '每天',
    ja: '1日あたり',
    ko: '일일',
    de: 'Täglich',
    fr: 'Quotidien',
    es: 'Diario'
  },
  sendModeCount: {
    'zh-TW': '次數',
    ja: '合計回数',
    ko: '총 횟수',
    de: 'Gesamt',
    fr: 'Total',
    es: 'Total'
  },
  sendModeInternal: {
    'zh-TW': '僅站內',
    ja: 'サイト内のみ',
    ko: '내부 전용',
    de: 'Nur intern',
    fr: 'Interne uniquement',
    es: 'Solo interno'
  },
  sendModeBan: {
    'zh-TW': '停用',
    ja: '停止',
    ko: '차단',
    de: 'Deaktiviert',
    fr: 'Désactivé',
    es: 'Desactivado'
  },
  accountAndPassword: {
    'zh-TW': '帳戶與密碼',
    ja: 'アカウントとパスワード',
    ko: '계정 및 비밀번호',
    de: 'Konto & Passwort',
    fr: 'Compte & mot de passe',
    es: 'Cuenta y contraseña'
  },
  usernameLabel: {
    'zh-TW': '使用者名稱',
    ja: '表示名',
    ko: '표시 이름',
    de: 'Anzeigename',
    fr: 'Nom d’affichage',
    es: 'Nombre visible'
  },
  emailLabel: {
    'zh-TW': '信箱',
    ja: 'メール',
    ko: '이메일',
    de: 'E-Mail',
    fr: 'E-mail',
    es: 'Correo'
  },
  passwordLabel: {
    'zh-TW': '密碼',
    ja: 'パスワード',
    ko: '비밀번호',
    de: 'Passwort',
    fr: 'Mot de passe',
    es: 'Contraseña'
  },
  collapseChangePwd: {
    'zh-TW': '收起修改密碼',
    ja: '変更をキャンセル',
    ko: '비밀번호 변경 취소',
    de: 'Abbrechen',
    fr: 'Annuler',
    es: 'Cancelar'
  },
  changePassword: {
    'zh-TW': '修改密碼',
    ja: 'パスワード変更',
    ko: '비밀번호 변경',
    de: 'Passwort ändern',
    fr: 'Changer le mot de passe',
    es: 'Cambiar contraseña'
  },
  currentPasswordPlaceholder: {
    'zh-TW': '目前密碼',
    ja: '現在のパスワード',
    ko: '현재 비밀번호',
    de: 'Aktuelles Passwort',
    fr: 'Mot de passe actuel',
    es: 'Contraseña actual'
  },
  newPasswordPlaceholder: {
    'zh-TW': '新密碼（至少 6 位）',
    ja: '新しいパスワード（6文字以上）',
    ko: '새 비밀번호 (6자 이상)',
    de: 'Neues Passwort (min. 6 Zeichen)',
    fr: 'Nouveau mot de passe (min. 6 car.)',
    es: 'Nueva contraseña (mín. 6 caracteres)'
  },
  updateFailed: {
    'zh-TW': '更新失敗',
    ja: '更新に失敗しました',
    ko: '업데이트 실패',
    de: 'Aktualisierung fehlgeschlagen',
    fr: 'Échec de la mise à jour',
    es: 'Error al actualizar'
  },
  themeAndPreferences: {
    'zh-TW': '主題樣式與偏好',
    ja: '外観と設定',
    ko: '테마 및 환경설정',
    de: 'Design & Einstellungen',
    fr: 'Apparence & préférences',
    es: 'Apariencia y preferencias'
  },
  themeStyle: {
    'zh-TW': '主題樣式',
    de: 'Design',
    fr: 'Thème',
    es: 'Tema'
  },
  defaultStartPage: {
    'zh-TW': '登入後預設頁面',
    ja: '初期表示ページ',
    ko: '기본 시작 페이지',
    de: 'Startseite',
    fr: 'Page par défaut',
    es: 'Vista inicial'
  },
  desktopNotification: {
    'zh-TW': '新郵件桌面通知',
    ja: 'デスクトップ通知',
    ko: '데스크톱 알림',
    de: 'Desktop-Benachrichtigungen',
    fr: 'Notifications bureau',
    es: 'Notificaciones de escritorio'
  },
  desktopNotifyDenied: {
    'zh-TW': '瀏覽器未授予桌面通知權限',
    ja: 'ブラウザの通知許可が拒否されました',
    ko: '브라우저 알림 권한이 거부되었습니다',
    de: 'Browser-Benachrichtigungen verweigert',
    fr: 'Autorisation de notification refusée',
    es: 'Permiso de notificación denegado'
  },
  desktopNotifyOn: {
    'zh-TW': '已開啟桌面通知',
    ja: 'デスクトップ通知を有効にしました',
    ko: '데스크톱 알림이 켜졌습니다',
    de: 'Desktop-Benachrichtigungen aktiviert',
    fr: 'Notifications activées',
    es: 'Notificaciones activadas'
  },
  desktopNotifyOff: {
    'zh-TW': '已關閉桌面通知',
    ja: 'デスクトップ通知を無効にしました',
    ko: '데스크톱 알림이 꺼졌습니다',
    de: 'Desktop-Benachrichtigungen deaktiviert',
    fr: 'Notifications désactivées',
    es: 'Notificaciones desactivadas'
  },
  autoBilingualTitle: {
    'zh-TW': '自動雙語翻譯（原文 + 介面語言）',
    ja: '自動二言語翻訳',
    ko: '자동 이중언어 번역',
    de: 'Automatische Übersetzung',
    fr: 'Traduction automatique',
    es: 'Traducción automática'
  },
  autoBilingualDesc: {
    'zh-TW': '收到其他語種郵件時自動翻譯為目前介面語言並提供雙語對照',
    ja: '外国語メールを現在の表示言語へ自動翻訳します',
    ko: '외국어 메일 수신 시 현재 표시 언어로 자동 번역합니다',
    de: 'Fremdsprachige E-Mails automatisch in Ihre Anzeigesprache übersetzen',
    fr: 'Traduire automatiquement les e-mails dans votre langue',
    es: 'Traducir automáticamente los correos extranjeros a tu idioma'
  },
  autoBilingualOn: {
    'zh-TW': '已開啟自動雙語翻譯',
    ja: '自動二言語翻訳を有効にしました',
    ko: '자동 이중언어 번역이 켜졌습니다',
    de: 'Automatische Übersetzung aktiviert',
    fr: 'Traduction automatique activée',
    es: 'Traducción automática activada'
  },
  autoBilingualOff: {
    'zh-TW': '已關閉自動雙語翻譯',
    ja: '自動二言語翻訳を無効にしました',
    ko: '자동 이중언어 번역이 꺼졌습니다',
    de: 'Automatische Übersetzung deaktiviert',
    fr: 'Traduction automatique désactivée',
    es: 'Traducción automática desactivada'
  },
  noticeBannerPrefix: {
    'zh-TW': '公告資訊',
    ja: 'お知らせ',
    ko: '공지사항',
    de: 'Hinweis',
    fr: 'Annonce',
    es: 'Aviso'
  },
  logoutAllDevices: {
    'zh-TW': '全部裝置登出',
    ja: 'すべての端末からログアウト',
    ko: '모든 기기 로그아웃',
    de: 'Überall abmelden',
    fr: 'Déconnecter tout',
    es: 'Cerrar en todos'
  },
  logoutAllNotify: {
    'zh-TW': '已使全部裝置登入失效，請重新登入',
    ja: 'すべてのセッションを無効化しました。再ログインしてください',
    ko: '모든 세션이 만료되었습니다. 다시 로그인하세요',
    de: 'Alle Sitzungen beendet. Bitte erneut anmelden.',
    fr: 'Toutes les sessions ont été fermées.',
    es: 'Todas las sesiones cerradas. Inicia sesión de nuevo.'
  },
  deleteAccount: {
    'zh-TW': '刪除帳戶',
    ja: 'アカウント削除',
    ko: '계정 삭제',
    de: 'Konto löschen',
    fr: 'Supprimer le compte',
    es: 'Eliminar cuenta'
  },
  signOut: {
    'zh-TW': '登出',
    ja: 'ログアウト',
    ko: '로그아웃',
    de: 'Abmelden',
    fr: 'Déconnexion',
    es: 'Cerrar sesión'
  },
  deleteAccountWarn: {
    'zh-TW': '此操作將永久刪除您的帳戶與所有資料，無法復原',
    ja: 'アカウントとすべてのメールデータが完全に削除されます。',
    ko: '계정과 모든 메일 데이터가 영구적으로 삭제됩니다.',
    de: 'Dadurch werden Ihr Konto und alle E-Mails dauerhaft gelöscht.',
    fr: 'Cela supprime définitivement votre compte et tous vos e-mails.',
    es: 'Esto eliminará permanentemente tu cuenta y todos tus correos.'
  },
  deleteAccountPwdPlaceholder: {
    'zh-TW': '輸入密碼確認刪除帳戶...',
    ja: '削除確認のためパスワードを入力...',
    ko: '삭제 확인을 위해 비밀번호 입력...',
    de: 'Passwort zur Bestätigung eingeben...',
    fr: 'Mot de passe pour confirmer...',
    es: 'Contraseña para confirmar...'
  },
  confirmDelete: {
    'zh-TW': '確認刪除',
    ja: '削除を確定',
    ko: '삭제 확인',
    de: 'Löschen bestätigen',
    fr: 'Confirmer',
    es: 'Confirmar'
  },
  accountDeletedNotify: {
    'zh-TW': '帳戶已刪除',
    ja: 'アカウントを削除しました',
    ko: '계정이 삭제되었습니다',
    de: 'Konto gelöscht',
    fr: 'Compte supprimé',
    es: 'Cuenta eliminada'
  },
  deleteFailed: {
    'zh-TW': '刪除失敗',
    ja: '削除に失敗しました',
    ko: '삭제 실패',
    de: 'Löschen fehlgeschlagen',
    fr: 'Échec de suppression',
    es: 'Error al eliminar'
  },
  analysisDesc: {
    'zh-TW': '全站收件、寄件、信箱與使用者數量統計總覽',
    ja: '送受信数・エイリアス・登録ユーザーの概要',
    ko: '전체 수신/발신, 별칭 및 등록 사용자 통계',
    de: 'Übersicht über Ein-/Ausgang, Aliase und Benutzer',
    fr: 'Aperçu du trafic, des alias et des utilisateurs',
    es: 'Resumen de tráfico, alias y usuarios registrados'
  },
  statInbound: {
    'zh-TW': '收件數量',
    ja: '受信数',
    ko: '수신 수',
    de: 'Empfangen',
    fr: 'Reçus',
    es: 'Recibidos'
  },
  statOutbound: {
    'zh-TW': '傳送數量',
    ja: '送信数',
    ko: '발신 수',
    de: 'Gesendet',
    fr: 'Envoyés',
    es: 'Enviados'
  },
  statAliases: {
    'zh-TW': '信箱數量',
    ja: 'エイリアス',
    ko: '별칭 수',
    de: 'Aliase',
    fr: 'Alias',
    es: 'Alias'
  },
  statUsers: {
    'zh-TW': '使用者數量',
    ja: 'ユーザー数',
    ko: '사용자',
    de: 'Benutzer',
    fr: 'Utilisateurs',
    es: 'Usuarios'
  },
  statNormal: {
    'zh-TW': '正常',
    ja: '有効',
    ko: '정상',
    de: 'Aktiv',
    fr: 'Actifs',
    es: 'Activos'
  },
  statDeleted: {
    'zh-TW': '刪除',
    ja: 'ゴミ箱',
    ko: '삭제됨',
    de: 'Papierkorb',
    fr: 'Corbeille',
    es: 'Papelera'
  },
  statBanned: {
    'zh-TW': '停用',
    ja: '停止',
    ko: '차단',
    de: 'Deaktiviert',
    fr: 'Désactivés',
    es: 'Desactivados'
  },
  statOtpExtracted: {
    'zh-TW': '擷取驗證碼 {count} 封',
    ja: '認証コード {count} 件抽出',
    ko: '인증번호 {count}건 추출',
    de: '{count} OTPs extrahiert',
    fr: '{count} OTP extraits',
    es: '{count} OTP extraídos'
  },
  mailCompositionTitle: {
    'zh-TW': '全站郵件構成',
    ja: 'メール内訳',
    ko: '전체 메일 구성',
    de: 'E-Mail-Verteilung',
    fr: 'Répartition des e-mails',
    es: 'Desglose de correos'
  },
  totalEmailsUnit: {
    'zh-TW': '共 {count} 封',
    ja: '計 {count} 通',
    ko: '총 {count}통',
    de: '{count} gesamt',
    fr: '{count} au total',
    es: '{count} en total'
  },
  barInbound: {
    'zh-TW': '已接收郵件',
    ja: '受信メール',
    ko: '수신 메일',
    de: 'Eingehend',
    fr: 'Entrants',
    es: 'Entrantes'
  },
  barOutbound: {
    'zh-TW': 'Brevo 已傳送',
    ja: 'Brevo 送信済み',
    ko: 'Brevo 발송',
    de: 'Brevo Gesendet',
    fr: 'Envoyés Brevo',
    es: 'Enviados Brevo'
  },
  barOtp: {
    'zh-TW': '已識別驗證碼',
    ja: '認証コード検出',
    ko: '인증번호 감지',
    de: 'OTP erkannt',
    fr: 'OTP détectés',
    es: 'OTP detectados'
  },
  barTrash: {
    'zh-TW': '最近刪除中',
    ja: 'ゴミ箱内',
    ko: '휴지통 보관',
    de: 'Im Papierkorb',
    fr: 'Corbeille',
    es: 'En papelera'
  },
  simLabTitle: {
    'zh-TW': '本機模擬收信測試（無需外網網域 MX 紀錄即可測試收信與驗證碼）',
    ja: 'ローカル受信シミュレータ（MX レコード不要で受信と認証コード抽出をテスト）',
    ko: '로컬 수신 시뮬레이터 (MX 설정 없이 수신 및 인증번호 추출 테스트)',
    de: 'Lokaler Empfangs-Simulator (ohne MX-DNS testen)',
    fr: 'Simulateur de réception local (sans DNS MX)',
    es: 'Simulador local de entrada (sin DNS MX)'
  },
  collapse: {
    'zh-TW': '收起',
    ja: '閉じる',
    ko: '접기',
    de: 'Einklappen',
    fr: 'Réduire',
    es: 'Contraer'
  },
  expandTest: {
    'zh-TW': '展開測試',
    ja: 'テストを開く',
    ko: '시뮬레이터 열기',
    de: 'Simulator öffnen',
    fr: 'Ouvrir le simulateur',
    es: 'Abrir simulador'
  },
  simRecipient: {
    'zh-TW': '收件信箱',
    ja: '受信エイリアス',
    ko: '수신 별칭',
    de: 'Empfänger-Alias',
    fr: 'Alias destinataire',
    es: 'Alias receptor'
  },
  simSender: {
    'zh-TW': '寄件人信箱',
    ja: '送信元アドレス',
    ko: '발신자 이메일',
    de: 'Absenderadresse',
    fr: 'Expéditeur',
    es: 'Remitente'
  },
  simSubject: {
    'zh-TW': '主旨',
    ja: '件名',
    ko: '제목',
    de: 'Betreff',
    fr: 'Objet',
    es: 'Asunto'
  },
  simBody: {
    'zh-TW': '內文',
    ja: '本文',
    ko: '본문',
    de: 'Nachricht',
    fr: 'Corps',
    es: 'Cuerpo'
  },
  runSimButton: {
    'zh-TW': '傳送模擬收信',
    ja: '受信をシミュレート',
    ko: '수신 시뮬레이션',
    de: 'Empfang simulieren',
    fr: 'Simuler la réception',
    es: 'Simular recepción'
  },
  simSuccess: {
    'zh-TW': '模擬收信成功',
    ja: '模擬受信に成功しました',
    ko: '수신 시뮬레이션 성공',
    de: 'Empfang erfolgreich simuliert',
    fr: 'Réception simulée avec succès',
    es: 'Recepción simulada con éxito'
  },
  simSuccessOtp: {
    'zh-TW': '模擬收信成功（驗證碼: {code}）',
    ja: '模擬受信に成功（認証コード: {code}）',
    ko: '수신 시뮬레이션 성공 (인증번호: {code})',
    de: 'Simuliert (OTP: {code})',
    fr: 'Simulé (OTP : {code})',
    es: 'Simulado (OTP: {code})'
  },
  simBlockedMuted: {
    'zh-TW': '攔截成功：該信箱目前處於「已暫停」狀態',
    ja: '拒否：このエイリアスは一時停止中です',
    ko: '차단됨: 별칭이 일시중지 상태입니다',
    de: 'Abgelehnt: Alias ist pausiert',
    fr: 'Rejeté : alias en pause',
    es: 'Rechazado: alias pausado'
  },
  simBlockedRule: {
    'zh-TW': '攔截成功：命中該使用者的信箱攔截規則',
    ja: '拒否：ユーザーの送信元ブロックルールに一致',
    ko: '차단됨: 사용자 발신자 차단 규칙과 일치',
    de: 'Abgelehnt: Blockierregel getroffen',
    fr: 'Rejeté : règle de blocage déclenchée',
    es: 'Rechazado: regla de bloqueo aplicada'
  },
  simBlockedMissing: {
    'zh-TW': '收信被拒絕：找不到目標信箱地址',
    ja: '拒否：宛先エイリアスが見つかりません',
    ko: '거부됨: 대상 별칭을 찾을 수 없습니다',
    de: 'Abgelehnt: Ziel-Alias nicht gefunden',
    fr: 'Rejeté : alias introuvable',
    es: 'Rechazado: alias no encontrado'
  },
  simFailed: {
    'zh-TW': '模擬失敗',
    ja: 'シミュレーション失敗',
    ko: '시뮬레이션 실패',
    de: 'Simulation fehlgeschlagen',
    fr: 'Échec de simulation',
    es: 'Error en la simulación'
  },
  userListDesc: {
    'zh-TW': '管理所有註冊使用者、改密、設定權限身分以及啟用/停用帳號',
    ja: '登録ユーザーの管理、パスワード変更、ロール割当、ステータス制御',
    ko: '가입된 사용자, 비밀번호 초기화, 역할 및 계정 상태 관리',
    de: 'Benutzer verwalten, Passwörter zurücksetzen, Rollen zuweisen',
    fr: 'Gérer les utilisateurs, mots de passe, rôles et statuts',
    es: 'Gestionar usuarios, contraseñas, roles y estado de cuentas'
  },
  searchUserPlaceholder: {
    'zh-TW': '輸入信箱搜尋...',
    ja: 'メールアドレスで検索...',
    ko: '이메일로 검색...',
    de: 'Nach E-Mail suchen...',
    fr: 'Rechercher par e-mail...',
    es: 'Buscar por correo...'
  },
  filterUserStatus: {
    'zh-TW': '篩選使用者狀態',
    ja: '状態で絞り込み',
    ko: '상태 필터',
    de: 'Status filtern',
    fr: 'Filtrer par statut',
    es: 'Filtrar estado'
  },
  allStatuses: {
    'zh-TW': '全部狀態',
    ja: 'すべて',
    ko: '전체 상태',
    de: 'Alle Status',
    fr: 'Tous les statuts',
    es: 'Todos los estados'
  },
  addUser: {
    'zh-TW': '新增使用者',
    ja: 'ユーザー追加',
    ko: '사용자 추가',
    de: 'Benutzer hinzufügen',
    fr: 'Ajouter',
    es: 'Añadir usuario'
  },
  emailPrefixPlaceholder: {
    'zh-TW': '信箱前綴',
    ja: 'メール前綴',
    ko: '이메일 접두사',
    de: 'Präfix',
    fr: 'Préfixe',
    es: 'Prefijo'
  },
  selectDomainAria: {
    'zh-TW': '選擇網域',
    ja: 'ドメイン選択',
    ko: '도메인 선택',
    de: 'Domain wählen',
    fr: 'Choisir le domaine',
    es: 'Seleccionar dominio'
  },
  passwordMin6Placeholder: {
    'zh-TW': '密碼（至少 6 位）',
    ja: 'パスワード（6文字以上）',
    ko: '비밀번호 (6자 이상)',
    de: 'Passwort (min. 6 Zeichen)',
    fr: 'Mot de passe (min. 6 car.)',
    es: 'Contraseña (mín. 6 car.)'
  },
  roleIdentityAria: {
    'zh-TW': '權限身分',
    ja: 'ロール',
    ko: '역할 그룹',
    de: 'Rollengruppe',
    fr: 'Groupe de rôles',
    es: 'Grupo de roles'
  },
  noMatchingUsers: {
    'zh-TW': '沒有符合的使用者',
    ja: '一致するユーザーがいません',
    ko: '일치하는 사용자가 없습니다',
    de: 'Keine passenden Benutzer',
    fr: 'Aucun utilisateur correspondant',
    es: 'Sin usuarios coincidentes'
  },
  userMetaLine: {
    'zh-TW': '使用者名稱：{name} · 信箱數量 {aliases} · 註冊時間 {date}',
    ja: '名前: {name} · エイリアス: {aliases} · 登録: {date}',
    ko: '이름: {name} · 별칭: {aliases} · 가입: {date}',
    de: 'Name: {name} · Aliase: {aliases} · Beitritt: {date}',
    fr: 'Nom : {name} · Alias : {aliases} · Inscrit : {date}',
    es: 'Nombre: {name} · Alias: {aliases} · Registro: {date}'
  },
  setRoleForUserAria: {
    'zh-TW': '設定 {email} 權限',
    ja: '{email} のロール設定',
    ko: '{email} 역할 설정',
    de: 'Rolle für {email} setzen',
    fr: 'Définir le rôle de {email}',
    es: 'Definir rol para {email}'
  },
  changedRoleNotify: {
    'zh-TW': '已修改 {email} 的權限身分',
    ja: '{email} のロールを更新しました',
    ko: '{email}의 역할이 변경되었습니다',
    de: 'Rolle für {email} aktualisiert',
    fr: 'Rôle mis à jour pour {email}',
    es: 'Rol actualizado para {email}'
  },
  changeFailed: {
    'zh-TW': '修改失敗',
    ja: '更新に失敗しました',
    ko: '변경 실패',
    de: 'Aktualisierung fehlgeschlagen',
    fr: 'Échec de la mise à jour',
    es: 'Error al actualizar'
  },
  resetPasswordBtn: {
    'zh-TW': '改密',
    ja: 'パス変更',
    ko: '비밀번호',
    de: 'Passwort',
    fr: 'Mot de passe',
    es: 'Clave'
  },
  userEnabledNotify: {
    'zh-TW': '已啟用使用者',
    ja: 'ユーザーを有効化しました',
    ko: '사용자가 활성화되었습니다',
    de: 'Benutzer aktiviert',
    fr: 'Utilisateur activé',
    es: 'Usuario habilitado'
  },
  userBannedNotify: {
    'zh-TW': '已停用使用者',
    ja: 'ユーザーを停止しました',
    ko: '사용자가 비활성화되었습니다',
    de: 'Benutzer deaktiviert',
    fr: 'Utilisateur suspendu',
    es: 'Usuario deshabilitado'
  },
  deleteUserTitle: {
    'zh-TW': '刪除使用者',
    ja: 'ユーザー削除',
    ko: '사용자 삭제',
    de: 'Benutzer löschen',
    fr: 'Supprimer l’utilisateur',
    es: 'Eliminar usuario'
  },
  deletedUserNotify: {
    'zh-TW': '已刪除使用者 {email}',
    ja: 'ユーザー {email} を削除しました',
    ko: '사용자 {email} 삭제됨',
    de: 'Benutzer {email} gelöscht',
    fr: 'Utilisateur {email} supprimé',
    es: 'Usuario {email} eliminado'
  },
  enterNewPwdMin6: {
    'zh-TW': '輸入新密碼（至少 6 位）...',
    ja: '新しいパスワード（6文字以上）...',
    ko: '새 비밀번호 (6자 이상)...',
    de: 'Neues Passwort (min. 6 Zeichen)...',
    fr: 'Nouveau mot de passe (min. 6)...',
    es: 'Nueva contraseña (mín. 6)...'
  },
  pwdMin6Error: {
    'zh-TW': '密碼至少 6 位',
    ja: 'パスワードは6文字以上必要です',
    ko: '비밀번호는 최소 6자여야 합니다',
    de: 'Mindestens 6 Zeichen erforderlich',
    fr: 'Au moins 6 caractères requis',
    es: 'Mínimo 6 caracteres'
  },
  savePassword: {
    'zh-TW': '儲存密碼',
    ja: 'パスワード保存',
    ko: '비밀번호 저장',
    de: 'Passwort speichern',
    fr: 'Enregistrer',
    es: 'Guardar contraseña'
  },
  resetPwdSuccess: {
    'zh-TW': '已重設 {email} 的登入密碼',
    ja: '{email} のパスワードをリセットしました',
    ko: '{email}의 비밀번호가 초기화되었습니다',
    de: 'Passwort für {email} zurückgesetzt',
    fr: 'Mot de passe réinitialisé pour {email}',
    es: 'Contraseña restablecida para {email}'
  },
  addUserValidationError: {
    'zh-TW': '請輸入信箱前綴與至少 6 位密碼',
    ja: 'メール前綴と6文字以上のパスワードを入力してください',
    ko: '이메일 접두사와 6자 이상의 비밀번호를 입력하세요',
    de: 'Präfix und Passwort (min. 6 Zeichen) eingeben',
    fr: 'Saisir préfixe et mot de passe (min. 6)',
    es: 'Ingresa prefijo y contraseña (mín. 6)'
  },
  addSuccessWithTarget: {
    'zh-TW': '新增成功：{target}',
    ja: '追加しました：{target}',
    ko: '추가됨: {target}',
    de: 'Hinzugefügt: {target}',
    fr: 'Ajouté : {target}',
    es: 'Añadido: {target}'
  },
  addUserFailed: {
    'zh-TW': '新增使用者失敗',
    ja: 'ユーザー追加に失敗しました',
    ko: '사용자 추가 실패',
    de: 'Benutzer konnte nicht hinzugefügt werden',
    fr: 'Échec de l’ajout',
    es: 'Error al añadir usuario'
  },
  roleControlDesc: {
    'zh-TW': '設定權限身分的使用網域、郵件攔截、可建立信箱數與寄信次數配額',
    ja: 'ロールごとの許可ドメイン、受信拒否、エイリアス上限、送信制限を設定',
    ko: '역할별 허용 도메인, 차단 규칙, 별칭 및 발신 할당량을 설정합니다',
    de: 'Erlaubte Domains, Filter, Alias- und Sendelimits pro Rolle konfigurieren',
    fr: 'Configurer domaines, filtres, limites d’alias et quotas par rôle',
    es: 'Configurar dominios, filtros y límites por rol'
  },
  newRolePlaceholder: {
    'zh-TW': '新增身分名稱...',
    ja: '新しいロール名...',
    ko: '새 역할 이름...',
    de: 'Neuer Rollenname...',
    fr: 'Nom du rôle...',
    es: 'Nombre del rol...'
  },
  addRoleTitle: {
    'zh-TW': '新增身分',
    ja: 'ロール追加',
    ko: '역할 추가',
    de: 'Rolle hinzufügen',
    fr: 'Ajouter un rôle',
    es: 'Añadir rol'
  },
  roleSummaryMeta: {
    'zh-TW': '信箱 {aliases} · 寄信 {sendMode}',
    ja: 'エイリアス {aliases} · 送信 {sendMode}',
    ko: '별칭 {aliases} · 발신 {sendMode}',
    de: 'Aliase {aliases} · Versand {sendMode}',
    fr: 'Alias {aliases} · Envoi {sendMode}',
    es: 'Alias {aliases} · Envío {sendMode}'
  },
  roleQuotaSuffix: {
    'zh-TW': '{count}個',
    ja: '{count}件',
    ko: '{count}개',
    de: '{count}',
    fr: '{count}',
    es: '{count}'
  },
  setAsDefault: {
    'zh-TW': '設為預設',
    ja: '既定にする',
    ko: '기본으로 설정',
    de: 'Als Standard',
    fr: 'Par défaut',
    es: 'Predeterminado'
  },
  setAsDefaultNotify: {
    'zh-TW': '已將「{name}」設為預設身分',
    ja: '「{name}」を既定ロールに設定しました',
    ko: '"{name}"을(를) 기본 역할로 설정했습니다',
    de: '„{name}“ als Standardrolle festgelegt',
    fr: '« {name} » défini comme rôle par défaut',
    es: '"{name}" establecido como rol predeterminado'
  },
  deleteSuccess: {
    'zh-TW': '刪除成功',
    ja: '削除しました',
    ko: '삭제되었습니다',
    de: 'Erfolgreich gelöscht',
    fr: 'Supprimé avec succès',
    es: 'Eliminado correctamente'
  },
  roleNameLabel: {
    'zh-TW': '名稱',
    ja: '名前',
    ko: '이름',
    de: 'Name',
    fr: 'Nom',
    es: 'Nombre'
  },
  roleDescLabel: {
    'zh-TW': '描述',
    ja: '説明',
    ko: '설명',
    de: 'Beschreibung',
    fr: 'Description',
    es: 'Descripción'
  },
  roleSortLabel: {
    'zh-TW': '排序',
    ja: '並び順',
    ko: '정렬 순서',
    de: 'Sortierung',
    fr: 'Ordre',
    es: 'Orden'
  },
  availDomainsLabel: {
    'zh-TW': '可用網域（多個用逗號分隔，留空可用全部網域）',
    ja: '許可ドメイン（カンマ区切り、空欄で全ドメイン許可）',
    ko: '허용 도메인 (쉼표 구분, 비워두면 전체 허용)',
    de: 'Erlaubte Domains (kommagetrennt, leer = alle)',
    fr: 'Domaines autorisés (séparés par virgule, vide = tous)',
    es: 'Dominios permitidos (por comas, vacío = todos)'
  },
  availDomainsPlaceholder: {
    'zh-TW': '留空預設可用全部網域',
    ja: '空欄ですべてのドメインを許可',
    ko: '비워두면 모든 설정된 도메인 허용',
    de: 'Leer erlaubt alle Domains',
    fr: 'Vide autorise tous les domaines',
    es: 'Vacío permite todos los dominios'
  },
  banPatternsLabel: {
    'zh-TW': '郵件攔截（攔截指定寄件人或網域來信）',
    ja: '送信元ブロック（指定ドメインまたはアドレスを拒否）',
    ko: '발신자 차단 규칙 (지정 발신자/도메인 차단)',
    de: 'Absender-Blockierregeln',
    fr: 'Règles de blocage d’expéditeurs',
    es: 'Reglas de bloqueo de remitentes'
  },
  banPatternsPlaceholder: {
    'zh-TW': '例如：spam.test, promo@',
    ja: '例：spam.test, promo@',
    ko: '예: spam.test, promo@',
    de: 'z. B. spam.test, promo@',
    fr: 'ex. spam.test, promo@',
    es: 'ej. spam.test, promo@'
  },
  maxAliasesLabel: {
    'zh-TW': '信箱建立上限（0 = 無限制）',
    ja: 'エイリアス作成上限（0 = 無制限）',
    ko: '최대 별칭 수 (0 = 무제한)',
    de: 'Max. Aliase (0 = Unbegrenzt)',
    fr: 'Max. alias (0 = Illimité)',
    es: 'Máx. alias (0 = Ilimitado)'
  },
  sendLimitModeLabel: {
    'zh-TW': '郵件傳送限制',
    ja: '送信制限モード',
    ko: '발신 제한 모드',
    de: 'Versandlimit-Modus',
    fr: 'Mode de quota d’envoi',
    es: 'Modo de límite de envío'
  },
  sendCountLabel: {
    'zh-TW': '傳送次數（每天 / 總數）',
    ja: '送信数（日別 / 合計）',
    ko: '발신 횟수 (일일 / 총합)',
    de: 'Sendelimit (Täglich / Gesamt)',
    fr: 'Limite d’envoi (Jour / Total)',
    es: 'Límite de envío (Diario / Total)'
  },
  sendModeLimitDay: {
    'zh-TW': '每天次數限制',
    ja: '1日の上限',
    ko: '일일 한도',
    de: 'Tageslimit',
    fr: 'Limite quotidienne',
    es: 'Límite diario'
  },
  sendModeLimitCount: {
    'zh-TW': '總傳送次數限制',
    ja: '総送信上限',
    ko: '총 한도',
    de: 'Gesamtlimit',
    fr: 'Limite totale',
    es: 'Límite total'
  },
  sendModeLimitInternal: {
    'zh-TW': '僅站內互寄',
    ja: 'サイト内メールのみ',
    ko: '내부 메일만',
    de: 'Nur intern',
    fr: 'Interne uniquement',
    es: 'Solo interno'
  },
  sendModeLimitBan: {
    'zh-TW': '停用寄信',
    ja: '送信禁止',
    ko: '발신 금지',
    de: 'Versand sperren',
    fr: 'Désactiver l’envoi',
    es: 'Desactivar envío'
  },
  functionPermissions: {
    'zh-TW': '功能權限',
    ja: '機能権限',
    ko: '기능 권한',
    de: 'Berechtigungen',
    fr: 'Permissions',
    es: 'Permisos'
  },
  permAliasMintLabel: {
    'zh-TW': '建立信箱',
    ja: 'エイリアス作成',
    ko: '별칭 생성',
    de: 'Aliase erstellen',
    fr: 'Créer des alias',
    es: 'Crear alias'
  },
  permAliasMintDesc: {
    'zh-TW': '允許在身分池中建立與衍生新信箱',
    ja: 'エイリアス一覧で新しいアドレスを作成可能にします',
    ko: '별칭 목록에서 새 이메일을 생성할 수 있습니다',
    de: 'Erlaubt das Erstellen neuer Aliase',
    fr: 'Autorise la création de nouveaux alias',
    es: 'Permite crear nuevos alias'
  },
  permAliasDeleteLabel: {
    'zh-TW': '刪除信箱',
    ja: 'エイリアス削除',
    ko: '별칭 삭제',
    de: 'Aliase löschen',
    fr: 'Supprimer des alias',
    es: 'Eliminar alias'
  },
  permAliasDeleteDesc: {
    'zh-TW': '允許使用者註銷或刪除自己的副信箱',
    ja: '副メールアドレスの削除を許可します',
    ko: '보조 이메일 별칭 삭제를 허용합니다',
    de: 'Erlaubt das Löschen sekundärer Aliase',
    fr: 'Autorise la suppression des alias secondaires',
    es: 'Permite eliminar alias secundarios'
  },
  permEmailSendLabel: {
    'zh-TW': '郵件傳送',
    ja: 'メール送信',
    ko: '메일 발송',
    de: 'E-Mails senden',
    fr: 'Envoyer des e-mails',
    es: 'Enviar correos'
  },
  permEmailSendDesc: {
    'zh-TW': '允許撰寫、回覆與轉寄郵件（受配額限制約束）',
    ja: '新規作成・返信・転送を許可します',
    ko: '메일 작성, 답장 및 전달을 허용합니다',
    de: 'Erlaubt Verfassen, Antworten und Weiterleiten',
    fr: 'Autorise rédaction, réponse et transfert',
    es: 'Permite redactar, responder y reenviar'
  },
  permTrashRestoreLabel: {
    'zh-TW': '刪除與還原',
    ja: 'ゴミ箱・復元',
    ko: '삭제 및 복원',
    de: 'Papierkorb & Wiederherstellen',
    fr: 'Corbeille & Restauration',
    es: 'Papelera y Restaurar'
  },
  permTrashRestoreDesc: {
    'zh-TW': '允許將郵件移入最近刪除並隨時還原',
    ja: 'ゴミ箱への移動と復元を許可します',
    ko: '휴지통 이동 및 복원을 허용합니다',
    de: 'Erlaubt Verschieben in Papierkorb und Wiederherstellen',
    fr: 'Autorise mise à la corbeille et restauration',
    es: 'Permite mover a papelera y restaurar'
  },
  permPermDeleteLabel: {
    'zh-TW': '徹底刪除',
    ja: '完全削除',
    ko: '영구 삭제',
    de: 'Endgültig löschen',
    fr: 'Suppression définitive',
    es: 'Eliminar para siempre'
  },
  permPermDeleteDesc: {
    'zh-TW': '允許從最近刪除中永久清除郵件',
    ja: 'ゴミ箱からの完全削除を許可します',
    ko: '휴지통에서 메일을 영구 삭제할 수 있습니다',
    de: 'Erlaubt dauerhaftes Löschen aus dem Papierkorb',
    fr: 'Autorise la suppression définitive',
    es: 'Permite eliminar definitivamente de la papelera'
  },
  permEmailTranslateLabel: {
    'zh-TW': '雙語翻譯',
    ja: '自動翻訳',
    ko: '자동 번역',
    de: 'Auto-Übersetzung',
    fr: 'Traduction auto',
    es: 'Traducción auto'
  },
  permEmailTranslateDesc: {
    'zh-TW': '允許將外語郵件自動翻譯為目前介面語言',
    ja: '外国語メールの自動二言語翻訳を許可します',
    ko: '외국어 메일 자동 번역을 허용합니다',
    de: 'Erlaubt automatische zweisprachige Übersetzung',
    fr: 'Autorise la traduction bilingue automatique',
    es: 'Permite traducción bilingüe automática'
  },
  permUserDeleteLabel: {
    'zh-TW': '帳戶註銷',
    ja: 'アカウント自己削除',
    ko: '계정 자진 탈퇴',
    de: 'Konto selbst löschen',
    fr: 'Suppression de compte',
    es: 'Autoeliminación'
  },
  permUserDeleteDesc: {
    'zh-TW': '允許一般使用者在個人設定中自助註銷帳號',
    ja: '通常ユーザーが自身のアカウントを削除できるようにします',
    ko: '일반 사용자가 자신의 계정을 영구 삭제할 수 있습니다',
    de: 'Erlaubt Mitgliedern, ihr Konto selbst zu löschen',
    fr: 'Autorise les membres à supprimer leur compte',
    es: 'Permite a miembros eliminar su propia cuenta'
  },
  permAdminLabel: {
    'zh-TW': '管理員權限',
    ja: '管理コンソール',
    ko: '관리 콘솔',
    de: 'Admin-Konsole',
    fr: 'Console Admin',
    es: 'Consola Admin'
  },
  permAdminDesc: {
    'zh-TW': '允許存取分析頁、使用者列表、權限控制與系統設定',
    ja: '分析・ユーザー・ロール・招待キー・システム設定へのアクセスを許可',
    ko: '통계, 사용자, 역할, 가입 키 및 시스템 설정 접근 허용',
    de: 'Erlaubt Zugriff auf Statistik, Benutzer, Rollen und Einstellungen',
    fr: 'Autorise l’accès aux statistiques, utilisateurs, rôles et réglages',
    es: 'Permite acceso a analítica, usuarios, roles y ajustes'
  },
  defaultNewRoleDesc: {
    'zh-TW': '一般使用者身分',
    ja: '標準ユーザーロール',
    ko: '표준 사용자 역할',
    de: 'Standard-Benutzerrolle',
    fr: 'Rôle utilisateur standard',
    es: 'Rol de usuario estándar'
  },
  addFailed: {
    'zh-TW': '新增失敗',
    ja: '追加に失敗しました',
    ko: '추가 실패',
    de: 'Hinzufügen fehlgeschlagen',
    fr: 'Échec de l’ajout',
    es: 'Error al añadir'
  },
  saveFailed: {
    'zh-TW': '儲存失敗',
    ja: '保存に失敗しました',
    ko: '저장 실패',
    de: 'Speichern fehlgeschlagen',
    fr: 'Échec de l’enregistrement',
    es: 'Error al guardar'
  },
  sortAscTitle: {
    'zh-TW': '目前：依註冊從早到晚排序（點擊切換倒序）',
    ja: '登録が古い順（クリックで新しい順）',
    ko: '오래된 순 (클릭 시 최신순)',
    de: 'Älteste zuerst (klicken für Neueste)',
    fr: 'Plus anciens d’abord (cliquer pour inverser)',
    es: 'Más antiguos primero (clic para invertir)'
  },
  sortDescTitle: {
    'zh-TW': '目前：依註冊從新到舊排序（點擊切換正序）',
    ja: '登録が新しい順（クリックで古い順）',
    ko: '최신순 (클릭 시 오래된 순)',
    de: 'Neueste zuerst (klicken für Älteste)',
    fr: 'Plus récents d’abord (cliquer pour inverser)',
    es: 'Más recientes primero (clic para invertir)'
  },
  batchDeleteBtn: {
    'zh-TW': '批次刪除 ({count})',
    ja: '選択を削除 ({count})',
    ko: '선택 삭제 ({count})',
    de: 'Auswahl löschen ({count})',
    fr: 'Supprimer ({count})',
    es: 'Eliminar ({count})'
  },
  batchDeletedNotify: {
    'zh-TW': '已批次刪除 {count} 位使用者',
    ja: '{count} 名のユーザーを削除しました',
    ko: '{count}명의 사용자를 삭제했습니다',
    de: '{count} Benutzer gelöscht',
    fr: '{count} utilisateur(s) supprimé(s)',
    es: '{count} usuario(s) eliminado(s)'
  },
  userStatsLine: {
    'zh-TW': '收件 {inbound} · 寄件 {outbound} · 信箱 {aliases} · 註冊 {date}',
    ja: '受信 {inbound} · 送信 {outbound} · 枠 {aliases} · 登録 {date}',
    ko: '수신 {inbound} · 발신 {outbound} · 별칭 {aliases} · 가입 {date}',
    de: 'Ein {inbound} · Aus {outbound} · Aliase {aliases} · {date}',
    fr: 'Reçus {inbound} · Envoyés {outbound} · Alias {aliases} · {date}',
    es: 'Recibidos {inbound} · Enviados {outbound} · Alias {aliases} · {date}'
  },
  userAliasesBtn: {
    'zh-TW': '信箱明細',
    ja: 'エイリアス',
    ko: '별칭 목록',
    de: 'Aliase',
    fr: 'Alias',
    es: 'Alias'
  },
  userDetailsBtn: {
    'zh-TW': '詳情',
    ja: '詳細',
    ko: '상세',
    de: 'Details',
    fr: 'Détails',
    es: 'Detalles'
  },
  resetSendQuotaBtn: {
    'zh-TW': '重設寄信計數',
    ja: '送信枠リセット',
    ko: '발신 횟수 초기화',
    de: 'Limit zurücksetzen',
    fr: 'Réinit. quota',
    es: 'Restablecer cuota'
  },
  resetSendQuotaSuccess: {
    'zh-TW': '已重設 {email} 的寄信統計計數',
    ja: '{email} の送信カウンターをリセットしました',
    ko: '{email}의 발신 횟수를 초기화했습니다',
    de: 'Sendekontingent für {email} zurückgesetzt',
    fr: 'Quota réinitialisé pour {email}',
    es: 'Cuota restablecida para {email}'
  },
  userAliasesModalTitle: {
    'zh-TW': '{email} 名下信箱列表',
    ja: '{email} のメール一覧',
    ko: '{email}의 이메일 목록',
    de: 'Postfächer von {email}',
    fr: 'Boîtes de {email}',
    es: 'Buzones de {email}'
  },
  userDetailsModalTitle: {
    'zh-TW': '使用者詳情 · {email}',
    ja: 'ユーザー詳細 · {email}',
    ko: '사용자 정보 · {email}',
    de: 'Benutzerdetails · {email}',
    fr: 'Détails · {email}',
    es: 'Detalles · {email}'
  },
  primaryAliasTag: {
    'zh-TW': '主信箱',
    ja: 'メイン',
    ko: '기본',
    de: 'Primär',
    fr: 'Principal',
    es: 'Principal'
  },
  noUserAliases: {
    'zh-TW': '暫無別名信箱',
    ja: 'エイリアスがありません',
    ko: '별칭이 없습니다',
    de: 'Keine Aliase gefunden',
    fr: 'Aucun alias trouvé',
    es: 'Sin alias'
  },
  aliasLimitLabel: {
    'zh-TW': '信箱數量上限',
    ja: 'エイリアス上限',
    ko: '별칭 할당량',
    de: 'Alias-Limit',
    fr: 'Quota d’alias',
    es: 'Límite de alias'
  },
  userPermissionsLabel: {
    'zh-TW': '授予的功能權限',
    ja: '付与された権限',
    ko: '부여된 권한',
    de: 'Gewährte Rechte',
    fr: 'Permissions accordées',
    es: 'Permisos otorgados'
  },
  userDomainsLabel: {
    'zh-TW': '允許使用的網域',
    ja: '許可ドメイン',
    ko: '허용 도메인',
    de: 'Erlaubte Domains',
    fr: 'Domaines autorisés',
    es: 'Dominios permitidos'
  },
  allDomainsAllowed: {
    'zh-TW': '全部系統網域',
    ja: 'すべてのシステムドメイン',
    ko: '전체 시스템 도메인',
    de: 'Alle konfigurierten Domains',
    fr: 'Tous les domaines',
    es: 'Todos los dominios'
  },
  userBanRulesLabel: {
    'zh-TW': '來信攔截規則',
    ja: 'ブロックルール',
    ko: '차단 규칙',
    de: 'Blockierregeln',
    fr: 'Règles de blocage',
    es: 'Reglas de bloqueo'
  },
  noneTag: {
    'zh-TW': '無',
    ja: 'なし',
    ko: '없음',
    de: 'Keine',
    fr: 'Aucun',
    es: 'Ninguno'
  },
  clickDomainTagHint: {
    'zh-TW': '點擊快速新增/移除站點網域：',
    ja: 'クリックでドメインを切り替え：',
    ko: '도메인 빠른 토글:',
    de: 'Domains schnell umschalten:',
    fr: 'Basculer rapidement les domaines :',
    es: 'Alternar dominios:'
  },
  roleSummaryBannerTitle: {
    'zh-TW': '一般使用者能力與限制摘要',
    ja: 'メンバー権限・制限の概要',
    ko: '일반 사용자 권한 및 제한 요약',
    de: 'Mitglieder-Rechte & Limits',
    fr: 'Résumé des droits membre',
    es: 'Resumen de permisos y límites'
  },
  cleanInvalidBtn: {
    'zh-TW': '清理失效',
    ja: '期限切れを削除',
    ko: '만료 정리',
    de: 'Ungültige löschen',
    fr: 'Nettoyer',
    es: 'Limpiar inválidos'
  },
  cleanedInvitesNotify: {
    'zh-TW': '已清理 {count} 個已用盡或已過期註冊碼',
    ja: '使用済み・期限切れキーを {count} 件削除しました',
    ko: '소진/만료된 가입 키 {count}개를 정리했습니다',
    de: '{count} verbrauchte/abgelaufene Schlüssel bereinigt',
    fr: '{count} clé(s) épuisée(s)/expirée(s) nettoyée(s)',
    es: '{count} clave(s) agotada(s)/expirada(s) eliminada(s)'
  },
  bindRoleLabel: {
    'zh-TW': '綁定權限身分',
    ja: '割当ロール',
    ko: '연결된 역할 그룹',
    de: 'Zugewiesene Rolle',
    fr: 'Rôle assigné',
    es: 'Rol asignado'
  },
  followDefaultRole: {
    'zh-TW': '跟隨系統預設身分',
    ja: 'システム既定ロールを使用',
    ko: '시스템 기본 역할 따르기',
    de: 'Standardrolle verwenden',
    fr: 'Utiliser le rôle par défaut',
    es: 'Usar rol predeterminado'
  },
  expireDateLabel: {
    'zh-TW': '過期時間（留空永久有效）',
    ja: '有効期限（空欄で無期限）',
    ko: '만료일 (비워두면 무기한)',
    de: 'Ablaufdatum (leer = Unbegrenzt)',
    fr: 'Expiration (vide = Jamais)',
    es: 'Caducidad (vacío = Nunca)'
  },
  genRandomCodeTitle: {
    'zh-TW': '隨機產生註冊碼',
    ja: 'ランダムコード生成',
    ko: '무작위 코드 생성',
    de: 'Zufallscode generieren',
    fr: 'Générer un code aléatoire',
    es: 'Generar código aleatorio'
  },
  historyBtn: {
    'zh-TW': '使用紀錄',
    ja: '履歴',
    ko: '사용 기록',
    de: 'Verlauf',
    fr: 'Historique',
    es: 'Historial'
  },
  historyModalTitle: {
    'zh-TW': '註冊碼使用紀錄 · {code}',
    ja: '使用履歴 · {code}',
    ko: '사용 기록 · {code}',
    de: 'Verlauf · {code}',
    fr: 'Historique · {code}',
    es: 'Historial · {code}'
  },
  noUsageHistory: {
    'zh-TW': '暫無使用者使用過此註冊碼',
    ja: 'このコードでの登録履歴はありません',
    ko: '아직 이 코드로 가입한 계정이 없습니다',
    de: 'Noch keine Registrierungen mit diesem Code',
    fr: 'Aucune inscription avec ce code',
    es: 'Aún no hay registros con este código'
  },
  boundRoleTag: {
    'zh-TW': '註冊身分：{role}',
    ja: 'ロール：{role}',
    ko: '역할: {role}',
    de: 'Rolle: {role}',
    fr: 'Rôle : {role}',
    es: 'Rol: {role}'
  },
  usedAtLabel: {
    'zh-TW': '註冊時間：{time}',
    ja: '使用日時：{time}',
    ko: '사용 시간: {time}',
    de: 'Verwendet: {time}',
    fr: 'Utilisé : {time}',
    es: 'Usado: {time}'
  },
  viewUserEmailsBtn: {
    'zh-TW': '檢視郵件',
    ja: 'メール',
    ko: '메일 보기',
    de: 'E-Mails',
    fr: 'E-mails',
    es: 'Correos'
  },
  allTypeAll: {
    'zh-TW': '全部',
    ja: 'すべて',
    ko: '전체',
    de: 'Alle',
    fr: 'Tout',
    es: 'Todo'
  },
  allTypeInbound: {
    'zh-TW': '僅收件',
    ja: '受信',
    ko: '수신만',
    de: 'Eingehend',
    fr: 'Reçus',
    es: 'Entrantes'
  },
  allTypeOutbound: {
    'zh-TW': '僅寄件',
    ja: '送信',
    ko: '발신만',
    de: 'Gesendet',
    fr: 'Envoyés',
    es: 'Enviados'
  },
  allTypeTrash: {
    'zh-TW': '已刪除',
    ja: 'ゴミ箱',
    ko: '삭제됨',
    de: 'Papierkorb',
    fr: 'Corbeille',
    es: 'Papelera'
  },
  ownerUserBadge: {
    'zh-TW': '使用者：{email}',
    ja: 'ユーザー: {email}',
    ko: '사용자: {email}',
    de: 'Benutzer: {email}',
    fr: 'Utilisateur : {email}',
    es: 'Usuario: {email}'
  },
  directionInboundTag: {
    'zh-TW': '收件',
    ja: '受信',
    ko: '수신',
    de: 'Ein',
    fr: 'Reçu',
    es: 'Entrada'
  },
  directionOutboundTag: {
    'zh-TW': '寄件',
    ja: '送信',
    ko: '발신',
    de: 'Aus',
    fr: 'Envoyé',
    es: 'Salida'
  },
  deletedEmailTag: {
    'zh-TW': '已刪除',
    ja: '削除済み',
    ko: '삭제됨',
    de: 'Gelöscht',
    fr: 'Supprimé',
    es: 'Eliminado'
  },
  sortNewestFirst: {
    'zh-TW': '最新優先',
    ja: '新しい順',
    ko: '최신순',
    de: 'Neueste',
    fr: 'Plus récents',
    es: 'Recientes'
  },
  sortOldestFirst: {
    'zh-TW': '最早優先',
    ja: '古い順',
    ko: '오래된 순',
    de: 'Älteste',
    fr: 'Plus anciens',
    es: 'Antiguos'
  },
  filteringByUserLabel: {
    'zh-TW': '已篩選使用者：{email}',
    ja: 'フィルター中：{email}',
    ko: '필터링된 사용자: {email}',
    de: 'Gefiltert nach: {email}',
    fr: 'Filtré par : {email}',
    es: 'Filtrado por: {email}'
  },
  clearUserFilterBtn: {
    'zh-TW': '顯示全部使用者',
    ja: 'すべて表示',
    ko: '전체 사용자 보기',
    de: 'Alle Benutzer anzeigen',
    fr: 'Tout afficher',
    es: 'Ver todos'
  },
  loadMoreEmailsBtn: {
    'zh-TW': '載入更多 ({loaded}/{total})',
    ja: 'さらに読み込む ({loaded}/{total})',
    ko: '더 보기 ({loaded}/{total})',
    de: 'Mehr laden ({loaded}/{total})',
    fr: 'Charger plus ({loaded}/{total})',
    es: 'Cargar más ({loaded}/{total})'
  },
  allEmailsManageHint: {
    'zh-TW': '即時彙整站內全部一般使用者與管理員信箱的收發紀錄',
    ja: '全メンバーおよび管理者のリアルタイム送受信ログ',
    ko: '전체 회원 및 관리자 메일함의 실시간 송수신 기록',
    de: 'Echtzeit-Übersicht aller Mitglieder- und Admin-Postfächer',
    fr: 'Flux global en temps réel de toutes les boîtes mail',
    es: 'Flujo global en tiempo real de todos los buzones'
  },
  auditDirectoryTitle: {
    'zh-TW': '使用者與副信箱歸類',
    ja: 'ユーザー・別名ディレクトリ',
    ko: '사용자 및 보조 메일',
    de: 'Benutzer & Aliase',
    fr: 'Utilisateurs & alias',
    es: 'Usuarios y alias'
  },
  allAuditMails: {
    'zh-TW': '全站歸類彙整',
    ja: 'グループ別すべて',
    ko: '전체 그룹 메일',
    de: 'Alle gruppierten Mails',
    fr: 'Tous les messages groupés',
    es: 'Todos los correos agrupados'
  },
  membersOnlyFilter: {
    'zh-TW': '僅一般使用者',
    ja: 'メンバーのみ',
    ko: '회원만',
    de: 'Nur Mitglieder',
    fr: 'Membres uniquement',
    es: 'Solo miembros'
  },
  customAliasOnlyFilter: {
    'zh-TW': '僅副信箱',
    ja: '作成済み別名',
    ko: '생성된 별칭',
    de: 'Erstellte Aliase',
    fr: 'Alias créés',
    es: 'Alias creados'
  },
  searchUserOrAliasPlaceholder: {
    'zh-TW': '搜尋使用者或副信箱...',
    ja: 'ユーザーやメールを検索...',
    ko: '사용자 또는 별칭 검색...',
    de: 'Benutzer oder Postfach suchen...',
    fr: 'Rechercher utilisateur ou boîte...',
    es: 'Buscar usuario o buzón...'
  },
  memberRoleBadge: {
    'zh-TW': '一般使用者',
    ja: 'メンバー',
    ko: '회원',
    de: 'Mitglied',
    fr: 'Membre',
    es: 'Miembro'
  },
  adminRoleBadge: {
    'zh-TW': '管理員',
    ja: '管理者',
    ko: '관리자',
    de: 'Admin',
    fr: 'Admin',
    es: 'Admin'
  },
  selfCreatedAliasTag: {
    'zh-TW': '副信箱',
    ja: '作成',
    ko: '보조',
    de: 'Erstellt',
    fr: 'Créé',
    es: 'Creado'
  },
  primaryMailboxTag: {
    'zh-TW': '主信箱',
    ja: 'メイン',
    ko: '기본',
    de: 'Primär',
    fr: 'Principal',
    es: 'Principal'
  },
  inboundShortCount: {
    'zh-TW': '收 {count}',
    ja: '受 {count}',
    ko: '수신 {count}',
    de: 'Ein {count}',
    fr: 'Reçus {count}',
    es: 'Ent {count}'
  },
  outboundShortCount: {
    'zh-TW': '發 {count}',
    ja: '送 {count}',
    ko: '발신 {count}',
    de: 'Aus {count}',
    fr: 'Env {count}',
    es: 'Sal {count}'
  },
  viewModeGrouped: {
    'zh-TW': '依使用者信箱歸類',
    ja: 'グループ表示',
    ko: '그룹별 보기',
    de: 'Gruppiert',
    fr: 'Groupé',
    es: 'Agrupado'
  },
  viewModeTimeline: {
    'zh-TW': '時間流平鋪',
    ja: 'タイムライン',
    ko: '타임라인',
    de: 'Zeitachse',
    fr: 'Chronologie',
    es: 'Línea temporal'
  },
  aliasCountBadge: {
    'zh-TW': '{count} 信箱',
    ja: '{count} 件',
    ko: '{count}개',
    de: '{count} Postfächer',
    fr: '{count} boîtes',
    es: '{count} buzones'
  },
  noMatchingDirectoryUsers: {
    'zh-TW': '暫無符合的使用者或副信箱',
    ja: '一致するユーザーまたはメールがありません',
    ko: '일치하는 사용자나 별칭이 없습니다',
    de: 'Keine passenden Benutzer oder Postfächer',
    fr: 'Aucun utilisateur ou boîte correspondant',
    es: 'Sin usuarios o buzones coincidentes'
  },
  openAuditDirectoryTitle: {
    'zh-TW': '展開使用者與副信箱歸類',
    ja: 'ユーザー・別名分類を開く',
    ko: '사용자 및 별칭 분류 열기',
    de: 'Benutzer- & Alias-Übersicht öffnen',
    fr: 'Ouvrir l’annuaire des boîtes',
    es: 'Abrir directorio de buzones'
  },
  regKeysDesc: {
    'zh-TW': '產生與管理用於使用者註冊驗證的註冊碼',
    ja: '新規登録用の招待コードを作成・管理',
    ko: '회원가입용 초대 코드 생성 및 관리',
    de: 'Einladungscodes für Registrierungen verwalten',
    fr: 'Générer et gérer les clés d’invitation',
    es: 'Generar y gestionar claves de invitación'
  },
  searchRegKeyPlaceholder: {
    'zh-TW': '輸入註冊碼搜尋...',
    ja: '招待コードを検索...',
    ko: '초대 코드 검색...',
    de: 'Einladungscode suchen...',
    fr: 'Rechercher une clé...',
    es: 'Buscar clave...'
  },
  addRegKey: {
    'zh-TW': '新增註冊碼',
    ja: '招待キー作成',
    ko: '새 초대 키',
    de: 'Neuer Schlüssel',
    fr: 'Nouvelle clé',
    es: 'Nueva clave'
  },
  customRegKeyPlaceholder: {
    'zh-TW': '自訂註冊碼（留空自動產生）',
    ja: 'カスタムコード（空欄で自動生成）',
    ko: '사용자 지정 코드 (비워두면 자동 생성)',
    de: 'Eigener Code (leer = automatisch)',
    fr: 'Code personnalisé (vide = auto)',
    es: 'Código personalizado (vacío = auto)'
  },
  maxUsesPlaceholder: {
    'zh-TW': '可用次數',
    ja: '最大利用回数',
    ko: '최대 사용 횟수',
    de: 'Max. Nutzungen',
    fr: 'Utilisations max.',
    es: 'Usos máximos'
  },
  validDaysPlaceholder: {
    'zh-TW': '有效天數',
    ja: '有効日数',
    ko: '유효 일수',
    de: 'Gültigkeit (Tage)',
    fr: 'Jours valides',
    es: 'Días válidos'
  },
  noRegKeys: {
    'zh-TW': '沒有任何註冊碼',
    ja: '招待キーがありません',
    ko: '초대 키가 없습니다',
    de: 'Keine Einladungsschlüssel',
    fr: 'Aucune clé d’invitation',
    es: 'Sin claves de invitación'
  },
  remainingUsesLabel: {
    'zh-TW': '剩餘次數：',
    ja: '残り回数：',
    ko: '남은 횟수: ',
    de: 'Verbleibend: ',
    fr: 'Restant : ',
    es: 'Restantes: '
  },
  exhausted: {
    'zh-TW': '已用盡',
    ja: '上限到達',
    ko: '소진됨',
    de: 'Verbraucht',
    fr: 'Épuisée',
    es: 'Agotada'
  },
  expiresAtLabel: {
    'zh-TW': '有效至期：',
    ja: '有効期限：',
    ko: '만료일: ',
    de: 'Läuft ab: ',
    fr: 'Expire le : ',
    es: 'Caduca: '
  },
  expired: {
    'zh-TW': '已過期',
    ja: '期限切れ',
    ko: '만료됨',
    de: 'Abgelaufen',
    fr: 'Expirée',
    es: 'Caducada'
  },
  permanentValid: {
    'zh-TW': '長期有效',
    ja: '無期限',
    ko: '만료 없음',
    de: 'Läuft nie ab',
    fr: 'Sans expiration',
    es: 'Sin caducidad'
  },
  regKeyCopiedNotify: {
    'zh-TW': '已產生並複製註冊碼：{code}',
    ja: '招待キーを作成してコピーしました：{code}',
    ko: '초대 키 생성 및 복사됨: {code}',
    de: 'Schlüssel erstellt & kopiert: {code}',
    fr: 'Clé créée et copiée : {code}',
    es: 'Clave creada y copiada: {code}'
  },
  regKeyCreateFailed: {
    'zh-TW': '產生註冊碼失敗',
    ja: '招待キーの作成に失敗しました',
    ko: '초대 키 생성 실패',
    de: 'Erstellen fehlgeschlagen',
    fr: 'Échec de création',
    es: 'Error al crear la clave'
  },
  copySuccessCode: {
    'zh-TW': '複製成功：{code}',
    ja: 'コピーしました：{code}',
    ko: '복사됨: {code}',
    de: 'Kopiert: {code}',
    fr: 'Copié : {code}',
    es: 'Copiado: {code}'
  },
  allowRegisterTitle: {
    'zh-TW': '使用者註冊',
    ja: '新規登録を許可',
    ko: '회원가입 허용',
    de: 'Registrierung erlauben',
    fr: 'Inscription ouverte',
    es: 'Permitir registro'
  },
  allowRegisterDesc: {
    'zh-TW': '允許訪客在登入頁自行註冊帳號',
    ja: 'ログイン画面からの新規ユーザー登録を許可します',
    ko: '방문자가 로그인 페이지에서 계정을 생성할 수 있습니다',
    de: 'Besuchern die Registrierung auf der Startseite erlauben',
    fr: 'Autoriser les visiteurs à créer un compte',
    es: 'Permitir a los visitantes registrarse'
  },
  requireInviteTitle: {
    'zh-TW': '註冊金鑰校驗',
    ja: '招待キー必須',
    ko: '초대 키 필수',
    de: 'Einladungsschlüssel erforderlich',
    fr: 'Clé d’invitation requise',
    es: 'Requerir clave de invitación'
  },
  requireInviteDesc: {
    'zh-TW': '開啟後，新使用者註冊必須填寫有效註冊碼',
    ja: '新規登録時に有効な招待コードの入力を必須にします',
    ko: '신규 가입 시 유효한 초대 키 입력을 필수로 합니다',
    de: 'Neue Registrierungen erfordern einen gültigen Einladungscode',
    fr: 'Exiger une clé valide lors de l’inscription',
    es: 'Exigir una clave válida al registrarse'
  },
  multiAliasTitle: {
    'zh-TW': '多號模式（新增信箱）',
    ja: 'マルチエイリアス',
    ko: '다중 별칭 모드',
    de: 'Multi-Alias-Modus',
    fr: 'Mode multi-alias',
    es: 'Modo multialias'
  },
  multiAliasDesc: {
    'zh-TW': '允許一般成員在信箱身分池中建立多個副信箱',
    ja: 'メンバーが複数のメールアドレスを作成できるようにします',
    ko: '회원이 별칭 목록에서 여러 이메일을 생성할 수 있습니다',
    de: 'Mitgliedern erlauben, mehrere Aliase anzulegen',
    fr: 'Permettre aux membres de créer plusieurs alias',
    es: 'Permitir a los miembros crear varios alias'
  },
  reservedPrefixesLabel: {
    'zh-TW': '禁止前綴（保留名稱，英文逗號分隔）',
    ja: '予約済みプレフィックス（カンマ区切り）',
    ko: '예약된 접두사 (쉼표 구분)',
    de: 'Reservierte Präfixe (kommagetrennt)',
    fr: 'Préfixes réservés (séparés par virgule)',
    es: 'Prefijos reservados (separados por comas)'
  },
  mailSettingsHeading: {
    'zh-TW': '郵件設定（Brevo 寄信與收信）',
    ja: 'メールエンジン（Brevo 送受信）',
    ko: '메일 엔진 (Brevo 송수신)',
    de: 'Mail-Engine (Brevo Ein-/Ausgang)',
    fr: 'Moteur mail (Brevo envoi/réception)',
    es: 'Motor de correo (Brevo entrada/salida)'
  },
  domainsLabel: {
    'zh-TW': '可用網域（多個網域用英文逗號分隔）',
    ja: '利用可能ドメイン（カンマ区切り）',
    ko: '사용 가능 도메인 (쉼표 구분)',
    de: 'Verfügbare Domains (kommagetrennt)',
    fr: 'Domaines disponibles (séparés par virgule)',
    es: 'Dominios disponibles (por comas)'
  },
  brevoKeysLabel: {
    'zh-TW': 'Brevo API Key（支援多 Key 換行或逗號分隔自動切換）',
    ja: 'Brevo API Key（複数キーを改行・カンマ区切りで自動切替）',
    ko: 'Brevo API Key (줄바꿈/쉼표로 다중 키 자동 전환)',
    de: 'Brevo API-Schlüssel (komma-/zeilengetrennt für Failover)',
    fr: 'Clés API Brevo (basculement automatique)',
    es: 'Claves API Brevo (conmutación automática)'
  },
  brevoKeysConfigured: {
    'zh-TW': '已設定 {count} 個',
    ja: '{count} 件設定済み',
    ko: '{count}개 설정됨',
    de: '{count} konfiguriert',
    fr: '{count} configurée(s)',
    es: '{count} configurada(s)'
  },
  brevoKeysPlaceholder: {
    'zh-TW': '不修改金鑰請留空；輸入新的 xkeysib-... 將覆蓋目前 Key 列表',
    ja: '変更しない場合は空欄。新しい xkeysib-... を入力すると上書きされます',
    ko: '변경하지 않으려면 비워두세요. 새 xkeysib-... 입력 시 덮어씁니다',
    de: 'Leer lassen zum Behalten; neue xkeysib-... überschreiben aktuelle',
    fr: 'Laisser vide pour conserver ; saisir xkeysib-... pour remplacer',
    es: 'Dejar vacío para mantener; ingresar xkeysib-... para reemplazar'
  },
  brevoWebhookTitle: {
    'zh-TW': 'Brevo Webhook 位址',
    ja: 'Brevo Webhook エンドポイント',
    ko: 'Brevo Webhook 주소',
    de: 'Brevo Webhook-URL',
    fr: 'Point de terminaison Webhook Brevo',
    es: 'Endpoint Webhook Brevo'
  },
  copiedWebhookNotify: {
    'zh-TW': '已複製 Webhook 位址',
    ja: 'Webhook URL をコピーしました',
    ko: 'Webhook URL 복사됨',
    de: 'Webhook-URL kopiert',
    fr: 'URL Webhook copiée',
    es: 'URL de Webhook copiada'
  },
  otpExtractTitle: {
    'zh-TW': '識別驗證碼',
    ja: '認証コード自動抽出',
    ko: '인증번호 자동 추출',
    de: 'OTP automatisch erkennen',
    fr: 'Extraction auto des OTP',
    es: 'Extraer códigos OTP automáticamente'
  },
  otpExtractDesc: {
    'zh-TW': '收到郵件時自動識別擷取驗證碼至驗證碼庫',
    ja: '受信メールから認証コードを自動抽出してコード庫に保存します',
    ko: '수신 메일에서 인증번호를 자동 추출해 저장합니다',
    de: 'Bestätigungscodes automatisch aus eingehenden Mails extrahieren',
    fr: 'Extraire automatiquement les codes des messages entrants',
    es: 'Extraer automáticamente códigos de verificación recibidos'
  },
  autoCleanTitle: {
    'zh-TW': '自動清理（最近刪除保留天數）',
    ja: 'ゴミ箱の自動削除日数',
    ko: '휴지통 자동 비우기 주기',
    de: 'Papierkorb-Aufbewahrung',
    fr: 'Rétention de la corbeille',
    es: 'Retención automática de papelera'
  },
  autoCleanDesc: {
    'zh-TW': '最近刪除中超過指定天數的郵件將被自動徹底清理',
    ja: '指定日数を超えたゴミ箱内のメールを自動的に完全削除します',
    ko: '지정 일수가 지난 휴지통 메일을 자동으로 영구 삭제합니다',
    de: 'E-Mails im Papierkorb nach diesen Tagen endgültig löschen',
    fr: 'Purger automatiquement les e-mails au-delà de ce délai',
    es: 'Eliminar definitivamente correos pasados estos días'
  },
  sysAutoTranslateTitle: {
    'zh-TW': '自動雙語翻譯',
    ja: '自動二言語翻訳',
    ko: '자동 이중언어 번역',
    de: 'Automatische Übersetzung',
    fr: 'Traduction automatique',
    es: 'Traducción automática'
  },
  sysAutoTranslateDesc: {
    'zh-TW': '自動將外語郵件翻譯為目前介面語言（內建免費引擎，免設定可用）',
    ja: '外国語メールを現在の表示言語に自動翻訳します（設定不要）',
    ko: '외국어 메일을 현재 표시 언어로 자동 번역합니다 (기본 엔진)',
    de: 'Fremdsprachige E-Mails automatisch übersetzen (integrierte Engine)',
    fr: 'Traduire automatiquement les e-mails (moteur intégré)',
    es: 'Traducir automáticamente correos extranjeros (motor integrado)'
  },
  systemNoticeLabel: {
    ja: 'システムお知らせ',
    ko: '시스템 공지',
    de: 'Systemhinweis',
    fr: 'Annonce système',
    es: 'Aviso del sistema'
  },
  noticeTitlePlaceholder: {
    ja: 'お知らせタイトル',
    ko: '공지 제목',
    de: 'Hinweistitel',
    fr: 'Titre de l’annonce',
    es: 'Título del aviso'
  },
  noticeContentPlaceholder: {
    ja: 'お知らせ内容',
    ko: '공지 내용',
    de: 'Hinweistext',
    fr: 'Contenu de l’annonce',
    es: 'Contenido del aviso'
  },
  saveConfigFailed: {
    'zh-TW': '儲存設定失敗',
    ja: '設定の保存に失敗しました',
    ko: '설정 저장 실패',
    de: 'Konfiguration konnte nicht gespeichert werden',
    fr: 'Échec de l’enregistrement',
    es: 'Error al guardar la configuración'
  },
  allTypeNoone: {
    'zh-TW': '無人認領',
    ja: '未割当',
    ko: '미할당',
    de: 'Ohne Zuordnung',
    fr: 'Non réclamé',
    es: 'Sin reclamar'
  },
  unclaimedBadge: {
    'zh-TW': '無人認領',
    ja: '未割当',
    ko: '미할당',
    de: 'Nicht beansprucht',
    fr: 'Orphelin',
    es: 'Sin dueño'
  },
  batchCleanEmailsBtn: {
    'zh-TW': '依條件清理',
    ja: '条件削除',
    ko: '조건별 정리',
    de: 'Gefiltert bereinigen',
    fr: 'Nettoyer par filtre',
    es: 'Limpiar por filtro'
  },
  cleanEmailsModalTitle: {
    'zh-TW': '批次條件清理全站郵件',
    ja: '条件指定で一括完全削除',
    ko: '조건별 전체 메일 일괄 삭제',
    de: 'Gefilterte Massenbereinigung',
    fr: 'Nettoyage conditionnel',
    es: 'Limpieza condicional'
  },
  cleanSenderPlaceholder: {
    'zh-TW': '寄件人信箱（選填）',
    ja: '送信元メール（任意）',
    ko: '발신자 이메일 (선택)',
    de: 'Absender (optional)',
    fr: 'Expéditeur (optionnel)',
    es: 'Remitente (opcional)'
  },
  cleanRecipientPlaceholder: {
    'zh-TW': '收件人/自建別名（選填）',
    ja: '宛先/エイリアス（任意）',
    ko: '수신자/별칭 (선택)',
    de: 'Empfänger / Alias (optional)',
    fr: 'Destinataire / alias (optionnel)',
    es: 'Destinatario / alias (opcional)'
  },
  cleanSubjectPlaceholder: {
    'zh-TW': '郵件主旨關鍵字（選填）',
    ja: '件名キーワード（任意）',
    ko: '제목 키워드 (선택)',
    de: 'Betreff-Stichwort (optional)',
    fr: 'Mot-clé objet (optionnel)',
    es: 'Palabra en asunto (opcional)'
  },
  cleanMatchContains: {
    'zh-TW': '包含符合',
    ja: '部分一致',
    ko: '포함',
    de: 'Enthält',
    fr: 'Contient',
    es: 'Contiene'
  },
  cleanMatchPrefix: {
    'zh-TW': '前綴符合',
    ja: '前方一致',
    ko: '접두사 일치',
    de: 'Präfix',
    fr: 'Préfixe',
    es: 'Prefijo'
  },
  cleanMatchEq: {
    'zh-TW': '精確符合',
    ja: '完全一致',
    ko: '정확히 일치',
    de: 'Exakt',
    fr: 'Exact',
    es: 'Exacto'
  },
  cleanOnlyDeletedLabel: {
    'zh-TW': '僅清理已刪除（回收站）中的郵件',
    ja: 'ゴミ箱内の削除済みメールのみ対象',
    ko: '휴지통에 있는 삭제된 메일만 정리',
    de: 'Nur gelöschte Mails im Papierkorb bereinigen',
    fr: 'Uniquement les messages dans la corbeille',
    es: 'Solo limpiar correos en la papelera'
  },
  cleanStartDateLabel: {
    'zh-TW': '起始日期',
    ja: '開始日',
    ko: '시작 날짜',
    de: 'Von Datum',
    fr: 'Date de début',
    es: 'Desde'
  },
  cleanEndDateLabel: {
    'zh-TW': '截止日期',
    ja: '終了日',
    ko: '종료 날짜',
    de: 'Bis Datum',
    fr: 'Date de fin',
    es: 'Hasta'
  },
  cleanedEmailsNotify: {
    'zh-TW': '已徹底清理 {count} 封符合條件的郵件',
    ja: '一致したメール {count} 件を完全削除しました',
    ko: '조건과 일치하는 {count}개 메일을 영구 삭제했습니다',
    de: '{count} passende E-Mail(s) endgültig bereinigt',
    fr: '{count} e-mail(s) nettoyé(s) définitivement',
    es: '{count} correo(s) eliminado(s) definitivamente'
  },
  executeCleanupBtn: {
    'zh-TW': '執行徹底清理',
    ja: '完全削除を実行',
    ko: '영구 정리 실행',
    de: 'Bereinigung ausführen',
    fr: 'Purger',
    es: 'Purgar correos'
  },
  exportEmlBtn: {
    'zh-TW': '匯出 .eml',
    ja: '.eml 書出し',
    ko: '.eml 내보내기',
    de: '.eml exportieren',
    fr: 'Exporter .eml',
    es: 'Exportar .eml'
  },
  downloadAttachmentBtn: {
    'zh-TW': '下載',
    ja: 'ダウンロード',
    ko: '다운로드',
    de: 'Laden',
    fr: 'Télécharger',
    es: 'Descargar'
  },
  previewImageBtn: {
    'zh-TW': '預覽',
    ja: 'プレビュー',
    ko: '미리보기',
    de: 'Vorschau',
    fr: 'Aperçu',
    es: 'Vista previa'
  },
  hidePreviewBtn: {
    'zh-TW': '收起',
    ja: '隠す',
    ko: '숨기기',
    de: 'Verbergen',
    fr: 'Masquer',
    es: 'Ocultar'
  },
  attachmentUnavailable: {
    'zh-TW': '僅中繼資料',
    ja: 'メタデータのみ',
    ko: '메타데이터만',
    de: 'Nur Metadaten',
    fr: 'Métadonnées seules',
    es: 'Solo metadatos'
  },
  richModeBtn: {
    'zh-TW': '富文本',
    ja: 'リッチテキスト',
    ko: '서식 텍스트',
    de: 'Rich-Text',
    fr: 'Texte enrichi',
    es: 'Texto enriquecido'
  },
  plainModeBtn: {
    'zh-TW': '純文字',
    ja: 'プレーン',
    ko: '일반 텍스트',
    de: 'Klartext',
    fr: 'Texte brut',
    es: 'Texto plano'
  },
  insertTemplateBtn: {
    'zh-TW': '常用範本',
    ja: '定型文',
    ko: '템플릿',
    de: 'Vorlagen',
    fr: 'Modèles',
    es: 'Plantillas'
  },
  templateOtpReply: {
    'zh-TW': '驗證碼核實回覆',
    ja: '認証コード確認返信',
    ko: '인증번호 확인 답장',
    de: 'OTP-Bestätigung',
    fr: 'Réponse confirmation OTP',
    es: 'Respuesta confirmación OTP'
  },
  templateConfirm: {
    'zh-TW': '收悉確認回覆',
    ja: '受領確認返信',
    ko: '수신 확인 답장',
    de: 'Empfangsbestätigung',
    fr: 'Accusé de réception',
    es: 'Acuse de recibo'
  },
  templateFollowup: {
    'zh-TW': '商務合作跟進',
    ja: '進捗確認',
    ko: '후속 안내',
    de: 'Nachfassung',
    fr: 'Suivi',
    es: 'Seguimiento'
  },
  formattingBold: {
    'zh-TW': '粗體',
    ja: '太字',
    ko: '굵게',
    de: 'Fett',
    fr: 'Gras',
    es: 'Negrita'
  },
  formattingItalic: {
    'zh-TW': '斜體',
    ja: '斜体',
    ko: '기울임꼴',
    de: 'Kursiv',
    fr: 'Italique',
    es: 'Cursiva'
  },
  formattingLink: {
    'zh-TW': '插入連結',
    ja: 'リンク挿入',
    ko: '링크 삽입',
    de: 'Link einfügen',
    fr: 'Insérer un lien',
    es: 'Insertar enlace'
  },
  formattingQuote: {
    'zh-TW': '引用區塊',
    ja: '引用',
    ko: '인용구',
    de: 'Zitat',
    fr: 'Citation',
    es: 'Cita'
  },
  formattingList: {
    'zh-TW': '列表',
    ja: '箇条書き',
    ko: '목록',
    de: 'Liste',
    fr: 'Liste',
    es: 'Lista'
  },
  formattingCode: {
    'zh-TW': '程式碼',
    ja: 'コード',
    ko: '코드',
    de: 'Code',
    fr: 'Code',
    es: 'Código'
  },
  sysCatNotifySec: {
    'zh-TW': '通知與安全',
    ja: '通知・セキュリティ',
    ko: '알림 및 보안',
    de: 'Sicherheit & Hinweise',
    fr: 'Notifications & sécurité',
    es: 'Seguridad y avisos'
  },
  turnstileTitle: {
    'zh-TW': 'Cloudflare Turnstile 人機驗證',
    ja: 'Cloudflare Turnstile 認証',
    ko: 'Cloudflare Turnstile 인증',
    de: 'Cloudflare Turnstile Prüfung',
    fr: 'Vérification Cloudflare Turnstile',
    es: 'Verificación Cloudflare Turnstile'
  },
  turnstileDesc: {
    'zh-TW': '分別為註冊、登入、新增信箱選擇獨立驗證策略：啟用 / 關閉 / 規則',
    ja: '登録・ログイン・エイリアス作成ごとにモード（有効 / 無効 / ルール）を設定',
    ko: '가입, 로그인, 별칭 생성별로 모드(사용 / 끔 / 규칙)를 개별 설정합니다',
    de: 'Modi (Aktiv / Aus / Regel) für Registrierung, Login und Alias getrennt festlegen',
    fr: 'Configurer séparément les modes pour inscription, connexion et alias',
    es: 'Configurar modos independientes para registro, acceso y creación'
  },
  regVerifyLabel: {
    'zh-TW': '註冊驗證',
    ja: '登録認証',
    ko: '가입 인증',
    de: 'Registrierungsprüfung',
    fr: 'Vérif. inscription',
    es: 'Verif. registro'
  },
  loginVerifyLabel: {
    'zh-TW': '登入驗證',
    ja: 'ログイン認証',
    ko: '로그인 인증',
    de: 'Login-Prüfung',
    fr: 'Vérif. connexion',
    es: 'Verif. acceso'
  },
  addVerifyLabel: {
    'zh-TW': '新增驗證',
    ja: '追加認証',
    ko: '추가 인증',
    de: 'Alias-Prüfung',
    fr: 'Vérif. alias',
    es: 'Verif. alias'
  },
  verifyModeOpen: {
    'zh-TW': '啟用',
    ja: '有効',
    ko: '켜짐',
    de: 'Aktiv',
    fr: 'Activé',
    es: 'Activado'
  },
  verifyModeClose: {
    'zh-TW': '關閉',
    ja: '無効',
    ko: '끔',
    de: 'Aus',
    fr: 'Désactivé',
    es: 'Desactivado'
  },
  verifyModeRule: {
    'zh-TW': '規則',
    ja: 'ルール',
    ko: '규칙 기반',
    de: 'Regelbasiert',
    fr: 'Par règle',
    es: 'Por regla'
  },
  verifyRuleCountLabel: {
    'zh-TW': '免驗閾值',
    ja: 'しきい値',
    ko: '임계값',
    de: 'Schwellenwert',
    fr: 'Seuil',
    es: 'Umbral'
  },
  receiveEnabledTitle: {
    'zh-TW': '全站收信總開關',
    ja: 'グローバル受信',
    ko: '전체 수신 허용',
    de: 'Globaler Empfang',
    fr: 'Réception globale',
    es: 'Recepción global'
  },
  receiveEnabledDesc: {
    'zh-TW': '關閉後暫停接收外部與內部入站郵件',
    ja: 'オフにするとサイト全体のメール受信を一時停止します',
    ko: '끄면 사이트 전체 메일 수신을 일시 중지합니다',
    de: 'Pausiert den E-Mail-Empfang für die gesamte Website',
    fr: 'Suspend la réception d’e-mails sur tout le site',
    es: 'Pausa la recepción de correos en todo el sitio'
  },
  sendEnabledTitle: {
    'zh-TW': '全站寄信總開關',
    ja: 'グローバル送信',
    ko: '전체 발신 허용',
    de: 'Globaler Versand',
    fr: 'Envoi global',
    es: 'Envío global'
  },
  sendEnabledDesc: {
    'zh-TW': '關閉後全站暫停主動寄信（系統通知不受影響）',
    ja: 'オフにするとサイト全体のメール送信を一時停止します',
    ko: '끄면 사이트 전체 메일 발신을 일시 중지합니다',
    de: 'Pausiert den E-Mail-Versand für die gesamte Website',
    fr: 'Suspend l’envoi d’e-mails sur tout le site',
    es: 'Pausa el envío de correos en todo el sitio'
  },
  minEmailPrefixLabel: {
    'zh-TW': '最小信箱前綴長度（字元）',
    ja: '最小プレフィックス文字数',
    ko: '최소 접두사 길이',
    de: 'Min. Präfix-Länge',
    fr: 'Longueur min. du préfixe',
    es: 'Longitud mín. de prefijo'
  },
  globalBanSendersLabel: {
    'zh-TW': '全域黑名單寄件人（網域或完整信箱，逗號分隔）',
    ja: 'グローバル拒否送信元（ドメインまたはアドレス）',
    ko: '전체 차단 발신자 (도메인 또는 이메일, 쉼표 구분)',
    de: 'Global blockierte Absender (kommagetrennt)',
    fr: 'Expéditeurs bloqués globalement (par virgule)',
    es: 'Remitentes bloqueados globalmente (por comas)'
  },
  forwardRuleModeLabel: {
    'zh-TW': '轉寄範圍模式',
    ja: '転送範囲',
    ko: '전달 범위',
    de: 'Weiterleitungsumfang',
    fr: 'Portée du transfert',
    es: 'Alcance del reenvío'
  },
  forwardModeAll: {
    'zh-TW': '轉寄全部郵件',
    ja: 'すべて転送',
    ko: '모든 메일',
    de: 'Alle Mails',
    fr: 'Tous les e-mails',
    es: 'Todos los correos'
  },
  forwardModeRule: {
    'zh-TW': '按規則信箱轉寄',
    ja: '一致するルールのみ',
    ko: '규칙 일치 메일만',
    de: 'Nur passende Regeln',
    fr: 'Selon règle',
    es: 'Según regla'
  },
  forwardRuleEmailsLabel: {
    'zh-TW': '符合轉寄的信箱/使用者主帳號（逗號分隔）',
    ja: '対象アドレス・ユーザー（カンマ区切り）',
    ko: '대상 수신자/사용자 주소 (쉼표 구분)',
    de: 'Ziel-Adressen / Benutzer (kommagetrennt)',
    fr: 'Adresses / utilisateurs ciblés (par virgule)',
    es: 'Direcciones / usuarios coincidentes (por comas)'
  },
  completeTurnstileTitle: {
    'zh-TW': '安全校驗',
    ja: 'セキュリティ確認',
    ko: '보안 확인',
    de: 'Sicherheitsprüfung',
    fr: 'Vérification de sécurité',
    es: 'Verificación de seguridad'
  },
  completeTurnstileDesc: {
    'zh-TW': '目前新增信箱身分需先完成 Cloudflare Turnstile 校驗',
    ja: 'このメールアドレスを作成する前に Turnstile 認証を完了してください',
    ko: '이 이메일을 생성하기 전에 Cloudflare Turnstile 인증을 완료하세요',
    de: 'Bitte Turnstile-Prüfung abschließen, bevor Sie den Alias erstellen',
    fr: 'Veuillez valider Turnstile avant de créer cet alias',
    es: 'Completa la verificación Turnstile antes de crear el alias'
  },
  turnstileSiteKeyLabel: {
    'zh-TW': 'Turnstile Site Key',
    ja: 'Turnstile Site Key',
    ko: 'Turnstile Site Key',
    de: 'Turnstile Site Key',
    fr: 'Clé du site Turnstile',
    es: 'Clave de sitio Turnstile'
  },
  turnstileSecretKeyLabel: {
    'zh-TW': 'Turnstile Secret Key（不修改請留空）',
    ja: 'Turnstile Secret Key（変更しない場合は空欄）',
    ko: 'Turnstile Secret Key (유지 시 공란)',
    de: 'Turnstile Secret Key (leer zum Behalten)',
    fr: 'Clé secrète Turnstile (vide pour conserver)',
    es: 'Clave secreta Turnstile (vacía para mantener)'
  },
  allowCatchAllTitle: {
    'zh-TW': '允許接收無人認領郵件（Catch-All）',
    ja: '未割当 Catch-All メールを受信',
    ko: '미등록 Catch-All 메일 수신',
    de: 'Unbeanspruchte Catch-All-Mails annehmen',
    fr: 'Accepter les e-mails Catch-All orphelins',
    es: 'Aceptar correos Catch-All sin dueño'
  },
  allowCatchAllDesc: {
    'zh-TW': '開啟後，寄往本站網域但未建立前綴的郵件也會保留至全站郵件稽核',
    ja: '有効ドメイン上の未作成アドレス宛メールも全メール管理に保存します',
    ko: '등록되지 않은 접두사로 온 메일도 전체 메일에 보관합니다',
    de: 'Speichert E-Mails an nicht registrierte Präfixe unter Alle E-Mails',
    fr: 'Conserve les e-mails envoyés à des préfixes non créés',
    es: 'Guarda correos enviados a prefijos no registrados'
  },
  internalDirectSendTitle: {
    'zh-TW': '純站內互寄直投（免消耗 Brevo 額度）',
    ja: 'サイト内直接配信',
    ko: '내부 직접 전달',
    de: 'Interne Direktzustellung',
    fr: 'Livraison directe interne',
    es: 'Entrega directa interna'
  },
  internalDirectSendDesc: {
    'zh-TW': '收件人均為本站信箱時直接內部投遞，無需經過外部 Brevo 中繼',
    ja: 'サイト内宛先の場合は Brevo クォータを消費せず直接配信します',
    ko: '사이트 내부 메일은 Brevo 할당량을 쓰지 않고 직접 전달합니다',
    de: 'Interne Mails direkt zustellen ohne Brevo-Kontingent',
    fr: 'Livrer en interne sans consommer le quota Brevo',
    es: 'Entregar correo interno sin consumir cuota de Brevo'
  },
  r2StorageActive: {
    'zh-TW': 'R2 附件儲存桶已掛載',
    ja: 'R2 添付ストレージ稼働中',
    ko: 'R2 첨부 스토리지 활성',
    de: 'R2-Speicher aktiv',
    fr: 'Stockage R2 actif',
    es: 'Almacenamiento R2 activo'
  },
  r2StorageFallback: {
    'zh-TW': 'D1 小附件相容模式',
    ja: 'D1 互換モード（小サイズ添付）',
    ko: 'D1 소형 첨부 호환 모드',
    de: 'D1-Fallback-Modus',
    fr: 'Mode de secours D1',
    es: 'Modo alternativo D1'
  },
  tgBotTitle: {
    'zh-TW': 'Telegram Bot 即時推播',
    ja: 'Telegram Bot 通知',
    ko: 'Telegram 봇 알림',
    de: 'Telegram-Bot-Push',
    fr: 'Notification Bot Telegram',
    es: 'Notificaciones Bot Telegram'
  },
  tgBotDesc: {
    'zh-TW': '收到新郵件時自動向指定 Telegram 會話推播通知與驗證碼',
    ja: '新着メール通知と抽出された認証コードを Telegram へ送信します',
    ko: '수신 메일 알림 및 인증번호를 Telegram으로 전송합니다',
    de: 'E-Mail-Hinweise und OTP-Codes per Telegram senden',
    fr: 'Envoyer alertes et codes OTP vers Telegram',
    es: 'Enviar avisos y códigos OTP a Telegram'
  },
  tgBotTokenLabel: {
    'zh-TW': 'Bot Token（不修改請留空）',
    ja: 'Bot Token（変更しない場合は空欄）',
    ko: 'Bot Token (유지 시 공란)',
    de: 'Bot-Token (leer zum Behalten)',
    fr: 'Jeton du bot (vide pour conserver)',
    es: 'Token del Bot (vacío para mantener)'
  },
  tgChatIdLabel: {
    'zh-TW': 'Chat ID',
    ja: 'Chat ID',
    ko: 'Chat ID',
    de: 'Chat-ID',
    fr: 'Chat ID',
    es: 'Chat ID'
  },
  emailForwardTitle: {
    'zh-TW': '自動郵件轉寄',
    ja: '自動メール転送',
    ko: '자동 메일 전달',
    de: 'Automatische Weiterleitung',
    fr: 'Transfert automatique',
    es: 'Reenvío automático'
  },
  emailForwardDesc: {
    'zh-TW': '收到入站郵件時自動轉寄一份至指定外部備用信箱（英文逗號分隔）',
    ja: '受信メールを予備メールアドレスへ自動転送します（カンマ区切り）',
    ko: '수신 메일을 지정된 백업 주소로 자동 전달합니다 (쉼표 구분)',
    de: 'Eingehende Mails automatisch an Backup-Adressen weiterleiten',
    fr: 'Transférer les e-mails entrants vers des adresses de secours',
    es: 'Reenviar correos entrantes a direcciones de respaldo'
  },
  forwardEmailsPlaceholder: {
    'zh-TW': 'backup@gmail.com, ops@company.com',
    ja: 'backup@gmail.com, ops@company.com',
    ko: 'backup@gmail.com, ops@company.com',
    de: 'backup@gmail.com, ops@company.com',
    fr: 'backup@gmail.com, ops@company.com',
    es: 'backup@gmail.com, ops@company.com'
  },
  customWebhookTitle: {
    'zh-TW': '自訂 Webhook 推播',
    ja: 'カスタム Webhook',
    ko: '사용자 지정 Webhook',
    de: 'Benutzerdefinierter Webhook',
    fr: 'Webhook personnalisé',
    es: 'Webhook personalizado'
  },
  customWebhookDesc: {
    'zh-TW': '收到新郵件時向第三方介面發送 JSON Webhook 事件',
    ja: 'メール受信時に JSON Webhook イベントを送信します',
    ko: '수신 메일 발생 시 JSON Webhook 이벤트를 전송합니다',
    de: 'JSON-Webhook-Events bei eingehenden Mails senden',
    fr: 'Envoyer des événements Webhook JSON à chaque réception',
    es: 'Enviar eventos JSON Webhook al recibir correos'
  },
  customWebhookUrlLabel: {
    'zh-TW': 'Webhook URL',
    ja: 'Webhook URL',
    ko: 'Webhook URL',
    de: 'Webhook-URL',
    fr: 'URL du Webhook',
    es: 'URL del Webhook'
  },
  customWebhookSecretLabel: {
    'zh-TW': '簽章 Secret（不修改請留空）',
    ja: 'Webhook Secret（変更しない場合は空欄）',
    ko: 'Webhook 시크릿 (유지 시 공란)',
    de: 'Webhook-Secret (leer zum Behalten)',
    fr: 'Secret Webhook (vide pour conserver)',
    es: 'Secreto Webhook (vacío para mantener)'
  },
  checkBrevoKeysBtn: {
    'zh-TW': '檢測 Key 額度與狀態',
    ja: 'キー状態・残高を確認',
    ko: '키 상태 및 할당량 확인',
    de: 'Key & Kontingent prüfen',
    fr: 'Vérifier clés & quota',
    es: 'Comprobar claves y cuota'
  },
  brevoCheckingText: {
    'zh-TW': '檢測中...',
    ja: '確認中...',
    ko: '확인 중...',
    de: 'Wird geprüft...',
    fr: 'Vérification...',
    es: 'Comprobando...'
  },
  brevoTestSendTitle: {
    'zh-TW': '發送診斷測試郵件',
    ja: 'テスト送信',
    ko: '진단 테스트 발송',
    de: 'Test-E-Mail senden',
    fr: 'Envoi de test',
    es: 'Envío de prueba'
  },
  brevoTestToPlaceholder: {
    'zh-TW': '輸入外域測試收件信箱...',
    ja: '外部テスト宛先...',
    ko: '외부 테스트 수신 이메일...',
    de: 'Externe Testadresse...',
    fr: 'Destinataire test externe...',
    es: 'Destinatario de prueba externo...'
  },
  sendTestMailBtn: {
    'zh-TW': '發送測試',
    ja: 'テスト送信',
    ko: '테스트 발송',
    de: 'Test senden',
    fr: 'Envoyer test',
    es: 'Enviar prueba'
  },
  testMailSentNotify: {
    'zh-TW': '診斷測試郵件已發送！',
    ja: 'テストメールを送信しました！',
    ko: '진단 테스트 메일을 발송했습니다!',
    de: 'Test-E-Mail gesendet!',
    fr: 'E-mail de test envoyé !',
    es: '¡Correo de prueba enviado!'
  },
  collapseReplyBtn: {
    'zh-TW': '收起回覆',
    ja: '閉じる',
    ko: '접기',
    de: 'Einklappen',
    fr: 'Réduire',
    es: 'Contraer'
  },
  expandReplyBtn: {
    'zh-TW': '撰寫回覆',
    ja: '返信を書く',
    ko: '답장 쓰기',
    de: 'Antwort schreiben',
    fr: 'Écrire une réponse',
    es: 'Escribir respuesta'
  },
  replyPlaceholderRich: {
    'zh-TW': '在此直接撰寫回覆內容，支援上方格式、範本與附件（Ctrl/Cmd + Enter 快速傳送）...',
    ja: '書式・定型文・添付付きで返信を作成（Ctrl/Cmd + Enter で送信）...',
    ko: '서식, 템플릿, 첨부파일과 함께 바로 답장하세요 (Ctrl/Cmd + Enter)...',
    de: 'Direkt hier antworten mit Formatierung, Vorlagen & Anhängen (Strg/Cmd + Enter)...',
    fr: 'Rédigez votre réponse ici avec mise en forme, modèles et pièces jointes (Ctrl/Cmd + Entrée)...',
    es: 'Escribe tu respuesta aquí con formato, plantillas y adjuntos (Ctrl/Cmd + Enter)...'
  },
  threadMessagesChip: {
    'zh-TW': '共 {count} 封會話',
    ja: '{count} 通のやり取り',
    ko: '대화 {count}건',
    de: '{count} Nachrichten',
    fr: '{count} messages',
    es: '{count} mensajes'
  },
  inboundBadge: {
    'zh-TW': '入站收信',
    ja: '受信',
    ko: '수신',
    de: 'Eingang',
    fr: 'Reçu',
    es: 'Recibido'
  },
  outboundBadge: {
    'zh-TW': '出站已發',
    ja: '送信済み',
    ko: '발송됨',
    de: 'Gesendet',
    fr: 'Envoyé',
    es: 'Enviado'
  },
  draftBadge: {
    'zh-TW': '草稿',
    ja: '下書き',
    ko: '임시',
    de: 'Entwurf',
    fr: 'Brouillon',
    es: 'Borrador'
  },
  clearBodyBtn: {
    'zh-TW': '清空',
    ja: 'クリア',
    ko: '지우기',
    de: 'Leeren',
    fr: 'Effacer',
    es: 'Limpiar'
  },
  recentContactsBtn: {
    'zh-TW': '聯絡人',
    ja: '連絡先',
    ko: '연락처',
    de: 'Kontakte',
    fr: 'Contacts',
    es: 'Contactos'
  },
  noRecentContacts: {
    'zh-TW': '暫無歷史聯絡人',
    ja: '最近の連絡先はありません',
    ko: '최근 연락처가 없습니다',
    de: 'Keine letzten Kontakte',
    fr: 'Aucun contact récent',
    es: 'Sin contactos recientes'
  },
  toggleSubjectBtn: {
    'zh-TW': '主旨',
    ja: '件名',
    ko: '제목',
    de: 'Betreff',
    fr: 'Objet',
    es: 'Asunto'
  },
  spamFolder: {
    'zh-TW': '垃圾郵件',
    ja: '迷惑メール',
    ko: '스팸함',
    de: 'Spam',
    fr: 'Spam',
    es: 'Spam'
  },
  markSpamBtn: {
    'zh-TW': '標為垃圾',
    ja: '迷惑メール',
    ko: '스팸 신고',
    de: 'Als Spam',
    fr: 'Spam',
    es: 'Marcar spam'
  },
  notSpamBtn: {
    'zh-TW': '不是垃圾郵件',
    ja: '迷惑メールではない',
    ko: '스팸 아님',
    de: 'Kein Spam',
    fr: 'Non spam',
    es: 'No es spam'
  },
  spamBannerTitle: {
    'zh-TW': '此郵件已被歸類為垃圾郵件',
    ja: 'このメールは迷惑メールに分類されています',
    ko: '이 메일은 스팸으로 분류되었습니다',
    de: 'Diese E-Mail wurde als Spam eingestuft',
    fr: 'Ce message a été classé comme spam',
    es: 'Este correo se clasificó como spam'
  },
  spamMarkedNotify: {
    'zh-TW': '已移入垃圾郵件',
    ja: '迷惑メールに移動しました',
    ko: '스팸함으로 이동했습니다',
    de: 'In Spam verschoben',
    fr: 'Déplacé vers les spams',
    es: 'Movido a spam'
  },
  spamRestoredNotify: {
    'zh-TW': '已移回收件匣',
    ja: '受信トレイに戻しました',
    ko: '받은메일함으로 복원했습니다',
    de: 'Zurück in den Posteingang verschoben',
    fr: 'Replacé dans la boîte de réception',
    es: 'Devuelto a recibidos'
  }
};

