import React, { useState } from 'react';
import { Download, FileSpreadsheet, RefreshCw } from 'lucide-react';
import {
  ApprovalRecord,
  EmailDraft,
  OutboxEvent,
  PRRequest,
  SyncLogEntry,
} from '../types/procurement';
import { formatBangkokDateTime } from '../lib/workflowEngine';

interface SheetsReportingViewProps {
  prs: PRRequest[];
  drafts: EmailDraft[];
  approvals: ApprovalRecord[];
  outbox: OutboxEvent[];
  syncLogs: SyncLogEntry[];
  onSyncOutbox: () => void;
}

type SheetTab =
  | 'PR_Register'
  | 'PR_Items'
  | 'Screening_Log'
  | 'Approval_Log'
  | 'Email_Log'
  | 'Sync_Log';

const SHEET_TABS: SheetTab[] = [
  'PR_Register',
  'PR_Items',
  'Screening_Log',
  'Approval_Log',
  'Email_Log',
  'Sync_Log',
];

function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join(
    '\n',
  );
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export const SheetsReportingView: React.FC<SheetsReportingViewProps> = ({
  prs,
  drafts,
  approvals,
  outbox,
  syncLogs,
  onSyncOutbox,
}) => {
  const [activeTab, setActiveTab] = useState<SheetTab>('PR_Register');
  const pendingCount = outbox.filter((o) => o.status === 'PENDING').length;

  const getTabTableData = (): { headers: string[]; rows: Array<Array<string | number>> } => {
    switch (activeTab) {
      case 'PR_Register':
        return {
          headers: [
            'PR No.',
            'Created Date',
            'Requester',
            'Department',
            'Channel',
            'Supplier',
            'Required Date',
            'Status',
            'Admin Owner',
          ],
          rows: prs.map((p) => [
            p.requestNo,
            formatBangkokDateTime(p.createdAt),
            p.requesterName,
            p.department,
            p.channel,
            p.supplier || '-',
            p.requiredDate || '-',
            p.status,
            p.adminOwnerName,
          ]),
        };
      case 'PR_Items':
        return {
          headers: [
            'PR No.',
            'Line No.',
            'SKU',
            'Product Name',
            'Quantity',
            'Unit',
            'Estimated Price',
            'Currency',
          ],
          rows: prs.flatMap((p) =>
            p.items.map((item, idx) => [
              p.requestNo,
              idx + 1,
              item.sku || 'UNVERIFIED',
              item.productName,
              item.quantity,
              item.unit,
              item.estimatedPrice ?? '-',
              item.currency,
            ]),
          ),
        };
      case 'Screening_Log':
        return {
          headers: [
            'PR No.',
            'Screening Time',
            'Engine / Model',
            'Passed',
            'Finding Count',
            'Finding Summary',
          ],
          rows: prs.flatMap((p) =>
            p.screeningResults.map((sr) => [
              p.requestNo,
              formatBangkokDateTime(sr.screenedAt),
              sr.model ? `${sr.engine} (${sr.model})` : sr.engine,
              sr.passed ? 'PASSED' : 'BLOCKED',
              sr.findings.length,
              sr.summary,
            ]),
          ),
        };
      case 'Approval_Log':
        return {
          headers: [
            'PR No. / Draft ID',
            'Entity Type',
            'Decision',
            'Approver',
            'Timestamp',
            'Version',
            'Comments',
          ],
          rows: approvals.map((a) => [
            a.entityType === 'EMAIL_DRAFT' ? `${a.prNo} (${a.entityId})` : a.prNo,
            a.entityType,
            a.decision,
            `${a.approverName} (${a.approverRole})`,
            formatBangkokDateTime(a.timestamp),
            a.approvedVersion ? `v${a.approvedVersion}` : '-',
            a.comments,
          ]),
        };
      case 'Email_Log':
        return {
          headers: [
            'PR No.',
            'Draft Version',
            'To',
            'Subject',
            'Status',
            'Gmail Message ID',
            'Sent Time',
            'Error',
          ],
          rows: drafts.map((d) => [
            d.prNo,
            `v${d.version}`,
            d.to || '-',
            d.subject,
            d.status,
            d.gmailMessageId || '-',
            d.sentAt ? formatBangkokDateTime(d.sentAt) : '-',
            d.lastError || '-',
          ]),
        };
      case 'Sync_Log':
        return {
          headers: ['Record ID', 'Integration', 'Sync Time', 'Result', 'Attempts', 'Error Message'],
          rows: syncLogs.map((s) => [
            s.recordId,
            s.integration,
            formatBangkokDateTime(s.syncTime),
            s.result,
            s.attempts,
            s.errorMessage,
          ]),
        };
    }
  };

  const { headers, rows } = getTabTableData();

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-5">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Google Sheets Reporting Projection (Outbox Pattern) · Blueprint Section 8.3
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            ทะเบียนรายงาน Google Sheets (6 แท็บ)
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            PostgreSQL เป็น Source of Truth หลัก — รายงานด้านล่างสะท้อนโครงสร้าง Workbook ที่ Worker ซิงก์ผ่าน Outbox
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={() => downloadCsv(`${activeTab}.csv`, headers, rows)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            ส่งออก CSV ({activeTab})
          </button>
          <button
            onClick={onSyncOutbox}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            ซิงก์ Outbox ({pendingCount} รอส่ง)
          </button>
        </div>
      </div>

      {/* Sheet Tab Switcher */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
        {SHEET_TABS.map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === tab
                ? 'bg-white text-blue-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            {tab}
          </button>
        ))}
      </div>

      {/* Spreadsheet Grid */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                {headers.map((h) => (
                  <th
                    key={h}
                    className="py-2.5 px-4 font-semibold whitespace-nowrap border-r border-slate-200 last:border-r-0"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={headers.length} className="py-8 text-center text-slate-500">
                    ยังไม่มีข้อมูลในแท็บ {activeTab}
                  </td>
                </tr>
              ) : (
                rows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-slate-50/80">
                    {row.map((cell, cIdx) => (
                      <td
                        key={cIdx}
                        className="py-2.5 px-4 text-slate-800 border-r border-slate-100 last:border-r-0 max-w-xs truncate font-mono tabular-nums"
                        title={String(cell)}
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
