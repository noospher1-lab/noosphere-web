import { kv } from '@vercel/kv';
import { PREFIX, PAGE_KEYS, PCTS, BOT_UA, clientIp, overLimit, isOwner } from './_analytics.js';

// Separates a real read from a quick skim when computing "engaged" completion rate.
const DWELL_THRESHOLD_MS = 30000;

// Грубый лимит: событий с одного IP в минуту. Чтения сайта — это ~6 событий на
// страницу (view + 4 progress + dwell); 120/мин с запасом покрывает норму и
// режет автоматическую накрутку/забивание KV.
const RATE_LIMIT = 120;

// Цель внешнего клика: хост или graph:<действие> (см. track.js).
const OUT_TARGET = /^[a-z0-9.-]{1,60}(:[a-z]{1,20})?$/;

// Оставляем только «безопасные» символы — реестры (source/lang) не должны
// содержать HTML/управляющих символов, даже несмотря на экранирование
// на стороне дашборда (defense-in-depth).
function sanitize(v, max) {
  return String(v).replace(/[^\w.:+/@-]/g, '').slice(0, max);
}

function hourBucket() {
  const now = new Date();
  const date = now.toISOString().slice(0, 10);
  return { now, date, h: now.getUTCHours(), day: `${PREFIX}t:${date}` };
}

// Просмотр страницы. Раскладка по часам UTC живёт в хеше дня <PREFIX>t:<дата>:
//   pv:<ч>          просмотры страниц
//   s:<ч>           визиты (новые сессии, см. track.js)
//   u:<ч>           уникальные посетители часа
//   g:<ч>           переходы в граф (graph.noosphere.live)
//   pv:<page>:<ч>   просмотры конкретной страницы
// Дашборд перекладывает часы UTC в часовой пояс того, кто смотрит.
async function recordView(req, { page, visitorId, newSession, lang, source }) {
  const { now, date, h, day } = hourBucket();

  // Уникальность за час — HyperLogLog: pfadd отвечает 1, только если посетитель
  // в этом часе новый, и тогда же растёт готовый счётчик u:<ч>. Дневных
  // уникальных дашборд добирает объединением часовых HLL (PFCOUNT по ключам) —
  // так они верны и для суток в любом часовом поясе.
  const newInHour = await kv.pfadd(`${PREFIX}u:${date}:${h}`, visitorId);

  const jobs = [
    kv.hincrby(day, `pv:${h}`, 1),
    kv.hincrby(day, `pv:${page}:${h}`, 1),
    kv.hincrby(`${PREFIX}pv`, page, 1),
    kv.incr(`${PREFIX}pv:all`),
    kv.sadd(`${PREFIX}v:all`, visitorId),
    kv.sadd(`${PREFIX}v:${page}`, visitorId),
  ];
  if (newInHour) jobs.push(kv.hincrby(day, `u:${h}`, 1));

  // Источник, страна и язык — свойства визита, а не каждой страницы: иначе
  // переход с главной на манифест записывал пришедшего из Twitter ещё и в «direct».
  if (newSession === true) {
    const src = sanitize(source || 'direct', 90) || 'direct';
    jobs.push(
      kv.hincrby(day, `s:${h}`, 1),
      kv.incr(`${PREFIX}s:all`),
      kv.hincrby(`${PREFIX}entry`, page, 1),
      kv.setnx(`${PREFIX}since`, now.toISOString()),
      kv.hincrby(`${PREFIX}src`, src, 1),
      // кто пришёл из источника — чтобы потом узнать, сколько из них дочитали и дошли до графа
      kv.sadd(`${PREFIX}srcv:${src}`, visitorId),
    );
    // Vercel's free geo header — country code only, raw IP is never read or stored.
    const country = String(req.headers['x-vercel-ip-country'] || '').slice(0, 2).toUpperCase().replace(/[^A-Z]/g, '');
    if (country) jobs.push(
      kv.sadd(`${PREFIX}c:seen`, country),
      kv.sadd(`${PREFIX}c:${country}`, visitorId),
      // визиты по странам и часам — для раскрытого дня в дашборде (с 05.12.2026)
      kv.hincrby(day, `c:${country}:${h}`, 1),
    );
    const l = lang ? sanitize(lang, 10) : '';
    if (l) jobs.push(kv.sadd(`${PREFIX}lang:seen`, l), kv.sadd(`${PREFIX}lang:${l}`, visitorId));
  }
  await Promise.all(jobs);
}

async function recordProgress(page, visitorId, percent) {
  if (!PCTS.includes(percent)) return;
  const added = await kv.sadd(`${PREFIX}ps:${page}:${percent}`, visitorId);
  if (added) await kv.incr(`${PREFIX}p:${page}:${percent}`);
}

async function recordDwell(page, visitorId, ms) {
  if (!Number.isFinite(ms) || ms <= 0 || ms >= 24 * 3600 * 1000) return;
  // Дедуп: один dwell-замер на visitor+page, иначе среднее время
  // накручивается повторными beacon-событиями.
  const added = await kv.sadd(`${PREFIX}dwell-seen:${page}`, visitorId);
  if (!added) return;
  const jobs = [
    kv.incrby(`${PREFIX}dwell:${page}:sum`, Math.round(ms)),
    kv.incr(`${PREFIX}dwell:${page}:n`),
  ];
  if (ms >= DWELL_THRESHOLD_MS) jobs.push(kv.sadd(`${PREFIX}dwell-ok:${page}`, visitorId));
  await Promise.all(jobs);
}

// Клик по внешней ссылке. Граф — главный: ради перехода туда сайт и существует.
async function recordOut(page, visitorId, target) {
  if (typeof target !== 'string' || !OUT_TARGET.test(target)) return;
  const { h, day } = hourBucket();
  const jobs = [
    kv.hincrby(`${PREFIX}out`, target, 1),
    kv.sadd(`${PREFIX}outv:${target}`, visitorId),
    kv.hincrby(`${PREFIX}outp`, `${page}>${target}`, 1),
  ];
  if (target === 'graph' || target.startsWith('graph:')) {
    jobs.push(kv.sadd(`${PREFIX}graph:v`, visitorId), kv.hincrby(day, `g:${h}`, 1));
  }
  await Promise.all(jobs);
}

// ВРЕМЕННО (20.12.2026): ловим сканер, который открывает страницы вслед за
// владельцем, когда на Chrome стоит пароль realme. Пишем заходы из US/NL:
// страна, город, IP, User-Agent. Список живёт 6 часов, запись выключается
// сама после PROBE_UNTIL. Потом этот блок удалить.
const PROBE_UNTIL = Date.parse('2026-12-20T09:30:00Z');
const PROBE_COUNTRIES = new Set(['US', 'NL']);
async function probe(req, body) {
  if (Date.now() > PROBE_UNTIL || body.type !== 'visit') return;
  const h = req.headers;
  const country = String(h['x-vercel-ip-country'] || '').slice(0, 2).toUpperCase();
  if (!PROBE_COUNTRIES.has(country)) return;
  const rec = {
    t: new Date().toISOString(),
    country,
    city: decodeURIComponent(String(h['x-vercel-ip-city'] || '')).slice(0, 60),
    ip: clientIp(req),
    ua: String(h['user-agent'] || '').slice(0, 300),
    al: String(h['accept-language'] || '').slice(0, 80),
    page: String(body.page || '').slice(0, 40),
    lang: String(body.lang || '').slice(0, 10),
    owner: await isOwner(kv, req),
  };
  const key = `${PREFIX}probe`;
  await kv.lpush(key, JSON.stringify(rec));
  await kv.ltrim(key, 0, 49);
  await kv.expire(key, 6 * 3600);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  try { await probe(req, req.body || {}); } catch (e) {}
  if (BOT_UA.test(String(req.headers['user-agent'] || ''))) return res.status(204).end();

  const body = req.body || {};
  const { page, type, visitorId } = body;
  if (!page || !visitorId) return res.status(400).end();
  // page подставляется в имена ключей KV — только известные страницы.
  if (!PAGE_KEYS.has(page)) return res.status(400).end();
  if (typeof visitorId !== 'string' || visitorId.length > 64) return res.status(400).end();

  try {
    if (await overLimit(kv, `rl:${clientIp(req)}`, RATE_LIMIT)) return res.status(429).end();
    // Владелец (кука или его сеть, см. _analytics.js) — молча не пишем.
    if (await isOwner(kv, req)) return res.status(204).end();

    if (type === 'visit') await recordView(req, body);
    else if (type === 'progress') await recordProgress(page, visitorId, Number(body.percent));
    else if (type === 'dwell') await recordDwell(page, visitorId, Number(body.ms));
    else if (type === 'out') await recordOut(page, visitorId, body.target);

    res.status(200).json({ ok: true });
  } catch (e) {
    res.status(500).end();
  }
}
