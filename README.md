# ProcureGate — PR Screening & Procurement Email Automation

Web application for Purchase Requisition (PR) intake, deterministic + AI-assisted screening, human-in-the-loop PR approval, version-locked supplier email approval (SHA-256 content hash), Procurement Chat, reporting views, and audit logging.

## Tech Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Vite, Lucide Icons
- **Backend**: Node.js (22+), Express (`server.ts`)
- **AI**: `@google/genai` (server-side only via `/api/v1/ai/*`)
- **Auth & RBAC**: Server-side Email + Password (`scrypt` salted hashes, HMAC-SHA256 bearer sessions) with roles `USER`, `ADMIN`, `EMAIL_APPROVER`, and `SUPER_ADMIN`

## Quick Start (Local / Antigravity)

1. **Install dependencies** (requires Node.js 20.19+ or 22+):
   ```bash
   npm install
   ```

2. **Configure environment variables**:
   ```bash
   cp .env.example .env
   ```
   Edit `.env` and fill in:
   - `GEMINI_API_KEY` — Gemini API key for AI Screening, Email Drafting, and Procurement Chat
   - `SESSION_SECRET` — Random secret string (minimum 16 characters) for signing session tokens
   - `ADMIN_BOOTSTRAP_PASSCODE` *(optional)* — Initial password for seeded accounts (if omitted, the login screen offers a one-time initial password setup on first run)

3. **Run in development mode** (Express API + Vite frontend on port 3000):
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.

4. **Type-check & Production build**:
   ```bash
   npm run lint
   npm run build
   NODE_ENV=production npm start
   ```

## Seeded Accounts (RBAC)

| Role | Email | Permissions |
| --- | --- | --- |
| `USER` | `karn.w@company.co.th` | Create PRs, view/edit own PRs, Procurement Chat |
| `ADMIN` | `suvimol.k@company.co.th` | Screen/approve/reject PRs, create email drafts, approve `USER` registrations |
| `EMAIL_APPROVER` | `thanakorn.r@company.co.th` | Review and approve email drafts locked to version + SHA-256 hash |
| `SUPER_ADMIN` | `admin.sec@company.co.th` | Full access, user approval/role management, system controls |

## Project Structure

```text
.
├── server.ts                       # Express API, auth/RBAC, AI routes, Vite dev/static serving
├── index.html                      # HTML entry point
├── package.json                    # Scripts & dependencies
├── .env.example                    # Environment variable template
├── vite.config.ts                  # Vite + Tailwind v4 configuration
├── tsconfig.json                   # TypeScript configuration
└── src/
    ├── App.tsx                     # App shell, navigation, RBAC guards, workflow state
    ├── main.tsx                    # React entry point
    ├── index.css                   # Tailwind CSS v4 styles
    ├── types/procurement.ts        # Domain types (PR, Screening, EmailDraft, Audit, Auth)
    ├── lib/workflowEngine.ts       # Deterministic rules, SHA-256 hash helpers, role rules
    ├── data/seedData.ts            # Initial PR, screening, email, and audit records
    └── components/
        ├── LoginView.tsx           # Single-page Email+Password login & registration request
        ├── DashboardView.tsx       # Role-aware KPI dashboard
        ├── PRPortalView.tsx        # PR creation, detail, screening, and approval queue
        ├── EmailApprovalView.tsx   # Email draft versioning, hash verification, send gate
        ├── ProcurementChatView.tsx # Role-scoped AI Procurement Chat
        ├── SheetsReportingView.tsx # Reporting tabs & CSV export
        ├── AuditLogView.tsx        # Append-only audit trail
        └── UserManagementView.tsx  # Pending registration approvals & role management
```

## Notes for Next-Stage Production Hardening

- Replace in-memory user/session maps in `server.ts` and browser `localStorage` workflow state with PostgreSQL (or another persistent database).
- Connect Gmail Shared Inbox OAuth and Google Sheets API sync via background workers as specified in the project blueprint.
