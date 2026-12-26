export type UserRole = 'USER' | 'ADMIN' | 'EMAIL_APPROVER' | 'SUPER_ADMIN';

export type AccountApprovalStatus = 'APPROVED' | 'PENDING_APPROVAL' | 'REJECTED';

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  requestedRole?: UserRole;
  registrationReason?: string;
  department: string;
  authProvider: 'GOOGLE_WORKSPACE' | 'EMAIL_PASSWORD';
  mfaEnabled: boolean;
  active?: boolean;
  approvalStatus?: AccountApprovalStatus;
  createdAt?: string;
}

export type PRStatus =
  | 'RECEIVED'
  | 'SCREENING'
  | 'NEED_INFORMATION'
  | 'PENDING_REVIEW'
  | 'REVISION_REQUIRED'
  | 'PR_APPROVED'
  | 'PR_REJECTED';

export type EmailStatus =
  | 'NOT_CREATED'
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'QUEUED'
  | 'SENDING'
  | 'SENT'
  | 'SEND_FAILED'
  | 'CANCELLED';

export type FindingSeverity = 'CRITICAL' | 'WARNING' | 'INFO';
export type SourceChannel = 'WEB_FORM' | 'SHARED_GMAIL';

export interface PRItem {
  id: string;
  sku: string;
  productName: string;
  quantity: number;
  unit: string;
  estimatedPrice: number | null;
  currency: 'THB' | 'USD' | 'EUR' | 'JPY';
  verificationStatus: 'UNVERIFIED_REQUESTER_INPUT' | 'VERIFIED_BY_ADMIN';
}

export interface PRAttachment {
  id: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
  sha256: string;
  scanStatus: 'CLEAN' | 'PENDING';
  excerpt?: string;
}

export interface ScreeningFinding {
  id: string;
  field: string;
  severity: FindingSeverity;
  message: string;
  evidence: string;
  source: 'RULE_ENGINE' | 'AI_SCREENING';
}

export interface ScreeningResult {
  id: string;
  engine: 'DETERMINISTIC_RULES' | 'AI_SCREENING';
  model?: string;
  promptVersion?: string;
  passed: boolean;
  summary: string;
  screenedAt: string;
  uncertainItems?: string[];
  suggestedQuestions?: string[];
  findings: ScreeningFinding[];
}

export interface ApprovalRecord {
  id: string;
  entityType: 'PR' | 'EMAIL_DRAFT';
  entityId: string;
  prNo: string;
  decision: 'APPROVED' | 'REJECTED' | 'INFO_REQUESTED' | 'REVISION_REQUIRED';
  approverId: string;
  approverName: string;
  approverRole: UserRole;
  approvedVersion?: number;
  contentHash?: string;
  comments: string;
  timestamp: string;
}

export interface EmailEvent {
  id: string;
  draftId: string;
  eventType:
    | 'DRAFT_CREATED'
    | 'DRAFT_REVISED'
    | 'SUBMITTED_FOR_APPROVAL'
    | 'APPROVED'
    | 'QUEUED'
    | 'GATE_BLOCKED'
    | 'SENT'
    | 'SEND_FAILED'
    | 'CANCELLED';
  providerId?: string;
  detail: string;
  timestamp: string;
}

export interface EmailDraft {
  id: string;
  prRequestId: string;
  prNo: string;
  version: number;
  to: string;
  cc: string;
  subject: string;
  body: string;
  contentHash: string;
  status: EmailStatus;
  approvedVersion: number | null;
  approvedContentHash: string | null;
  approvedById: string | null;
  approvedByName: string | null;
  approvedAt: string | null;
  idempotencyKey: string;
  gmailMessageId: string | null;
  sentAt: string | null;
  lastError: string | null;
  updatedAt: string;
  events: EmailEvent[];
}

export interface PRRequest {
  id: string;
  requestNo: string;
  requesterId: string;
  requesterName: string;
  requesterEmail: string;
  department: string;
  costCenter: string;
  channel: SourceChannel;
  requestType: 'STANDARD_PURCHASE' | 'URGENT_PRODUCTION' | 'MAINTENANCE_SPARE' | 'IT_EQUIPMENT';
  supplier: string;
  supplierEmail: string;
  requiredDate: string;
  notes: string;
  status: PRStatus;
  adminOwnerName: string;
  createdAt: string;
  updatedAt: string;
  sourceMessageId?: string;
  sourceThreadId?: string;
  rawEmailText?: string;
  infoRequestNote?: string;
  items: PRItem[];
  attachments: PRAttachment[];
  screeningResults: ScreeningResult[];
}

export type AuditAction =
  | 'PR_CREATED'
  | 'PR_UPDATED'
  | 'PR_SUBMITTED'
  | 'SCREENING_STARTED'
  | 'SCREENING_COMPLETED'
  | 'INFO_REQUESTED'
  | 'USER_RESPONDED'
  | 'PR_APPROVED'
  | 'PR_REJECTED'
  | 'EMAIL_DRAFT_CREATED'
  | 'EMAIL_DRAFT_REVISED'
  | 'EMAIL_APPROVED'
  | 'EMAIL_SEND_QUEUED'
  | 'EMAIL_SENT'
  | 'EMAIL_SEND_FAILED'
  | 'EMAIL_GATE_BLOCKED'
  | 'SHEETS_SYNC_SUCCEEDED'
  | 'SHEETS_SYNC_FAILED'
  | 'DUPLICATE_GMAIL_BLOCKED'
  | 'POLICY_UPDATED'
  | 'USER_LOGIN'
  | 'USER_LOGOUT'
  | 'ROLE_CHANGED';

export interface AuditLogEntry {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole | 'SYSTEM_WORKER';
  action: AuditAction;
  entityType: 'PR' | 'EMAIL_DRAFT' | 'SHEETS_SYNC' | 'GMAIL_INTAKE' | 'POLICY' | 'USER_ACCOUNT';
  entityId: string;
  metadata: string;
  createdAt: string;
}

export interface OutboxEvent {
  id: string;
  eventType: string;
  recordId: string;
  status: 'PENDING' | 'SYNCED' | 'FAILED';
  attempts: number;
  createdAt: string;
  lastError?: string;
}

export interface SyncLogEntry {
  id: string;
  integration: 'GOOGLE_SHEETS' | 'GMAIL_SHARED_INBOX';
  recordId: string;
  syncTime: string;
  result: 'SUCCESS' | 'FAILED';
  attempts: number;
  errorMessage: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  model?: string;
}

export interface EmailGateCheck {
  label: string;
  passed: boolean;
  detail: string;
}

export interface AppSettings {
  enforceSegregationOfDuties: boolean;
  requireQuotationAboveThb: number;
}
