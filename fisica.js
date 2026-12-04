'use strict';
// =====================================================================
// Utilidades
// =====================================================================
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const normAngle = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
function mulberry32(s) { return function () { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function pointInPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
    if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
  }
  return inside;
}

// =====================================================================
// Mundo
// =====================================================================
const world = { width: 2600, height: 1000, terrain: [], pads: [], obstacles: [], spawn: { x: 0, y: 0, pad: null }, theme: null };
const STARS = (() => {
  const r = mulberry32(99), s = [];
  for (let layer = 0; layer < 3; layer++) for (let i = 0; i < 90; i++)
    s.push({ x: r(), y: r(), f: [0.05, 0.12, 0.25][layer], r: [0.6, 1.0, 1.5][layer] * (0.7 + r() * 0.6), b: 0.35 + r() * 0.6 });
  return s;
})();

function interpCtrl(ctrl, x) {
  if (x <= ctrl[0][0]) return ctrl[0][1];
  for (let i = 1; i < ctrl.length; i++) if (x <= ctrl[i][0]) {
    const a = ctrl[i - 1], b = ctrl[i]; return lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0]));
  }
  return ctrl[ctrl.length - 1][1];
}

// def: { width, height, terrain, rough, pads, rocks, pillars, masts, ceiling, start, seed }
function buildWorld(def, theme) {
  const W = def.width, H = def.height || 1000, bottom = H + 400;
  world.width = W; world.height = H; world.theme = theme;
  Object.assign(world, { beacons: [], geysers: [], crystals: [], wreck: null, backdrop: [], themeAt: null });
  const rnd = mulberry32(def.seed || 7), rough = def.rough ?? 12;

  const pads = (def.pads || []).map(p => ({ id: p.id, x1: p.x - p.w / 2, x2: p.x + p.w / 2, y: p.y, label: p.label || '', tower: false, float: !!p.float, style: p.style || null }));
  for (const p of pads) p.tower = p.y < interpCtrl(def.terrain, (p.x1 + p.x2) / 2) - 30;
  const ground = pads.filter(p => !p.tower);

  let xs = [];
  for (let x = 0; x <= W; x += 30) if (!ground.some(p => x > p.x1 - 4 && x < p.x2 + 4)) xs.push(x);
  for (const p of ground) xs.push(p.x1, p.x2);
  xs = [...new Set(xs)].sort((a, b) => a - b);

  const edge = 120;
  world.terrain = xs.map(x => {
    let y;
    const on = ground.find(p => x >= p.x1 && x <= p.x2);
    if (on) y = on.y;
    else {
      y = interpCtrl(def.terrain, x) + (rnd() - 0.5) * 2 * rough;
      for (const p of ground) { const d = Math.min(Math.abs(x - p.x1), Math.abs(x - p.x2)); if (d < 70) y = lerp(p.y + 4, y, d / 70); }
    }
    if (!def.open && x < edge) y = lerp(-600, y, Math.pow(x / edge, 0.6));
    if (!def.open && x > W - edge) y = lerp(-600, y, Math.pow((W - x) / edge, 0.6));
    return [x, y];
  });

  const rect = (x1, x2, top, bot = bottom) => [[x1, top], [x2, top], [x2, bot], [x1, bot]];
  const rock = (cx, cy, r, seed) => {
    const rr = mulberry32(seed || 3), pts = [], n = 9;
    for (let i = 0; i < n; i++) { const a = i / n * TAU, k = r * (0.75 + rr() * 0.35); pts.push([cx + Math.cos(a) * k, cy + Math.sin(a) * k]); }
    return pts;
  };
  world.obstacles = [];
  for (const p of pads) if (p.tower) {
    // float: plataforma presa a um casco (sem torre embaixo). style 'monolith': torre lisa da estrutura.
    if (!p.float) world.obstacles.push({ poly: p.style === 'monolith' ? rect(p.x1 - 10, p.x2 + 10, p.y + 8) : rect(p.x1 + 14, p.x2 - 14, p.y + 8), kind: 'tower', style: p.style });
    world.obstacles.push({ poly: rect(p.x1, p.x2, p.y, p.y + 8), kind: 'slab' });
  }
  for (const [x1, x2, top] of def.pillars || []) world.obstacles.push({ poly: rect(x1, x2, top), kind: 'pillar' });
  for (const [cx, cy, r, s] of def.rocks || []) world.obstacles.push({ poly: rock(cx, cy, r, s), kind: 'rock' });
  for (const [x, top] of def.masts || []) world.obstacles.push({ poly: rect(x - 5, x + 5, top), kind: 'mast', x, top });
  // teto de caverna: linha [x, y] → bloco sólido daquela linha para cima
  if (def.ceiling) {
    const c = def.ceiling, pts = [];
    for (let i = 0; i < c.length - 1; i++) {
      const [x1, y1] = c[i], [x2, y2] = c[i + 1], n = Math.max(1, Math.round((x2 - x1) / 30));
      for (let k = 0; k < n; k++) { const x = lerp(x1, x2, k / n), edge = i === 0 && k === 0;
        pts.push([x, lerp(y1, y2, k / n) + (edge ? 0 : (rnd() - 0.5) * 2 * rough * 0.8)]); }
    }
    pts.push(c[c.length - 1]);
    // topo da montanha (ceilingTop) ou bloco até o alto
    const top = def.ceilingTop ? def.ceilingTop.map(([x, y]) => [x, y + (rnd() - 0.5) * rough]).reverse() : [[c[c.length - 1][0], -800], [c[0][0], -800]];
    world.obstacles.push({ poly: [...pts, ...top], kind: 'ceiling', line: pts, top: def.ceilingTop ? top.slice().reverse() : null });
  }
  // cascos de naves (sólidos): { style: 'alien' | 'human', poly: [[x, y], ...] }
  for (const h of def.hulls || []) world.obstacles.push({ poly: h.poly, kind: 'hull', style: h.style || 'human' });
  world.pads = pads;

  const st = def.start || { x: 200, y: 300 };
  if (st.pad) {
    const p = pads.find(q => q.id === st.pad);
    world.spawn = { x: (p.x1 + p.x2) / 2, y: p.y - 14, pad: p };
  } else world.spawn = { x: st.x, y: st.y, pad: null };
}

// Cenário aberto do Modo Laboratório (o mesmo do protótipo)
function labWorldDef() {
  const W = CONFIG.worldWidth, rnd = mulberry32(CONFIG.terrainSeed), terrain = [];
  for (let x = 0; x <= W; x += 40)
    terrain.push([x, 815 + 45 * Math.sin(x * 0.0042 + 1.3) + 28 * Math.sin(x * 0.013 + 0.4) + (rnd() - 0.5) * 36]);
  return {
    width: W, terrain, rough: 0,
    pads: [{ id: 'lab', x: 1820, w: 120, y: 770, label: '' }],
    pillars: [[640, 700, 560], [1400, 1450, 500], [2140, 2210, 450]],
    rocks: [[1060, 420, 62, 3], [1620, 330, 46, 11]],
    start: { x: 260, y: 560 },
  };
}

function groundSeg(x) {
  const t = world.terrain;
  if (x <= t[0][0] || x >= t[t.length - 1][0]) return null;
  let lo = 0, hi = t.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (t[m][0] <= x) lo = m; else hi = m; }
  const a = t[lo], b = t[hi], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
  return { y: a[1] + dy * (x - a[0]) / dx, tx: dx / len, ty: dy / len };
}
function groundY(x) { const s = groundSeg(x); return s ? s.y : -1e9; }

// Superfície que sustenta um pé: terreno ou topo de plataforma em torre.
function supportAt(x, y) {
  let s = groundSeg(x);
  for (const p of world.pads) if (p.tower && x >= p.x1 && x <= p.x2 && y >= p.y - 30 && y <= p.y + 10 && (!s || p.y < s.y))
    s = { y: p.y, tx: 1, ty: 0 };
  return s;
}
function padAt(x, sy) { return world.pads.find(p => x >= p.x1 && x <= p.x2 && Math.abs(sy - p.y) < 1.5) || null; }

function hitsSolid(x, y) {
  if (y >= groundY(x)) return true;
  for (const o of world.obstacles) if (!o.gone && pointInPoly(x, y, o.poly)) return true;
  return false;
}

// =====================================================================
// Nave
// =====================================================================
const HULL = [[0, -17], [7, -10], [11, 0], [12, 6], [-12, 6], [-11, 0], [-7, -10]];
const HULL_TEST = (() => { const p = []; for (let i = 0; i < HULL.length; i++) { const a = HULL[i], b = HULL[(i + 1) % HULL.length];
  p.push(a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]); } return p; })();
const LEGS = [
  { hip: [-8, 4], foot: [-15, 14], comp: 0, contact: false, pad: null },
  { hip: [8, 4],  foot: [15, 14],  comp: 0, contact: false, pad: null },
];
for (const L of LEGS) { const dx = L.foot[0] - L.hip[0], dy = L.foot[1] - L.hip[1], n = Math.hypot(dx, dy); L.dir = [dx / n, dy / n]; }

const ship = { x: 0, y: 0, vx: 0, vy: 0, a: 0, w: 0, px: 0, py: 0, pa: 0, main: false, latL: false, latR: false, flame: 0 };
let shipState = 'ready';         // ready | flying | landed | crashed
let scheme = 'A';
let simTime = 0, takeoffTime = -10;
let airTime = 0, touchScore = 0, touchStats = null, settleTimer = 0;
let landedPad = null, startLanded = false, invuln = 0;

// Parâmetros efetivos (o jogo recalcula: planeta × dificuldade × upgrades × CONFIG)
let P = null;
function labParams() {
  const C = CONFIG;
  return { g: C.gravity, thrust: C.thrust, lateral: C.lateralThrust, mass: 1,
    k: C.suspensionK, c: C.suspensionC, travel: C.legTravel,
    limVy: C.landMaxVy, limVx: C.landMaxVx, limAng: C.landMaxAngle, drag: 0, windX: 0 };
}

// Ganchos de eventos (o jogo substitui)
const hooks = {
  onStart() {}, onCrash(reason) {}, onLand(pad, q, stats, quiet) {}, onTakeoff(pad) {},
  absorbHit(speed) { return false; },
  extForce(x, y) { return null; },
};

function toWorld(lx, ly, s = ship) {
  const c = Math.cos(s.a), sn = Math.sin(s.a);
  return [s.x + lx * c - ly * sn, s.y + lx * sn + ly * c];
}

function placeShip() {
  const sp = world.spawn;
  ship.vx = ship.vy = 0; ship.a = ship.pa = 0; ship.w = 0; ship.flame = 0;
  ship.main = ship.latL = ship.latR = false;
  startLanded = !!sp.pad;
  // nasce já com as pernas na compressão de equilíbrio
  const pre = startLanded ? (P.g * P.mass / (2 * P.k)) * CONFIG.pxPerMeter : 0;
  ship.x = ship.px = sp.x; ship.y = ship.py = sp.y + pre;
  shipState = 'ready'; landedPad = startLanded ? sp.pad : null;
  airTime = startLanded ? 0 : 1; touchScore = 0; touchStats = null; settleTimer = 0; invuln = 0;
  for (const L of LEGS) { L.comp = pre; L.contact = startLanded; L.pad = landedPad; }
  parts.length = 0;
}

// =====================================================================
// Passo de física (fixo). i = { up, left, right } já filtrado pelo jogo.
// =====================================================================
function physStep(dt, i) {
  simTime += dt;
  const ppm = CONFIG.pxPerMeter;
  ship.px = ship.x; ship.py = ship.y; ship.pa = ship.a;

  if (shipState === 'ready') {
    if (i.up || i.left || i.right) { shipState = startLanded ? 'landed' : 'flying'; takeoffTime = simTime; hooks.onStart(); }
    else { updateParticles(dt); return; }
  }
  if (shipState === 'crashed') { ship.main = ship.latL = ship.latR = false; ship.flame = 0; updateParticles(dt); return; }
  if (invuln > 0) invuln -= dt;

  // --- propulsores ---
  ship.main = i.up;
  ship.latL = scheme === 'B' && i.right && !i.left;
  ship.latR = scheme === 'B' && i.left && !i.right;
  const m = P.mass;
  let ax = 0, ay = P.g * ppm, alpha = 0;
  if (ship.main) { ax += Math.sin(ship.a) * P.thrust / m * ppm; ay += -Math.cos(ship.a) * P.thrust / m * ppm; }
  if (ship.latL || ship.latR) ax += (ship.latL ? 1 : -1) * P.lateral / m * ppm;
  // arrasto e vento (atmosfera)
  if (P.drag > 0) { ax += -P.drag * (ship.vx - P.windX * ppm); ay += -P.drag * ship.vy; }
  // forças do cenário (gêiseres etc.), em m/s²
  const ext = hooks.extForce(ship.x, ship.y);
  if (ext) { ax += ext[0] * ppm; ay += ext[1] * ppm; }

  ship.flame += ((ship.main ? 1 : 0) - ship.flame) * (1 - Math.exp(-dt / 0.06));
  if (ship.main) emitFlame(0, 8, -Math.sin(ship.a), Math.cos(ship.a), 190, 3, 3.2);
  if (ship.latL) emitFlame(-11, -1, -Math.cos(ship.a), -Math.sin(ship.a), 120, 1, 1.8);
  if (ship.latR) emitFlame(11, -1, Math.cos(ship.a), Math.sin(ship.a), 120, 1, 1.8);

  // --- controle de giro ---
  const grounded = LEGS.some(L => L.contact);
  const maxW = CONFIG.rotationSpeed * Math.PI / 180;
  const rotIn = (i.right ? 1 : 0) - (i.left ? 1 : 0);
  let targetW = null;
  if (scheme === 'A') { if (rotIn || !grounded) targetW = rotIn * maxW; }
  else if (!grounded) targetW = clamp(-ship.a * CONFIG.autoLevelSpeed, -Math.max(maxW, 4), Math.max(maxW, 4));
  if (targetW !== null) alpha += (targetW - ship.w) / Math.max(scheme === 'A' ? CONFIG.angularInertia : 0.05, dt);

  // --- pernas: mola-amortecedor + atrito no pé ---
  const c = Math.cos(ship.a), s = Math.sin(ship.a), travel = P.travel * ppm;
  let contacts = 0;
  for (const L of LEGS) {
    const fx = ship.x + L.foot[0] * c - L.foot[1] * s, fy = ship.y + L.foot[0] * s + L.foot[1] * c;
    const seg = supportAt(fx, fy);
    L.contact = false; L.pad = null;
    if (!seg) { L.comp = 0; continue; }
    const nx = seg.ty, ny = -seg.tx;
    const pen = (fy - seg.y) * -ny;
    if (pen <= 0) { L.comp = Math.max(0, L.comp - 60 * dt); continue; }
    const rx = fx - ship.x, ry = fy - ship.y;
    const vpx = ship.vx - ship.w * ry, vpy = ship.vy + ship.w * rx;
    const rate = -(vpx * nx + vpy * ny);
    let Fn = P.k * pen / ppm + P.c * rate / ppm;
    if (pen > travel) Fn += P.k * 10 * (pen - travel) / ppm;
    Fn = Math.max(0, Fn) / m;
    const vt = (vpx * seg.tx + vpy * seg.ty) / ppm;
    const Ft = clamp(-vt * 25, -CONFIG.legFriction * Fn, CONFIG.legFriction * Fn);
    const Fx = nx * Fn + seg.tx * Ft, Fy = ny * Fn + seg.ty * Ft;
    ax += Fx * ppm; ay += Fy * ppm;
    alpha += ((rx * Fy - ry * Fx) / ppm) / CONFIG.momentInertia;
    L.comp = Math.min(pen, travel + 1); L.contact = true; L.pad = padAt(fx, seg.y);
    contacts++;
  }

  // --- integração ---
  ship.vx += ax * dt; ship.vy += ay * dt; ship.w += alpha * dt;
  ship.x += ship.vx * dt; ship.y += ship.vy * dt; ship.a = normAngle(ship.a + ship.w * dt);
  // atrito estático: pousada nas duas pernas e sem propulsor, a nave não desliza
  if (shipState === 'landed' && contacts === 2 && !ship.main && !ship.latL && !ship.latR) { ship.x = ship.px; ship.vx = 0; }

  // --- toque: avalia o impacto no primeiro contato depois de voar ---
  if (contacts > 0 && airTime > 0.08) {
    const vy = ship.vy / ppm, vx = ship.vx / ppm, ang = Math.abs(ship.a * 180 / Math.PI);
    let why = null;
    if (vy > P.limVy) why = `Rápido demais na vertical (${vy.toFixed(1)} m/s)`;
    else if (Math.abs(vx) > P.limVx) why = `Rápido demais na horizontal (${Math.abs(vx).toFixed(1)} m/s)`;
    else if (ang > P.limAng) why = `Nave inclinada demais (${ang.toFixed(0)}°)`;
    if (why) { if (!hooks.absorbHit(Math.hypot(vx, vy))) return crash(why); touchScore = 1; }
    else {
      const sc = Math.max(Math.max(vy, 0) / P.limVy, Math.abs(vx) / P.limVx, ang / P.limAng);
      if (sc >= touchScore) { touchScore = sc; touchStats = { vy, vx: Math.abs(vx), ang }; }
    }
  }
  if (contacts === 0) {
    airTime += dt; settleTimer = 0;
    if (shipState === 'landed') { shipState = 'flying'; takeoffTime = simTime; const p = landedPad; landedPad = null; hooks.onTakeoff(p); }
    if (airTime > 0.5) { touchScore = 0; touchStats = null; }
  } else airTime = 0;

  if (collide()) { updateParticles(dt); return; }

  // --- assentou: as duas pernas na mesma plataforma, quase parada ---
  const pad = LEGS[0].pad;
  const both = contacts === 2 && pad && LEGS[1].pad === pad;
  const still = Math.hypot(ship.vx, ship.vy) / ppm < CONFIG.settleSpeed && Math.abs(ship.w) < 0.3 &&
    Math.abs(ship.a * 180 / Math.PI) <= P.limAng;
  if (shipState === 'flying' && both && still) {
    settleTimer += dt;
    if (settleTimer >= CONFIG.settleTime) land(pad);
  } else if (shipState === 'flying') settleTimer = 0;

  updateParticles(dt);
}

function land(pad) {
  shipState = 'landed'; landedPad = pad;
  const q = touchScore < CONFIG.ratingPerfect ? 0 : touchScore < CONFIG.ratingGood ? 1 : 2;
  hooks.onLand(pad, q, touchStats || { vy: 0, vx: 0, ang: 0 }, simTime - takeoffTime < 1.0);
}

// Retorna true se explodiu.
function collide() {
  const ppm = CONFIG.pxPerMeter;
  const hit = (why) => {
    if (hooks.absorbHit(Math.hypot(ship.vx, ship.vy) / ppm)) {   // batida leve absorvida: ricocheteia
      ship.x = ship.px; ship.y = ship.py; ship.a = ship.pa;
      ship.vx *= -0.35; ship.vy *= -0.35; ship.w *= -0.3;
      return false;
    }
    crash(why); return true;
  };
  for (const [lx, ly] of HULL_TEST) {
    const [x, y] = toWorld(lx, ly);
    if (hitsSolid(x, y)) return hit('Colisão com o casco');
  }
  const hull = HULL.map(([lx, ly]) => toWorld(lx, ly));
  for (const v of world.terrain) if (Math.abs(v[0] - ship.x) < 25 && pointInPoly(v[0], v[1], hull)) return hit('Colisão com o terreno');
  for (const o of world.obstacles) for (const v of o.poly)
    if (Math.abs(v[0] - ship.x) < 25 && Math.abs(v[1] - ship.y) < 25 && pointInPoly(v[0], v[1], hull)) return hit('Colisão com obstáculo');
  for (const L of LEGS) {
    const [x, y] = toWorld(L.foot[0] - L.dir[0] * L.comp, L.foot[1] - L.dir[1] * L.comp);
    for (const o of world.obstacles) if (o.kind !== 'slab' && pointInPoly(x, y, o.poly)) return hit('Perna bateu em obstáculo');
    if (groundY(x) < -1e8) { crash('Saiu da área'); return true; }
  }
  if (ship.y > world.height + 60 || ship.y < -900) { crash('Perdido no espaço'); return true; }
  return false;
}

function crash(reason) {
  shipState = 'crashed';
  explode();
  hooks.onCrash(reason);
}

// =====================================================================
// Partículas
// =====================================================================
const parts = [];
let flash = 0;
function emit(p) { if (parts.length < 1500) parts.push(p); }
function emitFlame(lx, ly, dirx, diry, speed, count, size) {
  const [wx, wy] = toWorld(lx, ly);
  for (let i = 0; i < count; i++) {
    const sp = speed * rand(0.7, 1.2), spread = rand(-0.25, 0.25);
    const dx = dirx * Math.cos(spread) - diry * Math.sin(spread), dy = dirx * Math.sin(spread) + diry * Math.cos(spread);
    const life = rand(0.18, 0.4);
    emit({ t: 'flame', x: wx + rand(-1.5, 1.5), y: wy + rand(-1.5, 1.5), vx: ship.vx + dx * sp, vy: ship.vy + dy * sp, life, max: life, size: size * rand(0.7, 1.3) });
  }
}
function explode() {
  const x = ship.x, y = ship.y;
  for (let i = 0; i < 70; i++) { const a = rand(0, TAU), s = rand(60, 380), l = rand(0.3, 0.9);
    emit({ t: 'spark', x, y, vx: Math.cos(a) * s + ship.vx * 0.4, vy: Math.sin(a) * s + ship.vy * 0.4, life: l, max: l, size: rand(1.5, 3.5) }); }
  for (let i = 0; i < 22; i++) { const a = rand(0, TAU), s = rand(40, 220), l = rand(1.5, 3.5);
    emit({ t: 'debris', x, y, vx: Math.cos(a) * s + ship.vx * 0.5, vy: Math.sin(a) * s - 80 + ship.vy * 0.3, life: l, max: l,
      size: rand(2, 5), rot: rand(0, TAU), vr: rand(-12, 12) }); }
  for (let i = 0; i < 26; i++) { const a = rand(0, TAU), s = rand(10, 90), l = rand(0.8, 2.0);
    emit({ t: 'smoke', x: x + rand(-6, 6), y: y + rand(-6, 6), vx: Math.cos(a) * s, vy: Math.sin(a) * s - 20, life: l, max: l, size: rand(6, 14) }); }
  flash = 1;
}
function updateParticles(dt) {
  const g = (P ? P.g : CONFIG.gravity) * CONFIG.pxPerMeter;
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.life -= dt;
    if (p.life <= 0) { parts[i] = parts[parts.length - 1]; parts.pop(); continue; }
    if (p.t === 'debris') { p.vy += g * dt; p.rot += p.vr * dt; }
    else if (p.t === 'spark') { p.vy += g * 0.5 * dt; p.vx *= 0.985; p.vy *= 0.985; }
    else if (p.t === 'smoke') { p.vx *= 0.96; p.vy = p.vy * 0.96 - 8 * dt; p.size += 10 * dt; }
    else if (p.t === 'steam') { p.vx *= 0.97; p.vy *= 0.985; p.size += 7 * dt; }
    else { p.vx *= 0.97; p.vy *= 0.97; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.t !== 'smoke' && p.t !== 'steam') {
      const gy = groundY(p.x);
      if (p.y > gy) {
        if (p.t === 'debris' || p.t === 'spark') { p.y = gy; p.vy *= -0.35; p.vx *= 0.6; if (p.vr) p.vr *= 0.5; }
        else { p.y = gy; p.vy = -Math.abs(p.vy) * 0.3; p.vx *= 1.4; }
      }
    }
  }
}
