(function () {
  // Хранилище бывает недоступно (приватный режим, запрет сайтовых данных) —
  // тогда счётчик работает без памяти между страницами, но не падает.
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  // Считаем только боевой сайт: превью Vercel и localhost в статистику не пишут.
  if (location.hostname !== 'noosphere.live') return;

  // Владелец. Ссылка /?notrack помечает этот браузер навсегда (так же делает
  // вход в дашборд); /?notrack=off снимает метку. Помеченный браузер на каждой
  // странице продлевает на сервере «сеть владельца» — тогда не считаются и
  // другие браузеры с того же подключения (инкогнито, Telegram).
  const qs = new URLSearchParams(location.search);
  if (qs.has('notrack')) {
    const off = qs.get('notrack') === 'off';
    lsSet('_notrack', off ? '0' : '1');
    fetch('/api/notrack' + (off ? '?off=1' : ''), { method: 'POST', keepalive: true }).catch(() => {});
    qs.delete('notrack');
    const rest = qs.toString();
    history.replaceState(null, '', location.pathname + (rest ? '?' + rest : '') + location.hash);
    if (off) location.reload();
    return;
  }
  if (lsGet('_notrack') === '1') {
    fetch('/api/notrack', { method: 'POST', keepalive: true }).catch(() => {});
    return;
  }
  // Автоматика: краулеры, превью ссылок, headless-браузеры. Сервер проверяет UA ещё раз.
  if (navigator.webdriver || /bot|crawl|spider|slurp|headless|lighthouse|preview|phantom|puppeteer|playwright/i.test(navigator.userAgent)) return;

  let vid = lsGet('_nid');
  if (!vid) {
    vid = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
    lsSet('_nid', vid);
  }

  const page = (location.pathname.replace(/^\//, '') || 'index').replace(/\.html$/, '') || 'index';

  // Визит — заход на сайт, а не каждая открытая страница: главная → манифест →
  // грейпейпер идут одним визитом, пока между действиями не прошло 30 минут
  // (так же считают GA и Plausible). _nseen — время последнего действия.
  const SESSION_GAP_MS = 30 * 60 * 1000;
  let touchedAt = 0;
  function touch(force) {
    const now = Date.now();
    if (!force && now - touchedAt < 15000) return;
    touchedAt = now;
    lsSet('_nseen', String(now));
  }

  function send(data) {
    fetch('/api/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ visitorId: vid, page, ...data }),
      keepalive: true,
    }).catch(() => {});
  }

  // Для событий в момент ухода со страницы: beacon переживает навигацию.
  function beacon(data) {
    const payload = JSON.stringify({ visitorId: vid, page, ...data });
    if (navigator.sendBeacon && navigator.sendBeacon('/api/event', new Blob([payload], { type: 'application/json' }))) return;
    send(data);
  }

  function detectSource() {
    const params = new URLSearchParams(location.search);
    const utm = params.get('utm_source');
    if (utm) {
      const campaign = params.get('utm_campaign');
      return 'utm:' + utm.slice(0, 40) + (campaign ? '/' + campaign.slice(0, 40) : '');
    }
    if (document.referrer) {
      try {
        const host = new URL(document.referrer).hostname.replace(/^www\./, '');
        if (host && host !== location.hostname) return host;
      } catch (e) {}
    }
    return 'direct';
  }

  // Заход засчитывается, когда страницу реально видели секунду: вкладка,
  // открытая в фоне, — когда на неё переключатся; закрытая за мгновение — никогда.
  const MIN_VISIBLE_MS = 1000;
  let counted = false;
  let timer = null;
  let loadTime = Date.now();

  function countVisit(force) {
    timer = null;
    if (counted || (!force && document.visibilityState !== 'visible')) return;
    counted = true;
    const newSession = Date.now() - (Number(lsGet('_nseen')) || 0) > SESSION_GAP_MS;
    touch(true);
    loadTime = Date.now() - MIN_VISIBLE_MS;
    send({
      type: 'visit',
      newSession,
      lang: (navigator.language || '').slice(0, 10),
      // Источник имеет смысл только у первой страницы визита: у следующих
      // referrer — сам сайт.
      source: newSession ? detectSource() : undefined,
    });
    checkProgress();
  }
  function arm() {
    if (counted || timer || document.visibilityState !== 'visible') return;
    timer = setTimeout(countVisit, MIN_VISIBLE_MS);
  }

  const hit = new Set();
  function checkProgress() {
    if (!counted) return;
    const total = document.documentElement.scrollHeight - window.innerHeight;
    if (total <= 0) return;
    const pct = Math.round((window.scrollY / total) * 100);
    [25, 50, 75, 100].forEach(m => {
      if (pct >= m && !hit.has(m)) {
        hit.add(m);
        send({ type: 'progress', percent: m });
      }
    });
  }

  window.addEventListener('scroll', () => { if (counted) { checkProgress(); touch(); } }, { passive: true });

  // Dwell time: how long the page stayed in the foreground before the visitor left.
  // Sent once, on the first hide/unload — distinguishes a real read from a quick skim.
  let dwellSent = false;
  function sendDwell() {
    if (!counted || dwellSent) return;
    touch(true); // долгое чтение без прокрутки не должно рвать визит
    dwellSent = true;
    beacon({ type: 'dwell', ms: Date.now() - loadTime });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') arm();
    else { clearTimeout(timer); timer = null; sendDwell(); }
  });
  window.addEventListener('pagehide', sendDwell);

  // Внешние ссылки. Граф различаем по действию: регистрация, вход или просто открыть.
  function onLink(e) {
    const a = e.target && e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    let u;
    try { u = new URL(a.href, location.href); } catch (err) { return; }
    if (!/^https?:$/.test(u.protocol) || u.hostname === location.hostname) return;
    let target = u.hostname.replace(/^www\./, '').toLowerCase();
    if (target === 'graph.noosphere.live') {
      target = u.searchParams.has('register') ? 'graph:register'
        : u.searchParams.has('login') ? 'graph:login' : 'graph';
    }
    if (!counted) countVisit(true); // кликнул быстрее секунды — человек, не бот
    touch(true);
    beacon({ type: 'out', target });
  }
  document.addEventListener('click', onLink, true);
  document.addEventListener('auxclick', e => { if (e.button === 1) onLink(e); }, true);

  arm();
})();
