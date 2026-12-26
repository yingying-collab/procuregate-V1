import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  FileText,
  Inbox,
  Info,
  Mail,
  Paperclip,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  ApprovalRecord,
  EmailDraft,
  PRItem,
  PRRequest,
  PRStatus,
  ScreeningResult,
  UserProfile,
} from '../types/procurement';
import {
  EMAIL_STATUS_META,
  PR_STATUS_META,
  REQUEST_TYPE_LABELS,
  calculatePRTotal,
  computeTextSha256,
  formatBangkokDateTime,
  formatCurrency,
  getLatestFindingsSummary,
} from '../lib/workflowEngine';
import { SAMPLE_GMAIL_INBOX, SimulatedGmailMessage } from '../data/seedData';

interface PRPortalViewProps {
  currentUser: UserProfile;
  prs: PRRequest[];
  drafts: EmailDraft[];
  approvals: ApprovalRecord[];
  selectedPrId: string | null;
  showCreateModal: boolean;
  onSelectPrId: (id: string | null) => void;
  onToggleCreateModal: (open: boolean) => void;
  onCreatePR: (input: {
    department: string;
    costCenter: string;
    requestType: PRRequest['requestType'];
    supplier: string;
    supplierEmail: string;
    requiredDate: string;
    notes: string;
    items: PRItem[];
    attachments: PRRequest['attachments'];
  }) => void;
  onIngestGmail: (msg: SimulatedGmailMessage) => { ok: boolean; message: string };
  onRunAiScreening: (prId: string) => Promise<{ ok: boolean; error?: string }>;
  onApprovePR: (prId: string, comment: string) => void;
  onRejectPR: (prId: string, reason: string) => void;
  onRequestInfoPR: (prId: string, note: string, targetStatus: 'NEED_INFORMATION' | 'REVISION_REQUIRED') => void;
  onSubmitUserRevision: (
    prId: string,
    updates: {
      costCenter: string;
      supplier: string;
      supplierEmail: string;
      requiredDate: string;
      notes: string;
      items: PRItem[];
    },
  ) => void;
  onGoToEmailDraft: (prId: string) => void;
}

const STATUS_FILTER_OPTIONS: Array<{ value: 'ALL' | PRStatus; label: string }> = [
  { value: 'ALL', label: 'ทั้งหมด' },
  { value: 'PENDING_REVIEW', label: 'รอ Admin ตรวจ' },
  { value: 'NEED_INFORMATION', label: 'รอข้อมูลเพิ่ม' },
  { value: 'REVISION_REQUIRED', label: 'ส่งกลับแก้ไข' },
  { value: 'PR_APPROVED', label: 'อนุมัติ PR แล้ว' },
  { value: 'PR_REJECTED', label: 'ปฏิเสธ' },
];

export const PRPortalView: React.FC<PRPortalViewProps> = ({
  currentUser,
  prs,
  drafts,
  approvals,
  selectedPrId,
  showCreateModal,
  onSelectPrId,
  onToggleCreateModal,
  onCreatePR,
  onIngestGmail,
  onRunAiScreening,
  onApprovePR,
  onRejectPR,
  onRequestInfoPR,
  onSubmitUserRevision,
  onGoToEmailDraft,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | PRStatus>('ALL');
  const [showGmailModal, setShowGmailModal] = useState(false);
  const [gmailNotice, setGmailNotice] = useState<{ ok: boolean; message: string } | null>(null);

  // Detail screen states
  const [aiScreeningLoading, setAiScreeningLoading] = useState(false);
  const [aiScreeningError, setAiScreeningError] = useState<string | null>(null);
  const [decisionNote, setDecisionNote] = useState('');
  const [showEditMode, setShowEditMode] = useState(false);

  // Revision form states
  const [revCostCenter, setRevCostCenter] = useState('');
  const [revSupplier, setRevSupplier] = useState('');
  const [revSupplierEmail, setRevSupplierEmail] = useState('');
  const [revRequiredDate, setRevRequiredDate] = useState('');
  const [revNotes, setRevNotes] = useState('');
  const [revItems, setRevItems] = useState<PRItem[]>([]);

  // Create PR Modal states
  const [newDept, setNewDept] = useState(currentUser.department);
  const [newCostCenter, setNewCostCenter] = useState('CC-PROD-201');
  const [newType, setNewType] = useState<PRRequest['requestType']>('STANDARD_PURCHASE');
  const [newSupplier, setNewSupplier] = useState('');
  const [newSupplierEmail, setNewSupplierEmail] = useState('');
  const [newRequiredDate, setNewRequiredDate] = useState('2027-01-18');
  const [newNotes, setNewNotes] = useState('');
  const [newItems, setNewItems] = useState<PRItem[]>([
    {
      id: `new-item-1`,
      sku: '',
      productName: '',
      quantity: 1,
      unit: 'ชิ้น',
      estimatedPrice: null,
      currency: 'THB',
      verificationStatus: 'UNVERIFIED_REQUESTER_INPUT',
    },
  ]);
  const [newAttachments, setNewAttachments] = useState<PRRequest['attachments']>([]);

  const isUserOnly = currentUser.role === 'USER';
  const canAdminDecide =
    currentUser.role === 'ADMIN' || currentUser.role === 'SUPER_ADMIN';

  const authorizedPrs = useMemo(() => {
    if (isUserOnly) {
      return prs.filter((p) => p.requesterId === currentUser.id);
    }
    return prs;
  }, [prs, isUserOnly, currentUser.id]);

  const filteredPrs = useMemo(() => {
    return authorizedPrs.filter((pr) => {
      if (statusFilter !== 'ALL' && pr.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hit =
          pr.requestNo.toLowerCase().includes(q) ||
          pr.supplier.toLowerCase().includes(q) ||
          pr.department.toLowerCase().includes(q) ||
          pr.requesterName.toLowerCase().includes(q) ||
          pr.items.some((i) => i.productName.toLowerCase().includes(q) || i.sku.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });
  }, [authorizedPrs, statusFilter, searchQuery]);

  const selectedPr = useMemo(
    () => authorizedPrs.find((p) => p.id === selectedPrId) || null,
    [authorizedPrs, selectedPrId],
  );

  const openRevisionForm = (pr: PRRequest) => {
    setRevCostCenter(pr.costCenter);
    setRevSupplier(pr.supplier);
    setRevSupplierEmail(pr.supplierEmail);
    setRevRequiredDate(pr.requiredDate);
    setRevNotes(pr.notes);
    setRevItems(pr.items.map((i) => ({ ...i })));
    setShowEditMode(true);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    let excerpt = `ไฟล์แนบ ${file.name} (${Math.round(file.size / 1024)} KB)`;
    if (file.type.startsWith('text/') || file.name.endsWith('.csv') || file.name.endsWith('.txt')) {
      const content = await file.text();
      excerpt = content.slice(0, 400);
    }
    const hash = await computeTextSha256(`${file.name}:${file.size}:${file.lastModified}:${excerpt}`);
    setNewAttachments((prev) => [
      ...prev,
      {
        id: `att-${Date.now()}`,
        filename: file.name,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        storageKey: `pr-attachments/uploads/${Date.now()}_${file.name}`,
        sha256: hash,
        scanStatus: 'CLEAN',
        excerpt,
      },
    ]);
    e.target.value = '';
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onCreatePR({
      department: newDept,
      costCenter: newCostCenter,
      requestType: newType,
      supplier: newSupplier,
      supplierEmail: newSupplierEmail,
      requiredDate: newRequiredDate,
      notes: newNotes,
      items: newItems,
      attachments: newAttachments,
    });
    // Reset form
    setNewSupplier('');
    setNewSupplierEmail('');
    setNewNotes('');
    setNewAttachments([]);
    setNewItems([
      {
        id: `new-item-${Date.now()}`,
        sku: '',
        productName: '',
        quantity: 1,
        unit: 'ชิ้น',
        estimatedPrice: null,
        currency: 'THB',
        verificationStatus: 'UNVERIFIED_REQUESTER_INPUT',
      },
    ]);
    onToggleCreateModal(false);
  };

  const handleTriggerAiScreen = async (prId: string) => {
    setAiScreeningLoading(true);
    setAiScreeningError(null);
    const res = await onRunAiScreening(prId);
    setAiScreeningLoading(false);
    if (!res.ok) {
      setAiScreeningError(res.error || 'ไม่สามารถเรียกใช้งาน AI Screening ได้');
    }
  };

  // Detail Workspace View
  if (selectedPr) {
    const findingsSummary = getLatestFindingsSummary(selectedPr);
    const latestAiResult: ScreeningResult | undefined = [...selectedPr.screeningResults]
      .reverse()
      .find((r) => r.engine === 'AI_SCREENING');
    const latestRuleResult: ScreeningResult | undefined = [...selectedPr.screeningResults]
      .reverse()
      .find((r) => r.engine === 'DETERMINISTIC_RULES');
    const linkedDraft = drafts.find((d) => d.prRequestId === selectedPr.id);
    const prApprovals = approvals.filter((a) => a.entityId === selectedPr.id);
    const prTotal = calculatePRTotal(selectedPr);

    const canRequesterEdit =
      (selectedPr.status === 'NEED_INFORMATION' || selectedPr.status === 'REVISION_REQUIRED') &&
      (selectedPr.requesterId === currentUser.id || canAdminDecide);

    const canApproveNow =
      canAdminDecide &&
      findingsSummary.critical === 0 &&
      selectedPr.status !== 'PR_APPROVED' &&
      selectedPr.status !== 'PR_REJECTED';

    return (
      <div className="space-y-6">
        {/* Top Action Bar */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 pb-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                setShowEditMode(false);
                setAiScreeningError(null);
                onSelectPrId(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <ChevronLeft className="h-4 w-4" />
              กลับหน้ารายการ PR
            </button>
            <div>
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span className="font-mono font-semibold text-blue-900 text-sm">
                  {selectedPr.requestNo}
                </span>
                <span>·</span>
                <span className={`font-semibold ${PR_STATUS_META[selectedPr.status].textClass}`}>
                  {PR_STATUS_META[selectedPr.status].label}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                ผู้ขอซื้อ: {selectedPr.requesterName} ({selectedPr.department}) · ช่องทาง:{' '}
                {selectedPr.channel === 'SHARED_GMAIL' ? 'Shared Gmail' : 'Web Form'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {canRequesterEdit && !showEditMode && (
              <button
                onClick={() => openRevisionForm(selectedPr)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-amber-700 whitespace-nowrap"
              >
                แก้ไขและส่งข้อมูลเพิ่ม
              </button>
            )}
            {selectedPr.status === 'PR_APPROVED' && currentUser.role !== 'USER' && (
              <button
                onClick={() => onGoToEmailDraft(selectedPr.id)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
              >
                <Mail className="h-4 w-4" />
                {linkedDraft ? `จัดการร่างอีเมล (v${linkedDraft.version})` : 'สร้างร่างอีเมลติดต่อ Supplier'}
              </button>
            )}
          </div>
        </div>

        {/* Info Request Banner if applicable */}
        {selectedPr.infoRequestNote &&
          (selectedPr.status === 'NEED_INFORMATION' || selectedPr.status === 'REVISION_REQUIRED') && (
            <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-4 text-sm text-amber-950">
              <div className="font-semibold text-xs text-amber-800">
                ข้อความขอข้อมูลเพิ่มเติมจากฝ่ายจัดซื้อ
              </div>
              <p className="mt-1">{selectedPr.infoRequestNote}</p>
            </div>
          )}

        {/* Inline Revision Form */}
        {showEditMode && (
          <div className="rounded-lg border border-blue-200 bg-white p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-base font-semibold text-slate-900">
                ปรับปรุงข้อมูลคำขอสั่งซื้อและส่งตรวจ Screening ใหม่
              </h2>
              <button
                onClick={() => setShowEditMode(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Cost Center</label>
                <input
                  value={revCostCenter}
                  onChange={(e) => setRevCostCenter(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-800 focus:outline-none"
                  placeholder="เช่น CC-PROD-201"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  วันที่ต้องการรับสินค้า
                </label>
                <input
                  type="date"
                  value={revRequiredDate}
                  onChange={(e) => setRevRequiredDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-800 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">ชื่อ Supplier</label>
                <input
                  value={revSupplier}
                  onChange={(e) => setRevSupplier(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-800 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">อีเมล Supplier</label>
                <input
                  type="email"
                  value={revSupplierEmail}
                  onChange={(e) => setRevSupplierEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-800 focus:outline-none"
                  placeholder="sales@supplier.co.th"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-700">รายการสินค้า</div>
              {revItems.map((item, idx) => (
                <div
                  key={item.id}
                  className="grid grid-cols-12 gap-2 items-center border border-slate-200 rounded-lg p-3 bg-slate-50/50"
                >
                  <input
                    value={item.sku}
                    onChange={(e) => {
                      const next = [...revItems];
                      next[idx].sku = e.target.value;
                      setRevItems(next);
                    }}
                    placeholder="SKU (ถ้ามี)"
                    className="col-span-2 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                  />
                  <input
                    value={item.productName}
                    onChange={(e) => {
                      const next = [...revItems];
                      next[idx].productName = e.target.value;
                      setRevItems(next);
                    }}
                    placeholder="ชื่อสินค้า *"
                    className="col-span-4 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="number"
                    min={0}
                    value={item.quantity}
                    onChange={(e) => {
                      const next = [...revItems];
                      next[idx].quantity = Number(e.target.value);
                      setRevItems(next);
                    }}
                    className="col-span-2 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono text-right"
                  />
                  <input
                    value={item.unit}
                    onChange={(e) => {
                      const next = [...revItems];
                      next[idx].unit = e.target.value;
                      setRevItems(next);
                    }}
                    placeholder="หน่วย"
                    className="col-span-2 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="number"
                    value={item.estimatedPrice ?? ''}
                    onChange={(e) => {
                      const next = [...revItems];
                      next[idx].estimatedPrice = e.target.value === '' ? null : Number(e.target.value);
                      setRevItems(next);
                    }}
                    placeholder="ราคา/หน่วย"
                    className="col-span-2 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono text-right"
                  />
                </div>
              ))}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">หมายเหตุเพิ่มเติม</label>
              <textarea
                rows={2}
                value={revNotes}
                onChange={(e) => setRevNotes(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-800 focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowEditMode(false)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={() => {
                  onSubmitUserRevision(selectedPr.id, {
                    costCenter: revCostCenter,
                    supplier: revSupplier,
                    supplierEmail: revSupplierEmail,
                    requiredDate: revRequiredDate,
                    notes: revNotes,
                    items: revItems,
                  });
                  setShowEditMode(false);
                }}
                className="rounded-lg bg-blue-900 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
              >
                บันทึกและส่งตรวจ Screening ใหม่
              </button>
            </div>
          </div>
        )}

        {/* Main 2-Column Split: PR Evidence & Items (Left 7) | Screening & Admin Decision (Right 5) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Structured PR Data + Source Evidence */}
          <div className="lg:col-span-7 space-y-6">
            <div className="bg-white border border-slate-200 rounded-lg p-6">
              <h2 className="text-sm font-semibold text-slate-900 border-b border-slate-200 pb-3">
                ข้อมูลหัวเอกสารคำขอสั่งซื้อ (PR Header)
              </h2>
              <dl className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-4 text-xs">
                <div>
                  <dt className="text-slate-500">ประเภทคำขอ</dt>
                  <dd className="mt-1 font-medium text-slate-900">
                    {REQUEST_TYPE_LABELS[selectedPr.requestType]}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">แผนก / Cost Center</dt>
                  <dd className="mt-1 font-medium text-slate-900">
                    {selectedPr.department} ·{' '}
                    <span className="font-mono">{selectedPr.costCenter || 'ไม่ระบุ'}</span>
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">วันที่ต้องการรับสินค้า</dt>
                  <dd className="mt-1 font-mono font-medium text-slate-900 tabular-nums">
                    {selectedPr.requiredDate || 'ไม่ระบุ'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">ผู้ขาย (Supplier)</dt>
                  <dd className="mt-1 font-medium text-slate-900">
                    {selectedPr.supplier || 'ไม่พบข้อมูลยืนยัน—ต้องตรวจสอบโดย Admin'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">อีเมล Supplier</dt>
                  <dd className="mt-1 font-mono text-slate-900 break-all">
                    {selectedPr.supplierEmail || 'ไม่ระบุ'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">มูลค่าประมาณการรวม</dt>
                  <dd className="mt-1 font-mono font-semibold text-slate-900 tabular-nums">
                    {formatCurrency(prTotal.total, prTotal.currency)}
                  </dd>
                </div>
              </dl>
              {selectedPr.notes && (
                <div className="mt-5 pt-4 border-t border-slate-100">
                  <div className="text-xs text-slate-500">หมายเหตุจากผู้ขอซื้อ</div>
                  <p className="mt-1 text-sm text-slate-800">{selectedPr.notes}</p>
                </div>
              )}
            </div>

            {/* Line Items Table */}
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    รายการสินค้า ({selectedPr.items.length} รายการ)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    MVP ยังไม่มี Product Master — แสดงแหล่งที่มาและสถานะยืนยันทุกบรรทัด
                  </p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500">
                      <th className="py-2.5 px-4 font-medium">#</th>
                      <th className="py-2.5 px-3 font-medium">SKU</th>
                      <th className="py-2.5 px-3 font-medium">รายการสินค้า</th>
                      <th className="py-2.5 px-3 font-medium text-right">จำนวน</th>
                      <th className="py-2.5 px-4 font-medium text-right">ราคาประมาณการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {selectedPr.items.map((item, index) => (
                      <tr key={item.id}>
                        <td className="py-3 px-4 font-mono text-slate-500 tabular-nums">
                          {index + 1}
                        </td>
                        <td className="py-3 px-3 font-mono text-slate-800 whitespace-nowrap">
                          {item.sku ? (
                            item.sku
                          ) : (
                            <span className="text-amber-700 font-sans">ไม่พบข้อมูลยืนยัน</span>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-medium text-slate-900">{item.productName}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {item.verificationStatus === 'VERIFIED_BY_ADMIN'
                              ? 'ยืนยันโดย Admin แล้ว'
                              : 'ข้อมูลจากผู้ขอซื้อ — ต้องตรวจสอบโดย Admin'}
                          </div>
                        </td>
                        <td
                          className={`py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap ${
                            item.quantity <= 0 ? 'text-red-700 font-semibold' : 'text-slate-900'
                          }`}
                        >
                          {item.quantity} {item.unit}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap text-slate-800">
                          {formatCurrency(item.estimatedPrice, item.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Source Evidence: Attachments & Original Gmail Body */}
            <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
              <h2 className="text-sm font-semibold text-slate-900">
                เอกสารแนบและหลักฐานต้นทาง (Source Evidence)
              </h2>

              {selectedPr.attachments.length === 0 ? (
                <p className="text-xs text-slate-500">ไม่มีไฟล์แนบในคำขอนี้</p>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {selectedPr.attachments.map((att) => (
                    <div key={att.id} className="p-3.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 font-medium text-slate-900">
                          <Paperclip className="h-3.5 w-3.5 text-slate-400" />
                          <span>{att.filename}</span>
                        </div>
                        <span className="font-mono text-emerald-700">Scan: {att.scanStatus}</span>
                      </div>
                      <div className="mt-1 font-mono text-[11px] text-slate-500">
                        SHA-256: {att.sha256.slice(0, 24)}... · Storage: {att.storageKey}
                      </div>
                      {att.excerpt && (
                        <div className="mt-2 rounded bg-slate-50 p-2.5 text-slate-700 font-mono text-[11px]">
                          {att.excerpt}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {selectedPr.rawEmailText && (
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
                    <span>เนื้อหาอีเมลต้นทางจาก Shared Gmail (Untrusted Input)</span>
                    <span className="font-mono">
                      Message ID: {selectedPr.sourceMessageId || '-'}
                    </span>
                  </div>
                  <pre className="whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs font-mono text-slate-700">
                    {selectedPr.rawEmailText}
                  </pre>
                </div>
              )}
            </div>
          </div>

          {/* Right: 2-Layer Screening Engine & Gate 1 PR Approval */}
          <div className="lg:col-span-5 space-y-6">
            {/* Screening Results Card */}
            <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    ผลการคัดกรอง 2 ชั้น (Rule Engine + AI)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    CRITICAL {findingsSummary.critical} · WARNING {findingsSummary.warning} · INFO{' '}
                    {findingsSummary.info}
                  </p>
                </div>
                <button
                  onClick={() => handleTriggerAiScreen(selectedPr.id)}
                  disabled={aiScreeningLoading}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-900 bg-white px-3 py-1.5 text-xs font-medium text-blue-900 hover:bg-blue-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                >
                  {aiScreeningLoading ? (
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  {aiScreeningLoading ? 'กำลังตรวจด้วย AI...' : 'วิเคราะห์เชิงลึกด้วย AI'}
                </button>
              </div>

              {aiScreeningError && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                  {aiScreeningError}
                </div>
              )}

              {latestRuleResult && (
                <div className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-3">
                  <div className="font-semibold text-slate-900">ชั้นที่ 1 — Deterministic Rules</div>
                  <p className="mt-1">{latestRuleResult.summary}</p>
                </div>
              )}

              {latestAiResult && (
                <div className="text-xs text-slate-700 bg-blue-50/50 border border-blue-200 rounded-lg p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-blue-950">ชั้นที่ 2 — AI Screening Summary</span>
                    <span className="font-mono text-[11px] text-slate-500">
                      {latestAiResult.model} · {latestAiResult.promptVersion}
                    </span>
                  </div>
                  <p>{latestAiResult.summary}</p>
                  {latestAiResult.suggestedQuestions && latestAiResult.suggestedQuestions.length > 0 && (
                    <div className="pt-2 border-t border-blue-200/70">
                      <div className="font-semibold text-blue-950">คำถามแนะนำสำหรับถามผู้ขอซื้อ:</div>
                      <ul className="mt-1 list-disc pl-4 space-y-0.5">
                        {latestAiResult.suggestedQuestions.map((q, idx) => (
                          <li key={idx}>{q}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* Findings List */}
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                {findingsSummary.allFindings.length === 0 ? (
                  <div className="p-4 text-xs text-emerald-700 flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4" />
                    ไม่พบข้อผิดพลาดหรือคำเตือน
                  </div>
                ) : (
                  findingsSummary.allFindings.map((finding) => {
                    const icon =
                      finding.severity === 'CRITICAL' ? (
                        <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                      ) : finding.severity === 'WARNING' ? (
                        <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                      ) : (
                        <Info className="h-4 w-4 text-blue-700 shrink-0 mt-0.5" />
                      );
                    const sevColor =
                      finding.severity === 'CRITICAL'
                        ? 'text-red-700'
                        : finding.severity === 'WARNING'
                          ? 'text-amber-700'
                          : 'text-blue-800';
                    return (
                      <div key={finding.id} className="p-3.5 text-xs flex items-start gap-2.5">
                        {icon}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`font-mono font-semibold ${sevColor}`}>
                              {finding.severity}
                            </span>
                            <span className="text-slate-400">·</span>
                            <span className="font-mono text-slate-700">{finding.field}</span>
                            <span className="text-slate-400">·</span>
                            <span className="text-slate-500">
                              {finding.source === 'AI_SCREENING' ? 'AI' : 'Rule'}
                            </span>
                          </div>
                          <p className="mt-1 text-slate-800">{finding.message}</p>
                          <p className="mt-1 font-mono text-[11px] text-slate-500 break-words">
                            หลักฐาน: {finding.evidence}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Gate 1: Admin PR Approval Panel */}
            <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">
                  ขั้นตอนที่ 1 — การพิจารณาอนุมัติ PR (PR Approval Gate)
                </h2>
              </div>

              {!canAdminDecide ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
                  สิทธิ์ปัจจุบันของคุณ ({currentUser.role}) ไม่สามารถอนุมัติหรือปฏิเสธ PR ได้
                  หากต้องการทดสอบการอนุมัติ กรุณาออกจากระบบและเข้าสู่ระบบด้วยบัญชี{' '}
                  <span className="font-semibold">ADMIN (ฝ่ายจัดซื้อ)</span>
                </div>
              ) : selectedPr.status === 'PR_APPROVED' ? (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-900 space-y-2">
                  <div className="font-semibold flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                    PR นี้ได้รับอนุมัติแล้ว (PR_APPROVED)
                  </div>
                  <p>
                    ระบบปลดล็อกให้จัดทำร่างอีเมลติดต่อ Supplier ได้แล้ว โดยอีเมลจะต้องผ่านการอนุมัติแยกอีกครั้งก่อนส่ง
                  </p>
                  <button
                    onClick={() => onGoToEmailDraft(selectedPr.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    ไปที่หน้าร่างและอนุมัติอีเมล
                  </button>
                </div>
              ) : selectedPr.status === 'PR_REJECTED' ? (
                <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-xs text-red-900">
                  คำขอสั่งซื้อนี้ถูกปฏิเสธแล้ว (PR_REJECTED) ไม่สามารถสร้าง Email Draft ได้
                </div>
              ) : (
                <div className="space-y-3">
                  {findingsSummary.critical > 0 && (
                    <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800 flex items-start gap-2">
                      <ShieldAlert className="h-4 w-4 text-red-700 shrink-0 mt-0.5" />
                      <span>
                        พบข้อผิดพลาดระดับ <strong>CRITICAL ({findingsSummary.critical} ข้อ)</strong>{' '}
                        ปุ่มอนุมัติ PR ถูกระงับตามนโยบาย กรุณาส่งกลับขอข้อมูลเพิ่มหรือปฏิเสธ
                      </span>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      บันทึกเหตุผลการพิจารณา / ข้อความแจ้งผู้ขอซื้อ
                    </label>
                    <textarea
                      rows={3}
                      value={decisionNote}
                      onChange={(e) => setDecisionNote(e.target.value)}
                      placeholder="ระบุเหตุผลการอนุมัติ ข้อควรระวังที่ตรวจสอบแล้ว หรือสิ่งที่ต้องการให้ผู้ขอซื้อแก้ไข..."
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-800 focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      disabled={!canApproveNow}
                      onClick={() => {
                        onApprovePR(
                          selectedPr.id,
                          decisionNote.trim() || 'ตรวจสอบความครบถ้วนและข้อควรระวังแล้ว อนุมัติ PR',
                        );
                        setDecisionNote('');
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      อนุมัติ PR
                    </button>

                    <button
                      onClick={() => {
                        onRequestInfoPR(
                          selectedPr.id,
                          decisionNote.trim() || 'กรุณาตรวจสอบและเพิ่มเติมข้อมูลที่ขาดตามรายการ Findings',
                          'NEED_INFORMATION',
                        );
                        setDecisionNote('');
                      }}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-600 bg-white px-3.5 py-2 text-xs font-medium text-amber-800 hover:bg-amber-50 transition-colors whitespace-nowrap"
                    >
                      ขอข้อมูลเพิ่ม
                    </button>

                    <button
                      onClick={() => {
                        onRejectPR(
                          selectedPr.id,
                          decisionNote.trim() || 'ไม่ผ่านเกณฑ์การพิจารณาจัดซื้อ',
                        );
                        setDecisionNote('');
                      }}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-300 bg-white px-3.5 py-2 text-xs font-medium text-red-700 hover:bg-red-50 transition-colors whitespace-nowrap"
                    >
                      ปฏิเสธ PR
                    </button>
                  </div>
                </div>
              )}

              {/* Approval History for this PR */}
              {prApprovals.length > 0 && (
                <div className="pt-4 border-t border-slate-200 space-y-2">
                  <div className="text-xs font-semibold text-slate-700">ประวัติการพิจารณา PR</div>
                  {prApprovals.map((rec) => (
                    <div key={rec.id} className="text-xs bg-slate-50 rounded p-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-semibold text-slate-900">{rec.decision}</span>
                        <span className="font-mono text-[11px] text-slate-400">
                          {formatBangkokDateTime(rec.timestamp)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-slate-700">{rec.comments}</p>
                      <p className="mt-0.5 text-slate-500">
                        โดย {rec.approverName} ({rec.approverRole})
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // PR List Queue View
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-5">
        <div>
          <p className="text-xs font-medium text-slate-500">
            PR Intake & Screening Queue · {isUserOnly ? 'เฉพาะรายการของคุณ' : 'ทุกรายการในองค์กร'}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            รายการคำขอสั่งซื้อ (Purchase Requisitions)
          </h1>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          {!isUserOnly && (
            <button
              onClick={() => {
                setGmailNotice(null);
                setShowGmailModal(true);
              }}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Inbox className="h-4 w-4 text-slate-500" />
              จำลองรับ PR จาก Shared Gmail
            </button>
          )}
          <button
            onClick={() => onToggleCreateModal(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 transition-colors whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            สร้างคำขอซื้อใหม่
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {STATUS_FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              onClick={() => setStatusFilter(opt.value)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === opt.value
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ค้นหาเลข PR, สินค้า, Supplier..."
            className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-xs focus:border-blue-800 focus:outline-none"
          />
        </div>
      </div>

      {/* High-Density Data Grid */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {filteredPrs.length === 0 ? (
          <div className="p-12 text-center">
            <FileText className="h-8 w-8 text-slate-300 mx-auto" />
            <p className="mt-2 text-sm font-medium text-slate-700">ไม่พบรายการคำขอสั่งซื้อที่ตรงกับเงื่อนไข</p>
            <p className="mt-1 text-xs text-slate-500">
              ลองล้างตัวกรองสถานะ หรือสร้างคำขอสั่งซื้อใหม่เพื่อเริ่มทดสอบกระบวนการคัดกรอง
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">เลขที่ PR</th>
                  <th className="py-3 px-4">รายละเอียดสินค้าและ Supplier</th>
                  <th className="py-3 px-4">ผู้ขอ / ช่องทาง</th>
                  <th className="py-3 px-4">ผล Screening</th>
                  <th className="py-3 px-4">สถานะ PR</th>
                  <th className="py-3 px-4">สถานะ Email</th>
                  <th className="py-3 px-5 text-right">มูลค่าประมาณการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {filteredPrs.map((pr) => {
                  const findings = getLatestFindingsSummary(pr);
                  const draft = drafts.find((d) => d.prRequestId === pr.id);
                  const emailStatus = draft ? draft.status : 'NOT_CREATED';
                  const total = calculatePRTotal(pr);
                  return (
                    <tr
                      key={pr.id}
                      onClick={() => onSelectPrId(pr.id)}
                      className="hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <td className="py-3.5 px-5 font-mono font-semibold text-blue-900 whitespace-nowrap">
                        <div>{pr.requestNo}</div>
                        <div className="text-[11px] font-normal text-slate-400 mt-0.5 tabular-nums">
                          ต้องการ {pr.requiredDate || '-'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 max-w-xs">
                        <div className="font-medium text-slate-900 truncate">
                          {pr.items[0]?.productName || 'ยังไม่ระบุสินค้า'}
                          {pr.items.length > 1 && (
                            <span className="ml-1 text-slate-500 font-normal">
                              (+{pr.items.length - 1})
                            </span>
                          )}
                        </div>
                        <div className="text-slate-500 truncate mt-0.5">
                          {pr.supplier || 'ไม่ระบุ Supplier'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="text-slate-900">{pr.requesterName}</div>
                        <div className="text-slate-500 mt-0.5">
                          {pr.channel === 'SHARED_GMAIL' ? 'Shared Gmail' : 'Web Form'} ·{' '}
                          {pr.department}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap tabular-nums">
                        {findings.critical > 0 ? (
                          <span className="font-semibold text-red-700">
                            CRITICAL {findings.critical}
                          </span>
                        ) : findings.warning > 0 ? (
                          <span className="font-medium text-amber-700">
                            WARNING {findings.warning}
                          </span>
                        ) : (
                          <span className="font-medium text-emerald-700">ผ่านครบถ้วน</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={`font-semibold ${PR_STATUS_META[pr.status].textClass}`}>
                          {PR_STATUS_META[pr.status].shortLabel}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={`font-medium ${EMAIL_STATUS_META[emailStatus].textClass}`}>
                          {EMAIL_STATUS_META[emailStatus].shortLabel}
                        </span>
                      </td>
                      <td className="py-3.5 px-5 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                        {formatCurrency(total.total, total.currency)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create PR Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-lg bg-white border border-slate-200 shadow-xl">
            <div className="sticky top-0 bg-white flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  สร้างคำขอสั่งซื้อใหม่ (Web Form)
                </h2>
                <p className="text-xs text-slate-500">
                  ระบบจะออกเลขที่ PR อัตโนมัติและรัน Rule Engine คัดกรองเบื้องต้นทันที
                </p>
              </div>
              <button
                onClick={() => onToggleCreateModal(false)}
                className="text-slate-400 hover:text-slate-700 p-1"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="p-6 space-y-5 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    แผนกผู้ขอซื้อ *
                  </label>
                  <input
                    required
                    value={newDept}
                    onChange={(e) => setNewDept(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Cost Center
                  </label>
                  <input
                    value={newCostCenter}
                    onChange={(e) => setNewCostCenter(e.target.value)}
                    placeholder="เช่น CC-PROD-201"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ประเภทคำขอซื้อ
                  </label>
                  <select
                    value={newType}
                    onChange={(e) => setNewType(e.target.value as PRRequest['requestType'])}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-blue-800 focus:outline-none"
                  >
                    {Object.entries(REQUEST_TYPE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    วันที่ต้องการรับสินค้า *
                  </label>
                  <input
                    type="date"
                    value={newRequiredDate}
                    onChange={(e) => setNewRequiredDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ชื่อผู้ขายที่แนะนำ (Supplier)
                  </label>
                  <input
                    value={newSupplier}
                    onChange={(e) => setNewSupplier(e.target.value)}
                    placeholder="เว้นว่างได้หากให้ฝ่ายจัดซื้อสรรหา"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    อีเมลผู้ขาย (Supplier Email)
                  </label>
                  <input
                    value={newSupplierEmail}
                    onChange={(e) => setNewSupplierEmail(e.target.value)}
                    placeholder="sales@supplier.co.th"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-800 focus:outline-none"
                  />
                </div>
              </div>

              {/* Line Items */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-800">รายการสินค้า</label>
                  <button
                    type="button"
                    onClick={() =>
                      setNewItems((prev) => [
                        ...prev,
                        {
                          id: `new-item-${Date.now()}`,
                          sku: '',
                          productName: '',
                          quantity: 1,
                          unit: 'ชิ้น',
                          estimatedPrice: null,
                          currency: 'THB',
                          verificationStatus: 'UNVERIFIED_REQUESTER_INPUT',
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-900 hover:underline"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    เพิ่มรายการสินค้า
                  </button>
                </div>

                {newItems.map((item, idx) => (
                  <div
                    key={item.id}
                    className="grid grid-cols-12 gap-2 items-center border border-slate-200 rounded-lg p-3 bg-slate-50/50"
                  >
                    <input
                      value={item.sku}
                      onChange={(e) => {
                        const next = [...newItems];
                        next[idx].sku = e.target.value;
                        setNewItems(next);
                      }}
                      placeholder="SKU (ถ้ามี)"
                      className="col-span-2 rounded border border-slate-300 bg-white px-2 py-1.5 text-xs font-mono"
                    />
                    <input
                      value={item.productName}
                      onChange={(e) => {
                        const next = [...newItems];
                        next[idx].productName = e.target.value;
                        setNewItems(next);
                      }}
                      placeholder="ชื่อสินค้า / สเปก *"
                      className="col-span-4 rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                    />
                    <input
                      type="number"
                      value={item.quantity}
                      onChange={(e) => {
                        const next = [...newItems];
                        next[idx].quantity = Number(e.target.value);
                        setNewItems(next);
                      }}
                      placeholder="จำนวน"
                      className="col-span-2 rounded border border-slate-300 bg-white px-2 py-1.5 text-xs font-mono text-right"
                    />
                    <input
                      value={item.unit}
                      onChange={(e) => {
                        const next = [...newItems];
                        next[idx].unit = e.target.value;
                        setNewItems(next);
                      }}
                      placeholder="หน่วย"
                      className="col-span-1 rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                    />
                    <input
                      type="number"
                      value={item.estimatedPrice ?? ''}
                      onChange={(e) => {
                        const next = [...newItems];
                        next[idx].estimatedPrice =
                          e.target.value === '' ? null : Number(e.target.value);
                        setNewItems(next);
                      }}
                      placeholder="ราคา/หน่วย"
                      className="col-span-2 rounded border border-slate-300 bg-white px-2 py-1.5 text-xs font-mono text-right"
                    />
                    <button
                      type="button"
                      disabled={newItems.length <= 1}
                      onClick={() => setNewItems((prev) => prev.filter((_, i) => i !== idx))}
                      className="col-span-1 flex justify-center text-slate-400 hover:text-red-600 disabled:opacity-30"
                      title="ลบรายการ"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Attachment Upload */}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  แนบเอกสารประกอบ (ใบเสนอราคา / สเปก — คำนวณ SHA-256 อัตโนมัติ)
                </label>
                <div className="flex items-center gap-3">
                  <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
                    <Upload className="h-3.5 w-3.5" />
                    เลือกไฟล์แนบ
                    <input type="file" onChange={handleFileUpload} className="hidden" />
                  </label>
                  <span className="text-xs text-slate-500">
                    {newAttachments.length > 0
                      ? `แนบแล้ว ${newAttachments.length} ไฟล์`
                      : 'รองรับ PDF, TXT, CSV, รูปภาพ'}
                  </span>
                </div>
                {newAttachments.length > 0 && (
                  <ul className="mt-2 space-y-1 text-xs text-slate-600">
                    {newAttachments.map((att) => (
                      <li key={att.id} className="font-mono text-[11px]">
                        {att.filename} (SHA-256: {att.sha256.slice(0, 14)}...)
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  หมายเหตุ / วัตถุประสงค์การใช้งาน
                </label>
                <textarea
                  rows={2}
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="ระบุรายละเอียดเพิ่มเติมสำหรับฝ่ายจัดซื้อ..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-800 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => onToggleCreateModal(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
                >
                  <Send className="h-3.5 w-3.5" />
                  ส่งคำขอสั่งซื้อและตรวจ Screening
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Shared Gmail Intake Simulator Modal */}
      {showGmailModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-2xl rounded-lg bg-white border border-slate-200 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  จำลองรับอีเมล PR จาก Shared Gmail (procurement@company.co.th)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  ทดสอบการดึงอีเมลเข้าสู่ระบบ ป้องกัน Message ID ซ้ำ และตรวจจับ Prompt Injection ในไฟล์แนบ
                </p>
              </div>
              <button
                onClick={() => setShowGmailModal(false)}
                className="text-slate-400 hover:text-slate-700 p-1"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              {gmailNotice && (
                <div
                  className={`rounded-lg border p-3 text-xs ${
                    gmailNotice.ok
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-amber-200 bg-amber-50 text-amber-900'
                  }`}
                >
                  {gmailNotice.message}
                </div>
              )}

              <div className="space-y-3">
                {SAMPLE_GMAIL_INBOX.map((msg) => {
                  const alreadyImported = prs.some((p) => p.sourceMessageId === msg.messageId);
                  return (
                    <div
                      key={msg.messageId}
                      className="rounded-lg border border-slate-200 p-4 space-y-2 text-xs"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="font-semibold text-slate-900 text-sm">{msg.subject}</div>
                          <div className="text-slate-500 mt-0.5">
                            จาก: {msg.fromName} ({msg.fromEmail}) · แผนก{msg.department}
                          </div>
                          <div className="font-mono text-[11px] text-slate-400 mt-0.5">
                            Message ID: {msg.messageId} · Thread: {msg.threadId}
                          </div>
                        </div>
                        <button
                          onClick={() => {
                            const res = onIngestGmail(msg);
                            setGmailNotice(res);
                          }}
                          className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                            alreadyImported
                              ? 'border border-amber-400 bg-amber-50 text-amber-800 hover:bg-amber-100'
                              : 'bg-blue-900 text-white hover:bg-blue-800'
                          }`}
                        >
                          {alreadyImported ? 'ทดสอบส่งซ้ำ (Duplicate Check)' : 'นำเข้าเป็น PR'}
                        </button>
                      </div>
                      <p className="text-slate-700 bg-slate-50 rounded p-2.5">{msg.body}</p>
                      <div className="text-[11px] text-slate-500">
                        ไฟล์แนบ: <span className="font-mono">{msg.attachmentName}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
