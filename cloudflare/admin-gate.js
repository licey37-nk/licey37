/* ============================================================
   L37 ADMIN GATE — серверная проверка мастер-пароля админа.
   МБОУ «Лицей №37» г. Нижнекамска.

   Деплой: Cloudflare Dashboard → Workers & Pages → Create →
   «Hello World» → вставить этот файл вместо src/index.js → Deploy.
   Затем Settings → Variables and Secrets → добавить:
     ADMIN_PASSWORD  (тип Secret) — мастер-пароль Супер-Админа.
   Полученный URL воркера вписать в index.html и admin.html
   вместо PASTE_WORKER_URL_HERE (см. cloudflare/README.md).

   Пароль нигде не хранится на сайте и не покидает этот воркер.
   Смена пароля: Settings → Variables → ADMIN_PASSWORD → Edit.
   ============================================================ */

const SITE_ORIGIN = 'https://licey37-nk.github.io';
const TOKEN_TTL_MS = 2 * 60 * 60 * 1000;
const MAX_FAILS = 5;
const LOCK_MS = 60 * 1000;

const CORS = {
  'Access-Control-Allow-Origin': SITE_ORIGIN,
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Vary': 'Origin'
};

const fails37 = new Map();

function json37(body, status) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: Object.assign({ 'Content-Type': 'application/json' }, CORS)
  });
}

function safeEq37(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function b64u37(bytes) {
  let s = '';
  const arr = new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i++) s += String.fromCharCode(arr[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64uToBytes37(str) {
  const pad = str.replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(pad + '='.repeat((4 - pad.length % 4) % 4));
  const arr = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
  return arr;
}

async function hmacKey37(password) {
  const seed = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode('l37-admin-gate::v1::' + password)
  );
  return crypto.subtle.importKey('raw', seed, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
}

async function makeToken37(password) {
  const payload = { exp: Date.now() + TOKEN_TTL_MS };
  const data = new TextEncoder().encode(JSON.stringify(payload));
  const key = await hmacKey37(password);
  const sig = await crypto.subtle.sign('HMAC', key, data);
  return { token: b64u37(data) + '.' + b64u37(sig), exp: payload.exp };
}

async function verifyToken37(token, password) {
  try {
    const parts = String(token || '').split('.');
    if (parts.length !== 2) return null;
    const payload = JSON.parse(new TextDecoder().decode(b64uToBytes37(parts[0])));
    if (!payload || typeof payload.exp !== 'number' || payload.exp < Date.now()) return null;
    const key = await hmacKey37(password);
    const expect = b64u37(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(JSON.stringify(payload))));
    if (!safeEq37(parts[1], expect)) return null;
    return payload;
  } catch (e) {
    return null;
  }
}

function ipOf37(request) {
  return request.headers.get('CF-Connecting-IP') || 'unknown';
}

function lockState37(ip, isSuccess) {
  const now = Date.now();
  const rec = fails37.get(ip) || { count: 0, until: 0 };
  if (rec.until > now) return { locked: true, left: rec.until - now };
  if (isSuccess) {
    fails37.delete(ip);
    return { locked: false, left: 0 };
  }
  rec.count += 1;
  if (rec.count >= MAX_FAILS) {
    rec.until = now + LOCK_MS;
    rec.count = 0;
  }
  fails37.set(ip, rec);
  return { locked: false, left: 0 };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

    if (request.method === 'GET' && url.pathname === '/health') {
      return json37({ ok: true, service: 'l37-admin-gate' });
    }

    if (request.method !== 'POST') return json37({ ok: false, error: 'method' }, 405);

    let body = {};
    try { body = await request.json(); } catch (e) { /* пустое тело */ }

    const ip = ipOf37(request);
    const password = String((env && env.ADMIN_PASSWORD) || '');

    if (url.pathname === '/login') {
      if (!password) return json37({ ok: false, error: 'not_configured' }, 500);
      const pre = fails37.get(ip);
      if (pre && pre.until > Date.now()) {
        return json37({ ok: false, error: 'locked', left: pre.until - Date.now() }, 429);
      }
      const given = String(body.password || '');
      if (!safeEq37(given, password)) {
        const st = lockState37(ip, false);
        return json37({ ok: false, error: 'wrong_pass', left: st.left }, 401);
      }
      lockState37(ip, true);
      const t = await makeToken37(password);
      return json37({ ok: true, token: t.token, exp: t.exp });
    }

    if (url.pathname === '/check') {
      if (!password) return json37({ ok: false, error: 'not_configured' }, 500);
      const payload = await verifyToken37(body.token, password);
      if (!payload) return json37({ ok: false, error: 'bad_token' }, 401);
      return json37({ ok: true, exp: payload.exp });
    }

    return json37({ ok: false, error: 'not_found' }, 404);
  }
};
