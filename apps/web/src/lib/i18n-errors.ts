import { tr, type AppLang, type MultiLangMap } from './i18n.tsx';

export const API_ERROR_MAP: Record<string, MultiLangMap> = {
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
    'zh-TW': '此帳號已被停用',
    en: 'This account has been disabled',
    ja: 'このアカウントは無効になっています',
    ko: '이 계정은 비활성화되었습니다',
    de: 'Dieses Konto wurde deaktiviert',
    fr: 'Ce compte a été désactivé',
    es: 'Esta cuenta ha sido desactivada'
  },
  TOTP_REQUIRED: {
    zh: '请输入两步验证动态码',
    'zh-TW': '請輸入兩步驟驗證碼',
    en: 'Please enter your two-factor authentication code',
    ja: '2段階認証コードを入力してください',
    ko: '2단계 인증 코드를 입력해 주세요',
    de: 'Bitte geben Sie Ihren 2FA-Code ein',
    fr: 'Veuillez saisir votre code 2FA',
    es: 'Ingresa tu código de autenticación en dos pasos'
  },
  TOTP_INVALID: {
    zh: '两步验证动态码错误或已过期',
    'zh-TW': '兩步驟驗證碼錯誤或已過期',
    en: 'Invalid or expired 2FA code',
    ja: '2段階認証コードが正しくないか、有効期限が切れています',
    ko: '2단계 인증 코드가 올바르지 않거나 만료되었습니다',
    de: '2FA-Code ungültig oder abgelaufen',
    fr: 'Code 2FA invalide ou expiré',
    es: 'Código 2FA no válido o caducado'
  },
  TOTP_REPLAYED: {
    zh: '该动态码已被使用，请等待下一个 30 秒周期',
    'zh-TW': '此驗證碼已被使用，請等待下一個 30 秒週期',
    en: 'This code has already been used. Please wait for the next 30-second code.',
    ja: 'このコードはすでに使用されています。次のコードが生成されるまでお待ちください',
    ko: '이미 사용된 코드입니다. 다음 코드가 생성될 때까지 잠시 기다려 주세요',
    de: 'Dieser Code wurde bereits verwendet. Bitte warten Sie auf den nächsten 30-Sekunden-Code.',
    fr: 'Ce code a déjà été utilisé. Veuillez attendre le code suivant (30 s).',
    es: 'Este código ya se usó. Espera al siguiente ciclo de 30 segundos.'
  },
  TOTP_NOT_SETUP: {
    zh: '请先初始化 TOTP 密钥',
    'zh-TW': '請先設定兩步驟驗證（TOTP）金鑰',
    en: 'Please set up two-factor authentication first',
    ja: '先に2段階認証（TOTP）を設定してください',
    ko: '먼저 2단계 인증(TOTP)을 설정해 주세요',
    de: 'Bitte richten Sie TOTP zuerst ein',
    fr: 'Veuillez d’abord initialiser la clé TOTP',
    es: 'Configura primero la autenticación en dos pasos (TOTP)'
  },
  TOTP_ALREADY_ENABLED: {
    zh: '两步验证已开启，请先关闭后再重新绑定',
    'zh-TW': '兩步驟驗證已開啟，請先關閉後再重新綁定',
    en: '2FA is already enabled. Disable it before setting up a new key.',
    ja: '2段階認証はすでに有効です。再設定する前に一度無効にしてください',
    ko: '2단계 인증이 이미 활성화되어 있습니다. 먼저 해제한 후 다시 설정해 주세요',
    de: '2FA ist bereits aktiviert. Bitte deaktivieren Sie sie zuerst, bevor Sie einen neuen Schlüssel einrichten.',
    fr: 'La 2FA est déjà activée. Veuillez d’abord la désactiver avant de configurer une nouvelle clé.',
    es: 'La 2FA ya está activada. Desactívala antes de configurar una nueva clave.'
  },
  TOTP_DISABLE_VERIFY_REQUIRED: {
    zh: '关闭两步验证需要提供当前密码、动态验证码或恢复码',
    'zh-TW': '關閉兩步驟驗證需提供目前密碼、動態驗證碼或復原碼',
    en: 'Provide your current password, 2FA code, or a recovery code to disable 2FA',
    ja: '2段階認証を無効にするには、現在のパスワード・認証コード・リカバリーコードのいずれかが必要です',
    ko: '2단계 인증을 해제하려면 현재 비밀번호, TOTP 코드 또는 복구 코드가 필요합니다',
    de: 'Zum Deaktivieren von 2FA ist Ihr aktuelles Passwort, ein TOTP-Code oder ein Wiederherstellungscode erforderlich',
    fr: 'Mot de passe actuel, code TOTP ou code de récupération requis pour désactiver la 2FA',
    es: 'Se requiere tu contraseña actual, un código TOTP o un código de recuperación para desactivar la 2FA'
  },
  REGISTER_DISABLED: {
    zh: '系统当前未开放自助注册',
    'zh-TW': '系統目前未開放自助註冊',
    en: 'Public registration is currently disabled',
    ja: '現在、新規登録は受け付けていません',
    ko: '현재 회원가입이 비활성화되어 있습니다',
    de: 'Die öffentliche Registrierung ist derzeit deaktiviert',
    fr: 'Les inscriptions publiques sont actuellement désactivées',
    es: 'El registro público está desactivado actualmente'
  },
  INVALID_PREFIX: {
    zh: '邮箱前缀格式无效（仅支持字母、数字及 . _ -）',
    'zh-TW': '信箱前綴格式無效（僅支援英文字母、數字與 . _ -）',
    en: 'Invalid email prefix (letters, digits, ., _, and - only)',
    ja: 'メールアドレスのプレフィックス形式が正しくありません（英数字と . _ - のみ使用可能）',
    ko: '이메일 접두사 형식이 올바르지 않습니다 (영문자, 숫자, . _ - 만 사용 가능)',
    de: 'Ungültiges E-Mail-Präfix (nur Buchstaben, Ziffern sowie . _ -)',
    fr: 'Format de préfixe d’adresse invalide (lettres, chiffres et . _ - uniquement)',
    es: 'Formato de prefijo no válido (solo letras, números y . _ -)'
  },
  PREFIX_TOO_SHORT: {
    zh: '邮箱前缀长度未达到系统要求',
    'zh-TW': '信箱前綴長度未達到系統要求',
    en: 'Email prefix does not meet the minimum length',
    ja: 'プレフィックスが最小文字数に達していません',
    ko: '이메일 접두사가 너무 짧습니다',
    de: 'Das E-Mail-Präfix ist zu kurz',
    fr: 'Le préfixe est trop court',
    es: 'El prefijo es demasiado corto'
  },
  RESERVED_PREFIX: {
    zh: '该邮箱前缀为系统保留字，请更换',
    'zh-TW': '此信箱前綴為系統保留字，請改用其他名稱',
    en: 'This email prefix is reserved. Please choose another.',
    ja: 'このプレフィックスは予約されているため使用できません。別の名前をお選びください',
    ko: '이 접두사는 예약되어 있어 사용할 수 없습니다. 다른 이름을 입력해 주세요',
    de: 'Dieses E-Mail-Präfix ist reserviert. Bitte wählen Sie ein anderes.',
    fr: 'Ce préfixe est réservé par le système. Veuillez en choisir un autre.',
    es: 'Este prefijo está reservado por el sistema. Elige otro.'
  },
  DOMAIN_NOT_ALLOWED: {
    zh: '所选域名不在允许列表中',
    'zh-TW': '所選網域不在允許清單中',
    en: 'Selected domain is not allowed',
    ja: '選択したドメインは許可されていません',
    ko: '선택한 도메인은 허용되지 않습니다',
    de: 'Die ausgewählte Domain ist nicht zulässig',
    fr: 'Le domaine sélectionné n’est pas autorisé',
    es: 'El dominio seleccionado no está permitido'
  },
  EMAIL_EXISTS: {
    zh: '该邮箱地址已被占用',
    'zh-TW': '此信箱地址已被使用',
    en: 'This email address is already in use',
    ja: 'このメールアドレスはすでに使用されています',
    ko: '이미 사용 중인 이메일 주소입니다',
    de: 'Diese E-Mail-Adresse wird bereits verwendet',
    fr: 'Cette adresse e-mail est déjà utilisée',
    es: 'Esta dirección de correo ya está en uso'
  },
  INVITE_REQUIRED: {
    zh: '需要填写注册邀请码',
    'zh-TW': '請填寫註冊邀請碼',
    en: 'An invite code is required to register',
    ja: '登録には招待コードが必要です',
    ko: '가입하려면 초대 코드가 필요합니다',
    de: 'Für die Registrierung ist ein Einladungscode erforderlich',
    fr: 'Un code d’invitation est requis pour vous inscrire',
    es: 'Se requiere un código de invitación para registrarse'
  },
  INVITE_INVALID: {
    zh: '邀请码无效',
    'zh-TW': '邀請碼無效',
    en: 'Invalid invite code',
    ja: '招待コードが正しくありません',
    ko: '유효하지 않은 초대 코드입니다',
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
    de: 'Der Einladungscode ist abgelaufen',
    fr: 'Le code d’invitation a expiré',
    es: 'El código de invitación ha caducado'
  },
  INVITE_EXHAUSTED: {
    zh: '邀请码使用次数已用尽',
    'zh-TW': '邀請碼使用次數已達上限',
    en: 'This invite code has reached its usage limit',
    ja: 'この招待コードは使用回数の上限に達しています',
    ko: '초대 코드 사용 횟수가 모두 소진되었습니다',
    de: 'Das Nutzungslimit des Einladungscodes wurde erreicht',
    fr: 'Ce code d’invitation a atteint sa limite d’utilisation',
    es: 'Este código de invitación ha alcanzado su límite de usos'
  },
  ADMIN_ROLE_FORBIDDEN: {
    zh: '不允许通过邀请码授予管理员权限',
    'zh-TW': '不允許透過邀請碼授予管理員權限',
    en: 'Admin permissions cannot be granted via invite registration',
    ja: '招待コードで管理者権限を付与することはできません',
    ko: '초대 코드로 관리자 권한을 부여할 수 없습니다',
    de: 'Admin-Rechte können nicht per Einladung vergeben werden',
    fr: 'Les droits administrateur ne peuvent pas être accordés via une invitation',
    es: 'No se pueden otorgar permisos de administrador mediante invitación'
  },
  RESET_INVALID: {
    zh: '恢复码或验证码无效或已过期',
    'zh-TW': '復原碼或驗證碼無效或已過期',
    en: 'Invalid or expired recovery or verification code',
    ja: 'リカバリーコードまたは確認コードが正しくないか、有効期限が切れています',
    ko: '복구 코드 또는 인증 코드가 올바르지 않거나 만료되었습니다',
    de: 'Wiederherstellungs- oder Bestätigungscode ungültig oder abgelaufen',
    fr: 'Code de récupération ou de vérification invalide ou expiré',
    es: 'Código de recuperación o verificación no válido o caducado'
  },
  INVALID_PASSWORD: {
    zh: '当前密码校验失败',
    'zh-TW': '目前密碼驗證失敗',
    en: 'Current password is incorrect',
    ja: '現在のパスワードが正しくありません',
    ko: '현재 비밀번호가 일치하지 않습니다',
    de: 'Das aktuelle Passwort ist falsch',
    fr: 'Le mot de passe actuel est incorrect',
    es: 'La contraseña actual es incorrecta'
  },
  INVALID_EMAIL: {
    zh: '邮箱格式无效',
    'zh-TW': '信箱格式無效',
    en: 'Invalid email address format',
    ja: 'メールアドレスの形式が正しくありません',
    ko: '이메일 형식이 올바르지 않습니다',
    de: 'Ungültiges E-Mail-Format',
    fr: 'Format d’adresse e-mail invalide',
    es: 'Formato de correo electrónico no válido'
  },
  RECOVERY_EMAIL_LOCAL_DOMAIN: {
    zh: '备用邮箱不可绑定本站域内地址',
    'zh-TW': '備用信箱不可使用本站網域的位址',
    en: 'Recovery email cannot use a domain hosted on this server',
    ja: '予備のメールアドレスには、このサーバーのドメインは指定できません',
    ko: '복구 이메일에는 이 서버의 로컬 도메인을 사용할 수 없습니다',
    de: 'Die Wiederherstellungs-E-Mail darf keine lokale Domain dieses Servers verwenden',
    fr: 'L’e-mail de secours ne peut pas utiliser un domaine géré par ce serveur',
    es: 'El correo alternativo no puede usar un dominio local de este servidor'
  },
  ADMIN_RECOVERY_FORBIDDEN: {
    zh: '管理员账号不支持通过备用邮箱找回密码',
    'zh-TW': '管理員帳號不支援透過備用信箱重設密碼',
    en: 'Admin accounts cannot reset passwords via recovery email',
    ja: '管理者アカウントは予備メールでのパスワード再設定に対応していません',
    ko: '관리자 계정은 복구 이메일 재설정을 지원하지 않습니다',
    de: 'Admin-Konten unterstützen keine Passwort-Wiederherstellung per E-Mail',
    fr: 'Les comptes administrateur ne prennent pas en charge la récupération par e-mail',
    es: 'Las cuentas de administrador no admiten recuperación por correo'
  },
  TURNSTILE_REQUIRED: {
    zh: '请完成 Turnstile 人机验证',
    'zh-TW': '請完成 Turnstile 人機驗證',
    en: 'Please complete the Turnstile security check',
    ja: 'Turnstile の認証を完了してください',
    ko: 'Turnstile 보안 확인을 완료해 주세요',
    de: 'Bitte schließen Sie die Turnstile-Überprüfung ab',
    fr: 'Veuillez effectuer la vérification Turnstile',
    es: 'Completa la verificación de Turnstile'
  },
  TURNSTILE_FAILED: {
    zh: 'Turnstile 验证未通过，请重试',
    'zh-TW': 'Turnstile 驗證未通過，請再試一次',
    en: 'Turnstile verification failed. Please try again.',
    ja: 'Turnstile の検証に失敗しました。もう一度お試しください',
    ko: 'Turnstile 확인에 실패했습니다. 다시 시도해 주세요',
    de: 'Turnstile-Überprüfung fehlgeschlagen. Bitte versuchen Sie es erneut.',
    fr: 'Échec de la vérification Turnstile. Veuillez réessayer.',
    es: 'La verificación de Turnstile falló. Inténtalo de nuevo.'
  },
  TURNSTILE_MISCONFIGURED: {
    zh: 'Turnstile 已启用但未配置 Secret Key',
    'zh-TW': 'Turnstile 已啟用，但尚未設定 Secret Key',
    en: 'Turnstile is enabled, but its secret key is not configured',
    ja: 'Turnstile が有効ですが、シークレットキーが設定されていません',
    ko: 'Turnstile이 활성화되어 있지만 시크릿 키가 설정되지 않았습니다',
    de: 'Turnstile ist aktiviert, aber der Secret Key fehlt',
    fr: 'Turnstile est activé, mais sa clé secrète est manquante',
    es: 'Turnstile está activado, pero falta su clave secreta'
  },
  TURNSTILE_UPSTREAM_ERROR: {
    zh: 'Turnstile 校验请求失败',
    'zh-TW': '無法連線至 Turnstile 驗證服務',
    en: 'Unable to reach the Turnstile verification service',
    ja: 'Turnstile 検証サービスへの接続に失敗しました',
    ko: 'Turnstile 보안 확인 서비스에 연결할 수 없습니다',
    de: 'Der Turnstile-Prüfdienst ist nicht erreichbar',
    fr: 'Le service de vérification Turnstile est indisponible',
    es: 'No se pudo conectar con el servicio de verificación de Turnstile'
  },
  RATE_LIMITED: {
    zh: '请求过于频繁，请稍后再试',
    'zh-TW': '請求過於頻繁，請稍後再試',
    en: 'Too many requests. Please try again in a moment.',
    ja: 'リクエストが多すぎます。しばらくしてから再試行してください',
    ko: '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요',
    de: 'Zu viele Anfragen. Bitte versuchen Sie es gleich erneut.',
    fr: 'Trop de requêtes. Veuillez réessayer dans un instant.',
    es: 'Demasiadas solicitudes. Inténtalo de nuevo en un momento.'
  },
  UNAUTHORIZED: {
    zh: '未登录或会话已过期',
    'zh-TW': '尚未登入或工作階段已過期，請重新登入',
    en: 'Your session has expired. Please sign in again.',
    ja: 'セッションの有効期限が切れました。もう一度ログインしてください',
    ko: '세션이 만료되었습니다. 다시 로그인해 주세요',
    de: 'Ihre Sitzung ist abgelaufen. Bitte melden Sie sich erneut an.',
    fr: 'Votre session a expiré. Veuillez vous reconnecter.',
    es: 'Tu sesión ha caducado. Inicia sesión de nuevo.'
  },
  FORBIDDEN: {
    zh: '权限不足',
    'zh-TW': '權限不足',
    en: 'Permission denied',
    ja: '権限がありません',
    ko: '권한이 없습니다',
    de: 'Zugriff verweigert',
    fr: 'Accès refusé',
    es: 'Permiso denegado'
  },
  MINT_DISABLED: {
    zh: '系统当前已关闭创建副邮箱功能',
    'zh-TW': '系統目前已關閉建立副信箱功能',
    en: 'Alias creation is currently disabled',
    ja: '現在、エイリアスの新規作成は停止されています',
    ko: '현재 새 별칭 생성이 비활성화되어 있습니다',
    de: 'Das Erstellen neuer Aliase ist derzeit deaktiviert',
    fr: 'La création d’alias est actuellement désactivée',
    es: 'La creación de alias está desactivada actualmente'
  },
  ALIAS_MINT_FORBIDDEN: {
    zh: '当前角色组无权创建新副邮箱',
    'zh-TW': '目前角色群組無權建立新副信箱',
    en: 'Your role group cannot create new aliases',
    ja: '現在のロールではエイリアスを作成できません',
    ko: '현재 역할에서는 새 별칭을 만들 수 없습니다',
    de: 'Ihre Rolle darf keine neuen Aliase erstellen',
    fr: 'Votre rôle ne peut pas créer de nouveaux alias',
    es: 'Tu rol no tiene permiso para crear alias'
  },
  ALIAS_LIMIT_REACHED: {
    zh: '已达到当前角色组允许的邮箱数量上限',
    'zh-TW': '已達到目前角色群組允許的信箱數量上限',
    en: 'Mailbox alias limit reached for your role group',
    ja: '現在のロールで作成できるエイリアスの上限に達しています',
    ko: '현재 역할의 최대 별칭 수에 도달했습니다',
    de: 'Das Alias-Limit für Ihre Rolle wurde erreicht',
    fr: 'Limite d’alias atteinte pour votre rôle',
    es: 'Alcanzaste el límite de alias de tu rol'
  },
  ALIAS_EXISTS: {
    zh: '该邮箱地址已存在',
    'zh-TW': '此信箱地址已存在',
    en: 'This alias already exists',
    ja: 'このメールアドレスはすでに存在します',
    ko: '이미 존재하는 이메일 주소입니다',
    de: 'Dieser Alias existiert bereits',
    fr: 'Cet alias existe déjà',
    es: 'Este alias ya existe'
  },
  SEND_DISABLED: {
    zh: '系统当前已暂停全站发信功能',
    'zh-TW': '系統目前已暫停全站寄信功能',
    en: 'Outbound email sending is currently paused',
    ja: '現在、メール送信機能は一時停止されています',
    ko: '현재 전체 메일 발송이 일시 중지되었습니다',
    de: 'Der E-Mail-Versand ist derzeit systemweit pausiert',
    fr: 'L’envoi d’e-mails est actuellement suspendu',
    es: 'El envío de correos está pausado temporalmente en todo el sitio'
  },
  SEND_FORBIDDEN: {
    zh: '当前角色组已禁止发信操作',
    'zh-TW': '目前角色群組已禁止寄信操作',
    en: 'Sending is disabled for your role group',
    ja: '現在のロールではメール送信が禁止されています',
    ko: '현재 역할은 메일 발송이 금지되어 있습니다',
    de: 'Das Senden von E-Mails ist für Ihre Rolle deaktiviert',
    fr: 'L’envoi est interdit pour votre rôle',
    es: 'Tu rol no tiene permiso para enviar correos'
  },
  SEND_INTERNAL_ONLY: {
    zh: '当前角色组仅限站内互发，不可发送至外部邮箱',
    'zh-TW': '目前角色群組僅限寄送至站內信箱，無法傳送至外部信箱',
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
    ja: '宛先の数が送信上限を超えています',
    ko: '받는 사람 수가 발송 한도를 초과했습니다',
    de: 'Die Empfängerzahl überschreitet Ihr Sendekontingent',
    fr: 'Le nombre de destinataires dépasse votre quota d’envoi',
    es: 'El número de destinatarios supera tu cuota de envío'
  },
  MAIL_PROVIDER_MISSING: {
    zh: '尚未配置任何可用发信通道（Brevo / Resend）',
    'zh-TW': '尚未設定任何可用的寄信服務（Brevo / Resend）',
    en: 'No outbound mail provider is configured (Brevo / Resend)',
    ja: '送信プロバイダー（Brevo / Resend）が設定されていません',
    ko: '설정된 메일 발송 공급자(Brevo / Resend)가 없습니다',
    de: 'Kein E-Mail-Versanddienst (Brevo / Resend) konfiguriert',
    fr: 'Aucun fournisseur d’envoi (Brevo / Resend) n’est configuré',
    es: 'No hay ningún proveedor de envío configurado (Brevo / Resend)'
  },
  BREVO_KEY_MISSING: {
    zh: '尚未配置 Brevo API Key',
    'zh-TW': '尚未設定 Brevo API 金鑰',
    en: 'Brevo API key is not configured',
    ja: 'Brevo API キーが設定されていません',
    ko: 'Brevo API 키가 설정되지 않았습니다',
    de: 'Der Brevo-API-Schlüssel ist nicht konfiguriert',
    fr: 'La clé API Brevo n’est pas configurée',
    es: 'La clave API de Brevo no está configurada'
  },
  TOO_MANY_ATTACHMENTS: {
    zh: '单封邮件最多添加 10 个附件',
    'zh-TW': '單封郵件最多可附加 10 個檔案',
    en: 'You can attach up to 10 files per email',
    ja: '1通につき添付ファイルは最大10件までです',
    ko: '메일당 최대 10개의 첨부 파일만 추가할 수 있습니다',
    de: 'Maximal 10 Anhänge pro E-Mail',
    fr: '10 pièces jointes maximum par e-mail',
    es: 'Máximo 10 archivos adjuntos por correo'
  },
  ATTACHMENTS_TOO_LARGE: {
    zh: '附件总大小超过 10 MB 上限',
    'zh-TW': '附件總大小超過 10 MB 上限',
    en: 'Total attachment size exceeds the 10 MB limit',
    ja: '添付ファイルの合計サイズが 10 MB を超えています',
    ko: '첨부 파일 총 크기가 10 MB 한도를 초과했습니다',
    de: 'Die Gesamtgröße der Anhänge überschreitet das Limit von 10 MB',
    fr: 'La taille totale des pièces jointes dépasse la limite de 10 Mo',
    es: 'El tamaño total de los adjuntos supera el límite de 10 MB'
  },
  BODY_TOO_LARGE: {
    zh: '邮件正文超过允许的大小上限',
    'zh-TW': '郵件內文超過允許的大小上限',
    en: 'Email body exceeds the maximum allowed size',
    ja: 'メール本文が許容サイズ上限を超えています',
    ko: '메일 본문이 허용 크기를 초과했습니다',
    de: 'Der E-Mail-Text überschreitet das zulässige Größenlimit',
    fr: 'Le corps du message dépasse la taille maximale autorisée',
    es: 'El cuerpo del correo supera el límite permitido'
  },
  TRANSLATE_UNAVAILABLE: {
    zh: '翻译服务暂时不可用，请稍后重试',
    'zh-TW': '翻譯服務暫時無法使用，請稍後再試',
    en: 'Translation service is temporarily unavailable. Please try again later.',
    ja: '翻訳サービスは一時的に利用できません。しばらくしてからお試しください',
    ko: '번역 서비스를 일시적으로 사용할 수 없습니다. 잠시 후 다시 시도해 주세요',
    de: 'Der Übersetzungsdienst ist vorübergehend nicht verfügbar. Bitte versuchen Sie es später erneut.',
    fr: 'Le service de traduction est temporairement indisponible. Veuillez réessayer plus tard.',
    es: 'El servicio de traducción no está disponible temporalmente. Inténtalo más tarde.'
  },
  TRANSLATE_FORBIDDEN: {
    zh: '当前角色组未开启双语翻译权限',
    'zh-TW': '目前角色群組未開啟雙語翻譯權限',
    en: 'Translation permission is disabled for your role group',
    ja: '現在のロールでは翻訳機能が許可されていません',
    ko: '현재 역할에는 번역 권한이 없습니다',
    de: 'Die Übersetzungsfunktion ist für Ihre Rolle deaktiviert',
    fr: 'La traduction est désactivée pour votre rôle',
    es: 'La traducción está desactivada para tu rol'
  },
  AVATAR_TOO_LARGE: {
    zh: '头像图片过大，请裁剪或压缩后重试（上限 64 KB）',
    'zh-TW': '頭像圖片過大，請裁切或壓縮後再試（上限 64 KB）',
    en: 'Avatar image is too large (max 64 KB). Please resize or compress it.',
    ja: 'アバター画像が大きすぎます（上限 64 KB）',
    ko: '아바타 이미지가 너무 큽니다 (최대 64 KB)',
    de: 'Das Avatar-Bild ist zu groß (max. 64 KB)',
    fr: 'L’image d’avatar est trop volumineuse (64 Ko max)',
    es: 'La imagen de avatar es demasiado grande (máx. 64 KB)'
  },
  INVALID_AVATAR: {
    zh: '头像仅支持上传 JPEG / PNG / WebP 图片',
    'zh-TW': '頭像僅支援上傳 JPEG / PNG / WebP 圖片',
    en: 'Avatar must be a valid JPEG, PNG, or WebP image',
    ja: 'アバターは JPEG / PNG / WebP 形式のみ対応しています',
    ko: '아바타는 JPEG / PNG / WebP 이미지만 지원합니다',
    de: 'Der Avatar muss ein gültiges JPEG-, PNG- oder WebP-Bild sein',
    fr: 'L’avatar doit être une image JPEG, PNG ou WebP valide',
    es: 'El avatar debe ser una imagen JPEG, PNG o WebP válida'
  },
  INVITE_CODE_EMPTY: {
    zh: '邀请码不能为空',
    'zh-TW': '邀請碼不能為空',
    en: 'Invite code cannot be empty',
    ja: '招待コードを入力してください',
    ko: '초대 코드는 비워 둘 수 없습니다',
    de: 'Der Einladungscode darf nicht leer sein',
    fr: 'Le code d’invitation ne peut pas être vide',
    es: 'El código de invitación no puede estar vacío'
  },
  INVITE_CODE_EXISTS: {
    zh: '该邀请码已存在',
    'zh-TW': '此邀請碼已存在',
    en: 'This invite code already exists',
    ja: 'この招待コードはすでに存在します',
    ko: '이미 존재하는 초대 코드입니다',
    de: 'Dieser Einladungscode existiert bereits',
    fr: 'Ce code d’invitation existe déjà',
    es: 'Este código de invitación ya existe'
  },
  DOMAINS_EMPTY: {
    zh: '请至少保留一个可用域名',
    'zh-TW': '請至少保留一個可用網域',
    en: 'At least one active domain is required',
    ja: '少なくとも1つの有効なドメインを残してください',
    ko: '사용 가능한 도메인을 하나 이상 남겨 두세요',
    de: 'Mindestens eine aktive Domain ist erforderlich',
    fr: 'Veuillez conserver au moins un domaine actif',
    es: 'Conserva al menos un dominio activo'
  },
  VALIDATION_ERROR: {
    zh: '请求参数格式有误，请检查输入内容',
    'zh-TW': '輸入格式有誤，請檢查內容後再試',
    en: 'Invalid input. Please check your entries and try again.',
    ja: '入力内容に誤りがあります。内容をご確認ください',
    ko: '입력한 정보가 올바르지 않습니다. 내용을 다시 확인해 주세요',
    de: 'Ungültige Eingaben. Bitte überprüfen Sie Ihre Angaben.',
    fr: 'Paramètres invalides. Veuillez vérifier vos saisies.',
    es: 'Parámetros no válidos. Revisa los campos e inténtalo de nuevo.'
  },
  ADMIN_DEFAULT_FORBIDDEN: { zh: '默认角色组不能设为管理员权限', 'zh-TW': '預設角色群組不能設為管理員權限', en: 'The default role group cannot have admin access', ja: 'デフォルトのロールに管理者権限は付与できません', ko: '기본 역할 그룹에는 관리자 권한을 부여할 수 없습니다', de: 'Die Standardrolle darf keine Admin-Rechte gewähren', fr: 'Le rôle par défaut ne peut pas accorder les droits administrateur', es: 'El rol predeterminado no puede otorgar acceso de administrador' },
  ADMIN_SELF_DELETE_FORBIDDEN: { zh: '不能删除当前登录的管理员账号', 'zh-TW': '無法刪除目前登入的管理員帳號', en: 'You cannot delete the currently signed-in admin account', ja: '現在ログイン中の管理者アカウントは削除できません', ko: '현재 로그인한 관리자 계정은 삭제할 수 없습니다', de: 'Das aktuell angemeldete Admin-Konto kann nicht gelöscht werden', fr: 'Vous ne pouvez pas supprimer le compte administrateur actuellement connecté', es: 'No puedes eliminar la cuenta de administrador activa' },
  ALIAS_CREATE_FAILED: { zh: '创建副邮箱失败，请稍后重试', 'zh-TW': '建立副信箱失敗，請稍後再試', en: 'Failed to create alias. Please try again.', ja: 'エイリアスの作成に失敗しました。もう一度お試しください', ko: '별칭을 생성하지 못했습니다. 다시 시도해 주세요', de: 'Der Alias konnte nicht erstellt werden. Bitte versuchen Sie es erneut.', fr: 'Échec de la création de l’alias. Veuillez réessayer.', es: 'Error al crear el alias. Inténtalo de nuevo.' },
  ALIAS_DELETE_FORBIDDEN: { zh: '当前角色组无权删除副邮箱', 'zh-TW': '目前角色群組無權刪除副信箱', en: 'Your role group cannot delete aliases', ja: '現在のロールではエイリアスを削除できません', ko: '현재 역할에서는 별칭을 삭제할 수 없습니다', de: 'Ihre Rolle darf keine Aliase löschen', fr: 'Votre rôle ne peut pas supprimer d’alias', es: 'Tu rol no puede eliminar alias' },
  ALIAS_EXPIRED: { zh: '该副邮箱已过期', 'zh-TW': '此副信箱已過期', en: 'This alias has expired', ja: 'このエイリアスの有効期限が切れています', ko: '이 별칭은 만료되었습니다', de: 'Dieser Alias ist abgelaufen', fr: 'Cet alias a expiré', es: 'Este alias ha caducado' },
  ALIAS_FORBIDDEN: { zh: '无权操作该副邮箱', 'zh-TW': '無權操作此副信箱', en: 'You do not have permission for this alias', ja: 'このエイリアスを操作する権限がありません', ko: '이 별칭에 대한 권한이 없습니다', de: 'Sie haben keine Berechtigung für diesen Alias', fr: 'Vous n’avez pas l’autorisation d’accéder à cet alias', es: 'No tienes permiso para este alias' },
  ALIAS_NOT_FOUND: { zh: '副邮箱不存在', 'zh-TW': '找不到此副信箱', en: 'Alias not found', ja: 'エイリアスが見つかりません', ko: '별칭을 찾을 수 없습니다', de: 'Alias nicht gefunden', fr: 'Alias introuvable', es: 'Alias no encontrado' },
  ALIAS_QUOTA_EXHAUSTED: { zh: '该副邮箱收信次数已用尽', 'zh-TW': '此副信箱的收信次數已達上限', en: 'This alias has reached its receive limit', ja: 'このエイリアスの受信上限に達しました', ko: '이 별칭의 수신 한도에 도달했습니다', de: 'Das Empfangslimit dieses Alias wurde erreicht', fr: 'Cet alias a atteint sa limite de réception', es: 'Este alias alcanzó su límite de recepción' },
  API_KEY_EXPIRED: { zh: 'API Key 已过期', 'zh-TW': 'API 金鑰已過期', en: 'API key has expired', ja: 'API キーの有効期限が切れています', ko: 'API 키가 만료되었습니다', de: 'Der API-Schlüssel ist abgelaufen', fr: 'La clé API a expiré', es: 'La clave API ha caducado' },
  API_KEY_NOT_FOUND: { zh: 'API Key 不存在', 'zh-TW': '找不到此 API 金鑰', en: 'API key not found', ja: 'API キーが見つかりません', ko: 'API 키를 찾을 수 없습니다', de: 'API-Schlüssel nicht gefunden', fr: 'Clé API introuvable', es: 'Clave API no encontrada' },
  API_KEY_SCOPE_DENIED: { zh: 'API Key 权限范围不足', 'zh-TW': 'API 金鑰權限範圍不足', en: 'API key does not have the required permission scope', ja: 'API キーに必要な権限スコープがありません', ko: 'API 키에 필요한 권한 범위가 없습니다', de: 'Der API-Schlüssel verfügt nicht über die erforderlichen Berechtigungen', fr: 'La clé API ne dispose pas des autorisations requises', es: 'La clave API no tiene los permisos necesarios' },
  ATTACHMENT_BODY_MISSING: { zh: '附件内容缺失或已损坏', 'zh-TW': '附件內容遺失或已損壞', en: 'Attachment content is missing or corrupted', ja: '添付ファイルのデータが見つからないか、破損しています', ko: '첨부 파일 내용이 없거나 손상되었습니다', de: 'Anhangsinhalt fehlt oder ist beschädigt', fr: 'Le contenu de la pièce jointe est manquant ou corrompu', es: 'El contenido del adjunto falta o está dañado' },
  ATTACHMENT_NOT_FOUND: { zh: '附件不存在或无权限访问', 'zh-TW': '找不到此附件或無權限存取', en: 'Attachment not found or access denied', ja: '添付ファイルが見つからないか権限がありません', ko: '첨부 파일을 찾을 수 없거나 권한이 없습니다', de: 'Anhang nicht gefunden oder Zugriff verweigert', fr: 'Pièce jointe introuvable ou accès refusé', es: 'Adjunto no encontrado o acceso denegado' },
  CLEANUP_FILTER_REQUIRED: { zh: '请至少指定一个清理筛选条件', 'zh-TW': '請至少指定一個清理篩選條件', en: 'Specify at least one cleanup filter', ja: '整理条件を1つ以上指定してください', ko: '정리할 조건을 하나 이상 지정해 주세요', de: 'Bitte geben Sie mindestens einen Bereinigungsfilter an', fr: 'Veuillez indiquer au moins un filtre de nettoyage', es: 'Indica al menos un filtro de limpieza' },
  CONFIG_MISSING: { zh: '服务端缺少必要配置', 'zh-TW': '伺服器缺少必要設定', en: 'Required server configuration is missing', ja: 'サーバー側の必須設定が不足しています', ko: '서버 필수 설정이 누락되었습니다', de: 'Erforderliche Serverkonfiguration fehlt', fr: 'Configuration requise du serveur manquante', es: 'Falta configuración del servidor' },
  CSRF_FORBIDDEN: { zh: '跨站请求校验失败，请刷新页面后重试', 'zh-TW': '跨站請求已被封鎖，請重新整理頁面後再試', en: 'Cross-site request blocked. Please refresh the page and try again.', ja: 'クロスサイトリクエストがブロックされました。ページを再読み込みしてください', ko: '교차 출처 요청이 차단되었습니다. 페이지를 새로 고친 후 다시 시도해 주세요', de: 'Cross-Site-Anfrage blockiert. Bitte laden Sie die Seite neu und versuchen Sie es erneut.', fr: 'Requête cross-site bloquée. Veuillez actualiser la page et réessayer.', es: 'Solicitud de origen cruzado bloqueada. Recarga la página e inténtalo de nuevo.' },
  DRAFT_NOT_FOUND: { zh: '草稿不存在或已被删除', 'zh-TW': '找不到此草稿或已被刪除', en: 'Draft not found', ja: '下書きが見つかりません', ko: '임시 저장 메일을 찾을 수 없습니다', de: 'Entwurf nicht gefunden', fr: 'Brouillon introuvable', es: 'Borrador no encontrado' },
  EMAIL_NOT_FOUND: { zh: '邮件不存在', 'zh-TW': '找不到此郵件', en: 'Email not found', ja: 'メールが見つかりません', ko: '메일을 찾을 수 없습니다', de: 'E-Mail nicht gefunden', fr: 'E-mail introuvable', es: 'Correo no encontrado' },
  INDIVIDUAL_WITH_CC_BCC: { zh: '逐一单发模式不支持抄送或密送', 'zh-TW': '逐一單發模式不支援副本或密件副本', en: 'Individual send mode does not support CC or BCC', ja: '個別送信モードでは CC / BCC は利用できません', ko: '개별 발송 모드에서는 참조(CC)나 숨은참조(BCC)를 지원하지 않습니다', de: 'Der Einzelversand unterstützt kein CC oder BCC', fr: 'L’envoi individuel ne prend pas en charge Cc ni Cci', es: 'El envío individual no admite CC ni CCO' },
  INGEST_FAILED: { zh: '邮件入库失败', 'zh-TW': '儲存收到的郵件失敗', en: 'Failed to save incoming email', ja: '受信メールの保存に失敗しました', ko: '수신 메일 저장에 실패했습니다', de: 'Eingehende E-Mail konnte nicht gespeichert werden', fr: 'Échec de l’enregistrement du message entrant', es: 'No se pudo guardar el correo entrante' },
  INVALID_API_KEY: { zh: 'API Key 无效或已吊销', 'zh-TW': 'API 金鑰無效或已撤銷', en: 'Invalid or revoked API key', ja: 'API キーが無効か失効しています', ko: 'API 키가 유효하지 않거나 폐기되었습니다', de: 'Ungültiger oder widerrufener API-Schlüssel', fr: 'Clé API invalide ou révoquée', es: 'Clave API no válida o revocada' },
  INVALID_ATTACHMENT: { zh: '附件格式无效', 'zh-TW': '附件格式無效', en: 'Invalid attachment format', ja: '添付ファイルの形式が正しくありません', ko: '첨부 파일 형식이 올바르지 않습니다', de: 'Ungültiges Anhangsformat', fr: 'Format de pièce jointe invalide', es: 'Formato de adjunto no válido' },
  INVALID_DATE: { zh: '日期格式无效', 'zh-TW': '日期格式無效', en: 'Invalid date format', ja: '日付の形式が正しくありません', ko: '날짜 형식이 올바르지 않습니다', de: 'Ungültiges Datumsformat', fr: 'Format de date invalide', es: 'Formato de fecha no válido' },
  INVALID_FOLDER: { zh: '文件夹参数无效', 'zh-TW': '資料夾參數無效', en: 'Invalid folder', ja: '指定されたフォルダーは無効です', ko: '유효하지 않은 폴더입니다', de: 'Ungültiger Ordner', fr: 'Paramètre de dossier invalide', es: 'Parámetro de carpeta no válido' },
  INTERNAL_ERROR: { zh: '服务器内部错误，请稍后重试', 'zh-TW': '伺服器內部錯誤，請稍後再試', en: 'Internal server error. Please try again later.', ja: 'サーバー内部エラーが発生しました。しばらくしてからお試しください', ko: '서버 내부 오류가 발생했습니다. 잠시 후 다시 시도해 주세요', de: 'Interner Serverfehler. Bitte versuchen Sie es später erneut.', fr: 'Erreur interne du serveur. Veuillez réessayer plus tard.', es: 'Error interno del servidor. Inténtalo de nuevo más tarde.' },
  INVALID_ID: { zh: 'ID 参数无效', 'zh-TW': 'ID 參數無效', en: 'Invalid ID', ja: 'ID の形式が正しくありません', ko: '유효하지 않은 ID입니다', de: 'Ungültige ID', fr: 'Identifiant invalide', es: 'ID no válido' },
  INVALID_PUBLIC_TOKEN: { zh: '开放 API Token 无效或已过期', 'zh-TW': '開放 API Token 無效或已過期', en: 'Invalid or expired Open API token', ja: 'Open API トークンが無効か、有効期限が切れています', ko: 'Open API 토큰이 유효하지 않거나 만료되었습니다', de: 'Ungültiges oder abgelaufenes Open-API-Token', fr: 'Jeton Open API invalide ou expiré', es: 'Token de Open API no válido o caducado' },
  INVALID_WEBHOOK_PAYLOAD: { zh: 'Webhook 请求体格式无效', 'zh-TW': 'Webhook 請求內容格式無效', en: 'Invalid webhook payload', ja: 'Webhook のデータ形式が正しくありません', ko: 'Webhook 요청 데이터 형식이 올바르지 않습니다', de: 'Ungültige Webhook-Nutzlast', fr: 'Charge utile webhook invalide', es: 'Carga útil del webhook no válida' },
  INVALID_WEBHOOK_URL: { zh: 'Webhook 地址必须是安全的外部 HTTPS URL', 'zh-TW': 'Webhook 連結必須是安全的外部 HTTPS URL', en: 'Webhook URL must be a safe external HTTPS URL', ja: 'Webhook URL は安全な外部 HTTPS URL である必要があります', ko: 'Webhook URL은 안전한 외부 HTTPS 주소여야 합니다', de: 'Die Webhook-URL muss eine sichere externe HTTPS-URL sein', fr: 'L’URL du webhook doit être une URL HTTPS externe sécurisée', es: 'La URL del webhook debe ser una URL HTTPS externa segura' },
  MAIL_SEND_FAILED: { zh: '邮件发送失败，请检查发信通道配置', 'zh-TW': '郵件寄送失敗，請檢查寄信服務設定', en: 'Failed to send email. Please check your mail provider settings.', ja: 'メールの送信に失敗しました。送信プロバイダーの設定をご確認ください', ko: '메일 발송에 실패했습니다. 발송 공급자 설정을 확인해 주세요', de: 'Versand fehlgeschlagen. Bitte überprüfen Sie Ihren E-Mail-Anbieter.', fr: 'Échec de l’envoi de l’e-mail. Veuillez vérifier votre fournisseur d’envoi.', es: 'Error al enviar el correo. Revisa la configuración del proveedor.' },
  MISSING_PUBLIC_TOKEN: { zh: '缺少开放 API Token', 'zh-TW': '缺少開放 API Token', en: 'Missing Open API token', ja: 'Open API トークンが指定されていません', ko: 'Open API 토큰이 없습니다', de: 'Open-API-Token fehlt', fr: 'Jeton Open API manquant', es: 'Falta el token de Open API' },
  NOT_FOUND: { zh: '请求的资源不存在', 'zh-TW': '找不到請求的資源', en: 'Resource not found', ja: '指定されたリソースが見つかりません', ko: '요청한 리소스를 찾을 수 없습니다', de: 'Ressource nicht gefunden', fr: 'Ressource introuvable', es: 'Recurso no encontrado' },
  PAYLOAD_TOO_LARGE: { zh: '请求体过大', 'zh-TW': '請求內容過大', en: 'Request payload is too large', ja: 'リクエストサイズが大きすぎます', ko: '요청 크기가 너무 큽니다', de: 'Die Anfrage ist zu groß', fr: 'La requête est trop volumineuse', es: 'La solicitud es demasiado grande' },
  PERMISSION_DENIED: { zh: '权限不足', 'zh-TW': '權限不足', en: 'Permission denied', ja: '権限がありません', ko: '권한이 없습니다', de: 'Zugriff verweigert', fr: 'Accès refusé', es: 'Permiso denegado' },
  PRIMARY_ALIAS_PROTECTED: { zh: '主邮箱受保护，无法删除', 'zh-TW': '主信箱受保護，無法刪除', en: 'Primary mailbox address cannot be deleted', ja: 'メインのメールアドレスは削除できません', ko: '기본 메일 주소는 삭제할 수 없습니다', de: 'Die primäre E-Mail-Adresse kann nicht gelöscht werden', fr: 'L’adresse principale ne peut pas être supprimée', es: 'No se puede eliminar la dirección principal' },
  RECIPIENTS_EMPTY: { zh: '请至少填写一个收件人', 'zh-TW': '請至少填寫一位收件人', en: 'Add at least one recipient', ja: '宛先を1件以上入力してください', ko: '받는 사람을 한 명 이상 입력해 주세요', de: 'Bitte geben Sie mindestens einen Empfänger an', fr: 'Veuillez ajouter au moins un destinataire', es: 'Añade al menos un destinatario' },
  REGISTER_FAILED: { zh: '注册失败，请稍后重试', 'zh-TW': '註冊失敗，請稍後再試', en: 'Registration failed. Please try again.', ja: '登録に失敗しました。もう一度お試しください', ko: '회원가입에 실패했습니다. 다시 시도해 주세요', de: 'Die Registrierung ist fehlgeschlagen. Bitte versuchen Sie es erneut.', fr: 'Échec de l’inscription. Veuillez réessayer.', es: 'Error al registrarse. Inténtalo de nuevo.' },
  RESEND_KEY_MISSING: { zh: '尚未配置 Resend API Key', 'zh-TW': '尚未設定 Resend API 金鑰', en: 'Resend API key is not configured', ja: 'Resend API キーが設定されていません', ko: 'Resend API 키가 설정되지 않았습니다', de: 'Der Resend-API-Schlüssel ist nicht konfiguriert', fr: 'La clé API Resend n’est pas configurée', es: 'La clave API de Resend no está configurada' },
  RESEND_SEND_UNCERTAIN: { zh: 'Resend 响应超时，投递状态待确认，请确认后再重试', 'zh-TW': 'Resend 回應逾時，投遞狀態待確認，請確認後再決定是否重寄', en: 'Resend timed out; delivery status is uncertain. Please check before retrying.', ja: 'Resend がタイムアウトしたため、送信状況を確認できません。再送信の前に状況をご確認ください', ko: 'Resend 응답 시간이 초과되어 발송 상태를 확인할 수 없습니다. 다시 보내기 전에 상태를 확인해 주세요', de: 'Zeitüberschreitung bei Resend; der Zustellstatus ist unklar. Bitte prüfen Sie ihn vor einem erneuten Versuch.', fr: 'Délai dépassé chez Resend ; statut d’envoi incertain. Veuillez vérifier avant de réessayer.', es: 'Resend agotó el tiempo de espera; el estado de entrega es incierto. Verifícalo antes de reintentar.' },
  ROLE_CREATE_FAILED: { zh: '创建角色组失败', 'zh-TW': '建立角色群組失敗', en: 'Failed to create role group', ja: 'ロールの作成に失敗しました', ko: '역할 그룹을 생성하지 못했습니다', de: 'Die Rolle konnte nicht erstellt werden', fr: 'Échec de la création du rôle', es: 'Error al crear el rol' },
  ROLE_EXISTS: { zh: '该角色组名称已存在', 'zh-TW': '此角色群組名稱已存在', en: 'Role group name already exists', ja: 'このロール名はすでに存在します', ko: '이미 존재하는 역할 이름입니다', de: 'Dieser Rollenname existiert bereits', fr: 'Ce nom de rôle existe déjà', es: 'Este nombre de rol ya existe' },
  ROLE_NAME_EMPTY: { zh: '角色组名称不能为空', 'zh-TW': '角色群組名稱不能為空', en: 'Role group name cannot be empty', ja: 'ロール名を入力してください', ko: '역할 이름을 입력해 주세요', de: 'Der Rollenname darf nicht leer sein', fr: 'Le nom du rôle ne peut pas être vide', es: 'El nombre del rol no puede estar vacío' },
  ROLE_NOT_FOUND: { zh: '角色组不存在', 'zh-TW': '找不到此角色群組', en: 'Role group not found', ja: 'ロールが見つかりません', ko: '역할 그룹을 찾을 수 없습니다', de: 'Rolle nicht gefunden', fr: 'Rôle introuvable', es: 'Rol no encontrado' },
  ROLE_PROTECTED: { zh: '系统内置角色组受保护，无法删除', 'zh-TW': '系統內建角色群組受保護，無法刪除', en: 'System role groups are protected and cannot be deleted', ja: 'システム標準のロールは削除できません', ko: '시스템 기본 역할은 삭제할 수 없습니다', de: 'Systemrollen sind geschützt und können nicht gelöscht werden', fr: 'Les rôles système sont protégés et ne peuvent pas être supprimés', es: 'Los roles del sistema están protegidos y no se pueden eliminar' },
  RULE_VALUE_EMPTY: { zh: '规则匹配内容不能为空', 'zh-TW': '規則比對值不能為空', en: 'Rule match value cannot be empty', ja: 'ルールの条件値を入力してください', ko: '규칙에 적용할 값을 입력해 주세요', de: 'Der Regelwert darf nicht leer sein', fr: 'La valeur de la règle ne peut pas être vide', es: 'El valor de la regla no puede estar vacío' },
  SELF_DELETE_FORBIDDEN: { zh: '管理员账号无法自行注销', 'zh-TW': '管理員帳號無法刪除自己', en: 'Admin accounts cannot delete themselves', ja: '管理者アカウント自身を削除することはできません', ko: '관리자 계정은 스스로 삭제할 수 없습니다', de: 'Admin-Konten können sich nicht selbst löschen', fr: 'Un compte administrateur ne peut pas se supprimer lui-même', es: 'Una cuenta de administrador no puede eliminarse a sí misma' },
  SELF_DEMOTE_FORBIDDEN: { zh: '不能降低当前管理员权限', 'zh-TW': '無法降低目前的管理員權限', en: 'You cannot demote your own admin role', ja: 'ご自身の管理者権限を下げることはできません', ko: '본인의 관리자 권한은 낮출 수 없습니다', de: 'Sie können Ihre eigenen Admin-Rechte nicht herabstufen', fr: 'Vous ne pouvez pas rétrograder votre propre rôle administrateur', es: 'No puedes degradar tu propio rol de administrador' },
  SELF_DISABLE_FORBIDDEN: { zh: '不能停用当前登录账号', 'zh-TW': '無法停用目前登入的帳號', en: 'You cannot disable your currently signed-in account', ja: '現在ログイン中のアカウントは無効にできません', ko: '현재 로그인한 계정은 비활성화할 수 없습니다', de: 'Sie können Ihr aktuell angemeldetes Konto nicht deaktivieren', fr: 'Vous ne pouvez pas désactiver votre propre compte', es: 'No puedes desactivar tu propia cuenta' },
  SINGLE_ADMIN_ONLY: { zh: '系统仅允许保留唯一超级管理员', 'zh-TW': '系統僅允許保留一位超級管理員', en: 'Only one super admin account is allowed', ja: 'スーパー管理者は1名のみ許可されています', ko: '최고 관리자는 1명만 허용됩니다', de: 'Es ist nur ein Super-Admin-Konto zulässig', fr: 'Un seul super administrateur est autorisé', es: 'Solo se permite una cuenta de superadministrador' },
  TEMPLATE_INVALID: { zh: '回复模板内容无效', 'zh-TW': '回覆範本內容無效', en: 'Invalid reply template', ja: '返信テンプレートの形式が正しくありません', ko: '답장 템플릿이 올바르지 않습니다', de: 'Ungültige Antwortvorlage', fr: 'Modèle de réponse invalide', es: 'Plantilla de respuesta no válida' },
  TOO_MANY_RECIPIENTS: { zh: '收件人数超过单次上限', 'zh-TW': '收件人數超過單次上限', en: 'Too many recipients in a single email', ja: '1通の宛先数が上限を超えています', ko: '한 메일의 받는 사람 수가 한도를 초과했습니다', de: 'Zu viele Empfänger in einer einzelnen E-Mail', fr: 'Trop de destinataires dans un seul e-mail', es: 'Demasiados destinatarios en un solo correo' },
  TOTP_DECRYPT_FAILED: { zh: '两步验证密钥解密失败，请检查 SETTINGS_KEK 配置', 'zh-TW': '兩步驟驗證金鑰解密失敗，請檢查 SETTINGS_KEK 設定', en: 'Failed to decrypt 2FA secret. Check SETTINGS_KEK configuration.', ja: '2段階認証キーの復号に失敗しました。SETTINGS_KEK の設定をご確認ください', ko: '2FA 비밀 키 복호화에 실패했습니다. SETTINGS_KEK 설정을 확인해 주세요', de: 'Der 2FA-Schlüssel konnte nicht entschlüsselt werden. Bitte überprüfen Sie SETTINGS_KEK.', fr: 'Échec du déchiffrement de la clé 2FA. Veuillez vérifier SETTINGS_KEK.', es: 'Error al descifrar la clave 2FA. Revisa SETTINGS_KEK.' },
  USER_NOT_FOUND: { zh: '用户不存在', 'zh-TW': '找不到此使用者', en: 'User not found', ja: 'ユーザーが見つかりません', ko: '사용자를 찾을 수 없습니다', de: 'Benutzer nicht gefunden', fr: 'Utilisateur introuvable', es: 'Usuario no encontrado' },
  USER_SELF_DELETE_FORBIDDEN: { zh: '不能在列表中删除当前登录账号', 'zh-TW': '無法在清單中刪除目前登入的帳號', en: 'You cannot delete your currently signed-in account', ja: '現在ログイン中のアカウントは削除できません', ko: '현재 로그인한 계정은 삭제할 수 없습니다', de: 'Sie können Ihr aktuell angemeldetes Konto nicht löschen', fr: 'Vous ne pouvez pas supprimer le compte actuellement connecté', es: 'No puedes eliminar tu cuenta actualmente conectada' },
  WEBHOOK_UNAUTHORIZED: { zh: 'Webhook 签名验证失败', 'zh-TW': 'Webhook 簽章驗證失敗', en: 'Webhook signature verification failed', ja: 'Webhook の署名検証に失敗しました', ko: 'Webhook 서명 검증에 실패했습니다', de: 'Webhook-Signaturprüfung fehlgeschlagen', fr: 'Échec de la vérification de la signature du webhook', es: 'Falló la verificación de la firma del webhook' }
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
