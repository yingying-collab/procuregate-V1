import React, { useMemo, useState } from 'react';
import { Search, Shield } from 'lucide-react';
import { AuditLogEntry } from '../types/procurement';
import { formatBangkokDateTime } from '../lib/workflowEngine';

interface AuditLogViewProps {
  auditLogs: AuditLogEntry[];
}

export const AuditLogView: React.FC<AuditLogViewProps> = ({ auditLogs }) => {
  const [query, setQuery] = useState('');
  const [entityFilter, setEntityFilter] = useState<string>('ALL');

  const filteredLogs = useMemo(() => {
    return auditLogs.filter((entry) => {
      if (entityFilter !== 'ALL' && entry.entityType !== entityFilter) return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        return (
          entry.action.toLowerCase().includes(q) ||
          entry.actorName.toLowerCase().includes(q) ||
          entry.entityId.toLowerCase().includes(q) ||
          entry.metadata.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [auditLogs, query, entityFilter]);

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <p className="text-xs font-medium text-slate-500">
          Append-Only Security Audit Trail · Blueprint Section 9.2
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
          บันทึกการตรวจสอบย้อนหลัง (Audit Log)
        </h1>
        <p className="mt-1 text-xs text-slate-600">
          บันทึกทุกเหตุการณ์สำคัญพร้อมผู้กระทำ บทบาท เวลา (Asia/Bangkok) และหลักฐาน — ไม่สามารถแก้ไขหรือลบจากหน้าใช้งานทั่วไป
        </p>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {[
            { value: 'ALL', label: 'ทั้งหมด' },
            { value: 'PR', label: 'PR Workflow' },
            { value: 'EMAIL_DRAFT', label: 'Email Approval & Send' },
            { value: 'USER_ACCOUNT', label: 'Login & RBAC' },
            { value: 'GMAIL_INTAKE', label: 'Gmail Intake' },
            { value: 'SHEETS_SYNC', label: 'Sheets Sync' },
          ].map((opt) => (
            <button
              key={opt.value}
              onClick={() => setEntityFilter(opt.value)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                entityFilter === opt.value
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ค้นหา Event, เลข PR, ผู้ดำเนินการ..."
            className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-xs focus:border-blue-800 focus:outline-none"
          />
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500">
                <th className="py-3 px-5 font-medium">วัน-เวลา (Asia/Bangkok)</th>
                <th className="py-3 px-4 font-medium">เหตุการณ์ (Action)</th>
                <th className="py-3 px-4 font-medium">ผู้ดำเนินการ (Actor)</th>
                <th className="py-3 px-4 font-medium">เอกสารอ้างอิง</th>
                <th className="py-3 px-5 font-medium">รายละเอียด</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredLogs.map((entry) => (
                <tr key={entry.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-5 font-mono text-slate-500 tabular-nums whitespace-nowrap">
                    {formatBangkokDateTime(entry.createdAt)}
                  </td>
                  <td className="py-3 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                    {entry.action}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <span className="font-medium text-slate-900">{entry.actorName}</span>
                    <span className="ml-1.5 text-slate-500 font-mono text-[11px]">
                      ({entry.actorRole})
                    </span>
                  </td>
                  <td className="py-3 px-4 font-mono text-blue-900 whitespace-nowrap">
                    {entry.entityId}
                  </td>
                  <td className="py-3 px-5 text-slate-700">{entry.metadata}</td>
                </tr>
              ))}
              {filteredLogs.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-500">
                    <Shield className="h-6 w-6 mx-auto text-slate-300 mb-2" />
                    ไม่พบประวัติ Audit Log ตามเงื่อนไขค้นหา
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
