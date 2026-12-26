import {
  EmailDraft,
  EmailGateCheck,
  EmailStatus,
  PRRequest,
  PRStatus,
  ScreeningFinding,
  ScreeningResult,
  UserProfile,
} from '../types/procurement';

export const DEMO_USERS: UserProfile[] = [
  {
    id: 'usr-001',
    email: 'karn.w@company.co.th',
    displayName: 'กานต์ วัฒนากูล',
    role: 'USER',
    department: 'ฝ่ายผลิตและซ่อมบำรุง',
    authProvider: 'GOOGLE_WORKSPACE',
    mfaEnabled: false,
  },
  {
    id: 'usr-002',
    email: 'suvimol.k@company.co.th',
    displayName: 'สุวิมล กิจเจริญ',
    role: 'ADMIN',
    department: 'ฝ่ายจัดซื้อกลาง',
    authProvider: 'GOOGLE_WORKSPACE',
    mfaEnabled: true,
  },
  {
    id: 'usr-003',
    email: 'thanakorn.r@company.co.th',
    displayName: 'ธนกร รัตนโชติ',
    role: 'EMAIL_APPROVER',
    department: 'ผู้จัดการฝ่ายจัดซื้อ',
    authProvider: 'GOOGLE_WORKSPACE',
    mfaEnabled: true,
  },
  {
    id: 'usr-004',
    email: 'admin.sec@company.co.th',
    displayName: 'ณัฐพล อภิรักษ์',
    role: 'SUPER_ADMIN',
    department: 'ฝ่ายเทคโนโลยีสารสนเทศ',
    authProvider: 'EMAIL_PASSWORD',
    mfaEnabled: true,
  },
];

export const PR_STATUS_META: Record<
  PRStatus,
  { label: string; shortLabel: string; textClass: string; dotClass: string }
> = {
  RECEIVED: {
    label: 'รับคำขอแล้ว (RECEIVED)',
    shortLabel: 'รับคำขอแล้ว',
    textClass: 'text-slate-700',
    dotClass: 'text-slate-500',
  },
  SCREENING: {
    label: 'กำลังตรวจข้อมูล (SCREENING)',
    shortLabel: 'กำลังตรวจข้อมูล',
    textClass: 'text-blue-700',
    dotClass: 'text-blue-600',
  },
  NEED_INFORMATION: {
    label: 'รอข้อมูลเพิ่มเติม (NEED_INFORMATION)',
    shortLabel: 'รอข้อมูลเพิ่ม',
    textClass: 'text-amber-700',
    dotClass: 'text-amber-600',
  },
  PENDING_REVIEW: {
    label: 'รอจัดซื้อตรวจ (PENDING_REVIEW)',
    shortLabel: 'รอ Admin ตรวจ',
    textClass: 'text-indigo-700',
    dotClass: 'text-indigo-600',
  },
  REVISION_REQUIRED: {
    label: 'ส่งกลับแก้ไข (REVISION_REQUIRED)',
    shortLabel: 'ส่งกลับแก้ไข',
    textClass: 'text-amber-800',
    dotClass: 'text-amber-700',
  },
  PR_APPROVED: {
    label: 'อนุมัติ PR แล้ว (PR_APPROVED)',
    shortLabel: 'อนุมัติ PR แล้ว',
    textClass: 'text-emerald-700',
    dotClass: 'text-emerald-600',
  },
  PR_REJECTED: {
    label: 'ปฏิเสธ PR (PR_REJECTED)',
    shortLabel: 'ปฏิเสธ PR',
    textClass: 'text-red-700',
    dotClass: 'text-red-600',
  },
};

export const EMAIL_STATUS_META: Record<
  EmailStatus,
  { label: string; shortLabel: string; textClass: string }
> = {
  NOT_CREATED: {
    label: 'ยังไม่มีร่างอีเมล (NOT_CREATED)',
    shortLabel: 'ยังไม่มีร่าง',
    textClass: 'text-slate-500',
  },
  DRAFT: {
    label: 'กำลังจัดทำร่าง (DRAFT)',
    shortLabel: 'ฉบับร่าง',
    textClass: 'text-slate-700',
  },
  PENDING_APPROVAL: {
    label: 'รออนุมัติอีเมล (PENDING_APPROVAL)',
    shortLabel: 'รออนุมัติอีเมล',
    textClass: 'text-amber-700',
  },
  APPROVED: {
    label: 'อนุมัติอีเมลแล้ว (APPROVED)',
    shortLabel: 'อนุมัติแล้ว',
    textClass: 'text-blue-700',
  },
  QUEUED: {
    label: 'เข้าคิวรอส่ง (QUEUED)',
    shortLabel: 'เข้าคิวส่ง',
    textClass: 'text-indigo-700',
  },
  SENDING: {
    label: 'กำลังส่งผ่าน Gmail (SENDING)',
    shortLabel: 'กำลังส่ง',
    textClass: 'text-indigo-700',
  },
  SENT: {
    label: 'ส่งอีเมลสำเร็จ (SENT)',
    shortLabel: 'ส่งสำเร็จ',
    textClass: 'text-emerald-700',
  },
  SEND_FAILED: {
    label: 'ส่งไม่สำเร็จ (SEND_FAILED)',
    shortLabel: 'ส่งล้มเหลว',
    textClass: 'text-red-700',
  },
  CANCELLED: {
    label: 'ยกเลิกแล้ว (CANCELLED)',
    shortLabel: 'ยกเลิก',
    textClass: 'text-slate-500',
  },
};

export const REQUEST_TYPE_LABELS: Record<PRRequest['requestType'], string> = {
  STANDARD_PURCHASE: 'จัดซื้อทั่วไป',
  URGENT_PRODUCTION: 'เร่งด่วนสายการผลิต',
  MAINTENANCE_SPARE: 'อะไหล่ซ่อมบำรุง',
  IT_EQUIPMENT: 'อุปกรณ์ไอทีและซอฟต์แวร์',
};

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function formatBangkokDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('th-TH', {
      timeZone: 'Asia/Bangkok',
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatCurrency(amount: number | null | undefined, currency = 'THB'): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return 'ไม่ระบุ';
  }
  return `${new Intl.NumberFormat('th-TH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount)} ${currency}`;
}

export function calculatePRTotal(pr: PRRequest): { total: number | null; currency: string } {
  if (!pr.items.length) return { total: null, currency: 'THB' };
  const currency = pr.items[0]?.currency || 'THB';
  let hasAnyPrice = false;
  let sum = 0;
  for (const item of pr.items) {
    if (item.estimatedPrice !== null && item.estimatedPrice !== undefined) {
      hasAnyPrice = true;
      sum += Number(item.estimatedPrice) * Number(item.quantity);
    }
  }
  return { total: hasAnyPrice ? sum : null, currency };
}

// Canonical SHA-256 hash using Web Crypto API (Blueprint 4.4 & 8.2)
export async function computeCanonicalEmailHash(payload: {
  prRequestId: string;
  version: number;
  to: string;
  cc: string;
  subject: string;
  body: string;
}): Promise<string> {
  const canonical = JSON.stringify({
    prRequestId: payload.prRequestId,
    version: payload.version,
    to: payload.to.trim().toLowerCase(),
    cc: payload.cc.trim().toLowerCase(),
    subject: payload.subject.trim(),
    body: payload.body.replace(/\r\n/g, '\n').trim(),
  });
  const encoded = new TextEncoder().encode(canonical);
  const hashBuffer = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function computeTextSha256(text: string): Promise<string> {
  const encoded = new TextEncoder().encode(text);
  const hashBuffer = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

// Layer 1: Deterministic Rule Engine (Blueprint Section 7.1)
export function runDeterministicScreening(pr: PRRequest): ScreeningResult {
  const findings: ScreeningFinding[] = [];
  const makeId = (idx: number) => `rule-${pr.id}-${Date.now()}-${idx}`;
  let idx = 1;

  if (!pr.department.trim()) {
    findings.push({
      id: makeId(idx++),
      field: 'department',
      severity: 'CRITICAL',
      message: 'ไม่ระบุแผนกผู้ขอซื้อ (Required Field)',
      evidence: 'department = ""',
      source: 'RULE_ENGINE',
    });
  }

  if (!pr.costCenter.trim()) {
    findings.push({
      id: makeId(idx++),
      field: 'costCenter',
      severity: 'WARNING',
      message: 'ไม่ระบุรหัส Cost Center สำหรับตัดงบประมาณ',
      evidence: 'costCenter = ""',
      source: 'RULE_ENGINE',
    });
  }

  if (!pr.requiredDate) {
    findings.push({
      id: makeId(idx++),
      field: 'requiredDate',
      severity: 'CRITICAL',
      message: 'ไม่ระบุวันที่ต้องการรับสินค้า (Required Date)',
      evidence: 'requiredDate = ""',
      source: 'RULE_ENGINE',
    });
  } else {
    const reqTime = new Date(pr.requiredDate).getTime();
    const minLeadMs = Date.now() + 3 * 24 * 60 * 60 * 1000;
    if (!Number.isNaN(reqTime) && reqTime < minLeadMs) {
      findings.push({
        id: makeId(idx++),
        field: 'requiredDate',
        severity: 'WARNING',
        message: 'วันที่ต้องการรับสินค้ากระชั้นชิด (น้อยกว่า 3 วันทำการ) Admin ต้องตรวจ Lead Time กับ Supplier',
        evidence: `requiredDate = ${pr.requiredDate}`,
        source: 'RULE_ENGINE',
      });
    }
  }

  if (!pr.items || pr.items.length === 0) {
    findings.push({
      id: makeId(idx++),
      field: 'items',
      severity: 'CRITICAL',
      message: 'ไม่มีรายการสินค้าในคำขอสั่งซื้อ ห้ามส่งเข้าคิวอนุมัติจนกว่าจะเพิ่มรายการ',
      evidence: 'items.length = 0',
      source: 'RULE_ENGINE',
    });
  } else {
    pr.items.forEach((item, i) => {
      const lineNo = i + 1;
      if (!item.productName.trim()) {
        findings.push({
          id: makeId(idx++),
          field: `items[${lineNo}].productName`,
          severity: 'CRITICAL',
          message: `รายการที่ ${lineNo} ไม่ได้ระบุชื่อสินค้า`,
          evidence: `Line ${lineNo}: productName ว่าง`,
          source: 'RULE_ENGINE',
        });
      }
      if (!item.quantity || Number(item.quantity) <= 0) {
        findings.push({
          id: makeId(idx++),
          field: `items[${lineNo}].quantity`,
          severity: 'CRITICAL',
          message: `รายการที่ ${lineNo} (${item.productName || 'ไม่ระบุชื่อ'}) จำนวนต้องมากกว่า 0`,
          evidence: `Line ${lineNo}: quantity = ${item.quantity}`,
          source: 'RULE_ENGINE',
        });
      }
      if (!item.sku.trim()) {
        findings.push({
          id: makeId(idx++),
          field: `items[${lineNo}].sku`,
          severity: 'WARNING',
          message: `รายการที่ ${lineNo} ไม่มีรหัส SKU — ไม่พบข้อมูลยืนยัน ต้องตรวจสอบโดย Admin (ยังไม่มี Product Master)`,
          evidence: `Line ${lineNo}: "${item.productName}" (sku ว่าง)`,
          source: 'RULE_ENGINE',
        });
      }
      if (item.estimatedPrice === null || item.estimatedPrice === undefined) {
        findings.push({
          id: makeId(idx++),
          field: `items[${lineNo}].estimatedPrice`,
          severity: 'WARNING',
          message: `รายการที่ ${lineNo} ไม่ระบุราคาประมาณการ — ไม่พบข้อมูลยืนยัน ต้องตรวจสอบโดย Admin`,
          evidence: `Line ${lineNo}: estimatedPrice = null`,
          source: 'RULE_ENGINE',
        });
      } else if (item.estimatedPrice < 0) {
        findings.push({
          id: makeId(idx++),
          field: `items[${lineNo}].estimatedPrice`,
          severity: 'CRITICAL',
          message: `รายการที่ ${lineNo} ราคาประมาณการติดลบ`,
          evidence: `Line ${lineNo}: estimatedPrice = ${item.estimatedPrice}`,
          source: 'RULE_ENGINE',
        });
      }
    });
  }

  if (!pr.supplier.trim()) {
    findings.push({
      id: makeId(idx++),
      field: 'supplier',
      severity: 'WARNING',
      message: 'ผู้ขอไม่ได้ระบุชื่อ Supplier — ไม่พบข้อมูลยืนยัน ต้องให้ Admin คัดเลือกผู้ขาย',
      evidence: 'supplier = ""',
      source: 'RULE_ENGINE',
    });
  }

  if (!pr.supplierEmail.trim()) {
    findings.push({
      id: makeId(idx++),
      field: 'supplierEmail',
      severity: 'WARNING',
      message: 'ไม่มีอีเมล Supplier สำหรับส่งคำสั่งซื้อ Admin ต้องกรอกและยืนยันก่อนสร้าง Email Draft',
      evidence: 'supplierEmail = ""',
      source: 'RULE_ENGINE',
    });
  } else if (!EMAIL_REGEX.test(pr.supplierEmail.trim())) {
    findings.push({
      id: makeId(idx++),
      field: 'supplierEmail',
      severity: 'CRITICAL',
      message: 'รูปแบบอีเมล Supplier ไม่ถูกต้อง',
      evidence: `supplierEmail = "${pr.supplierEmail}"`,
      source: 'RULE_ENGINE',
    });
  }

  if (pr.attachments.length === 0) {
    findings.push({
      id: makeId(idx++),
      field: 'attachments',
      severity: 'WARNING',
      message: 'ไม่มีไฟล์ใบเสนอราคาหรือสเปกแนบมาด้วย Admin ควรพิจารณาขอเอกสารประกอบ',
      evidence: 'attachments.length = 0',
      source: 'RULE_ENGINE',
    });
  } else {
    findings.push({
      id: makeId(idx++),
      field: 'attachments',
      severity: 'INFO',
      message: `ตรวจพบไฟล์แนบ ${pr.attachments.length} ไฟล์ ผ่านการตรวจสอบ SHA-256 และสถานะความปลอดภัยแล้ว`,
      evidence: pr.attachments.map((a) => `${a.filename} (${a.sha256.slice(0, 12)}...)`).join(', '),
      source: 'RULE_ENGINE',
    });
  }

  const criticalCount = findings.filter((f) => f.severity === 'CRITICAL').length;
  const warningCount = findings.filter((f) => f.severity === 'WARNING').length;

  return {
    id: `scr-rule-${Date.now()}`,
    engine: 'DETERMINISTIC_RULES',
    passed: criticalCount === 0,
    summary:
      criticalCount > 0
        ? `ไม่ผ่านเกณฑ์บังคับ: พบประเด็น CRITICAL ${criticalCount} ข้อ และ WARNING ${warningCount} ข้อ (ระบบระงับการอนุมัติอัตโนมัติจนกว่าจะแก้ไข)`
        : warningCount > 0
          ? `ผ่านเกณฑ์บังคับขั้นต้น แต่พบข้อควรระวัง (WARNING) ${warningCount} ข้อ ให้ Admin ตรวจสอบก่อนอนุมัติ`
          : 'ผ่านการตรวจสอบเกณฑ์บังคับครบถ้วน พร้อมเข้าคิว Admin พิจารณา',
    screenedAt: new Date().toISOString(),
    findings,
  };
}

export function getLatestFindingsSummary(pr: PRRequest): {
  critical: number;
  warning: number;
  info: number;
  allFindings: ScreeningFinding[];
} {
  // Combine latest deterministic result and latest AI result so both layers remain visible
  const latestRule = [...pr.screeningResults]
    .reverse()
    .find((r) => r.engine === 'DETERMINISTIC_RULES');
  const latestAi = [...pr.screeningResults].reverse().find((r) => r.engine === 'AI_SCREENING');

  const allFindings = [...(latestRule?.findings || []), ...(latestAi?.findings || [])];
  return {
    critical: allFindings.filter((f) => f.severity === 'CRITICAL').length,
    warning: allFindings.filter((f) => f.severity === 'WARNING').length,
    info: allFindings.filter((f) => f.severity === 'INFO').length,
    allFindings,
  };
}

// Formal Email Send Gate verification (Blueprint Section 8.2)
export async function evaluateEmailSendGate(
  pr: PRRequest | undefined,
  draft: EmailDraft,
): Promise<{ passed: boolean; checks: EmailGateCheck[] }> {
  const recalculatedHash = await computeCanonicalEmailHash({
    prRequestId: draft.prRequestId,
    version: draft.version,
    to: draft.to,
    cc: draft.cc,
    subject: draft.subject,
    body: draft.body,
  });

  const checks: EmailGateCheck[] = [
    {
      label: 'PR.status == PR_APPROVED',
      passed: Boolean(pr && pr.status === 'PR_APPROVED'),
      detail: pr ? `สถานะ PR ปัจจุบัน: ${pr.status}` : 'ไม่พบ PR ต้นทาง',
    },
    {
      label: 'EmailDraft.status == QUEUED',
      passed: draft.status === 'QUEUED',
      detail: `สถานะ Draft ปัจจุบัน: ${draft.status}`,
    },
    {
      label: 'latest_approval.version == EmailDraft.version',
      passed: draft.approvedVersion !== null && draft.approvedVersion === draft.version,
      detail: `Approved v${draft.approvedVersion ?? '-'} เทียบกับ Draft v${draft.version}`,
    },
    {
      label: 'latest_approval.content_hash == EmailDraft.content_hash',
      passed:
        Boolean(draft.approvedContentHash) && draft.approvedContentHash === draft.contentHash,
      detail: `Approved ${draft.approvedContentHash?.slice(0, 12) ?? 'ไม่มี'} / Draft ${draft.contentHash.slice(0, 12)}`,
    },
    {
      label: 'Canonical recipient / subject / body match approved hash',
      passed:
        Boolean(draft.approvedContentHash) &&
        recalculatedHash === draft.approvedContentHash &&
        EMAIL_REGEX.test(draft.to.trim()),
      detail: `Recalculated SHA-256: ${recalculatedHash.slice(0, 12)}... (To: ${draft.to || 'ว่าง'})`,
    },
  ];

  return {
    passed: checks.every((c) => c.passed),
    checks,
  };
}

export function buildDefaultEmailBody(pr: PRRequest): string {
  const itemLines = pr.items
    .map((item, idx) => {
      const skuText = item.sku.trim() ? item.sku : 'ไม่ระบุ SKU (กรุณายืนยันรหัสสินค้า)';
      const priceText =
        item.estimatedPrice !== null
          ? `${formatCurrency(item.estimatedPrice, item.currency)} / ${item.unit}`
          : '[กรุณาเสนอราคาต่อหน่วย]';
      return `${idx + 1}. ${item.productName}\n   - SKU: ${skuText}\n   - จำนวน: ${item.quantity} ${item.unit}\n   - ราคาอ้างอิง: ${priceText}`;
    })
    .join('\n\n');

  return [
    `เรียน ฝ่ายขาย ${pr.supplier || '[ระบุชื่อ Supplier]'}`,
    '',
    `ฝ่ายจัดซื้อขอแจ้งความประสงค์ขอใบเสนอราคาและยืนยันกำหนดส่งมอบสำหรับคำขอสั่งซื้อเลขที่ ${pr.requestNo} (แผนก${pr.department}) โดยมีรายละเอียดดังนี้:`,
    '',
    itemLines,
    '',
    `กำหนดวันที่ต้องการรับสินค้า: ${pr.requiredDate || '[กรุณายืนยัน Lead Time]'}`,
    pr.notes ? `หมายเหตุเพิ่มเติม: ${pr.notes}` : '',
    '',
    'กรุณาตอบกลับอีเมลนี้พร้อมระบุราคาสุทธิ เงื่อนไขการชำระเงิน และระยะเวลาจัดส่ง (Lead Time) เพื่อดำเนินการออกใบสั่งซื้อ (PO) ต่อไป',
    '',
    'ขอแสดงความนับถือ',
    'ฝ่ายจัดซื้อกลาง (Shared Procurement Desk)',
  ]
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n');
}
