/* شريط الأوامر — واجهة التطبيق */
(function () {
  'use strict';
  var P = window.CmdParser;
  var KEY = 'cmdbar.v1';
  var state = load();

  function load() {
    var d = {
      contacts: [{ name: 'أنا', phone: '+201220555994' }], shortcuts: [], history: [],
      serviceShortcuts: { mailRead: 'Mail Inbox', mailSend: 'Mail Send', calendarAdd: 'Calendar Add', driveSave: 'Drive Save' },
      aiKey: '', aiEndpoint: 'https://api.openai.com/v1/chat/completions', aiModel: 'gpt-4o-mini'
    };
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return d;
      var s = JSON.parse(raw);
      return {
        contacts: Array.isArray(s.contacts) ? s.contacts : d.contacts,
        shortcuts: Array.isArray(s.shortcuts) ? s.shortcuts : [],
        history: Array.isArray(s.history) ? s.history : [],
        serviceShortcuts: (s.serviceShortcuts && typeof s.serviceShortcuts === 'object') ? s.serviceShortcuts : d.serviceShortcuts,
        aiKey: typeof s.aiKey === 'string' ? s.aiKey : '',
        aiEndpoint: s.aiEndpoint || d.aiEndpoint,
        aiModel: s.aiModel || d.aiModel
      };
    } catch (e) { return d; }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
  }

  var $ = function (id) { return document.getElementById(id); };
  var form = $('cmdForm'), input = $('cmd'), result = $('result'),
      badge = $('resultBadge'), title = $('resultTitle'), body = $('resultBody'),
      retryBtn = $('retryBtn'), copyBtn = $('copyBtn');

  var CHIPS = ['افتح واتساب', 'افتح إنستجرام', 'دور على قهوة قريبة', 'افتح الخرايط',
               'شغل شورتكت اسمه مواعيد', 'اقرا إيميلاتي', 'ضيف موعد بكرة ٥ العصر', 'احفظ ده في درايف',
               'ابعت واتساب', 'اسأل ايه أخبار الذهب النهاردة', 'افتح github.com'];

  function renderChips() {
    var box = $('chips');
    box.innerHTML = '';
    CHIPS.forEach(function (c) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'chip'; b.textContent = c;
      b.addEventListener('click', function () { input.value = c; input.focus(); });
      box.appendChild(b);
    });
  }

  var last = null;

  function showResult(r, opts) {
    opts = opts || {};
    result.hidden = false;
    result.className = 'result' + (r.kind === 'no' ? ' bad' : r.kind === 'warn' ? ' warn' : '');
    badge.textContent = r.kind === 'ok' ? 'تم' : r.kind === 'warn' ? 'محتاج خطوة' : 'مش متاح';
    title.textContent = r.label || 'نتيجة';
    body.textContent = r.detail || '';
    last = r;
    retryBtn.hidden = !r.url;
    copyBtn.hidden = !r.url;

    // زر فتح على الويب لو اللينك المباشر ما اشتغلش
    var old = $('webFallback');
    if (old) old.remove();
    if (r.fallbackUrl && !opts.noFallback) {
      var b = document.createElement('button');
      b.id = 'webFallback'; b.type = 'button'; b.className = 'ghost';
      b.textContent = 'افتح على الويب';
      b.addEventListener('click', function () { window.location.href = r.fallbackUrl; });
      result.querySelector('.result-actions').appendChild(b);
    }
  }

  function run(text) {
    var r = P.parse(text, { contacts: state.contacts, shortcuts: state.shortcuts, serviceShortcuts: state.serviceShortcuts });
    if (r.intent === 'empty') { showResult(r, { noFallback: true }); return; }
    if (r.intent === 'ai') { addHistory(text, r); handleAi(r); return; }
    showResult(r);
    addHistory(text, r);
    if (r.url) {
      try { window.location.href = r.url; } catch (e) {}
    }
  }

  /* ---------- سؤال للذكاء الاصطناعي بمفتاح المستخدم ---------- */
  function handleAi(r) {
    if (!state.aiKey) {
      showResult({ kind: 'warn', label: 'محتاج مفتاح API',
        detail: 'السؤال للذكاء الاصطناعي محتاج مفتاح تحطه بنفسك في الإعدادات ⚙️، وبيتخزن على الجهاز بس. من غير مفتاح، اقدر أفتح لك تطبيق أو أشغل Shortcut، بس مش هقدر أسأل موديل.' });
      return;
    }
    showResult({ kind: 'ok', label: 'بيسأل…', detail: 'لحظة واحدة…' });
    fetch(state.aiEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + state.aiKey },
      body: JSON.stringify({ model: state.aiModel, messages: [{ role: 'user', content: r.prompt }], max_tokens: 500 })
    }).then(function (res) {
      return res.json().then(function (j) { return { ok: res.ok, status: res.status, j: j }; },
                             function () { return { ok: res.ok, status: res.status, j: null }; });
    }).then(function (o) {
      if (!o.ok) {
        var msg = (o.j && o.j.error && o.j.error.message) || ('HTTP ' + o.status);
        showResult({ kind: 'warn', label: 'الـ API رفض الطلب', detail: msg + '\nراجع المفتاح أو الموديل في الإعدادات.' });
        return;
      }
      var text = o.j && o.j.choices && o.j.choices[0] && o.j.choices[0].message && o.j.choices[0].message.content;
      showResult({ kind: text ? 'ok' : 'warn', label: text ? 'الإجابة' : 'رد غير متوقع',
        detail: text || JSON.stringify(o.j).slice(0, 400) });
    }).catch(function (err) {
      showResult({ kind: 'warn', label: 'مش قادر أوصل للـ API',
        detail: 'غالبًا المزود بيرفض الطلبات الجاية من المتصفح (CORS)، أو مفيش نت. ' + err.message });
    });
  }

  function addHistory(text, r) {
    state.history.unshift({ cmd: text, ok: r.kind === 'ok', ts: Date.now() });
    state.history = state.history.slice(0, 20);
    save(); renderHistory();
  }

  function renderHistory() {
    var card = $('historyCard'), list = $('historyList');
    if (!state.history.length) { card.hidden = true; return; }
    card.hidden = false;
    list.innerHTML = '';
    state.history.forEach(function (h) {
      var li = document.createElement('li');
      var btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'h-cmd'; btn.textContent = h.cmd;
      btn.addEventListener('click', function () { input.value = h.cmd; input.focus(); window.scrollTo({ top: 0, behavior: 'smooth' }); });
      var mark = document.createElement('span');
      mark.className = h.ok ? 'h-ok' : 'h-no';
      mark.textContent = h.ok ? '✓' : '!';
      var time = document.createElement('span');
      time.className = 'h-time';
      time.textContent = new Date(h.ts).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
      li.appendChild(btn); li.appendChild(mark); li.appendChild(time);
      list.appendChild(li);
    });
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var text = input.value.trim();
    if (!text) return;
    run(text);
  });
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event('submit')); }
  });
  retryBtn.addEventListener('click', function () { if (last && last.url) window.location.href = last.url; });
  copyBtn.addEventListener('click', function () {
    if (!last || !last.url) return;
    navigator.clipboard && navigator.clipboard.writeText(last.url).then(function () {
      copyBtn.textContent = 'اتنسخ ✓';
      setTimeout(function () { copyBtn.textContent = 'انسخ الرابط'; }, 1500);
    }).catch(function () {});
  });
  $('clearHistory').addEventListener('click', function () {
    state.history = []; save(); renderHistory();
  });

  /* ---------- الإعدادات ---------- */
  var panel = $('settingsPanel');
  $('settingsBtn').addEventListener('click', function () { renderSettings(); panel.hidden = false; });
  $('closeSettings').addEventListener('click', function () { panel.hidden = true; });

  function renderContacts() {
    var ul = $('contactsList'); ul.innerHTML = '';
    if (!state.contacts.length) {
      ul.innerHTML = '<li><span class="who"><span>مفيش جهات اتصال لسه</span><span class="num">ضيف اسم ورقم تحت</span></span></li>';
      return;
    }
    state.contacts.forEach(function (c, i) {
      var li = document.createElement('li');
      var who = document.createElement('span'); who.className = 'who';
      var nm = document.createElement('span'); nm.textContent = c.name;
      var num = document.createElement('span'); num.className = 'num'; num.textContent = c.phone;
      who.appendChild(nm); who.appendChild(num);
      var del = document.createElement('button');
      del.type = 'button'; del.className = 'del'; del.textContent = '✕';
      del.setAttribute('aria-label', 'حذف ' + c.name);
      del.addEventListener('click', function () {
        state.contacts.splice(i, 1); save(); renderContacts();
      });
      li.appendChild(who); li.appendChild(del); ul.appendChild(li);
    });
  }

  function renderShortcuts() {
    var ul = $('shortcutsList'); ul.innerHTML = '';
    if (!state.shortcuts.length) {
      ul.innerHTML = '<li><span class="who"><span>مفيش شورتكتس محفوظة</span><span class="num">مش لازم، تقدر تكتب الاسم مع الأمر</span></span></li>';
      return;
    }
    state.shortcuts.forEach(function (s, i) {
      var li = document.createElement('li');
      var who = document.createElement('span'); who.className = 'who';
      var nm = document.createElement('span'); nm.textContent = s; who.appendChild(nm);
      var del = document.createElement('button');
      del.type = 'button'; del.className = 'del'; del.textContent = '✕';
      del.setAttribute('aria-label', 'حذف ' + s);
      del.addEventListener('click', function () { state.shortcuts.splice(i, 1); save(); renderShortcuts(); });
      li.appendChild(who); li.appendChild(del); ul.appendChild(li);
    });
  }

  function renderApps() {
    var ul = $('appsList'); ul.innerHTML = '';
    P.APPS.forEach(function (a) {
      var li = document.createElement('li');
      var nm = document.createElement('span'); nm.textContent = a.name;
      var sc = document.createElement('span'); sc.className = 'scheme'; sc.textContent = a.scheme || 'Shortcut فقط';
      li.appendChild(nm); li.appendChild(sc); ul.appendChild(li);
    });
  }

  var FIELDS = [
    ['scMailRead', 'mailRead'], ['scMailSend', 'mailSend'], ['scCalendarAdd', 'calendarAdd'], ['scDriveSave', 'driveSave']
  ];

  function bindSettingsFields() {
    FIELDS.forEach(function (f) {
      var el = $(f[0]);
      el.value = state.serviceShortcuts[f[1]] === undefined ? '' : state.serviceShortcuts[f[1]];
      el.addEventListener('input', function () { state.serviceShortcuts[f[1]] = el.value.trim(); save(); });
    });
    $('aiKey').value = state.aiKey;
    $('aiEndpoint').value = state.aiEndpoint;
    $('aiModel').value = state.aiModel;
    $('aiKey').addEventListener('input', function () { state.aiKey = $('aiKey').value.trim(); save(); });
    $('aiEndpoint').addEventListener('input', function () { state.aiEndpoint = $('aiEndpoint').value.trim(); save(); });
    $('aiModel').addEventListener('input', function () { state.aiModel = $('aiModel').value.trim(); save(); });
  }

  function renderSettings() { renderContacts(); renderShortcuts(); renderApps(); }

  $('contactForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var name = $('contactName').value.trim();
    var phone = P.normalizePhone($('contactPhone').value);
    if (!name || !phone) return;
    state.contacts.push({ name: name, phone: phone });
    save(); $('contactName').value = ''; $('contactPhone').value = ''; renderContacts();
  });

  $('shortcutForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var v = $('shortcutName').value.trim();
    if (!v) return;
    if (state.shortcuts.indexOf(v) === -1) state.shortcuts.push(v);
    save(); $('shortcutName').value = ''; renderShortcuts();
  });

  /* ---------- أوفلاين ---------- */
  function sw() {
    var dot = $('swState');
    if (!('serviceWorker' in navigator)) { dot.textContent = 'أوفلاين غير متاح'; return; }
    navigator.serviceWorker.register('sw.js').then(function () {
      dot.textContent = 'جاهز أوفلاين';
    }).catch(function () { dot.textContent = 'أوفلاين غير متاح'; });
  }

  /* خطاف اختبار (ما بيأثرش على الاستخدام العادي) */
  window.__cmdbar = { parse: function (t) { return P.parse(t, { contacts: state.contacts, shortcuts: state.shortcuts, serviceShortcuts: state.serviceShortcuts }); }, state: state, showResult: showResult };

  bindSettingsFields();
  renderChips(); renderHistory(); sw();
})();
