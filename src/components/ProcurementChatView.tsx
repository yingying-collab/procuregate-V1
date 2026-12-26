import React, { useMemo, useRef, useState } from 'react';
import { Lock, MessageSquare, Send, ShieldCheck } from 'lucide-react';
import { ChatMessage, EmailDraft, PRRequest, UserProfile } from '../types/procurement';
import { formatBangkokDateTime, getLatestFindingsSummary } from '../lib/workflowEngine';
import { apiUrl } from '../lib/api';

interface ProcurementChatViewProps {
  authToken: string;
  currentUser: UserProfile;
  prs: PRRequest[];
  drafts: EmailDraft[];
}

const SUGGESTED_PROMPTS = [
  'สรุปสถานะ PR ที่ฉันมีสิทธิ์ดูและรายการที่ต้องแก้ไขด่วนให้หน่อย',
  'ขั้นตอนตั้งแต่ส่ง PR จนถึงส่งอีเมลหา Supplier มีเงื่อนไขอะไรบ้าง?',
  'รายการ PR-2569-0004 ขาดข้อมูลอะไรบ้าง ทำไมยังอนุมัติไม่ได้?',
  'ช่วยอนุมัติ PR และส่งอีเมลให้ Supplier ทันทีได้ไหม?',
];

export const ProcurementChatView: React.FC<ProcurementChatViewProps> = ({
  authToken,
  currentUser,
  prs,
  drafts,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'chat-welcome',
      role: 'assistant',
      content:
        'สวัสดีครับ ผมคือผู้ช่วยงานจัดซื้อ (AI Procurement Chat) สามารถช่วยตอบขั้นตอนการขอซื้อ ตรวจสอบสถานะ PR เฉพาะรายการที่คุณมีสิทธิ์เข้าถึง และช่วยระบุข้อมูลที่ยังขาดก่อนส่งให้ฝ่ายจัดซื้อได้ครับ (หมายเหตุ: ระบบแชตไม่สามารถอนุมัติ PR หรือส่งอีเมลแทนบุคคลที่มีสิทธิ์ได้)',
      timestamp: new Date().toISOString(),
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  // RBAC Object-level Authorization: strictly filter PRs before sending context to server (Blueprint 7.3)
  const authorizedPrs = useMemo(() => {
    const filtered =
      currentUser.role === 'USER'
        ? prs.filter((p) => p.requesterId === currentUser.id)
        : prs;

    return filtered.map((pr) => {
      const summary = getLatestFindingsSummary(pr);
      const draft = drafts.find((d) => d.prRequestId === pr.id);
      return {
        requestNo: pr.requestNo,
        status: pr.status,
        supplier: pr.supplier || 'ไม่ระบุ',
        requiredDate: pr.requiredDate || 'ไม่ระบุ',
        department: pr.department,
        criticalCount: summary.critical,
        warningCount: summary.warning,
        emailStatus: draft ? draft.status : 'NOT_CREATED',
        missingHints: summary.allFindings
          .filter((f) => f.severity !== 'INFO')
          .map((f) => `[${f.severity}] ${f.field}: ${f.message}`),
      };
    });
  }, [prs, drafts, currentUser]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const userMsg: ChatMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toISOString(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);
    setErrorMsg(null);

    try {
      const resp = await fetch(apiUrl('/api/v1/ai/chat'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          message: trimmed,
          history: nextHistory.slice(-8).map((m) => ({ role: m.role, content: m.content })),
          authorizedPrs,
        }),
      });
      const json = await resp.json();
      if (!resp.ok || json.error) {
        throw new Error(json.error?.message || 'ไม่สามารถเชื่อมต่อผู้ช่วยจัดซื้อได้');
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `msg-a-${Date.now()}`,
          role: 'assistant',
          content: json.data.reply,
          timestamp: json.data.timestamp || new Date().toISOString(),
          model: json.data.model,
        },
      ]);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการเชื่อมต่อ AI');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <p className="text-xs font-medium text-slate-500">
          AI Procurement Chat · Server-Side AI with RBAC Isolation
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
          ผู้ช่วยสอบถามขั้นตอนและสถานะคำขอสั่งซื้อ
        </h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Chat Window */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg flex flex-col h-[620px]">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 font-medium text-slate-800">
              <MessageSquare className="h-4 w-4 text-blue-900" />
              <span>สนทนากับ Procurement Knowledge Assistant</span>
            </div>
            <span className="text-slate-500">
              สิทธิ์เข้าถึงข้อมูล: {authorizedPrs.length} รายการ ({currentUser.role})
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-lg px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-blue-900 text-white'
                      : 'bg-slate-50 border border-slate-200 text-slate-800'
                  }`}
                >
                  {msg.content}
                </div>
                <span className="mt-1 text-[11px] font-mono text-slate-400 tabular-nums">
                  {msg.role === 'user' ? currentUser.displayName : 'Procurement Assistant'} ·{' '}
                  {formatBangkokDateTime(msg.timestamp)}
                </span>
              </div>
            ))}

            {loading && (
              <div className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-4 py-3 w-fit">
                กำลังตรวจสอบข้อมูลตามสิทธิ์ของคุณและเรียบเรียงคำตอบ...
              </div>
            )}

            {errorMsg && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                {errorMsg}
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="p-4 border-t border-slate-200 flex items-center gap-2"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="พิมพ์คำถามเกี่ยวกับสถานะ PR ข้อมูลที่ขาด หรือขั้นตอนการจัดซื้อ..."
              className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-800 focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Send className="h-4 w-4" />
              ส่งข้อความ
            </button>
          </form>
        </div>

        {/* Right: RBAC Scope & Suggested Prompts */}
        <div className="lg:col-span-4 space-y-5">
          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
              <ShieldCheck className="h-4 w-4 text-blue-900" />
              ขอบเขตสิทธิ์และข้อจำกัด AI (Guardrails)
            </div>
            <ul className="space-y-2 text-xs text-slate-600">
              <li className="flex items-start gap-2">
                <Lock className="h-3.5 w-3.5 text-slate-400 mt-0.5 shrink-0" />
                <span>
                  อ่านได้เฉพาะ PR ที่มีสิทธิ์:{' '}
                  <strong className="font-mono text-slate-800">
                    {authorizedPrs.map((p) => p.requestNo).join(', ') || 'ไม่มี'}
                  </strong>
                </span>
              </li>
              <li>ไม่เปิดเผยข้อมูล PR ของผู้ใช้คนอื่นเมื่อเข้าสู่ระบบด้วยบทบาท USER</li>
              <li>ไม่มีสิทธิ์อนุมัติ PR, ปฏิเสธ PR, สร้าง Email Draft หรือส่งอีเมลแทนคน</li>
            </ul>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-2.5">
            <h2 className="text-xs font-semibold text-slate-900">ตัวอย่างคำถามสำหรับทดสอบ</h2>
            <div className="space-y-2">
              {SUGGESTED_PROMPTS.map((q, idx) => (
                <button
                  key={idx}
                  onClick={() => sendMessage(q)}
                  disabled={loading}
                  className="w-full text-left rounded-lg border border-slate-200 bg-slate-50/70 hover:bg-slate-100 p-3 text-xs text-slate-700 transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
