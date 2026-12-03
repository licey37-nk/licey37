/* ============================================================
   L37 PUSH SENDER v1 — рассылка Web Push уведомлений лицея №37.
   Запускается GitHub Actions (workflow push-notifications.yml):
     1. Убеждается, что есть хранилище подписок (push-config.json → jsonblob),
        если нет — создаёт и коммитит push-config.json в репозиторий.
     2. Забирает подписки устройств, шлёт каждому уведомление (web-push + VAPID).
     3. Мёртвые подписки (404/410) вычищает из хранилища.
   VAPID-ключи берутся из секретов VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY.
   ============================================================ */
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import webpush from 'web-push';

const CFG = 'push-config.json';
const SITE_URL = process.env.SITE_URL || 'https://licey37-nk.github.io/licey37/';
const log = (...a) => console.log('[l37-push]', ...a);

async function ensureStore() {
  if (fs.existsSync(CFG)) {
    try {
      const c = JSON.parse(fs.readFileSync(CFG, 'utf8'));
      if (c && c.store) return null;
    } catch (e) { /* пересоздадим */ }
  }
  log('хранилища подписок нет — создаю…');
  const res = await fetch('https://jsonblob.com/api/jsonBlob', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify({ subs: [] })
  });
  if (!res.ok) throw new Error('jsonblob create failed: ' + res.status);
  const loc = res.headers.get('location') || res.headers.get('Location');
  if (!loc) throw new Error('jsonblob: нет Location-заголовка');
  const url = loc.startsWith('http') ? loc : 'https://jsonblob.com' + loc;
  fs.writeFileSync(CFG, JSON.stringify({ store: url }, null, 2) + '\n');
  log('хранилище создано:', url);
  try {
    execSync('git config user.name "l37-push-bot" && git config user.email "41898282+github-actions[bot]@users.noreply.github.com" && git add push-config.json && git commit -m "push: init subscription store" && git push origin HEAD:' + (process.env.GITHUB_REF_NAME || 'main'), { stdio: 'inherit' });
  } catch (e) {
    log('не удалось закоммитить push-config.json:', e.message);
  }
  return url;
}

const store = await ensureStore();

let vPub = process.env.VAPID_PUBLIC_KEY;
if (!vPub && fs.existsSync('vapid-public.key')) {
  vPub = fs.readFileSync('vapid-public.key', 'utf8').trim();
}
const vPriv = process.env.VAPID_PRIVATE_KEY;
if (!vPub || !vPriv) {
  log('⚠️ Нет VAPID-ключей: добавь секрет VAPID_PRIVATE_KEY (Settings → Secrets and variables → Actions → New repository secret).');
  log('   Публичный ключ читается из vapid-public.key. Пуши не отправлены.');
  process.exit(0);
}
const subs = await fetch(store, { headers: { 'Accept': 'application/json' } })
  .then((r) => r.json())
  .then((d) => (Array.isArray(d && d.subs) ? d.subs : []))
  .catch(() => []);
log('подписанных устройств:', subs.length);

if (!subs.length) {
  log('пока никто не подписался — нечего рассылать.');
  process.exit(0);
}

const payload = JSON.stringify({
  title: process.env.PUSH_TITLE || '📢 Лицей №37',
  body: process.env.PUSH_BODY || '',
  open: process.env.PUSH_OPEN || '',
  url: SITE_URL
});
const opts = {
  vapidDetails: { subject: 'mailto:licey37-nk@users.noreply.github.com', publicKey: vPub, privateKey: vPriv },
  TTL: 3600
};

let sent = 0;
const keep = [];
for (const s of subs) {
  if (!s || !s.endpoint) continue;
  try {
    await webpush.sendNotification(s, payload, opts);
    keep.push(s);
    sent++;
  } catch (e) {
    const code = e && e.statusCode;
    if (code === 404 || code === 410) {
      log('подписка устарела (удалена браузером), вычищаю: …' + String(s.endpoint).slice(-12));
    } else {
      keep.push(s);
      log('ошибка отправки:', code || '', (e && e.message) || e);
    }
  }
}

await fetch(store, {
  method: 'PUT',
  headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
  body: JSON.stringify({ subs: keep })
}).catch((e) => log('не удалось обновить хранилище:', e.message));

log(`готово: отправлено ${sent} из ${subs.length}.`);
