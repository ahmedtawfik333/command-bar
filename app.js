/* شريط الأوامر — واجهة التطبيق */
(function () {
  'use strict';
  var P = window.CmdParser;
  var KEY = 'cmdbar.v1';

  function defaults() {
    return {
      contacts: [{ name: 'أنا', phone: '+201220555994' }],
      shortcuts: [],
      history: [],
      serviceShortcuts: { mailRead: 'Mail Inbox', mailSend: 'Mail Send', calendarAdd: 'Calendar Add', driveSave: 'Drive Save' },
      voiceShortcut: 'Dictate to Command Bar',
      shortcutUrl: '', shortcutInstalled: false,
      accurateVoice: true, transcribeModel: 'gemini-3.1-flash-lite',
      aiKey: '', aiEndpoint: 'https://api.openai.com/v1/chat/completions', aiModel: 'gpt-4o-mini'
    };
  }

  function load() {
    var d = defaults();
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return d;
      var s = JSON.parse(raw);
      return {
        contacts: Array.isArray(s.contacts) ? s.contacts : d.contacts,
        shortcuts: Array.isArray(s.shortcuts) ? s.shortcuts : [],
        history: Array.isArray(s.history) ? s.history : [],
        serviceShortcuts: (s.serviceShortcuts && typeof s.serviceShortcuts === 'object') ? s.serviceShortcuts : d.serviceShortcuts,
        voiceShortcut: typeof s.voiceShortcut === 'string' && s.voiceShortcut ? s.voiceShortcut : d.voiceShortcut,
        shortcutUrl: typeof s.shortcutUrl === 'string' ? s.shortcutUrl : '',
        shortcutInstalled: s.shortcutInstalled === true,
        accurateVoice: s.accurateVoice !== false,
        transcribeModel: s.transcribeModel || 'gemini-3.1-flash-lite',
        aiKey: typeof s.aiKey === 'string' ? s.aiKey : '',
        aiEndpoint: s.aiEndpoint || d.aiEndpoint,
        aiModel: s.aiModel || d.aiModel
      };
    } catch (e) { return d; }
  }

  var state = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }

  var $ = function (id) { return document.getElementById(id); };
  var form = $('cmdForm'), input = $('cmd'), result = $('result'),
      badge = $('resultBadge'), title = $('resultTitle'), body = $('resultBody'),
      retryBtn = $('retryBtn'), copyBtn = $('copyBtn'), micBtn = $('micBtn'),
      micLabel = $('micLabel'), voiceHint = $('voiceHint');

  var last = null;

  /* ---------- شبكة التطبيقات ---------- */
  var GRID = [
    { id: 'whatsapp', cap: 'واتساب', color: '#25D366',
      svg: '<path d="M4.5 5.6h15v10.2H9.6L4.5 19.4z"/>' },
    { id: 'instagram', cap: 'إنستجرام', color: '#E1306C',
      svg: '<rect x="4" y="4" width="16" height="16" rx="5"/><circle cx="12" cy="12" r="3.6"/><circle cx="16.6" cy="7.4" r="1" fill="currentColor" stroke="none"/>' },
    { id: 'facebook', cap: 'فيسبوك', color: '#1877F2',
      svg: '<path d="M13.8 20.5v-7h2.4l.4-2.9h-2.8V8.7c0-.8.2-1.4 1.5-1.4h1.5V4.7c-.3 0-1.2-.1-2.2-.1-2.2 0-3.6 1.3-3.6 3.8v2.2H8.6v2.9H11v7z" fill="currentColor" stroke="none"/>' },
    { id: 'youtube', cap: 'يوتيوب', color: '#FF4D4D',
      svg: '<rect x="3.2" y="6" width="17.6" height="12" rx="3.6"/><path d="M10.4 9.4l4.8 2.6-4.8 2.6z" fill="currentColor" stroke="none"/>' },
    { id: 'maps', cap: 'الخرايط', color: '#34A853',
      svg: '<path d="M12 20.5s5.6-5 5.6-9.4A5.6 5.6 0 0 0 6.4 11c0 4.5 5.6 9.5 5.6 9.5z"/><circle cx="12" cy="10.8" r="2.1"/>' },
    { id: 'phone', cap: 'التليفون', color: '#34C759',
      svg: '<path d="M6.6 4.6h3l1.4 3.8-1.9 1.4a11 11 0 0 0 4.6 4.6l1.4-1.9 3.8 1.4v3a1.7 1.7 0 0 1-1.9 1.7C10.6 18.2 5.8 13.4 4.9 6.5a1.7 1.7 0 0 1 1.7-1.9z"/>' },
    { id: 'gmail', cap: 'جيميل', color: '#EA4335',
      svg: '<rect x="3.2" y="5.6" width="17.6" height="12.8" rx="2.6"/><path d="M4.2 7.4l7.8 5.4 7.8-5.4"/>' },
    { id: 'drive', cap: 'درايف', color: '#4285F4',
      svg: '<path d="M3.4 7.2h6.2l2 2.2h9v9.2H3.4z"/>' },
    { id: 'calendar', cap: 'التقويم', color: '#FF5A5F',
      svg: '<rect x="3.6" y="5.4" width="16.8" height="15" rx="2.6"/><path d="M8.2 3.4v3.6M15.8 3.4v3.6M3.6 10.2h16.8"/>' },
    { id: 'thndr', cap: 'ثندر', color: '#00C48C',
      svg: '<path d="M4 17.6l4.8-5.6 3.6 2.8L19.6 7"/><path d="M15.4 7h4.2v4.2"/>' }
  ];

  function renderGrid() {
    var box = $('appsGrid');
    box.innerHTML = '';
    GRID.forEach(function (g) {
      if (!P.APPS.some(function (a) { return a.id === g.id; })) return;
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'app-tile';
      b.setAttribute('aria-label', 'افتح ' + g.cap);
      var gl = document.createElement('span');
      gl.className = 'glyph';
      gl.style.color = g.color;
      gl.style.background = 'linear-gradient(160deg, ' + g.color + '22, ' + g.color + '0d)';
      gl.style.borderColor = g.color + '38';
      gl.innerHTML = '<svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" ' +
        'stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + g.svg + '</svg>';
      var cap = document.createElement('span'); cap.className = 'cap'; cap.textContent = g.cap;
      b.appendChild(gl); b.appendChild(cap);
      b.addEventListener('click', function () { run('افتح ' + g.cap); });
      box.appendChild(b);
    });
  }

  /* ---------- نتيجة ---------- */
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

  function parseNow(text) {
    return P.parse(text, {
      contacts: state.contacts, shortcuts: state.shortcuts,
      serviceShortcuts: state.serviceShortcuts
    });
  }

  function run(text) {
    var r = parseNow(text);
    if (r.intent === 'empty') { showResult(r, { noFallback: true }); return; }
    if (r.intent === 'ai') { addHistory(text, r); handleAi(r); return; }
    showResult(r);
    addHistory(text, r);
    if (r.url) { try { window.location.href = r.url; } catch (e) {} }
  }

  var PRESETS = {
    gemini: {
      endpoint: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
      model: 'gemini-3.1-flash-lite',
      fallbackModel: 'gemini-4-hydrogen'
    },
    openai: {
      endpoint: 'https://api.openai.com/v1/chat/completions',
      model: 'gpt-4o-mini'
    }
  };

  function applyPreset(which) {
    var p = PRESETS[which];
    if (!p) return;
    state.aiEndpoint = p.endpoint;
    state.aiModel = p.model;
    save();
    $('aiEndpoint').value = p.endpoint;
    $('aiModel').value = p.model;
    var k = $('aiKey');
    if (k && !k.value) { try { k.focus(); } catch (e) {} }
    $('presetGemini').classList.toggle('on', which === 'gemini');
    $('presetOpenai').classList.toggle('on', which === 'openai');
  }

  function aiErrorText(status, j) {
    var raw = (j && j.error && (j.error.message || j.error.status)) || '';
    if (status === 400) {
      return 'المفتاح أو الموديل مش مقبول (400).' + (raw ? '\n' + raw : '') + '\nاتأكد إن المفتاح من Google AI Studio، وإن الموديل من الموديلات المتاحة زي gemini-3.1-flash-lite.';
    }
    if (status === 401 || status === 403) {
      return 'المفتاح مرفوض أو مش مفعّل (HTTP ' + status + ').' + (raw ? '\n' + raw : '') + '\nجرّب مفتاح جديد من Google AI Studio، أو اتأكد إن الـ API مفعّل على المشروع.';
    }
    if (status === 429) {
      return 'وصلت لحد الاستخدام المجاني (429).' + (raw ? '\n' + raw : '') + '\nاستنى شوية وجرّب تاني.';
    }
    if (status === 404) {
      return 'الموديل مش موجود على الحساب (404).' + (raw ? '\n' + raw : '') + '\nدوس «Gemini (مجاني)» في الإعدادات وخلّي الموديل gemini-3.1-flash-lite (أو gemini-4-hydrogen).';
    }
    return 'الـ API رفض الطلب (HTTP ' + status + ').' + (raw ? '\n' + raw : '');
  }

  function handleAi(r) {
    if (!state.aiKey) {
      showResult({ kind: 'warn', label: 'محتاج مفتاح API',
        detail: 'السؤال للذكاء الاصطناعي محتاج مفتاح تحطه بنفسك في الإعدادات، وبيتخزن على الجهاز بس.\nأسرع طريق: الإعدادات ← «Gemini (مجاني)» ← والصق المفتاح من Google AI Studio.\nمن غير مفتاح، اقدر أفتح لك تطبيق أو أشغل Shortcut، بس مش هقدر أسأل موديل.' });
      return;
    }
    showResult({ kind: 'ok', label: 'بيسأل…', detail: 'لحظة واحدة…' });
    function callModel(model) {
      return fetch(state.aiEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + state.aiKey },
        body: JSON.stringify({ model: model, messages: [{ role: 'user', content: r.prompt }], max_tokens: 500 })
      }).then(function (res) {
        return res.json().then(function (j) { return { ok: res.ok, status: res.status, j: j }; },
                               function () { return { ok: res.ok, status: res.status, j: null }; });
      });
    }
    var fb = (PRESETS.gemini && state.aiModel === PRESETS.gemini.model) ? PRESETS.gemini.fallbackModel : null;
    callModel(state.aiModel).then(function (first) {
      if (first.ok || !fb || (first.status !== 404 && first.status !== 503)) return first;
      showResult({ kind: 'ok', label: 'بجرّب موديل بديل…', detail: '«' + state.aiModel + '» رجّع ' + first.status + '، بجرّب ' + fb + '.' });
      return callModel(fb).then(function (second) {
        if (second.ok) second.usedFallback = fb;
        return second;
      });
    }).then(function (o) {
      if (!o.ok) {
        showResult({ kind: 'warn', label: 'الـ API رفض الطلب', detail: aiErrorText(o.status, o.j) });
        return;
      }
      var text = o.j && o.j.choices && o.j.choices[0] && o.j.choices[0].message && o.j.choices[0].message.content;
      var note = o.usedFallback ? '\n\n(الموديل الأساسي رجّع خطأ، فاستخدمت ' + o.usedFallback + '.)' : '';
      showResult({ kind: text ? 'ok' : 'warn', label: text ? 'الإجابة' : 'رد غير متوقع',
        detail: (text || JSON.stringify(o.j).slice(0, 400)) + note });
    }).catch(function (err) {
      showResult({ kind: 'warn', label: 'مش قادر أوصل للـ API',
        detail: 'غالبًا المزود بيرفض الطلبات الجاية من المتصفح (CORS)، أو مفيش نت. ' + err.message });
    });
  }

  /* ---------- التاريخ ---------- */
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
      var mark = document.createElement('span');
      mark.className = 'h-mark ' + (h.ok ? 'h-ok' : 'h-no');
      mark.textContent = h.ok ? '✓' : '!';
      var btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'h-cmd'; btn.textContent = h.cmd;
      btn.addEventListener('click', function () { input.value = h.cmd; input.focus(); window.scrollTo({ top: 0, behavior: 'smooth' }); });
      var time = document.createElement('span');
      time.className = 'h-time';
      time.textContent = new Date(h.ts).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
      li.appendChild(mark); li.appendChild(btn); li.appendChild(time);
      list.appendChild(li);
    });
  }

  /* ---------- الصوت ---------- */
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  var rec = null, listening = false, cancelled = false, recTimer = null;
  var forcedStandalone = null, lastReason = '', lastRoute = '';

  function isStandalone() {
    if (forcedStandalone !== null) return forcedStandalone;
    if (window.navigator.standalone === true) return true;
    try {
      return !!(window.matchMedia && (window.matchMedia('(display-mode: standalone)').matches ||
        window.matchMedia('(display-mode: fullscreen)').matches));
    } catch (e) { return false; }
  }

  function setMicLive(on) {
    listening = !!on;
    micBtn.classList.toggle('live', !!on);
    micLabel.textContent = on ? 'بسمع…' : 'صوت';
    micBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  function status(text) {
    if (!text) { voiceHint.hidden = true; return; }
    voiceHint.hidden = false;
    voiceHint.textContent = text;
  }

  function stopRec() {
    if (recTimer) { clearTimeout(recTimer); recTimer = null; }
    try { if (rec) rec.stop(); } catch (e) {}
    rec = null;
    setMicLive(false);
  }

  function requestMic() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return Promise.resolve('skip');
    return navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
      return 'ok';
    });
  }

  var REASONS = {
    standalone: 'التطبيق مفتوح من الشاشة الرئيسية. آبل ما بتديش صلاحية الميكروفون لتطبيق ويب مثبّت على الشاشة الرئيسية في معظم إصدارات iOS، فالتسجيل جوه الصفحة بيرجع فاضي من غير ما يسألك.',
    nosupport: 'المتصفح ده مش بيدعم التسجيل جوه الصفحة (SpeechRecognition). سفاري على الآيفون بيدعمه في بعض الإصدارات بس.',
    denied: 'رفضت إذن الميكروفون، أو iOS ما عرضش طلب الإذن. من غير إذن مفيش تسجيل جوه الصفحة.',
    capture: 'مش لاقي ميكروفون متاح للتطبيق ده.',
    'no-speech': 'ماسمعتش كلام. جرّب تاني واتكلم بعد ما الزر يبقى أحمر.',
    'service-not-allowed': 'سفاري مش بيسمح بخدمة التعرف على الكلام هنا (غالبًا محتاجة إنترنت أو مش متاحة في المنطقة).',
    network: 'خدمة التعرف على الكلام مش واصلة (مشكلة شبكة).',
    'audio-capture': 'الميكروفون مش متاح.',
    unknown: 'حصل خطأ في التسجيل.'
  };

  var APP_URL = 'https://ahmedtawfik333.github.io/command-bar/';

  function voiceCard(opts) {
    showResult({ kind: 'warn', label: opts.title || 'الصوت محتاج خطوة', detail: '' });
    result.querySelector('.result-actions').innerHTML = '';
    var card = document.createElement('div');
    card.className = 'voice-fallback';
    card.innerHTML = '<div class="vf-title"></div><div class="vf-body"></div><div class="vf-actions"></div><div class="vf-note"></div>';
    card.querySelector('.vf-title').textContent = opts.title || 'الصوت محتاج خطوة';
    card.querySelector('.vf-body').textContent = opts.body || '';
    var actions = card.querySelector('.vf-actions');
    (opts.actions || []).forEach(function (a, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = i === 0 ? 'run' : 'ghost';
      b.textContent = a.label;
      b.addEventListener('click', a.run);
      actions.appendChild(b);
    });
    var note = card.querySelector('.vf-note');
    if (opts.note) note.textContent = opts.note; else note.remove();
    result.appendChild(card);
    return card;
  }

  function retryVoice() { startVoice(); }

  function openInSafari() {
    showResult({ kind: 'ok', label: 'بيفتح في سفاري', detail: 'الميكروفون جوه الصفحة بيشتغل في تاب سفاري عادي. لو التطبيق مثبّت على الشاشة الرئيسية، افتحه من سفاري الأول وبعدها «إضافة إلى الشاشة الرئيسية» هتفضل موجودة.' });
    try { window.open(APP_URL, '_blank'); } catch (e) { try { window.location.href = APP_URL; } catch (e2) {} }
  }

  var SHORTCUT_BTN = { label: 'تثبيت الشورتكت', run: function () { openShortcutSheet(); } };
  var KB_BTN = { label: 'ميكروفون الكيبورد', run: function () { focusKeyboardMic(); } };
  var RETRY_BTN = { label: 'جرّب تاني', run: function () { retryVoice(); } };
  var SAFARI_BTN = { label: 'افتح في سفاري', run: function () { openInSafari(); } };

  function focusKeyboardMic() {
    showResult({
      kind: 'ok', label: 'ميكروفون الكيبورد',
      detail: 'دوس في الصندوق فوق، وبعدين دوس أيقونة الميكروفون على كيبورد الآيفون (جنب المسافة) واتكلم. الكلام بيتكتب في الصندوق، وبعدها «نفّذ» أو Enter من الكيبورد.\nده مش محتاج أي شورتكت ولا إعداد.'
    });
    try { input.focus(); } catch (e) {}
  }

  function openShortcutSheet() {
    var box = $('installLinkBox'), link = $('installLink');
    var url = (state.shortcutUrl || '').trim();
    if (url && link) {
      link.href = 'shortcuts://import-shortcut/?url=' + encodeURIComponent(url) + '&name=' + encodeURIComponent(state.voiceShortcut || 'Dictate to Command Bar');
      box.hidden = false;
    } else if (box) {
      box.hidden = true;
    }
    $('shortcutSheet').hidden = false;
  }

  function fail(reason) {
    lastReason = reason;
    stopRec();
    status('');
    var why = REASONS[reason] || REASONS.unknown;
    var name = state.voiceShortcut || 'Dictate to Command Bar';
    var tail = '\n\nلو حبيت الصوت من زر «صوت» نفسه: محتاج Shortcut اسمه «' + name + '» — التطبيق فيه خطوات عمله في دوسة واحدة.';

    if (reason === 'standalone') {
      voiceCard({
        title: 'الميكروفون جوه التطبيق المثبّت',
        body: why + '\n\nالحل: افتح نفس اللينك في تاب سفاري — هناك الميكروفون بيشتغل عادي. التطبيق اللي على الشاشة الرئيسية بيفضل زي ما هو.' + tail,
        actions: [SAFARI_BTN, KB_BTN, SHORTCUT_BTN]
      });
      return;
    }
    if (reason === 'nosupport') {
      voiceCard({
        title: 'المتصفح مش بيدعم التسجيل',
        body: why + '\n\nأسرع بديل: ميكروفون الكيبورد — مش محتاج أي حاجة.' + tail,
        actions: [KB_BTN, SHORTCUT_BTN]
      });
      return;
    }
    voiceCard({
      title: 'الصوت جوه الصفحة ما اشتغلش',
      body: why + '\n\nممكن يكون إذن الميكروفون اتقفل للسايت: سفاري ← «aA» ← إعدادات الموقع ← الميكروفون ← اسمح. وبعدها دوس «جرّب تاني».\nولو لسه، ميكروفون الكيبورد شغال على طول.' + tail,
      actions: [RETRY_BTN, KB_BTN, SHORTCUT_BTN]
    });
  }

  function startSR() {
    try { rec = new SR(); } catch (e) { return fail('nosupport'); }
    rec.lang = 'ar-EG';
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    var got = false, errored = false;

    rec.onstart = function () { setMicLive(true); status('بسمع… اتكلم دلوقتي'); };

    rec.onresult = function (e) {
      got = true;
      var t = '';
      for (var i = e.resultIndex; i < e.results.length; i++) t += e.results[i][0].transcript;
      t = t.trim();
      input.value = t;
      status('بسمع… ' + t);
    };

    rec.onerror = function (e) {
      errored = true;
      var code = (e && e.error) ? e.error : 'unknown';
      if (code === 'aborted') { setMicLive(false); return; }
      fail(code === 'not-allowed' || code === 'service-not-allowed' ? (code === 'not-allowed' ? 'denied' : 'service-not-allowed') : code);
    };

    rec.onend = function () {
      setMicLive(false);
      if (errored) return;
      var t = (input.value || '').trim();
      if (got && t) { status(''); run(t); return; }   // ينفّذ على طول من غير ما يدوس حاجة
      if (!got) fail('no-speech');
    };

    try { rec.start(); } catch (e) { return fail('nosupport'); }
    recTimer = setTimeout(function () {
      if (listening) { try { rec.stop(); } catch (e) {} }
    }, 9000);
  }

  /* ---------- الصوت الدقيق: تسجيل + تفريغ عند Gemini ---------- */
  var recorder = null, chunks = [], recTimer2 = null, recording = false;

  var TRANSCRIBE_PROMPT = 'فرّغ التسجيل ده حرفيًا وباللهجة المصرية العامية زي ما اتقال بالظبط، من غير تصحيح ولا تلخيص ولا ترجمة ولا إضافة. اكتب نص الكلام بس، من غير أي شرح أو علامات أو تعليقات.';

  function pickMime() {
    if (!window.MediaRecorder) return '';
    var cands = ['audio/mp4', 'audio/mp4;codecs=mp4a.40.2', 'audio/aac', 'audio/webm;codecs=opus', 'audio/webm'];
    for (var i = 0; i < cands.length; i++) {
      try { if (!MediaRecorder.isTypeSupported || MediaRecorder.isTypeSupported(cands[i])) return cands[i]; } catch (e) {}
    }
    return '';
  }

  function accurateAvailable() {
    return !!(state.aiKey && state.accurateVoice && window.MediaRecorder &&
      navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  }

  function setRecording(on) {
    recording = !!on;
    micBtn.classList.toggle('rec', !!on);
    setMicLive(!!on);
    if (on) { micLabel.textContent = 'بسجل…'; voiceHint.classList.add('recording'); }
    else { micLabel.textContent = 'صوت'; voiceHint.classList.remove('recording'); }
  }

  function stopAccurate() {
    if (recTimer2) { clearInterval(recTimer2); recTimer2 = null; }
    try { if (recorder && recorder.state !== 'inactive') recorder.stop(); } catch (e) {}
  }

  function startAccurate() {
    var mime = pickMime();
    setRecording(true);
    status('بسجل… دوس تاني لما تخلص (وبيسجل 15 ثانية كحد أقصى)');
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      chunks = [];
      try { recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream); }
      catch (e) { recorder = new MediaRecorder(stream); }
      var usedMime = recorder.mimeType || mime || 'audio/mp4';
      recorder.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      recorder.onstop = function () {
        try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
        setRecording(false);
        var blob = new Blob(chunks, { type: usedMime });
        if (!blob.size) { fail('no-speech'); return; }
        transcribe(blob);
      };
      recorder.start();
      var left = 15;
      recTimer2 = setInterval(function () {
        left -= 1;
        if (left <= 0) { stopAccurate(); return; }
        status('بسجل… فاضل ' + left + ' ثانية');
      }, 1000);
    }).catch(function (err) {
      setRecording(false);
      var n = err && err.name ? err.name : '';
      fail(n === 'NotAllowedError' || n === 'SecurityError' ? 'denied' : 'capture');
    });
  }

  function b64(blob) {
    return new Promise(function (res, rej) {
      var fr = new FileReader();
      fr.onload = function () { res(String(fr.result).split(',')[1] || ''); };
      fr.onerror = rej;
      fr.readAsDataURL(blob);
    });
  }

  function transcribe(blob) {
    showResult({ kind: 'ok', label: 'بيفرّغ الصوت…', detail: 'بيبعت التسجيل لـ Gemini ويرجع النص.' });
    b64(blob).then(function (data) {
      var model = state.transcribeModel || 'gemini-3.1-flash-lite';
      function call(m) {
        var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(m) + ':generateContent?key=' + encodeURIComponent(state.aiKey);
        return fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: TRANSCRIBE_PROMPT }, { inline_data: { mime_type: blob.type || 'audio/mp4', data: data } }] }],
            generationConfig: { temperature: 0, maxOutputTokens: 300 }
          })
        }).then(function (r) {
          return r.json().then(function (j) { return { ok: r.ok, status: r.status, j: j }; },
                                 function () { return { ok: r.ok, status: r.status, j: null }; });
        });
      }
      return call(model).then(function (first) {
        if (first.ok || (first.status !== 404 && first.status !== 503) || model === 'gemini-4-hydrogen') return first;
        return call('gemini-4-hydrogen');
      });
    }).then(function (o) {
      if (!o.ok) {
        showResult({ kind: 'warn', label: 'التفريغ ما اشتغلش', detail: aiErrorText(o.status, o.j) + '\n\nممكن تجرب التعرف العادي من المتصفح أو ميكروفون الكيبورد.' });
        return;
      }
      var parts = (o.j && o.j.candidates && o.j.candidates[0] && o.j.candidates[0].content && o.j.candidates[0].content.parts) || [];
      var text = parts.map(function (p) { return p.text || ''; }).join(' ').replace(/\s+/g, ' ').trim().replace(/^["'«»]+|["'«»]+$/g, '');
      if (!text) {
        showResult({ kind: 'warn', label: 'مفيش كلام في التسجيل', detail: 'ماسمعتش كلام واضح. جرّب تاني واتكلم قريب من الميكروفون.' });
        return;
      }
      input.value = text;
      status('');
      run(text);
    }).catch(function (err) {
      showResult({ kind: 'warn', label: 'مش قادر أبعت التسجيل',
        detail: 'غالبًا مفيش نت أو الطلب اتمنع. ' + (err && err.message ? err.message : '') });
    });
  }

  function startVoice() {
    lastRoute = '';
    lastReason = '';
    if (isStandalone()) { lastRoute = 'standalone'; return fail('standalone'); }
    if (accurateAvailable()) { lastRoute = 'accurate'; return startAccurate(); }
    if (!SR) { lastRoute = 'nosupport'; return fail('nosupport'); }
    // مهم: نبدأ التسجيل جوه نفس الدوسة (من غير await) عشان سفاري يعتبره إذن من المستخدم
    setMicLive(true);
    status('بفتح الميكروفون…');
    lastRoute = 'in-page';
    startSR();
  }

  var launchedAt = 0;

  function runVoiceShortcut() {
    var name = state.voiceShortcut || 'Dictate to Command Bar';
    if (!state.shortcutInstalled) {
      lastRoute = 'not-installed';
      voiceCard({
        title: 'الشورتكت مش على الموبايل',
        body: '«' + name + '» مش متسطّب على الآيفون، فمش هينفع التطبيق يشغّله (iOS بيرد «The file doesn\'t exist»).\n\nقدامك طريقين: تثبيت الشورتكت مرة واحدة، أو ميكروفون الكيبورد اللي بيشتغل على طول من غير أي إعداد.',
        actions: [KB_BTN, SHORTCUT_BTN]
      });
      return;
    }
    lastRoute = 'shortcut';
    launchedAt = Date.now();
    showResult({
      kind: 'ok', label: 'الديكتيشن',
      url: 'shortcuts://run-shortcut?name=' + encodeURIComponent(name),
      detail: 'هيتم تشغيل Shortcut «' + name + '»: بيدوّن كلامك ويرجع يفتح التطبيق بالأمر — والتطبيق بينفّذه على طول.'
    });
    addHistory('🎤 ' + name, { kind: 'ok' });
    window.location.href = 'shortcuts://run-shortcut?name=' + encodeURIComponent(name);
  }

  // لو رجع للتطبيق بسرعة يبقى الشورتكت مش موجود أو ما اشتغلش
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'visible') return;
    if (!launchedAt) return;
    var dt = Date.now() - launchedAt;
    launchedAt = 0;
    if (dt < 2500) {
      lastRoute = 'returned-fast';
      voiceCard({
        title: 'الشورتكت ما اشتغلش',
        body: 'رجعت للتطبيق بسرعة، يعني iOS ما لاقاش الشورتكت «' + (state.voiceShortcut || 'Dictate to Command Bar') + '» أو ما شغّلوش.\n\nلو لسه ما سطّبتوش، ثبّته من هنا مرة واحدة. ولو مش عايز، ميكروفون الكيبورد شغال على طول.'
      });
    }
  });

  function onMic() {
    if (recording) { stopAccurate(); return; }
    if (listening) { stopRec(); status('اتوقف التسجيل. اكتب أو جرّب تاني.'); return; }
    startVoice();
  }

  function renderVoiceHint() {
    var name = state.voiceShortcut || 'Dictate to Command Bar';
    var slot = $('vhShortcut');
    if (slot) slot.textContent = name;
    micBtn.setAttribute('aria-label', 'أمر بالصوت');
    if (isStandalone()) {
      voiceHint.hidden = false;
      voiceHint.innerHTML = 'التطبيق مفتوح من الشاشة الرئيسية، والميكروفون جوه الصفحة مش مضمون هنا. لو عايز الصوت: افتح اللينك في تاب سفاري، أو استخدم <b>ميكروفون الكيبورد</b>.';
      return;
    }
    if (accurateAvailable()) {
      voiceHint.hidden = false;
      voiceHint.innerHTML = 'زر <b>صوت</b> بيسجّل كلامك ويبعته لـ Gemini يفرّغه بالمصري زي ما اتكلمت — أدق من ديكتيشن آبل. دوس تاني لما تخلص.';
      return;
    }
    if (!SR) {
      voiceHint.hidden = false;
      voiceHint.innerHTML = 'المتصفح ده مش بيدعم التسجيل جوه الصفحة، فزر <b>صوت</b> بيشغّل Shortcut <b>' + name + '</b> وبينفّذ الأمر لوحده.';
      return;
    }
    voiceHint.hidden = true;
  }

  /* ---------- أمر جاي من الشورتكت (؟cmd=) ---------- */
  function intake() {
    var q = '';
    try {
      var p = new URLSearchParams(window.location.search);
      q = p.get('cmd') || p.get('q') || '';
      if (!q && window.location.hash.indexOf('#cmd=') === 0) {
        q = decodeURIComponent(window.location.hash.slice(5));
      }
    } catch (e) {}
    if (!q) return;
    input.value = q;
    try { window.history.replaceState(null, '', window.location.pathname); } catch (e) {}
    var r = parseNow(q);
    showResult({ kind: 'ok', label: 'بينفّذ الأمر الصوتي', detail: '«' + q + '»' + (r.label ? '\n' + r.label : '') });
    setTimeout(function () { run(q); }, 350);
  }

  /* ---------- أحداث ---------- */
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var text = input.value.trim();
    if (!text) return;
    run(text);
  });
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (form.requestSubmit) form.requestSubmit(); else form.dispatchEvent(new Event('submit'));
    }
  });
  micBtn.addEventListener('click', onMic);
  retryBtn.addEventListener('click', function () { if (last && last.url) window.location.href = last.url; });
  copyBtn.addEventListener('click', function () {
    if (!last || !last.url) return;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(last.url).then(function () {
        copyBtn.textContent = 'اتنسخ ✓';
        setTimeout(function () { copyBtn.textContent = 'انسخ الرابط'; }, 1500);
      }).catch(function () {});
    }
  });
  $('closeShortcutSheet').addEventListener('click', function () { $('shortcutSheet').hidden = true; });
  $('focusMicBtn').addEventListener('click', function () { $('shortcutSheet').hidden = true; focusKeyboardMic(); });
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
      del.addEventListener('click', function () { state.contacts.splice(i, 1); save(); renderContacts(); });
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
    $('voiceShortcut').value = state.voiceShortcut;
    $('accurateVoice').checked = state.accurateVoice !== false;
    $('accurateVoice').addEventListener('change', function () { state.accurateVoice = $('accurateVoice').checked; save(); });
    $('transcribeModel').value = state.transcribeModel;
    $('transcribeModel').addEventListener('input', function () { state.transcribeModel = $('transcribeModel').value.trim() || 'gemini-3.1-flash-lite'; save(); });
    $('shortcutUrl').value = state.shortcutUrl;
    $('shortcutUrl').addEventListener('input', function () { state.shortcutUrl = $('shortcutUrl').value.trim(); save(); });
    $('shortcutInstalled').checked = state.shortcutInstalled === true;
    $('shortcutInstalled').addEventListener('change', function () { state.shortcutInstalled = $('shortcutInstalled').checked; save(); });
    $('voiceShortcut').addEventListener('input', function () {
      state.voiceShortcut = $('voiceShortcut').value.trim() || 'Dictate to Command Bar';
      save(); renderVoiceHint();
    });
    $('aiKey').value = state.aiKey;
    $('aiEndpoint').value = state.aiEndpoint;
    $('aiModel').value = state.aiModel;
    $('aiKey').addEventListener('input', function () { state.aiKey = $('aiKey').value.trim(); save(); });
    $('presetGemini').addEventListener('click', function () { applyPreset('gemini'); });
    $('presetOpenai').addEventListener('click', function () { applyPreset('openai'); });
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
    var pill = $('swState');
    if (!('serviceWorker' in navigator)) { pill.textContent = 'أوفلاين غير متاح'; pill.classList.add('off'); return; }
    navigator.serviceWorker.register('sw.js').then(function () {
      pill.textContent = 'جاهز أوفلاين';
    }).catch(function () {
      pill.textContent = 'أوفلاين غير متاح'; pill.classList.add('off');
    });
  }

  /* خطاف اختبار (ما بيأثرش على الاستخدام العادي) */
  window.__cmdbar = {
    parse: parseNow, state: state, showResult: showResult,
    voice: {
      available: function () { return !!SR; },
      standalone: isStandalone,
      listening: function () { return listening; },
      reason: function () { return lastReason; },
      route: function () { return lastRoute; },
      shortcutName: function () { return state.voiceShortcut; },
      forceStandalone: function (v) { forcedStandalone = v; },
      launchShortcut: runVoiceShortcut,
      installUrl: function () { return $('installLink') ? $('installLink').getAttribute('href') : ''; },
      sheetOpen: function () { return !$('shortcutSheet').hidden; },
      recording: function () { return recording; },
      accurateAvailable: accurateAvailable,
      stop: function () { stopAccurate(); },
      start: function () { onMic(); }
    }
  };

  bindSettingsFields();
  renderGrid(); renderHistory(); renderVoiceHint(); sw(); intake();
})();
