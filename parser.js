/* شريط الأوامر — محلل الأوامر. عربي/إنجليزي → فعل على الآيفون. */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CmdParser = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var AR = '٠١٢٣٤٥٦٧٨٩';
  var FA = '۰۱۲۳۴۵۶۷۸۹';

  function normalize(s) {
    return String(s || '')
      .replace(/[\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, '')
      .replace(/[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g, ' ')
      .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/[٠-٩]/g, function (d) { return String(AR.indexOf(d)); })
      .replace(/[۰-۹]/g, function (d) { return String(FA.indexOf(d)); })
      .toLowerCase()
      .replace(/[.,!?؟،؛;:"'«»()\[\]]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function digits(s) {
    return String(s || '').replace(/[^\d+]/g, '');
  }

  function normalizePhone(raw) {
    var d = digits(raw);
    if (!d) return '';
    if (d.indexOf('+') === 0) return '+' + d.slice(1);
    if (d.indexOf('00') === 0) return '+' + d.slice(2);
    if (d.charAt(0) === '0' && d.length === 11) return '+20' + d.slice(1); // مصري محلي
    if (d.charAt(0) === '0' && d.length === 10) return '+20' + d.slice(1);
    return d;
  }

  var APPS = [
    { id: 'whatsapp', name: 'واتساب', aliases: ['واتساب', 'واتس اب', 'واتس', 'واتساب بيزنس', 'واتساب بزنس', 'whatsapp', 'whatsapp business', 'whats app', 'wa'], scheme: 'whatsapp://', web: 'https://wa.me/' },
    { id: 'instagram', name: 'إنستجرام', aliases: ['انستجرام', 'انستقرام', 'انستغرام', 'انستا', 'instagram', 'insta', 'ig'], scheme: 'instagram://app', web: 'https://www.instagram.com' },
    { id: 'facebook', name: 'فيسبوك', aliases: ['فيسبوك', 'فيس بوك', 'فيس', 'facebook', 'fb'], scheme: 'fb://', web: 'https://www.facebook.com' },
    { id: 'youtube', name: 'يوتيوب', aliases: ['يوتيوب', 'youtube', 'you tube', 'yt'], scheme: 'youtube://', web: 'https://www.youtube.com' },
    { id: 'maps', name: 'الخرايط', aliases: ['الخرايط', 'خرايط', 'الخريطه', 'الخريطة', 'جوجل ماب', 'جوجل مابس', 'جوجل خرائط', 'google maps', 'apple maps', 'maps', 'map'], scheme: 'maps://', web: 'https://maps.apple.com/' },
    { id: 'phone', name: 'التليفون', aliases: ['التليفون', 'تليفون', 'الهاتف', 'phone', 'telephone', 'dialer'], scheme: 'tel://', web: 'https://wa.me/' },
    { id: 'camera', name: 'الكاميرا', aliases: ['الكاميرا', 'كاميرا', 'camera'], scheme: null,
      note: 'آيفون ما بيديش صفحة ويب صلاحية تفتح الكاميرا. الحل الوحيد: اعمل Shortcut في تطبيق الاختصارات اسمه «Camera» وشغّله من هنا.' },
    { id: 'photos', name: 'الصور', aliases: ['الصور', 'صور', 'photos', 'gallery'], scheme: 'photos-redirect://' },
    { id: 'settings', name: 'الإعدادات', aliases: ['الاعدادات', 'اعدادات', 'settings', 'setting', 'preferences'], scheme: 'App-prefs:',
      note: 'آبل بتسمح بلينك الإعدادات على بعض إصدارات iOS بس. لو ما فتحش، افتحها من الشاشة الرئيسية.' },
    { id: 'thndr', name: 'ثندر', aliases: ['ثندر', 'ثاندر', 'thndr'], scheme: 'thndr://', web: 'https://thndr.app',
      note: 'لو ثندر ما فتحش، اللينك المباشر بتاعه مش متأكد منه. افتحه من الشاشة الرئيسية وقولّي وأنا أظبطه.' },
    { id: 'gmail', name: 'جيميل', aliases: ['جيميل', 'جى ميل', 'gmail', 'google mail', 'البريد', 'mail'], scheme: 'googlegmail://', web: 'https://mail.google.com' },
    { id: 'drive', name: 'درايف', aliases: ['درايف', 'drive', 'جوجل درايف', 'google drive', 'gdrive'], scheme: 'googledrive://', web: 'https://drive.google.com' },
    { id: 'calendar', name: 'التقويم', aliases: ['التقويم', 'تقويم', 'calendar', 'cal', 'التقويم'], scheme: 'calshow://', web: 'https://calendar.google.com' },
    { id: 'shortcuts', name: 'الاختصارات', aliases: ['الاختصارات', 'shortcuts'], scheme: 'shortcuts://' }
  ];

  function findApp(norm) {
    var best = null, bestLen = 0;
    APPS.forEach(function (app) {
      app.aliases.forEach(function (a) {
        var an = normalize(a);
        if (!an) return;
        var hit = norm === an || norm.indexOf(an) !== -1;
        if (hit && an.length > bestLen) { best = app; bestLen = an.length; }
      });
    });
    return best;
  }

  function findContact(norm, contacts) {
    var best = null, bestLen = 0;
    (contacts || []).forEach(function (c) {
      var n = normalize(c.name);
      if (!n) return;
      if (norm.indexOf(n) !== -1 && n.length > bestLen) { best = c; bestLen = n.length; }
    });
    if (best) return best;
    var phoneInText = norm.match(/\+?\d[\d\s-]{6,}/);
    if (phoneInText) return { name: phoneInText[0].trim(), phone: normalizePhone(phoneInText[0]) };
    return null;
  }

  function escapeRe(x) { return String(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  // تطبيق مذكور ككلمة كاملة في جملة قصيرة (مش أي حرف جوه كلمة)
  function looseApp(norm) {
    var best = null, bestLen = 0;
    APPS.forEach(function (app) {
      app.aliases.forEach(function (a) {
        var an = normalize(a);
        if (an.length < 4) return;
        var re = new RegExp('(^|\\s)' + escapeRe(an) + '(\\s|$)');
        if (!re.test(norm)) return;
        var rest = norm.replace(re, ' ').replace(/\\s+/g, ' ').trim();
        var restWords = rest ? rest.split(' ').length : 0;
        if (restWords > 3) return;
        if (an.length > bestLen) { best = app; bestLen = an.length; }
      });
    });
    return best;
  }

  function stripPrefix(norm, re) { return norm.replace(re, ' ').replace(/\s+/g, ' ').trim(); }

  var SERVICE_DEFAULTS = { mailRead: 'Mail Inbox', mailSend: 'Mail Send', calendarAdd: 'Calendar Add', driveSave: 'Drive Save' };

  var MSG_WORDS = /(وقوله|وقولها|وقل |وقل$|بقوله|بقولها|وقول|يقول|saying|tell (him|her|them)|message|msg|text)/;

  function extractMessage(norm) {
    var m = norm.match(/(?:وقوله|وقولها|وقول|بقوله|بقولها|يقول|saying|tell (?:him|her|them)|message|msg|text)\s*(.*)$/);
    if (m && m[1]) return m[1].trim();
    return '';
  }

  function parse(text, ctx) {
    ctx = ctx || {};
    var contacts = ctx.contacts || [];
    var shortcuts = ctx.shortcuts || [];
    var raw = String(text || '').trim();
    var rawLower = raw.toLowerCase();
    var n = normalize(raw);

    if (!n) return { intent: 'empty', kind: 'warn', label: 'مفيش أمر', detail: 'اكتب أمر الأول.' };

    // 1) تشغيل Shortcut
    if (/(^|\s)(شورتكت|الشورتكت|اختصار|shortcut)(\s|$)/.test(n) || /^(شغل|run)\s+(شورتكت|shortcut)/.test(n)) {
      var name = stripPrefix(n, /^(شغل|run)?\s*(الشورتكت|شورتكت|shortcut)\s*/);
      name = name.replace(/^(اسمه|باسم|اسم|called|named)\s*/, '').trim();
      if (!name && shortcuts.length) name = shortcuts[0];
      if (!name) return { intent: 'shortcut', kind: 'warn', label: 'شورتكت', detail: 'اكتب اسم الشورتكت. مثال: شغل شورتكت اسمه مواعيد.' };
      return {
        intent: 'shortcut', kind: 'ok', label: 'تشغيل شورتكت: ' + name,
        url: 'shortcuts://run-shortcut?name=' + encodeURIComponent(name),
        detail: 'هيتم فتح تطبيق الاختصارات وتشغيل «' + name + '».'
      };
    }

    // 2) خدمات فيها API عن طريق Shortcut (التطبيق نفسه ما بيمسكش أي توكن)
    var svc = ctx.serviceShortcuts || {};
    function svcShortcut(key) {
      var v = svc[key];
      if (v === '') return '';
      return v || SERVICE_DEFAULTS[key];
    }
    function runService(id, label, passText, extra) {
      var key = { 'mail-read': 'mailRead', 'mail-send': 'mailSend', 'calendar-add': 'calendarAdd', 'drive-save': 'driveSave' }[id];
      var nm = svcShortcut(key);
      if (!nm) {
        return { intent: 'service', serviceId: id, kind: 'warn', label: label,
          detail: 'الخدمة دي بتشتغل عن طريق Shortcut، وانت مقفولها في الإعدادات. افتح الإعدادات واكتب اسم الشورتكت أو شيله.' };
      }
      var url = 'shortcuts://run-shortcut?name=' + encodeURIComponent(nm);
      if (passText) url += '&input=text&text=' + encodeURIComponent(extra || raw);
      return {
        intent: 'service', serviceId: id, kind: 'ok', label: label, url: url,
        detail: 'هيتم تشغيل Shortcut اسمه «' + nm + '». الشورتكت هو اللي بيتكلم مع الخدمة (جيميل/التقويم/درايف) لأن الصفحة ما ينفعش تخزن مفاتيح. النتيجة بتظهر في الاختصارات أو إشعار، مش هنا.'
      };
    }

    var openish = n.match(/^(?:افتح|open)\s*(.+)$/);
    var openishApp = openish ? findApp(openish[1]) : null;
    if (!openishApp && /(ايميل|ايميلات|بريد|email|mail|inbox)/.test(n)) {
      if (/(ابعت|ارسل|رد|send|reply)/.test(n)) return runService('mail-send', 'إرسال إيميل', true, raw);
      if (/(اقرا|شوف|هات|افتح|read|check|open|latest)/.test(n)) return runService('mail-read', 'قراءة الإيميل', false);
    }
    if (/(موعد|ميعاد|اجتماع|event|meeting|calendar|تقويم)/.test(n) && /(ضيف|اضف|حط|سجل|اعمل|add|create|schedule)/.test(n)) {
      return runService('calendar-add', 'إضافة موعد', true, raw);
    }
    if (/(درايف|drive)/.test(n) && /(احفظ|ارفع|سيف|save|upload)/.test(n)) {
      return runService('drive-save', 'حفظ في درايف', true, raw);
    }

    // 3) سؤال للذكاء الاصطناعي (مفتاح المستخدم، على الجهاز بس)
    var ai = raw.match(/^(?:اسال|اسأل|ai|بوت|gpt|اسال الذكاء)\s+(.+)$/i);
    if (ai && ai[1]) {
      return { intent: 'ai', kind: 'ok', label: 'سؤال للذكاء الاصطناعي', prompt: ai[1].trim(), detail: 'هيسأل الموديل بالكلام ده.' };
    }

    // 4) رسالة واتساب
    if (/واتساب|whatsapp|واتس/.test(n) && (MSG_WORDS.test(n) || /(ابعت|بعت|ارسل|send)/.test(n))) {
      var contact = findContact(n, contacts);
      // النص بيتاخد من الكلام الأصلي عشان الحروف والهمزات تفضل زي ما كتبها
      var mw = raw.match(/(?:وقوله|وقولها|وقولهم|وقل|بقوله|بقولها|قول|يقول|saying|tell (?:him|her|them)|message|msg|text)\s+(.+)$/i);
      var body = mw ? mw[1].trim() : '';
      if (!body) {
        body = raw.replace(/^(ابعت|بعت|ارسل|send)\s*/i, '')
                  .replace(/(واتساب|whatsapp|واتس)/gi, ' ')
                  .replace(/\s+/g, ' ').trim();
        if (contact && contact.name) body = body.split(contact.name).join(' ');
        body = body.replace(/(^|\s)(ل|الي|إلى|علي|على|to)(\s|$)/gi, ' ')
                   .replace(/(وقوله|وقولها|وقل|بقوله|بقولها)/g, ' ')
                   .replace(/\s+/g, ' ').trim();
      }
      if (/^(رساله|رسالة|message|msg)$/i.test(body)) body = '';
      if (!contact) return { intent: 'wa-message', kind: 'warn', label: 'رسالة واتساب', detail: 'مش لاقي الاسم في جهات الاتصال. ضيفه من الإعدادات ⚙️ الأول.' };
      if (!body) return { intent: 'wa-message', kind: 'warn', label: 'رسالة واتساب', detail: 'لاقيت «' + contact.name + '» بس مفيش نص الرسالة. اكتب: ابعت واتساب لـ' + contact.name + ' وقوله …' };
      return {
        intent: 'wa-message', kind: 'ok', label: 'واتساب لـ ' + contact.name,
        url: 'https://wa.me/' + digits(contact.phone).replace(/^\+/, '') + '?text=' + encodeURIComponent(body),
        detail: 'الرسالة: «' + body + '» — هتفتح واتساب جاهزة، وتدوس إرسال بنفسك.'
      };
    }

    // 5) مكالمة
    if (/^(اتصل|كلم|رن علي|رن على|call|dial)(\s|$)/.test(n)) {
      var who = stripPrefix(n, /^(اتصل|كلم|رن علي|رن على|call|dial)\s*/).replace(/^(ب|بـ|علي|على|with)\s*/, '').trim();
      var c2 = who ? findContact(who, contacts) : findContact(n, contacts);
      if (!c2) return { intent: 'call', kind: 'warn', label: 'مكالمة', detail: 'مين اللي أتصل بيه؟ ضيف الاسم في الإعدادات ⚙️ أو اكتب الرقم.' };
      return {
        intent: 'call', kind: 'ok', label: 'مكالمة: ' + c2.name,
        url: 'tel:' + normalizePhone(c2.phone),
        detail: 'هيفتح شاشة الاتصال بـ ' + c2.name + ' (' + c2.phone + '). آيفون هيسألك تأكد.'
      };
    }

    // 6) الطريق لمكان
    var dir = n.match(/(?:الطريق ل|الطريق الى|وصلني|روح ل|خدني|directions to|route to|navigate to)\s*(.+)$/);
    if (dir && dir[1]) {
      dir[1] = dir[1].replace(/^ل\s+/, '').trim();
      return {
        intent: 'directions', kind: 'ok', label: 'الطريق إلى ' + dir[1],
        url: 'maps://?daddr=' + encodeURIComponent(dir[1]),
        detail: 'هتفتح الخرايط بخط السير لـ «' + dir[1] + '».'
      };
    }

    // 7) بحث في الخرايط
    var map = n.match(/(?:دور علي|دور على|فين|قريب مني|في الخرايط|على الخرايط|maps|map|near me|nearby|search maps)\s*(.*)$/);
    if (map && !openishApp && (/خرايط|maps|map|فين|قريب|دور/.test(n))) {
      var q = (map[1] || '').replace(/^(عن|علي|على|for)?\s*/, '').trim();
      if (!q) return { intent: 'maps', kind: 'warn', label: 'بحث في الخرايط', detail: 'تدور على إيه؟ مثال: دور على قهوة قريبة.' };
      return {
        intent: 'maps', kind: 'ok', label: 'بحث في الخرايط: ' + q,
        url: 'maps://?q=' + encodeURIComponent(q),
        detail: 'هتفتح الخرايط على «' + q + '».'
      };
    }

    // 8) فتح لينك
    var urlm = rawLower.match(/^(?:افتح|open|goto|روح)\s+(.+)$/);
    var candidate = urlm ? urlm[1].trim() : '';
    if (/^https?:\/\//.test(candidate) || /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(candidate)) {
      var full = /^https?:\/\//.test(candidate) ? candidate : 'https://' + candidate;
      return { intent: 'url', kind: 'ok', label: 'فتح لينك', url: full, detail: 'هيفتح ' + full + ' في سفاري.' };
    }

    // 9) فتح تطبيق
    var cleaned = n.replace(/^(?:من فضلك|لو سمحت|please|ممكن|عايز|عاوز|اريد|أريد|يا)\s+/g, '').trim();
    var openm = cleaned.match(/^(?:افتح|شغل|شغل|open|launch|start)\s*(.+)$/);
    if (openm) {
      var app = findApp(openm[1]);
      if (app) {
        if (!app.scheme) {
          return { intent: 'app', kind: 'warn', label: 'فتح ' + app.name, detail: app.note || 'مش متاح.', appId: app.id };
        }
        return {
          intent: 'app', kind: 'ok', label: 'فتح ' + app.name,
          url: app.scheme, fallbackUrl: app.web || null, appId: app.id,
          detail: 'هيتم فتح ' + app.name + '. لو ما فتحش، هتلاقي زر «افتح على الويب» تحت.' + (app.note ? '\n' + app.note : '')
        };
      }
      // اسم تطبيق مش معروف
      return {
        intent: 'app-unknown', kind: 'no', label: 'فتح ' + openm[1],
        detail: 'مش عارف أفتح «' + openm[1] + '». آيفون ما بيسمحش لتطبيق يتحكم في تطبيق تاني، فبقدر أفتح التطبيقات اللي عندها لينك معروف بس. جرّب اسم تاني أو قولّي التطبيق وأنا أضيفه.'
      };
    }

    // 10) بحث في الويب
    var sm = n.match(/^(?:ابحث|دور|search)\s*(?:عن|for)?\s*(.+)$/);
    if (sm && sm[1]) {
      return {
        intent: 'search', kind: 'ok', label: 'بحث: ' + sm[1],
        url: 'https://www.google.com/search?q=' + encodeURIComponent(sm[1]),
        detail: 'هيبحث في جوجل عن «' + sm[1] + '» في سفاري.'
      };
    }

    // 10.5) اسم تطبيق لوحده أو في جملة قصيرة
    var loose = looseApp(n);
    if (loose) {
      if (!loose.scheme) return { intent: 'app', kind: 'warn', label: 'فتح ' + loose.name, detail: loose.note || 'مش متاح.', appId: loose.id };
      return {
        intent: 'app', kind: 'ok', label: 'فتح ' + loose.name,
        url: loose.scheme, fallbackUrl: loose.web || null, appId: loose.id,
        detail: 'هيتم فتح ' + loose.name + '. لو ما فتحش، هتلاقي زر «افتح على الويب» تحت.' + (loose.note ? '\n' + loose.note : '')
      };
    }

    // 11) مش معروف
    return {
      intent: 'unknown', kind: 'no', label: 'مش قادر أعمل ده',
      detail: 'مش قادر أعمل «' + raw + '» على الآيفون لسه.\nاللي بشتغله: افتح تطبيق، اتصل بحد، ابعت واتساب، دور في الخرايط، شغل Shortcut، افتح لينك.'
    };
  }

  return {
    parse: parse, normalize: normalize, normalizePhone: normalizePhone,
    findApp: findApp, findContact: findContact, APPS: APPS, SERVICE_DEFAULTS: SERVICE_DEFAULTS
  };
});
