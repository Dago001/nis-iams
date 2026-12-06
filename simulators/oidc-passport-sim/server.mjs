import http from 'node:http';
import crypto from 'node:crypto';

const PORT = Number(process.env.PORT || 4101);
const KEYCLOAK_PUBLIC = process.env.KEYCLOAK_PUBLIC_URL || 'http://localhost:8080';
const KEYCLOAK_INTERNAL = process.env.KEYCLOAK_INTERNAL_URL || 'http://127.0.0.1:8080';
const REALM = process.env.KEYCLOAK_REALM || 'nis-iams';
const CLIENT_ID = process.env.OIDC_CLIENT_ID || 'nis-passport-sim';
const REDIRECT_URI = process.env.OIDC_REDIRECT_URI || `http://localhost:${PORT}/callback`;

// In-memory PKCE state & simulator sessions (dev/test simulator only)
const pendingStates = new Map();
const sessions = new Map();

function base64Url(buffer) {
  return buffer.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  return Object.fromEntries(
    header.split(';').map((c) => c.trim().split('=').map(decodeURIComponent)).filter(([k]) => k)
  );
}

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

function renderHtml(body, title = 'PIAP-SIM — NIS Passport OIDC Simulator') {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: Inter, system-ui, sans-serif; background: #F7F9F7; color: #123B27; margin: 0; padding: 32px; }
    .banner { background: #FEF3C7; border: 1px solid #D97706; color: #92400E; padding: 12px 16px; border-radius: 8px; font-weight: 600; margin-bottom: 24px; }
    .card { background: #fff; border: 1px solid #D9E2DB; border-radius: 12px; padding: 28px; max-width: 720px; margin: 0 auto; box-shadow: 0 2px 8px rgba(18,59,39,0.06); }
    .badge { display: inline-block; background: #E8F5E9; color: #207027; border: 1px solid #A5D6A7; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; }
    .btn { display: inline-block; background: #207027; color: #fff; text-decoration: none; padding: 10px 18px; border-radius: 8px; font-weight: 600; margin-top: 12px; }
    .btn-secondary { background: #fff; color: #123B27; border: 1px solid #CBD5E1; margin-left: 8px; }
    dl { display: grid; grid-template-columns: 180px 1fr; gap: 10px 16px; margin-top: 16px; }
    dt { font-weight: 600; color: #475569; }
    dd { margin: 0; font-family: ui-monospace, monospace; }
  </style>
</head>
<body>
  <div class="card">
    <div class="banner">INTEGRATION SIMULATOR — Development &amp; Verification Test Application (Not Production NIS Passport Portal)</div>
    ${body}
  </div>
</body>
</html>`;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host}`);

  if (url.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      status: 'operational',
      service: 'nis-passport-oidc-simulator',
      is_simulator: true,
      protocol: 'OIDC Authorization Code + PKCE (S256)',
      keycloak_realm: REALM,
      timestamp: new Date().toISOString(),
    }));
    return;
  }

  if (url.pathname === '/login') {
    const state = base64Url(crypto.randomBytes(24));
    const verifier = base64Url(crypto.randomBytes(32));
    const challenge = base64Url(crypto.createHash('sha256').update(verifier).digest());
    pendingStates.set(state, { verifier, createdAt: Date.now() });

    const authUrl = new URL(`${KEYCLOAK_PUBLIC}/realms/${REALM}/protocol/openid-connect/auth`);
    authUrl.searchParams.set('client_id', CLIENT_ID);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('scope', 'openid profile email');
    authUrl.searchParams.set('redirect_uri', REDIRECT_URI);
    authUrl.searchParams.set('state', state);
    authUrl.searchParams.set('code_challenge', challenge);
    authUrl.searchParams.set('code_challenge_method', 'S256');

    const loginHint = (url.searchParams.get('login_hint') || '').replace(/\D/g, '').slice(0, 5);
    if (loginHint.length === 5) {
      authUrl.searchParams.set('login_hint', loginHint);
    }

    res.writeHead(302, { Location: authUrl.toString() });
    res.end();
    return;
  }

  if (url.pathname === '/callback') {
    const code = url.searchParams.get('code');
    const state = url.searchParams.get('state');
    const pending = state ? pendingStates.get(state) : null;
    if (!code || !pending) {
      res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(renderHtml('<h1>OIDC Callback Error</h1><p>Invalid or expired PKCE state parameter.</p><a class="btn" href="/login">Retry SSO Login</a>'));
      return;
    }
    pendingStates.delete(state);

    try {
      const form = new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: CLIENT_ID,
        code,
        redirect_uri: REDIRECT_URI,
        code_verifier: pending.verifier,
      });

      const tokenRes = await fetch(`${KEYCLOAK_INTERNAL}/realms/${REALM}/protocol/openid-connect/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
      });

      if (!tokenRes.ok) {
        throw new Error(`Keycloak token exchange failed (${tokenRes.status})`);
      }

      const tokenJson = await tokenRes.json();
      let idClaims = {};
      if (tokenJson.id_token && tokenJson.id_token.split('.').length === 3) {
        idClaims = JSON.parse(Buffer.from(tokenJson.id_token.split('.')[1], 'base64url').toString('utf8'));
      }
      const userinfoRes = await fetch(`${KEYCLOAK_PUBLIC}/realms/${REALM}/protocol/openid-connect/userinfo`, {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      });
      const userinfo = userinfoRes.ok ? await userinfoRes.json() : {};
      const merged = { ...idClaims, ...userinfo };
      if (merged.service_number) merged.service_number = String(merged.service_number).toUpperCase();
      if (merged.preferred_username) merged.preferred_username = String(merged.preferred_username).toUpperCase();

      const sid = base64Url(crypto.randomBytes(24));
      sessions.set(sid, { userinfo: merged, authenticatedAt: new Date().toISOString() });

      res.writeHead(302, {
        'Set-Cookie': `piap_sim_sid=${sid}; HttpOnly; SameSite=Lax; Path=/`,
        Location: '/',
      });
      res.end();
    } catch (err) {
      res.writeHead(502, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(renderHtml(`<h1>OIDC Token Exchange Failed</h1><p>${escapeHtml(err.message)}</p><a class="btn" href="/login">Retry</a>`));
    }
    return;
  }

  if (url.pathname === '/logout') {
    const cookies = parseCookies(req);
    if (cookies.piap_sim_sid) sessions.delete(cookies.piap_sim_sid);
    res.writeHead(302, {
      'Set-Cookie': 'piap_sim_sid=; HttpOnly; Max-Age=0; Path=/',
      Location: '/?signed_out=1',
    });
    res.end();
    return;
  }

  const cookies = parseCookies(req);
  const session = cookies.piap_sim_sid ? sessions.get(cookies.piap_sim_sid) : null;

  // Seamless 1-click SSO launch: skip interstitial landing page and jump straight into Keycloak OIDC PKCE
  if (!session && url.searchParams.get('signed_out') !== '1') {
    const loginHint = (url.searchParams.get('login_hint') || '').replace(/\D/g, '').slice(0, 5);
    const loginTarget = loginHint.length === 5 ? `/login?login_hint=${encodeURIComponent(loginHint)}` : '/login';
    res.writeHead(302, { Location: loginTarget });
    res.end();
    return;
  }

  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  if (session) {
    const u = session.userinfo;
    res.end(renderHtml(`
      <span class="badge">OIDC SSO Verified via Keycloak</span>
      <h1>Passport Issuance &amp; Adjudication Portal (Simulator)</h1>
      <p>Successfully federated via Keycloak OpenID Connect Authorization Code Flow + PKCE.</p>
      <dl>
        <dt>Service No</dt><dd>${escapeHtml(u.service_number || u.preferred_username || 'N/A')}</dd>
        <dt>Officer Name</dt><dd>${escapeHtml(u.name || `${u.given_name || ''} ${u.family_name || ''}`)}</dd>
        <dt>Email</dt><dd>${escapeHtml(u.email || 'N/A')}</dd>
        <dt>Roles</dt><dd>${escapeHtml(Array.isArray(u.roles) ? u.roles.join(', ') : 'standard_officer')}</dd>
        <dt>SSO Authenticated At</dt><dd>${escapeHtml(session.authenticatedAt)}</dd>
      </dl>
      <a class="btn" href="http://localhost:3000/dashboard">Return to NIS-IAMS Portal</a>
      <a class="btn btn-secondary" href="/logout">Sign Out of Simulator</a>
    `));
  } else {
    res.end(renderHtml(`
      <span class="badge">OIDC Client: ${escapeHtml(CLIENT_ID)}</span>
      <h1>Passport Issuance &amp; Adjudication Portal (Simulator)</h1>
      <p>You have signed out of this simulator session. Click below to sign back in via NIS-IAMS Central SSO.</p>
      <a class="btn" href="/login">Sign in via NIS-IAMS Central SSO</a>
      <a class="btn btn-secondary" href="http://localhost:3000/dashboard">Back to NIS-IAMS</a>
    `));
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[PIAP-SIM] OIDC Integration Simulator listening on http://0.0.0.0:${PORT}`);
});
