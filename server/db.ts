import pg from 'pg';

const { Pool } = pg;

export type DbMode = 'postgres' | 'memory';

let pool: pg.Pool | null = null;
let dbReady = false;

export function isPostgresConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

export function getDbMode(): DbMode {
  return dbReady && pool ? 'postgres' : 'memory';
}

export function getPool(): pg.Pool | null {
  return pool;
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL,
  requested_role TEXT,
  registration_reason TEXT,
  department TEXT NOT NULL,
  auth_provider TEXT NOT NULL DEFAULT 'EMAIL_PASSWORD',
  mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  approval_status TEXT NOT NULL DEFAULT 'APPROVED',
  password_salt TEXT,
  password_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sessions (
  session_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at BIGINT NOT NULL,
  expires_at BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS pr_requests (
  id TEXT PRIMARY KEY,
  request_no TEXT NOT NULL UNIQUE,
  requester_id TEXT NOT NULL,
  requester_name TEXT NOT NULL,
  requester_email TEXT NOT NULL,
  department TEXT NOT NULL,
  cost_center TEXT NOT NULL DEFAULT '',
  channel TEXT NOT NULL,
  request_type TEXT NOT NULL,
  supplier TEXT NOT NULL DEFAULT '',
  supplier_email TEXT NOT NULL DEFAULT '',
  required_date TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL,
  admin_owner_name TEXT NOT NULL DEFAULT '',
  source_message_id TEXT UNIQUE,
  source_thread_id TEXT,
  raw_email_text TEXT,
  info_request_note TEXT,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
  screening_results JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pr_requests_requester_id ON pr_requests(requester_id);
CREATE INDEX IF NOT EXISTS idx_pr_requests_status ON pr_requests(status);

CREATE TABLE IF NOT EXISTS email_drafts (
  id TEXT PRIMARY KEY,
  pr_request_id TEXT NOT NULL REFERENCES pr_requests(id) ON DELETE CASCADE,
  pr_no TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  recipient_to TEXT NOT NULL,
  recipient_cc TEXT NOT NULL DEFAULT '',
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  status TEXT NOT NULL,
  approved_version INTEGER,
  approved_content_hash TEXT,
  approved_by_id TEXT,
  approved_by_name TEXT,
  approved_at TIMESTAMPTZ,
  idempotency_key TEXT NOT NULL UNIQUE,
  gmail_message_id TEXT,
  sent_at TIMESTAMPTZ,
  last_error TEXT,
  events JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS approvals (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  pr_no TEXT NOT NULL,
  decision TEXT NOT NULL,
  approver_id TEXT NOT NULL,
  approver_name TEXT NOT NULL,
  approver_role TEXT NOT NULL,
  approved_version INTEGER,
  content_hash TEXT,
  comments TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  metadata TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);

CREATE TABLE IF NOT EXISTS outbox_events (
  id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  record_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING',
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sync_logs (
  id TEXT PRIMARY KEY,
  integration TEXT NOT NULL,
  record_id TEXT NOT NULL,
  sync_time TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  result TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 1,
  error_message TEXT NOT NULL DEFAULT '-'
);
`;

export async function initDatabase(): Promise<DbMode> {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    console.log('DATABASE_URL not set — running with in-memory store (dev/test fallback).');
    return 'memory';
  }

  const isInternal =
    connectionString.includes('.railway.internal') ||
    connectionString.includes('localhost') ||
    connectionString.includes('127.0.0.1');

  pool = new Pool({
    connectionString,
    ssl: isInternal ? false : { rejectUnauthorized: false },
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
  });

  // Verify connectivity and run idempotent schema migration
  const client = await pool.connect();
  try {
    await client.query(SCHEMA_SQL);
    dbReady = true;
    console.log('PostgreSQL connected and schema verified.');
    return 'postgres';
  } finally {
    client.release();
  }
}

export async function dbPing(): Promise<boolean> {
  if (!pool || !dbReady) return false;
  try {
    await pool.query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}

export interface DbAuditInput {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata: string;
}

export async function writeAuditLog(entry: DbAuditInput): Promise<void> {
  if (!pool || !dbReady) return;
  try {
    await pool.query(
      `INSERT INTO audit_logs (id, actor_id, actor_name, actor_role, action, entity_type, entity_id, metadata)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        entry.id,
        entry.actorId,
        entry.actorName,
        entry.actorRole,
        entry.action,
        entry.entityType,
        entry.entityId,
        entry.metadata,
      ],
    );
  } catch (err) {
    console.error('Failed to write audit log:', err instanceof Error ? err.message : err);
  }
}
