import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  KeyRound,
  Lock,
  Mail,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {
  AppSettings,
  ApprovalRecord,
  EmailDraft,
  EmailGateCheck,
  PRRequest,
  UserProfile,
} from '../types/procurement';
import {
  EMAIL_STATUS_META,
  evaluateEmailSendGate,
  formatBangkokDateTime,
} from '../lib/workflowEngine';

interface EmailApprovalViewProps {
  currentUser: UserProfile;
  prs: PRRequest[];
  drafts: EmailDraft[];
  approvals: ApprovalRecord[];
  settings: AppSettings;
  focusedPrId: string | null;
  onUpdateSettings: (next: AppSettings) => void;
  onCreateDraftForPR: (prId: string) => Promise<string | null>;
  onReviseDraft: (
    draftId: string,
    payload: { to: string; cc: string; subject: string; body: string },
  ) => Promise<void>;
  onSubmitDraftForApproval: (draftId: string) => void;
  onApproveEmailDraft: (draftId: string, comment: string) => { ok: boolean; message: string };
  onQueueAndSendEmail: (
    draftId: string,
    simulateTamper?: boolean,
  ) => Promise<{ ok: boolean; message: string; checks: EmailGateCheck[] }>;
  onAiAssistDraft: (
    prId: string,
    language: 'th' | 'en',
  ) => Promise<{ ok: boolean; subject?: string; body?: string; error?: string }>;
}

export const EmailApprovalView: React.FC<EmailApprovalViewProps> = ({
  currentUser,
  prs,
  drafts,
  approvals,
  settings,
  focusedPrId,
  onUpdateSettings,
  onCreateDraftForPR,
  onReviseDraft,
  onSubmitDraftForApproval,
  onApproveEmailDraft,
  onQueueAndSendEmail,
  onAiAssistDraft,
}) => {
  const approvedPrs = useMemo(() => prs.filter((p) => p.status === 'PR_APPROVED'), [prs]);
  const [selectedDraftId, setSelectedDraftId] = useState<string | null>(() => {
    if (focusedPrId) {
      const existing = drafts.find((d) => d.prRequestId === focusedPrId);
      if (existing) return existing.id;
    }
    return drafts[0]?.id || null;
  });

  const [isEditing, setIsEditing] = useState(false);
  const [editTo, setEditTo] = useState('');
  const [editCc, setEditCc] = useState('');
  const [editSubject, setEditSubject] = useState('');
  const [editBody, setEditBody] = useState('');
  const [approvalComment, setApprovalComment] = useState('');
  const [statusMessage, setStatusMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [gateChecks, setGateChecks] = useState<EmailGateCheck[]>([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [workerSending, setWorkerSending] = useState(false);

  useEffect(() => {
    if (focusedPrId) {
      const existing = drafts.find((d) => d.prRequestId === focusedPrId);
      if (existing) setSelectedDraftId(existing.id);
    }
  }, [focusedPrId, drafts]);

  const selectedDraft = useMemo(
    () => drafts.find((d) => d.id === selectedDraftId) || drafts[0] || null,
    [drafts, selectedDraftId],
  );

  const linkedPr = useMemo(
    () => (selectedDraft ? prs.find((p) => p.id === selectedDraft.prRequestId) : undefined),
    [prs, selectedDraft],
  );

  useEffect(() => {
    if (!selectedDraft) {
      setGateChecks([]);
      return;
    }
    evaluateEmailSendGate(linkedPr, selectedDraft).then((res) => setGateChecks(res.checks));
  }, [selectedDraft, linkedPr]);

  // Check if current user is allowed to view/manage Email Approval
  if (currentUser.role === 'USER') {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-10 text-center max-w-xl mx-auto mt-8">
        <Lock className="h-8 w-8 text-slate-400 mx-auto" />
        <h2 className="mt-3 text-base font-semibold text-slate-900">
          จำกัดสิทธิ์เฉพาะฝ่ายจัดซื้อและผู้อนุมัติอีเมล
        </h2>
        <p className="mt-1.5 text-sm text-slate-600">
          ตามข้อกำหนดความปลอดภัย (Blueprint 2.3 & 6.2) ผู้ขอซื้อ (USER) ไม่สามารถสร้าง แก้ไข
          อนุมัติ หรือส่งอีเมลติดต่อ Supplier ได้ กรุณาออกจากระบบและเข้าสู่ระบบด้วยบัญชี{' '}
          <strong>ADMIN</strong> หรือ <strong>EMAIL_APPROVER</strong> เพื่อใช้งานขั้นตอนนี้
        </p>
      </div>
    );
  }

  const canEditDraft = currentUser.role === 'ADMIN' || currentUser.role === 'SUPER_ADMIN';
  const canApproveEmail =
    currentUser.role === 'EMAIL_APPROVER' ||
    currentUser.role === 'SUPER_ADMIN' ||
    (!settings.enforceSegregationOfDuties && currentUser.role === 'ADMIN');

  const prApprovalRecord = linkedPr
    ? [...approvals].reverse().find((a) => a.entityType === 'PR' && a.entityId === linkedPr.id && a.decision === 'APPROVED')
    : undefined;

  const violatesSoD =
    settings.enforceSegregationOfDuties &&
    prApprovalRecord &&
    prApprovalRecord.approverId === currentUser.id;

  const beginEdit = (draft: EmailDraft) => {
    setEditTo(draft.to);
    setEditCc(draft.cc);
    setEditSubject(draft.subject);
    setEditBody(draft.body);
    setIsEditing(true);
    setStatusMessage(null);
  };

  const handleSaveRevision = async () => {
    if (!selectedDraft) return;
    await onReviseDraft(selectedDraft.id, {
      to: editTo,
      cc: editCc,
      subject: editSubject,
      body: editBody,
    });
    setIsEditing(false);
    setStatusMessage({
      ok: true,
      text: `บันทึกเป็น Version ${selectedDraft.version + 1} และคำนวณ SHA-256 Content Hash ใหม่เรียบร้อย (Approval เดิมถูกยกเลิกอัตโนมัติ)`,
    });
  };

  const handleAiGenerate = async (lang: 'th' | 'en') => {
    if (!linkedPr) return;
    setAiLoading(true);
    setStatusMessage(null);
    const res = await onAiAssistDraft(linkedPr.id, lang);
    setAiLoading(false);
    if (res.ok && res.subject && res.body) {
      setEditSubject(res.subject);
      setEditBody(res.body);
      setStatusMessage({
        ok: true,
        text: 'AI ช่วยร่างข้อความจากข้อมูล PR ที่อนุมัติแล้ว กรุณาตรวจสอบความถูกต้องก่อนบันทึก Version ใหม่',
      });
    } else {
      setStatusMessage({
        ok: false,
        text: res.error || 'ไม่สามารถร่างอีเมลด้วย AI ได้',
      });
    }
  };

  const handleWorkerSend = async (simulateTamper = false) => {
    if (!selectedDraft) return;
    setWorkerSending(true);
    setStatusMessage(null);
    const res = await onQueueAndSendEmail(selectedDraft.id, simulateTamper);
    setGateChecks(res.checks);
    setStatusMessage({ ok: res.ok, text: res.message });
    setWorkerSending(false);
  };

  const prsWithoutDraft = approvedPrs.filter(
    (pr) => !drafts.some((d) => d.prRequestId === pr.id),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-5">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Gate 2: Dual Approval & Email Send Gate · Blueprint Sections 4.4 & 8.2
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            จัดทำร่าง อนุมัติ และส่งอีเมลจัดซื้อ (Shared Gmail)
          </h1>
        </div>

        {/* Segregation of Duties Policy Switch (Blueprint Section 14) */}
        <label className="inline-flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-700 cursor-pointer shrink-0">
          <input
            type="checkbox"
            checked={settings.enforceSegregationOfDuties}
            onChange={(e) =>
              onUpdateSettings({
                ...settings,
                enforceSegregationOfDuties: e.target.checked,
              })
            }
            className="rounded border-slate-300 text-blue-900 focus:ring-blue-800"
          />
          <span className="font-medium whitespace-nowrap">
            บังคับแยกผู้อนุมัติ PR และ Email (SoD)
          </span>
        </label>
      </div>

      {/* Approved PRs Ready for Draft Creation */}
      {prsWithoutDraft.length > 0 && canEditDraft && (
        <div className="rounded-lg border border-blue-200 bg-blue-50/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-blue-950">
            <span className="font-semibold">
              มีคำขอที่อนุมัติ PR แล้ว ({prsWithoutDraft.length} รายการ) รอสร้างร่างอีเมล:
            </span>{' '}
            {prsWithoutDraft.map((p) => p.requestNo).join(', ')}
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {prsWithoutDraft.map((pr) => (
              <button
                key={pr.id}
                onClick={async () => {
                  const newId = await onCreateDraftForPR(pr.id);
                  if (newId) {
                    setSelectedDraftId(newId);
                    setIsEditing(false);
                    setStatusMessage({
                      ok: true,
                      text: `สร้างร่างอีเมล Version 1 สำหรับ ${pr.requestNo} เรียบร้อยแล้ว`,
                    });
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                สร้าง Draft สำหรับ {pr.requestNo}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Main Split: Left Draft List (4) | Right Draft Workbench & Gate (8) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-xs font-semibold text-slate-900">
              รายการ Email Draft ({drafts.length})
            </h2>
            <span className="text-[11px] text-slate-500">เฉพาะ PR_APPROVED</span>
          </div>
          {drafts.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              ยังไม่มีร่างอีเมล — อนุมัติ PR ก่อนจึงจะสร้าง Draft ได้
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {drafts.map((draft) => {
                const isSelected = selectedDraft?.id === draft.id;
                return (
                  <button
                    key={draft.id}
                    onClick={() => {
                      setSelectedDraftId(draft.id);
                      setIsEditing(false);
                      setStatusMessage(null);
                    }}
                    className={`w-full text-left p-4 transition-colors ${
                      isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-semibold text-blue-900">
                        {draft.prNo} · v{draft.version}
                      </span>
                      <span className={`font-semibold ${EMAIL_STATUS_META[draft.status].textClass}`}>
                        {EMAIL_STATUS_META[draft.status].shortLabel}
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-medium text-slate-900 line-clamp-1">
                      {draft.subject}
                    </p>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                      <span className="truncate">{draft.to || 'ยังไม่ระบุผู้รับ'}</span>
                      <span className="font-mono shrink-0 ml-2">
                        #{draft.contentHash.slice(0, 8)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Workbench */}
        <div className="lg:col-span-8 space-y-6">
          {!selectedDraft ? (
            <div className="bg-white border border-slate-200 rounded-lg p-12 text-center text-sm text-slate-500">
              เลือกร่างอีเมลทางด้านซ้าย หรืออนุมัติ PR เพื่อเริ่มจัดทำร่างอีเมล
            </div>
          ) : (
            <>
              {statusMessage && (
                <div
                  className={`rounded-lg border p-3.5 text-xs ${
                    statusMessage.ok
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-red-200 bg-red-50 text-red-900'
                  }`}
                >
                  {statusMessage.text}
                </div>
              )}

              {/* Draft Content & Versioning Panel */}
              <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
                  <div>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-blue-900">
                        {selectedDraft.prNo}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="font-mono font-semibold text-slate-800">
                        Draft Version {selectedDraft.version}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span
                        className={`font-semibold ${EMAIL_STATUS_META[selectedDraft.status].textClass}`}
                      >
                        {EMAIL_STATUS_META[selectedDraft.status].label}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-[11px] font-mono text-slate-500">
                      <KeyRound className="h-3.5 w-3.5 text-slate-400" />
                      <span>SHA-256 Content Hash: {selectedDraft.contentHash.slice(0, 28)}...</span>
                    </div>
                  </div>

                  {canEditDraft && selectedDraft.status !== 'SENT' && !isEditing && (
                    <button
                      onClick={() => beginEdit(selectedDraft)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      แก้ไขร่าง (สร้าง v{selectedDraft.version + 1})
                    </button>
                  )}
                </div>

                {isEditing ? (
                  <div className="space-y-4 text-xs">
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900 flex items-start gap-2">
                      <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                      <span>
                        ตามกติกา 4.4 การแก้ไขผู้รับ CC หัวข้อ หรือเนื้อหา จะสร้างเป็น{' '}
                        <strong>Version {selectedDraft.version + 1}</strong> พร้อม Hash ใหม่
                        และยกเลิกการอนุมัติของฉบับก่อนหน้าทันที
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-800">แก้ไขเนื้อหาฉบับร่าง</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={aiLoading}
                          onClick={() => handleAiGenerate('th')}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-blue-900 bg-white px-3 py-1.5 text-xs font-medium text-blue-900 hover:bg-blue-50 disabled:opacity-50"
                        >
                          {aiLoading ? (
                            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="h-3.5 w-3.5" />
                          )}
                          AI ช่วยร่างภาษาไทย
                        </button>
                        <button
                          type="button"
                          disabled={aiLoading}
                          onClick={() => handleAiGenerate('en')}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        >
                          Draft English
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-medium text-slate-700 mb-1">
                          ผู้รับ (To) *
                        </label>
                        <input
                          value={editTo}
                          onChange={(e) => setEditTo(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-blue-800 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-slate-700 mb-1">สำเนา (CC)</label>
                        <input
                          value={editCc}
                          onChange={(e) => setEditCc(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-blue-800 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block font-medium text-slate-700 mb-1">
                        หัวข้ออีเมล (Subject) *
                      </label>
                      <input
                        value={editSubject}
                        onChange={(e) => setEditSubject(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-800 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block font-medium text-slate-700 mb-1">
                        เนื้อหาอีเมล (Body) *
                      </label>
                      <textarea
                        rows={11}
                        value={editBody}
                        onChange={(e) => setEditBody(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs leading-relaxed focus:border-blue-800 focus:outline-none"
                      />
                    </div>

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setIsEditing(false)}
                        className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        ยกเลิก
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveRevision}
                        className="rounded-lg bg-blue-900 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
                      >
                        บันทึกเป็น Version {selectedDraft.version + 1}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 rounded-lg p-3.5 border border-slate-200">
                      <div>
                        <span className="text-slate-500">To:</span>{' '}
                        <span className="font-mono font-medium text-slate-900">
                          {selectedDraft.to || '(ยังไม่ระบุ)'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500">CC:</span>{' '}
                        <span className="font-mono text-slate-700">{selectedDraft.cc || '-'}</span>
                      </div>
                      <div className="sm:col-span-2">
                        <span className="text-slate-500">Subject:</span>{' '}
                        <span className="font-semibold text-slate-900">{selectedDraft.subject}</span>
                      </div>
                    </div>

                    <pre className="whitespace-pre-wrap rounded-lg border border-slate-200 bg-white p-4 font-sans text-xs leading-relaxed text-slate-800">
                      {selectedDraft.body}
                    </pre>

                    {selectedDraft.status === 'DRAFT' && canEditDraft && (
                      <div className="flex justify-end">
                        <button
                          onClick={() => {
                            onSubmitDraftForApproval(selectedDraft.id);
                            setStatusMessage({
                              ok: true,
                              text: `ส่ง Draft v${selectedDraft.version} เข้าคิวรอ Email Approver ตรวจสอบแล้ว`,
                            });
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
                        >
                          ส่ง Draft v{selectedDraft.version} ขออนุมัติอีเมล
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Gate 2: Email Approval Section */}
              <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-slate-900">
                    ขั้นตอนที่ 2 — การอนุมัติเนื้อหาอีเมล (Email Approval)
                  </h2>
                  {selectedDraft.approvedVersion && (
                    <span className="text-xs font-mono text-emerald-700 font-semibold">
                      Approved v{selectedDraft.approvedVersion} ·{' '}
                      {selectedDraft.approvedByName}
                    </span>
                  )}
                </div>

                {selectedDraft.status === 'SENT' ? (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900 space-y-1">
                    <div className="font-semibold flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                      ส่งอีเมลผ่าน Shared Gmail สำเร็จแล้ว
                    </div>
                    <div className="font-mono text-[11px]">
                      Gmail Message ID: {selectedDraft.gmailMessageId} · Sent:{' '}
                      {selectedDraft.sentAt ? formatBangkokDateTime(selectedDraft.sentAt) : '-'}
                    </div>
                  </div>
                ) : selectedDraft.status === 'APPROVED' || selectedDraft.status === 'QUEUED' ? (
                  <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-4 text-xs text-blue-950">
                    ฉบับร่าง <strong>Version {selectedDraft.approvedVersion}</strong>{' '}
                    ได้รับอนุมัติแล้วโดย <strong>{selectedDraft.approvedByName}</strong> (ผูก Hash{' '}
                    <span className="font-mono">{selectedDraft.approvedContentHash?.slice(0, 14)}...</span>
                    ) พร้อมส่งให้ Worker ตรวจ Email Send Gate ด้านล่าง
                  </div>
                ) : violatesSoD ? (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 flex items-start gap-2.5">
                    <ShieldAlert className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold">
                        ติดเงื่อนไข Segregation of Duties (SoD)
                      </div>
                      <p className="mt-1">
                        คุณ ({currentUser.displayName}) เป็นผู้อนุมัติ PR นี้ไปแล้ว
                        จึงไม่สามารถอนุมัติอีเมลฉบับนี้ได้ กรุณาออกจากระบบแล้วเข้าสู่ระบบด้วยบัญชี{' '}
                        <strong>EMAIL_APPROVER (ธนกร รัตนโชติ)</strong> หรือปิดนโยบาย SoD ด้านบน
                      </p>
                    </div>
                  </div>
                ) : !canApproveEmail ? (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
                    บทบาทปัจจุบัน ({currentUser.role}) ไม่มีสิทธิ์อนุมัติอีเมล กรุณาเข้าสู่ระบบด้วยบัญชี{' '}
                    <strong>EMAIL_APPROVER</strong> เพื่ออนุมัติ Draft v{selectedDraft.version}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <input
                      value={approvalComment}
                      onChange={(e) => setApprovalComment(e.target.value)}
                      placeholder="หมายเหตุการอนุมัติอีเมล (เช่น ตรวจสอบผู้รับ หัวข้อ และเงื่อนไขครบถ้วนแล้ว)"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-800 focus:outline-none"
                    />
                    <button
                      disabled={isEditing}
                      onClick={() => {
                        const res = onApproveEmailDraft(
                          selectedDraft.id,
                          approvalComment.trim() ||
                            `อนุมัติ Draft v${selectedDraft.version} และยืนยัน Content Hash`,
                        );
                        setStatusMessage({ ok: res.ok, text: res.message });
                        setApprovalComment('');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      อนุมัติ Email Draft v{selectedDraft.version} พร้อมผูก SHA-256 Hash
                    </button>
                  </div>
                )}
              </div>

              {/* Email Send Gate (Worker Verification Panel — Blueprint 8.2) */}
              <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">
                      Email Send Gate — การตรวจสอบซ้ำโดย Worker ก่อนเรียก Gmail API
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5 font-mono">
                      Idempotency Key: {selectedDraft.idempotencyKey}
                    </p>
                  </div>

                  {selectedDraft.status !== 'SENT' && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        disabled={workerSending}
                        onClick={() => handleWorkerSend(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap"
                        title="จำลองสถานการณ์ที่เนื้อหาอีเมลถูกดัดแปลงหลังอนุมัติ เพื่อพิสูจน์ว่า Gate บล็อกได้จริง"
                      >
                        <ShieldAlert className="h-3.5 w-3.5" />
                        ทดสอบบล็อกกรณี Hash ไม่ตรง
                      </button>
                      <button
                        disabled={workerSending || selectedDraft.status !== 'APPROVED'}
                        onClick={() => handleWorkerSend(false)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed whitespace-nowrap"
                      >
                        <Send className="h-3.5 w-3.5" />
                        {workerSending ? 'Worker กำลังส่ง...' : 'เข้าคิวและส่งผ่าน Gmail API'}
                      </button>
                    </div>
                  )}
                </div>

                <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg text-xs">
                  {gateChecks.map((chk, idx) => (
                    <div key={idx} className="px-4 py-2.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 min-w-0">
                        {chk.passed ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                        ) : (
                          <XCircle className="h-4 w-4 text-red-600 shrink-0" />
                        )}
                        <span className="font-mono text-slate-800 truncate">{chk.label}</span>
                      </div>
                      <span className="text-slate-500 text-right shrink-0">{chk.detail}</span>
                    </div>
                  ))}
                </div>

                {/* Email Event Timeline */}
                <div className="pt-2">
                  <div className="text-xs font-semibold text-slate-700 mb-2">
                    ประวัติเหตุการณ์อีเมล (Email Events)
                  </div>
                  <div className="space-y-1.5">
                    {selectedDraft.events.map((ev) => (
                      <div
                        key={ev.id}
                        className="flex items-center justify-between gap-3 text-xs bg-slate-50 rounded px-3 py-2"
                      >
                        <div className="min-w-0">
                          <span className="font-mono font-semibold text-slate-800">
                            {ev.eventType}
                          </span>
                          <span className="mx-1.5 text-slate-400">·</span>
                          <span className="text-slate-700">{ev.detail}</span>
                        </div>
                        <span className="font-mono text-[11px] text-slate-400 shrink-0 tabular-nums">
                          {formatBangkokDateTime(ev.timestamp)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
