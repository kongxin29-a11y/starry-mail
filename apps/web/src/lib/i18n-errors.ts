import { tr, type AppLang, type MultiLangMap } from './i18n.tsx';

const API_ERROR_MAP: Record<string, MultiLangMap> = {
  INVALID_CREDENTIALS: {
    zh: '邮箱或密码错误',
    'zh-TW': '信箱或密碼錯誤',
    en: 'Invalid email or password',
    ja: 'メールアドレスまたはパスワードが正しくありません',
    ko: '이메일 또는 비밀번호가 올바르지 않습니다',
    de: 'E-Mail oder Passwort ungültig',
    fr: 'E-mail ou mot de passe incorrect',
    es: 'Correo o contraseña incorrectos'
  },
  ACCOUNT_DISABLED: {
    zh: '该账号已被停用',
    'zh-TW': '該帳號已被停用',
    en: 'This account has been disabled',
    ja: 'このアカウントは無効化されています',
    ko: '이 계정은 비활성화되었습니다',
    de: 'Dieses Konto wurde deaktiviert',
    fr: 'Ce compte a été désactivé',
    es: 'Esta cuenta ha sido deshabilitada'
  },
  TOTP_REQUIRED: {
    zh: '请输入两步验证动态码',
    'zh-TW': '請輸入兩步驟驗證動態碼',
    en: 'Please enter your two-factor authentication code',
    ja: '2段階認証コードを入力してください',
    ko: '2단계 인증 코드를 입력해 주세요',
    de: 'Bitte geben Sie Ihren 2FA-Code ein',
    fr: 'Veuillez saisir votre code 2FA',
    es: 'Ingresa tu código de autenticación en dos pasos'
  },
  TOTP_INVALID: {
    zh: '两步验证动态码错误或已过期',
    'zh-TW': '兩步驟驗證動態碼錯誤或已過期',
    en: 'Invalid or expired two-factor code',
    ja: '2段階認証コードが無効または期限切れです',
    ko: '2단계 인증 코드가 잘못되었거나 만료되었습니다',
    de: '2FA-Code ungültig oder abgelaufen',
    fr: 'Code 2FA invalide ou expiré',
    es: 'Código 2FA inválido o caducado'
  },
  TOTP_REPLAYED: {
    zh: '该动态码已被使用，请等待下一个 30 秒周期',
    'zh-TW': '該動態碼已被使用，請等待下一個 30 秒週期',
    en: 'This code was already used. Wait for the next 30s code.',
    ja: 'このコードは使用済みです。次の30秒周期をお待ちください',
    ko: '이미 사용된 코드입니다. 다음 30초 주기를 기다려 주세요',
    de: 'Dieser Code wurde bereits verwendet. Bitte warten Sie auf den nächsten.',
    fr: 'Ce code a déjà été utilisé. Attendez le cycle suivant.',
    es: 'Este código ya fue usado. Espera al siguiente ciclo de 30 s.'
  },
  TOTP_NOT_SETUP: {
    zh: '请先初始化 TOTP 密钥',
    'zh-TW': '請先初始化 TOTP 金鑰',
    en: 'Please initialize TOTP setup first',
    ja: '先に TOTP 設定を初期化してください',
    ko: '먼저 TOTP 설정을 초기화해 주세요',
    de: 'Bitte TOTP zuerst einrichten',
    fr: 'Veuillez d’abord initialiser la clé TOTP',
    es: 'Inicializa primero la configuración TOTP'
  },
  TOTP_ALREADY_ENABLED: {
    zh: '两步验证已开启，请先关闭后再重新绑定',
    'zh-TW': '兩步驟驗證已開啟，請先關閉後再重新綁定',
    en: '2FA is already enabled. Disable it before setting up a new key.',
    ja: '2段階認証は既に有効です。再設定する前に一度無効にしてください',
    ko: '2단계 인증이 이미 켜져 있습니다. 먼저 해제한 후 다시 설정하세요',
    de: '2FA ist bereits aktiv. Bitte zuerst deaktivieren.',
    fr: 'La 2FA est déjà activée. Désactivez-la d’abord.',
    es: 'La 2FA ya está activada. Desactívala primero.'
  },
  TOTP_DISABLE_VERIFY_REQUIRED: {
    zh: '关闭两步验证需要提供当前密码、动态验证码或恢复码',
    'zh-TW': '關閉兩步驟驗證需要提供目前密碼、動態驗證碼或恢復碼',
    en: 'Current password, TOTP code, or recovery code is required to disable 2FA',
    ja: '2段階認証を無効化するにはパスワード、TOTPコード、またはリカバリーコードが必要です',
    ko: '2단계 인증을 끄려면 비밀번호, TOTP 코드 또는 복구 코드가 필요합니다',
    de: 'Passwort, TOTP-Code oder Wiederherstellungscode erforderlich',
    fr: 'Mot de passe, code TOTP ou code de récupération requis',
    es: 'Se requiere contraseña, código TOTP o código de recuperación'
  },
  REGISTER_DISABLED: {
    zh: '系统当前未开放自主注册',
    'zh-TW': '系統目前未開放自助註冊',
    en: 'Public registration is currently disabled',
    ja: '現在、新規登録は無効化されています',
    ko: '현재 회원가입이 비활성화되어 있습니다',
    de: 'Öffentliche Registrierung ist derzeit deaktiviert',
    fr: 'Les inscriptions publiques sont désactivées',
    es: 'El registro público está desactivado'
  },
  INVALID_PREFIX: {
    zh: '邮箱前缀格式无效（仅支持字母、数字及 . _ -）',
    'zh-TW': '信箱前綴格式無效（僅支援字母、數字與 . _ -）',
    en: 'Invalid mailbox prefix format (letters, digits, ., _, - only)',
    ja: 'メールプレフィックスの形式が無効です',
    ko: '이메일 접두사 형식이 잘못되었습니다',
    de: 'Ungültiges E-Mail-Präfix',
    fr: 'Format de préfixe d’adresse invalide',
    es: 'Formato de prefijo no válido'
  },
  PREFIX_TOO_SHORT: {
    zh: '邮箱前缀长度未达到系统要求',
    'zh-TW': '信箱前綴長度未達到系統要求',
    en: 'Mailbox prefix is shorter than required',
    ja: 'プレフィックスが最小文字数未満です',
    ko: '접두사 길이가 최소 요구 사항보다 짧습니다',
    de: 'Das Präfix ist zu kurz',
    fr: 'Le préfixe est trop court',
    es: 'El prefijo es demasiado corto'
  },
  RESERVED_PREFIX: {
    zh: '该邮箱前缀为系统保留字，请更换',
    'zh-TW': '該信箱前綴為系統保留字，請更換',
    en: 'This mailbox prefix is reserved. Please choose another.',
    ja: 'このプレフィックスはシステム予約語です',
    ko: '이 접두사는 시스템 예약어입니다',
    de: 'Dieses Präfix ist systemseitig reserviert',
    fr: 'Ce préfixe est réservé par le système',
    es: 'Este prefijo está reservado por el sistema'
  },
  DOMAIN_NOT_ALLOWED: {
    zh: '所选域名不在允许列表中',
    'zh-TW': '所選網域不在允許清單中',
    en: 'Selected domain is not allowed',
    ja: '選択されたドメインは許可されていません',
    ko: '선택한 도메인은 허용되지 않습니다',
    de: 'Ausgewählte Domain ist nicht zulässig',
    fr: 'Le domaine sélectionné n’est pas autorisé',
    es: 'El dominio seleccionado no está permitido'
  },
  EMAIL_EXISTS: {
    zh: '该邮箱地址已被占用',
    'zh-TW': '該信箱地址已被佔用',
    en: 'This email address is already taken',
    ja: 'このメールアドレスは既に使用されています',
    ko: '이미 사용 중인 이메일 주소입니다',
    de: 'Diese E-Mail-Adresse wird bereits verwendet',
    fr: 'Cette adresse e-mail est déjà utilisée',
    es: 'Esta dirección de correo ya está en uso'
  },
  INVITE_REQUIRED: {
    zh: '需要填写注册邀请码',
    'zh-TW': '需要填寫註冊邀請碼',
    en: 'An invite code is required to register',
    ja: '登録には招待コードが必要です',
    ko: '가입하려면 초대 코드가 필요합니다',
    de: 'Für die Registrierung ist ein Einladungscode erforderlich',
    fr: 'Un code d’invitation est requis',
    es: 'Se requiere un código de invitación para registrarse'
  },
  INVITE_INVALID: {
    zh: '邀请码无效',
    'zh-TW': '邀請碼無效',
    en: 'Invalid invite code',
    ja: '招待コードが無効です',
    ko: '초대 코드가 유효하지 않습니다',
    de: 'Ungültiger Einladungscode',
    fr: 'Code d’invitation invalide',
    es: 'Código de invitación no válido'
  },
  INVITE_EXPIRED: {
    zh: '邀请码已过期',
    'zh-TW': '邀請碼已過期',
    en: 'Invite code has expired',
    ja: '招待コードの有効期限が切れています',
    ko: '초대 코드가 만료되었습니다',
    de: 'Einladungscode ist abgelaufen',
    fr: 'Le code d’invitation a expiré',
    es: 'El código de invitación ha caducado'
  },
  INVITE_EXHAUSTED: {
    zh: '邀请码使用次数已用尽',
    'zh-TW': '邀請碼使用次數已用盡',
    en: 'Invite code usage limit reached',
    ja: '招待コードの使用回数上限に達しました',
    ko: '초대 코드 사용 횟수가 모두 소진되었습니다',
    de: 'Nutzungslimit des Einladungscodes erreicht',
    fr: 'Le code d’invitation a atteint sa limite',
    es: 'El código de invitación ya no tiene usos disponibles'
  },
  ADMIN_ROLE_FORBIDDEN: {
    zh: '不允许通过注册码授予管理员权限',
    'zh-TW': '不允許透過註冊碼授予管理員權限',
    en: 'Admin permissions cannot be granted via invite registration',
    ja: '招待コードで管理者権限を付与することはできません',
    ko: '초대 코드로 관리자 권한을 부여할 수 없습니다',
    de: 'Admin-Rechte können nicht per Einladung vergeben werden',
    fr: 'Les droits administrateur ne peuvent pas être accordés via invitation',
    es: 'No se pueden otorgar permisos de administrador mediante invitación'
  },
  RESET_INVALID: {
    zh: '恢复码或验证码无效或已过期',
    'zh-TW': '恢復碼或驗證碼無效或已過期',
    en: 'Invalid or expired recovery/reset code',
    ja: 'リカバリーコードまたは確認コードが無効か期限切れです',
    ko: '복구 코드 또는 인증 코드가 잘못되었거나 만료되었습니다',
    de: 'Wiederherstellungs- oder Bestätigungscode ungültig oder abgelaufen',
    fr: 'Code de récupération ou de réinitialisation invalide ou expiré',
    es: 'Código de recuperación o verificación inválido o caducado'
  },
  INVALID_PASSWORD: {
    zh: '当前密码校验失败',
    'zh-TW': '目前密碼驗證失敗',
    en: 'Current password is incorrect',
    ja: '現在のパスワードが正しくありません',
    ko: '현재 비밀번호가 일치하지 않습니다',
    de: 'Aktuelles Passwort ist falsch',
    fr: 'Le mot de passe actuel est incorrect',
    es: 'La contraseña actual es incorrecta'
  },
  INVALID_EMAIL: {
    zh: '邮箱格式无效',
    'zh-TW': '信箱格式無效',
    en: 'Invalid email address format',
    ja: 'メールアドレスの形式が無効です',
    ko: '이메일 형식이 올바르지 않습니다',
    de: 'Ungültiges E-Mail-Format',
    fr: 'Format d’adresse e-mail invalide',
    es: 'Formato de correo electrónico inválido'
  },
  RECOVERY_EMAIL_LOCAL_DOMAIN: {
    zh: '备用邮箱不可绑定本站域内地址',
    'zh-TW': '備用信箱不可綁定本站網域內地址',
    en: 'Recovery email cannot use a local domain managed by this server',
    ja: '予備メールに自サイトのドメインは指定できません',
    ko: '복구 이메일에는 이 서버의 로컬 도메인을 사용할 수 없습니다',
    de: 'Wiederherstellungs-E-Mail darf keine lokale Domain verwenden',
    fr: 'L’e-mail de secours ne peut pas utiliser un domaine local',
    es: 'El correo alternativo no puede usar un dominio local'
  },
  ADMIN_RECOVERY_FORBIDDEN: {
    zh: '管理员账号不支持通过备用邮箱找回密码',
    'zh-TW': '管理員帳號不支援透過備用信箱找回密碼',
    en: 'Admin accounts do not support recovery-email resets',
    ja: '管理者アカウントは予備メールによる再設定に対応していません',
    ko: '관리자 계정은 복구 이메일 재설정을 지원하지 않습니다',
    de: 'Admin-Konten unterstützen keine E-Mail-Wiederherstellung',
    fr: 'Les comptes admin ne prennent pas en charge la récupération par e-mail',
    es: 'Las cuentas de administrador no admiten recuperación por correo'
  },
  TURNSTILE_REQUIRED: {
    zh: '请完成 Turnstile 人机验证',
    'zh-TW': '請完成 Turnstile 人機驗證',
    en: 'Please complete the Turnstile security check',
    ja: 'Turnstile の人間確認を完了してください',
    ko: 'Turnstile 보안 확인을 완료해 주세요',
    de: 'Bitte schließen Sie die Turnstile-Überprüfung ab',
    fr: 'Veuillez compléter la vérification Turnstile',
    es: 'Completa la verificación de Turnstile'
  },
  TURNSTILE_FAILED: {
    zh: 'Turnstile 验证未通过，请重试',
    'zh-TW': 'Turnstile 驗證未通過，請重試',
    en: 'Turnstile verification failed. Please try again.',
    ja: 'Turnstile の検証に失敗しました。もう一度お試しください',
    ko: 'Turnstile 확인에 실패했습니다. 다시 시도해 주세요',
    de: 'Turnstile-Überprüfung fehlgeschlagen. Bitte erneut versuchen.',
    fr: 'Échec de la vérification Turnstile. Veuillez réessayer.',
    es: 'La verificación de Turnstile falló. Inténtalo de nuevo.'
  },
  TURNSTILE_MISCONFIGURED: {
    zh: 'Turnstile 已启用但未配置 Secret Key',
    'zh-TW': 'Turnstile 已啟用但未設定 Secret Key',
    en: 'Turnstile is enabled but missing its Secret Key',
    ja: 'Turnstile は有効ですが Secret Key が未設定です',
    ko: 'Turnstile이 활성화되었지만 Secret Key가 없습니다',
    de: 'Turnstile ist aktiviert, aber der Secret Key fehlt',
    fr: 'Turnstile est activé mais la clé secrète est manquante',
    es: 'Turnstile está activado pero falta la clave secreta'
  },
  TURNSTILE_UPSTREAM_ERROR: {
    zh: 'Turnstile 校验请求失败',
    'zh-TW': 'Turnstile 驗證請求失敗',
    en: 'Turnstile verification service unavailable',
    ja: 'Turnstile 検証サービスへの接続に失敗しました',
    ko: 'Turnstile 확인 서비스 요청에 실패했습니다',
    de: 'Turnstile-Prüfdienst nicht erreichbar',
    fr: 'Service de vérification Turnstile indisponible',
    es: 'Error al consultar el servicio de Turnstile'
  },
  RATE_LIMITED: {
    zh: '请求过于频繁，请稍后再试',
    'zh-TW': '請求過於頻繁，請稍後再試',
    en: 'Too many requests. Please try again shortly.',
    ja: 'リクエストが多すぎます。しばらくしてから再試行してください',
    ko: '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요',
    de: 'Zu viele Anfragen. Bitte versuchen Sie es gleich erneut.',
    fr: 'Trop de requêtes. Veuillez réessayer dans un instant.',
    es: 'Demasiadas solicitudes. Inténtalo de nuevo en unos momentos.'
  },
  UNAUTHORIZED: {
    zh: '未登录或会话已过期',
    'zh-TW': '未登入或工作階段已過期',
    en: 'Session expired. Please sign in again.',
    ja: 'ログインしていないかセッションの有効期限が切れました',
    ko: '세션이 만료되었습니다. 다시 로그인해 주세요',
    de: 'Sitzung abgelaufen. Bitte erneut anmelden.',
    fr: 'Session expirée. Veuillez vous reconnecter.',
    es: 'Sesión caducada. Inicia sesión nuevamente.'
  },
  FORBIDDEN: {
    zh: '权限不足',
    'zh-TW': '權限不足',
    en: 'Permission denied',
    ja: '権限がありません',
    ko: '권한이 없습니다',
    de: 'Zugriff verweigert',
    fr: 'Autorisation refusée',
    es: 'Permiso denegado'
  },
  MINT_DISABLED: {
    zh: '系统当前已关闭自主派生新邮箱功能',
    'zh-TW': '系統目前已關閉自助建立副信箱功能',
    en: 'Alias minting is currently disabled',
    ja: '現在、新規エイリアスの作成は無効です',
    ko: '현재 새 별칭 생성이 비활성화되어 있습니다',
    de: 'Das Erstellen neuer Aliase ist derzeit deaktiviert',
    fr: 'La création d’alias est actuellement désactivée',
    es: 'La creación de alias está desactivada'
  },
  ALIAS_MINT_FORBIDDEN: {
    zh: '当前身份组无权创建新邮箱身份',
    'zh-TW': '目前身分組無權建立新信箱身分',
    en: 'Your role group cannot create new aliases',
    ja: '現在のロールではエイリアスを作成できません',
    ko: '현재 역할에서는 새 별칭을 만들 수 없습니다',
    de: 'Ihre Rolle darf keine neuen Aliase erstellen',
    fr: 'Votre rôle ne peut pas créer de nouveaux alias',
    es: 'Tu rol no tiene permiso para crear alias'
  },
  ALIAS_LIMIT_REACHED: {
    zh: '已达到当前身份组允许的邮箱数量上限',
    'zh-TW': '已達到目前身分組允許的信箱數量上限',
    en: 'Mailbox alias limit reached for your role group',
    ja: '現在のロールで許可されたエイリアス上限に達しました',
    ko: '현재 역할의 최대 별칭 수에 도달했습니다',
    de: 'Alias-Limit für Ihre Rolle erreicht',
    fr: 'Limite d’alias atteinte pour votre rôle',
    es: 'Alcanzaste el límite de alias de tu rol'
  },
  ALIAS_EXISTS: {
    zh: '该邮箱地址已存在',
    'zh-TW': '該信箱地址已存在',
    en: 'This alias already exists',
    ja: 'このメールアドレスは既に存在します',
    ko: '이미 존재하는 이메일 주소입니다',
    de: 'Dieser Alias existiert bereits',
    fr: 'Cet alias existe déjà',
    es: 'Este alias ya existe'
  },
  SEND_DISABLED: {
    zh: '系统当前已暂停全站发信功能',
    'zh-TW': '系統目前已暫停全站寄信功能',
    en: 'Outbound sending is currently paused site-wide',
    ja: '現在、サイト全体の送信機能が一時停止されています',
    ko: '현재 전체 메일 발송이 일시 중지되었습니다',
    de: 'Der E-Mail-Versand ist systemweit pausiert',
    fr: 'L’envoi d’e-mails est temporairement suspendu',
    es: 'El envío de correos está pausado en todo el sitio'
  },
  SEND_FORBIDDEN: {
    zh: '当前权限组已禁止发信操作',
    'zh-TW': '目前權限組已禁止寄信操作',
    en: 'Sending is disabled for your role group',
    ja: '現在のロールではメール送信が禁止されています',
    ko: '현재 역할은 메일 발송이 금지되어 있습니다',
    de: 'Das Senden ist für Ihre Rolle deaktiviert',
    fr: 'L’envoi est interdit pour votre rôle',
    es: 'Tu rol no tiene permiso para enviar correos'
  },
  SEND_INTERNAL_ONLY: {
    zh: '当前权限组仅限站内互发，不可发送至外部邮箱',
    'zh-TW': '目前權限組僅限站內互寄，不可寄送至外部信箱',
    en: 'Your role group can only send to internal mailboxes on this domain',
    ja: '現在のロールは同一ドメイン内の送信のみ許可されています',
    ko: '현재 역할은 내부 도메인으로만 메일을 보낼 수 있습니다',
    de: 'Ihre Rolle darf nur an interne Postfächer senden',
    fr: 'Votre rôle ne peut envoyer qu’aux boîtes internes',
    es: 'Tu rol solo puede enviar a correos internos'
  },
  SEND_QUOTA_EXCEEDED: {
    zh: '收件人数超出当前发信配额上限',
    'zh-TW': '收件人數超出目前寄信配額上限',
    en: 'Recipient count exceeds your sending quota',
    ja: '送信先の数が送信クォータ上限を超えています',
    ko: '받는 사람 수가 발송 할당량 한도를 초과했습니다',
    de: 'Empfängerzahl überschreitet Ihr Sendekontingent',
    fr: 'Le nombre de destinataires dépasse votre quota',
    es: 'El número de destinatarios supera tu cuota de envío'
  },
  MAIL_PROVIDER_MISSING: {
    zh: '尚未配置任何可用发信通道（Brevo / Resend）',
    'zh-TW': '尚未設定任何可用寄信通道（Brevo / Resend）',
    en: 'No outbound mail provider configured (Brevo / Resend)',
    ja: '送信プロバイダー（Brevo / Resend）が設定されていません',
    ko: '설정된 메일 발송 공급자(Brevo / Resend)가 없습니다',
    de: 'Kein Versanddienst (Brevo / Resend) konfiguriert',
    fr: 'Aucun fournisseur d’envoi (Brevo / Resend) configuré',
    es: 'No hay proveedor de envío configurado (Brevo / Resend)'
  },
  BREVO_KEY_MISSING: {
    zh: '尚未配置 Brevo API Key',
    'zh-TW': '尚未設定 Brevo API Key',
    en: 'Brevo API Key is not configured',
    ja: 'Brevo API Key が未設定です',
    ko: 'Brevo API Key가 설정되지 않았습니다',
    de: 'Brevo API-Schlüssel nicht konfiguriert',
    fr: 'Clé API Brevo non configurée',
    es: 'La clave API de Brevo no está configurada'
  },
  TOO_MANY_ATTACHMENTS: {
    zh: '单封邮件最多添加 10 个附件',
    'zh-TW': '單封郵件最多新增 10 個附件',
    en: 'Up to 10 attachments per email',
    ja: '1通につき添付ファイルは最大10件までです',
    ko: '메일당 최대 10개의 파일만 첨부할 수 있습니다',
    de: 'Maximal 10 Anhänge pro E-Mail',
    fr: '10 pièces jointes maximum par e-mail',
    es: 'Máximo 10 adjuntos por correo'
  },
  ATTACHMENTS_TOO_LARGE: {
    zh: '附件总大小超过 10 MB 上限',
    'zh-TW': '附件總大小超過 10 MB 上限',
    en: 'Total attachment size exceeds the 10 MB limit',
    ja: '添付ファイルの合計サイズが 10 MB を超えています',
    ko: '첨부파일 총 크기가 10 MB 한도를 초과했습니다',
    de: 'Gesamtgröße der Anhänge überschreitet 10 MB',
    fr: 'La taille totale des pièces jointes dépasse 10 Mo',
    es: 'El tamaño total de los adjuntos supera el límite de 10 MB'
  },
  BODY_TOO_LARGE: {
    zh: '邮件正文超过允许的大小上限',
    'zh-TW': '郵件正文超過允許的大小上限',
    en: 'Email body exceeds the allowed size limit',
    ja: 'メール本文が許容サイズ上限を超えています',
    ko: '메일 본문이 허용 크기 한도를 초과했습니다',
    de: 'E-Mail-Text überschreitet das Größenlimit',
    fr: 'Le corps du message dépasse la limite autorisée',
    es: 'El cuerpo del correo supera el límite permitido'
  },
  TRANSLATE_UNAVAILABLE: {
    zh: '翻译服务暂时不可用，请稍后重试',
    'zh-TW': '翻譯服務暫時無法使用，請稍後重試',
    en: 'Translation service is temporarily unavailable',
    ja: '翻訳サービスは一時的に利用できません',
    ko: '번역 서비스를 일시적으로 사용할 수 없습니다',
    de: 'Übersetzungsdienst vorübergehend nicht verfügbar',
    fr: 'Service de traduction temporairement indisponible',
    es: 'El servicio de traducción no está disponible temporalmente'
  },
  TRANSLATE_FORBIDDEN: {
    zh: '当前身份组未开启双语翻译权限',
    'zh-TW': '目前身分組未開啟雙語翻譯權限',
    en: 'Translation permission is disabled for your role group',
    ja: '現在のロールでは翻訳機能が許可されていません',
    ko: '현재 역할에는 번역 권한이 없습니다',
    de: 'Übersetzungsberechtigung ist für Ihre Rolle deaktiviert',
    fr: 'La traduction est désactivée pour votre rôle',
    es: 'La traducción está desactivada para tu rol'
  },
  AVATAR_TOO_LARGE: {
    zh: '头像图片过大，请裁剪或压缩后重试（上限 64 KB）',
    'zh-TW': '頭像圖片過大，請裁切或壓縮後重試（上限 64 KB）',
    en: 'Avatar image is too large (64 KB max)',
    ja: 'アバター画像が大きすぎます（上限 64 KB）',
    ko: '아바타 이미지가 너무 큽니다(최대 64 KB)',
    de: 'Avatar-Bild ist zu groß (max. 64 KB)',
    fr: 'L’image d’avatar est trop lourde (64 Ko max)',
    es: 'La imagen de avatar es demasiado grande (máx. 64 KB)'
  },
  INVALID_AVATAR: {
    zh: '头像仅支持上传 JPEG / PNG / WebP 图片',
    'zh-TW': '頭像僅支援上傳 JPEG / PNG / WebP 圖片',
    en: 'Avatar must be a valid JPEG, PNG, or WebP image',
    ja: 'アバターは JPEG / PNG / WebP 形式のみ対応しています',
    ko: '아바타는 JPEG / PNG / WebP 이미지만 지원합니다',
    de: 'Avatar muss ein gültiges JPEG-, PNG- oder WebP-Bild sein',
    fr: 'L’avatar doit être une image JPEG, PNG ou WebP valide',
    es: 'El avatar debe ser una imagen JPEG, PNG o WebP válida'
  },
  INVITE_CODE_EMPTY: {
    zh: '注册码不能为空',
    'zh-TW': '註冊碼不能為空',
    en: 'Invite code cannot be empty',
    ja: '招待コードを入力してください',
    ko: '초대 코드는 비워둘 수 없습니다',
    de: 'Einladungscode darf nicht leer sein',
    fr: 'Le code d’invitation ne peut pas être vide',
    es: 'El código de invitación no puede estar vacío'
  },
  INVITE_CODE_EXISTS: {
    zh: '该注册码已存在',
    'zh-TW': '該註冊碼已存在',
    en: 'This invite code already exists',
    ja: 'この招待コードは既に存在します',
    ko: '이미 존재하는 초대 코드입니다',
    de: 'Dieser Einladungscode existiert bereits',
    fr: 'Ce code d’invitation existe déjà',
    es: 'Este código de invitación ya existe'
  },
  DOMAINS_EMPTY: {
    zh: '至少保留一个可用域名',
    'zh-TW': '至少保留一個可用網域',
    en: 'Keep at least one active domain',
    ja: '少なくとも1つの有効なドメインを残してください',
    ko: '최소 1개 이상의 도메인을 유지해야 합니다',
    de: 'Mindestens eine aktive Domain erforderlich',
    fr: 'Conservez au moins un domaine actif',
    es: 'Conserva al menos un dominio activo'
  },
  VALIDATION_ERROR: {
    zh: '请求参数格式有误，请检查输入内容',
    'zh-TW': '請求參數格式有誤，請檢查輸入內容',
    en: 'Invalid input parameters. Please check your entries.',
    ja: '入力内容の形式が正しくありません',
    ko: '입력 매개변수 형식이 올바르지 않습니다',
    de: 'Ungültige Eingabeparameter. Bitte Eingaben prüfen.',
    fr: 'Paramètres invalides. Veuillez vérifier vos saisies.',
    es: 'Parámetros no válidos. Revisa los campos.'
  }
};

export function localizeApiErrorCode(
  code: string | undefined,
  serverMessage: string | undefined,
  lang: AppLang
): string | null {
  if (!code) return null;
  if (lang === 'zh' && serverMessage) {
    return serverMessage;
  }
  const entry = API_ERROR_MAP[code];
  if (!entry) return null;
  return tr(lang, entry);
}
