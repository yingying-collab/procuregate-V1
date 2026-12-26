import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  Clock,
  KeyRound,
  Lock,
  Mail,
  UserPlus,
} from 'lucide-react';
import { UserProfile, UserRole } from '../types/procurement';
import { apiUrl } from '../lib/api';

interface LoginViewProps {
  onAuthenticated: (token: string, user: UserProfile, loginMethod: string) => void;
}

interface AuthStatusPayload {
  initialSetupRequired: boolean;
  seededAccounts: Array<{
    email: string;
    displayName: string;
    role: UserRole;
    department: string;
    mfaEnabled: boolean;
  }>;
}

const ROLE_DESCRIPTIONS: Array<{
  role: UserRole;
  email: string;
  title: string;
  access: string;
  restriction: string;
}> = [
  {
    role: 'USER',
    email: 'karn.w@company.co.th',
    title: 'ผู้ขอซื้อ (Requester)',
    access: 'สร้าง PR, ดูและแก้ไขเฉพาะ PR ของตนเอง, แชตถามสถานะของตน',
    restriction: 'อนุมัติ PR/Email และดูรายงานรวมไม่ได้',
  },
  {
    role: 'ADMIN',
    email: 'suvimol.k@company.co.th',
    title: 'ฝ่ายจัดซื้อ (Purchasing)',
    access: 'ตรวจ PR ทั้งหมด, รัน AI Screening, อนุมัติ/ปฏิเสธ PR, จัดทำ Draft, อนุมัติผู้ใช้ใหม่',
    restriction: 'หากเปิด SoD จะอนุมัติ Email เองไม่ได้',
  },
  {
    role: 'EMAIL_APPROVER',
    email: 'thanakorn.r@company.co.th',
    title: 'ผู้อนุมัติอีเมล',
    access: 'ตรวจและอนุมัติ Email Draft ผูก SHA-256 Hash, สั่งส่งผ่าน Gate',
    restriction: 'อนุมัติได้เฉพาะฉบับที่ตรง Hash เท่านั้น',
  },
  {
    role: 'SUPER_ADMIN',
    email: 'admin.sec@company.co.th',
    title: 'ผู้ดูแลระบบ',
    access: 'อนุมัติผู้ใช้งานทุกบทบาท กำหนดสิทธิ์ ระงับบัญชี และดู Audit Log ทั้งระบบ',
    restriction: 'สำหรับจัดการผู้ใช้งานและสิทธิ์ระบบ (ไม่ใช้ทำงานจัดซื้อประจำ)',
  },
];

export const LoginView: React.FC<LoginViewProps> = ({ onAuthenticated }) => {
  const [authStatus, setAuthStatus] = useState<AuthStatusPayload | null>(null);
  const [mode, setMode] = useState<'login' | 'register' | 'register_submitted'>('login');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [setupDoneNotice, setSetupDoneNotice] = useState<string | null>(null);

  // Single Email + Password Login state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // First-run initial password setup (only shown when env passcode is unset and not yet claimed)
  const [initPassword, setInitPassword] = useState('');
  const [initConfirm, setInitConfirm] = useState('');

  // Registration Request state (requires Admin approval)
  const [regName, setRegName] = useState('');
  const [regDept, setRegDept] = useState('ฝ่ายวิศวกรรม');
  const [regEmail, setRegEmail] = useState('');
  const [regRole, setRegRole] = useState<UserRole>('USER');
  const [regPassword, setRegPassword] = useState('');
  const [regReason, setRegReason] = useState('');
  const [submittedEmail, setSubmittedEmail] = useState('');

  const loadAuthStatus = async () => {
    try {
      const resp = await fetch(apiUrl('/api/v1/auth/status'));
      const json = await resp.json();
      if (resp.ok && json.data) {
        setAuthStatus(json.data);
      }
    } catch {
      setErrorMsg('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ยืนยันตัวตนได้');
    }
  };

  useEffect(() => {
    loadAuthStatus();
  }, []);

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const resp = await fetch(apiUrl('/api/v1/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const json = await resp.json();
      if (!resp.ok || json.error) {
        throw new Error(json.error?.message || 'อีเมลหรือรหัสผ่านไม่ถูกต้อง');
      }

      onAuthenticated(json.data.token, json.data.user, 'EMAIL_PASSWORD');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'เข้าสู่ระบบไม่สำเร็จ');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetupInitialPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (initPassword.length < 8) {
      setErrorMsg('รหัสผ่านเริ่มต้นต้องมีความยาวอย่างน้อย 8 ตัวอักษร');
      return;
    }
    if (initPassword !== initConfirm) {
      setErrorMsg('รหัสผ่านและยืนยันรหัสผ่านไม่ตรงกัน');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const resp = await fetch(apiUrl('/api/v1/auth/setup-initial'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: initPassword }),
      });
      const json = await resp.json();
      if (!resp.ok || json.error) {
        throw new Error(json.error?.message || 'ไม่สามารถตั้งรหัสผ่านเริ่มต้นได้');
      }
      setPassword(initPassword);
      if (!email) setEmail('suvimol.k@company.co.th');
      setInitPassword('');
      setInitConfirm('');
      setSetupDoneNotice(
        'ตั้งรหัสผ่านเริ่มต้นเรียบร้อยแล้ว สามารถเลือกอีเมลตามบทบาททางซ้ายและกด "เข้าสู่ระบบ" ได้ทันที',
      );
      await loadAuthStatus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการตั้งรหัสผ่านเริ่มต้น');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const resp = await fetch(apiUrl('/api/v1/auth/register'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName: regName,
          department: regDept,
          email: regEmail,
          requestedRole: regRole,
          password: regPassword,
          reason: regReason,
        }),
      });
      const json = await resp.json();
      if (!resp.ok || json.error) {
        throw new Error(json.error?.message || 'ไม่สามารถส่งคำขอลงทะเบียนได้');
      }
      setSubmittedEmail(regEmail.trim().toLowerCase());
      setRegName('');
      setRegEmail('');
      setRegPassword('');
      setRegReason('');
      setMode('register_submitted');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ส่งคำขอลงทะเบียนไม่สำเร็จ');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Minimal Institutional Top Bar */}
      <header className="h-16 bg-white border-b border-slate-200 px-6 lg:px-10 flex items-center justify-between">
        <span className="text-lg font-bold tracking-tight text-slate-900 font-display">
          ProcureGate
        </span>
        <span className="text-xs text-slate-500">
          PR Screening &amp; Procurement Email Automation
        </span>
      </header>

      {/* Main Split Workspace */}
      <main className="flex-1 w-full max-w-[1200px] mx-auto px-6 py-10 lg:py-14 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left Column: Context & RBAC Permission Matrix */}
        <section className="lg:col-span-6 space-y-6">
          <div>
            <p className="text-xs font-medium text-blue-900">
              การยืนยันตัวตนและแยกสิทธิ์การเข้าถึง (RBAC)
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900 text-balance">
              เข้าสู่ระบบจัดการคำขอสั่งซื้อและอนุมัติอีเมลจัดซื้อ
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              เข้าสู่ระบบด้วย <strong>อีเมลและรหัสผ่าน</strong> เพื่อแยกสิทธิ์การทำงานตามบทบาท
              โดยผู้ใช้งานใหม่ต้องผ่านการอนุมัติจากแอดมินก่อนเปิดใช้งาน
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold text-slate-900">
                ตารางแยกสิทธิ์การใช้งานตามบทบาท (Blueprint หัวข้อ 2.3)
              </h2>
              <span className="text-[11px] text-slate-500">คลิกเพื่อกรอกอีเมล</span>
            </div>
            <div className="divide-y divide-slate-200">
              {ROLE_DESCRIPTIONS.map((item) => (
                <button
                  key={item.role}
                  type="button"
                  onClick={() => {
                    setEmail(item.email);
                    setMode('login');
                    setErrorMsg(null);
                  }}
                  className="w-full text-left px-5 py-3.5 text-xs hover:bg-slate-50 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">{item.title}</span>
                    <span className="font-mono font-semibold text-blue-900">{item.role}</span>
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-slate-500">{item.email}</div>
                  <p className="mt-1 text-slate-700">{item.access}</p>
                  <p className="mt-0.5 text-slate-500">ข้อจำกัด: {item.restriction}</p>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Right Column: Single-Screen Email + Password Login Card */}
        <section className="lg:col-span-6">
          <div className="bg-white border border-slate-200 rounded-lg p-6 sm:p-8 space-y-6">
            {mode === 'register_submitted' ? (
              /* Pending Admin Approval Confirmation */
              <div className="space-y-5">
                <div className="flex items-start gap-3">
                  <Clock className="h-6 w-6 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">
                      ส่งคำขอลงทะเบียนเรียบร้อยแล้ว
                    </h2>
                    <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                      ระบบได้รับคำขอลงทะเบียนสำหรับอีเมล{' '}
                      <span className="font-mono font-semibold text-slate-900">{submittedEmail}</span>{' '}
                      แล้ว บัญชีจะยังไม่สามารถเข้าสู่ระบบได้จนกว่า{' '}
                      <strong>แอดมิน (ADMIN / SUPER_ADMIN)</strong> จะตรวจสอบและอนุมัติสิทธิ์ให้
                    </p>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700 space-y-1">
                  <div className="font-semibold text-slate-900">ขั้นตอนถัดไปสำหรับทดสอบ</div>
                  <p>
                    เข้าสู่ระบบด้วยบัญชี <strong>ADMIN</strong> (suvimol.k@company.co.th) หรือ{' '}
                    <strong>SUPER_ADMIN</strong> (admin.sec@company.co.th) แล้วไปที่เมนู{' '}
                    <strong>จัดการผู้ใช้งาน (RBAC)</strong> เพื่อกดอนุมัติบัญชีนี้
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setEmail(submittedEmail);
                    setPassword('');
                    setErrorMsg(null);
                    setMode('login');
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-800"
                >
                  กลับไปหน้าเข้าสู่ระบบ
                </button>
              </div>
            ) : mode === 'register' ? (
              /* New User Registration Request Form (Pending Admin Approval) */
              <form onSubmit={handleRegisterSubmit} className="space-y-4 text-sm">
                <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">
                      ลงทะเบียนผู้ใช้งานใหม่ (ขออนุมัติจากแอดมิน)
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      กรอกข้อมูลผู้ใช้งานเพื่อส่งคำขอให้แอดมินพิจารณาอนุมัติสิทธิ์ก่อนเปิดใช้งาน
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setErrorMsg(null);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    กลับหน้า Login
                  </button>
                </div>

                {errorMsg && (
                  <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                    {errorMsg}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      ชื่อ-นามสกุล *
                    </label>
                    <input
                      required
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="เช่น สมหญิง ใจดี"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-800 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      แผนก / หน่วยงาน *
                    </label>
                    <input
                      required
                      value={regDept}
                      onChange={(e) => setRegDept(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-800 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      อีเมลสำหรับเข้าสู่ระบบ *
                    </label>
                    <input
                      type="email"
                      required
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="name@company.co.th"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-800 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      บทบาทที่ขอใช้งาน *
                    </label>
                    <select
                      value={regRole}
                      onChange={(e) => setRegRole(e.target.value as UserRole)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-800 focus:outline-none"
                    >
                      <option value="USER">USER — ผู้ขอซื้อ (Requester)</option>
                      <option value="ADMIN">ADMIN — ฝ่ายจัดซื้อ (Purchasing)</option>
                      <option value="EMAIL_APPROVER">EMAIL_APPROVER — ผู้อนุมัติอีเมล</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    กำหนดรหัสผ่าน (อย่างน้อย 8 ตัวอักษร) *
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="กรอกรหัสผ่านสำหรับใช้งานหลังได้รับอนุมัติ"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    เหตุผล / หน้าที่รับผิดชอบ (สำหรับแอดมินพิจารณาอนุมัติ)
                  </label>
                  <textarea
                    rows={2}
                    value={regReason}
                    onChange={(e) => setRegReason(e.target.value)}
                    placeholder="เช่น ผู้ประสานงานจัดซื้อประจำฝ่ายผลิต ต้องการส่งคำขอ PR และติดตามสถานะ"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-800 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50"
                >
                  <UserPlus className="h-4 w-4" />
                  {submitting ? 'กำลังส่งคำขอ...' : 'ส่งคำขอลงทะเบียนเพื่อรอแอดมินอนุมัติ'}
                </button>
              </form>
            ) : (
              /* Single Clean Email + Password Login Form */
              <div className="space-y-6">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">เข้าสู่ระบบ ProcureGate</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    กรอกอีเมลและรหัสผ่านของคุณเพื่อเข้าสู่ระบบตามสิทธิ์ผู้ใช้งาน
                  </p>
                </div>

                {setupDoneNotice && (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                    {setupDoneNotice}
                  </div>
                )}

                {errorMsg && (
                  <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                    {errorMsg}
                  </div>
                )}

                <form onSubmit={handlePasswordLogin} className="space-y-4 text-sm">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      อีเมลผู้ใช้งาน (Email)
                    </label>
                    <div className="relative">
                      <Mail className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@company.co.th"
                        className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2.5 text-sm focus:border-blue-800 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      รหัสผ่าน (Password)
                    </label>
                    <div className="relative">
                      <Lock className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="กรอกรหัสผ่านของคุณ"
                        className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2.5 text-sm focus:border-blue-800 focus:outline-none"
                      />
                    </div>

                    {/* Registration request link positioned directly below password field */}
                    <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-500">ต้องการเพิ่มผู้ใช้งานใหม่?</span>
                      <button
                        type="button"
                        onClick={() => {
                          setMode('register');
                          setErrorMsg(null);
                          setSetupDoneNotice(null);
                        }}
                        className="font-medium text-blue-900 hover:text-blue-700 hover:underline whitespace-nowrap"
                      >
                        ลงทะเบียนใหม่เพื่อขออนุมัติจากแอดมิน
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50 transition-colors"
                  >
                    <KeyRound className="h-4 w-4" />
                    {submitting ? 'กำลังตรวจสอบ...' : 'เข้าสู่ระบบ'}
                  </button>
                </form>

                {/* One-time First-Run Password Setup for Seeded Accounts when Env Secret is unset */}
                {authStatus?.initialSetupRequired && (
                  <form
                    onSubmit={handleSetupInitialPassword}
                    className="pt-5 border-t border-slate-200 space-y-3 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-slate-900">
                        ตั้งรหัสผ่านเริ่มต้นสำหรับบัญชีทดสอบทั้ง 4 บทบาท (ครั้งแรกเท่านั้น)
                      </div>
                      <p className="mt-0.5 text-slate-600">
                        กำหนดรหัสผ่านอย่างน้อย 8 ตัวอักษรเพื่อเปิดใช้งานบัญชีต้นแบบ (USER, ADMIN, EMAIL_APPROVER, SUPER_ADMIN) หรือตั้งค่าผ่าน ADMIN_BOOTSTRAP_PASSCODE ใน Secrets
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={initPassword}
                        onChange={(e) => setInitPassword(e.target.value)}
                        placeholder="ตั้งรหัสผ่านเริ่มต้น (8+ ตัว)"
                        className="rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-800 focus:outline-none"
                      />
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={initConfirm}
                        onChange={(e) => setInitConfirm(e.target.value)}
                        placeholder="ยืนยันรหัสผ่านอีกครั้ง"
                        className="rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-800 focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full rounded-lg border border-blue-900 bg-white px-4 py-2 text-xs font-medium text-blue-900 hover:bg-blue-50 disabled:opacity-50"
                    >
                      บันทึกและเปิดใช้งานบัญชีต้นแบบ
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
};
