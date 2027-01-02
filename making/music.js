// The joins between sections are instruments. They follow whatever is playing, and make a sound only when tapped.
{
const FS = window.FS, calm = matchMedia('(prefers-reduced-motion:reduce)').matches, TAU = Math.PI * 2, { sin, cos, min, max, abs, floor, exp, PI } = Math;
const DK = '#14090b', CORAL = '#ff6f52', LILAC = '#c4b0ff', SUN = '#ffc64a', PALE = '#fff4f0', cl = (v, a = 0, b = 1) => max(a, min(b, v)), rnd = n => { const s = sin(n * 127.1 + 3.7) * 43758.5453; return s - floor(s); };
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * t)).join()})`; };
const rr = (g, x, y, w, h, r) => { r = min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
const fade = (g, W, h, c) => { const v = g.createLinearGradient(0, 0, 0, h); v.addColorStop(0, c); v.addColorStop(1, c + '00'); g.fillStyle = v; g.fillRect(0, 0, W, h); };
const font = (g, px) => { g.font = `800 ${px}px 'Rethink Sans',system-ui,sans-serif`; };

/* ---- hearing: the real spectrum of the clip that is playing, worked out ahead so the player itself is never rerouted ---- */
const N = 1024, BANDS = 32, FPS = 30, heard = new Map();
function fft(re, im) { for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; } } for (let L = 2; L <= N; L <<= 1) { const a = -TAU / L, h = L >> 1; for (let k = 0; k < h; k++) { const c = cos(a * k), s = sin(a * k); for (let i = k; i < N; i += L) { const j = i + h, x = re[j] * c - im[j] * s, y = re[j] * s + im[j] * c; re[j] = re[i] - x; im[j] = im[i] - y; re[i] += x; im[i] += y; } } } }
async function hear(src) {
  if (!src || heard.has(src)) return; heard.set(src, null);
  try {
    const raw = await (await fetch(src)).arrayBuffer(), buf = await new OfflineAudioContext(1, 1, 22050).decodeAudioData(raw), x = buf.getChannelData(0), n = floor(buf.duration * FPS), out = new Float32Array(n * BANDS), re = new Float32Array(N), im = new Float32Array(N), top = new Float32Array(BANDS).fill(1e-6);
    for (let f = 0; f < n; f++) { const o = floor(f * buf.sampleRate / FPS); im.fill(0); for (let i = 0; i < N; i++) re[i] = (x[o + i] || 0) * (.5 - .5 * cos(TAU * i / N)); fft(re, im); for (let b = 0; b < BANDS; b++) { const lo = floor(2 * 180 ** (b / BANDS)), hi = max(lo + 1, floor(2 * 180 ** ((b + 1) / BANDS))); let s = 0; for (let i = lo; i < hi; i++) s += Math.hypot(re[i], im[i]); s /= hi - lo; out[f * BANDS + b] = s; top[b] = max(top[b], s); } if (f % 400 === 399) await new Promise(r => setTimeout(r)); }
    for (let i = 0; i < out.length; i++) out[i] = (out[i] / top[i % BANDS]) ** .6; heard.set(src, { out, n });
  } catch { }
}
FS.au.addEventListener('play', () => { hear(FS.au.src); wake(); });
const level = new Float32Array(BANDS); let bass = 0, loud = 0;
function listen(t) {
  const h = !FS.au.paused && heard.get(FS.au.src), f = h ? min(h.n - 1, floor(FS.au.currentTime * FPS)) : 0, beat = exp(-((t * 1.55) % 1) * 4);
  for (let b = 0; b < BANDS; b++) { const v = h ? h.out[f * BANDS + b] : .34 + .15 * sin(t * 1.7 + b * .55) + .10 * sin(t * 2.9 - b * .9) + .22 * beat * (b < 6 ? 1 : .35 + .5 * rnd(b + floor(t * 1.55))); level[b] += (max(0, v) - level[b]) * (v > level[b] ? .55 : .16); }
  bass = (level[1] + level[2] + level[3] + level[4]) / 4; loud = level.reduce((a, b) => a + b) / BANDS;
}

/* ---- touch: a plucked string, tapped notes only ---- */
let ac = null; const bufs = new Map();
function pluck(m, soft = .5, gain = .5) {
  try {
    ac ||= new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); const key = m + '/' + soft; let b = bufs.get(key);
    if (!b) { const sr = ac.sampleRate, L = Math.round(sr / (440 * 2 ** ((m - 69) / 12))), n = floor(sr * 1.8), d = (b = ac.createBuffer(1, n, sr)).getChannelData(0); let p = 0; for (let i = 0; i < L; i++) { p += (Math.random() * 2 - 1 - p) * soft; d[i] = p; } for (let i = L; i < n; i++) d[i] = (d[i - L] + d[i - L + 1 > 0 ? i - L + 1 : 0]) * .498; for (let i = 0; i < 2000; i++) d[n - 1 - i] *= i / 2000; bufs.set(key, b); }
    const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; g.gain.value = gain; s.connect(g).connect(ac.destination); s.start();
  } catch { }
}

const GEN = ['rock', 'metal', 'jrock', 'kpop', 'dance', 'bossa', 'flamenco', 'wafu'], OPEN = [40, 45, 50, 55, 59, 64];
const tune = () => FS.A?.notes || [], play = (k, src) => FS.go(k, src);

const JOINS = {
  /* A record goes down like the sun, and the evening starts. */
  eve: { hint: 'Tap the record', draw(g, q) {
    const { W, H, t, p, b } = q, R = min(W * .41, H * .88), cx = W * (W < 700 ? .43 : .5), cy = H + R * .04 + (p - .42) * H * .34; g.fillStyle = CORAL; g.fillRect(0, 0, W, H);
    for (let i = 5; i > 0; i--) { g.fillStyle = mix(CORAL, '#c22f38', .17 * (6 - i)); g.beginPath(); g.arc(cx, cy, R * (1 + i * .17 * (1 + .30 * bass * (1 + .2 * i))), 0, TAU); g.fill(); }
    fade(g, W, H * .3, CORAL); g.save(); g.translate(cx, cy); g.fillStyle = DK; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill(); q.spin = (q.spin || 0) + q.dt * (q.hit ? 3.5 + 9 * exp(-q.hit.age * 3) : 3.5) * (calm ? 0 : 1);
    for (let i = 0; i < 15; i++) { const r = R * (.40 + i * .039); g.lineWidth = 1.6; g.strokeStyle = `rgba(255,244,240,${.09 + .3 * level[i * 2] * (i % 2 ? .7 : 1)})`; g.beginPath(); for (let a = 0; a <= 60; a++) { const A = -PI + a / 60 * PI, w = r + sin(A * 9 + q.spin * 2 + i) * R * .022 * (FS.au.paused ? 0 : level[(i * 2 + 3) % BANDS]); g.lineTo(cos(A) * w, sin(A) * w); } g.stroke(); }
    for (const [a, w, o] of [[-2.25, .20, .20], [-1.0, .13, .13]]) { g.fillStyle = `rgba(255,255,255,${o})`; g.beginPath(); g.arc(0, 0, R * .97, a - w, a + w); g.arc(0, 0, R * .38, a + w, a - w, true); g.fill(); }
    g.rotate(q.spin); g.fillStyle = SUN; g.beginPath(); g.arc(0, 0, R * .35, 0, TAU); g.fill(); g.strokeStyle = DK; g.lineWidth = R * .035; for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(0, 0, R * .27, i * TAU / 5, i * TAU / 5 + .75); g.stroke(); } g.fillStyle = CORAL; g.beginPath(); g.arc(0, 0, R * .17, 0, TAU); g.fill(); g.fillStyle = PALE; g.beginPath(); g.arc(0, 0, R * .035, 0, TAU); g.fill(); g.restore();
    const px = min(W - 26, cx + R * 1.28), py = H * .17, ga = -.98, gr = R * (.90 - .34 * p), nx = cx + cos(ga) * gr, ny = cy + sin(ga) * gr + sin(t * 9) * bass * 2; g.strokeStyle = PALE; g.lineCap = g.lineJoin = 'round'; g.lineWidth = max(5, R * .035); g.beginPath(); g.moveTo(px, py); g.lineTo(px - R * .04, py + (ny - py) * .55); g.lineTo(nx, ny); g.stroke(); g.fillStyle = PALE; g.beginPath(); g.arc(px, py, R * .085, 0, TAU); g.fill(); g.fillStyle = DK; g.beginPath(); g.arc(px, py, R * .035, 0, TAU); g.fill(); g.save(); g.translate(nx, ny); g.rotate(.9); g.fillStyle = PALE; rr(g, -R * .045, -R * .06, R * .09, R * .17, 5); g.fill(); g.restore();
    g.fillStyle = b; g.fillRect(0, H - 2, W, 2);
  }, tap() { play('song', '../sounds/demo.mp3'); } },

  /* Six strings. Each one is the edge of a colour, so a pluck shakes the whole page. */
  tune: { hint: 'Tap a string', draw(g, q) {
    const { W, H, t, p, a, b } = q; q.str ||= OPEN.map(() => ({ at: -9, x: .5, k: 0 })); if (!calm) { const n = floor(cl((p - .12) / .62) * 6.99); if (q.was !== undefined && n !== q.was) { for (let i = min(n, q.was); i < max(n, q.was); i++) if (q.str[i]) Object.assign(q.str[i], { at: t, x: .28 + .4 * rnd(i + n), k: 1.1 }); } q.was = n; }
    const Y = i => H * (.13 + i * .15), amp = (s, i) => calm ? H * .035 * sin(i * 1.9 + 1) : s.k * H * .085 * exp(-(t - s.at) * 1.1), at = (i, x) => { const s = q.str[i], u = x / W, d = t - s.at, peak = u < s.x ? u / s.x : (1 - u) / (1 - s.x), ring = sin(PI * u) * .75 + sin(PI * 2 * u) * .35 * cos(d * 31) + sin(PI * 3 * u) * .2 * cos(d * 47), shape = peak * exp(-d * 9) + ring * (1 - exp(-d * 9)); return Y(i) + amp(s, i) * shape * cos(d * (17 + i * 2.5)) + sin(PI * u) * sin(u * 9 + t * 22 + i) * level[i * 4 + 2] * H * (FS.au.paused ? .007 : .03); };
    g.fillStyle = a; g.fillRect(0, 0, W, H); const step = W < 700 ? 8 : 12;
    for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W + step; x += step) g.lineTo(x, at(i, min(x, W))); g.lineTo(W, H); g.closePath(); g.fillStyle = i === 5 ? b : mix('#0d090a', LILAC, ((i + 1) / 6) ** 1.25); g.fill(); }
    for (let i = 0; i < 6; i++) { const s = q.str[i], hot = calm ? 0 : exp(-(t - s.at) * 2); g.beginPath(); for (let x = 0; x <= W + step; x += step) g.lineTo(x, at(i, min(x, W))); g.lineWidth = 7 - i * .95 + 3 * hot; g.strokeStyle = i < 3 ? mix('#e9b08a', '#ffffff', hot) : mix(i > 4 ? '#5d3fc4' : '#fff4f0', i > 4 ? '#14090b' : '#ffffff', hot); g.stroke(); if (i < 3) { g.setLineDash([2, 4]); g.lineWidth = 7 - i; g.strokeStyle = '#14090b44'; g.stroke(); g.setLineDash([]); } }
  }, tap(q, x, y) { const i = cl(Math.round((y / q.H - .13) / .15), 0, 5); Object.assign(q.str[i], { at: q.t, x: cl(x / q.W, .08, .92), k: 1.5 }); pluck(OPEN[i] + 12, .55, .6); } },

  /* The eight bands, one colour each. Tap a colour to hear it. */
  gen: { hint: 'Tap a colour', draw(g, q) {
    const { W, H, t, a, b } = q, per = W < 700 ? 3 : 6, n = per * 8, gap = W < 700 ? 3 : 5, w = (W + gap) / n, seg = W < 700 ? 9 : 12; g.fillStyle = a; g.fillRect(0, 0, W, H); q.pk ||= new Float32Array(n);
    for (let i = 0; i < n; i++) { const k = floor(i / per), sel = FS.who === GEN[k] && !FS.au.paused, v = level[floor(i / n * BANDS)], f = q.hit?.k === k ? exp(-q.hit.age * 3) * .35 : 0, hgt = cl(.16 + v * .72 + f, .1, .94) * (H - 14), m = floor(hgt / seg), x = i * w, c = STYLES[GEN[k]].c; q.pk[i] = max(hgt, q.pk[i] - q.dt * H * .35); g.fillStyle = b; g.fillRect(x - gap / 2 - .5, H - hgt - seg * .9, w + 1, hgt + seg); for (let s = 0; s < m; s++) { g.globalAlpha = FS.au.paused || sel || !GEN.includes(FS.who) ? 1 : .5; g.fillStyle = s > m - 2 ? '#fff' : c; g.fillRect(x, H - (s + 1) * seg, w - gap, seg - 3); } g.globalAlpha = 1; g.fillStyle = DK; g.fillRect(x, H - q.pk[i] - seg * 1.5, w - gap, 3); }
  }, tap(q, x) { const k = cl(floor(x / q.W * 8), 0, 7); q.hit = { k, age: 0 }; play(GEN[k], 'clips/' + GEN[k] + '.mp3'); } },

  /* The tune falls onto the keys, and now and then it hits the wrong one. */
  bad: { hint: 'Tap the keys', keys(W) { const n = W < 700 ? 11 : 24, kw = W / n, white = [0, 2, 4, 5, 7, 9, 11], start = W < 700 ? 60 : 48, out = []; for (let i = 0; i < n; i++) { const m = start + 12 * floor(i / 7) + white[i % 7]; out.push({ m, x: i * kw, w: kw }); if (![2, 6].includes(i % 7) && i < n - 1) out.push({ m: m + 1, x: (i + 1) * kw - kw * .31, w: kw * .62, black: true }); } return out; }, draw(g, q) {
    const { W, H, t, a, b } = q, K = q.K = this.keys(W), base = H * .46, A = tune(), down = q.down ||= new Map(); g.fillStyle = a; g.fillRect(0, 0, W, H); if (A.length) {
      const lo = min(...A.map(k => k.midi)), first = K[0].m, len = A[A.length - 1].pos + A[A.length - 1].len + 6, sh = Math.ceil((first - lo) / 12) * 12, rate = 7, now = t * rate, pxs = base / 15, oct = W < 700 ? [0] : [0, 12];
      for (const o of oct) for (let c = -1; c < 2; c++) A.forEach((k, i) => { const at = (floor(now / len) + c) * len + k.pos + (o ? 8 : 0), y = base - (at - now) * pxs, wrong = i % 6 === 4, key = K.find(z => z.m === k.midi + sh + o + (wrong ? 1 : 0)); if (!key || y < -60 || y - k.len * pxs > base) return; const h = max(12, k.len * pxs * .86), cut = min(y, base); if (cut > y - h) { g.save(); g.beginPath(); g.rect(0, 0, W, base); g.clip(); g.fillStyle = wrong ? '#ff3b4e' : [LILAC, SUN, '#6fdc8c'][(i + (o ? 1 : 0)) % 3]; rr(g, key.x + 3, y - h, key.w - 6, h, 8); g.fill(); g.restore(); } if (y >= base && y - h < base) down.set(key.m, { at: t, wrong }); });
    }
    fade(g, W, H * .16, a); for (const z of [...K.filter(z => !z.black), ...K.filter(z => z.black)]) { const d = down.get(z.m), on = d ? exp(-(t - d.at) * 7) : 0, sh = d?.wrong ? sin(t * 60) * 2.5 * on : 0, dy = on * 7; if (z.black) { g.fillStyle = on > .05 ? mix(DK, d.wrong ? '#ff4a4a' : '#8d6bff', on) : DK; rr(g, z.x + sh, base - 8, z.w, H * .31 + dy, 7); g.fill(); g.fillStyle = '#ffffff22'; g.fillRect(z.x + sh + z.w * .2, base + 2 + dy, z.w * .6, H * .23); } else { g.fillStyle = on > .05 ? mix(b.startsWith('#') ? b : SUN, d.wrong ? '#ff4a4a' : '#ffffff', on * .9) : SUN; g.fillRect(z.x + sh, base + dy, z.w + .5, H); const v = g.createLinearGradient(0, base, 0, H); v.addColorStop(0, '#14090bcc'); v.addColorStop(.75, '#14090b55'); v.addColorStop(1, '#14090b00'); g.fillStyle = v; g.fillRect(z.x + z.w - 1.5, base, 3, H - base); } }
    g.fillStyle = DK; g.fillRect(0, base - 7, W, 7); g.fillStyle = '#ff4a4a'; g.fillRect(0, base - 1, W, 2.5); const v = g.createLinearGradient(0, H - 18, 0, H); v.addColorStop(0, '#ffc64a00'); v.addColorStop(1, SUN); g.fillStyle = v; g.fillRect(0, H - 18, W, 18);
  }, tap(q, x, y) { const hit = z => x >= z.x && x <= z.x + z.w, z = (y < q.H * .78 && q.K.find(z => z.black && hit(z))) || q.K.find(z => !z.black && hit(z)); if (z) { q.down.set(z.m, { at: q.t }); pluck(z.m, .28, .75); } } },

  /* A demo tape, with its tape coming loose. */
  lim: { hint: 'Tap the tape', draw(g, q) {
    const { W, H, t, p, a, b } = q; g.fillStyle = a; g.fillRect(0, 0, W, H); const cw = min(W * .60, H * 1.12, 470), ch = cw * .63, cx = W * .5, wave = (x, o) => H * .70 + o + sin(x / W * 7 + t * 1.3 + p * 4) * H * .075 * (1 + bass * .7) + sin(x / W * 15 - t * 1.9) * H * .028 * (1 + 2 * loud), bob = calm ? 0 : sin(t * 1.55 * PI) * 3 - bass * 9;
    for (const [o, c, l] of [[-H * .13, '#e2952a', 9], [-H * .065, '#a85a24', 10]]) { g.beginPath(); for (let x = -10; x <= W + 12; x += 10) g.lineTo(x, wave(x + W * .2 * (o / H), o) + sin(x / W * 11 + o + t) * H * .03); g.lineWidth = l; g.strokeStyle = c; g.stroke(); }
    g.beginPath(); g.moveTo(-5, H + 2); for (let x = -5; x <= W + 12; x += 10) g.lineTo(x, wave(x, 0)); g.lineTo(W + 5, H + 2); g.fillStyle = b; g.fill(); g.beginPath(); for (let x = -5; x <= W + 12; x += 10) g.lineTo(x, wave(x, 0)); g.lineWidth = 9; g.strokeStyle = '#5a2f22'; g.stroke(); g.lineWidth = 2; g.strokeStyle = '#ffffff40'; g.stroke();
    g.save(); g.translate(cx, H * .48 + bob); g.rotate(-.075 + (calm ? 0 : sin(t * 1.1) * .025)); q.reel = (q.reel || 0) + q.dt * (FS.au.paused ? 1.1 : 3.2) * (calm ? 0 : 1); g.fillStyle = '#0d090a45'; rr(g, -cw / 2 + 8, -ch / 2 + 12, cw, ch, cw * .05); g.fill(); g.fillStyle = '#2a1b20'; rr(g, -cw / 2, -ch / 2, cw, ch, cw * .05); g.fill(); g.strokeStyle = '#ffffff2e'; g.lineWidth = 2; g.stroke();
    g.fillStyle = PALE; rr(g, -cw * .43, -ch * .40, cw * .86, ch * .63, cw * .03); g.fill(); g.fillStyle = CORAL; g.fillRect(-cw * .43, ch * .03, cw * .86, ch * .09); g.fillStyle = SUN; g.fillRect(-cw * .43, ch * .12, cw * .86, ch * .06); g.fillStyle = DK; font(g, cw * .085); g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText('Good demo', -cw * .39, -ch * .28); g.textAlign = 'right'; g.fillText('A', cw * .39, -ch * .28);
    const ww = cw * .58, wh = ch * .27, wy = -ch * .035; g.fillStyle = DK; rr(g, -ww / 2, wy - wh / 2, ww, wh, wh / 2); g.fill(); g.save(); rr(g, -ww / 2, wy - wh / 2, ww, wh, wh / 2); g.clip(); for (const s of [-1, 1]) { const x = s * ww * .32, r = wh * (s < 0 ? 1.0 - .45 * p : .55 + .45 * p); g.fillStyle = '#6b3a28'; g.beginPath(); g.arc(x, wy, r, 0, TAU); g.fill(); g.strokeStyle = '#00000030'; g.lineWidth = 1; for (let k = .5; k < 1; k += .13) { g.beginPath(); g.arc(x, wy, r * k, 0, TAU); g.stroke(); } } g.restore();
    for (const s of [-1, 1]) { g.save(); g.translate(s * ww * .32, wy); g.rotate(q.reel); g.fillStyle = PALE; g.beginPath(); g.arc(0, 0, wh * .37, 0, TAU); g.fill(); g.fillStyle = DK; for (let i = 0; i < 6; i++) { g.rotate(TAU / 6); g.fillRect(-wh * .035, -wh * .37, wh * .07, wh * .15); } g.beginPath(); g.arc(0, 0, wh * .15, 0, TAU); g.fill(); g.restore(); }
    g.fillStyle = '#1b1114'; g.beginPath(); g.moveTo(-cw * .33, ch / 2); g.lineTo(-cw * .29, ch * .30); g.lineTo(cw * .29, ch * .30); g.lineTo(cw * .33, ch / 2); g.fill(); g.fillStyle = '#ffffff30'; for (const x of [-.2, -.08, .08, .2]) { g.beginPath(); g.arc(cw * x, ch * .41, cw * .014, 0, TAU); g.fill(); } for (const x of [-.46, .46]) for (const y of [-.44, .44]) { g.beginPath(); g.arc(cw * x, ch * y, cw * .012, 0, TAU); g.fill(); } g.restore();
  }, tap() { FS.hum(); } },

  /* The hum from the top of the page, written down at last. */
  end: { hint: 'Tap a note', draw(g, q) {
    const { W, H, t, p, a, b } = q, A = tune(), gap = H * .085, flow = (x, o) => H * .40 + o * (.75 + .5 * (.5 + .5 * sin(x / W * 4 + 1 + t * .25))) + sin(x / W * 5.2 + t * .8 + p * 2.5) * H * .07, tilt = x => Math.atan2(flow(x + 6, 0) - flow(x - 6, 0), 12); g.fillStyle = a; g.fillRect(0, 0, W, H);
    for (let l = 3; l >= 0; l--) { g.beginPath(); g.moveTo(-5, H + 2); for (let x = -5; x <= W + 12; x += 10) g.lineTo(x, H * (.80 - l * .07) + sin(x / W * (5 + l) + t * (.9 + l * .25) + l * 1.4) * H * (.045 + .05 * level[4 + l * 5]) + (l ? -bass * H * .05 * l : 0)); g.lineTo(W + 5, H + 2); g.fillStyle = l ? mix('#0d090a', CORAL, .82 - l * .2) : b; g.fill(); }
    for (let i = -2; i < 3; i++) { g.beginPath(); for (let x = -5; x <= W + 12; x += 10) g.lineTo(x, flow(x, i * gap) + sin(x * .09 + t * 20 + i) * loud * (FS.au.paused ? 0 : 3)); g.lineWidth = 2.5; g.strokeStyle = '#fff4f0b0'; g.stroke(); }
    q.nt = []; if (A.length) { const m = A.map(k => k.midi), mid = (min(...m) + max(...m)) / 2, span = max(W * 1.15, 900), len = A[A.length - 1].pos + A[A.length - 1].len + 3, r = gap * .56; for (let c = -1; c < 3; c++) A.forEach((k, i) => { const x = (k.pos / len + c) * span - (calm ? 0 : (t * 38 + p * 160) % span); if (x < -50 || x > W + 50) return; const o = -(k.midi - mid) * gap * .29, h = q.hit?.i === i && q.hit.c === c ? exp(-q.hit.age * 4) : 0, dot = 1 + .25 * level[(i * 3) % BANDS] + .5 * h, y = flow(x, o) - h * 10; q.nt.push({ x, y, i, c, m: k.midi }); g.save(); g.translate(x, y); g.rotate(tilt(x)); g.scale(dot, dot); const col = [SUN, LILAC, CORAL][i % 3], dn = o < 0, sx = dn ? -r * 1.08 : r * 1.08, sy = (dn ? 1 : -1) * gap * 2.5; g.strokeStyle = g.fillStyle = h > .1 ? '#fff' : col; g.lineWidth = max(3, r * .24); g.lineCap = 'round'; g.beginPath(); g.moveTo(sx, 0); g.lineTo(sx, sy); if (k.len < 3) { g.moveTo(sx, sy); g.quadraticCurveTo(sx + r * 1.3, sy * .8, sx + r * 1.25, sy * .42); } g.stroke(); g.rotate(-.32); g.beginPath(); g.ellipse(0, 0, r * 1.25, r * .88, 0, 0, TAU); g.fill(); if (k.len >= 8) { g.fillStyle = '#0d090a'; g.beginPath(); g.ellipse(0, 0, r * .75, r * .4, 0, 0, TAU); g.fill(); } g.restore(); }); }
  }, tap(q, x, y) { const n = q.nt.reduce((a, b) => Math.hypot(b.x - x, b.y - y) < Math.hypot((a?.x ?? 1e9) - x, (a?.y ?? 0) - y) ? b : a, null); if (n) { q.hit = { i: n.i, c: n.c, age: 0 }; pluck(n.m, .3, .8); } } }
};

const hex = e => { const c = getComputedStyle(e).backgroundColor.match(/[\d.]+/g).map(Number); return c[3] === 0 ? '#0d090a' : '#' + c.slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join(''); }, parts = [...document.querySelectorAll('body>header,body>section,body>footer')], list = [];
parts.forEach((s, i) => { if (!i) return; const j = JOINS[s.id || 'end'], el = document.createElement('div'), c = document.createElement('canvas'), h = document.createElement('span'); el.className = 'join'; el.setAttribute('aria-hidden', 'true'); h.textContent = j.hint; el.append(c, h); const q = { el, c, g: c.getContext('2d'), j, a: hex(parts[i - 1]), b: hex(s), on: false }; s.before(el); list.push(q);
  el.onclick = e => { const r = c.getBoundingClientRect(); q.hit = { age: 0 }; j.tap(q, e.clientX - r.left, e.clientY - r.top); h.classList.add('off'); wake(); }; });
let raf = 0, last = 0;
function paint(q, t, dt) { const W = q.c.clientWidth, H = q.c.clientHeight, d = min(2, devicePixelRatio || 1); if (!W) return; if (q.c.width !== Math.round(W * d) || q.c.height !== Math.round(H * d)) { q.c.width = Math.round(W * d); q.c.height = Math.round(H * d); } const g = q.g; g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H); g.lineCap = g.lineJoin = 'round'; if (q.hit) q.hit.age += dt; Object.assign(q, { W, H, t, dt, p: calm ? .45 : cl((innerHeight - q.c.getBoundingClientRect().top) / (innerHeight + H)) }); q.j.draw(g, q); }
function loop(ms) { raf = 0; const t = ms / 1000, dt = min(.05, t - last || .016); last = t; listen(calm ? 2 : t); let any = false; for (const q of list) if (q.on) { any = true; paint(q, calm ? 2 : t, dt); } if (any && !calm) raf = requestAnimationFrame(loop); }
function wake() { raf ||= requestAnimationFrame(loop); }
const io = new IntersectionObserver(es => { for (const e of es) list.find(q => q.el === e.target).on = e.isIntersecting; wake(); }, { rootMargin: '80px' }); list.forEach(q => io.observe(q.el));
const sized = new ResizeObserver(wake); list.forEach(q => sized.observe(q.el)); FS.ready.then(wake); document.fonts?.ready.then(wake);
}
