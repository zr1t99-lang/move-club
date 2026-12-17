// cam.html: the phone stands in front of the player, reads the body with the camera and sends only the body points to the TV (link.js).
import { Phone, pack } from './link.js';

const $ = (s) => document.querySelector(s), B = document.body, v = $('#v'), cv = $('#sk'), x = cv.getContext('2d');
const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];
const say = (b, s = '', cls = '') => { $('#st').textContent = b; $('#sub').textContent = s; $('#top').className = cls; };
let code = (new URLSearchParams(location.search).get('r') || '').replace(/\D/g, ''), link = null, lm = null, n = 1, seq = 0, seen = false, state = 'call', wl = null;
if (code.length !== 6) { code = ''; $('#ask').hidden = false; }
$('#code').addEventListener('input', (e) => { const d = e.target.value.replace(/\D/g, '').slice(0, 6); e.target.value = d.length > 3 ? d.slice(0, 3) + ' ' + d.slice(3) : d; });

$('#go').addEventListener('click', async () => {
  const c = code || $('#code').value.replace(/\D/g, ''); if (c.length !== 6) { $('#err').textContent = 'اكتب الرقم اللي على التلفزيون، ستة أرقام'; return; }
  code = c; $('#go').disabled = true; $('#err').textContent = 'لحظة…'; awake();
  try { await camera(); } catch (e) { $('#go').disabled = false; $('#err').textContent = e.name === 'NotAllowedError' ? 'الكاميرا مقفولة. اسمح للمتصفح يستخدم الكاميرا من الإعدادات وجرب مرة ثانية.' : 'ما اشتغلت الكاميرا. سكّر الصفحة وافتحها مرة ثانية.'; return; }
  B.classList.add('run'); $('#start').hidden = true; $('#keys').hidden = false; $('#tip').hidden = false; setTimeout(() => { $('#tip').hidden = true; }, 9000); say('يدوّر على التلفزيون…');
  link = new Phone(code, { state: onState, data: onData }); link.start().catch(() => say('ما قدرت أوصل للنت', 'تأكد إن التليفون متصل بالواي فاي', 'bad'));
});

async function camera() {
  const ms = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } }, audio: false });
  v.srcObject = ms; await v.play(); const V = await import(MP + '/vision_bundle.mjs'), fs = await V.FilesetResolver.forVisionTasks(MP + '/wasm');
  const o = (d) => ({ baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task', delegate: d }, runningMode: 'VIDEO', numPoses: n, minPoseDetectionConfidence: 0.6, minPosePresenceConfidence: 0.6, minTrackingConfidence: 0.6 });
  try { lm = await V.PoseLandmarker.createFromOptions(fs, o('GPU')); } catch { lm = await V.PoseLandmarker.createFromOptions(fs, o('CPU')); } loop();
}

// every camera picture once, at most 30 a second
let ts = 0, last = 0, busy = false, pend = false, tmo = 0;
const next = () => { if (pend) return; pend = true; const go = () => { if (!pend) return; pend = false; clearTimeout(tmo); loop(); }; v.requestVideoFrameCallback?.(go); tmo = setTimeout(go, 40); }; // the next picture, or a timer where the browser does not report pictures
function loop() {
  const now = performance.now(); if (now - last < 30 || v.readyState < 2 || busy) return next();
  const dt = last ? Math.min(0.2, Math.max(0.008, (now - last) / 1000)) : 0.033; last = now; ts = Math.max(ts + 1, now); let r = null; try { r = lm.detectForVideo(v, ts); } catch { return next(); }
  const L = r.landmarks || [], W = r.worldLandmarks || []; if (link?.linked) link.send(pack(seq++, dt, v.videoWidth / v.videoHeight || 4 / 3, L, W)); draw(L);
  const s = L.some((p) => (p[11].visibility ?? 1) > 0.5 && (p[12].visibility ?? 1) > 0.5); if (s !== seen) { seen = s; if (state === 'on') onState('on'); } next();
}
async function players(k) { if (!lm || k === n || busy) return; busy = true; n = k; try { await lm.setOptions({ numPoses: n }); } catch { /* keeps the old number */ } busy = false; }

function draw(L) {
  const W = cv.width = innerWidth * Math.min(2, devicePixelRatio), H = cv.height = innerHeight * Math.min(2, devicePixelRatio), vw = v.videoWidth || 4, vh = v.videoHeight || 3, k = Math.max(W / vw, H / vh), ox = (W - vw * k) / 2, oy = (H - vh * k) / 2, P = (p) => [ox + p.x * vw * k, oy + p.y * vh * k];
  x.lineCap = 'round'; x.lineWidth = 7 * Math.min(2, devicePixelRatio); L.forEach((p, i) => { x.strokeStyle = i ? '#19c7c0' : '#ff7a1a'; x.beginPath(); for (const [a, b] of BONES) { if ((p[a].visibility ?? 1) < 0.5 || (p[b].visibility ?? 1) < 0.5) continue; const A = P(p[a]), Bq = P(p[b]); x.moveTo(A[0], A[1]); x.lineTo(Bq[0], Bq[1]); } x.stroke(); const h = P(p[0]); x.fillStyle = x.strokeStyle; x.beginPath(); x.arc(h[0], h[1], 14 * Math.min(2, devicePixelRatio), 0, 7); x.fill(); });
}

function onState(s) {
  state = s;
  if (s === 'on') say('متصل بالتلفزيون', seen ? 'أشوفك، العب على التلفزيون' : 'ما أشوفك، وقف قدام التليفون', 'on');
  else if (s === 'call') say('يدوّر على التلفزيون…');
  else if (s === 'notv') say('ما لقيت التلفزيون', 'تأكد إن شاشة الكود مفتوحة على التلفزيون، وإن الرقم صح', 'bad');
  else if (s === 'lost') say('انقطع، يرجع يتصل…', '', 'bad');
  else if (s === 'net') say('ما قدرت أوصل للنت', 'تأكد إن التليفون متصل بالواي فاي', 'bad');
}
function onData(m) {
  if (m?.k === 'n') players(Math.max(1, Math.min(2, m.n | 0)));
  else if (m?.k === 'bye') { link.stop = true; link.peer?.destroy(); for (const t of v.srcObject?.getTracks() || []) t.stop(); B.classList.remove('run'); $('#start').hidden = false; $('#keys').hidden = true; $('#go').disabled = false; $('#err').textContent = 'التلفزيون فصل التليفون. اضغط ابدأ عشان ترجع.'; }
}

// buttons for the menus, for when the player is still holding the phone
$('#keys').addEventListener('pointerdown', (e) => { const b = e.target.closest('button'); if (!b || !link?.linked) return; e.preventDefault(); link.send({ k: 'key', c: b.dataset.k }); navigator.vibrate?.(12); });

// the screen must stay on while the phone stands there
function awake() { if (!navigator.wakeLock || wl || document.hidden) return; wl = 1; navigator.wakeLock.request('screen').then((w) => { wl = w; w.addEventListener('release', () => { wl = null; }); }).catch(() => { wl = null; }); }
document.addEventListener('visibilitychange', () => { if (!document.hidden && B.classList.contains('run')) awake(); });
window.PH = { get link() { return link; }, get seq() { return seq; }, get n() { return n; } };
