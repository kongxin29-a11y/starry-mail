import type { AppLang } from './i18n.tsx';

export type ExtraI18nRow = Partial<Record<AppLang, string>>;

/**
 * Complete native translations for all keys across zh-TW, ja, ko, de, fr, and es
 * so every UI element switches immediately without falling back to English or Simplified Chinese.
 */
export const EXTRA_I18N: Record<string, ExtraI18nRow> = {
  cancel: { 'zh-TW': '取消' },
  save: { 'zh-TW': '儲存' },
  copyFailed: {
    ja: 'コピーに失敗しました。手動でコピーしてください',
    ko: '복사에 실패했습니다. 직접 복사해 주세요',
    de: 'Kopieren fehlgeschlagen, bitte manuell kopieren',
    fr: 'Échec de la copie, veuillez copier manuellement',
    es: 'Error al copiar, hazlo manualmente'
  },
  copiedValue: {
    de: 'Kopiert: {value}',
    fr: 'Copié : {value}',
    es: 'Copiado: {value}'
  },
  add: { 'zh-TW': '新增' },
  normal: { 'zh-TW': '正常' },
  banned: { 'zh-TW': '停用' },
  noSubject: {
    de: '(Kein Betreff)',
    fr: '(Sans objet)',
    es: '(Sin asunto)'
  },
  noBody: {
    'zh-TW': '(無內文)',
    de: '(Kein Inhalt)',
    fr: '(Corps vide)',
    es: '(Sin contenido)'
  },
  loadingWorkspace: {
    ja: 'StarryMail を読み込み中...',
    ko: 'StarryMail 불러오는 중...',
    de: 'StarryMail wird geladen...',
    fr: 'Chargement de StarryMail...',
    es: 'Cargando StarryMail...'
  },
  serviceConnectFailed: {
    ja: 'サーバーへの接続に失敗しました',
    ko: '서버 연결에 실패했습니다',
    de: 'Verbindung zum Server fehlgeschlagen',
    fr: 'Échec de la connexion au serveur',
    es: 'Error al conectar con el servidor'
  },
  loadEmailsFailed: {
    ja: 'メールの読み込みに失敗しました',
    ko: '메일을 불러오지 못했습니다',
    de: 'E-Mails konnten nicht geladen werden',
    fr: 'Échec du chargement des e-mails',
    es: 'Error al cargar los correos'
  },
  operationFailed: {
    ja: '操作に失敗しました。入力内容を確認してください',
    ko: '작업에 실패했습니다. 입력 내용을 확인해 주세요',
    de: 'Aktion fehlgeschlagen, bitte Eingaben prüfen',
    fr: 'L’opération a échoué, veuillez vérifier vos saisies',
    es: 'La operación falló, revisa los datos ingresados'
  },
  saveSuccess: {
    de: 'Erfolgreich gespeichert',
    fr: 'Enregistré avec succès',
    es: 'Guardado correctamente'
  },
  settingSuccess: {
    de: 'Erfolgreich aktualisiert',
    fr: 'Mis à jour avec succès',
    es: 'Actualizado correctamente'
  },
  processing: {
    ja: '処理中...',
    ko: '처리 중...',
    de: 'Wird verarbeitet...',
    fr: 'Traitement...',
    es: 'Procesando...'
  },
  daysUnit: {
    'zh-TW': '天',
    ja: '日',
    ko: '일',
    de: 'Tage',
    fr: 'jours',
    es: 'días'
  },
  selectLoginDomain: {
    ja: 'ログインドメインを選択',
    ko: '로그인 도메인 선택',
    de: 'Anmelde-Domain wählen',
    fr: 'Choisir le domaine de connexion',
    es: 'Seleccionar dominio'
  },
  displayNameOptional: {
    ja: '表示名（任意）',
    ko: '표시 이름 (선택)',
    de: 'Anzeigename (optional)',
    fr: 'Nom d’affichage (optionnel)',
    es: 'Nombre visible (opcional)'
  },
  displayNamePlaceholder: {
    'zh-TW': '例如：Studio Workspace',
    ja: '例：Studio Workspace',
    ko: '예: Studio Workspace',
    de: 'z. B. Studio Workspace',
    fr: 'ex. Studio Workspace',
    es: 'ej. Studio Workspace'
  },
  switchThemeLight: {
    ja: 'ライトモードへ切替',
    ko: '라이트 모드로 전환',
    de: 'Zum hellen Design wechseln',
    fr: 'Passer au thème clair',
    es: 'Cambiar al tema claro'
  },
  switchThemeDark: {
    ja: 'ダークモードへ切替',
    ko: '다크 모드로 전환',
    de: 'Zum dunklen Design wechseln',
    fr: 'Passer au thème sombre',
    es: 'Cambiar al tema oscuro'
  },
  superAdmin: {
    de: 'Super-Admin',
    fr: 'Super Admin',
    es: 'Superadmin'
  },
  standardMember: {
    de: 'Mitglied',
    fr: 'Membre',
    es: 'Miembro'
  },
  closeSidebar: {
    ja: 'サイドバーを閉じる',
    ko: '사이드바 닫기',
    de: 'Seitenleiste schließen',
    fr: 'Fermer le menu',
    es: 'Cerrar barra lateral'
  },
  mobileDockLabel: {
    ja: 'クイックナビ',
    ko: '빠른 이동',
    de: 'Schnellnavigation',
    fr: 'Navigation rapide',
    es: 'Navegación rápida'
  },
  mobileInbox: {
    ja: '受信',
    ko: '수신',
    de: 'Eingang',
    fr: 'Reçus',
    es: 'Recibidos'
  },
  mobileAliases: {
    ja: 'エイリアス',
    ko: '별칭',
    de: 'Aliase',
    fr: 'Alias',
    es: 'Alias'
  },
  mobileCompose: {
    ja: '作成',
    ko: '쓰기',
    de: 'Neu',
    fr: 'Écrire',
    es: 'Escribir'
  },
  mobileSettings: {
    ja: '設定',
    ko: '설정',
    de: 'Einstell.',
    fr: 'Réglages',
    es: 'Ajustes'
  },
  folderTitleUnified: {
    de: 'Alle Eingänge',
    fr: 'Tous les reçus',
    es: 'Todos los recibidos'
  },
  folderTitleOtp: {
    de: 'OTP-Tresor',
    fr: 'Coffre OTP',
    es: 'Bóveda OTP'
  },
  folderTitleUnread: {
    de: 'Ungelesen',
    fr: 'Non lus',
    es: 'No leídos'
  },
  folderTitleStarred: {
    de: 'Markiert',
    fr: 'Suivis',
    es: 'Destacados'
  },
  folderTitleSent: {
    de: 'Gesendet',
    fr: 'Messages envoyés',
    es: 'Enviados'
  },
  folderTitleDrafts: {
    de: 'Entwürfe',
    fr: 'Brouillons',
    es: 'Borradores'
  },
  folderTitleTrash: {
    de: 'Papierkorb',
    fr: 'Corbeille',
    es: 'Papelera'
  },
  folderTitleAll: {
    de: 'Globale E-Mail-Übersicht',
    fr: 'Audit global des e-mails',
    es: 'Auditoría global de correos'
  },
  resetFilter: {
    de: 'Zurücksetzen',
    fr: 'Réinitialiser',
    es: 'Restablecer'
  },
  closeShelf: {
    ja: 'エイリアス一覧を閉じる',
    ko: '별칭 목록 닫기',
    de: 'Alias-Liste schließen',
    fr: 'Fermer les alias',
    es: 'Cerrar panel de alias'
  },
  prefixPlaceholder: {
    de: 'Präfix',
    fr: 'Préfixe',
    es: 'Prefijo'
  },
  selectMintDomain: {
    ja: '作成ドメインを選択',
    ko: '생성 도메인 선택',
    de: 'Domain für Alias wählen',
    fr: 'Choisir le domaine de l’alias',
    es: 'Seleccionar dominio'
  },
  quickRandomMintTitle: {
    ja: 'ランダムなメールを即時生成してコピー',
    ko: '무작위 이메일 즉시 생성 및 복사',
    de: 'Zufälligen Alias erstellen und kopieren',
    fr: 'Générer et copier un alias aléatoire',
    es: 'Generar y copiar alias aleatorio'
  },
  searchAliasPlaceholder: {
    ja: 'アドレスやメモを検索...',
    ko: '주소 또는 메모 검색...',
    de: 'Adresse oder Notiz suchen...',
    fr: 'Rechercher une adresse ou note...',
    es: 'Buscar dirección o etiqueta...'
  },
  mutedTag: {
    de: 'Pausiert',
    fr: 'En pause',
    es: 'Pausado'
  },
  composeWithAlias: {
    ja: '{address} から作成',
    ko: '{address}에서 메일 쓰기',
    de: 'Von {address} schreiben',
    fr: 'Rédiger depuis {address}',
    es: 'Redactar desde {address}'
  },
  moreAliasActions: {
    ja: 'その他の操作',
    ko: '더 많은 작업',
    de: 'Weitere Optionen',
    fr: 'Plus d’actions',
    es: 'Más acciones'
  },
  aliasLabelPlaceholder: {
    ja: 'メモラベルを入力...',
    ko: '메모 라벨 입력...',
    de: 'Notiz eingeben...',
    fr: 'Saisir un libellé...',
    es: 'Escribir etiqueta...'
  },
  copyEmailAddress: {
    ja: 'アドレスをコピー',
    ko: '주소 복사',
    de: 'Adresse kopieren',
    fr: 'Copier l’adresse',
    es: 'Copiar dirección'
  },
  editLabel: {
    ja: 'ラベルを編集',
    ko: '라벨 편집',
    de: 'Label bearbeiten',
    fr: 'Modifier le libellé',
    es: 'Editar etiqueta'
  },
  resumeInbound: {
    ja: '受信を再開',
    ko: '수신 재개',
    de: 'Empfang fortsetzen',
    fr: 'Reprendre la réception',
    es: 'Reanudar recepción'
  },
  muteInbound: {
    ja: '受信を一時停止',
    ko: '수신 일시중지',
    de: 'Empfang pausieren',
    fr: 'Suspendre la réception',
    es: 'Pausar recepción'
  },
  unpinIdentity: {
    ja: '固定解除',
    ko: '고정 해제',
    de: 'Lösen',
    fr: 'Désépingler',
    es: 'Desfijar'
  },
  pinIdentity: {
    ja: '上部に固定',
    ko: '상단 고정',
    de: 'Anheften',
    fr: 'Épingler',
    es: 'Fijar'
  },
  deleteAlias: {
    ja: 'このメールを削除',
    ko: '이 이메일 삭제',
    de: 'Alias löschen',
    fr: 'Supprimer l’alias',
    es: 'Eliminar alias'
  },
  mintedAndCopied: {
    'zh-TW': '已產生並複製：{address}',
    ja: '作成してコピーしました：{address}',
    ko: '생성 및 복사됨: {address}',
    de: 'Erstellt & kopiert: {address}',
    fr: 'Créé et copié : {address}',
    es: 'Creado y copiado: {address}'
  },
  mintedOnly: {
    'zh-TW': '已產生信箱：{address}',
    ja: '作成しました：{address}',
    ko: '생성됨: {address}',
    de: 'Alias erstellt: {address}',
    fr: 'Alias créé : {address}',
    es: 'Alias creado: {address}'
  },
  mintFailed: {
    'zh-TW': '產生失敗',
    ja: '作成に失敗しました',
    ko: '생성에 실패했습니다',
    de: 'Erstellung fehlgeschlagen',
    fr: 'Échec de la création',
    es: 'Error al crear'
  },
  mutedNotify: {
    'zh-TW': '已暫停 {address} 收信',
    ja: '{address} の受信を一時停止しました',
    ko: '{address} 수신을 일시중지했습니다',
    de: 'Empfang für {address} pausiert',
    fr: 'Réception suspendue pour {address}',
    es: 'Recepción pausada para {address}'
  },
  resumedNotify: {
    'zh-TW': '已恢復 {address} 收信',
    ja: '{address} の受信を再開しました',
    ko: '{address} 수신을 재개했습니다',
    de: 'Empfang für {address} fortgesetzt',
    fr: 'Réception reprise pour {address}',
    es: 'Recepción reanudada para {address}'
  },
  deletedAliasNotify: {
    'zh-TW': '已刪除信箱 {address}',
    ja: '{address} を削除しました',
    ko: '{address} 삭제됨',
    de: 'Alias {address} gelöscht',
    fr: 'Alias {address} supprimé',
    es: 'Alias {address} eliminado'
  },
  navMenuTitle: {
    ja: 'メニュー',
    ko: '메뉴',
    de: 'Navigation',
    fr: 'Menu',
    es: 'Navegación'
  },
  aliasPoolTitle: {
    ja: 'エイリアス一覧',
    ko: '이메일 별칭',
    de: 'Alias-Pool',
    fr: 'Alias e-mail',
    es: 'Pool de alias'
  },
  backToAll: {
    ja: 'すべてに戻る',
    ko: '전체로 돌아가기',
    de: 'Alle E-Mails',
    fr: 'Tout afficher',
    es: 'Todos'
  },
  emptyTrash: {
    de: 'Papierkorb leeren',
    fr: 'Vider la corbeille',
    es: 'Vaciar papelera'
  },
  selectedCount: {
    ja: '{count} 件選択',
    ko: '{count}개 선택됨',
    de: '{count} ausgewählt',
    fr: '{count} sélectionné(s)',
    es: '{count} seleccionado(s)'
  },
  unselectAll: {
    de: 'Auswahl aufheben',
    fr: 'Tout désélectionner',
    es: 'Deseleccionar'
  },
  restoreSelected: {
    de: 'Wiederherstellen',
    fr: 'Restaurer',
    es: 'Restaurar'
  },
  permanentDelete: {
    de: 'Endgültig löschen',
    fr: 'Supprimer définitivement',
    es: 'Eliminar para siempre'
  },
  searchEmailTitle: {
    ja: 'メールを検索',
    ko: '메일 검색',
    de: 'E-Mails suchen',
    fr: 'Rechercher',
    es: 'Buscar correos'
  },
  searchPlaceholder: {
    de: 'Betreff, Absender oder OTP suchen...',
    fr: 'Rechercher objet, expéditeur ou OTP...',
    es: 'Buscar asunto, remitente u OTP...'
  },
  commandPaletteTitle: {
    ja: 'コマンドパレット (Ctrl+K)',
    ko: '명령 팔레트 (Ctrl+K)',
    de: 'Befehlspalette (Strg+K)',
    fr: 'Palette de commandes (Ctrl+K)',
    es: 'Paleta de comandos (Ctrl+K)'
  },
  writeEmail: {
    ja: '新規作成',
    ko: '쓰기',
    de: 'Verfassen',
    fr: 'Écrire',
    es: 'Redactar'
  },
  recentOtpsHint: {
    ja: '最近の認証コード · クリックでコピー',
    ko: '최근 인증번호 · 클릭하여 복사',
    de: 'Aktuelle OTP-Codes · Zum Kopieren klicken',
    fr: 'Codes OTP récents · Cliquer pour copier',
    es: 'Códigos OTP recientes · Clic para copiar'
  },
  originalEmailBtn: {
    de: 'Öffnen',
    fr: 'Ouvrir',
    es: 'Abrir'
  },
  trashEmptyTitle: {
    ja: 'ゴミ箱は空です',
    ko: '휴지통이 비어 있습니다',
    de: 'Papierkorb ist leer',
    fr: 'La corbeille est vide',
    es: 'La papelera está vacía'
  },
  inboxEmptyTitle: {
    ja: 'メールはまだありません',
    ko: '받은 메일이 없습니다',
    de: 'Keine E-Mails vorhanden',
    fr: 'Aucun message pour le moment',
    es: 'No hay correos todavía'
  },
  emptyHint: {
    ja: '左側にプレフィックスを入力して Enter、または稲妻ボタンで即座にメールを作成できます',
    ko: '왼쪽에 접두사를 입력하거나 번개 아이콘을 클릭해 새 이메일을 즉시 생성하세요',
    de: 'Links Präfix eingeben oder Blitz-Symbol klicken, um sofort einen Alias zu erstellen',
    fr: 'Saisissez un préfixe à gauche ou cliquez sur l’éclair pour créer un alias instantanément',
    es: 'Escribe un prefijo a la izquierda o pulsa el rayo para crear un alias al instante'
  },
  toRecipientPrefix: {
    'zh-TW': '寄給 {recipient}',
    ja: '宛先: {recipient}',
    ko: '받는사람: {recipient}',
    de: 'An {recipient}',
    fr: 'À {recipient}',
    es: 'Para {recipient}'
  },
  noRecipient: {
    ja: '(宛先なし)',
    ko: '(받는사람 없음)',
    de: '(Kein Empfänger)',
    fr: '(Aucun destinataire)',
    es: '(Sin destinatario)'
  },
  starAction: {
    'zh-TW': '星號',
    ja: 'スター',
    ko: '중요',
    de: 'Markieren',
    fr: 'Suivre',
    es: 'Destacar'
  },
  moveToTrashTitle: {
    ja: 'ゴミ箱へ移動',
    ko: '휴지통으로 이동',
    de: 'In den Papierkorb',
    fr: 'Mettre à la corbeille',
    es: 'Mover a la papelera'
  },
  statusDelivered: {
    ja: '配信済み',
    ko: '전달됨',
    de: 'Zugestellt',
    fr: 'Livré',
    es: 'Entregado'
  },
  statusOpened: {
    ja: '開封済み',
    ko: '읽음 확인',
    de: 'Geöffnet',
    fr: 'Ouvert',
    es: 'Leído'
  },
  statusBounced: {
    ja: 'バウンス',
    ko: '반송됨',
    de: 'Zurückgewiesen',
    fr: 'Rebond',
    es: 'Rebotado'
  },
  statusComplained: {
    ja: '迷惑報告',
    ko: '스팸 신고',
    de: 'Beschwerde',
    fr: 'Plainte',
    es: 'Reclamación'
  },
  statusFailed: {
    ja: '失敗',
    ko: '실패',
    de: 'Fehlgeschlagen',
    fr: 'Échoué',
    es: 'Fallido'
  },
  statusSent: {
    ja: 'Brevo 受付済み',
    ko: 'Brevo 접수됨',
    de: 'Von Brevo akzeptiert',
    fr: 'Accepté par Brevo',
    es: 'Aceptado por Brevo'
  },
  otpVaultEmptyTitle: {
    ja: '認証コードはまだありません',
    ko: '저장된 인증번호가 없습니다',
    de: 'Noch keine OTP-Codes',
    fr: 'Aucun code OTP',
    es: 'Aún no hay códigos OTP'
  },
  otpVaultEmptyDesc: {
    ja: '受信メールから認証コードが自動抽出されると、ここにハイライト表示されます。',
    ko: '수신 메일에서 인증번호가 감지되면 이곳에 자동으로 추출되어 표시됩니다.',
    de: 'Empfangene Bestätigungscodes werden hier automatisch erkannt und hervorgehoben.',
    fr: 'Les codes de vérification reçus sont extraits et mis en évidence ici automatiquement.',
    es: 'Los códigos de verificación recibidos se extraerán y mostrarán aquí automáticamente.'
  },
  otpCopiedNotify: {
    'zh-TW': '驗證碼已複製：{code}',
    ja: '認証コードをコピーしました：{code}',
    ko: '인증번호 복사됨: {code}',
    de: 'Code kopiert: {code}',
    fr: 'Code copié : {code}',
    es: 'Código copiado: {code}'
  },
  newOtpNotify: {
    'zh-TW': '收到新驗證碼：{code}',
    ja: '新しい認証コードを受信：{code}',
    ko: '새 인증번호 수신: {code}',
    de: 'Neuer OTP-Code: {code}',
    fr: 'Nouveau code OTP : {code}',
    es: 'Nuevo código OTP: {code}'
  },
  newEmailNotify: {
    'zh-TW': '收到新郵件：{subject}',
    ja: '新着メール：{subject}',
    ko: '새 메일 도착: {subject}',
    de: 'Neue E-Mail: {subject}',
    fr: 'Nouvel e-mail : {subject}',
    es: 'Nuevo correo: {subject}'
  },
  notifOtpTitle: {
    'zh-TW': 'StarryMail 驗證碼：{code}',
    ja: 'StarryMail 認証コード：{code}',
    ko: 'StarryMail 인증번호: {code}',
    de: 'StarryMail Code: {code}',
    fr: 'Code StarryMail : {code}',
    es: 'Código StarryMail: {code}'
  },
  notifEmailTitle: {
    'zh-TW': 'StarryMail 收到新郵件',
    ja: 'StarryMail に新着メールが届きました',
    ko: 'StarryMail 새 메일 도착',
    de: 'Neue E-Mail in StarryMail',
    fr: 'Nouvel e-mail dans StarryMail',
    es: 'Nuevo correo en StarryMail'
  },
  trashedNotify: {
    'zh-TW': '已移入最近刪除 ({count} 封)，30 天內可隨時還原',
    ja: '{count} 件をゴミ箱へ移動しました（30日間復元可能）',
    ko: '{count}개 메일을 휴지통으로 이동했습니다 (30일 내 복원 가능)',
    de: '{count} E-Mail(s) in den Papierkorb verschoben (30 Tage wiederherstellbar)',
    fr: '{count} message(s) déplacé(s) dans la corbeille (récupérable 30 jours)',
    es: '{count} correo(s) movido(s) a la papelera (recuperable 30 días)'
  },
  restoredNotify: {
    'zh-TW': '已還原 {count} 封郵件',
    ja: '{count} 件のメールを復元しました',
    ko: '{count}개 메일을 복원했습니다',
    de: '{count} E-Mail(s) wiederhergestellt',
    fr: '{count} message(s) restauré(s)',
    es: '{count} correo(s) restaurado(s)'
  },
  permDeletedNotify: {
    'zh-TW': '已徹底刪除 {count} 封郵件',
    ja: '{count} 件のメールを完全に削除しました',
    ko: '{count}개 메일을 영구 삭제했습니다',
    de: '{count} E-Mail(s) endgültig gelöscht',
    fr: '{count} message(s) supprimé(s) définitivement',
    es: '{count} correo(s) eliminado(s) permanentemente'
  },
  emptiedTrashNotify: {
    'zh-TW': '已清空最近刪除（共 {count} 封）',
    ja: 'ゴミ箱を空にしました（{count} 件削除）',
    ko: '휴지통을 비웠습니다 ({count}개 삭제)',
    de: 'Papierkorb geleert ({count} gelöscht)',
    fr: 'Corbeille vidée ({count} supprimé(s))',
    es: 'Papelera vaciada ({count} eliminado(s))'
  },
  closeSheetTitle: {
    ja: 'プレビューを閉じる (Esc)',
    ko: '읽기 창 닫기 (Esc)',
    de: 'Lesefenster schließen (Esc)',
    fr: 'Fermer la lecture (Échap)',
    es: 'Cerrar lectura (Esc)'
  },
  prevEmail: {
    ja: '前へ',
    ko: '이전',
    de: 'Zurück',
    fr: 'Précédent',
    es: 'Anterior'
  },
  nextEmail: {
    ja: '次へ',
    ko: '다음',
    de: 'Weiter',
    fr: 'Suivant',
    es: 'Siguiente'
  },
  restoreEmailBtn: {
    ja: '復元',
    ko: '복원',
    de: 'Wiederherstellen',
    fr: 'Restaurer',
    es: 'Restaurar'
  },
  editDraftTitle: {
    ja: '下書きを続けて編集',
    ko: '임시보관 메일 이어쓰기',
    de: 'Entwurf weiterbearbeiten',
    fr: 'Continuer le brouillon',
    es: 'Seguir editando borrador'
  },
  replyWindowTitle: {
    ja: '返信',
    ko: '답장',
    de: 'Antworten',
    fr: 'Répondre',
    es: 'Responder'
  },
  forwardTitle: {
    ja: '転送',
    ko: '전달',
    de: 'Weiterleiten',
    fr: 'Transférer',
    es: 'Reenviar'
  },
  modeBilingual: {
    de: 'Zweisprachig',
    fr: 'Bilingue',
    es: 'Bilingüe'
  },
  modeTranslated: {
    de: 'Übersetzt',
    fr: 'Traduit',
    es: 'Traducido'
  },
  modeOriginal: {
    de: 'Original',
    fr: 'Original',
    es: 'Original'
  },
  retranslate: {
    ja: '再翻訳',
    ko: '다시 번역',
    de: 'Neu übersetzen',
    fr: 'Retraduire',
    es: 'Volver a traducir'
  },
  translating: {
    ja: '翻訳中...',
    ko: '번역 중...',
    de: 'Wird übersetzt...',
    fr: 'Traduction...',
    es: 'Traduciendo...'
  },
  bilingualTranslate: {
    de: 'Übersetzen',
    fr: 'Traduire',
    es: 'Traducir'
  },
  alreadyChineseNotify: {
    'zh-TW': '此郵件已符合目前介面語言',
    ja: 'このメールは現在の表示言語と一致しています',
    ko: '이 메일은 이미 현재 표시 언어와 일치합니다',
    de: 'Diese E-Mail entspricht bereits Ihrer Anzeigesprache',
    fr: 'Cet e-mail correspond déjà à la langue affichée',
    es: 'Este correo ya está en tu idioma actual'
  },
  translateFailedNotify: {
    'zh-TW': '翻譯失敗，請稍後再試',
    ja: '翻訳に失敗しました。しばらくしてからお試しください',
    ko: '번역에 실패했습니다. 잠시 후 다시 시도해 주세요',
    de: 'Übersetzung fehlgeschlagen, bitte erneut versuchen',
    fr: 'Échec de la traduction, veuillez réessayer',
    es: 'Error al traducir, inténtalo de nuevo'
  },
  otpChip: {
    ja: '認証コード {code}',
    ko: '인증번호 {code}',
    de: 'Code {code}',
    fr: 'Code {code}',
    es: 'Código {code}'
  },
  originalCanvas: {
    ja: '元の背景',
    ko: '원본 배경',
    de: 'Originalpapier',
    fr: 'Fond original',
    es: 'Fondo original'
  },
  adaptiveCanvas: {
    ja: '自動調整',
    ko: '자동 맞춤',
    de: 'Adaptiv',
    fr: 'Adaptatif',
    es: 'Adaptativo'
  },
  inTrashBannerTitle: {
    ja: 'このメールはゴミ箱にあります',
    ko: '이 메일은 휴지통에 있습니다',
    de: 'Diese E-Mail befindet sich im Papierkorb',
    fr: 'Ce message est dans la corbeille',
    es: 'Este correo está en la papelera'
  },
  inTrashBannerDesc: {
    ja: '{time} に削除 · 30日以内ならいつでも復元可能',
    ko: '{time} 삭제 · 30일 이내 언제든 복원 가능',
    de: 'Gelöscht am {time} · Innerhalb von 30 Tagen wiederherstellbar',
    fr: 'Supprimé le {time} · Récupérable pendant 30 jours',
    es: 'Eliminado el {time} · Recuperable durante 30 días'
  },
  restoreNow: {
    ja: '今すぐ復元',
    ko: '지금 복원',
    de: 'Jetzt wiederherstellen',
    fr: 'Restaurer',
    es: 'Restaurar ahora'
  },
  deliveryAlias: {
    ja: '受信アドレス：{address}',
    ko: '수신 주소: {address}',
    de: 'Alias: {address}',
    fr: 'Alias : {address}',
    es: 'Alias: {address}'
  },
  recipientLabel: {
    ja: '宛先：',
    ko: '받는사람: ',
    de: 'An: ',
    fr: 'À : ',
    es: 'Para: '
  },
  brevoReceiptStatus: {
    ja: 'Brevo 配信ステータス：',
    ko: 'Brevo 전송 상태: ',
    de: 'Brevo Zustellstatus: ',
    fr: 'Statut Brevo : ',
    es: 'Estado Brevo: '
  },
  bilingualBanner: {
    ja: '二言語表示（原文 + 翻訳）',
    ko: '이중언어 보기 (원문 + 번역)',
    de: 'Zweisprachige Ansicht (Original + Übersetzung)',
    fr: 'Vue bilingue (Original + Traduction)',
    es: 'Vista bilingüe (Original + Traducción)'
  },
  translatedOnlyBanner: {
    ja: '翻訳表示',
    ko: '번역 보기',
    de: 'Übersetzte Ansicht',
    fr: 'Vue traduite',
    es: 'Vista traducida'
  },
  autoTranslateTag: {
    ja: '自動二言語翻訳',
    ko: '자동 이중언어 번역',
    de: 'Auto-Übersetzung',
    fr: 'Traduction automatique',
    es: 'Traducción automática'
  },
  attachmentsCount: {
    ja: '添付ファイル ({count})',
    ko: '첨부파일 ({count})',
    de: 'Anhänge ({count})',
    fr: 'Pièces jointes ({count})',
    es: 'Adjuntos ({count})'
  },
  replyAsWithTarget: {
    'zh-TW': '以 {from} 回覆 {to}',
    ja: '{from} から {to} へ返信',
    ko: '{from}에서 {to}에게 답장',
    de: 'Als {from} an {to} antworten',
    fr: 'Répondre en tant que {from} à {to}',
    es: 'Responder como {from} a {to}'
  },
  expandEditor: {
    ja: 'エディタを拡大',
    ko: '편집기 펼치기',
    de: 'Editor erweitern',
    fr: 'Agrandir l’éditeur',
    es: 'Expandir editor'
  },
  quickReplyPlaceholder: {
    ja: 'クイック返信を入力（Ctrl + Enter で送信）...',
    ko: '빠른 답장 입력 (Ctrl + Enter 전송)...',
    de: 'Schnellantwort schreiben (Strg + Enter zum Senden)...',
    fr: 'Écrire une réponse rapide (Ctrl + Entrée pour envoyer)...',
    es: 'Escribe una respuesta rápida (Ctrl + Enter para enviar)...'
  },
  sending: {
    ja: '送信中',
    ko: '전송 중',
    de: 'Wird gesendet',
    fr: 'Envoi',
    es: 'Enviando'
  },
  repliedWithAliasNotify: {
    'zh-TW': '已以 {address} 傳送回覆',
    ja: '{address} から返信を送信しました',
    ko: '{address}에서 답장을 보냈습니다',
    de: 'Antwort von {address} gesendet',
    fr: 'Réponse envoyée depuis {address}',
    es: 'Respuesta enviada desde {address}'
  },
  replyEmailTitle: {
    ja: 'メールに返信',
    ko: '메일 답장',
    de: 'Auf E-Mail antworten',
    fr: 'Répondre à l’e-mail',
    es: 'Responder correo'
  },
  forwardEmailTitle: {
    ja: 'メールを転送',
    ko: '메일 전달',
    de: 'E-Mail weiterleiten',
    fr: 'Transférer l’e-mail',
    es: 'Reenviar correo'
  },
  composeNewTitle: {
    ja: '新しいメッセージ',
    ko: '새 메일 작성',
    de: 'Neue Nachricht',
    fr: 'Nouveau message',
    es: 'Nuevo mensaje'
  },
  senderIdentity: {
    ja: '差出人',
    ko: '보내는사람',
    de: 'Von',
    fr: 'De',
    es: 'De'
  },
  selectSenderIdentity: {
    ja: '送信アドレスを選択',
    ko: '발신 주소 선택',
    de: 'Absenderadresse wählen',
    fr: 'Choisir l’expéditeur',
    es: 'Seleccionar remitente'
  },
  mutedCanSendDesc: {
    'zh-TW': '已暫停收信（仍可寄信）',
    ja: '受信停止中（送信は可能）',
    ko: '수신 일시중지됨 (발신 가능)',
    de: 'Empfang pausiert (Versand aktiv)',
    fr: 'Réception suspendue (envoi actif)',
    es: 'Recepción pausada (envío activo)'
  },
  recipients: {
    ja: '宛先',
    ko: '받는사람',
    de: 'An',
    fr: 'À',
    es: 'Para'
  },
  addRecipientPlaceholder: {
    'zh-TW': '輸入信箱後按 Enter 或空白鍵新增...',
    ja: 'メールアドレスを入力し Enter/Space で追加...',
    ko: '이메일 입력 후 Enter 또는 Space를 누르세요...',
    de: 'E-Mail eingeben und Enter oder Leertaste drücken...',
    fr: 'Saisir l’e-mail puis appuyer sur Entrée ou Espace...',
    es: 'Escribe el correo y pulsa Enter o Espacio...'
  },
  hideCcBcc: {
    ja: 'Cc/Bcc を隠す',
    ko: '참조 숨기기',
    de: 'Cc/Bcc ausblenden',
    fr: 'Masquer Cc/Cci',
    es: 'Ocultar Cc/Cco'
  },
  showCcBcc: {
    ja: 'Cc/Bcc',
    ko: 'Cc/Bcc',
    de: 'Cc/Bcc',
    fr: 'Cc/Cci',
    es: 'Cc/Cco'
  },
  ccLabel: {
    ja: 'Cc',
    ko: '참조 Cc',
    de: 'Cc',
    fr: 'Cc',
    es: 'Cc'
  },
  bccLabel: {
    ja: 'Bcc',
    ko: '숨은참조 Bcc',
    de: 'Bcc',
    fr: 'Cci',
    es: 'Cco'
  },
  ccPlaceholder: {
    'zh-TW': 'Cc 位址...',
    ja: 'Cc アドレス...',
    ko: '참조 주소...',
    de: 'Cc-Adresse...',
    fr: 'Adresse Cc...',
    es: 'Dirección Cc...'
  },
  bccPlaceholder: {
    'zh-TW': 'Bcc 位址...',
    ja: 'Bcc アドレス...',
    ko: '숨은참조 주소...',
    de: 'Bcc-Adresse...',
    fr: 'Adresse Cci...',
    es: 'Dirección Cco...'
  },
  subjectLabel: {
    ja: '件名',
    ko: '제목',
    de: 'Betreff',
    fr: 'Objet',
    es: 'Asunto'
  },
  subjectPlaceholder: {
    ja: '件名を入力...',
    ko: '제목 입력...',
    de: 'Betreff eingeben...',
    fr: 'Saisir l’objet...',
    es: 'Ingresar asunto...'
  },
  bodyPlaceholder: {
    ja: '本文を入力...',
    ko: '내용을 입력하세요...',
    de: 'Nachricht schreiben...',
    fr: 'Écrire votre message...',
    es: 'Escribe tu mensaje...'
  },
  addAttachment: {
    ja: '添付',
    ko: '첨부',
    de: 'Anhang',
    fr: 'Joindre',
    es: 'Adjuntar'
  },
  saveDraft: {
    ja: '下書き保存',
    ko: '임시저장',
    de: 'Entwurf speichern',
    fr: 'Enregistrer',
    es: 'Guardar borrador'
  },
  sendReply: {
    ja: '返信を送信',
    ko: '답장 보내기',
    de: 'Antwort senden',
    fr: 'Envoyer la réponse',
    es: 'Enviar respuesta'
  },
  sendIndividual: {
    ja: '個別送信',
    ko: '개별 발송',
    de: 'Einzeln senden',
    fr: 'Envoi individuel',
    es: 'Enviar individualmente'
  },
  selectDeliveryMode: {
    'zh-TW': '選擇寄信投遞模式',
    ja: '送信モードを選択',
    ko: '발송 모드 선택',
    de: 'Versandmodus wählen',
    fr: 'Choisir le mode d’envoi',
    es: 'Elegir modo de envío'
  },
  sharedSendTitle: {
    'zh-TW': '標準群發（同封可見）',
    ja: '通常送信（宛先共有）',
    ko: '일반 발송 (수신자 공유)',
    de: 'Standardversand (gemeinsame Empfänger)',
    fr: 'Envoi standard (destinataires visibles)',
    es: 'Envío estándar (destinatarios compartidos)'
  },
  sharedSendDesc: {
    'zh-TW': '單封郵件包含所有收件人',
    ja: '1通のメールに全宛先を含めます',
    ko: '한 통의 메일에 모든 수신자 포함',
    de: 'Alle Empfänger in einer Nachricht',
    fr: 'Tous les destinataires dans un seul e-mail',
    es: 'Todos los destinatarios en un mensaje'
  },
  individualSendTitle: {
    'zh-TW': 'Brevo 獨立單發',
    ja: 'Brevo 個別送信',
    ko: 'Brevo 개별 단독 발송',
    de: 'Brevo Einzelversand',
    fr: 'Envoi individuel Brevo',
    es: 'Envío individual Brevo'
  },
  individualSendDesc: {
    'zh-TW': '按收件人拆分獨立投遞，互不可見',
    ja: '宛先ごとに独立して送信します（非公開）',
    ko: '수신자별로 분리하여 개별 발송 (비공개)',
    de: 'Separat pro Empfänger privat senden',
    fr: 'Envoi séparé et confidentiel par destinataire',
    es: 'Enviar por separado a cada destinatario'
  },
  sendingEllipsis: {
    ja: '送信中...',
    ko: '보내는 중...',
    de: 'Senden...',
    fr: 'Envoi...',
    es: 'Enviando...'
  },
  enterValidRecipient: {
    'zh-TW': '請輸入至少一個有效收件人信箱並確認',
    ja: '有効な宛先メールアドレスを1件以上入力してください',
    ko: '유효한 받는사람 이메일 주소를 하나 이상 입력하세요',
    de: 'Mindestens eine gültige Empfängeradresse eingeben',
    fr: 'Veuillez saisir au moins un destinataire valide',
    es: 'Ingresa al menos un destinatario válido'
  },
  sendFailed: {
    'zh-TW': '傳送失敗',
    ja: '送信に失敗しました',
    ko: '발송 실패',
    de: 'Senden fehlgeschlagen',
    fr: 'Échec de l’envoi',
    es: 'Error al enviar'
  },
  originalQuoteHeader: {
    'zh-TW': '原始郵件',
    ja: '元のメッセージ',
    ko: '원본 메일',
    de: 'Ursprüngliche Nachricht',
    fr: 'Message d’origine',
    es: 'Mensaje original'
  },
  forwardQuoteHeader: {
    'zh-TW': '轉寄郵件',
    ja: '転送メッセージ',
    ko: '전달된 메일',
    de: 'Weitergeleitete Nachricht',
    fr: 'Message transféré',
    es: 'Mensaje reenviado'
  },
  queuedEmailNotify: {
    'zh-TW': '郵件已透過寄信佇列送出',
    ja: 'メールを送信キューに送信しました',
    ko: '메일 발송 요청이 접수되었습니다',
    de: 'E-Mail zum Versand eingereiht',
    fr: 'E-mail mis en file d’envoi',
    es: 'Correo en cola para envío'
  },
  savedDraftNotify: {
    'zh-TW': '已存入草稿匣',
    ja: '下書きに保存しました',
    ko: '임시보관함에 저장되었습니다',
    de: 'Als Entwurf gespeichert',
    fr: 'Enregistré dans les brouillons',
    es: 'Guardado en borradores'
  },
  palettePlaceholder: {
    'zh-TW': '搜尋郵件主旨、寄件人、驗證碼，或跳轉到任意別名...',
    ja: '件名・送信者・認証コード・エイリアスを検索...',
    ko: '제목, 발신자, 인증번호 검색 또는 별칭으로 이동...',
    de: 'Betreff, Absender, OTP suchen oder zu Alias springen...',
    fr: 'Rechercher objet, expéditeur, OTP ou alias...',
    es: 'Buscar asunto, remitente, OTP o ir a un alias...'
  },
  quickCommands: {
    'zh-TW': '快捷指令',
    ja: 'クイックコマンド',
    ko: '빠른 명령',
    de: 'Schnellbefehle',
    fr: 'Commandes rapides',
    es: 'Comandos rápidos'
  },
  cmdRandomMint: {
    'zh-TW': '⚡ 隨機產生並複製新信箱',
    ja: '⚡ ランダムエイリアスを作成してコピー',
    ko: '⚡ 무작위 별칭 생성 및 복사',
    de: '⚡ Zufälligen Alias erstellen & kopieren',
    fr: '⚡ Créer & copier un alias aléatoire',
    es: '⚡ Crear y copiar alias aleatorio'
  },
  cmdCompose: {
    'zh-TW': '撰寫新郵件',
    ja: '新しいメールを作成',
    ko: '새 메일 작성',
    de: 'Neue E-Mail verfassen',
    fr: 'Rédiger un nouvel e-mail',
    es: 'Redactar nuevo correo'
  },
  cmdViewTrash: {
    'zh-TW': '檢視最近刪除',
    ja: 'ゴミ箱を開く',
    ko: '휴지통 열기',
    de: 'Papierkorb öffnen',
    fr: 'Ouvrir la corbeille',
    es: 'Abrir papelera'
  },
  cmdSwitchTheme: {
    'zh-TW': '切換至{theme}主題',
    ja: '{theme}テーマに切替',
    ko: '{theme} 테마로 전환',
    de: 'Zu {theme} wechseln',
    fr: 'Passer au thème {theme}',
    es: 'Cambiar a {theme}'
  },
  themeLightName: {
    'zh-TW': '清透銀霧淺色',
    ja: 'ライト',
    ko: '라이트',
    de: 'Hell',
    fr: 'Clair',
    es: 'Claro'
  },
  themeDarkName: {
    'zh-TW': '冰川深暗夜',
    ja: 'ダーク',
    ko: '다크',
    de: 'Dunkel',
    fr: 'Sombre',
    es: 'Oscuro'
  },
  cmdPersonalSettings: {
    'zh-TW': '開啟個人設定',
    ja: '個人設定',
    ko: '개인 설정',
    de: 'Persönliche Einstellungen',
    fr: 'Paramètres personnels',
    es: 'Ajustes personales'
  },
  cmdUserList: {
    'zh-TW': '開啟使用者列表',
    ja: 'ユーザー管理',
    ko: '사용자 관리',
    de: 'Benutzer verwalten',
    fr: 'Gérer les utilisateurs',
    es: 'Gestionar usuarios'
  },
  cmdPermissions: {
    'zh-TW': '開啟權限控制',
    ja: 'ロール権限',
    ko: '역할 권한',
    de: 'Rollenberechtigungen',
    fr: 'Permissions des rôles',
    es: 'Permisos de roles'
  },
  cmdSystemSettings: {
    'zh-TW': '開啟系統設定',
    ja: 'システム設定',
    ko: '시스템 설정',
    de: 'Systemeinstellungen',
    fr: 'Paramètres système',
    es: 'Configuración del sistema'
  },
  matchingAliases: {
    'zh-TW': '信箱身分 ({count})',
    ja: 'エイリアス ({count})',
    ko: '별칭 ({count})',
    de: 'Aliase ({count})',
    fr: 'Alias ({count})',
    es: 'Alias ({count})'
  },
  recentEmails: {
    'zh-TW': '近期郵件',
    ja: '最近のメール',
    ko: '최근 메일',
    de: 'Letzte E-Mails',
    fr: 'E-mails récents',
    es: 'Correos recientes'
  },
  selectPlaceholder: {
    'zh-TW': '請選擇...',
    ja: '選択...',
    ko: '선택...',
    de: 'Auswählen...',
    fr: 'Sélectionner...',
    es: 'Seleccionar...'
  }
};
