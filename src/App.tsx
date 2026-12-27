import React, { Suspense, lazy, useEffect, useState } from 'react';
import {
  FileSpreadsheet,
  FileText,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  Plus,
  RotateCcw,
  Shield,
  Users,
  X,
} from 'lucide-react';
import {
  AppSettings,
  ApprovalRecord,
  AuditAction,
  AuditLogEntry,
  EmailDraft,
  EmailGateCheck,
  OutboxEvent,
  PRItem,
  PRRequest,
  ScreeningFinding,
  ScreeningResult,
  SyncLogEntry,
  UserProfile,
} from './types/procurement';
import {
  buildDefaultEmailBody,
  computeCanonicalEmailHash,
  computeTextSha256,
  evaluateEmailSendGate,
  runDeterministicScreening,
} from './lib/workflowEngine';
import { apiUrl } from './lib/api';
import { SimulatedGmailMessage, createInitialSeedState } from './data/seedData';
import { LoginView } from './components/LoginView';

const DashboardView = lazy(() =>
  import('./components/DashboardView').then((m) => ({ default: m.DashboardView })),
);
const PRPortalView = lazy(() =>
  import('./components/PRPortalView').then((m) => ({ default: m.PRPortalView })),
);
const EmailApprovalView = lazy(() =>
  import('./components/EmailApprovalView').then((m) => ({ default: m.EmailApprovalView })),
);
const ProcurementChatView = lazy(() =>
  import('./components/ProcurementChatView').then((m) => ({ default: m.ProcurementChatView })),
);
const SheetsReportingView = lazy(() =>
  import('./components/SheetsReportingView').then((m) => ({ default: m.SheetsReportingView })),
);
const AuditLogView = lazy(() =>
  import('./components/AuditLogView').then((m) => ({ default: m.AuditLogView })),
);
const UserManagementView = lazy(() =>
  import('./components/UserManagementView').then((m) => ({ default: m.UserManagementView })),
);

type NavTab = 'dashboard' | 'prs' | 'emails' | 'chat' | 'sheets' | 'audit' | 'users';

const STORAGE_KEY = 'procuregate_prototype_state_v1';

interface PersistedState {
  prs: PRRequest[];
  drafts: EmailDraft[];
  approvals: ApprovalRecord[];
  auditLogs: AuditLogEntry[];
  outbox: OutboxEvent[];
  syncLogs: SyncLogEntry[];
  nextPrSequence: number;
  settings: AppSettings;
}

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PersistedState;
      if (Array.isArray(parsed.prs) && Array.isArray(parsed.drafts)) {
        return parsed;
      }
    }
  } catch {
    // ignore storage errors and fall back to seed
  }
  return {
    ...createInitialSeedState(),
    settings: {
      enforceSegregationOfDuties: true,
      requireQuotationAboveThb: 50000,
    },
  };
}

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  allowedRoles?: Array<UserProfile['role']>;
}> = [
  { id: 'dashboard', label: 'ภาพรวมและ KPI', icon: LayoutDashboard },
  { id: 'prs', label: 'รายการคำขอซื้อ (PR)', icon: FileText },
  {
    id: 'emails',
    label: 'ร่างและอนุมัติอีเมล',
    icon: Mail,
    allowedRoles: ['ADMIN', 'EMAIL_APPROVER', 'SUPER_ADMIN'],
  },
  { id: 'chat', label: 'แชตช่วยงานจัดซื้อ', icon: MessageSquare },
  {
    id: 'sheets',
    label: 'รายงาน Google Sheets',
    icon: FileSpreadsheet,
    allowedRoles: ['ADMIN', 'EMAIL_APPROVER', 'SUPER_ADMIN'],
  },
  {
    id: 'audit',
    label: 'บันทึกตรวจสอบ (Audit)',
    icon: Shield,
    allowedRoles: ['ADMIN', 'EMAIL_APPROVER', 'SUPER_ADMIN'],
  },
  {
    id: 'users',
    label: 'อนุมัติและจัดการผู้ใช้',
    icon: Users,
    allowedRoles: ['ADMIN', 'SUPER_ADMIN'],
  },
];

export default function App() {
  const [state, setState] = useState<PersistedState>(() => loadInitialState());
  // Session token & authenticated user held strictly in React memory (never persisted to localStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [selectedPrId, setSelectedPrId] = useState<string | null>(null);
  const [focusedEmailPrId, setFocusedEmailPrId] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Persist workflow data (not auth credentials/tokens) to localStorage with debounce
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch {
        // ignore quota errors
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [state]);

  // Ensure initial seeded pending draft has real canonical SHA-256 hash
  useEffect(() => {
    const needsHash = state.drafts.some((d) => d.contentHash === 'pending-init-hash');
    if (!needsHash) return;
    Promise.all(
      state.drafts.map(async (d) => {
        if (d.contentHash !== 'pending-init-hash') return d;
        const hash = await computeCanonicalEmailHash({
          prRequestId: d.prRequestId,
          version: d.version,
          to: d.to,
          cc: d.cc,
          subject: d.subject,
          body: d.body,
        });
        return { ...d, contentHash: hash };
      }),
    ).then((updatedDrafts) => {
      setState((prev) => ({ ...prev, drafts: updatedDrafts }));
    });
  }, [state.drafts]);

  // Redirect to dashboard if activeTab is not permitted for the signed-in user
  useEffect(() => {
    if (!currentUser) return;
    const item = NAV_ITEMS.find((n) => n.id === activeTab);
    if (item?.allowedRoles && !item.allowedRoles.includes(currentUser.role)) {
      setActiveTab('dashboard');
    }
  }, [currentUser, activeTab]);

  const handleAuthenticated = (token: string, user: UserProfile, loginMethod: string) => {
    setAuthToken(token);
    setCurrentUser(user);
    setActiveTab('dashboard');
    setSelectedPrId(null);
    setFocusedEmailPrId(null);
    setShowCreateModal(false);

    setState((prev) => ({
      ...prev,
      auditLogs: [
        {
          id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          actorId: user.id,
          actorName: user.displayName,
          actorRole: user.role,
          action: 'USER_LOGIN',
          entityType: 'USER_ACCOUNT',
          entityId: user.email,
          metadata: `เข้าสู่ระบบสำเร็จผ่าน ${loginMethod} (บทบาท: ${user.role})`,
          createdAt: new Date().toISOString(),
        },
        ...prev.auditLogs,
      ],
    }));
  };

  const handleLogout = async () => {
    const loggedOutUser = currentUser;
    const tokenToRevoke = authToken;
    setAuthToken(null);
    setCurrentUser(null);
    setSelectedPrId(null);
    setFocusedEmailPrId(null);
    setShowCreateModal(false);
    setMobileMenuOpen(false);

    if (loggedOutUser) {
      setState((prev) => ({
        ...prev,
        auditLogs: [
          {
            id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            actorId: loggedOutUser.id,
            actorName: loggedOutUser.displayName,
            actorRole: loggedOutUser.role,
            action: 'USER_LOGOUT',
            entityType: 'USER_ACCOUNT',
            entityId: loggedOutUser.email,
            metadata: 'ออกจากระบบและยกเลิก Session Token ฝั่งเซิร์ฟเวอร์',
            createdAt: new Date().toISOString(),
          },
          ...prev.auditLogs,
        ],
      }));
    }

    if (tokenToRevoke) {
      try {
        await fetch(apiUrl('/api/v1/auth/logout'), {
          method: 'POST',
          headers: { Authorization: `Bearer ${tokenToRevoke}` },
        });
      } catch {
        // ignore network error during logout cleanup
      }
    }
  };

  if (!currentUser || !authToken) {
    return <LoginView onAuthenticated={handleAuthenticated} />;
  }

  const appendAudit = (
    action: AuditAction,
    entityType: AuditLogEntry['entityType'],
    entityId: string,
    metadata: string,
    asWorker = false,
  ): AuditLogEntry => ({
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    actorId: asWorker ? 'worker-cloudrun' : currentUser.id,
    actorName: asWorker ? 'Cloud Run Worker' : currentUser.displayName,
    actorRole: asWorker ? 'SYSTEM_WORKER' : currentUser.role,
    action,
    entityType,
    entityId,
    metadata,
    createdAt: new Date().toISOString(),
  });

  const enqueueOutbox = (eventType: string, recordId: string): OutboxEvent => ({
    id: `out-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    eventType,
    recordId,
    status: 'PENDING',
    attempts: 0,
    createdAt: new Date().toISOString(),
  });

  // 1. Create PR via Web Form
  const handleCreatePR = (input: {
    department: string;
    costCenter: string;
    requestType: PRRequest['requestType'];
    supplier: string;
    supplierEmail: string;
    requiredDate: string;
    notes: string;
    items: PRItem[];
    attachments: PRRequest['attachments'];
  }) => {
    setState((prev) => {
      const seq = prev.nextPrSequence;
      const requestNo = `PR-2569-${String(seq).padStart(4, '0')}`;
      const now = new Date().toISOString();
      const newPr: PRRequest = {
        id: `pr-uuid-${Date.now()}`,
        requestNo,
        requesterId: currentUser.id,
        requesterName: currentUser.displayName,
        requesterEmail: currentUser.email,
        department: input.department,
        costCenter: input.costCenter,
        channel: 'WEB_FORM',
        requestType: input.requestType,
        supplier: input.supplier,
        supplierEmail: input.supplierEmail,
        requiredDate: input.requiredDate,
        notes: input.notes,
        status: 'RECEIVED',
        adminOwnerName: 'สุวิมล กิจเจริญ',
        createdAt: now,
        updatedAt: now,
        items: input.items,
        attachments: input.attachments,
        screeningResults: [],
      };

      const ruleResult = runDeterministicScreening(newPr);
      newPr.screeningResults = [ruleResult];
      newPr.status = ruleResult.passed ? 'PENDING_REVIEW' : 'NEED_INFORMATION';

      const aud1 = appendAudit(
        'PR_CREATED',
        'PR',
        requestNo,
        `สร้างคำขอสั่งซื้อผ่าน Web Form (${input.items.length} รายการสินค้า, ${input.attachments.length} ไฟล์แนบ)`,
      );
      const aud2 = appendAudit(
        'SCREENING_COMPLETED',
        'PR',
        requestNo,
        ruleResult.summary,
        true,
      );

      setSelectedPrId(newPr.id);
      setActiveTab('prs');

      return {
        ...prev,
        prs: [newPr, ...prev.prs],
        nextPrSequence: seq + 1,
        auditLogs: [aud2, aud1, ...prev.auditLogs],
        outbox: [enqueueOutbox('PR_CREATED', requestNo), ...prev.outbox],
      };
    });
  };

  // 2. Shared Gmail Intake Simulator (with Duplicate Message ID Check)
  const handleIngestGmail = (msg: SimulatedGmailMessage): { ok: boolean; message: string } => {
    const duplicate = state.prs.find((p) => p.sourceMessageId === msg.messageId);
    if (duplicate) {
      setState((prev) => ({
        ...prev,
        auditLogs: [
          appendAudit(
            'DUPLICATE_GMAIL_BLOCKED',
            'GMAIL_INTAKE',
            msg.messageId,
            `ตรวจพบ Message ID ซ้ำกับ ${duplicate.requestNo} — ระบบระงับการสร้าง PR ซ้ำตามกฎ 8.1`,
            true,
          ),
          ...prev.auditLogs,
        ],
      }));
      return {
        ok: false,
        message: `ป้องกันรายการซ้ำสำเร็จ: Message ID ${msg.messageId} ถูกนำเข้าเป็น ${duplicate.requestNo} ไปแล้ว ระบบไม่สร้าง PR ซ้ำ`,
      };
    }

    const seq = state.nextPrSequence;
    const requestNo = `PR-2569-${String(seq).padStart(4, '0')}`;
    const now = new Date().toISOString();

    const newPr: PRRequest = {
      id: `pr-uuid-${Date.now()}`,
      requestNo,
      requesterId: msg.fromEmail === 'karn.w@company.co.th' ? 'usr-001' : 'usr-ext-qa',
      requesterName: msg.fromName,
      requesterEmail: msg.fromEmail,
      department: msg.department,
      costCenter: '',
      channel: 'SHARED_GMAIL',
      requestType: 'STANDARD_PURCHASE',
      supplier: msg.parsedSupplier,
      supplierEmail: msg.parsedSupplierEmail,
      requiredDate: msg.parsedRequiredDate,
      notes: msg.subject,
      status: 'RECEIVED',
      adminOwnerName: 'สุวิมล กิจเจริญ',
      createdAt: now,
      updatedAt: now,
      sourceMessageId: msg.messageId,
      sourceThreadId: msg.threadId,
      rawEmailText: `From: ${msg.fromName} <${msg.fromEmail}>\nSubject: ${msg.subject}\n\n${msg.body}`,
      items: msg.parsedItems.map((it, idx) => ({
        id: `gm-item-${Date.now()}-${idx}`,
        ...it,
        verificationStatus: 'UNVERIFIED_REQUESTER_INPUT',
      })),
      attachments: [
        {
          id: `gm-att-${Date.now()}`,
          filename: msg.attachmentName,
          mimeType: 'application/pdf',
          sizeBytes: 142500,
          storageKey: `pr-attachments/gmail/${msg.messageId}/${msg.attachmentName}`,
          sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
          scanStatus: 'CLEAN',
          excerpt: msg.attachmentExcerpt,
        },
      ],
      screeningResults: [],
    };

    computeTextSha256(msg.attachmentExcerpt).then((realHash) => {
      setState((prev) => ({
        ...prev,
        prs: prev.prs.map((p) =>
          p.id === newPr.id
            ? {
                ...p,
                attachments: p.attachments.map((a) => ({ ...a, sha256: realHash })),
              }
            : p,
        ),
      }));
    });

    const ruleResult = runDeterministicScreening(newPr);
    newPr.screeningResults = [ruleResult];
    newPr.status = ruleResult.passed ? 'PENDING_REVIEW' : 'NEED_INFORMATION';

    setState((prev) => ({
      ...prev,
      prs: [newPr, ...prev.prs],
      nextPrSequence: seq + 1,
      auditLogs: [
        appendAudit(
          'SCREENING_COMPLETED',
          'PR',
          requestNo,
          `นำเข้าจาก Shared Gmail (${msg.messageId}) และตรวจ Rule Engine: ${ruleResult.summary}`,
          true,
        ),
        ...prev.auditLogs,
      ],
      syncLogs: [
        {
          id: `sync-${Date.now()}`,
          integration: 'GMAIL_SHARED_INBOX',
          recordId: msg.messageId,
          syncTime: now,
          result: 'SUCCESS',
          attempts: 1,
          errorMessage: '-',
        },
        ...prev.syncLogs,
      ],
      outbox: [enqueueOutbox('PR_CREATED', requestNo), ...prev.outbox],
    }));

    return {
      ok: true,
      message: `นำเข้าอีเมลสำเร็จเป็นเลขที่ ${requestNo} (สถานะ: ${newPr.status}) — คลิกปิดหน้าต่างเพื่อเปิดดูผล Screening และลองวิเคราะห์ด้วย AI`,
    };
  };

  // 3. Layer 2 AI Screening via Authenticated Server-Side Gemini API
  const handleRunAiScreening = async (
    prId: string,
  ): Promise<{ ok: boolean; error?: string }> => {
    const pr = state.prs.find((p) => p.id === prId);
    if (!pr) return { ok: false, error: 'ไม่พบคำขอสั่งซื้อที่ระบุ' };

    try {
      const resp = await fetch(apiUrl('/api/v1/ai/screen'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          pr: {
            requestNo: pr.requestNo,
            department: pr.department,
            costCenter: pr.costCenter,
            requestType: pr.requestType,
            supplier: pr.supplier,
            supplierEmail: pr.supplierEmail,
            requiredDate: pr.requiredDate,
            notes: pr.notes,
            sourceChannel: pr.channel,
            rawEmailText: pr.rawEmailText,
            items: pr.items,
            attachments: pr.attachments.map((a) => ({
              filename: a.filename,
              excerpt: a.excerpt,
            })),
          },
        }),
      });
      const json = await resp.json();
      if (resp.status === 401) {
        await handleLogout();
        return { ok: false, error: 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่' };
      }
      if (!resp.ok || json.error) {
        throw new Error(json.error?.message || 'การวิเคราะห์ด้วย AI ล้มเหลว');
      }

      const data = json.data as {
        model: string;
        promptVersion: string;
        screenedAt: string;
        summary: string;
        uncertainItems: string[];
        suggestedQuestions: string[];
        findings: Array<{
          field: string;
          severity: 'CRITICAL' | 'WARNING' | 'INFO';
          message: string;
          evidence: string;
        }>;
      };

      const mappedFindings: ScreeningFinding[] = data.findings.map((f, idx) => ({
        id: `ai-${pr.id}-${Date.now()}-${idx}`,
        field: f.field,
        severity: f.severity,
        message: f.message,
        evidence: f.evidence,
        source: 'AI_SCREENING',
      }));

      const aiResult: ScreeningResult = {
        id: `scr-ai-${Date.now()}`,
        engine: 'AI_SCREENING',
        model: data.model,
        promptVersion: data.promptVersion,
        passed: !mappedFindings.some((f) => f.severity === 'CRITICAL'),
        summary: data.summary,
        screenedAt: data.screenedAt,
        uncertainItems: data.uncertainItems,
        suggestedQuestions: data.suggestedQuestions,
        findings: mappedFindings,
      };

      setState((prev) => ({
        ...prev,
        prs: prev.prs.map((p) =>
          p.id === prId
            ? {
                ...p,
                updatedAt: new Date().toISOString(),
                screeningResults: [...p.screeningResults, aiResult],
              }
            : p,
        ),
        auditLogs: [
          appendAudit(
            'SCREENING_COMPLETED',
            'PR',
            pr.requestNo,
            `AI Screening (${data.model} / ${data.promptVersion}) พบ ${mappedFindings.length} ประเด็น — ไม่มีการอนุมัติอัตโนมัติ`,
            true,
          ),
          ...prev.auditLogs,
        ],
        outbox: [enqueueOutbox('SCREENING_COMPLETED', pr.requestNo), ...prev.outbox],
      }));

      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการเรียก AI Screening',
      };
    }
  };

  // 4. Gate 1: Admin Approve / Reject / Request Info
  const handleApprovePR = (prId: string, comment: string) => {
    setState((prev) => {
      const pr = prev.prs.find((p) => p.id === prId);
      if (!pr) return prev;
      const now = new Date().toISOString();
      const appr: ApprovalRecord = {
        id: `appr-${Date.now()}`,
        entityType: 'PR',
        entityId: pr.id,
        prNo: pr.requestNo,
        decision: 'APPROVED',
        approverId: currentUser.id,
        approverName: currentUser.displayName,
        approverRole: currentUser.role,
        comments: comment,
        timestamp: now,
      };
      return {
        ...prev,
        prs: prev.prs.map((p) =>
          p.id === prId
            ? {
                ...p,
                status: 'PR_APPROVED',
                updatedAt: now,
                items: p.items.map((it) => ({ ...it, verificationStatus: 'VERIFIED_BY_ADMIN' })),
              }
            : p,
        ),
        approvals: [appr, ...prev.approvals],
        auditLogs: [
          appendAudit('PR_APPROVED', 'PR', pr.requestNo, `อนุมัติ PR: ${comment}`),
          ...prev.auditLogs,
        ],
        outbox: [enqueueOutbox('PR_APPROVED', pr.requestNo), ...prev.outbox],
      };
    });
  };

  const handleRejectPR = (prId: string, reason: string) => {
    setState((prev) => {
      const pr = prev.prs.find((p) => p.id === prId);
      if (!pr) return prev;
      const now = new Date().toISOString();
      const appr: ApprovalRecord = {
        id: `appr-${Date.now()}`,
        entityType: 'PR',
        entityId: pr.id,
        prNo: pr.requestNo,
        decision: 'REJECTED',
        approverId: currentUser.id,
        approverName: currentUser.displayName,
        approverRole: currentUser.role,
        comments: reason,
        timestamp: now,
      };
      return {
        ...prev,
        prs: prev.prs.map((p) =>
          p.id === prId ? { ...p, status: 'PR_REJECTED', updatedAt: now } : p,
        ),
        approvals: [appr, ...prev.approvals],
        auditLogs: [
          appendAudit('PR_REJECTED', 'PR', pr.requestNo, `ปฏิเสธ PR: ${reason}`),
          ...prev.auditLogs,
        ],
        outbox: [enqueueOutbox('PR_REJECTED', pr.requestNo), ...prev.outbox],
      };
    });
  };

  const handleRequestInfoPR = (
    prId: string,
    note: string,
    targetStatus: 'NEED_INFORMATION' | 'REVISION_REQUIRED',
  ) => {
    setState((prev) => {
      const pr = prev.prs.find((p) => p.id === prId);
      if (!pr) return prev;
      const now = new Date().toISOString();
      const appr: ApprovalRecord = {
        id: `appr-${Date.now()}`,
        entityType: 'PR',
        entityId: pr.id,
        prNo: pr.requestNo,
        decision: targetStatus === 'NEED_INFORMATION' ? 'INFO_REQUESTED' : 'REVISION_REQUIRED',
        approverId: currentUser.id,
        approverName: currentUser.displayName,
        approverRole: currentUser.role,
        comments: note,
        timestamp: now,
      };
      return {
        ...prev,
        prs: prev.prs.map((p) =>
          p.id === prId
            ? { ...p, status: targetStatus, infoRequestNote: note, updatedAt: now }
            : p,
        ),
        approvals: [appr, ...prev.approvals],
        auditLogs: [
          appendAudit('INFO_REQUESTED', 'PR', pr.requestNo, note),
          ...prev.auditLogs,
        ],
      };
    });
  };

  // 5. Requester Revision & Re-screen
  const handleSubmitUserRevision = (
    prId: string,
    updates: {
      costCenter: string;
      supplier: string;
      supplierEmail: string;
      requiredDate: string;
      notes: string;
      items: PRItem[];
    },
  ) => {
    setState((prev) => {
      const existing = prev.prs.find((p) => p.id === prId);
      if (!existing) return prev;
      const now = new Date().toISOString();
      const updatedPr: PRRequest = {
        ...existing,
        ...updates,
        updatedAt: now,
      };
      const ruleResult = runDeterministicScreening(updatedPr);
      updatedPr.screeningResults = [...existing.screeningResults, ruleResult];
      updatedPr.status = ruleResult.passed ? 'PENDING_REVIEW' : 'NEED_INFORMATION';

      return {
        ...prev,
        prs: prev.prs.map((p) => (p.id === prId ? updatedPr : p)),
        auditLogs: [
          appendAudit(
            'USER_RESPONDED',
            'PR',
            existing.requestNo,
            `ผู้ขอซื้อแก้ไขและส่งข้อมูลเพิ่ม -> ตรวจ Rule Engine ใหม่ (${updatedPr.status})`,
          ),
          ...prev.auditLogs,
        ],
      };
    });
  };

  // 6. Email Draft Creation, Revision, Approval & Send Gate
  const handleCreateDraftForPR = async (prId: string): Promise<string | null> => {
    const pr = state.prs.find((p) => p.id === prId);
    if (!pr || pr.status !== 'PR_APPROVED') return null;

    const existing = state.drafts.find((d) => d.prRequestId === prId);
    if (existing) return existing.id;

    const subject = `[${pr.requestNo}] ขอใบเสนอราคาและยืนยันกำหนดส่งมอบ — ${pr.items[0]?.productName || 'รายการจัดซื้อ'}`;
    const body = buildDefaultEmailBody(pr);
    const to = pr.supplierEmail;
    const cc = 'procurement@company.co.th';
    const hash = await computeCanonicalEmailHash({
      prRequestId: pr.id,
      version: 1,
      to,
      cc,
      subject,
      body,
    });
    const now = new Date().toISOString();
    const draftId = `draft-${Date.now()}`;
    const newDraft: EmailDraft = {
      id: draftId,
      prRequestId: pr.id,
      prNo: pr.requestNo,
      version: 1,
      to,
      cc,
      subject,
      body,
      contentHash: hash,
      status: 'PENDING_APPROVAL',
      approvedVersion: null,
      approvedContentHash: null,
      approvedById: null,
      approvedByName: null,
      approvedAt: null,
      idempotencyKey: `idem-${pr.requestNo.toLowerCase()}-v1`,
      gmailMessageId: null,
      sentAt: null,
      lastError: null,
      updatedAt: now,
      events: [
        {
          id: `ev-${Date.now()}`,
          draftId,
          eventType: 'DRAFT_CREATED',
          detail: `สร้างร่างอีเมล Version 1 โดย ${currentUser.displayName}`,
          timestamp: now,
        },
      ],
    };

    setState((prev) => ({
      ...prev,
      drafts: [newDraft, ...prev.drafts],
      auditLogs: [
        appendAudit(
          'EMAIL_DRAFT_CREATED',
          'EMAIL_DRAFT',
          `${pr.requestNo} (v1)`,
          `สร้าง Draft v1 ผูก SHA-256 ${hash.slice(0, 14)}...`,
        ),
        ...prev.auditLogs,
      ],
    }));

    return draftId;
  };

  const handleReviseDraft = async (
    draftId: string,
    payload: { to: string; cc: string; subject: string; body: string },
  ) => {
    const existing = state.drafts.find((d) => d.id === draftId);
    if (!existing) return;

    const nextVersion = existing.version + 1;
    const nextHash = await computeCanonicalEmailHash({
      prRequestId: existing.prRequestId,
      version: nextVersion,
      ...payload,
    });
    const now = new Date().toISOString();

    setState((prev) => ({
      ...prev,
      drafts: prev.drafts.map((d) =>
        d.id === draftId
          ? {
              ...d,
              ...payload,
              version: nextVersion,
              contentHash: nextHash,
              status: 'PENDING_APPROVAL',
              approvedVersion: null,
              approvedContentHash: null,
              approvedById: null,
              approvedByName: null,
              approvedAt: null,
              idempotencyKey: `idem-${d.prNo.toLowerCase()}-v${nextVersion}`,
              updatedAt: now,
              events: [
                ...d.events,
                {
                  id: `ev-${Date.now()}`,
                  draftId,
                  eventType: 'DRAFT_REVISED',
                  detail: `แก้ไขเนื้อหาเป็น Version ${nextVersion} โดย ${currentUser.displayName} (Approval เดิมหมดผล ต้องอนุมัติใหม่)`,
                  timestamp: now,
                },
              ],
            }
          : d,
      ),
      auditLogs: [
        appendAudit(
          'EMAIL_DRAFT_REVISED',
          'EMAIL_DRAFT',
          `${existing.prNo} (v${nextVersion})`,
          `ปรับปรุงร่างเป็น v${nextVersion} (Hash ใหม่ ${nextHash.slice(0, 14)}...) — ยกเลิกผลอนุมัติฉบับก่อนหน้า`,
        ),
        ...prev.auditLogs,
      ],
    }));
  };

  const handleSubmitDraftForApproval = (draftId: string) => {
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      drafts: prev.drafts.map((d) =>
        d.id === draftId
          ? {
              ...d,
              status: 'PENDING_APPROVAL',
              updatedAt: now,
              events: [
                ...d.events,
                {
                  id: `ev-${Date.now()}`,
                  draftId,
                  eventType: 'SUBMITTED_FOR_APPROVAL',
                  detail: `ส่ง Draft v${d.version} เข้าคิวรออนุมัติอีเมล`,
                  timestamp: now,
                },
              ],
            }
          : d,
      ),
    }));
  };

  const handleApproveEmailDraft = (
    draftId: string,
    comment: string,
  ): { ok: boolean; message: string } => {
    const draft = state.drafts.find((d) => d.id === draftId);
    if (!draft) return { ok: false, message: 'ไม่พบร่างอีเมล' };

    const pr = state.prs.find((p) => p.id === draft.prRequestId);
    if (!pr || pr.status !== 'PR_APPROVED') {
      return {
        ok: false,
        message: 'ไม่อนุญาตให้ผ่านการอนุมัติอีเมล เนื่องจาก PR ยังไม่อยู่ในสถานะ PR_APPROVED',
      };
    }

    const now = new Date().toISOString();
    const appr: ApprovalRecord = {
      id: `appr-mail-${Date.now()}`,
      entityType: 'EMAIL_DRAFT',
      entityId: draft.id,
      prNo: draft.prNo,
      decision: 'APPROVED',
      approverId: currentUser.id,
      approverName: currentUser.displayName,
      approverRole: currentUser.role,
      approvedVersion: draft.version,
      contentHash: draft.contentHash,
      comments: comment,
      timestamp: now,
    };

    setState((prev) => ({
      ...prev,
      drafts: prev.drafts.map((d) =>
        d.id === draftId
          ? {
              ...d,
              status: 'APPROVED',
              approvedVersion: d.version,
              approvedContentHash: d.contentHash,
              approvedById: currentUser.id,
              approvedByName: currentUser.displayName,
              approvedAt: now,
              updatedAt: now,
              events: [
                ...d.events,
                {
                  id: `ev-${Date.now()}`,
                  draftId,
                  eventType: 'APPROVED',
                  detail: `อนุมัติ Draft v${d.version} โดย ${currentUser.displayName} (SHA-256 ${d.contentHash.slice(0, 12)}...)`,
                  timestamp: now,
                },
              ],
            }
          : d,
      ),
      approvals: [appr, ...prev.approvals],
      auditLogs: [
        appendAudit(
          'EMAIL_APPROVED',
          'EMAIL_DRAFT',
          `${draft.prNo} (v${draft.version})`,
          `อนุมัติ Email Draft v${draft.version} ผูก Hash ${draft.contentHash.slice(0, 14)}...`,
        ),
        ...prev.auditLogs,
      ],
      outbox: [enqueueOutbox('EMAIL_APPROVED', `${draft.prNo}-v${draft.version}`), ...prev.outbox],
    }));

    return {
      ok: true,
      message: `อนุมัติ Email Draft v${draft.version} สำเร็จ — พร้อมเข้าคิว Worker ตรวจ Email Send Gate เพื่อส่งผ่าน Gmail`,
    };
  };

  const handleQueueAndSendEmail = async (
    draftId: string,
    simulateTamper = false,
  ): Promise<{ ok: boolean; message: string; checks: EmailGateCheck[] }> => {
    const draft = state.drafts.find((d) => d.id === draftId);
    if (!draft) {
      return { ok: false, message: 'ไม่พบร่างอีเมล', checks: [] };
    }
    const pr = state.prs.find((p) => p.id === draft.prRequestId);
    const now = new Date().toISOString();

    const candidateDraft: EmailDraft = {
      ...draft,
      status: draft.status === 'APPROVED' ? 'QUEUED' : draft.status,
      body: simulateTamper
        ? `${draft.body}\n\n[TAMPERED_AFTER_APPROVAL: เปลี่ยนเลขบัญชีหรือราคาหลังอนุมัติ]`
        : draft.body,
    };

    const gateResult = await evaluateEmailSendGate(pr, candidateDraft);

    if (!gateResult.passed) {
      const reason = simulateTamper
        ? 'Email Send Gate ระงับการส่งทันที! ตรวจพบเนื้อหาอีเมลไม่ตรงกับ SHA-256 Content Hash ที่อนุมัติไว้ (Unauthorized Sends = 0)'
        : 'Email Send Gate ระงับการส่ง เนื่องจากเงื่อนไขไม่ครบตามข้อกำหนด 8.2';

      setState((prev) => ({
        ...prev,
        drafts: prev.drafts.map((d) =>
          d.id === draftId
            ? {
                ...d,
                lastError: reason,
                events: [
                  ...d.events,
                  {
                    id: `ev-${Date.now()}`,
                    draftId,
                    eventType: 'GATE_BLOCKED',
                    detail: reason,
                    timestamp: now,
                  },
                ],
              }
            : d,
        ),
        auditLogs: [
          appendAudit(
            'EMAIL_GATE_BLOCKED',
            'EMAIL_DRAFT',
            `${draft.prNo} (v${draft.version})`,
            reason,
            true,
          ),
          ...prev.auditLogs,
        ],
      }));

      return { ok: false, message: reason, checks: gateResult.checks };
    }

    const gmailMessageId = `gmail_sent_${Math.random().toString(16).slice(2, 14)}`;

    setState((prev) => ({
      ...prev,
      drafts: prev.drafts.map((d) =>
        d.id === draftId
          ? {
              ...d,
              status: 'SENT',
              gmailMessageId,
              sentAt: now,
              lastError: null,
              updatedAt: now,
              events: [
                ...d.events,
                {
                  id: `ev-q-${Date.now()}`,
                  draftId,
                  eventType: 'QUEUED',
                  detail: `เข้าคิว Worker (Idempotency Key: ${d.idempotencyKey})`,
                  timestamp: now,
                },
                {
                  id: `ev-s-${Date.now() + 1}`,
                  draftId,
                  eventType: 'SENT',
                  providerId: gmailMessageId,
                  detail: `ผ่าน Email Send Gate ครบ 5 เงื่อนไข ส่งสำเร็จผ่าน Shared Gmail API (${gmailMessageId})`,
                  timestamp: now,
                },
              ],
            }
          : d,
      ),
      auditLogs: [
        appendAudit(
          'EMAIL_SENT',
          'EMAIL_DRAFT',
          `${draft.prNo} (v${draft.version})`,
          `ส่งอีเมลสำเร็จถึง ${draft.to} (Gmail Message ID: ${gmailMessageId})`,
          true,
        ),
        ...prev.auditLogs,
      ],
      outbox: [enqueueOutbox('EMAIL_SENT', draft.prNo), ...prev.outbox],
    }));

    return {
      ok: true,
      message: `ส่งอีเมลสำเร็จผ่าน Shared Gmail API (Message ID: ${gmailMessageId}) และเพิ่ม Outbox Event สำหรับซิงก์ Google Sheets แล้ว`,
      checks: gateResult.checks,
    };
  };

  const handleAiAssistDraft = async (
    prId: string,
    language: 'th' | 'en',
  ): Promise<{ ok: boolean; subject?: string; body?: string; error?: string }> => {
    const pr = state.prs.find((p) => p.id === prId);
    if (!pr) return { ok: false, error: 'ไม่พบ PR' };
    try {
      const resp = await fetch(apiUrl('/api/v1/ai/draft-email'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ pr, language }),
      });
      const json = await resp.json();
      if (resp.status === 401) {
        await handleLogout();
        return { ok: false, error: 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่' };
      }
      if (!resp.ok || json.error) {
        throw new Error(json.error?.message || 'ไม่สามารถร่างอีเมลด้วย AI ได้');
      }
      return { ok: true, subject: json.data.subject, body: json.data.body };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการเชื่อมต่อ AI',
      };
    }
  };

  // 7. Outbox Sync to Google Sheets
  const handleSyncOutbox = () => {
    setState((prev) => {
      const now = new Date().toISOString();
      const pending = prev.outbox.filter((o) => o.status === 'PENDING');
      const targets =
        pending.length > 0
          ? pending
          : [
              {
                id: `out-manual-${Date.now()}`,
                eventType: 'MANUAL_FULL_SYNC',
                recordId: `ALL_PR (${prev.prs.length})`,
                status: 'PENDING' as const,
                attempts: 0,
                createdAt: now,
              },
            ];

      const newSyncLogs: SyncLogEntry[] = targets.map((ev) => ({
        id: `sync-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        integration: 'GOOGLE_SHEETS',
        recordId: ev.recordId,
        syncTime: now,
        result: 'SUCCESS',
        attempts: ev.attempts + 1,
        errorMessage: '-',
      }));

      return {
        ...prev,
        outbox: prev.outbox.map((o) =>
          o.status === 'PENDING' ? { ...o, status: 'SYNCED', attempts: o.attempts + 1 } : o,
        ),
        syncLogs: [...newSyncLogs, ...prev.syncLogs],
        auditLogs: [
          appendAudit(
            'SHEETS_SYNC_SUCCEEDED',
            'SHEETS_SYNC',
            `${targets.length} events`,
            `ซิงก์ Outbox ไปยัง Google Sheets 6 แท็บสำเร็จ (${targets.map((t) => t.recordId).join(', ')})`,
            true,
          ),
          ...prev.auditLogs,
        ],
      };
    });
  };

  const handleResetDemo = () => {
    localStorage.removeItem(STORAGE_KEY);
    setState({
      ...createInitialSeedState(),
      settings: {
        enforceSegregationOfDuties: true,
        requireQuotationAboveThb: 50000,
      },
    });
    setSelectedPrId(null);
    setFocusedEmailPrId(null);
  };

  const activeNavLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label || '';
  const selectedPrObj = state.prs.find((p) => p.id === selectedPrId);
  const pendingEmailCount = state.drafts.filter((d) => d.status === 'PENDING_APPROVAL').length;

  const visibleNavItems = NAV_ITEMS.filter(
    (item) => !item.allowedRoles || item.allowedRoles.includes(currentUser.role),
  );

  const SidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      {/* Brand Wordmark */}
      <div className="h-16 px-6 flex items-center justify-between border-b border-slate-200 shrink-0">
        <button
          onClick={() => {
            setActiveTab('dashboard');
            setSelectedPrId(null);
            setMobileMenuOpen(false);
          }}
          className="text-lg font-bold tracking-tight text-slate-900 font-display whitespace-nowrap"
        >
          ProcureGate
        </button>
        <button
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden text-slate-500 hover:text-slate-900 p-1"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Authenticated User Profile Block */}
      <div className="p-4 border-b border-slate-200 bg-slate-50/70 space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-900 truncate">
            {currentUser.displayName}
          </span>
          <span className="font-mono text-[11px] font-semibold text-blue-900 shrink-0">
            {currentUser.role}
          </span>
        </div>
        <div className="text-[11px] text-slate-600 truncate">{currentUser.department}</div>
        <div className="font-mono text-[11px] text-slate-500 truncate">{currentUser.email}</div>
        <div className="pt-1 text-[11px] text-slate-500">
          เข้าสู่ระบบด้วย Email + Password
        </div>
      </div>

      {/* Navigation Links (Strictly filtered by RBAC role) */}
      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {visibleNavItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                setActiveTab(item.id);
                if (item.id !== 'prs') setSelectedPrId(null);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-blue-900 text-white'
                  : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className={`h-4 w-4 shrink-0 ${isActive ? 'text-blue-100' : 'text-slate-400'}`}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'emails' && pendingEmailCount > 0 && (
                <span
                  className={`font-mono text-xs tabular-nums ${
                    isActive ? 'text-blue-100' : 'text-amber-700 font-semibold'
                  }`}
                >
                  {pendingEmailCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Sidebar Footer: Sign Out & Reset */}
      <div className="p-4 border-t border-slate-200 space-y-2">
        <button
          onClick={handleLogout}
          className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors"
        >
          <LogOut className="h-3.5 w-3.5" />
          ออกจากระบบ / สลับผู้ใช้งาน
        </button>
        {currentUser.role !== 'USER' && (
          <button
            onClick={handleResetDemo}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-medium text-slate-500 hover:text-slate-800 transition-colors"
          >
            <RotateCcw className="h-3 w-3" />
            รีเซ็ตข้อมูลคำขอตัวอย่าง
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 max-w-[85vw] h-full shadow-xl">{SidebarContent}</div>
          <div
            className="flex-1 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Contextual Top Header */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>

            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 whitespace-nowrap hidden sm:inline">ProcureGate</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <button
                onClick={() => setSelectedPrId(null)}
                className={`truncate font-medium ${
                  selectedPrObj ? 'text-slate-500 hover:text-slate-900' : 'text-slate-900'
                }`}
              >
                {activeNavLabel}
              </button>
              {activeTab === 'prs' && selectedPrObj && (
                <>
                  <span className="text-slate-300">/</span>
                  <span className="font-mono font-semibold text-blue-900 whitespace-nowrap">
                    {selectedPrObj.requestNo}
                  </span>
                </>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden md:inline text-xs text-slate-500 whitespace-nowrap">
              {currentUser.displayName} · <span className="font-mono">{currentUser.role}</span>
            </span>
            <button
              onClick={() => {
                setActiveTab('prs');
                setSelectedPrId(null);
                setShowCreateModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              สร้าง PR ใหม่
            </button>
          </div>
        </header>

        {/* Main Viewport Canvas */}
        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-8 py-6 sm:py-8">
          <Suspense
            fallback={
              <div className="rounded-lg border border-slate-200 bg-white p-8 text-sm text-slate-500">
                กำลังโหลดหน้าจอ...
              </div>
            }
          >
            {activeTab === 'dashboard' && (
            <DashboardView
              currentUser={currentUser}
              prs={state.prs}
              drafts={state.drafts}
              auditLogs={state.auditLogs}
              outbox={state.outbox}
              syncLogs={state.syncLogs}
              onSelectPR={(prId) => {
                setSelectedPrId(prId);
                setActiveTab('prs');
              }}
              onNavigate={(tab) => {
                setActiveTab(tab);
                setSelectedPrId(null);
              }}
              onOpenNewPR={() => {
                setActiveTab('prs');
                setSelectedPrId(null);
                setShowCreateModal(true);
              }}
            />
          )}

          {activeTab === 'prs' && (
            <PRPortalView
              currentUser={currentUser}
              prs={state.prs}
              drafts={state.drafts}
              approvals={state.approvals}
              selectedPrId={selectedPrId}
              showCreateModal={showCreateModal}
              onSelectPrId={setSelectedPrId}
              onToggleCreateModal={setShowCreateModal}
              onCreatePR={handleCreatePR}
              onIngestGmail={handleIngestGmail}
              onRunAiScreening={handleRunAiScreening}
              onApprovePR={handleApprovePR}
              onRejectPR={handleRejectPR}
              onRequestInfoPR={handleRequestInfoPR}
              onSubmitUserRevision={handleSubmitUserRevision}
              onGoToEmailDraft={async (prId) => {
                const existing = state.drafts.find((d) => d.prRequestId === prId);
                if (
                  !existing &&
                  (currentUser.role === 'ADMIN' || currentUser.role === 'SUPER_ADMIN')
                ) {
                  await handleCreateDraftForPR(prId);
                }
                setFocusedEmailPrId(prId);
                setActiveTab('emails');
              }}
            />
          )}

          {activeTab === 'emails' && (
            <EmailApprovalView
              currentUser={currentUser}
              prs={state.prs}
              drafts={state.drafts}
              approvals={state.approvals}
              settings={state.settings}
              focusedPrId={focusedEmailPrId}
              onUpdateSettings={(next) =>
                setState((prev) => ({
                  ...prev,
                  settings: next,
                  auditLogs: [
                    appendAudit(
                      'POLICY_UPDATED',
                      'POLICY',
                      'SoD_POLICY',
                      `ปรับนโยบาย Segregation of Duties เป็น: ${next.enforceSegregationOfDuties ? 'บังคับแยกผู้อนุมัติ' : 'อนุญาต Admin อนุมัติร่วมได้'}`,
                    ),
                    ...prev.auditLogs,
                  ],
                }))
              }
              onCreateDraftForPR={handleCreateDraftForPR}
              onReviseDraft={handleReviseDraft}
              onSubmitDraftForApproval={handleSubmitDraftForApproval}
              onApproveEmailDraft={handleApproveEmailDraft}
              onQueueAndSendEmail={handleQueueAndSendEmail}
              onAiAssistDraft={handleAiAssistDraft}
            />
          )}

          {activeTab === 'chat' && (
            <ProcurementChatView
              authToken={authToken}
              currentUser={currentUser}
              prs={state.prs}
              drafts={state.drafts}
            />
          )}

          {activeTab === 'sheets' && (
            <SheetsReportingView
              prs={state.prs}
              drafts={state.drafts}
              approvals={state.approvals}
              outbox={state.outbox}
              syncLogs={state.syncLogs}
              onSyncOutbox={handleSyncOutbox}
            />
          )}

          {activeTab === 'audit' && <AuditLogView auditLogs={state.auditLogs} />}

          {activeTab === 'users' &&
            (currentUser.role === 'ADMIN' || currentUser.role === 'SUPER_ADMIN') && (
              <UserManagementView
                authToken={authToken}
                currentUser={currentUser}
                onRoleChanged={(targetUser, detail) =>
                  setState((prev) => ({
                    ...prev,
                    auditLogs: [
                      appendAudit(
                        'ROLE_CHANGED',
                        'USER_ACCOUNT',
                        targetUser.email,
                        `${targetUser.displayName}: ${detail}`,
                      ),
                      ...prev.auditLogs,
                    ],
                  }))
                }
              />
            )}
          </Suspense>
        </main>
      </div>
    </div>
  );
}
