/* ---------- YOUR PHOTOS ----------
   src:   file name. The large copy lives in assets/photos/, a lighter one with the same name in assets/photos/small/
   alt:   what the photo shows, for people who cannot see it
   focus: the part that must stay visible when the collage crops it, [x, y] from 0 to 1
   note:  one line, in your own words, about that moment. It appears in handwriting when the photo is opened. */
const PHOTOS = [
  { src: 'KAV_8701.jpg', focus: [.55, .5], note: '', alt: 'A woman in a white dress sits on dark stairs, her face lifted into a shaft of light' },
  { src: 'DRM_9942.jpg', focus: [.3, .7], note: '', alt: 'A couple holding hands beside an old mansion, the sun between them' },
  { src: 'KAV_8691.jpg', focus: [.5, .62], note: '', alt: 'A woman in white lies on a wooden staircase, seen from above' },
  { src: 'KAV_8651.jpg', focus: [.6, .5], note: '', alt: 'She waits on the balcony while he stands in the light at the foot of the stairs' },
  { src: 'DRM_9910_1.jpg', focus: [.5, .6], note: '', alt: 'A figure in white climbs a dark staircase between two tiled floors' },
  { src: 'DRM_1830.jpg', focus: [.5, .55], note: '', alt: 'A couple kiss, framed by an arched window' },
  { src: 'CE4_5631.jpg', focus: [.6, .3], note: '', alt: 'A couple in white among ferns, in front of grey shutters' },
  { src: 'CE4_2490.jpg', focus: [.3, .6], note: '', alt: 'A bride with flowers, her long veil lifted by the wind' },
  { src: 'DRM_1962.jpg', focus: [.6, .55], note: '', alt: 'A bride with flowers under patterned lamps that throw light across a blue wall' },
  { src: 'KAV_8732.jpg', focus: [.27, .5], note: '', alt: 'A woman stands between tall bars of light' }
];
// Collage slots [x, y, w, h] in grid units, in the same order as the photos
const WIDE = { cols: 12, rows: 4, at: [[0,0,2.9,4],[2.9,0,3.1,1.7],[2.9,1.7,1.55,2.3],[4.45,1.7,1.55,2.3],[6,0,3,1.25],[6,1.25,3,1.5],[6,2.75,3,1.25],[9,0,3,1.7],[9,1.7,1.65,2.3],[10.65,1.7,1.35,2.3]] };
const TALL = { cols: 6, rows: 8.5, at: [[0,0,3.2,4],[3.2,0,2.8,1.6],[3.2,1.6,1.4,2.4],[4.6,1.6,1.4,2.4],[0,4,3,1.6],[3,4,3,1.6],[2,5.6,2.6,1.45],[2,7.05,2.6,1.45],[0,5.6,2,2.9],[4.6,5.6,1.4,2.9]] };
// Scene timing, as fractions of the pinned scroll
const T = {
  pull: [.008, .275], dive: [.17, .33], capture: .6,
  grow: [.715, .92], settle: [.82, .925], alive: [.9, .97]
};
// How much scrolling each stretch takes: [scene position, scroll spent so far]. The trip through the lens is the quick part.
const PACE = [[0, 0], [.2, .2], [.33, .25], [.46, .36], [1, .9]], LONG = PACE.at(-1)[1];
const along = (v, a, b) => { let i = 1; while (i < PACE.length - 1 && v > PACE[i][a]) i++; const u = PACE[i - 1], w = PACE[i]; return u[b] + (v - u[a]) * (w[b] - u[b]) / (w[a] - u[a]); };
const toScene = q => along(q * LONG, 1, 0), toScroll = p => along(p, 0, 1) / LONG;
const $ = s => document.querySelector(s), TAU = Math.PI * 2;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const seg = (p, [a, b]) => clamp((p - a) / (b - a));
const mix = (a, b, t) => a + (b - a) * t;
const inOut = t => t * t * t * (t * (6 * t - 15) + 10);
const outCubic = t => 1 - (1 - t) ** 3;
const rand = i => { const x = Math.sin(i * 127.1 + 3.7) * 43758.5; return x - Math.floor(x); };

const track = $('#track'), stage = $('#stage'), chipsEl = $('#chips'), inside = $('#inside'), flashEl = $('#flash'), dustEl = $('#dust'), intro = $('#intro');
const GLASS = 42, LENS_AT = { x: 306, y: 470 }; // radius and place of the lens glass inside portrait.jpg
if (Dust) stage.classList.add('gl');

/* build photos */
const media = (i, w, h, large) => {
  const p = PHOTOS[i];
  if (!p.src) return placeholder(i, w, h);
  const im = new Image(); im.decoding = 'async'; im.src = 'assets/photos/' + (large ? '' : 'small/') + p.src; im.alt = p.alt || `Photo ${i + 1}`;
  if (p.focus) im.style.objectPosition = p.focus.map(v => v * 100 + '%').join(' '); return im;
};
const chips = PHOTOS.slice(0, 10).map((p, i) => {
  const el = document.createElement('button'), s = WIDE.at[i], ar = (s[2] * 110) / (s[3] * 140);
  el.className = 'chip'; el.tabIndex = -1; el.setAttribute('aria-label', 'Open photo: ' + (p.alt || i + 1)); const [fx, fy] = p.focus || [.5, .5];
  const print = media(i, ar > 1 ? 900 : Math.round(900 * ar), ar > 1 ? Math.round(900 / ar) : 900); const pix = document.createElement('canvas'); pix.className = 'pix'; el.append(print, pix);
  el.onclick = () => show(i); chipsEl.append(el); return { el, print, pix, fx, fy, level: -1 };
});
const strip = $('.strip');
[6, 1, 4, 7, 0, 8, 3, 5].forEach(i => { const d = document.createElement('div'); d.append(media(i, 500, 500)); strip.append(d); });

/* layout */
let W, H, S0, lens0, tall;
function layout() {
  W = stage.clientWidth; H = stage.clientHeight; tall = W / H < .85;
  const pad = clamp(W * .04, 16, 56);
  // the figure stands on the right; on phones he stands above the words
  S0 = tall ? Math.max(W * 1.12, H * .52) / 736 : H * 1.2 / 1104;
  lens0 = tall ? { x: W * .43, y: Math.max(H * .3, 190) } : { x: W - (736 - LENS_AT.x) * S0 + W * .01, y: H * .5 };
  Dust?.layout(W, H, intro);

  const G = tall ? TALL : WIDE, gx = tall ? 6 : 10, top = H * (tall ? .3 : .34), gw = W - pad * 2, gh = H - top - pad;
  chips.forEach((c, i) => {
    const [a, b, w, h] = G.at[i], cw = gw / G.cols, ch = gh / G.rows;
    c.w = w * cw - gx; c.h = h * ch - gx; c.x = pad + (a + w / 2) * cw; c.y = top + (b + h / 2) * ch;
    c.el.style.width = c.w + 'px'; c.el.style.height = c.h + 'px';
    // each photo starts as the sensor cell that sits where the photo will end up
    const cell = c.cell = .03375 * H / 2 / (Math.tan((tall ? 70 : 55) * Math.PI / 360) * 2.3), snap = (v, m) => m + (Math.floor((v - m) / cell) + .5) * cell;
    c.sx = snap(c.x, W / 2); c.sy = snap(H / 2 + (c.y - H / 2) * (tall ? .75 : 1), H / 2);
  });
  chips.forEach(c => c.level = -1);
}

/* the light: follows the mouse, wanders by itself when left alone or on touch */
const lamp = { x: 0, y: 0, mx: 0, my: 0, seen: -1e9, on: 0 };
addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { lamp.mx = e.clientX; lamp.my = e.clientY; lamp.seen = performance.now(); } });

/* the lens can be turned by hand, like a zoom ring: one way the camera comes to us, and turning on
   takes us in through the glass, the same road that scrolling takes. The other way brings everything back. */
const ringEl = $('#turn'), zoom = { a: 0, v: 0, act: 0, hold: null, used: false, notch: 0, next: 3500, from: 0, last: 0, near: 0, q: 0, left: -1e9 }, IN = -1.5, OUT = 3.4;
const ROAD = .052, ENTER = .265, LAND = .36, finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches; // scene travelled per radian; where the lens takes over; where it sets us down
if (!Dust) ringEl.remove();
const travel = (p, glide) => { const y = (track.offsetHeight - H) * toScroll(p); lenis ? lenis.scrollTo(y, glide ? { duration: 2.4, force: true } : { immediate: true, force: true }) : scrollTo({ top: y, behavior: 'instant' }); };
const twist = d => {
  const p = target(); if (Math.abs(zoom.q - p) > .002) zoom.q = p; // scrolling may have moved us in the meantime
  if (zoom.q > 0 || (d > 0 && zoom.a >= OUT)) {
    zoom.q = Math.max(0, zoom.q + d * ROAD); if (zoom.q < ENTER) return travel(zoom.q);
    zoom.v = 0; zoom.q = 0; drop(); travel(LAND, true); return; // far enough: the lens draws us in
  }
  zoom.a = Math.min(OUT, zoom.a + (d < 0 && zoom.a < IN ? d / (1 + (IN - zoom.a) * 9) : d));
};
const drop = () => { zoom.hold = null; zoom.left = performance.now(); ringEl.classList.remove('held'); };
ringEl.addEventListener('pointerdown', e => {
  if (e.button) return; e.preventDefault(); ringEl.blur(); ringEl.setPointerCapture(e.pointerId); const b = ringEl.getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height / 2;
  // the lens may move and grow under the hand, so the turn is measured round the point where it was taken hold of
  zoom.hold = { id: e.pointerId, cx, cy, dead: b.width * .07, at: Math.atan2(e.clientY - cy, e.clientX - cx), moved: 0, touch: e.pointerType !== 'mouse' }; zoom.v = 0; zoom.used = true; zoom.from = 0; ringEl.classList.add('held');
});
ringEl.addEventListener('pointermove', e => {
  const h = zoom.hold; if (!h || h.id !== e.pointerId) return; const x = e.clientX - h.cx, y = e.clientY - h.cy, n = Math.atan2(y, x); let d = n - h.at; h.at = n; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU;
  if (Math.hypot(x, y) < h.dead) return; // too near the middle to mean anything
  h.moved += Math.abs(d); zoom.v = clamp(mix(zoom.v, d, .5), -.13, .13); twist(d);
});
const letGo = e => { const h = zoom.hold; if (!h || h.id !== e.pointerId) return; drop(); if (h.moved < .03) zoom.v = target() > 0 || zoom.a < OUT * .5 ? .22 : -.22; }; // a plain tap gives it a push
ringEl.addEventListener('pointerup', letGo); ringEl.addEventListener('pointercancel', letGo);
ringEl.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (!d) return; e.preventDefault(); zoom.used = true; zoom.left = performance.now(); if (d > 0 || zoom.a > IN || target() > 0) twist(d * .25); });
function tick() {
  navigator.vibrate?.(4); if (!audio) return; const t = audio.currentTime, b = audio.createBuffer(1, audio.sampleRate * .014, audio.sampleRate), x = b.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / x.length) ** 4;
  const s = audio.createBufferSource(), q = audio.createBiquadFilter(), g = audio.createGain(); s.buffer = b; q.type = 'bandpass'; q.frequency.value = 3100; g.gain.value = .22; s.connect(q).connect(g).connect(audio.destination); s.start(t);
}
function turnLens(p, x, y, s, now) {
  const dt = Math.min(3, (now - zoom.last) / 16.7), start = p < T.pull[0]; zoom.last = now;
  if (zoom.hold?.touch) { lamp.mx = x + 40 * s; lamp.my = y; lamp.seen = now; } // on a phone the light comes to the lens while it is turned
  if (!zoom.hold) {
    if (Math.abs(zoom.v) > .0004) { const v = zoom.v; zoom.v *= .93 ** dt; twist(v * dt); }
    if (zoom.a < IN) zoom.a += (IN - zoom.a) * .2;
  }
  let a = zoom.a; // until someone tries it, the ring gives a small twist now and then
  if (!zoom.used && !calm && p === 0) { if (!zoom.from && now > zoom.next) zoom.from = now; if (zoom.from) { const u = (now - zoom.from) / 1900; if (u >= 1) { zoom.from = 0; zoom.next = now + 7000; } else a = .34 * Math.sin(Math.PI * u) ** 2; } }
  const turn = a + p / ROAD; // the ring goes round with the journey too, whether we turn or scroll
  const want = p > .2 ? 0 : zoom.hold || (start && (Math.abs(a) > .01 || ringEl.matches(':hover,:focus-visible'))) ? 1 : 0; zoom.act += (want - zoom.act) * .1; if (zoom.act < .002) zoom.act = 0;
  const n = Math.floor(turn / .2); if (n !== zoom.notch) { zoom.notch = n; if (zoom.hold || Math.abs(zoom.v) > .002) tick(); }
  const ext = clamp(a > 0 ? a / OUT : a / -IN, -1.06, 1);
  zoom.near += (ext * (tall && ext > 0 ? .7 : 1) - zoom.near) * (calm ? 1 : 1 - .86 ** dt); if (Math.abs(zoom.near) < .0006 && !a) zoom.near = 0; // a camera has weight: it follows the ring a moment later
  const near = zoom.near * (1 - inOut(seg(p, [T.dive[0], .3]))), k = near > 0 ? 1 + .96 * near : 1 + .16 * near, d = 2 * 76 * s * k; // the dive takes over from the approach
  const free = zoom.hold || start || (p < ENTER && (finePointer || now - zoom.left < 4000)); // on touch, the grown lens must not get in the way of scrolling
  ringEl.style.visibility = free ? 'visible' : 'hidden'; ringEl.style.width = ringEl.style.height = d + 'px'; ringEl.style.transform = `translate(${x - d / 2}px,${y - d / 2}px)`;
  const pc = Math.round(ext * 100); if (ringEl.pc !== pc) { ringEl.pc = pc; ringEl.setAttribute('aria-valuenow', pc); }
  return { turn, ext: near, act: zoom.act, k };
}

const glowEl = $('#glow'), glow = { x: 0, y: 0, on: false }; // the same light, later, over the finished photos

/* a photo arrives as one pixel and gains resolution */
const LEVELS = [1, 2, 4, 7, 12, 22, 44];
function pixelate(c, q) {
  const n = q >= 1 ? LEVELS.length : Math.floor(q * LEVELS.length); if (n === c.level) return; c.level = n;
  c.pix.style.visibility = n === LEVELS.length ? 'hidden' : 'inherit'; if (n === LEVELS.length) return;
  const src = c.print, sw = src.naturalWidth || src.width, sh = src.naturalHeight || src.height; if (!sw) { c.level = -1; return; }
  const land = c.w > c.h, cols = land ? Math.round(LEVELS[n] * c.w / c.h) : LEVELS[n], rows = land ? LEVELS[n] : Math.round(LEVELS[n] * c.h / c.w);
  const k = Math.min(sw / c.w, sh / c.h), cw = c.w * k, ch = c.h * k; // same crop as object-fit: cover
  c.pix.width = cols; c.pix.height = rows; const g = c.pix.getContext('2d'); g.imageSmoothingQuality = 'high';
  g.drawImage(src, (sw - cw) * c.fx, (sh - ch) * c.fy, cw, ch, 0, 0, cols, rows);
}

/* the shutter runs on its own clock: scrolling presses the button, the camera does the rest */
const shot = { snap: null, at: -1e9, last: 0 };
let audio = null;
function click() {
  if (!audio) return; const t = audio.currentTime;
  [[0, .035, 1900, .5], [.012, .06, 420, .9], [.085, .03, 2600, .45], [.1, .07, 300, .6]].forEach(([d, len, f, v]) => {
    const b = audio.createBuffer(1, audio.sampleRate * len, audio.sampleRate), x = b.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / x.length) ** 3;
    const s = audio.createBufferSource(), q = audio.createBiquadFilter(), g = audio.createGain(); s.buffer = b; q.type = 'bandpass'; q.frequency.value = f; q.Q.value = .8; g.gain.value = v; s.connect(q).connect(g).connect(audio.destination); s.start(t + d);
  });
}
const soundBtn = $('#sound');
soundBtn.onclick = () => {
  if (audio) { audio.close(); audio = null; } else { audio = new AudioContext(); click(); }
  soundBtn.textContent = audio ? 'Sound on' : 'Sound off'; soundBtn.setAttribute('aria-pressed', !!audio);
};

const rim = $('#rim'), stop = $('#stop'), again = $('#again');
function render(p, now) {

  const t = calm ? 0 : now / 1000, F = window.Inside ? Math.tan(Inside.fov(tall) * Math.PI / 360) : .52;
  // the lens glides to the centre, then grows until we are inside it
  const go = inOut(seg(p, [.03, .21])), dv = seg(p, T.dive), lx = mix(lens0.x, W / 2, go), ly = mix(lens0.y, H / 2, go);
  const s0 = S0 * 1.18, s1 = Math.max(s0 * 1.5, Math.hypot(W, H) / 2 * 1.08 / GLASS), s = S0 * mix(1, 1.18, go) * Math.pow(s1 / s0, dv * dv * (1.6 - .6 * dv));
  const within = p >= T.dive[1], pull = seg(p, T.pull), ring = Dust && !within ? turnLens(p, lx, ly, s, now) : null, R = GLASS * s * (ring ? ring.k : 1);
  if (within) { zoom.a = zoom.near = zoom.v = 0; ringEl.style.visibility = 'hidden'; if (zoom.hold) drop(); }
  dustEl.style.visibility = within ? 'hidden' : 'visible'; intro.style.visibility = pull > .02 ? 'hidden' : 'visible';

  // light: held by the visitor, then drawn into the lens
  if (!within) {
    const drag = inOut(seg(p, [.03, .22])), idle = calm || now - lamp.seen > 2600, follow = idle ? .03 : .11;
    const wx = idle ? lx + S0 * (70 + (calm ? 0 : Math.sin(t * .42 + .6) * 130)) : lamp.mx, wy = idle ? ly + S0 * (calm ? 0 : Math.sin(t * .63 + 4.4) * 150) : lamp.my;
    if (!lamp.on) { lamp.x = wx; lamp.y = wy; }
    lamp.x += (wx - lamp.x) * follow; lamp.y += (wy - lamp.y) * follow; lamp.on = calm ? 1 : Math.min(1, lamp.on + .012);
    const lr = (tall ? H * .3 : H * .46) * (calm ? 1.3 : 1 + .025 * Math.sin(t * 1.7)) * mix(1, .8, drag);
    Dust?.draw({ ...ring, x: lx, y: ly, x0: lens0.x, y0: lens0.y, s, pull, lx: mix(lamp.x, lx, drag), ly: mix(lamp.y, ly, drag), lr, on: outCubic(lamp.on), t, still: calm, hole: window.Inside ? inOut(seg(p, [T.dive[0], T.dive[0] + .06])) : 0 });
  }

  // engraved on the front ring of the lens, the way real lenses carry their name
  const cut = clamp((p - .212) / .025) * (1 - clamp((p - .305) / .02)); rim.style.visibility = cut > 0 ? 'visible' : 'hidden';
  if (cut > 0) { rim.style.opacity = cut; rim.setAttribute('transform', `translate(${lx} ${ly}) scale(${s * (ring ? ring.k : 1)}) rotate(${mix(-38, 6, outCubic(seg(p, [.212, .3])))})`); }

  // shutter
  const pressed = p >= T.capture;
  if (shot.snap === null) { shot.snap = +pressed; shot.want = pressed; }
  if (pressed !== shot.want) { shot.want = pressed; if (pressed) { shot.at = now; click(); } }
  shot.snap = clamp(shot.snap + (pressed ? 1 : -1) * Math.min(50, now - shot.last) / 190); shot.last = now;
  const since = (now - shot.at - 90) / 1000, flash = pressed && since > 0 ? Math.max(0, 1 - since / .95) ** 2.2 : 0;
  flashEl.style.opacity = flash * (calm ? .15 : .93);

  // the words are simply there, all at once: dark on the flash, light once it fades
  const held = pressed ? 1 - seg(p, [.638, .652]) : 0; stop.style.visibility = held > 0 && since > 0 ? 'visible' : 'hidden'; stop.style.opacity = held; stop.classList.toggle('dark', flash > .16);
  again.classList.toggle('on', p > .935);

  // 3D interior, seen first as a disc inside the photographed lens
  const show3d = window.Inside && p > T.dive[0] - .01; inside.style.visibility = show3d ? 'visible' : 'hidden';
  if (show3d) {
    inside.style.clipPath = within ? 'none' : `circle(${R * .985}px at ${lx}px ${ly}px)`;
    inside.style.opacity = inOut(seg(p, [T.dive[0], T.dive[0] + .06])) * mix(1, .62, seg(p, T.settle));
    Inside.update({ p, t, w: W, h: H, tall, dist: H / 2 / (F * R), dEnd: H / 2 / (F * GLASS * s1), T, snap: shot.snap, flash });
  }

  // sensor cells grow, in place and without turning, until they are the collage
  const b = seg(p, T.grow);
  chips.forEach((c, i) => {
    const wait = rand(i + 80) * .24, u = clamp((b - wait) / .76), e = u * u * (3 - 2 * u);
    const size = full => mix(c.cell * (full / c.cell) ** e, mix(c.cell, full, e), .5); // steady growth, not a sudden jump at the end
    const x = mix(c.sx, c.x, e), y = mix(c.sy, c.y, e);
    c.el.style.visibility = b > wait ? 'visible' : 'hidden'; c.el.style.opacity = clamp(u * 9);
    c.el.style.transform = `translate(${x - c.w / 2}px,${y - c.h / 2}px) scale(${size(c.w) / c.w},${size(c.h) / c.h})`;
    pixelate(c, clamp(u / .9));
  });
  // once they have arrived the photos stay alive: each one breathes slowly, and one light keeps passing over them all
  const alive = inOut(seg(p, T.alive)); glowEl.style.visibility = alive > 0 ? 'visible' : 'hidden';
  if (alive > 0 && !calm) {
    const idle = now - lamp.seen > 2600, wx = idle ? W * (.5 + .4 * Math.sin(t * .36 - 1.2)) : lamp.mx, wy = idle ? H * ((tall ? .64 : .66) + (tall ? .28 : .16) * Math.sin(t * .53)) : lamp.my;
    if (!glow.on) { glow.x = wx; glow.y = wy; } glow.on = true;
    glow.x += (wx - glow.x) * (idle ? .02 : .08); glow.y += (wy - glow.y) * (idle ? .02 : .08);
    glowEl.style.opacity = alive; glowEl.style.transform = `translate(${glow.x - W * 1.5}px,${glow.y - H * 1.5}px)`;
    chips.forEach((c, i) => {
      const k = 1 + alive * (.105 + .05 * Math.sin(t * .48 + i * 2.1)), dx = clamp((c.x - glow.x) / W, -1, 1) * 2.6, dy = clamp((c.y - glow.y) / H, -1, 1) * 2.6;
      const near = clamp(1.15 - Math.hypot(c.x - glow.x, c.y - glow.y) / (Math.max(W, H) * .3), 0, 1); // the light lifts what it touches
      c.print.style.filter = `brightness(${(1 + alive * .16 * near * near * (3 - 2 * near)).toFixed(3)})`;
      c.print.style.transform = `translate(${dx * alive}%,${dy * alive}%) scale(${k})`;
    });
  } else { glow.on = false; if (calm) glowEl.style.visibility = 'hidden'; }
  const live = b >= .98;
  if (chipsEl.classList.contains('live') !== live) { chipsEl.classList.toggle('live', live); chips.forEach(c => c.el.tabIndex = live ? 0 : -1); }
}

/* sections after the scene */
const st = $('.statement'); st.innerHTML = st.innerHTML.trim().split(' ').map(w => `<span>${w}</span>`).join(' ');
const words = [...st.children], big = $('.o'), insta = $('#instagram');
function rest() {
  const a = st.getBoundingClientRect(), t = clamp((H * .85 - a.top) / (a.height + H * .4));
  words.forEach((w, i) => w.style.opacity = calm ? 1 : mix(.18, 1, clamp(t * (words.length + 5) - i, 0, 5) / 5));
  const b = insta.getBoundingClientRect(), q = clamp((H - b.top) / (H + b.height));
  strip.style.transform = `translateX(${-q * Math.max(0, strip.scrollWidth - W)}px)`;
  if (!calm) big.style.transform = `rotate(${scrollY * .15}deg)`;
}

/* film grain */
{
  const g = document.createElement('canvas'); g.width = g.height = 256; const x = g.getContext('2d'), d = x.createImageData(256, 256);
  for (let k = 0; k < d.data.length; k += 4) { const n = Math.random(); d.data[k] = d.data[k + 1] = d.data[k + 2] = n > .5 ? 255 : 0; d.data[k + 3] = Math.abs(n - .5) * 2 * 255; }
  x.putImageData(d, 0, 0); $('#grain').style.backgroundImage = `url(${g.toDataURL()})`; $('#grain').style.backgroundSize = '192px';
}

/* loop */
const lenis = window.Lenis && !calm ? new Lenis({ lerp: .085 }) : null;
const target = () => toScene(clamp(-track.getBoundingClientRect().top / (track.offsetHeight - H)));
let cur = 0, drawn = -1;
function frame(t) {
  lenis?.raf(t); const to = target();
  cur = calm ? to : cur + (to - cur) * (lenis ? .22 : .1); if (Math.abs(to - cur) < .00005) cur = to;
  if (cur !== drawn || track.getBoundingClientRect().bottom > 0) { render(cur, t); drawn = cur; }
  homeBtn.classList.toggle('on', cur > .2); veil.classList.toggle('on', st.getBoundingClientRect().top < 260); soundBtn.classList.toggle('gone', cur > .67); rest(); requestAnimationFrame(frame);
}
// the logo goes straight home: a short blink, not the whole journey backwards
const homeBtn = $('#home'), veil = $('#veil'), page = $('main');
homeBtn.onclick = async () => {
  const fade = (a, b, ms) => page.animate({ opacity: [a, b] }, { duration: calm ? 1 : ms, easing: 'ease', fill: 'forwards' });
  await fade(1, 0, 280).finished;
  lenis ? lenis.scrollTo(0, { immediate: true, force: true }) : scrollTo({ top: 0, behavior: 'instant' }); cur = 0; zoom.a = zoom.near = zoom.v = 0;
  const back = fade(0, 1, 700); await back.finished; page.getAnimations().forEach(a => a.cancel());
};
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]'); if (!a) return; e.preventDefault();
  const y = a.textContent === 'Work' ? (track.offsetHeight - H) * toScroll(.985) : a.hash === '#track' ? 0 : $(a.hash).getBoundingClientRect().top + scrollY;
  lenis ? lenis.scrollTo(y, { duration: 2.6 }) : scrollTo({ top: y, behavior: calm ? 'auto' : 'smooth' });
});

/* viewer */
const view = $('#view'); let at = 0;
function show(i) {
  at = (i + chips.length) % chips.length; const s = WIDE.at[at], ar = (s[2] * 110) / (s[3] * 140);
  $('#view figure').replaceChildren(media(at, ar > 1 ? 1400 : Math.round(1100 * ar), ar > 1 ? Math.round(1400 / ar) : 1100, true));
  $('#cap').textContent = PHOTOS[at].note;
  if (!view.open) { view.showModal(); lenis?.stop(); }
}
view.addEventListener('click', e => { const d = e.target.dataset.d; if (d === '0' || e.target.tagName === 'FIGURE') view.close(); else if (d) show(at + +d); });
view.addEventListener('keydown', e => { if (e.key === 'ArrowRight') show(at + 1); if (e.key === 'ArrowLeft') show(at - 1); });
view.addEventListener('close', () => lenis?.start());

const relayout = () => { layout(); drawn = -1; };
let wait; addEventListener('resize', () => { clearTimeout(wait); wait = setTimeout(relayout, 90); });
layout(); cur = target(); requestAnimationFrame(frame);
document.fonts.ready.then(relayout);
