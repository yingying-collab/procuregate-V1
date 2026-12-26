import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, RefreshCw, Shield, Users, XCircle } from 'lucide-react';
import { UserProfile, UserRole } from '../types/procurement';
import { formatBangkokDateTime } from '../lib/workflowEngine';
import { apiUrl } from '../lib/api';

interface UserManagementViewProps {
  authToken: string;
  currentUser: UserProfile;
  onRoleChanged: (targetUser: UserProfile, detail: string) => void;
}

const ALL_ROLES: UserRole[] = ['USER', 'ADMIN', 'EMAIL_APPROVER', 'SUPER_ADMIN'];

export const UserManagementView: React.FC<UserManagementViewProps> = ({
  authToken,
  currentUser,
  onRoleChanged,
}) => {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [pendingRoleSelection, setPendingRoleSelection] = useState<Record<string, UserRole>>({});

  const isSuperAdmin = currentUser.role === 'SUPER_ADMIN';

  const loadUsers = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const resp = await fetch(apiUrl('/api/v1/admin/users'), {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const json = await resp.json();
      if (!resp.ok || json.error) {
        throw new Error(json.error?.message || 'ไม่สามารถโหลดรายชื่อผู้ใช้งานได้');
      }
      const list: UserProfile[] = json.data.users || [];
      setUsers(list);
      const defaults: Record<string, UserRole> = {};
      list
        .filter((u) => u.approvalStatus === 'PENDING_APPROVAL')
        .forEach((u) => {
          defaults[u.id] = isSuperAdmin ? u.requestedRole || 'USER' : 'USER';
        });
      setPendingRoleSelection(defaults);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการโหลดข้อมูลผู้ใช้');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, [authToken]);

  const handleRegistrationDecision = async (
    userId: string,
    decision: 'APPROVE' | 'REJECT',
  ) => {
    setUpdatingId(userId);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const assignedRole = isSuperAdmin ? pendingRoleSelection[userId] || 'USER' : 'USER';
      const resp = await fetch(apiUrl(`/api/v1/admin/users/${encodeURIComponent(userId)}/decision`), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ decision, assignedRole }),
      });
      const json = await resp.json();
      if (!resp.ok || json.error) {
        throw new Error(json.error?.message || 'ไม่สามารถดำเนินการคำขอลงทะเบียนได้');
      }
      const updated: UserProfile = json.data.user;
      setUsers((prev) => prev.map((u) => (u.id === userId ? updated : u)));
      const detail =
        decision === 'APPROVE'
          ? `อนุมัติคำขอลงทะเบียนผู้ใช้ใหม่และกำหนดบทบาท ${updated.role}`
          : 'ปฏิเสธคำขอลงทะเบียนผู้ใช้งานใหม่';
      onRoleChanged(updated, detail);
      setNoticeMsg(
        decision === 'APPROVE'
          ? `อนุมัติบัญชี ${updated.email} (บทบาท ${updated.role}) เรียบร้อยแล้ว สามารถเข้าสู่ระบบได้ทันที`
          : `ปฏิเสธคำขอลงทะเบียนของ ${updated.email} เรียบร้อยแล้ว`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ดำเนินการไม่สำเร็จ');
    } finally {
      setUpdatingId(null);
    }
  };

  const updateUser = async (userId: string, patch: { role?: UserRole; active?: boolean }) => {
    setUpdatingId(userId);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const resp = await fetch(apiUrl(`/api/v1/admin/users/${encodeURIComponent(userId)}`), {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(patch),
      });
      const json = await resp.json();
      if (!resp.ok || json.error) {
        throw new Error(json.error?.message || 'ไม่สามารถอัปเดตสิทธิ์ผู้ใช้งานได้');
      }
      const updated: UserProfile = json.data.user;
      setUsers((prev) => prev.map((u) => (u.id === userId ? updated : u)));
      const detail = patch.role
        ? `เปลี่ยนบทบาทเป็น ${patch.role}`
        : `เปลี่ยนสถานะบัญชีเป็น ${patch.active ? 'เปิดใช้งาน' : 'ระงับสิทธิ์และยกเลิกเซสชัน'}`;
      onRoleChanged(updated, detail);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'อัปเดตสิทธิ์ไม่สำเร็จ');
    } finally {
      setUpdatingId(null);
    }
  };

  const pendingUsers = users.filter((u) => u.approvalStatus === 'PENDING_APPROVAL');
  const existingUsers = users.filter((u) => u.approvalStatus !== 'PENDING_APPROVAL');

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-5">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Access Control &amp; Registration Approval · {currentUser.role}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            อนุมัติผู้ใช้งานใหม่และจัดการสิทธิ์ (RBAC)
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            ตรวจสอบคำขอลงทะเบียนผู้ใช้งานใหม่ก่อนเปิดสิทธิ์เข้าใช้งาน และจัดการบทบาทในระบบ
          </p>
        </div>

        <button
          onClick={loadUsers}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          รีเฟรชรายชื่อ
        </button>
      </div>

      {noticeMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900">
          {noticeMsg}
        </div>
      )}

      {errorMsg && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
          {errorMsg}
        </div>
      )}

      {/* Pending Registration Approvals Section */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-amber-600" />
            <h2 className="text-sm font-semibold text-slate-900">
              คำขอลงทะเบียนผู้ใช้งานรออนุมัติ ({pendingUsers.length})
            </h2>
          </div>
          {!isSuperAdmin && (
            <span className="text-xs text-slate-500">
              สิทธิ์ ADMIN อนุมัติได้เฉพาะบทบาท USER (สิทธิ์สูงกว่าให้ SUPER_ADMIN อนุมัติ)
            </span>
          )}
        </div>

        {pendingUsers.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            ไม่มีคำขอลงทะเบียนผู้ใช้งานที่รออนุมัติในขณะนี้
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {pendingUsers.map((u) => {
              const isBusy = updatingId === u.id;
              return (
                <div
                  key={u.id}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-slate-900">{u.displayName}</span>
                      <span className="text-slate-300">·</span>
                      <span className="font-mono text-slate-700">{u.email}</span>
                      <span className="text-slate-300">·</span>
                      <span className="text-slate-600">{u.department}</span>
                    </div>
                    <div className="text-slate-600">
                      บทบาทที่ขอ:{' '}
                      <span className="font-mono font-semibold text-blue-900">
                        {u.requestedRole || 'USER'}
                      </span>
                      {u.createdAt && (
                        <>
                          <span className="mx-1.5 text-slate-300">·</span>
                          <span className="font-mono text-slate-500">
                            ส่งคำขอเมื่อ {formatBangkokDateTime(u.createdAt)}
                          </span>
                        </>
                      )}
                    </div>
                    {u.registrationReason && (
                      <p className="text-slate-700 bg-slate-50 border border-slate-200 rounded px-3 py-2 mt-1.5">
                        เหตุผล: {u.registrationReason}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    {isSuperAdmin ? (
                      <select
                        value={pendingRoleSelection[u.id] || u.requestedRole || 'USER'}
                        onChange={(e) =>
                          setPendingRoleSelection((prev) => ({
                            ...prev,
                            [u.id]: e.target.value as UserRole,
                          }))
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-xs text-slate-900"
                      >
                        {ALL_ROLES.map((r) => (
                          <option key={r} value={r}>
                            อนุมัติเป็น {r}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="font-mono text-xs text-slate-600 px-2">สิทธิ์: USER</span>
                    )}

                    <button
                      disabled={isBusy}
                      onClick={() => handleRegistrationDecision(u.id, 'APPROVE')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      อนุมัติบัญชี
                    </button>

                    <button
                      disabled={isBusy}
                      onClick={() => handleRegistrationDecision(u.id, 'REJECT')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3.5 py-2 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 whitespace-nowrap"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      ปฏิเสธ
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* All Registered Accounts Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">
            รายชื่อบัญชีผู้ใช้งานในระบบ ({existingUsers.length})
          </h2>
        </div>

        {loading ? (
          <div className="p-10 text-center text-xs text-slate-500">กำลังโหลดข้อมูลผู้ใช้งาน...</div>
        ) : existingUsers.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            <Users className="h-6 w-6 mx-auto text-slate-300 mb-2" />
            ไม่พบบัญชีผู้ใช้งาน
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500">
                  <th className="py-3 px-5 font-medium">ผู้ใช้งาน</th>
                  <th className="py-3 px-4 font-medium">แผนก</th>
                  <th className="py-3 px-4 font-medium">สถานะอนุมัติ</th>
                  <th className="py-3 px-4 font-medium">บทบาท (Role)</th>
                  <th className="py-3 px-5 font-medium text-right">การจัดการบัญชี</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {existingUsers.map((u) => {
                  const isSelf = u.id === currentUser.id;
                  const isBusy = updatingId === u.id;
                  const isRejected = u.approvalStatus === 'REJECTED';
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-5">
                        <div className="font-medium text-slate-900">
                          {u.displayName}
                          {isSelf && (
                            <span className="ml-1.5 text-[11px] font-normal text-blue-900">
                              (บัญชีปัจจุบัน)
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 mt-0.5">{u.email}</div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-700 whitespace-nowrap">
                        {u.department}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={
                            isRejected
                              ? 'text-red-700 font-medium'
                              : 'text-emerald-700 font-medium'
                          }
                        >
                          {isRejected ? 'ปฏิเสธแล้ว' : 'อนุมัติแล้ว'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {isSuperAdmin && !isRejected ? (
                          <select
                            value={u.role}
                            disabled={isSelf || isBusy}
                            onChange={(e) => updateUser(u.id, { role: e.target.value as UserRole })}
                            className="rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 disabled:bg-slate-100 disabled:text-slate-500"
                          >
                            {ALL_ROLES.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="font-mono font-semibold text-slate-800">{u.role}</span>
                        )}
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        {isSuperAdmin && !isRejected ? (
                          <button
                            disabled={isSelf || isBusy}
                            onClick={() => updateUser(u.id, { active: !(u.active ?? true) })}
                            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                              u.active !== false
                                ? 'border-emerald-300 text-emerald-800 hover:bg-emerald-50'
                                : 'border-red-300 text-red-700 hover:bg-red-50'
                            }`}
                          >
                            {u.active !== false ? 'ใช้งานอยู่ (คลิกระงับ)' : 'ถูกระงับ (คลิกเปิด)'}
                          </button>
                        ) : (
                          <span className="text-slate-500">
                            {isRejected ? 'ไม่ได้รับอนุมัติ' : u.active !== false ? 'ใช้งานอยู่' : 'ถูกระงับ'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600 flex items-start gap-2.5">
        <Shield className="h-4 w-4 text-blue-900 shrink-0 mt-0.5" />
        <span>
          ทุกการอนุมัติ ปฏิเสธ เปลี่ยนบทบาท หรือระงับบัญชี จะบันทึกเหตุการณ์{' '}
          <span className="font-mono">ROLE_CHANGED</span> ลงใน Audit Log และยกเลิก Session Token ของบัญชีที่ถูกระงับทันที
        </span>
      </div>
    </div>
  );
};
