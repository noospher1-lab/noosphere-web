// Общее для api/event.js и api/stats.js. Файл с «_» Vercel функцией не делает.

// Префикс всех ключей статистики в KV. Смена префикса обнуляет статистику, не
// стирая старое: ключи без префикса — счёт до 14.09.2026, где «визитом»
// считался каждый просмотр страницы.
export const PREFIX = 'a2:';

// Ключ = page, который шлёт track.js: чистый URL без ведущего «/», корень — index.
// Только страницы, которые реально отдаются: легаси-имена файлов
// (manifesto-v06c-bronze-4 и т.п.) vercel.json редиректит раньше, чем они
// загрузятся, так что счётчик под своим именем они не запускают никогда.
// live: false — страница снята с сайта (редирект), её счёт за прошлое остаётся
// в KV, дашборд показывает её в архиве.
export const PAGES = [
  { key: 'index',           label: 'Главная EN',         live: true },
  { key: 'ru',              label: 'Главная RU',         live: true },
  { key: 'greypaper/en',    label: 'Greypaper EN',    live: true },
  { key: 'greypaper/ru',    label: 'Greypaper RU',    live: true },
  { key: 'contributors/en', label: 'Участники EN', live: true },
  { key: 'contributors/ru', label: 'Участники RU', live: true },
  { key: 'license',         label: 'Лицензия',         live: true },
  { key: 'manifesto/en',    label: 'Манифест EN',    live: false },
  { key: 'manifesto/ru',    label: 'Манифест RU',    live: false },
  { key: 'dialogue/en',     label: 'Диалог EN',     live: false },
  { key: 'dialogue/ru',     label: 'Диалог RU',     live: false },
];

// Главные страницы: на них дашборд строит глубину прокрутки.
export const HOME_PAGES = ['index', 'ru'];

export const PAGE_KEYS = new Set(PAGES.map(p => p.key));

// Страницы-тексты: «прочитал» в воронке и в источниках — дочитал одну из них.
export const TEXT_PAGES = ['manifesto/en', 'manifesto/ru', 'greypaper/en', 'greypaper/ru', 'dialogue/en', 'dialogue/ru'];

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
