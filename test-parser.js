const assert = require('assert');
const P = require('./parser.js');

const ctx = {
  contacts: [
    { name: 'أحمد', phone: '+201220555994' },
    { name: 'مريم', phone: '+201001112223' }
  ],
  shortcuts: ['مواعيد']
};

const cases = [
  ['افتح واتساب', 'app', 'whatsapp://'],
  ['Open Instagram', 'app', 'instagram://app'],
  ['افتح فيسبوك', 'app', 'fb://'],
  ['افتح يوتيوب', 'app', 'youtube://'],
  ['افتح الخرايط', 'app', 'maps://'],
  ['افتح التليفون', 'app', 'tel://'],
  ['افتح جيميل', 'app', 'googlegmail://'],
  ['افتح درايف', 'app', 'googledrive://'],
  ['افتح التقويم', 'app', 'calshow://'],
  ['افتح ثندر', 'app', 'thndr://'],
  ['اتصل بأحمد', 'call', 'tel:+201220555994'],
  ['كلم مريم', 'call', 'tel:+201001112223'],
  ['رن على 01012345678', 'call', 'tel:+201012345678'],
  ['call 01000000000', 'call', 'tel:+201000000000'],
  ['دور على قهوة قريبة', 'maps', 'maps://?q='],
  ['فين أقرب صيدلية', 'maps', 'maps://?q='],
  ['وصلني لسان ستيفانو', 'directions', 'maps://?daddr='],
  ['شغل شورتكت اسمه مواعيد', 'shortcut', 'shortcuts://run-shortcut?name='],
  ['شغل الشورتكت', 'shortcut', 'shortcuts://run-shortcut?name='],
  ['افتح github.com', 'url', 'https://github.com'],
  ['ابحث عن أسعار الذهب', 'search', 'https://www.google.com/search?q='],
  // أسماء لاتينية للتطبيقات (الباج اللي جاله على الموبايل)
  ['افتح WhatsApp', 'app', 'whatsapp://'],
  ['افتح WhatsApp Business', 'app', 'whatsapp://'],
  ['Open Instagram', 'app', 'instagram://app'],
  ['open insta', 'app', 'instagram://app'],
  ['open fb', 'app', 'fb://'],
  ['open youtube', 'app', 'youtube://'],
  ['افتح Google Maps', 'app', 'maps://'],
  ['افتح Google Drive', 'app', 'googledrive://'],
  ['افتح جيميل', 'app', 'googlegmail://'],
  ['افتح ثاندر', 'app', 'thndr://'],
  ['open calendar', 'app', 'calshow://'],
  ['WhatsApp', 'app', 'whatsapp://'],
  ['عايز افتح واتساب', 'app', 'whatsapp://'],
  ['Please open WhatsApp', 'app', 'whatsapp://']
];

let pass = 0, fail = 0;
for (const [text, intent, urlPrefix] of cases) {
  const r = P.parse(text, ctx);
  try {
    assert.strictEqual(r.intent, intent, `intent for "${text}"`);
    assert.strictEqual(r.kind, 'ok', `kind for "${text}"`);
    assert.ok(r.url.startsWith(urlPrefix), `url for "${text}" was ${r.url}`);
    pass++;
  } catch (e) { fail++; console.log('FAIL', e.message, '->', JSON.stringify(r)); }
}

// رسالة واتساب: رقم صحيح ونص مفكوك
const wa = P.parse('ابعت واتساب لأحمد وقوله أنا في الطريق', ctx);
try {
  assert.strictEqual(wa.intent, 'wa-message');
  assert.ok(wa.url.startsWith('https://wa.me/201220555994?text='), wa.url);
  assert.ok(decodeURIComponent(wa.url.split('text=')[1]).includes('الطريق'), 'body');
  pass++;
} catch (e) { fail++; console.log('FAIL wa-message', e.message, JSON.stringify(wa)); }

const wa2 = P.parse('ابعت واتساب لمريم وقولها هكون متأخر نص ساعة', ctx);
try {
  assert.strictEqual(wa2.intent, 'wa-message');
  assert.ok(wa2.url.includes('201001112223'), wa2.url);
  assert.ok(decodeURIComponent(wa2.url).includes('متأخر'), 'body2');
  pass++;
} catch (e) { fail++; console.log('FAIL wa2', e.message, JSON.stringify(wa2)); }

// الكاميرا: لازم تقول الحقيقة، مش تدّعي نجاح
const cam = P.parse('افتح الكاميرا', ctx);
try {
  assert.strictEqual(cam.kind, 'warn');
  assert.strictEqual(cam.url, undefined);
  pass++;
} catch (e) { fail++; console.log('FAIL camera', e.message, JSON.stringify(cam)); }

// أمر غير معروف: مفيش نجاح وهمي
for (const t of ['اقلب الشاشة', 'افتح تطبيق مش موجود', 'نظف الذاكرة', 'صوّر الشاشة', 'خد صورة', 'صوّر']) {
  const r = P.parse(t, ctx);
  try {
    assert.notStrictEqual(r.kind, 'ok', `unknown "${t}" must not be ok`);
    assert.ok(!r.url, `unknown "${t}" must not carry a url`);
    pass++;
  } catch (e) { fail++; console.log('FAIL unknown', e.message, JSON.stringify(r)); }
}

// اسم مش في القائمة
const missing = P.parse('اتصل بمحمد', ctx);
try { assert.strictEqual(missing.kind, 'warn'); pass++; }
catch (e) { fail++; console.log('FAIL missing contact', e.message); }

// الأرقام العربية الهندية
const ar = P.parse('اتصل بـ ٠١٠١٢٣٤٥٦٧٨', ctx);
try { assert.strictEqual(ar.url, 'tel:+201012345678'); pass++; }
catch (e) { fail++; console.log('FAIL arabic digits', e.message, JSON.stringify(ar)); }

// تطبيع الأرقام المصرية
assert.strictEqual(P.normalizePhone('01012345678'), '+201012345678');
assert.strictEqual(P.normalizePhone('+20 122 055 5994'), '+201220555994');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
