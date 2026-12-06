import http from 'node:http';
import crypto from 'node:crypto';

const PORT = Number(process.env.PORT || 4102);
const EXPECTED_TOKEN = process.env.API_TOKEN || 'nis-sim-hr-api-token-2026-verified';

let simulatedState = 'operational'; // operational | degraded | maintenance | unavailable

const MOCK_OFFICERS = {
  'NIS/2018/00101': { service_number: 'NIS/2018/00101', name: 'DCI Adebayo Ogunleye', directorate: 'ICT & Cybersecurity', formation: 'Service Headquarters, Abuja', status: 'active' },
  'NIS/2019/00205': { service_number: 'NIS/2019/00205', name: 'ACI Amina Ibrahim', directorate: 'ICT & Cybersecurity', formation: 'Service Headquarters, Abuja', status: 'active' },
  'NIS/2020/00412': { service_number: 'NIS/2020/00412', name: 'CSI Chukwuemeka Nwosu', directorate: 'Passport & Other Travel Documents', formation: 'Lagos State Command, Ikoyi', status: 'active' },
  'NIS/2021/00899': { service_number: 'NIS/2021/00899', name: 'SI Fatima Bello', directorate: 'Internal Audit & Compliance', formation: 'Service Headquarters, Abuja', status: 'active' },
};

function sendJson(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(payload));
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host}`);

  if (url.pathname === '/health') {
    if (simulatedState === 'unavailable') {
      sendJson(res, 500, { status: 'unavailable', service: 'nis-hr-api-simulator', is_simulator: true, message: 'Simulated upstream database failure.' });
      return;
    }
    if (simulatedState === 'maintenance') {
      sendJson(res, 503, { status: 'maintenance', service: 'nis-hr-api-simulator', is_simulator: true, message: 'Simulated planned maintenance window.' });
      return;
    }
    sendJson(res, 200, {
      status: simulatedState,
      service: 'nis-hr-api-simulator',
      is_simulator: true,
      message: simulatedState === 'degraded' ? 'Simulated degraded latency mode.' : 'Personnel Nominal Roll Simulator operational.',
      timestamp: new Date().toISOString(),
    });
    return;
  }

  if (url.pathname === '/admin/simulate-state' && req.method === 'POST') {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => {
      try {
        const parsed = JSON.parse(body || '{}');
        if (['operational', 'degraded', 'maintenance', 'unavailable'].includes(parsed.state)) {
          simulatedState = parsed.state;
          sendJson(res, 200, { simulated_state: simulatedState, is_simulator: true });
          return;
        }
      } catch {}
      sendJson(res, 400, { error: 'Invalid state. Expected operational, degraded, maintenance, or unavailable.' });
    });
    return;
  }

  if (url.pathname.startsWith('/api/officers/')) {
    const auth = req.headers.authorization || '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
    const valid = token.length === EXPECTED_TOKEN.length && crypto.timingSafeEqual(Buffer.from(token), Buffer.from(EXPECTED_TOKEN));
    if (!valid) {
      sendJson(res, 401, { error: 'UNAUTHORIZED', message: 'Valid Bearer API token required.' });
      return;
    }

    const serviceNumber = decodeURIComponent(url.pathname.replace('/api/officers/', '')).toUpperCase();
    const record = MOCK_OFFICERS[serviceNumber];
    if (!record) {
      sendJson(res, 404, { error: 'NOT_FOUND', message: 'Officer record not found in simulator directory.' });
      return;
    }

    sendJson(res, 200, { is_simulator: true, data: record });
    return;
  }

  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(`<!doctype html><html><body style="font-family:Inter,sans-serif;padding:32px;background:#F7F9F7;color:#123B27">
    <div style="background:#FEF3C7;border:1px solid #D97706;padding:12px 16px;border-radius:8px;margin-bottom:20px;font-weight:600">
      INTEGRATION SIMULATOR — NIS Personnel &amp; Nominal Roll REST API (Not Production HR System)
    </div>
    <h1>PNRS-SIM Status: ${simulatedState.toUpperCase()}</h1>
    <p>Endpoints: <code>GET /health</code>, <code>GET /api/officers/{service_number}</code> (Bearer auth required).</p>
  </body></html>`);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[PNRS-SIM] REST API Integration Simulator listening on http://0.0.0.0:${PORT}`);
});
