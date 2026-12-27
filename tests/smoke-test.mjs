import { spawn } from 'node:child_process';
import path from 'node:path';

const PORT = String(process.env.TEST_PORT || 3210);
const BASE = `http://127.0.0.1:${PORT}`;
const TEST_ORIGIN = 'https://procuregate-test.vercel.app';
const ROOT_DIR = path.resolve(import.meta.dirname, '..');

async function req(method, urlPath, { token, body, headers: extraHeaders = {} } = {}) {
  const headers = { ...extraHeaders };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${BASE}${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    // non-JSON response
  }
  return { status: res.status, json, text, headers: res.headers };
}

async function waitForServer(timeoutMs = 20000) {
  const start = Date.now();
  let lastErr = '';
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(`${BASE}/api/v1/health`);
      if (r.ok) return { ok: true };
      lastErr = `HTTP ${r.status}`;
    } catch (e) {
      lastErr = e?.message || String(e);
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  return { ok: false, lastErr };
}

const results = [];
function check(name, pass, detail = '') {
  results.push({ name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'} | ${name}${detail ? ` -> ${detail}` : ''}`);
}

const server = spawn(process.execPath, ['server.ts'], {
  cwd: ROOT_DIR,
  env: {
    ...process.env,
    NODE_ENV: 'production',
    PORT,
    CORS_ALLOWED_ORIGINS: TEST_ORIGIN,
    ADMIN_BOOTSTRAP_PASSCODE: '',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});

let serverLogs = '';
server.stdout.on('data', (d) => (serverLogs += d.toString()));
server.stderr.on('data', (d) => (serverLogs += d.toString()));

try {
  const waitRes = await waitForServer();
  check(
    'Server startup (production)',
    waitRes.ok,
    waitRes.ok ? `listening on :${PORT}` : `${serverLogs.trim()} | lastErr=${waitRes.lastErr}`,
  );
  if (!waitRes.ok) {
    process.exitCode = 1;
  } else {
    const home = await req('GET', '/');
    check('GET / returns ProcureGate HTML', home.status === 200 && home.text.includes('ProcureGate'), `HTTP ${home.status}`);

    const cors = await req('OPTIONS', '/api/v1/auth/login', {
      headers: { Origin: TEST_ORIGIN, 'Access-Control-Request-Method': 'POST' },
    });
    check(
      'CORS preflight allows configured origin',
      cors.status === 204 && cors.headers.get('access-control-allow-origin') === TEST_ORIGIN,
      `HTTP ${cors.status} ACAO=${cors.headers.get('access-control-allow-origin')}`,
    );

    const corsDenied = await req('OPTIONS', '/api/v1/auth/login', {
      headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'POST' },
    });
    check(
      'CORS preflight denies unknown origin',
      corsDenied.status === 204 && !corsDenied.headers.get('access-control-allow-origin'),
      `HTTP ${corsDenied.status} ACAO=${corsDenied.headers.get('access-control-allow-origin')}`,
    );

    const health = await req('GET', '/api/v1/health');
    check('GET /api/v1/health', health.status === 200 && health.json?.data?.status === 'ok', `aiConfigured=${health.json?.data?.aiConfigured}`);

    const unauth = await req('GET', '/api/v1/admin/users');
    check('Unauthenticated admin access -> 401', unauth.status === 401 && unauth.json?.error?.code === 'UNAUTHORIZED', `HTTP ${unauth.status}`);

    const testPass = 'SmokeTestPass123!';
    const weak = await req('POST', '/api/v1/auth/setup-initial', { body: { password: '123' } });
    check('Weak initial password rejected -> 400', weak.status === 400, `HTTP ${weak.status}`);

    const setup = await req('POST', '/api/v1/auth/setup-initial', { body: { password: testPass } });
    check('Initial password setup -> 200', setup.status === 200 && setup.json?.data?.configured === true, `HTTP ${setup.status}`);

    const userLogin = await req('POST', '/api/v1/auth/login', { body: { email: 'karn.w@company.co.th', password: testPass } });
    const userToken = userLogin.json?.data?.token;
    check('USER login succeeds', userLogin.status === 200 && userLogin.json?.data?.user?.role === 'USER', `HTTP ${userLogin.status}`);

    const userBlocked = await req('GET', '/api/v1/admin/users', { token: userToken });
    check('USER blocked from admin users -> 403', userBlocked.status === 403, `HTTP ${userBlocked.status}`);

    const reg = await req('POST', '/api/v1/auth/register', {
      body: {
        displayName: 'ทดสอบ ระบบ',
        department: 'ฝ่ายทดสอบ',
        email: 'smoke-user@company.co.th',
        requestedRole: 'ADMIN',
        password: 'NewUserPass1!',
        reason: 'Automated smoke test',
      },
    });
    const newUserId = reg.json?.data?.user?.id;
    check('Registration creates pending USER', reg.status === 201 && reg.json?.data?.user?.role === 'USER' && reg.json?.data?.user?.active === false, `HTTP ${reg.status}`);

    const adminLogin = await req('POST', '/api/v1/auth/login', { body: { email: 'suvimol.k@company.co.th', password: testPass } });
    const adminToken = adminLogin.json?.data?.token;
    const escalate = await req('POST', `/api/v1/admin/users/${newUserId}/decision`, {
      token: adminToken,
      body: { decision: 'APPROVE', assignedRole: 'ADMIN' },
    });
    check('ADMIN privilege escalation blocked -> 403', escalate.status === 403 && escalate.json?.error?.code === 'PRIVILEGE_ESCALATION_BLOCKED', `HTTP ${escalate.status}`);

    const unapprovedDraft = await req('POST', '/api/v1/ai/draft-email', {
      token: adminToken,
      body: { pr: { requestNo: 'PR-TEST-001', status: 'PENDING_REVIEW' } },
    });
    check('AI draft-email rejects unapproved PR -> 403', unapprovedDraft.status === 403, `HTTP ${unapprovedDraft.status}`);

    const logout = await req('POST', '/api/v1/auth/logout', { token: userToken });
    const meAfter = await req('GET', '/api/v1/auth/me', { token: userToken });
    check('Logout revokes session token', logout.status === 200 && meAfter.status === 401, `logout=${logout.status}, meAfter=${meAfter.status}`);
  }
} finally {
  server.kill();
}

const passed = results.filter((r) => r.pass).length;
console.log(`\nSUMMARY: ${passed}/${results.length} checks passed.`);
if (passed !== results.length) process.exitCode = 1;
