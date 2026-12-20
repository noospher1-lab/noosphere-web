import { kv } from '@vercel/kv';
import crypto from 'crypto';
import { PREFIX, PAGES, PCTS, TEXT_PAGES, HOME_PAGES, clientIp, overLimit } from './_analytics.js';

// Анти-брутфорс: не больше стольких попыток авторизации с одного IP в минуту.
const STATS_RATE_LIMIT = 15;

const HOUR = 3600000;
const DAY = 86400000;

// Сравнение пароля за постоянное время — не даёт мерить длину/содержимое по таймингу.
function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const ba = Buffer.from(a), bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

const iso = ms => new Date(ms).toISOString().slice(0, 10);
const num = v => Number(v) || 0;

function intParam(v, def, min, max) {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
}

// Много однотипных команд — одним HTTP-запросом к KV, а не сотней параллельных.
async function batch(cmds) {
  if (!cmds.length) return [];
  const p = kv.pipeline();
  for (const [name, ...args] of cmds) p[name](...args);
  return p.exec();
}

function intersect(arr, set) {
  let n = 0;
  for (const x of arr) if (set.has(x)) n++;
  return n;
}

function topOfHash(hash, limit) {
  return Object.entries(hash || {})
    .map(([key, v]) => ({ key, count: num(v) }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

// Top members of a "registry" set (e.g. c:seen) ranked by the size of their own set (e.g. c:US).
async function topByCard(seenKey, prefix, limit) {
  const members = await kv.smembers(seenKey);
  if (!members.length) return [];
  const counts = await batch(members.map(m => ['scard', `${prefix}${m}`]));
  return members
    .map((key, i) => ({ key, count: num(counts[i]) }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

// Последние nDays суток в часовом поясе смотрящего с разбивкой по часам.
// Хранятся часы UTC; каждый переносится в местные сутки и час. tz — это
// Date#getTimezoneOffset() браузера (минуты, UTC минус местное: Киев летом -180).
// Пояс с получасом (Индия) округляется до часа UTC.
async function dailyBreakdown(nDays, tz) {
  const off = -tz * 60000;                                   // местное = UTC + off
  const today = Math.floor((Date.now() + off) / DAY) * DAY;  // местная полночь, «местные» мс
  const days = Array.from({ length: nDays }, (_, i) => iso(today - (nDays - 1 - i) * DAY));

  const from = today - (nDays - 1) * DAY - off;              // UTC-момент первой местной полуночи
  const to = Math.min(today + DAY - off, Date.now());        // будущие часы не читаем
  const hours = [];
  for (let t = Math.floor(from / HOUR) * HOUR; t < to; t += HOUR) hours.push(t);

  const utcDates = [...new Set(hours.map(iso))];
  const hashes = await batch(utcDates.map(d => ['hgetall', `${PREFIX}t:${d}`]));
  const byDate = Object.fromEntries(utcDates.map((d, i) => [d, hashes[i] || {}]));

  // Поля c:<страна>:<час UTC> → { дата: { час: { страна: визиты } } }
  const geo = {};
  for (const d of utcDates) {
    geo[d] = {};
    for (const [f, v] of Object.entries(byDate[d])) {
      const m = /^c:([A-Z]{2}):(\d{1,2})$/.exec(f);
      if (!m) continue;
      (geo[d][m[2]] ||= {})[m[1]] = num(v);
    }
  }

  const daily = {};
  const hll = {};   // местный день → ключи часовых HLL, в которых были просмотры
  for (const d of days) {
    daily[d] = {
      visitors: 0, visits: 0, views: 0, graph: 0, pages: {},
      countries: {},
      hours: Array.from({ length: 24 }, () => ({ visitors: 0, visits: 0, views: 0, graph: 0, countries: {} })),
    };
    hll[d] = [];
  }

  for (const t of hours) {
    const local = t + off;
    const day = daily[iso(local)];
    if (!day) continue;
    const hash = byDate[iso(t)];
    const uh = new Date(t).getUTCHours();
    const views = num(hash[`pv:${uh}`]);
    const graph = num(hash[`g:${uh}`]);
    if (!views && !graph) continue;

    const slot = day.hours[new Date(local).getUTCHours()];
    const visits = num(hash[`s:${uh}`]);
    slot.visits += visits; day.visits += visits;
    slot.views += views; day.views += views;
    slot.graph += graph; day.graph += graph;
    slot.visitors += num(hash[`u:${uh}`]);
    for (const [c, n] of Object.entries(geo[iso(t)][uh] || {})) {
      slot.countries[c] = (slot.countries[c] || 0) + n;
      day.countries[c] = (day.countries[c] || 0) + n;
    }
    for (const p of PAGES) {
      const v = num(hash[`pv:${p.key}:${uh}`]);
      if (v) day.pages[p.key] = (day.pages[p.key] || 0) + v;
    }
    if (views) hll[iso(local)].push(`${PREFIX}u:${iso(t)}:${uh}`);
  }
  return { days, daily, hll };
}

// Уникальные за сутки и за период — не сумма часов (один человек в 10:00 и в
// 15:00 — один посетитель), а объединение часовых HyperLogLog. Если KV
// многоключевой PFCOUNT не примет, откатываемся на сумму часов и честно
// помечаем числа как приблизительные.
async function uniques(days, prevDays, daily, hll) {
  const withKeys = days.filter(d => hll[d].length);
  const cur = days.flatMap(d => hll[d]);
  const prev = prevDays.flatMap(d => hll[d]);
  const cmds = withKeys.map(d => ['pfcount', ...hll[d]]);
  if (cur.length) cmds.push(['pfcount', ...cur]);
  if (prev.length) cmds.push(['pfcount', ...prev]);
  try {
    const r = await batch(cmds);
    withKeys.forEach((d, i) => { daily[d].visitors = num(r[i]); });
    let i = withKeys.length;
    return {
      approx: false,
      cur: cur.length ? num(r[i++]) : 0,
      prev: prev.length ? num(r[i++]) : 0,
    };
  } catch (e) {
    const hourSum = d => daily[d].hours.reduce((s, h) => s + h.visitors, 0);
    days.forEach(d => { daily[d].visitors = hourSum(d); });
    return {
      approx: true,
      cur: days.reduce((s, d) => s + hourSum(d), 0),
      prev: prevDays.reduce((s, d) => s + hourSum(d), 0),
    };
  }
}

async function pageStats(pvByPage, entryByPage) {
  const per = 5 + PCTS.length;
  const r = await batch(PAGES.flatMap(p => [
    ['scard', `${PREFIX}v:${p.key}`],
    ['smembers', `${PREFIX}ps:${p.key}:100`],
    ['smembers', `${PREFIX}dwell-ok:${p.key}`],
    ['get', `${PREFIX}dwell:${p.key}:sum`],
    ['get', `${PREFIX}dwell:${p.key}:n`],
    ...PCTS.map(pct => ['get', `${PREFIX}p:${p.key}:${pct}`]),
  ]));

  const pages = {};
  const engagedIds = {};
  PAGES.forEach((p, i) => {
    const [unique, reached100, dwellOk, dwellSum, dwellN, ...progressRaw] = r.slice(i * per, (i + 1) * per);
    const okSet = new Set(dwellOk || []);
    // «Вовлечён» — дочитал до конца И провёл на странице больше 30 секунд.
    engagedIds[p.key] = (reached100 || []).filter(id => okSet.has(id));
    pages[p.key] = {
      label: p.label,
      live: p.live,
      unique: num(unique),
      views: num(pvByPage[p.key]),
      entries: num(entryByPage[p.key]),
      progress: Object.fromEntries(PCTS.map((pct, j) => [pct, num(progressRaw[j])])),
      engaged: engagedIds[p.key].length,
      avgDwellMs: num(dwellN) ? Math.round(num(dwellSum) / num(dwellN)) : 0,
      dwellN: num(dwellN),
    };
  });
  return { pages, engagedIds };
}

export default async function handler(req, res) {
  // Анти-брутфорс до проверки пароля: неудачные попытки тоже считаются.
  if (await overLimit(kv, `rls:${clientIp(req)}`, STATS_RATE_LIMIT)) {
    return res.status(429).json({ error: 'Too many attempts' });
  }

  const expected = process.env.DASHBOARD_PASSWORD;
  // Пароль читаем из заголовка, а не из query-string: query утекает в логи
  // Vercel, историю браузера и Referer. Fail-closed: без заданного пароля
  // панель недоступна вообще, иначе пустой пароль пропускал бы всех.
  const provided = req.headers['x-dashboard-password'];
  if (!expected || !safeEqual(provided, expected)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const q = req.query || {};
  const nDays = intParam(q.days, 14, 1, 90);
  const tz = intParam(q.tz, 0, -840, 840);

  const [visitors, visits, views, since, pvByPage, entryByPage, srcHash, outHash, outFromHash,
    allV, graphV, registerV, loginV, homeHalfV, homeEndV, ...textV] = await batch([
    ['scard', `${PREFIX}v:all`],
    ['get', `${PREFIX}s:all`],
    ['get', `${PREFIX}pv:all`],
    ['get', `${PREFIX}since`],
    ['hgetall', `${PREFIX}pv`],
    ['hgetall', `${PREFIX}entry`],
    ['hgetall', `${PREFIX}src`],
    ['hgetall', `${PREFIX}out`],
    ['hgetall', `${PREFIX}outp`],
    ['smembers', `${PREFIX}v:all`],
    ['smembers', `${PREFIX}graph:v`],
    ['smembers', `${PREFIX}outv:graph:register`],
    ['smembers', `${PREFIX}outv:graph:login`],
    ['sunion', ...HOME_PAGES.map(k => `${PREFIX}ps:${k}:50`)],
    ['sunion', ...HOME_PAGES.map(k => `${PREFIX}ps:${k}:100`)],
    ...TEXT_PAGES.map(k => ['smembers', `${PREFIX}v:${k}`]),
  ]);

  // Период и такой же период перед ним — для сравнения «к прошлой неделе».
  const [breakdown, { pages, engagedIds }, countries, languages] = await Promise.all([
    dailyBreakdown(nDays * 2, tz),
    pageStats(pvByPage || {}, entryByPage || {}),
    topByCard(`${PREFIX}c:seen`, `${PREFIX}c:`, 10),
    topByCard(`${PREFIX}lang:seen`, `${PREFIX}lang:`, 10),
  ]);
  const prevDays = breakdown.days.slice(0, nDays);
  const days = breakdown.days.slice(nDays);
  const u = await uniques(days, prevDays, breakdown.daily, breakdown.hll);
  const total = (ds, f) => ds.reduce((s, d) => s + breakdown.daily[d][f], 0);
  const periodOf = (ds, visitorsN) => ({
    visitors: visitorsN, visits: total(ds, 'visits'), views: total(ds, 'views'), graph: total(ds, 'graph'),
  });

  // Воронка за всё время с обнуления, по посетителям.
  const opened = new Set((textV || []).flat());
  const read = new Set(TEXT_PAGES.flatMap(k => engagedIds[k]));
  const graph = new Set(graphV || []);
  const register = new Set(registerV || []);
  const funnel = {
    visitors: (allV || []).length,
    homeHalf: (homeHalfV || []).length,
    homeEnd: (homeEndV || []).length,
    opened: opened.size,
    read: read.size,
    graph: graph.size,
    register: register.size,
    login: (loginV || []).length,
    graphAfterRead: intersect([...read], graph),
    registerAfterRead: intersect([...read], register),
  };

  // Источники: сколько пришло и что было дальше — дочитали ли текст, дошли ли до графа.
  const topSources = topOfHash(srcHash, 10);
  const srcMembers = await batch(topSources.map(s => ['smembers', `${PREFIX}srcv:${s.key}`]));
  const sources = topSources.map((s, i) => {
    const ids = srcMembers[i] || [];
    return { key: s.key, visits: s.count, visitors: ids.length, read: intersect(ids, read),
             graph: intersect(ids, graph), register: intersect(ids, register) };
  });

  const topOut = topOfHash(outHash, 10);
  const outVisitors = await batch(topOut.map(o => ['scard', `${PREFIX}outv:${o.key}`]));
  const outbound = topOut.map((o, i) => ({ key: o.key, clicks: o.count, visitors: num(outVisitors[i]) }));

  // ВРЕМЕННО: записи сканера (см. probe в api/event.js).
  let probe = [];
  try { probe = ((await kv.lrange(`${PREFIX}probe`, 0, 49)) || []).map(r => typeof r === 'string' ? JSON.parse(r) : r); } catch (e) {}

  res.status(200).json({
    probe,
    since: since || null,
    nDays,
    approxUniques: u.approx,
    totals: { visitors: num(visitors), visits: num(visits), views: num(views) },
    period: periodOf(days, u.cur),
    prev: periodOf(prevDays, u.prev),
    days,
    daily: Object.fromEntries(days.map(d => [d, breakdown.daily[d]])),
    pages, funnel, sources, outbound,
    outFrom: topOfHash(outFromHash, 10),
    countries, languages,
  });
}
