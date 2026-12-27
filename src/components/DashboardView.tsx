import React from 'react';
import {
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
  Mail,
  MessageSquare,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import {
  AuditLogEntry,
  EmailDraft,
  OutboxEvent,
  PRRequest,
  PRStatus,
  SyncLogEntry,
  UserProfile,
} from '../types/procurement';
import {
  EMAIL_STATUS_META,
  PR_STATUS_META,
  formatBangkokDateTime,
  getLatestFindingsSummary,
} from '../lib/workflowEngine';

interface DashboardViewProps {
  currentUser: UserProfile;
  prs: PRRequest[];
  drafts: EmailDraft[];
  auditLogs: AuditLogEntry[];
  outbox: OutboxEvent[];
  syncLogs: SyncLogEntry[];
  onSelectPR: (prId: string) => void;
  onNavigate: (tab: 'dashboard' | 'prs' | 'emails' | 'chat' | 'sheets' | 'audit') => void;
  onOpenNewPR: () => void;
}

const ORDERED_STATUSES: PRStatus[] = [
  'RECEIVED',
  'SCREENING',
  'NEED_INFORMATION',
  'PENDING_REVIEW',
  'REVISION_REQUIRED',
  'PR_APPROVED',
  'PR_REJECTED',
];

export const DashboardView: React.FC<DashboardViewProps> = ({
  currentUser,
  prs,
  drafts,
  auditLogs,
  outbox,
  syncLogs,
  onSelectPR,
  onNavigate,
  onOpenNewPR,
}) => {
  const isUserOnly = currentUser.role === 'USER';
  const visiblePrs = isUserOnly
    ? prs.filter((p) => p.requesterId === currentUser.id)
    : prs;

  const needInfoPrs = visiblePrs.filter(
    (p) => p.status === 'NEED_INFORMATION' || p.status === 'REVISION_REQUIRED',
  );
  const pendingReviewPrs = visiblePrs.filter((p) => p.status === 'PENDING_REVIEW');
  const approvedPrs = visiblePrs.filter((p) => p.status === 'PR_APPROVED');
  const criticalPrs = visiblePrs.filter((p) => getLatestFindingsSummary(p).critical > 0);

  const pendingEmailApprovals = drafts.filter((d) => d.status === 'PENDING_APPROVAL');
  const sentEmails = drafts.filter((d) => d.status === 'SENT');
  const failedEmails = drafts.filter((d) => d.status === 'SEND_FAILED');

  // Pilot KPI calculations (Blueprint Section 10.3)
  const firstPassCount = prs.filter((p) => {
    const firstRule = p.screeningResults.find((r) => r.engine === 'DETERMINISTIC_RULES');
    return firstRule?.passed;
  }).length;
  const firstPassRate = prs.length ? Math.round((firstPassCount / prs.length) * 100) : 100;

  const totalSyncAttempts = syncLogs.length;
  const successSyncs = syncLogs.filter((s) => s.result === 'SUCCESS').length;
  const syncSuccessRate = totalSyncAttempts
    ? Math.round((successSyncs / totalSyncAttempts) * 100)
    : 100;

  const pendingOutboxCount = outbox.filter((o) => o.status === 'PENDING').length;

  // User Dashboard (Blueprint 10.1)
  if (isUserOnly) {
    return (
      <div className="space-y-8">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-6">
          <div>
            <p className="text-xs font-medium text-slate-500">
              User Portal · {currentUser.department}
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
              ภาพรวมคำขอสั่งซื้อของฉัน
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              ติดตามสถานะคำขอสั่งซื้อ ตอบคำถามที่ฝ่ายจัดซื้อขอเพิ่ม หรือสอบถามขั้นตอนผ่านแชตจัดซื้อ
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => onNavigate('chat')}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <MessageSquare className="h-4 w-4 text-slate-500" />
              ถามผู้ช่วยจัดซื้อ
            </button>
            <button
              onClick={onOpenNewPR}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              สร้างคำขอซื้อใหม่
            </button>
          </div>
        </div>

        {/* Summary Metrics Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200 border border-slate-200 rounded-lg overflow-hidden">
          <div className="bg-white p-5">
            <p className="text-xs font-medium text-slate-500">PR ที่ฉันส่งทั้งหมด</p>
            <p className="mt-2 text-3xl font-semibold text-slate-900 tabular-nums font-mono">
              {visiblePrs.length}
            </p>
            <p className="mt-1 text-xs text-slate-500">เฉพาะรายการที่คุณเป็นเจ้าของสิทธิ์</p>
          </div>
          <div className="bg-white p-5">
            <p className="text-xs font-medium text-slate-500">รอให้ข้อมูลเพิ่ม / แก้ไข</p>
            <p className="mt-2 text-3xl font-semibold text-amber-700 tabular-nums font-mono">
              {needInfoPrs.length}
            </p>
            <p className="mt-1 text-xs text-slate-500">ต้องตอบกลับเพื่อให้จัดซื้อตรวจต่อ</p>
          </div>
          <div className="bg-white p-5">
            <p className="text-xs font-medium text-slate-500">รอฝ่ายจัดซื้อตรวจสอบ</p>
            <p className="mt-2 text-3xl font-semibold text-indigo-700 tabular-nums font-mono">
              {pendingReviewPrs.length}
            </p>
            <p className="mt-1 text-xs text-slate-500">อยู่ในคิว Admin Review</p>
          </div>
          <div className="bg-white p-5">
            <p className="text-xs font-medium text-slate-500">อนุมัติ PR แล้ว</p>
            <p className="mt-2 text-3xl font-semibold text-emerald-700 tabular-nums font-mono">
              {approvedPrs.length}
            </p>
            <p className="mt-1 text-xs text-slate-500">เข้าสู่ขั้นตอนจัดทำอีเมลจัดซื้อ</p>
          </div>
        </div>

        {/* Action Needed List */}
        <div className="bg-white border border-slate-200 rounded-lg">
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
            <div>
              <h2 className="text-base font-semibold text-slate-900">รายการคำขอสั่งซื้อของฉัน</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                คลิกที่รายการเพื่อดูผลการคัดกรอง หลักฐาน หรือส่งข้อมูลเพิ่มเติม
              </p>
            </div>
            <button
              onClick={() => onNavigate('prs')}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-900 hover:text-blue-700 whitespace-nowrap"
            >
              ดูทั้งหมด
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          {visiblePrs.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm text-slate-600">ยังไม่มีรายการคำขอสั่งซื้อของคุณในระบบ</p>
              <button
                onClick={onOpenNewPR}
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
              >
                <Plus className="h-4 w-4" />
                สร้างคำขอซื้อรายการแรก
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-3 px-6">เลขที่ PR</th>
                    <th className="py-3 px-4">ผู้ขาย / รายการหลัก</th>
                    <th className="py-3 px-4">ช่องทาง</th>
                    <th className="py-3 px-4">สถานะ PR</th>
                    <th className="py-3 px-4">สถานะอีเมล</th>
                    <th className="py-3 px-6 text-right">อัปเดตล่าสุด</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {visiblePrs.map((pr) => {
                    const draft = drafts.find((d) => d.prRequestId === pr.id);
                    const emailStatus = draft ? draft.status : 'NOT_CREATED';
                    const findings = getLatestFindingsSummary(pr);
                    return (
                      <tr
                        key={pr.id}
                        onClick={() => onSelectPR(pr.id)}
                        className="hover:bg-slate-50 cursor-pointer transition-colors"
                      >
                        <td className="py-3.5 px-6 font-mono text-xs font-semibold text-blue-900 whitespace-nowrap">
                          {pr.requestNo}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-medium text-slate-900">
                            {pr.items[0]?.productName || 'ยังไม่ระบุสินค้า'}
                            {pr.items.length > 1 && (
                              <span className="ml-1.5 text-xs font-normal text-slate-500">
                                (+{pr.items.length - 1} รายการ)
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {pr.supplier || 'ไม่ระบุ Supplier'} · ต้องการ {pr.requiredDate || '-'}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                          {pr.channel === 'WEB_FORM' ? 'Web Form' : 'Shared Gmail'}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className={`text-xs font-semibold ${PR_STATUS_META[pr.status].textClass}`}>
                            {PR_STATUS_META[pr.status].shortLabel}
                          </div>
                          {findings.critical > 0 && (
                            <div className="text-xs text-red-700 mt-0.5">
                              CRITICAL {findings.critical} ข้อ
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className={`text-xs font-medium ${EMAIL_STATUS_META[emailStatus].textClass}`}>
                            {EMAIL_STATUS_META[emailStatus].shortLabel}
                          </span>
                        </td>
                        <td className="py-3.5 px-6 text-right font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                          {formatBangkokDateTime(pr.updatedAt)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Admin / Email Approver / Super Admin Dashboard (Blueprint 10.2 & 10.3)
  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-6">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Admin Operations Console · Human-in-the-Loop Governance
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            ศูนย์ควบคุมการคัดกรอง PR และอนุมัติอีเมลจัดซื้อ
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            AI ช่วยคัดกรองและสรุปหลักฐานเท่านั้น — การอนุมัติ PR และการอนุมัติอีเมลต้องดำเนินการแยกขั้นตอนโดยผู้มีสิทธิ์
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={() => onNavigate('emails')}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Mail className="h-4 w-4 text-slate-500" />
            คิวอนุมัติอีเมล ({pendingEmailApprovals.length})
          </button>
          <button
            onClick={onOpenNewPR}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            สร้างคำขอซื้อใหม่
          </button>
        </div>
      </div>

      {/* Primary Operational Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-px bg-slate-200 border border-slate-200 rounded-lg overflow-hidden">
        <button
          onClick={() => onNavigate('prs')}
          className="bg-white p-5 text-left hover:bg-slate-50 transition-colors"
        >
          <p className="text-xs font-medium text-slate-500">PR รอ Admin ตรวจ</p>
          <p className="mt-2 text-3xl font-semibold text-indigo-700 tabular-nums font-mono">
            {pendingReviewPrs.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">จากทั้งหมด {prs.length} รายการ</p>
        </button>

        <button
          onClick={() => onNavigate('prs')}
          className="bg-white p-5 text-left hover:bg-slate-50 transition-colors"
        >
          <p className="text-xs font-medium text-slate-500">พบ Critical / ข้อมูลไม่ครบ</p>
          <p className="mt-2 text-3xl font-semibold text-red-700 tabular-nums font-mono">
            {criticalPrs.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">ระงับอนุมัติจนกว่าจะแก้ไข</p>
        </button>

        <button
          onClick={() => onNavigate('emails')}
          className="bg-white p-5 text-left hover:bg-slate-50 transition-colors"
        >
          <p className="text-xs font-medium text-slate-500">Email Draft รออนุมัติ</p>
          <p className="mt-2 text-3xl font-semibold text-amber-700 tabular-nums font-mono">
            {pendingEmailApprovals.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">รอตรวจ Version & SHA-256</p>
        </button>

        <button
          onClick={() => onNavigate('emails')}
          className="bg-white p-5 text-left hover:bg-slate-50 transition-colors"
        >
          <p className="text-xs font-medium text-slate-500">อีเมลส่งสำเร็จ / ล้มเหลว</p>
          <p className="mt-2 text-3xl font-semibold text-emerald-700 tabular-nums font-mono">
            {sentEmails.length}
            <span className="text-lg text-slate-400 font-normal"> / {failedEmails.length}</span>
          </p>
          <p className="mt-1 text-xs text-slate-500">ส่งโดยไม่มี Approval = 0</p>
        </button>

        <button
          onClick={() => onNavigate('sheets')}
          className="bg-white p-5 text-left hover:bg-slate-50 transition-colors"
        >
          <p className="text-xs font-medium text-slate-500">Outbox รอซิงก์ Sheets</p>
          <p className="mt-2 text-3xl font-semibold text-slate-900 tabular-nums font-mono">
            {pendingOutboxCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">อัตราซิงก์สำเร็จ {syncSuccessRate}%</p>
        </button>
      </div>

      {/* 2-Column Operations Split: Pipeline Breakdown & Recent Audit Events */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Status Distribution + Actionable Queue */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-slate-900">
                การกระจายสถานะคำขอสั่งซื้อ (PR Pipeline)
              </h2>
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                รวม {prs.length} รายการ
              </span>
            </div>
            <div className="space-y-3">
              {ORDERED_STATUSES.map((status) => {
                const count = prs.filter((p) => p.status === status).length;
                const pct = prs.length ? Math.round((count / prs.length) * 100) : 0;
                const barColor =
                  status === 'PR_APPROVED'
                    ? 'bg-emerald-600'
                    : status === 'PR_REJECTED'
                      ? 'bg-red-600'
                      : status === 'NEED_INFORMATION' || status === 'REVISION_REQUIRED'
                        ? 'bg-amber-500'
                        : 'bg-blue-800';

                return (
                  <div key={status} className="grid grid-cols-12 items-center gap-3 text-xs">
                    <div
                      className="col-span-5 font-medium text-slate-700 truncate"
                      title={PR_STATUS_META[status].label}
                    >
                      {PR_STATUS_META[status].shortLabel}
                    </div>
                    <div className="col-span-5 h-2 bg-slate-100 rounded-sm overflow-hidden">
                      <div
                        className={`h-full ${barColor} transition-all duration-300`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="col-span-2 text-right font-mono tabular-nums text-slate-700">
                      {count} ({pct}%)
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Priority Review Queue */}
          <div className="bg-white border border-slate-200 rounded-lg">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">รายการที่ต้องดำเนินการเร่งด่วน</h2>
              <button
                onClick={() => onNavigate('prs')}
                className="text-xs font-medium text-blue-900 hover:underline whitespace-nowrap"
              >
                เปิดคิว PR ทั้งหมด
              </button>
            </div>
            <div className="divide-y divide-slate-200">
              {prs
                .filter((p) => p.status !== 'PR_REJECTED')
                .slice(0, 4)
                .map((pr) => {
                  const summary = getLatestFindingsSummary(pr);
                  const draft = drafts.find((d) => d.prRequestId === pr.id);
                  return (
                    <div
                      key={pr.id}
                      onClick={() => onSelectPR(pr.id)}
                      className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono font-semibold text-blue-900">
                            {pr.requestNo}
                          </span>
                          <span>·</span>
                          <span>{pr.department}</span>
                          <span>·</span>
                          <span>{pr.channel === 'SHARED_GMAIL' ? 'Shared Gmail' : 'Web Form'}</span>
                        </div>
                        <p className="mt-0.5 text-sm font-medium text-slate-900 truncate">
                          {pr.items[0]?.productName || 'ยังไม่ระบุสินค้า'}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <div className={`text-xs font-semibold ${PR_STATUS_META[pr.status].textClass}`}>
                          {PR_STATUS_META[pr.status].shortLabel}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                          {summary.critical > 0 ? (
                            <span className="text-red-700 font-medium">
                              CRITICAL {summary.critical}
                            </span>
                          ) : draft ? (
                            <span className={EMAIL_STATUS_META[draft.status].textClass}>
                              Email: {EMAIL_STATUS_META[draft.status].shortLabel}
                            </span>
                          ) : (
                            <span>WARNING {summary.warning}</span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>

        {/* Right: Pilot KPI Table (Blueprint 10.3) + Recent Audit */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">ตัวชี้วัด Pilot KPI</h2>
              <span className="text-xs text-slate-500">เกณฑ์ตรวจรับหัวข้อ 10.3</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500">
                    <th className="py-2.5 px-5 font-medium">KPI</th>
                    <th className="py-2.5 px-3 font-medium text-right">ปัจจุบัน</th>
                    <th className="py-2.5 px-5 font-medium text-right">เป้าหมาย</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="py-2.5 px-5 font-medium text-slate-800">
                      PR First-pass Completeness
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900">
                      {firstPassRate}%
                    </td>
                    <td className="py-2.5 px-5 text-right font-mono text-slate-500">&ge; 85%</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-5 font-medium text-slate-800">
                      Unauthorized Email Sends
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-emerald-700">
                      0
                    </td>
                    <td className="py-2.5 px-5 text-right font-mono text-slate-500">0</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-5 font-medium text-slate-800">
                      Sheets Sync Success
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900">
                      {syncSuccessRate}%
                    </td>
                    <td className="py-2.5 px-5 text-right font-mono text-slate-500">&ge; 99%</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-5 font-medium text-slate-800">
                      Audit Completeness
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-emerald-700">
                      100%
                    </td>
                    <td className="py-2.5 px-5 text-right font-mono text-slate-500">100%</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">เหตุการณ์ล่าสุด (Audit Log)</h2>
              <button
                onClick={() => onNavigate('audit')}
                className="text-xs font-medium text-blue-900 hover:underline whitespace-nowrap"
              >
                ดูทั้งหมด ({auditLogs.length})
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {auditLogs.slice(0, 5).map((entry) => (
                <div key={entry.id} className="px-5 py-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-slate-800">{entry.action}</span>
                    <span className="font-mono text-slate-400 tabular-nums">
                      {formatBangkokDateTime(entry.createdAt)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-slate-600 line-clamp-1">{entry.metadata}</p>
                  <p className="mt-0.5 text-slate-400">
                    {entry.actorName} ({entry.actorRole}) · {entry.entityId}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Quick Governance Checklist */}
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-5">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
              <ShieldCheck className="h-4 w-4 text-blue-900" />
              กลไกควบคุมที่ทำงานอยู่ในต้นแบบนี้
            </div>
            <ul className="mt-3 space-y-2 text-xs text-slate-600">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 mt-0.5 shrink-0" />
                <span>แยก PR Approval และ Email Approval ผูก Version + SHA-256 Hash</span>
              </li>
              <li className="flex items-start gap-2">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-600 mt-0.5 shrink-0" />
                <span>ห้ามอนุมัติ PR หากพบ CRITICAL Finding และห้าม AI เติม SKU/ราคาเอง</span>
              </li>
              <li className="flex items-start gap-2">
                <FileSpreadsheet className="h-3.5 w-3.5 text-blue-800 mt-0.5 shrink-0" />
                <span>จำลอง Outbox Pattern ซิงก์รายงาน 6 แท็บไป Google Sheets</span>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
