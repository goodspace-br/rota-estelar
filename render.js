'use strict';
// =====================================================================
// Câmera e desenho
// =====================================================================
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
let dpr = 1, cw = 0, ch = 0, scale = 1;
const cam = { x: 0, y: 0 };
let shake = 0;
// Efeitos de cena (tempestade e final)
const fx = { zoom: 1, storm: 0, flash: 0, bolt: null, wind: 0, beam: 0, beamX: 0, beamY: 0, rings: [], dark: 0, pulse: 0, pulseWarn: 0 };
// camada de luz (escuridão com farol)
const lightCv = document.createElement('canvas'), lctx = lightCv.getContext('2d');
// mistura de cores '#rrggbb'
const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
function mixHex(a, b, t) { const A = hexRgb(a), B = hexRgb(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); }
function mixTheme(a, b, t) { const o = {}; for (const k in a) o[k] = typeof a[k] === 'string' && a[k][0] === '#' && b[k] ? mixHex(a[k], b[k], t) : a[k]; return o; }
const smooth01 = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const RAIN = Array.from({ length: 160 }, () => ({ x: Math.random(), y: Math.random(), s: 0.6 + Math.random() * 0.8 }));
const effScale = () => scale * fx.zoom;

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  cw = canvas.width = lightCv.width = Math.round(innerWidth * dpr);
  ch = canvas.height = lightCv.height = Math.round(innerHeight * dpr);
  scale = Math.max(Math.min(ch / CONFIG.viewHeight, cw / (CONFIG.viewHeight * 0.75)), CONFIG.minZoom * dpr);
}
addEventListener('resize', resize);

function snapCamera() { cam.x = ship.x; cam.y = ship.y; clampCam(); }
function clampCam() {
  const halfW = cw / 2 / effScale(), halfH = ch / 2 / effScale(), W = world.width;
  cam.x = W > 2 * halfW ? clamp(cam.x, halfW, W - halfW) : W / 2;
  cam.y = Math.min(cam.y, world.height - halfH);
}
function updateCamera(dt, rx, ry) {
  const look = shipState === 'flying' ? CONFIG.cameraLookAhead : 0;
  const k = 1 - Math.exp(-dt * CONFIG.cameraFollow);
  cam.x += (rx + ship.vx * look - cam.x) * k; cam.y += (ry + ship.vy * look - cam.y) * k;
  clampCam();
  shake = Math.max(0, shake - CONFIG.shakeDecay * dt);
  flash = Math.max(0, flash - 3 * dt);
}

const mod = (a, b) => ((a % b) + b) % b;
function drawSky(theme, drift) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const sky = ctx.createLinearGradient(0, 0, 0, ch);
  sky.addColorStop(0, theme.skyTop); sky.addColorStop(1, theme.skyBottom);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, cw, ch);
  ctx.fillStyle = theme.star;
  for (const s of STARS) {
    const sx = mod(s.x * cw * 1.3 - (cam.x + drift) * s.f * scale, cw * 1.3) - cw * 0.15;
    const sy = mod(s.y * ch * 1.3 - cam.y * s.f * scale, ch * 1.3) - ch * 0.15;
    ctx.globalAlpha = s.b; ctx.fillRect(sx, sy, s.r * dpr, s.r * dpr);
  }
  ctx.globalAlpha = 1;
}

// Fundo das telas de menu
function renderMenuBg(t) { drawSky(LAB_THEME, t * 25); }

// opts: { target: pad|null, targetLabel, boarding: 0..1|null }
function render(alpha, opts = {}) {
  const th = world.themeAt ? world.themeAt(cam.x, cam.y) : (world.theme || LAB_THEME);
  const rx = lerp(ship.px, ship.x, alpha), ry = lerp(ship.py, ship.y, alpha);
  const ra = ship.pa + normAngle(ship.a - ship.pa) * alpha;
  drawSky(th, 0);
  const sc = effScale();
  // planetas ao fundo (viagem)
  for (const b of world.backdrop || []) {
    const vis = b.vis ? b.vis(cam.x) : 1; if (vis < 0.02) continue;
    ctx.globalAlpha = vis;
    const f = b.f, x = cw / 2 + (b.x - cam.x) * f * sc, y = ch / 2 + (b.y - cam.y) * f * sc, r = b.r * sc;
    if (x + r < 0 || x - r > cw || y - r > ch) continue;
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
    g.addColorStop(0, b.c1); g.addColorStop(1, b.c2);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.strokeStyle = b.c1 + '55'; ctx.lineWidth = 6 * dpr; ctx.beginPath(); ctx.arc(x, y, r + 4 * dpr, 0, TAU); ctx.stroke();
    ctx.globalAlpha = 1;
  }

  const sh = shake * shake * CONFIG.shakeMax * dpr;
  const ox = cw / 2 - cam.x * sc + rand(-sh, sh), oy = ch / 2 - cam.y * sc + rand(-sh, sh);
  ctx.setTransform(sc, 0, 0, sc, ox, oy);

  // feixe do sinal (atrás de tudo)
  if (fx.beam > 0) {
    const b = fx.beam, x = fx.beamX, y = fx.beamY, t = performance.now() / 1000;
    const gr = ctx.createLinearGradient(0, y, 0, y - 2500);
    gr.addColorStop(0, `rgba(160,240,255,${0.9 * b})`); gr.addColorStop(1, 'rgba(120,200,255,0)');
    ctx.globalCompositeOperation = 'lighter';
    const w = 6 + 3 * Math.sin(t * 9);
    ctx.fillStyle = gr; ctx.fillRect(x - w * b, y - 2500, 2 * w * b, 2500);
    ctx.fillStyle = `rgba(200,250,255,${b})`; ctx.fillRect(x - 1.5, y - 2500, 3, 2500);
    for (const r of fx.rings) { const a = Math.max(0, 1 - r.r / 260);
      ctx.strokeStyle = `rgba(160,240,255,${a * b})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y - r.h, r.r, r.r * 0.25, 0, 0, TAU); ctx.stroke(); }
    ctx.globalCompositeOperation = 'source-over';
  }


  // obstáculos
  for (const o of world.obstacles) {
    if (o.kind === 'slab') continue;
    if (o.kind === 'mast') { drawMast(o); continue; }
    if (o.kind === 'hull') { drawHull(o); continue; }
    if (o.kind === 'tower' && o.style === 'monolith') { drawMonolith(o); continue; }
    if (o.kind === 'ceiling') {
      ctx.beginPath(); o.poly.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath();
      const cg = ctx.createLinearGradient(0, -200, 0, 800); cg.addColorStop(0, th.groundBottom); cg.addColorStop(1, th.groundTop);
      ctx.fillStyle = cg; ctx.fill();
      ctx.beginPath(); o.line.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      ctx.lineWidth = 2.5; ctx.strokeStyle = th.edge; ctx.stroke();
      if (o.top) { ctx.beginPath(); o.top.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); }
      continue;
    }
    ctx.beginPath(); o.poly.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath();
    if (o.kind === 'tower') { ctx.fillStyle = '#2b303d'; ctx.fill(); ctx.strokeStyle = '#6b7488'; ctx.lineWidth = 1.5; ctx.stroke();
      const [x1, top] = o.poly[0], x2 = o.poly[1][0];
      ctx.strokeStyle = 'rgba(140,150,175,.35)'; ctx.lineWidth = 1; ctx.beginPath();
      for (let y = top + 6; y < world.height; y += 22) { ctx.moveTo(x1, y); ctx.lineTo(x2, y + 11); ctx.moveTo(x2, y); ctx.lineTo(x1, y + 11); }
      ctx.stroke(); continue; }
    ctx.fillStyle = th.rock; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = th.rockEdge; ctx.stroke();
  }

  // terreno
  const t = world.terrain, H = world.height + 600;
  ctx.beginPath(); ctx.moveTo(t[0][0] - 400, t[0][1]);
  for (const [x, y] of t) ctx.lineTo(x, y);
  ctx.lineTo(t[t.length - 1][0] + 400, t[t.length - 1][1]); ctx.lineTo(t[t.length - 1][0] + 400, H); ctx.lineTo(t[0][0] - 400, H); ctx.closePath();
  const gg = ctx.createLinearGradient(0, 500, 0, world.height);
  gg.addColorStop(0, th.groundTop); gg.addColorStop(1, th.groundBottom);
  ctx.fillStyle = gg; ctx.fill();
  ctx.lineWidth = 2.5; ctx.strokeStyle = th.edge; ctx.stroke();

  const now = performance.now() / 1000;
  drawCrystals(now);
  drawGeysers(now);
  drawWreck(now);
  drawBeacons(now);
  for (const r of world.falling || []) {
    ctx.save(); ctx.translate(r.x, r.y); ctx.rotate(r.rot); ctx.beginPath();
    for (let k = 0; k < 7; k++) { const a = k / 7 * TAU, q = r.r * (0.75 + 0.25 * Math.sin(r.seed + k * 2.1)); k ? ctx.lineTo(Math.cos(a) * q, Math.sin(a) * q) : ctx.moveTo(Math.cos(a) * q, Math.sin(a) * q); }
    ctx.closePath(); ctx.fillStyle = th.rock; ctx.fill(); ctx.strokeStyle = th.rockEdge; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
  }

  // plataformas
  const blink = (Math.sin(performance.now() / 250) + 1) / 2;
  for (const p of world.pads) {
    if (p.gone) continue;
    const isTarget = opts.target === p, here = landedPad === p && shipState === 'landed';
    ctx.fillStyle = '#5a6275'; ctx.fillRect(p.x1, p.y, p.x2 - p.x1, 8);
    ctx.fillStyle = here ? '#4ef08a' : isTarget ? '#ffd36b' : '#c9d2e6'; ctx.fillRect(p.x1, p.y - 2, p.x2 - p.x1, 3);
    for (const lx of [p.x1 + 3, p.x2 - 3]) {
      ctx.fillStyle = isTarget ? `rgba(255,210,90,${0.4 + 0.6 * blink})` : `rgba(255,${here ? 240 : 120},80,${0.3 + 0.5 * blink})`;
      ctx.beginPath(); ctx.arc(lx, p.y - 5, 2.5, 0, TAU); ctx.fill();
    }
    if (p.label) {
      ctx.font = '600 11px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = isTarget ? '#ffd36b' : 'rgba(220,226,240,.7)';
      ctx.fillText(p.label, (p.x1 + p.x2) / 2, p.y + 22);
    }
  }
  // marcador do objetivo
  if (opts.target) {
    const p = opts.target, cx = (p.x1 + p.x2) / 2, bob = Math.sin(performance.now() / 300) * 4;
    ctx.fillStyle = '#ffd36b';
    ctx.beginPath(); ctx.moveTo(cx - 8, p.y - 52 + bob); ctx.lineTo(cx + 8, p.y - 52 + bob); ctx.lineTo(cx, p.y - 40 + bob); ctx.closePath(); ctx.fill();
    if (opts.targetLabel) { ctx.font = '700 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(opts.targetLabel, cx, p.y - 58 + bob); }
  }

  // partículas
  ctx.globalCompositeOperation = 'lighter';
  for (const q of parts) {
    if (q.t !== 'flame' && q.t !== 'spark') continue;
    const f = q.life / q.max;
    if (q.t === 'flame') ctx.fillStyle = f > 0.6 ? `rgba(255,240,170,${f})` : f > 0.3 ? `rgba(255,150,50,${f})` : `rgba(200,60,30,${f})`;
    else ctx.fillStyle = `rgba(255,${(150 + 100 * f) | 0},80,${f})`;
    const s = q.size * (q.t === 'flame' ? (0.6 + f * 0.6) : 1);
    ctx.fillRect(q.x - s / 2, q.y - s / 2, s, s);
  }
  ctx.globalCompositeOperation = 'source-over';
  for (const q of parts) {
    const f = q.life / q.max;
    if (q.t === 'smoke') { ctx.fillStyle = `rgba(90,85,100,${f * 0.35})`; ctx.beginPath(); ctx.arc(q.x, q.y, q.size, 0, TAU); ctx.fill(); }
    else if (q.t === 'steam') { ctx.fillStyle = `rgba(215,190,255,${f * 0.45})`; ctx.beginPath(); ctx.arc(q.x, q.y, q.size, 0, TAU); ctx.fill(); }
    else if (q.t === 'debris') { ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.rot); ctx.globalAlpha = Math.min(1, f * 2);
      ctx.fillStyle = '#b8c0d4'; ctx.fillRect(-q.size / 2, -q.size / 4, q.size, q.size / 2); ctx.restore(); }
  }

  if (shipState !== 'crashed') drawShip(rx, ry, ra, opts);
  // seres de luz: embarque/desembarque e tripulação no convés no final
  if (opts.beings) { const b = opts.beings, edge = b.out ? b.pad.x1 + 8 : b.pad.x2 - 8;
    for (let i = 0; i < 3; i++) { const k = clamp(b.k * 1.6 - i * 0.3, 0, 1); if (k <= 0 || k >= 1) continue;
      const x = b.out ? lerp(rx, edge, k) : lerp(edge, rx, k); drawBeing(x, b.pad.y - 1, 15, Math.sin(k * Math.PI)); } }
  if (fx.crew) { const c = fx.crew;
    for (let i = 0; i < c.n; i++) { const k = clamp(c.t * 0.6 - i * 0.18, 0, 1), side = i % 2 ? 1 : -1;
      const x = rx + side * (18 + k * (14 + 15 * ((i / 2) | 0))); if (k > 0) drawBeing(x, c.y - 1, 20 + (i % 3) * 3, Math.min(1, k * 2)); } }
  if (fx.boom) drawBoom(fx.boom);

  // barra de embarque
  if (opts.boarding != null) {
    const w = 44, x = rx - w / 2, y = ry - 36;
    ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x - 1, y - 1, w + 2, 7);
    ctx.fillStyle = '#4ef08a'; ctx.fillRect(x, y, w * opts.boarding, 5);
  }

  if (fx.dark > 0.01) drawDarkness(rx, ry, ra, sc, ox, oy);
  if (fx.holo) drawHolo(fx.holo);
  if (fx.pulse > 0.01 || fx.pulseWarn > 0.01) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const k = Math.max(fx.pulse, fx.pulseWarn * (0.5 + 0.5 * Math.sin(performance.now() / 70)) * 0.6);
    const vg = ctx.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * 0.35, cw / 2, ch / 2, Math.max(cw, ch) * 0.75);
    vg.addColorStop(0, 'rgba(170,110,255,0)'); vg.addColorStop(1, `rgba(170,110,255,${0.45 * k})`);
    ctx.fillStyle = vg; ctx.fillRect(0, 0, cw, ch);
    ctx.setTransform(sc, 0, 0, sc, ox, oy);
  }

  // raio
  if (fx.bolt && fx.bolt.life > 0) {
    ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = `rgba(220,235,255,${fx.bolt.life * 2})`; ctx.lineWidth = 3;
    ctx.beginPath(); fx.bolt.pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke();
    ctx.lineWidth = 1; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.globalCompositeOperation = 'source-over';
  }

  if (flash > 0) {
    ctx.fillStyle = `rgba(255,220,160,${flash * 0.5})`;
    ctx.beginPath(); ctx.arc(ship.x, ship.y, 30 + (1 - flash) * 90, 0, TAU); ctx.fill();
  }

  // chuva e clarão (espaço de tela)
  if (fx.storm > 0.01) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const slant = clamp(fx.wind * 0.06, -0.8, 0.8), len = 22 * dpr, t = performance.now() / 1000;
    ctx.strokeStyle = `rgba(190,220,255,${0.35 * fx.storm})`; ctx.lineWidth = 1.2 * dpr; ctx.beginPath();
    for (const d of RAIN) {
      const y = mod(d.y * ch + t * 900 * dpr * d.s - cam.y * sc * 0.6, ch + len), x = mod(d.x * cw + slant * y - cam.x * sc * 0.6, cw);
      ctx.moveTo(x, y); ctx.lineTo(x + slant * len, y + len);
    }
    ctx.stroke();
    ctx.fillStyle = `rgba(10,20,25,${0.25 * fx.storm})`; ctx.fillRect(0, 0, cw, ch);
  }
  if (fx.flash > 0) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = `rgba(225,240,255,${fx.flash * 0.55})`; ctx.fillRect(0, 0, cw, ch); }

  // seta na borda da tela apontando para o objetivo fora de vista
  const aim = opts.aim || (opts.target ? { x: (opts.target.x1 + opts.target.x2) / 2, y: opts.target.y - 10 } : null);
  if (aim && shipState !== 'crashed') {
    const tx = aim.x * sc + ox, ty = aim.y * sc + oy, m = 46 * dpr;
    if (tx < 0 || tx > cw || ty < 0 || ty > ch) {
      const cx = cw / 2, cy = ch / 2, dx = tx - cx, dy = ty - cy;
      const k = Math.min((cw / 2 - m) / Math.abs(dx || 1e-6), (ch / 2 - m) / Math.abs(dy || 1e-6));
      const ax = cx + dx * k, ay = cy + dy * k, ang = Math.atan2(dy, dx);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.save(); ctx.translate(ax / dpr, ay / dpr); ctx.rotate(ang);
      ctx.fillStyle = 'rgba(255,211,107,.9)';
      ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-8, -9); ctx.lineTo(-4, 0); ctx.lineTo(-8, 9); ctx.closePath(); ctx.fill();
      ctx.restore();
      const dist = Math.hypot(aim.x - ship.x, aim.y - ship.y) / CONFIG.pxPerMeter;
      ctx.font = '600 12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffd36b';
      ctx.fillText(dist.toFixed(0) + ' m', ax / dpr - Math.cos(ang) * 26, ay / dpr - Math.sin(ang) * 26 + 4);
    }
  }
}

function drawMast(o) {
  const x = o.x, top = o.top, bot = groundY(x) + 4;
  ctx.strokeStyle = '#8a95ad'; ctx.lineWidth = 1.2; ctx.beginPath();
  ctx.moveTo(x - 5, bot); ctx.lineTo(x - 2, top); ctx.moveTo(x + 5, bot); ctx.lineTo(x + 2, top);
  for (let y = bot; y > top + 8; y -= 12) { const k = (bot - y) / (bot - top), w = 5 - 3 * k; ctx.moveTo(x - w, y); ctx.lineTo(x + w, y - 12); ctx.moveTo(x + w, y); ctx.lineTo(x - w, y - 12); }
  ctx.stroke();
  ctx.strokeStyle = '#c3cadb'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x - 6, top + 10, 9, 4, -0.6, 0, TAU); ctx.stroke();
  const on = Math.sin(performance.now() / 300) > 0;
  ctx.fillStyle = fx.beam > 0 ? '#bff4ff' : on ? '#ff4a4a' : '#5a1a1a'; ctx.beginPath(); ctx.arc(x, top - 2, 2.5, 0, TAU); ctx.fill();
}

function drawShip(x, y, a, opts) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a);
  if (ship.flame > 0.02) {
    const L = (14 + Math.random() * 8) * ship.flame;
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(255,170,60,0.85)';
    ctx.beginPath(); ctx.moveTo(-5, 7); ctx.lineTo(5, 7); ctx.lineTo(0, 7 + L); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,250,210,0.9)';
    ctx.beginPath(); ctx.moveTo(-2.5, 7); ctx.lineTo(2.5, 7); ctx.lineTo(0, 7 + L * 0.55); ctx.closePath(); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  }
  for (const L of LEGS) {
    const fx = L.foot[0] - L.dir[0] * L.comp, fy = L.foot[1] - L.dir[1] * L.comp;
    ctx.strokeStyle = '#c3cadb'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(L.hip[0] + L.dir[0] * 2, L.hip[1] + L.dir[1] * 2); ctx.lineTo(fx, fy); ctx.stroke();
    ctx.strokeStyle = '#7f889e'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(L.hip[0], L.hip[1]); ctx.lineTo(L.hip[0] + L.dir[0] * 6, L.hip[1] + L.dir[1] * 6); ctx.stroke();
    ctx.strokeStyle = L.contact ? '#ffd36b' : '#9aa3b8'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(fx - 3, fy); ctx.lineTo(fx + 3, fy); ctx.stroke();
  }
  ctx.fillStyle = '#5d6476'; ctx.fillRect(-4, 5, 8, 3);
  ctx.beginPath(); HULL.forEach(([hx, hy], i) => i ? ctx.lineTo(hx, hy) : ctx.moveTo(hx, hy)); ctx.closePath();
  ctx.fillStyle = invuln > 0 && Math.floor(invuln * 12) % 2 ? '#ff9a8a' : '#dfe4ee'; ctx.fill();
  ctx.strokeStyle = '#7f889e'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = opts.passenger ? '#ffb36b' : '#3fa0ff';
  ctx.beginPath(); ctx.ellipse(0, -6, 3.5, 4.5, 0, 0, TAU); ctx.fill();
  if (scheme === 'B') { ctx.fillStyle = '#7f889e'; ctx.fillRect(-13, -3, 2, 4); ctx.fillRect(11, -3, 2, 4); }
  ctx.restore();
}

// ---------- Eco: cristais, gêiseres, destroços, boias e escuridão ----------
function drawCrystals(t) {
  for (const c of world.crystals || []) {
    const gy = groundY(c.x) + 3, glow = 0.55 + 0.25 * Math.sin(t * 1.7 + c.x) + 0.6 * fx.pulseWarn + 0.8 * fx.pulse;
    for (const [dx, h, lean] of [[-c.s * 0.6, c.s * 2.2, -0.25], [0, c.s * 3.2, 0.05], [c.s * 0.7, c.s * 1.8, 0.3]]) {
      const bx = c.x + dx, tx = bx + Math.sin(lean) * h, ty = gy - h;
      ctx.beginPath(); ctx.moveTo(bx - c.s * 0.35, gy); ctx.lineTo(tx, ty); ctx.lineTo(bx + c.s * 0.35, gy); ctx.closePath();
      ctx.fillStyle = `rgba(150,${200 + 40 * Math.min(1, glow - 0.5) | 0},255,${clamp(0.35 + glow * 0.4, 0, 1)})`; ctx.fill();
      ctx.strokeStyle = 'rgba(230,240,255,.7)'; ctx.lineWidth = 0.8; ctx.stroke();
    }
  }
}
function drawGeysers(t) {
  for (const g of world.geysers || []) {
    const y = g.floor;
    ctx.fillStyle = '#1c1430'; ctx.beginPath(); ctx.ellipse(g.x, y + 2, 26, 7, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = g.state === 'idle' ? '#5a4880' : '#d8b8ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(g.x, y, 18, 4, 0, Math.PI, TAU); ctx.stroke();
    if (g.state === 'blast') {
      const h = g.height * Math.min(1, g.k * 4), w = 20 + 6 * Math.sin(t * 30);
      const gr = ctx.createLinearGradient(0, y, 0, y - h);
      gr.addColorStop(0, 'rgba(235,215,255,.75)'); gr.addColorStop(1, 'rgba(200,170,255,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(g.x - 12, y); ctx.lineTo(g.x - w, y - h); ctx.lineTo(g.x + w, y - h); ctx.lineTo(g.x + 12, y); ctx.closePath(); ctx.fill();
    }
  }
}
function drawWreck(t) {
  const w = world.wreck; if (!w) return;
  ctx.save(); ctx.translate(w.x, w.y); ctx.rotate(w.a);
  ctx.beginPath(); HULL.forEach(([hx, hy], i) => i ? ctx.lineTo(hx * 1.3, hy * 1.3) : ctx.moveTo(hx * 1.3, hy * 1.3)); ctx.closePath();
  ctx.fillStyle = '#8a7a6a'; ctx.fill(); ctx.strokeStyle = '#4a3e34'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = Math.sin(t * 5) > 0 ? '#ff5a3a' : '#5a1a10'; ctx.beginPath(); ctx.arc(0, -14, 2.5, 0, TAU); ctx.fill();
  ctx.restore();
}
function drawBeacons(t) {
  (world.beacons || []).forEach((b, i) => {
    const on = b.passed, pulse = (t * 1.2 + i * 0.3) % 1;
    ctx.strokeStyle = on ? 'rgba(78,240,138,.25)' : 'rgba(255,211,107,.18)'; ctx.lineWidth = 2; ctx.setLineDash([10, 14]);
    ctx.beginPath(); ctx.moveTo(b.x, b.y - 420); ctx.lineTo(b.x, b.y + 420); ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = on ? '#4ef08a' : `rgba(255,211,107,${1 - pulse})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(b.x, b.y, 10 + pulse * 30, 0, TAU); ctx.stroke();
    ctx.fillStyle = '#5a6275'; ctx.fillRect(b.x - 5, b.y - 5, 10, 10);
    ctx.fillStyle = on ? '#4ef08a' : Math.sin(t * 6) > 0 ? '#ffd36b' : '#7a5a20';
    ctx.beginPath(); ctx.arc(b.x, b.y - 8, 3, 0, TAU); ctx.fill();
    ctx.font = '700 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = on ? '#4ef08a' : '#ffd36b';
    ctx.fillText(`BOIA ${i + 1}`, b.x, b.y + 26);
  });
}
// Escuridão: camada escura com "furos" de luz (nave, farol, plataformas, cristais, gêiseres, boias)
function drawDarkness(rx, ry, ra, sc, ox, oy) {
  const L = lctx;
  L.setTransform(1, 0, 0, 1, 0, 0); L.globalCompositeOperation = 'source-over';
  L.clearRect(0, 0, cw, ch);
  L.fillStyle = `rgba(4,2,12,${fx.dark})`; L.fillRect(0, 0, cw, ch);
  L.globalCompositeOperation = 'destination-out';
  L.setTransform(sc, 0, 0, sc, ox, oy);
  const glow = (x, y, r, a) => { const g = L.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)'); L.fillStyle = g; L.beginPath(); L.arc(x, y, r, 0, TAU); L.fill(); };
  if (shipState !== 'crashed') {
    glow(rx, ry, 70, 0.9);
    // farol: cone para "baixo" da nave
    const dx = -Math.sin(ra), dy = Math.cos(ra), len = 300, spread = 0.38;
    const g = L.createLinearGradient(rx, ry, rx + dx * len, ry + dy * len);
    g.addColorStop(0, 'rgba(0,0,0,.95)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    L.fillStyle = g; L.beginPath(); L.moveTo(rx, ry);
    for (let k = -1; k <= 1; k += 0.25) { const a = Math.atan2(dy, dx) + k * spread; L.lineTo(rx + Math.cos(a) * len, ry + Math.sin(a) * len); }
    L.closePath(); L.fill();
  }
  for (const p of world.pads) { glow(p.x1 + 3, p.y - 5, 45, 0.8); glow(p.x2 - 3, p.y - 5, 45, 0.8); glow((p.x1 + p.x2) / 2, p.y, 60, 0.35); }
  const cg = 0.55 + 0.35 * fx.pulseWarn + 0.4 * fx.pulse;
  for (const c of world.crystals || []) glow(c.x, groundY(c.x) - c.s * 1.5, c.s * 9, clamp(cg, 0, 1));
  for (const g of world.geysers || []) glow(g.x, g.floor - 10, g.state === 'blast' ? 140 : g.state === 'warn' ? 70 : 30, g.state === 'idle' ? 0.4 : 0.85);
  for (const b of world.beacons || []) glow(b.x, b.y, 80, 0.8);
  if (world.wreck) glow(world.wreck.x, world.wreck.y - 14, 50, 0.7);
  for (const q of parts) if (q.t === 'flame' || q.t === 'spark') glow(q.x, q.y, 18, 0.25);
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(lightCv, 0, 0);
  ctx.setTransform(sc, 0, 0, sc, ox, oy);
}

// ---------- Final: cascos, monólito, holograma, explosão, seres de luz ----------
function drawHull(o) {
  const t = performance.now() / 1000, gone = o.gone ? clamp(1 - (fx.boom ? fx.boom.t / 0.6 : 1), 0, 1) : 1;
  if (gone <= 0) return;
  ctx.globalAlpha = gone;
  ctx.beginPath(); o.poly.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath();
  if (o.style === 'alien') {
    const ys = o.poly.map(p => p[1]), g = ctx.createLinearGradient(0, Math.min(...ys), 0, Math.max(...ys));
    g.addColorStop(0, '#2a4a52'); g.addColorStop(1, '#0c1a1e'); ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = `rgba(120,230,255,${0.5 + 0.3 * Math.sin(t * 2)})`; ctx.lineWidth = 2; ctx.stroke();
    // costuras de luz
    ctx.save(); ctx.clip(); ctx.strokeStyle = 'rgba(120,230,255,.18)'; ctx.lineWidth = 1;
    const xs = o.poly.map(p => p[0]); for (let x = Math.min(...xs); x < Math.max(...xs); x += 36) { ctx.beginPath(); ctx.moveTo(x, Math.min(...ys)); ctx.lineTo(x + 30, Math.max(...ys)); ctx.stroke(); }
    ctx.restore();
  } else {
    ctx.fillStyle = '#3c4352'; ctx.fill(); ctx.strokeStyle = '#9aa3b8'; ctx.lineWidth = 2; ctx.stroke();
    const xs = o.poly.map(p => p[0]), ys = o.poly.map(p => p[1]), y = (Math.min(...ys) + Math.max(...ys)) / 2;
    ctx.fillStyle = '#ffd36b'; for (let x = Math.min(...xs) + 30; x < Math.max(...xs) - 20; x += 26) ctx.fillRect(x, y, 8, 5);
    ctx.fillStyle = '#ff7a3a'; ctx.fillRect(Math.min(...xs) + 10, Math.max(...ys) - 14, Math.max(...xs) - Math.min(...xs) - 20, 4);
  }
  ctx.globalAlpha = 1;
}
function drawMonolith(o) {
  const [x1, top] = o.poly[0], x2 = o.poly[1][0], bot = o.poly[2][1], t = performance.now() / 1000;
  const g = ctx.createLinearGradient(x1, 0, x2, 0); g.addColorStop(0, '#08060e'); g.addColorStop(0.5, '#1c1630'); g.addColorStop(1, '#06040a');
  ctx.fillStyle = g; ctx.fillRect(x1, top, x2 - x1, bot - top);
  const on = fx.holo ? 0.9 : 0.25 + 0.15 * Math.sin(t * 1.5 + fx.pulse * 3) + fx.pulse * 0.5;
  ctx.strokeStyle = `rgba(150,240,255,${on})`; ctx.lineWidth = 1.5; ctx.beginPath();
  for (let y = top + 30; y < bot; y += 46) { ctx.moveTo(x1 + 12, y); ctx.lineTo((x1 + x2) / 2, y + 14); ctx.lineTo(x2 - 12, y); }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(200,180,255,.35)'; ctx.strokeRect(x1, top, x2 - x1, bot - top);
}
function drawBeing(x, foot, h, a) {
  if (a <= 0) return;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, foot - h * 0.55, 0, x, foot - h * 0.55, h * 1.1);
  g.addColorStop(0, `rgba(150,235,255,${0.35 * a})`); g.addColorStop(1, 'rgba(150,235,255,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, foot - h * 0.55, h * 1.1, 0, TAU); ctx.fill();
  ctx.fillStyle = `rgba(200,250,255,${0.85 * a})`;
  ctx.beginPath(); ctx.ellipse(x, foot - h * 0.38, h * 0.1, h * 0.38, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x, foot - h * 0.9, h * 0.1, h * 0.13, 0, 0, TAU); ctx.fill();
  ctx.restore();
}
function drawHolo(H) {
  const t = H.t, x = H.x, y = H.y - 30, W = 250, Ht = 330, a = clamp(t / 1, 0, 1);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  // cone de projeção
  const g = ctx.createLinearGradient(0, y, 0, y - Ht);
  g.addColorStop(0, `rgba(120,220,255,${0.35 * a})`); g.addColorStop(1, `rgba(120,220,255,${0.05 * a})`);
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - 10, y); ctx.lineTo(x - W, y - Ht); ctx.lineTo(x + W, y - Ht); ctx.lineTo(x + 10, y); ctx.closePath(); ctx.fill();
  const cy = y - Ht * 0.55;
  // cena 1: os seres
  const s1 = clamp((t - 0.8) / 0.8, 0, 1) * (1 - clamp((t - 4.6) / 1.2, 0, 1));
  const flick = t > 4.2 && t < 6 ? (Math.sin(t * 60) > 0 ? 1 : 0.3) : 1;
  for (let i = -2; i <= 2; i++) drawBeing(x + i * 52, cy + 75, 78 - Math.abs(i) * 9, s1 * flick);
  // cena 2: a arma (núcleo e anéis)
  if (t > 4.0 && t < 8) {
    const k = (t - 4.0) / 4, core = Math.sin(clamp(k * 3, 0, Math.PI));
    ctx.fillStyle = `rgba(255,240,220,${0.8 * core})`; ctx.beginPath(); ctx.arc(x, cy, 8 + 46 * core, 0, TAU); ctx.fill();
    for (let r = 0; r < 3; r++) { const rr = ((t - 4.2 - r * 0.4) * 130); if (rr <= 0 || rr > 240) continue;
      ctx.strokeStyle = `rgba(255,200,160,${1 - rr / 240})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(x, cy, rr, rr * 0.35, 0, 0, TAU); ctx.stroke(); }
  }
  // cena 3: a nave que fugiu
  if (t > 7.2) {
    const k = clamp((t - 7.2) / 3.4, 0, 1), sx = x - 90 + k * 180, sy = cy + 100 - k * 210, fade = 1 - clamp((t - 10.6) / 0.8, 0, 1);
    ctx.strokeStyle = `rgba(150,235,255,${0.5 * fade})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - 90, cy + 100); ctx.lineTo(sx, sy); ctx.stroke();
    ctx.fillStyle = `rgba(210,250,255,${fade})`; ctx.beginPath(); ctx.moveTo(sx + 20, sy - 13); ctx.lineTo(sx - 16, sy - 3); ctx.lineTo(sx - 6, sy + 13); ctx.closePath(); ctx.fill();
  }
  // linhas de varredura
  ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = `rgba(0,0,0,${0.18 * a})`;
  for (let yy = y - Ht; yy < y; yy += 4) ctx.fillRect(x - W, yy, 2 * W, 1.5);
  ctx.restore();
}
function drawBoom(B) {
  const t = B.t; if (t > 6) return;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const r = 40 + t * 260, a = Math.max(0, 1 - t / 3);
  const g = ctx.createRadialGradient(B.x, B.y, 0, B.x, B.y, r);
  g.addColorStop(0, `rgba(255,250,230,${a})`); g.addColorStop(0.4, `rgba(255,170,90,${a * 0.7})`); g.addColorStop(1, 'rgba(255,120,60,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(B.x, B.y, r, 0, TAU); ctx.fill();
  ctx.strokeStyle = `rgba(160,240,255,${Math.max(0, 1 - t / 2.5)})`; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(B.x, B.y, t * 420, 0, TAU); ctx.stroke();
  ctx.restore();
}
