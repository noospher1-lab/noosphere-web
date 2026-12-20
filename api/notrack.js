import { kv } from '@vercel/kv';
import { OWNER_IP_TTL, ipKey, clientIp, overLimit, hasOwnerCookie } from './_analytics.js';

// Пометить этот браузер (и на сутки — его сеть) как «не считать».
//   POST /api/notrack          — включить / продлить
//   POST /api/notrack?off=1    — выключить
// Без пароля: пометка только убирает из статистики самого помечающего.
const COOKIE_AGE = 2 * 365 * 24 * 3600;

export default async function handler(req, res) {
  // GET — диагностика для страницы /me: что сервер видит у этого запроса.
  // Ничего не пишет; IP не отдаёт, только страну и совпадение с сетью владельца.
  if (req.method === 'GET') {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({
      cookie: hasOwnerCookie(req),
      ownerNet: Boolean(await kv.get(await ipKey(req))),
      country: String(req.headers['x-vercel-ip-country'] || '').slice(0, 2),
      ua: String(req.headers['user-agent'] || '').slice(0, 200),
    });
  }
  if (req.method !== 'POST') return res.status(405).end();
  if (await overLimit(kv, `rln:${clientIp(req)}`, 30)) return res.status(429).end();
  const key = await ipKey(req);
  const off = (req.query || {}).off === '1';
  if (off) {
    await kv.del(key);
    res.setHeader('Set-Cookie', '_nt=; Path=/; Max-Age=0; Secure; SameSite=Lax');
  } else {
    await kv.set(key, '1', { ex: OWNER_IP_TTL });
    res.setHeader('Set-Cookie', `_nt=1; Path=/; Max-Age=${COOKIE_AGE}; Secure; SameSite=Lax; HttpOnly`);
  }
  res.status(200).json({ ok: true, off });
}
