import { spawn } from 'node:child_process';
import fs from 'node:fs';

const PORT = 8126, CDP = 9226;
import { execSync } from 'node:child_process';
try { execSync('rm -rf /tmp/cmdbar-profile /tmp/cmdbar-profile2'); } catch (e) {}
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const log = (...a) => console.log(...a);

const TARGET = process.env.TARGET || '';
const BASE = TARGET || `http://127.0.0.1:${PORT}`;
const server = TARGET ? { kill(){} } : spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: process.cwd(), stdio: 'ignore' });
const chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', `--remote-debugging-port=${CDP}`,
  `--user-data-dir=${process.env.PROFILE || '/tmp/cmdbar-profile'}`, '--window-size=390,844', 'about:blank'], { stdio: 'ignore' });

let ws, id = 0;
const pending = new Map();
const errors = [];

async function connect() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${CDP}/json/list`);
      const targets = await r.json();
      const page = targets.find(t => t.type === 'page');
      if (page) {
        ws = new WebSocket(page.webSocketDebuggerUrl);
        await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
        ws.onmessage = (ev) => {
          const msg = JSON.parse(ev.data);
          if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
          if (msg.method === 'Runtime.exceptionThrown') errors.push('EXCEPTION: ' + JSON.stringify(msg.params.exceptionDetails.text || msg.params.exceptionDetails));
          if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.push('CONSOLE: ' + msg.params.args.map(a => a.value || a.description).join(' '));
          if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') errors.push('LOG: ' + msg.params.entry.text);
        };
        return;
      }
    } catch (e) {}
    await sleep(250);
  }
  throw new Error('chrome did not start');
}
function send(method, params = {}) {
  const mid = ++id;
  return new Promise((res, rej) => {
    pending.set(mid, (m) => m.error ? rej(new Error(method + ': ' + JSON.stringify(m.error))) : res(m.result));
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
}
async function evaluate(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error('eval failed: ' + JSON.stringify(r.exceptionDetails));
  return r.result.value;
}
async function shot(path) {
  const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  fs.writeFileSync(path, Buffer.from(r.data, 'base64'));
}
async function waitLoad() {
  for (let i = 0; i < 60; i++) {
    try { if (await evaluate('document.readyState') === 'complete') return; } catch (e) {}
    await sleep(150);
  }
}

const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok, detail }); log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' :: ' + detail : '')); };

try {
  await connect();
  await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable'); await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
  await send('Page.navigate', { url: `${BASE}/index.html` });
  await waitLoad(); await sleep(1200);

  check('title is Arabic app title', (await evaluate('document.title')) === 'شريط الأوامر', await evaluate('document.title'));
  check('dir=rtl', (await evaluate('document.documentElement.dir')) === 'rtl');
  check('app tiles rendered', (await evaluate("document.querySelectorAll('.app-tile').length")) >= 8, String(await evaluate("document.querySelectorAll('.app-tile').length")));
  check('manifest linked', (await evaluate("!!document.querySelector('link[rel=manifest]')")) === true);
  check('apple standalone meta', (await evaluate("!!document.querySelector('meta[name=\"apple-mobile-web-app-capable\"]')")) === true);
  const swReady = await evaluate("navigator.serviceWorker.ready.then(r=>!!r.active)");
  check('service worker active', swReady === true, String(swReady));
  check('sw footer text', (await evaluate("document.getElementById('swState').textContent")).includes('أوفلاين'));

  // أوامر عبر المحلل جوه الصفحة
  const parseChecks = [
    ['افتح واتساب', 'whatsapp://'],
    ['اتصل بأنا', 'tel:+201220555994'],
    ['دور على قهوة قريبة', 'maps://?q='],
    ['شغل شورتكت اسمه مواعيد', 'shortcuts://run-shortcut?name='],
    ['افتح https://example.com', 'https://example.com'],
    ['افتح WhatsApp', 'whatsapp://'],
    ['افتح WhatsApp Business', 'whatsapp://'],
    ['Open Instagram', 'instagram://app'],
    ['open youtube', 'youtube://'],
    ['افتح Google Maps', 'maps://'],
    ['افتح Google Drive', 'googledrive://'],
    ['افتح جيميل', 'googlegmail://'],
    ['افتح ثاندر', 'thndr://'],
    ['open calendar', 'calshow://'],
    ['WhatsApp', 'whatsapp://']
  ];
  for (const [cmd, expect] of parseChecks) {
    const r = await evaluate(`JSON.stringify(__cmdbar.parse(${JSON.stringify(cmd)}))`);
    const o = JSON.parse(r);
    check('parse: ' + cmd, o.url && o.url.startsWith(expect), o.url || o.detail);
  }
  for (const [cmd, expect] of [
    ['اقرا إيميلاتي', 'shortcuts://run-shortcut?name=Mail%20Inbox'],
    ['ضيف موعد بكرة ٥ العصر', 'shortcuts://run-shortcut?name=Calendar%20Add&input=text'],
    ['احفظ ده في درايف', 'shortcuts://run-shortcut?name=Drive%20Save'],
    ['ابعت إيميل لأحمد بكرة', 'shortcuts://run-shortcut?name=Mail%20Send&input=text']
  ]) {
    const o = JSON.parse(await evaluate(`JSON.stringify(__cmdbar.parse(${JSON.stringify(cmd)}))`));
    check('service: ' + cmd, o.intent === 'service' && o.url && o.url.startsWith(expect), o.url || o.detail);
  }
  const aiNoKey = JSON.parse(await evaluate(`JSON.stringify(__cmdbar.parse('اسأل ايه أخبار الذهب'))`));
  check('ai command parsed', aiNoKey.intent === 'ai' && aiNoKey.prompt.includes('الذهب'), aiNoKey.prompt);
  check('no secret stored by default', (await evaluate("__cmdbar.state.aiKey")) === '');

  const unknown = JSON.parse(await evaluate(`JSON.stringify(__cmdbar.parse('اقلب الشاشة'))`));
  check('unknown command is not fake success', unknown.kind === 'no' && !unknown.url, unknown.label);

  // مسار الواجهة الكامل: كتابة في الصندوق + ضغط نفّذ (أمر مش معروف → مافيش تنقل)
  await evaluate(`(()=>{const i=document.getElementById('cmd');i.value='صوّر الشاشة';document.getElementById('cmdForm').dispatchEvent(new Event('submit',{cancelable:true}));return 1;})()`);
  await sleep(400);
  check('result panel visible', (await evaluate("document.getElementById('result').hidden")) === false);
  check('result badge honest', (await evaluate("document.getElementById('resultBadge').textContent")) === 'مش متاح', await evaluate("document.getElementById('resultBadge').textContent"));
  await shot('/tmp/cmdbar-result.png');
  check('history has entry', (await evaluate("document.querySelectorAll('#historyList li').length")) >= 1);

  // إعادة تحميل: التاريخ محفوظ
  await send('Page.reload'); await waitLoad(); await sleep(900);
  check('history persisted after reload', (await evaluate("document.querySelectorAll('#historyList li').length")) >= 1);

  await shot('/tmp/cmdbar-home.png');

  // إعدادات: إضافة جهة اتصال
  await evaluate(`document.getElementById('settingsBtn').click()`);
  await sleep(300);
  check('settings opens', (await evaluate("document.getElementById('settingsPanel').hidden")) === false);
  await evaluate(`(()=>{document.getElementById('contactName').value='تجربة';document.getElementById('contactPhone').value='01099998888';document.getElementById('contactForm').dispatchEvent(new Event('submit',{cancelable:true}));return 1;})()`);
  await sleep(300);
  const added = await evaluate(`__cmdbar.state.contacts.map(c=>c.name+':'+c.phone).join(',')`);
  check('contact added + phone normalized', added.includes('تجربة:+201099998888'), added);
  check('settings has service fields', (await evaluate("['scMailRead','scMailSend','scCalendarAdd','scDriveSave','aiKey','aiEndpoint','aiModel'].every(id=>!!document.getElementById(id))")) === true);
  check('api key field is password type', (await evaluate("document.getElementById('aiKey').type")) === 'password');
  await evaluate(`(()=>{document.getElementById('scMailRead').value='';document.getElementById('scMailRead').dispatchEvent(new Event('input'));return 1;})()`);
  const disabled = JSON.parse(await evaluate(`JSON.stringify(__cmdbar.parse('اقرا إيميلاتي'))`));
  check('disabled service explains itself', disabled.kind === 'warn' && /مقفول/.test(disabled.detail), disabled.detail.slice(0, 40));
  await evaluate(`(()=>{document.getElementById('scMailRead').value='Mail Inbox';document.getElementById('scMailRead').dispatchEvent(new Event('input'));return 1;})()`);
  await shot('/tmp/cmdbar-settings.png');
  await evaluate(`document.getElementById('closeSettings').click()`);

  // سؤال AI بدون مفتاح: لازم يقول الحقيقة
  await evaluate(`(()=>{const i=document.getElementById('cmd');i.value='اسأل ايه أخبار الذهب';document.getElementById('cmdForm').dispatchEvent(new Event('submit',{cancelable:true}));return 1;})()`);
  await sleep(500);
  check('ai without key asks for one', (await evaluate("document.getElementById('resultTitle').textContent")) === 'محتاج مفتاح API', await evaluate("document.getElementById('resultTitle').textContent"));

  // ---------- مفتاح Gemini ----------
  await evaluate("document.getElementById('settingsBtn').click()");
  await sleep(200);
  await evaluate("document.getElementById('presetGemini').click()");
  await sleep(200);
  check('preset: endpoint filled', (await evaluate("document.getElementById('aiEndpoint').value")) === 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', await evaluate("document.getElementById('aiEndpoint').value"));
  check('preset: model filled', (await evaluate("document.getElementById('aiModel').value")) === 'gemini-3.1-flash-lite', await evaluate("document.getElementById('aiModel').value"));
  check('preset: saved in state', (await evaluate("__cmdbar.state.aiEndpoint")).indexOf('generativelanguage.googleapis.com') > 0);
  check('preset: marked active', (await evaluate("document.getElementById('presetGemini').classList.contains('on')")) === true);
  await evaluate("document.getElementById('presetOpenai').click()");
  await sleep(150);
  check('preset: switching to OpenAI works', (await evaluate("document.getElementById('aiEndpoint').value")) === 'https://api.openai.com/v1/chat/completions');
  await evaluate("document.getElementById('presetGemini').click()");
  await evaluate("document.getElementById('presetGemini').scrollIntoView({block:'center'})");
  await sleep(300);
  await shot('/tmp/cmdbar-gemini.png');
  await evaluate("document.getElementById('closeSettings').click()");
  await sleep(150);

  // مفتاح غلط → رسالة واضحة مش إجابة وهمية
  await evaluate(`(()=>{ __cmdbar.state.aiKey='bad-key';
    window.fetch = function(){ return Promise.resolve({ ok:false, status:401,
      json:function(){ return Promise.resolve({ error:{ message:'API key not valid. Please pass a valid API key.' } }); } }); };
    return 1; })()`);
  await evaluate(`(()=>{const i=document.getElementById('cmd'); i.value='اسأل ايه أخبار الذهب'; document.getElementById('cmdForm').dispatchEvent(new Event('submit',{cancelable:true})); return 1;})()`);
  await sleep(600);
  check('wrong key: clear Arabic message', (await evaluate("document.getElementById('resultBody').textContent")).includes('المفتاح مرفوض'), await evaluate("document.getElementById('resultBody').textContent").then ? '' : '');
  check('wrong key: no fake answer', (await evaluate("document.getElementById('resultTitle').textContent")) === 'الـ API رفض الطلب', await evaluate("document.getElementById('resultTitle').textContent"));

  // حد الاستخدام
  await evaluate(`window.fetch = function(){ return Promise.resolve({ ok:false, status:429,
      json:function(){ return Promise.resolve({ error:{ message:'Quota exceeded' } }); } }); }`);
  await evaluate(`(()=>{const i=document.getElementById('cmd'); i.value='اسأل ايه أخبار الذهب'; document.getElementById('cmdForm').dispatchEvent(new Event('submit',{cancelable:true})); return 1;})()`);
  await sleep(600);
  check('quota: explains the free limit', (await evaluate("document.getElementById('resultBody').textContent")).includes('حد الاستخدام'), await evaluate("document.getElementById('resultBody').textContent"));

  // موديل أساسي بيرجع 503 → يجرب البديل لوحده
  await evaluate(`(()=>{ let n=0; window.fetch=function(){ n++;
      if(n===1) return Promise.resolve({ ok:false, status:503, json:function(){ return Promise.resolve({ error:{ message:'overloaded' } }); } });
      return Promise.resolve({ ok:true, status:200, json:function(){ return Promise.resolve({ choices:[{ message:{ content:'رد الموديل البديل' } }] }); } }); };
    return 1; })()`);
  await evaluate(`(()=>{const i=document.getElementById('cmd'); i.value='اسأل ايه أخبار الذهب'; document.getElementById('cmdForm').dispatchEvent(new Event('submit',{cancelable:true})); return 1;})()`);
  await sleep(700);
  check('fallback model answers when primary 503', (await evaluate("document.getElementById('resultBody').textContent")).includes('رد الموديل البديل'), await evaluate("document.getElementById('resultBody').textContent"));
  check('fallback model is named', (await evaluate("document.getElementById('resultBody').textContent")).includes('gemini-4-hydrogen'));

  // رد سليم
  await evaluate(`window.fetch = function(){ return Promise.resolve({ ok:true, status:200,
      json:function(){ return Promise.resolve({ choices:[{ message:{ content:'الذهب مرتفع النهاردة' } }] }); } }); }`);
  await evaluate(`(()=>{const i=document.getElementById('cmd'); i.value='اسأل ايه أخبار الذهب'; document.getElementById('cmdForm').dispatchEvent(new Event('submit',{cancelable:true})); return 1;})()`);
  await sleep(600);
  check('valid key: shows the answer', (await evaluate("document.getElementById('resultBody').textContent")) === 'الذهب مرتفع النهاردة', await evaluate("document.getElementById('resultBody').textContent"));
  await evaluate("__cmdbar.state.aiKey=''; try{localStorage.removeItem('cmdbar.v1')}catch(e){}");

  // ---------- الصوت ----------
  async function withScript(source, fn) {
    const { identifier } = await send('Page.addScriptToEvaluateOnNewDocument', { source });
    await send('Page.navigate', { url: `${BASE}/index.html` });
    await waitLoad(); await sleep(800);
    try { await fn(); } finally {
      await send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    }
  }

  const SR_STUB = `
    window.__micAsked = false;
    navigator.mediaDevices = navigator.mediaDevices || {};
    navigator.mediaDevices.getUserMedia = function(){ window.__micAsked = true;
      return Promise.resolve({ getTracks: function(){ return [{ stop: function(){} }]; } }); };
    window.__fakeSay = 'نظف الذاكرة';
    class FakeSR {
      constructor(){ this.lang=''; this.interimResults=false; this.continuous=false; }
      start(){ var self=this; setTimeout(function(){ if(self.onstart) self.onstart();
        setTimeout(function(){ var r=[{transcript: window.__fakeSay}]; r.isFinal=true;
          if(self.onresult) self.onresult({resultIndex:0, results:[r]});
          if(self.onend) self.onend(); }, 350); }, 80); }
      stop(){ if(this.onend) this.onend(); }
    }
    window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR;
  `;

  // 1) داخل الصفحة: يسمع، يكتب، وينفّذ لوحده
  await withScript(SR_STUB, async () => {
    check('voice: in-page available', (await evaluate('__cmdbar.voice.available()')) === true);
    await evaluate("document.getElementById('micBtn').click()");
    await sleep(250);
    check('voice: shows listening state', (await evaluate("document.getElementById('micBtn').classList.contains('live')")) === true);
    check('voice: no getUserMedia pre-check (keeps the tap gesture)', (await evaluate('window.__micAsked')) === false);
    await sleep(900);
    check('voice: transcript lands in the box', (await evaluate("document.getElementById('cmd').value")) === 'نظف الذاكرة', await evaluate("document.getElementById('cmd').value"));
    check('voice: runs the command with no tap', (await evaluate("document.getElementById('resultTitle').textContent")) === 'مش قادر أعمل ده', await evaluate("document.getElementById('resultTitle').textContent"));
    check('voice: listening stops after result', (await evaluate('__cmdbar.voice.listening()')) === false);
    check('voice: history logged the spoken command', (await evaluate("__cmdbar.state.history[0].cmd")) === 'نظف الذاكرة', await evaluate("__cmdbar.state.history[0].cmd"));
  });

  const btnText = `Array.from(document.querySelectorAll('.voice-fallback .vf-actions button')).map(b=>b.textContent.trim())`;

  // 2) إذن مرفوض: يتعامل من غير getUserMedia، والكارت بيقدّم «جرّب تاني» والكيبورد، والشورتكت آخر خيار
  await withScript(`
    window.__micAsked = false;
    navigator.mediaDevices = navigator.mediaDevices || {};
    navigator.mediaDevices.getUserMedia = function(){ window.__micAsked = true; return Promise.reject(new Error('x')); };
    class DenySR {
      constructor(){}
      start(){ var self=this; setTimeout(function(){ if(self.onerror) self.onerror({ error:'not-allowed' }); if(self.onend) self.onend(); }, 120); }
      stop(){ if(this.onend) this.onend(); }
    }
    window.SpeechRecognition = DenySR; window.webkitSpeechRecognition = DenySR;
  `, async () => {
    await evaluate("document.getElementById('micBtn').click()");
    await sleep(600);
    check('voice: permission denial is named', (await evaluate('__cmdbar.voice.reason()')) === 'denied', await evaluate('__cmdbar.voice.reason()'));
    check('voice: starts recognition inside the tap (no getUserMedia await)', (await evaluate('window.__micAsked')) === false);
    check('voice: fallback card appears', (await evaluate("!!document.querySelector('.voice-fallback')")) === true);
    const btns = await evaluate(btnText);
    check('voice: retry offered first', btns[0] === 'جرّب تاني', btns.join(' | '));
    check('voice: keyboard mic second', btns[1] === 'ميكروفون الكيبورد', btns.join(' | '));
    check('voice: shortcut is last, not pushed', btns[2] === 'تثبيت الشورتكت', btns.join(' | '));
    check('voice: nothing auto-launches', (await evaluate('__cmdbar.voice.route()')) !== 'shortcut', await evaluate('__cmdbar.voice.route()'));
    // جرّب تاني → يحاول تاني جوه الصفحة
    await evaluate("Array.from(document.querySelectorAll('.voice-fallback .vf-actions button')).find(b=>b.textContent.trim()==='جرّب تاني').click()");
    await sleep(400);
    check('voice: retry tries in-page again', (await evaluate('__cmdbar.voice.route()')) === 'in-page', await evaluate('__cmdbar.voice.route()'));
    await sleep(400);
    // ميكروفون الكيبورد
    await sleep(700);
    await evaluate("(Array.from(document.querySelectorAll('.voice-fallback .vf-actions button')).find(b=>b.textContent.trim()==='ميكروفون الكيبورد')||{click:function(){}}).click()");
    await sleep(250);
    check('keyboard mic: card names the route', (await evaluate("document.getElementById('resultTitle').textContent")) === 'ميكروفون الكيبورد', await evaluate("document.getElementById('resultTitle').textContent"));
    check('keyboard mic: focuses the box', (await evaluate("document.activeElement && document.activeElement.id")) === 'cmd');
    // تثبيت الشورتكت من غير رابط
    await evaluate("(Array.from(document.querySelectorAll('.voice-fallback .vf-actions button')).find(b=>b.textContent.trim()==='تثبيت الشورتكت')||{click:function(){}}).click()");
    await sleep(300);
    check('install: sheet opens with the steps', (await evaluate('__cmdbar.voice.sheetOpen()')) === true);
    check('install: no import link without a URL', (await evaluate("document.getElementById('installLinkBox').hidden")) === true);
    check('install: steps listed', (await evaluate("document.querySelectorAll('.steps li').length")) === 5, String(await evaluate("document.querySelectorAll('.steps li').length")));
    await evaluate("document.getElementById('closeShortcutSheet').click()");
  });

  // 3) مفيش دعم للتسجيل
  await withScript(`
    delete window.SpeechRecognition; delete window.webkitSpeechRecognition;
  `, async () => {
    check('voice: no-support detected', (await evaluate('__cmdbar.voice.available()')) === false);
    await evaluate("document.getElementById('micBtn').click()");
    await sleep(400);
    check('voice: no-support fallback', (await evaluate('__cmdbar.voice.reason()')) === 'nosupport', await evaluate('__cmdbar.voice.reason()'));
    const btns = await evaluate(btnText);
    check('voice: no-support leads with keyboard mic', btns[0] === 'ميكروفون الكيبورد', btns.join(' | '));
  });

  // 4) الشاشة الرئيسية: بيوجه لتاب سفاري، مش للشورتكت
  await withScript(SR_STUB, async () => {
    await evaluate("window.__opened=''; window.open=function(u){ window.__opened=u; return null; };");
    await evaluate('__cmdbar.voice.forceStandalone(true)');
    await evaluate("document.getElementById('micBtn').click()");
    await sleep(400);
    check('voice: standalone skips in-page', (await evaluate('__cmdbar.voice.reason()')) === 'standalone', await evaluate('__cmdbar.voice.reason()'));
    check('voice: standalone message names the home screen', (await evaluate("document.querySelector('.vf-body').textContent")).includes('الشاشة الرئيسية'));
    const btns = await evaluate(btnText);
    check('voice: standalone offers Safari first', btns[0] === 'افتح في سفاري', btns.join(' | '));
    await evaluate("(Array.from(document.querySelectorAll('.voice-fallback .vf-actions button')).find(b=>b.textContent.trim()==='افتح في سفاري')||{click:function(){}}).click()");
    await sleep(300);
    check('voice: Safari button opens the app URL', (await evaluate('window.__opened')) === 'https://ahmedtawfik333.github.io/command-bar/', await evaluate('window.__opened'));
    await shot('/tmp/cmdbar-voice-fallback.png');
  });

  // 5) رابط iCloud + الشورتكت مسطّب
  await withScript(SR_STUB, async () => {
    await evaluate("__cmdbar.state.shortcutUrl='https://www.icloud.com/shortcuts/abc123'; __cmdbar.voice.launchShortcut()");
    await sleep(200);
    check('install: no launch while not installed', (await evaluate('__cmdbar.voice.route()')) === 'not-installed', await evaluate('__cmdbar.voice.route()'));
    await evaluate("(Array.from(document.querySelectorAll('.voice-fallback .vf-actions button')).find(b=>b.textContent.trim()==='تثبيت الشورتكت')||{click:function(){}}).click()");
    await sleep(250);
    const href = await evaluate('__cmdbar.voice.installUrl()');
    check('install: import link built from the iCloud URL', href.indexOf('shortcuts://import-shortcut/?url=https%3A%2F%2Fwww.icloud.com%2Fshortcuts%2Fabc123') === 0, href);
    check('install: link box visible with URL', (await evaluate("document.getElementById('installLinkBox').hidden")) === false);
    check('install: link names the shortcut', href.includes('name=Dictate%20to%20Command%20Bar'), href);
    await evaluate("document.getElementById('closeShortcutSheet').click()");
    await sleep(150);
    await evaluate("__cmdbar.state.shortcutInstalled=true; __cmdbar.voice.launchShortcut()");
    await sleep(300);
    check('voice: launches once marked installed', (await evaluate('__cmdbar.voice.route()')) === 'shortcut', await evaluate('__cmdbar.voice.route()'));
  });

  // 5.5) الصوت الدقيق: تسجيل → Gemini → نص → تنفيذ
  await withScript(`
    window.__rec={started:false,stopped:false}; window.__req=null;
    navigator.mediaDevices = navigator.mediaDevices || {};
    navigator.mediaDevices.getUserMedia = function(){ return Promise.resolve({ getTracks:function(){ return [{stop:function(){}}]; } }); };
    class FakeMR {
      constructor(s,o){ this.state='inactive'; this.mimeType=(o&&o.mimeType)||'audio/mp4'; }
      static isTypeSupported(){ return true; }
      start(){ this.state='recording'; window.__rec.started=true; var self=this;
        setTimeout(function(){ if(self.ondataavailable) self.ondataavailable({ data: new Blob(['fakeaudio'],{type:'audio/mp4'}) }); }, 60); }
      stop(){ this.state='inactive'; window.__rec.stopped=true; if(this.onstop) this.onstop(); }
    }
    window.MediaRecorder = FakeMR;
    window.SpeechRecognition = function(){ throw new Error('SR should not be used'); };
    window.webkitSpeechRecognition = window.SpeechRecognition;
    window.fetch = function(url, init){ window.__req = { url: String(url), body: init && init.body };
      return Promise.resolve({ ok:true, status:200, json:function(){ return Promise.resolve({ candidates:[{ content:{ parts:[{ text:'نظف الذاكرة' }] } }] }); } }); };
  `, async () => {
    await evaluate("__cmdbar.state.aiKey='test-key-123'; __cmdbar.state.accurateVoice=true");
    await evaluate("document.getElementById('micBtn').click()");
    await sleep(300);
    check('accurate: starts recording', (await evaluate('__cmdbar.voice.recording()')) === true);
    check('accurate: recording state visible', (await evaluate("document.getElementById('micBtn').classList.contains('rec')")) === true);
    check('accurate: label says recording', (await evaluate("document.getElementById('micLabel').textContent")) === 'بسجل…', await evaluate("document.getElementById('micLabel').textContent"));
    await evaluate("document.getElementById('micBtn').click()");   // وقف
    await sleep(900);
    const req = JSON.parse(await evaluate("JSON.stringify(window.__req)"));
    check('accurate: posted to Gemini generateContent', req && req.url.indexOf(':generateContent') > 0, req ? req.url.slice(0, 90) : 'no request');
    check('accurate: key sent in the URL', req && req.url.indexOf('key=test-key-123') > 0);
    check('accurate: audio sent as inline_data', req && req.body.indexOf('"inline_data"') > 0 && req.body.indexOf('"data":"') > 0);
    check('accurate: asks for verbatim Egyptian', req && req.body.indexOf('المصرية') > 0);
    check('accurate: transcript lands in the box', (await evaluate("document.getElementById('cmd').value")) === 'نظف الذاكرة', await evaluate("document.getElementById('cmd').value"));
    check('accurate: command runs by itself', (await evaluate("document.getElementById('resultTitle').textContent")) === 'مش قادر أعمل ده', await evaluate("document.getElementById('resultTitle').textContent"));
    check('accurate: recording state cleared', (await evaluate('__cmdbar.voice.recording()')) === false);
  });

  // 5.6) من غير مفتاح: يرجع للتعرف العادي
  await withScript(SR_STUB, async () => {
    await evaluate("__cmdbar.state.aiKey=''");
    await evaluate("document.getElementById('micBtn').click()");
    await sleep(200);
    check('accurate: no key falls back to in-page', (await evaluate('__cmdbar.voice.route()')) === 'in-page', await evaluate('__cmdbar.voice.route()'));
  });

  // 5.7) خطأ من Gemini في التفريغ
  await withScript(`
    navigator.mediaDevices = navigator.mediaDevices || {};
    navigator.mediaDevices.getUserMedia = function(){ return Promise.resolve({ getTracks:function(){ return [{stop:function(){}}]; } }); };
    class FakeMR { constructor(){ this.state='inactive'; this.mimeType='audio/mp4'; } static isTypeSupported(){return true;}
      start(){ this.state='recording'; var self=this; setTimeout(function(){ if(self.ondataavailable) self.ondataavailable({data:new Blob(['x'],{type:'audio/mp4'})}); },40); }
      stop(){ if(this.onstop) this.onstop(); } }
    window.MediaRecorder = FakeMR;
    window.fetch = function(){ return Promise.resolve({ ok:false, status:429, json:function(){ return Promise.resolve({ error:{ message:'Quota exceeded' } }); } }); };
  `, async () => {
    await evaluate("__cmdbar.state.aiKey='k'; __cmdbar.state.accurateVoice=true");
    await evaluate("document.getElementById('micBtn').click()");
    await sleep(200);
    await evaluate("__cmdbar.voice.stop()");
    await sleep(800);
    check('accurate: quota error is explained', (await evaluate("document.getElementById('resultBody').textContent")).includes('حد الاستخدام'), await evaluate("document.getElementById('resultTitle').textContent"));
    await evaluate("__cmdbar.state.aiKey=''");
  });

  // 6) أمر صوتي جاي من الشورتكت بينفّذ لوحده
  await send('Page.navigate', { url: `${BASE}/index.html?cmd=${encodeURIComponent('صوّر الشاشة')}` });
  await waitLoad(); await sleep(1200);
  check('voice intake fills the box', (await evaluate("document.getElementById('cmd').value")) === 'صوّر الشاشة', await evaluate("document.getElementById('cmd').value"));
  check('voice intake runs by itself', (await evaluate("document.getElementById('resultTitle').textContent")) === 'مش قادر أعمل ده', await evaluate("document.getElementById('resultTitle').textContent"));
  check('voice intake cleans the URL', (await evaluate('location.search')) === '', await evaluate('location.search'));

  // أوفلاين: SW يخدم الصفحة من الكاش
  await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
  await send('Page.navigate', { url: `${BASE}/index.html` });
  await sleep(2500);
  const offlineTitle = await evaluate('document.title');
  const offlineChips = await evaluate("document.querySelectorAll('.app-tile').length");
  check('offline: page loads from cache', offlineTitle === 'شريط الأوامر' && offlineChips >= 8, `title=${offlineTitle} tiles=${offlineChips}`);
  await shot('/tmp/cmdbar-offline.png');
  await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

  check('no console errors', errors.length === 0, errors.join(' | ').slice(0, 400));
} catch (e) {
  check('test run completed', false, e.message);
} finally {
  const failed = results.filter(r => !r.ok).length;
  log(`\n${results.length - failed} passed, ${failed} failed`);
  try { ws && ws.close(); } catch (e) {}
  chrome.kill('SIGKILL'); server.kill('SIGKILL');
  process.exit(failed ? 1 : 0);
}
