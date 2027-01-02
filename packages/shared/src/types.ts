export type UserRole = 'admin' | 'member';

export type AliasStatus = 'active' | 'muted';

export type MailboxFolder =
  | 'unified'
  | 'otp'
  | 'unread'
  | 'starred'
  | 'sent'
  | 'drafts'
  | 'spam'
  | 'trash'
  | 'all';

export type WorkspaceSection =
  | 'mail'
  | 'settings-personal'
  | 'manage-analysis'
  | 'manage-users'
  | 'manage-all-emails'
  | 'manage-permissions'
  | 'manage-regkey'
  | 'manage-system';

export type PermissionKey =
  | 'alias:mint'
  | 'alias:delete'
  | 'email:send'
  | 'email:trash_restore'
  | 'email:permanent_delete'
  | 'email:translate'
  | 'user:delete'
  | 'admin:console';

export type SendQuotaMode = 'unlimited' | 'count' | 'day' | 'internal' | 'ban';

export interface RoleGroup {
  id: number;
  name: string;
  description: string;
  isDefault: boolean;
  isSystem: boolean;
  permissions: PermissionKey[];
  maxAliases: number;
  sendMode: SendQuotaMode;
  sendLimit: number;
  availDomains: string[];
  banPatterns: string[];
  sortOrder: number;
  createdAt: string;
}

export type EmailDirection = 'inbound' | 'outbound';

export type EmailStatus =
  | 'received'
  | 'draft'
  | 'queued'
  | 'sent'
  | 'delivered'
  | 'opened'
  | 'bounced'
  | 'deferred'
  | 'complained'
  | 'failed';

export interface UserSummary {
  id: number;
  email: string;
  name: string;
  avatarUrl?: string;
  signature?: string;
  recoveryEmail?: string;
  totpEnabled?: boolean;
  role: UserRole;
  roleId?: number | null;
  roleGroupName?: string;
  effectiveRole?: RoleGroup;
  status: 'active' | 'disabled';
  createdAt: string;
}

export interface AliasItem {
  id: number;
  userId: number;
  address: string;
  localPart: string;
  domain: string;
  label: string;
  tag?: string;
  color?: string;
  status: AliasStatus;
  isPrimary: boolean;
  pinnedOrder: number;
  unreadCount: number;
  lastReceivedAt: string | null;
  expiresAt?: string | null;
  maxReceives?: number | null;
  receiveCount?: number;
  createdAt: string;
}

export type MailRuleAction = 'mark_read' | 'star' | 'trash' | 'spam';

export interface MailRuleItem {
  id: number;
  userId: number;
  name: string;
  matchField: 'from' | 'subject' | 'alias';
  matchValue: string;
  action: MailRuleAction;
  enabled: boolean;
  createdAt: string;
}

export interface ReplyTemplateItem {
  id: number;
  userId: number;
  title: string;
  content: string;
  createdAt: string;
}

export interface AuditLogItem {
  id: number;
  actorUserId: number;
  actorEmail: string;
  action: string;
  target: string;
  detail?: string;
  ip: string;
  ipLocation?: string;
  userAgent?: string;
  createdAt: string;
}

export interface EmailRecipient {
  name?: string;
  address: string;
}

export interface EmailEventItem {
  id: number;
  emailId: number;
  eventType: string;
  detail: string;
  occurredAt: string;
}

export interface AttachmentMeta {
  id?: string;
  filename: string;
  mimeType: string;
  size: number;
  contentId?: string;
  storageKey?: string | null;
  downloadable?: boolean;
}

export interface EmailTranslationPair {
  source: string;
  target: string;
}

export interface EmailTranslation {
  sourceLang: string;
  targetLang: string;
  subjectTranslated: string;
  pairs: EmailTranslationPair[];
  provider: string;
  translatedAt: string;
}

export interface EmailRecord {
  id: number;
  userId: number;
  ownerEmail?: string | null;
  ownerName?: string | null;
  ownerRole?: UserRole | null;
  aliasId: number;
  aliasAddress: string;
  aliasIsPrimary?: boolean | null;
  threadKey: string;
  direction: EmailDirection;
  fromName: string;
  fromAddress: string;
  fromAvatarUrl?: string | null;
  toList: EmailRecipient[];
  ccList: EmailRecipient[];
  bccList: EmailRecipient[];
  subject: string;
  snippet: string;
  textBody: string;
  htmlBody: string;
  otpCode: string | null;
  isRead: boolean;
  isStarred: boolean;
  isDraft: boolean;
  isSpam?: boolean;
  spamReason?: string | null;
  status: EmailStatus;
  brevoMessageId: string | null;
  providerDetail: string | null;
  externalMessageId?: string | null;
  inReplyTo?: string | null;
  referencesHeader?: string | null;
  attachments: AttachmentMeta[];
  events?: EmailEventItem[];
  translation?: EmailTranslation | null;
  deletedAt: string | null;
  createdAt: string;
}

export type VerifyPolicyMode = 'open' | 'close' | 'rule';
export type TranslateProviderMode = 'auto' | 'openai' | 'deepl' | 'workers_ai' | 'free';

export interface SystemConfigPublic {
  siteName: string;
  allowRegister: boolean;
  requireInviteCode: boolean;
  allowMintAlias: boolean;
  minEmailPrefix: number;
  reservedPrefixes: string[];
  globalBanSenders: string[];
  receiveEnabled: boolean;
  sendEnabled: boolean;
  otpAutoExtract: boolean;
  workersAiOtpEnabled?: boolean;
  autoTranslate: boolean;
  translateProvider?: TranslateProviderMode;
  translateOpenaiBaseUrl?: string;
  translateOpenaiModel?: string;
  hasTranslateOpenaiKey?: boolean;
  hasTranslateDeeplKey?: boolean;
  defaultTheme: 'light' | 'dark';
  defaultLang?: 'zh' | 'zh-TW' | 'en' | 'ja' | 'ko' | 'de' | 'fr' | 'es';
  noticeEnabled: boolean;
  noticeSpeed?: number;
  noticeTitle: string;
  noticeContent: string;
  domains: string[];
  hasBrevoApiKey: boolean;
  brevoKeysMasked: string[];
  brevoKeyCount: number;
  hasResendApiKey?: boolean;
  resendKeyMasked?: string;
  webhookPath: string;
  trashRetentionDays: number;
  auditLogRetentionDays?: number;
  allowCatchAll: boolean;
  internalDirectSend: boolean;
  registerVerify: VerifyPolicyMode;
  loginVerify: VerifyPolicyMode;
  addVerify: VerifyPolicyMode;
  registerVerifyCount: number;
  loginVerifyCount: number;
  addVerifyCount: number;
  regVerifyOpen?: boolean;
  loginVerifyOpen?: boolean;
  addVerifyOpen?: boolean;
  turnstileSiteKey: string;
  hasTurnstileSecret: boolean;
  tgBotEnabled: boolean;
  tgChatId: string;
  hasTgBotToken: boolean;
  forwardEnabled: boolean;
  forwardEmails: string[];
  forwardRuleMode: 'all' | 'rule';
  forwardRuleEmails: string[];
  customWebhookEnabled: boolean;
  customWebhookUrl: string;
  hasCustomWebhookSecret: boolean;
  hasR2Storage: boolean;
}

export interface BrevoKeyDiagnostic {
  maskedKey: string;
  valid: boolean;
  accountEmail?: string;
  companyName?: string;
  planType?: string;
  creditsRemaining?: number | null;
  error?: string;
}

export interface InviteCodeItem {
  id: number;
  code: string;
  roleId?: number | null;
  roleName?: string | null;
  maxUses: number;
  usedCount: number;
  expiresAt: string | null;
  createdAt: string;
}

export interface InviteUsageItem {
  id: number;
  inviteId: number;
  userId: number;
  userEmail: string;
  usedAt: string;
}

export interface AdminUserItem extends UserSummary {
  aliasCount: number;
  inboundCount: number;
  outboundCount: number;
  sentResetAt?: string | null;
}

export interface AdminDirectoryAlias {
  id: number;
  address: string;
  label: string;
  isPrimary: boolean;
  status: AliasStatus;
  inboundCount: number;
  outboundCount: number;
  totalCount: number;
}

export interface AdminDirectoryUser {
  id: number;
  email: string;
  name: string;
  avatarUrl?: string;
  role: UserRole;
  roleGroupName: string;
  inboundCount: number;
  outboundCount: number;
  totalCount: number;
  aliases: AdminDirectoryAlias[];
}

export interface AdminAnalyticsSummary {
  totalUsers: number;
  activeUsers: number;
  disabledUsers: number;
  totalAliases: number;
  totalEmails: number;
  inboundEmails: number;
  inboundTrash: number;
  outboundEmails: number;
  outboundTrash: number;
  otpEmails: number;
  trashEmails: number;
  dailyTrend?: Array<{ date: string; inbound: number; outbound: number }>;
  topSenders?: Array<{ sender: string; count: number }>;
}
