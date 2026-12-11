// Общее для api/event.js и api/stats.js. Файл с «_» Vercel функцией не делает.

// Префикс всех ключей статистики в KV. Смена префикса обнуляет статистику, не
// стирая старое: a2: — счёт с 14.09 до 09.12.2026 (обнулено по просьбе Alex,
// когда выключили прототип), ключи без префикса — счёт до 14.09.2026, где «визитом»
// считался каждый просмотр страницы.
export const PREFIX = 'a3:';

// Ключ = page, который шлёт track.js: чистый URL без ведущего «/», корень — index.
// Только страницы, которые реально отдаются: легаси-имена файлов
// (manifesto-v06c-bronze-4 и т.п.) vercel.json редиректит раньше, чем они
// загрузятся, так что счётчик под своим именем они не запускают никогда.
// live: false — страница снята с сайта (редирект), её счёт за прошлое остаётся
// в KV, дашборд показывает её в архиве.
export const PAGES = [
  { key: 'index',           label: 'Главная EN',         live: true },
  { key: 'ru',              label: 'Главная RU',         live: true },
  { key: 'uk',              label: 'Главная UK',         live: true },
  { key: 'greypaper/en',    label: 'Greypaper EN',    live: true },
  { key: 'greypaper/ru',    label: 'Greypaper RU',    live: true },
  { key: 'greypaper/uk',    label: 'Greypaper UK',    live: true },
  { key: 'contributors/en', label: 'Участники EN', live: true },
  { key: 'contributors/ru', label: 'Участники RU', live: true },
  { key: 'contributors/uk', label: 'Участники UK', live: true },
  { key: 'license',         label: 'Лицензия',         live: true },
  { key: 'manifesto/en',    label: 'Манифест EN',    live: false },
  { key: 'manifesto/ru',    label: 'Манифест RU',    live: false },
  { key: 'dialogue/en',     label: 'Диалог EN',     live: false },
  { key: 'dialogue/ru',     label: 'Диалог RU',     live: false },
];

// Главные страницы: на них дашборд строит глубину прокрутки.
export const HOME_PAGES = ['index', 'ru', 'uk'];

export const PAGE_KEYS = new Set(PAGES.map(p => p.key));

// Страницы-тексты: «прочитал» в воронке и в источниках — дочитал одну из них.
export const TEXT_PAGES = ['manifesto/en', 'manifesto/ru', 'greypaper/en', 'greypaper/ru', 'greypaper/uk', 'dialogue/en', 'dialogue/ru'];

export const PCTS = [25, 50, 75, 100];

// Автоматика по User-Agent: краулеры, превью ссылок в мессенджерах, headless-браузеры.
// track.js отсекает то же в браузере; здесь — для тех, кто шлёт события сам.
export const BOT_UA = /bot|crawl|spider|slurp|headless|lighthouse|preview|phantom|puppeteer|playwright|curl|wget|python|java\/|go-http|axios|node-fetch/i;

export function clientIp(req) {
  // x-real-ip выставляет платформа Vercel и клиент его не переопределит.
  // x-forwarded-for клиент задаёт сам (левый элемент подделывается), поэтому
  // как фолбэк берём ПОСЛЕДНИЙ элемент — его дописывает прокси Vercel.
  const real = req.headers['x-real-ip'];
  if (real) return String(real).trim();
  const xff = req.headers['x-forwarded-for'];
  if (xff) { const p = String(xff).split(','); return p[p.length - 1].trim(); }
  return 'unknown';
}

// Счётчик в минутном окне; true — лимит превышен.
export async function overLimit(kv, name, limit) {
  const bucket = `${name}:${Math.floor(Date.now() / 60000)}`;
  const n = await kv.incr(bucket);
  if (n === 1) await kv.expire(bucket, 70);
  return n > limit;
}

// ── Владелец сайта не считается ─────────────────────────────────────────────
// Два слоя, оба на сервере:
//  1. Кука _nt=1 на два года — ставится /api/notrack (ссылка /?notrack или вход
//     в дашборд). Работает, даже если браузер чистит localStorage.
//  2. Сеть владельца: хеш IP помеченного браузера живёт OWNER_IP_TTL секунд и
//     продлевается при каждом его заходе. Пока он активен, не считаются все
//     браузеры из той же сети — инкогнито, встроенный браузер Telegram и т.п.
//     Сам IP не хранится, только хеш.
export const OWNER_IP_TTL = 24 * 3600;

export async function ipKey(req) {
  const { createHash } = await import('crypto');
  return `${PREFIX}owner-ip:` + createHash('sha256').update('noosphere:' + clientIp(req)).digest('hex').slice(0, 32);
}

export function hasOwnerCookie(req) {
  return /(?:^|;\s*)_nt=1(?:;|$)/.test(String(req.headers.cookie || ''));
}

export async function isOwner(kv, req) {
  if (hasOwnerCookie(req)) return true;
  return Boolean(await kv.get(await ipKey(req)));
}
