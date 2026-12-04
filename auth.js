/* Вход и регистрация прямо на сайте: окно открывается там, где человек нажал
   кнопку, и в граф (graph.noosphere.live) он попадает только уже вошедшим.
   Вид — site.css, раздел «окно входа»; такое же окно в самом графе (static/auth.css).
   Без скрипта ссылки работают по-старому: ведут на страницу входа графа. */
(function () {
  'use strict';
  var GRAPH = location.hostname === 'localhost' ? 'http://localhost:8005' : 'https://graph.noosphere.live';
  var links = document.querySelectorAll('a[href*="graph.noosphere.live/?login"], a[href*="graph.noosphere.live/?register"]');
  if (!links.length || !window.HTMLDialogElement || !window.fetch) return;

  var T = {
    ru: {
      login: 'Вход', register: 'Регистрация', forgot: 'Восстановление доступа', mail: 'Проверьте почту', close: 'Закрыть',
      user: 'Логин', newUser: 'Логин: латиница, 3–32 символа', pass: 'Пароль', newPass: 'Пароль: минимум 8 символов',
      name: 'Имя для отображения', email: 'Почта для восстановления доступа', mailOnly: 'Почта', invite: 'Код приглашения',
      free: 'Говорите свободно. Мы не просим настоящее имя.',
      anon: 'Если опасаетесь последствий за сказанное, заведите отдельную почту, не связанную с вашим именем, и выберите ник, по которому вас не узнают. И не пишите в текстах того, что вас выдаёт: имя, место работы, город.',
      vpn: 'Если риск для вас серьёзный, заходите через VPN или Tor. ', who: 'Кто что видит',
      accept: 'Принимаю ', terms: 'условия и политику данных', accept2: ': опубликованный текст неизменен и остаётся в общем корпусе.',
      doLogin: 'Войти', doRegister: 'Создать аккаунт', doForgot: 'Прислать ссылку', wait: 'Подождите…', done: 'Готово',
      toForgot: 'Забыли пароль?', toRegister: 'Нет аккаунта? Создать', toLogin: 'Уже есть аккаунт? Войти', back: 'Назад ко входу',
      forgotLead: 'Укажите почту, с которой регистрировались. Пришлём ссылку для смены пароля.',
      mailLead: 'Мы отправили письмо со ссылкой. Аккаунт заработает, когда вы её откроете: до этого войти нельзя.',
      resend: 'Выслать письмо ещё раз', sent: 'Письмо отправлено. Проверьте почту и папку «Спам».',
      needTerms: 'Нужно принять условия и политику данных.', net: 'Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.',
      captcha: 'Не загрузилась проверка «я не робот» (Cloudflare). Отключите блокировщик для этого сайта или попробуйте другую сеть.'
    },
    en: {
      login: 'Log in', register: 'Sign up', forgot: 'Access recovery', mail: 'Check your email', close: 'Close',
      user: 'Username', newUser: 'Username: latin letters, 3–32 characters', pass: 'Password', newPass: 'Password: at least 8 characters',
      name: 'Display name', email: 'Email for account recovery', mailOnly: 'Email', invite: 'Invite code',
      free: 'Speak freely. We don’t ask for your real name.',
      anon: 'If you worry about consequences for what you say, create a separate email not linked to your name and pick a username no one can trace back to you. And keep identifying details out of your posts: your name, workplace, city.',
      vpn: 'If the risk for you is serious, connect through a VPN or Tor. ', who: 'Who sees what',
      accept: 'I accept the ', terms: 'terms and data policy', accept2: ': published text is immutable and stays in the shared corpus.',
      doLogin: 'Log in', doRegister: 'Create account', doForgot: 'Send a link', wait: 'One moment…', done: 'Done',
      toForgot: 'Forgot your password?', toRegister: 'No account? Create one', toLogin: 'Already have an account? Log in', back: 'Back to log in',
      forgotLead: 'Enter the email you registered with. We will send a link to change your password.',
      mailLead: 'We sent a letter with a link. The account will work once you open it: until then you can’t log in.',
      resend: 'Send the letter again', sent: 'The letter is sent. Check your inbox and spam folder.',
      needTerms: 'You need to accept the terms and data policy.', net: 'Can’t reach the server. Check your connection and try again.',
      captcha: 'The “I’m not a robot” check (Cloudflare) didn’t load. Turn off your blocker for this site or try another network.'
    }
  };
  var t, lang, dlg, form, mode, busy = false, siteKey = null, widget = null, creds = null;

  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    for (var k in attrs || {}) { if (k === 'text') n.textContent = attrs[k]; else if (attrs[k] !== false) n.setAttribute(k, attrs[k]); }
    (kids || []).forEach(function (c) { n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  // подпись видна всегда, а не только пока поле пустое
  function field(name, label, type, auto) {
    return el('label', { 'class': 'f' }, [el('span', { text: label }),
      el('input', { name: name, type: type || 'text', autocomplete: auto || 'off', autocapitalize: 'none', spellcheck: 'false', required: name !== 'name' })]);
  }
  function swap(to, text) {
    var b = el('button', { type: 'button', 'class': 'lnk', text: text });
    b.onclick = function () { show(to); };
    return b;
  }
  function say(text, ok) { var m = dlg.querySelector('.auth-msg'); text = text || ''; m.textContent = text.charAt(0).toUpperCase() + text.slice(1); m.classList.toggle('ok', !!ok); }

  function call(path, body) {
    var o = { credentials: 'include', headers: { 'Accept-Language': lang } };
    if (body) { o.method = 'POST'; o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
    return fetch(GRAPH + path, o).catch(function () { throw new Error(t.net); }).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (d) {
        if (r.ok) return d;
        var e = new Error(d && typeof d.detail === 'string' ? d.detail : t.net);
        e.status = r.status; e.source = d && d.source; throw e;
      });
    });
  }

  function captcha() {
    if (!siteKey || mode !== 'register') return;
    var box = dlg.querySelector('.auth-captcha');
    if (!box || box.childNodes.length) return;
    var draw = function () { if (box.isConnected) widget = window.turnstile.render(box, { sitekey: siteKey, appearance: 'interaction-only' }); };
    if (window.turnstile) return draw();
    var s = el('script', { src: 'https://challenges.cloudflare.com/turnstile/v0/api.js' });
    s.onload = draw; s.onerror = function () { say(t.captcha); };
    document.head.appendChild(s);
  }

  function show(m) {
    mode = m; widget = null;
    var kids = [el('h2', { id: 'auth-title', text: t[m] })], primary = null;
    if (m === 'login') {
      kids.push(field('username', t.user, 'text', 'username'), field('password', t.pass, 'password', 'current-password'));
      primary = t.doLogin;
    } else if (m === 'register') {
      var tos = GRAPH + '/tos.html?lang=' + lang;
      kids.push(el('div', { 'class': 'auth-note' }, [el('strong', { text: t.free }), el('p', { text: t.anon }),
        el('p', {}, [t.vpn, el('a', { href: tos + '#who-sees', target: '_blank', rel: 'noopener', text: t.who })])]),
        field('username', t.newUser, 'text', 'username'), field('password', t.newPass, 'password', 'new-password'),
        field('name', t.name, 'text', 'nickname'), field('email', t.email, 'email', 'email'), field('invite', t.invite),
        el('label', { 'class': 'auth-terms' }, [el('input', { type: 'checkbox', name: 'terms' }),
          el('span', {}, [t.accept, el('a', { href: tos, target: '_blank', rel: 'noopener', text: t.terms }), t.accept2])]),
        el('div', { 'class': 'auth-captcha' }));
      primary = t.doRegister;
    } else if (m === 'forgot') {
      kids.push(el('p', { text: t.forgotLead }), field('email', t.mailOnly, 'email', 'email'));
      primary = t.doForgot;
    } else {
      kids.push(el('p', { text: t.mailLead }));
      primary = t.done;
    }
    kids.push(el('p', { 'class': 'auth-msg', role: 'status', 'aria-live': 'polite' }), el('button', { type: 'submit', 'class': 'btn', text: primary }));
    var more = el('div', { 'class': 'auth-more' });
    if (m === 'login') { more.appendChild(swap('forgot', t.toForgot)); more.appendChild(swap('register', t.toRegister)); }
    if (m === 'register') more.appendChild(swap('login', t.toLogin));
    if (m === 'forgot') more.appendChild(swap('login', t.back));
    if (m === 'mail') more.appendChild(resendButton());
    kids.push(more);
    form.replaceChildren.apply(form, kids);
    dlg.scrollTop = 0;
    var first = form.querySelector('input'); if (first) first.focus();
    captcha();
  }

  function resendButton() {
    var b = el('button', { type: 'button', 'class': 'lnk resend', text: t.resend });
    b.onclick = function () {
      if (!creds) return;
      b.disabled = true;
      call('/api/auth/verify/resend', creds).then(function () { say(t.sent, true); }, function (e) { say(e.message); })
        .then(function () { b.disabled = false; });
    };
    return b;
  }

  function submit(ev) {
    ev.preventDefault();
    if (busy) return;
    if (mode === 'mail') { dlg.close(); return; }
    var v = function (n) { var i = form.elements[n]; return i ? i.value.trim() : ''; };
    var path, body;
    if (mode === 'forgot') { path = '/api/auth/forgot'; body = { email: v('email') }; }
    else {
      creds = { username: v('username'), password: form.elements.password.value };
      path = '/api/auth/' + mode; body = creds;
      if (mode === 'register') {
        if (!form.elements.terms.checked) { say(t.needTerms); return; }
        body = { username: creds.username, password: creds.password, name: v('name') || undefined, email: v('email'), invite: v('invite') || undefined, accept_terms: true };
        if (widget !== null && window.turnstile) body.captcha = window.turnstile.getResponse(widget) || undefined;
      }
    }
    var b = form.querySelector('.btn'), label = b.textContent, was = mode;
    busy = true; b.disabled = true; b.textContent = t.wait; say('');
    call(path, body).then(function (d) {
      if (was === 'login') { location.href = GRAPH + '/'; return true; }       // вошёл — теперь граф
      if (was === 'register') show('mail');
      else say(d && d.detail, true);
    }).catch(function (e) {
      say(e.message);
      if (widget !== null && window.turnstile) window.turnstile.reset(widget);
      // пароль верный, но письмо не открыто — даём выслать его ещё раз прямо здесь
      if (e.status === 403 && was === 'login' && !form.querySelector('.resend')) form.querySelector('.auth-more').prepend(resendButton());
    }).then(function (leaving) {
      busy = false;
      if (!leaving && b.isConnected) { b.disabled = false; b.textContent = label; }
    });
  }

  function open(m) {
    lang = document.documentElement.lang === 'ru' ? 'ru' : 'en'; t = T[lang];
    if (!dlg) {
      form = el('form', { novalidate: '' }); form.onsubmit = submit;
      var x = el('button', { type: 'button', 'class': 'auth-x' }); x.onclick = function () { dlg.close(); };
      dlg = el('dialog', { 'class': 'auth', 'aria-labelledby': 'auth-title' }, [x, form]);
      // щелчок мимо окна закрывает его; выделение текста, начатое внутри, — нет
      var down = null;
      dlg.addEventListener('mousedown', function (e) { down = e.target; });
      dlg.addEventListener('click', function (e) { if (e.target === dlg && down === dlg) dlg.close(); });
      dlg.addEventListener('close', function () { form.replaceChildren(); creds = null; });
      document.body.appendChild(dlg);
    }
    dlg.querySelector('.auth-x').setAttribute('aria-label', t.close);
    dlg.showModal();
    show(m);
    call('/api/config').then(function (c) { siteKey = c && c.captcha_sitekey; captcha(); }, function () {});
    // уже вошёл раньше — форма не нужна
    call('/api/auth/me').then(function (me) { if (me && me.username && dlg.open) location.href = GRAPH + '/'; }, function () {});
  }

  links.forEach(function (a) {
    a.addEventListener('click', function (e) {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
      e.preventDefault();
      document.querySelectorAll('.side-nav.open, .top-right.open').forEach(function (n) { n.classList.remove('open'); });
      open(a.href.indexOf('register') > 0 ? 'register' : 'login');
    });
  });
})();
