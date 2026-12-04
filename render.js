'use strict';
// =====================================================================
// Câmera e desenho
// =====================================================================
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
let dpr = 1, cw = 0, ch = 0, scale = 1;
const cam = { x: 0, y: 0 };
let shake = 0;

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  cw = canvas.width = Math.round(innerWidth * dpr);
  ch = canvas.height = Math.round(innerHeight * dpr);
  scale = Math.max(Math.min(ch / CONFIG.viewHeight, cw / (CONFIG.viewHeight * 0.75)), CONFIG.minZoom * dpr);
}
addEventListener('resize', resize);

function snapCamera() { cam.x = ship.x; cam.y = ship.y; clampCam(); }
function clampCam() {
  const halfW = cw / 2 / scale, halfH = ch / 2 / scale, W = world.width;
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
  const th = world.theme || LAB_THEME;
  const rx = lerp(ship.px, ship.x, alpha), ry = lerp(ship.py, ship.y, alpha);
  const ra = ship.pa + normAngle(ship.a - ship.pa) * alpha;
  drawSky(th, 0);

  const sh = shake * shake * CONFIG.shakeMax * dpr;
  const ox = cw / 2 - cam.x * scale + rand(-sh, sh), oy = ch / 2 - cam.y * scale + rand(-sh, sh);
  ctx.setTransform(scale, 0, 0, scale, ox, oy);

  // obstáculos
  for (const o of world.obstacles) {
    if (o.kind === 'slab') continue;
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

  // plataformas
  const blink = (Math.sin(performance.now() / 250) + 1) / 2;
  for (const p of world.pads) {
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
    else if (q.t === 'debris') { ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.rot); ctx.globalAlpha = Math.min(1, f * 2);
      ctx.fillStyle = '#b8c0d4'; ctx.fillRect(-q.size / 2, -q.size / 4, q.size, q.size / 2); ctx.restore(); }
  }

  if (shipState !== 'crashed') drawShip(rx, ry, ra, opts);

  // barra de embarque
  if (opts.boarding != null) {
    const w = 44, x = rx - w / 2, y = ry - 36;
    ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x - 1, y - 1, w + 2, 7);
    ctx.fillStyle = '#4ef08a'; ctx.fillRect(x, y, w * opts.boarding, 5);
  }

  if (flash > 0) {
    ctx.fillStyle = `rgba(255,220,160,${flash * 0.5})`;
    ctx.beginPath(); ctx.arc(ship.x, ship.y, 30 + (1 - flash) * 90, 0, TAU); ctx.fill();
  }

  // seta na borda da tela apontando para o objetivo fora de vista
  if (opts.target && shipState !== 'crashed') {
    const p = opts.target, tx = ((p.x1 + p.x2) / 2) * scale + ox, ty = (p.y - 10) * scale + oy, m = 46 * dpr;
    if (tx < 0 || tx > cw || ty < 0 || ty > ch) {
      const cx = cw / 2, cy = ch / 2, dx = tx - cx, dy = ty - cy;
      const k = Math.min((cw / 2 - m) / Math.abs(dx || 1e-6), (ch / 2 - m) / Math.abs(dy || 1e-6));
      const ax = cx + dx * k, ay = cy + dy * k, ang = Math.atan2(dy, dx);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.save(); ctx.translate(ax / dpr, ay / dpr); ctx.rotate(ang);
      ctx.fillStyle = 'rgba(255,211,107,.9)';
      ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-8, -9); ctx.lineTo(-4, 0); ctx.lineTo(-8, 9); ctx.closePath(); ctx.fill();
      ctx.restore();
      const dist = Math.hypot((p.x1 + p.x2) / 2 - ship.x, p.y - ship.y) / CONFIG.pxPerMeter;
      ctx.font = '600 12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffd36b';
      ctx.fillText(dist.toFixed(0) + ' m', ax / dpr - Math.cos(ang) * 26, ay / dpr - Math.sin(ang) * 26 + 4);
    }
  }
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
