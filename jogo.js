'use strict';
// =====================================================================
// Save (localStorage com try/catch)
// =====================================================================
const SAVE_KEY = 'rotaEstelar.v1';
function defaultSave() {
  return { credits: 0, difficulty: 'piloto', scheme: 'A', music: true, sfx: true,
    upgrades: { motor: 0, amortecedores: 0 }, missions: {}, seen: {}, introSeen: false };
}
function loadSave() {
  const d = defaultSave();
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (s && typeof s === 'object') return { ...d, ...s, upgrades: { ...d.upgrades, ...(s.upgrades || {}) },
      missions: s.missions || {}, seen: s.seen || {} };
  } catch (_) {}
  return d;
}
const save = loadSave();
function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (_) {} }
scheme = save.scheme;
audioPrefs.music = save.music; audioPrefs.sfx = save.sfx;

// =====================================================================
// Consultas de progresso
// =====================================================================
const planetById = id => PLANETS.find(p => p.id === id);
const playable = p => p.missions.filter(m => !m.soon);
const missionDone = m => !!(save.missions[m.id] && save.missions[m.id].done);
const planetComplete = p => playable(p).length > 0 && playable(p).every(missionDone);
const planetUnlocked = p => !p.unlock || planetComplete(planetById(p.unlock.planet));
const missionUnlocked = (p, idx) => idx === 0 || missionDone(p.missions[idx - 1]);
const starsOf = m => (save.missions[m.id] && save.missions[m.id].stars) || 0;
const totalStars = () => PLANETS.reduce((a, p) => a + p.missions.reduce((b, m) => b + starsOf(m), 0), 0);
const fmtTime = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
const diff = () => DIFFICULTY[save.difficulty] || DIFFICULTY.piloto;
// Estatísticas anônimas (GoatCounter); se o contador estiver bloqueado, não faz nada.
function track(path, title) {
  try { if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({ path, title, event: true }); } catch (_) {}
}

// =====================================================================
// Estado geral
// =====================================================================
let mode = 'title';        // title | map | garage | mission | lab | result
let paused = false;
let M = null;              // missão em andamento
let mapPlanet = 'ferrugem';
const $ = id => document.getElementById(id);

function computeParams() {
  if (mode !== 'mission' || !M) return labParams();
  const C = CONFIG, d = diff(), U = UPGRADES, mo = save.upgrades.motor, am = save.upgrades.amortecedores;
  const lim = d.limitMul * (1 + am * U.amortecedores.limitsPerLevel);
  const env = envAt(ship.x, ship.y);
  return {
    g: C.gravity * env.g * (M.mission.pulse ? pulseAt(M.mission.pulse, M.windT).mul : 1),
    thrust: C.thrust * (1 + mo * U.motor.thrustPerLevel),
    lateral: C.lateralThrust * (1 + mo * U.motor.thrustPerLevel),
    mass: 1 + mo * U.motor.massPerLevel + (M.passenger ? C.passengerMass : 0),
    k: C.suspensionK, c: C.suspensionC * (1 + am * U.amortecedores.dampingPerLevel),
    travel: C.legTravel * (1 + am * U.amortecedores.travelPerLevel),
    limVy: C.landMaxVy * lim, limVx: C.landMaxVx * lim, limAng: C.landMaxAngle * lim,
    drag: env.drag, windX: currentWind() * env.wind,
  };
}

// Ambiente no ponto (x, y): gravidade (× CONFIG.gravity), arrasto do ar e fração do vento.
// Em viagens, cada planeta só puxa perto dele e abaixo do topo da atmosfera.
function envAt(x, y) {
  const m = M.mission, tr = m.travel;
  if (!tr) return { g: M.planet.gravityMul, drag: M.planet.drag || 0, wind: 1, space: 0 };
  const A = planetById(tr.from), B = planetById(tr.to);
  const air = smooth01(tr.air[0], tr.air[1], y);
  const wA = (1 - smooth01(tr.leave[0], tr.leave[1], x)) * air, wB = smooth01(tr.arrive[0], tr.arrive[1], x) * air;
  return {
    g: tr.space + (A.gravityMul - tr.space) * wA + (B.gravityMul - tr.space) * wB,
    drag: (A.drag || 0) * wA + (B.drag || 0) * wB,
    wind: wA, space: 1 - Math.max(wA, wB), wA, wB,
  };
}
// Pulso de gravidade: { mul, warn 0..1, low 0..1 }
function pulseAt(p, t) {
  const ph = t % p.period, lowStart = p.period - p.dur, warnStart = lowStart - p.warn;
  const low = ph < lowStart ? 0 : Math.min(smooth01(lowStart, lowStart + 0.3, ph), 1 - smooth01(p.period - 0.3, p.period, ph));
  const warn = ph >= warnStart && ph < lowStart ? (ph - warnStart) / p.warn : 0;
  return { mul: 1 - (1 - p.mul) * low, warn, low };
}
// Gêiser: estado no tempo t
const GEYSER = { warn: 1.3, dur: 1.5, height: 320, accel: 15 };
function geyserAt(g, t) {
  const ph = (t + g.off) % g.period;
  if (ph < GEYSER.warn) return ['warn', ph / GEYSER.warn];
  if (ph < GEYSER.warn + GEYSER.dur) return ['blast', (ph - GEYSER.warn) / GEYSER.dur];
  return ['idle', 0];
}
hooks.extForce = (x, y) => {
  if (mode !== 'mission' || !M || !world.geysers) return null;
  let fy = 0;
  for (const g of world.geysers) {
    if (g.state !== 'blast') continue;
    const dx = Math.abs(x - g.x), h = g.floor - y;
    if (dx > 40 || h < 0 || h > GEYSER.height) continue;
    fy -= GEYSER.accel * (1 - 0.45 * h / GEYSER.height) * (1 - smooth01(24, 40, dx)) * Math.min(1, g.k * 5);
  }
  return fy ? [Math.sin(simTime * 13) * 1.5, fy] : null;
};

function currentWind() {
  if (!M) return 0;
  if (M.ending) return M.mission.wind ? 0.3 * (M.mission.wind.dir || 1) : 0;
  return windAt(M.climax ? M.mission.climax.wind : M.mission.wind, M.windT);
}
// Vento (m/s, + para a direita): constante ou rajadas em ondas (calmaria → subida → pico → descida)
function windAt(w, t) {
  if (!w) return 0;
  if (w.speed != null) return w.speed + Math.sin(t * 1.3) * 0.3;
  const ph = (t % w.period) / w.period, ss = x => x * x * (3 - 2 * x);
  const k = ph < 0.55 ? 0 : ph < 0.65 ? ss((ph - 0.55) / 0.1) : ph < 0.85 ? 1 : ph < 0.95 ? 1 - ss((ph - 0.85) / 0.1) : 0;
  return (w.dir || 1) * (w.calm + (w.peak - w.calm) * k + Math.sin(t * 2.3) * 0.4 * k);
}

// =====================================================================
// Telas
// =====================================================================
function show(screen) {
  for (const el of document.querySelectorAll('.screen')) el.classList.toggle('on', el.id === screen);
}
function resetFx() {
  Object.assign(fx, { zoom: 1, storm: 0, flash: 0, bolt: null, wind: 0, beam: 0, rings: [], dark: 0, pulse: 0, pulseWarn: 0, holo: null, boom: null, crew: null });
  document.body.classList.remove('cine'); chatter(null);
}
function setMode(m) {
  mode = m; paused = false; resetFx();
  document.body.dataset.mode = m;
  closeModal('modalPause');
  if (m !== 'lab') $('panel').classList.remove('open');
  hideMsg(); toast('');
}

function goTitle() {
  setMode('title'); show('scrTitle'); setMusic('title');
  $('btnDiff').textContent = 'Dificuldade: ' + diff().name;
}
function goMap() {
  setMode('map'); show('scrMap'); setMusic('map'); renderMap();
  if (!save.introSeen) { save.introSeen = true; persist(); showRadio(INTRO_RADIO); }
}
function goGarage() { setMode('garage'); show('scrGarage'); renderGarage(); }

// ---------- Mapa ----------
function renderMap() {
  $('mapCredits').textContent = '₡ ' + save.credits;
  $('mapStars').textContent = '★ ' + totalStars();
  const box = $('planets'); box.innerHTML = '';
  for (const p of PLANETS) {
    const un = planetUnlocked(p), st = p.missions.reduce((a, m) => a + starsOf(m), 0);
    const b = document.createElement('button');
    b.className = 'planet' + (p.id === mapPlanet ? ' sel' : '') + (un ? '' : ' locked');
    b.innerHTML = `<span class="orb" style="--c1:${p.theme.planet[0]};--c2:${p.theme.planet[1]}"></span>
      <span class="pname"></span><span class="psub"></span>`;
    b.querySelector('.pname').textContent = p.name;
    b.querySelector('.psub').textContent = un ? `★ ${st}/${p.missions.length * 3}` : '🔒 ' + p.unlock.text;
    b.addEventListener('click', () => { sfx.click(); mapPlanet = p.id; renderMap(); });
    box.appendChild(b);
  }
  const p = planetById(mapPlanet), list = $('missions');
  $('planetTitle').textContent = p.name;
  $('planetBlurb').textContent = p.blurb;
  list.innerHTML = '';
  if (!planetUnlocked(p)) {
    list.innerHTML = '<div class="mlocked"></div>';
    list.firstChild.textContent = 'Bloqueado: ' + p.unlock.text.toLowerCase() + '.';
    return;
  }
  p.missions.forEach((m, idx) => {
    const ok = !m.soon && missionUnlocked(p, idx), rec = save.missions[m.id];
    const b = document.createElement('button');
    b.className = 'mission' + (ok ? '' : ' locked');
    b.innerHTML = `<span class="mnum">${idx + 1}</span><span class="minfo"><span class="mtitle"></span><span class="mtype"></span></span>
      <span class="mstars"></span>`;
    b.querySelector('.mtitle').textContent = m.title;
    b.querySelector('.mtype').textContent = m.soon ? 'Em breve' : !ok ? 'Complete a anterior' :
      (m.travel ? 'VIAGEM' : m.type === 'resgate' ? 'RESGATE' : 'ENTREGA') + (rec && rec.best ? ` · melhor ${fmtTime(rec.best)}` : ` · meta ${fmtTime(m.par)}`);
    b.querySelector('.mstars').innerHTML = [0, 1, 2].map(i => `<i class="${i < starsOf(m) ? 'on' : ''}">★</i>`).join('');
    if (ok) b.addEventListener('click', () => { sfx.click(); startMission(p, m, true); });
    else b.disabled = true;
    list.appendChild(b);
  });
}

// ---------- Garagem ----------
function renderGarage() {
  $('garCredits').textContent = '₡ ' + save.credits;
  const box = $('upgrades'); box.innerHTML = '';
  for (const key of Object.keys(UPGRADES)) {
    const u = UPGRADES[key], lvl = save.upgrades[key], max = u.costs.length, cost = u.costs[lvl];
    const eff = key === 'motor'
      ? `Empuxo +${Math.round(u.thrustPerLevel * 100)}% · massa +${Math.round(u.massPerLevel * 100)}% por nível`
      : `Limites de pouso +${Math.round(u.limitsPerLevel * 100)}% · amortecimento +${Math.round(u.dampingPerLevel * 100)}% · curso +${Math.round(u.travelPerLevel * 100)}% por nível`;
    const card = document.createElement('div'); card.className = 'upg';
    card.innerHTML = `<div class="uhead"><span class="uname"></span><span class="pips">${
      Array.from({ length: max }, (_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('')}</span></div>
      <div class="udesc"></div><div class="ueff"></div><button class="btn primary"></button>`;
    card.querySelector('.uname').textContent = u.name;
    card.querySelector('.udesc').textContent = u.desc;
    card.querySelector('.ueff').textContent = eff;
    const b = card.querySelector('button');
    if (lvl >= max) { b.textContent = 'Nível máximo'; b.disabled = true; }
    else {
      b.textContent = `Nível ${lvl + 1} · ₡ ${cost}`;
      b.disabled = save.credits < cost;
      b.addEventListener('click', () => {
        if (save.credits < cost) return;
        save.credits -= cost; save.upgrades[key]++; persist(); sfx.buy(); renderGarage();
      });
    }
    box.appendChild(card);
  }
}

// ---------- Opções ----------
function openModal(id) { $(id).classList.add('on'); }
function closeModal(id) { $(id).classList.remove('on'); }
function renderOptions() {
  const box = $('diffOpts'); box.innerHTML = '';
  for (const [key, d] of Object.entries(DIFFICULTY)) {
    const b = document.createElement('button');
    b.className = 'opt' + (save.difficulty === key ? ' sel' : '');
    b.innerHTML = '<b></b><span></span>';
    b.querySelector('b').textContent = d.name; b.querySelector('span').textContent = d.desc;
    b.addEventListener('click', () => { save.difficulty = key; persist(); sfx.click(); renderOptions();
      $('btnDiff').textContent = 'Dificuldade: ' + diff().name; });
    box.appendChild(b);
  }
  $('optScheme').textContent = scheme === 'A' ? 'A · Rotação clássica' : 'B · Propulsores direcionais';
  $('optMusic').textContent = save.music ? 'Ligada' : 'Desligada';
  $('optSfx').textContent = save.sfx ? 'Ligados' : 'Desligados';
}
function openOptions() { renderOptions(); openModal('modalOptions'); }
function toggleScheme() {
  scheme = scheme === 'A' ? 'B' : 'A'; save.scheme = scheme; persist();
  if (mode === 'mission' || mode === 'lab') toast(scheme === 'A' ? 'Esquema A · ◀ ▶ giram, ▲ empurra pelo nariz' : 'Esquema B · nave reta, ▲ sobe, ◀ ▶ de lado', 2);
  renderOptions();
}
$('optScheme').addEventListener('click', toggleScheme);
$('optMusic').addEventListener('click', () => { save.music = audioPrefs.music = !save.music; persist(); applyAudioPrefs(); renderOptions(); });
$('optSfx').addEventListener('click', () => { save.sfx = audioPrefs.sfx = !save.sfx; persist(); applyAudioPrefs(); renderOptions(); });
$('optClose').addEventListener('click', () => closeModal('modalOptions'));

// =====================================================================
// Rádio
// =====================================================================
const radio = { lines: null, i: 0, shown: 0, done: null, timer: 0 };
function showRadio(lines, done) {
  if (!lines || !lines.length) { if (done) done(); return; }
  radio.lines = lines; radio.i = 0; radio.done = done || null;
  document.body.classList.add('radio-on');
  radioLine();
}
function radioLine() {
  const [who, text] = radio.lines[radio.i], sp = SPEAKERS[who] || { name: who, role: '', color: '#fff' };
  $('radioName').textContent = sp.name; $('radioRole').textContent = sp.role;
  $('radioBox').style.setProperty('--sp', sp.color);
  radio.text = text; radio.shown = 0;
  $('radioText').textContent = '';
  sfx.radio();
}
function radioUpdate(dt) {
  if (!radio.lines || radio.shown >= radio.text.length) return;
  radio.shown = Math.min(radio.text.length, radio.shown + dt * 55);
  $('radioText').textContent = radio.text.slice(0, Math.floor(radio.shown));
}
function radioAdvance() {
  if (!radio.lines) return;
  if (radio.shown < radio.text.length) { radio.shown = radio.text.length; $('radioText').textContent = radio.text; return; }
  radio.i++;
  if (radio.i >= radio.lines.length) radioClose(); else radioLine();
}
function radioClose() {
  radio.lines = null; document.body.classList.remove('radio-on');
  const d = radio.done; radio.done = null; if (d) d();
}
$('radioBox').addEventListener('click', radioAdvance);
$('radioSkip').addEventListener('click', e => { e.stopPropagation(); radioClose(); });

// =====================================================================
// Mensagens
// =====================================================================
let msgTimer = 0, toastTimer = 0;
function showMsg(big, small, secs, color) {
  $('msgBig').textContent = big; $('msgSmall').textContent = small || '';
  $('msgBig').style.color = color || '#ffffff';
  $('msg').style.opacity = 1; msgTimer = secs || 0;
}
function hideMsg() { $('msg').style.opacity = 0; msgTimer = 0; }
function toast(text, secs = 2) { $('toast').textContent = text; $('toast').style.opacity = text ? 1 : 0; toastTimer = text ? secs : 0; }
const RATING = ['POUSO PERFEITO', 'POUSO BOM', 'POUSO DURO'], RATING_C = ['#4ef08a', '#ffd36b', '#ff9a4a'];

// =====================================================================
// Missão
// =====================================================================
function startMission(planet, mission, withRadio) {
  if (radio.lines) { radio.done = null; radioClose(); }
  setMode('mission'); show(null); setMusic('mission');
  M = { planet, mission, passenger: false, time: 0, timing: false, finished: false, qs: [], boarding: null,
    objectives: [], obj: 0, fuel: 0, fuelMax: 0, hull: 0, hullMax: 0, diff0: save.difficulty };
  buildWorld(mission, planet.theme);
  setupExtras(planet, mission);
  track(`missao-${mission.id}-inicio`, `Missão ${mission.id} iniciada (${mission.title})`);
  const padById = id => world.pads.find(p => p.id === id);
  // route: lista de etapas [tipo, plataforma]: 'pickup' (embarca), 'drop' (desembarca e segue), 'dest' (fim)
  const route = mission.route || [...(mission.type === 'resgate' ? [['pickup', mission.pickup]] : []), ['dest', mission.dest]];
  for (const [kind, id] of route) M.objectives.push({ kind, pad: padById(id) });
  resetAttempt();
  const intro = () => showMsg(mission.title.toUpperCase(), mission.hint || objectiveText(), 0);
  if (withRadio && !save.seen[mission.id]) { save.seen[mission.id] = true; persist(); hideMsg(); showRadio(mission.radio.before, intro); }
  else intro();
}
// Extras do cenário que vivem no jogo (boias, gêiseres, cristais, fundo, tema da viagem)
function setupExtras(planet, mission) {
  world.beacons = (mission.checkpoints || []).map(([x, y]) => ({ x, y, passed: false }));
  world.geysers = (mission.geysers || []).map(([x, period, off]) => ({ x, period, off, floor: groundY(x), height: GEYSER.height, state: 'idle', k: 0 }));
  world.crystals = (mission.crystals || []).map(([x, s]) => ({ x, s }));
  world.wreck = mission.wreck || null;
  // planeta ao fundo: some quando a câmera está nele (só aparece visto do espaço ou do outro planeta)
  world.backdrop = (mission.backdrop || []).map(([id, x, y, r, f]) => { const p = planetById(id), tr = mission.travel;
    const vis = !tr ? null : id === tr.from ? cx => smooth01(tr.leave[0] - 200, tr.leave[1], cx) : id === tr.to ? cx => 1 - smooth01(tr.arrive[0], tr.arrive[1] + 200, cx) : null;
    return { x, y, r, f: f || 0.1, vis, c1: p.theme.planet[0], c2: p.theme.planet[1] }; });
  world.themeAt = null;
  if (mission.travel) {
    const A = planetById(mission.travel.from).theme, B = planetById(mission.travel.to).theme;
    world.themeAt = (x, y) => { const e = envAt(x, y), side = x < (mission.travel.leave[1] + mission.travel.arrive[0]) / 2 ? A : B;
      const ground = mixTheme(SPACE_THEME, side, side === A ? 1 - smooth01(mission.travel.leave[0], mission.travel.leave[1], x) : smooth01(mission.travel.arrive[0], mission.travel.arrive[1], x));
      const sky = mixTheme(SPACE_THEME, side, side === A ? e.wA : e.wB);
      return { ...ground, skyTop: sky.skyTop, skyBottom: sky.skyBottom, star: sky.star }; };
  }
  world.falls = (mission.falls || []).map(([x, period, off]) => ({ x, period, off, state: 'idle' }));
  world.falling = [];
  M.spawn0 = { ...world.spawn };
  M.ocp = null;
  M.cp = 0; M.cpTime = 0; M.talkDone = new Set(); M.talkQ = [];
}
function resetAttempt(fromStart = true) {
  const d = diff();
  if (fromStart) M.ocp = null;
  if (fromStart || (!M.cp && !M.ocp)) { M.cp = 0; M.cpTime = 0; world.spawn = { ...M.spawn0 }; for (const b of world.beacons) b.passed = false; }
  else if (M.ocp) { const p = M.ocp.pad; world.spawn = { x: (p.x1 + p.x2) / 2, y: p.y - 14, pad: p }; }
  else { const b = world.beacons[M.cp - 1]; world.spawn = { x: b.x, y: b.y, pad: null }; }
  const oc = M.ocp;
  Object.assign(M, { passenger: !!M.mission.aboard, time: oc ? oc.time : M.cp ? M.cpTime : 0, timing: false, finished: false, qs: oc ? oc.qs.slice() : [], boarding: null,
    obj: oc ? oc.obj : 0, boards: oc ? oc.boards : 0, drops: oc ? oc.drops : 0, windT: 0, climax: null, ending: null, reactor: null,
    pulseState: null, talkQ: [] });
  world.falling = []; for (const f of world.falls || []) f.state = 'idle';
  for (const o of world.obstacles) o.gone = false;
  for (const p of world.pads) p.gone = false;
  resetFx(); if (mode === 'mission') setMusic('mission');
  M.fuelMax = M.mission.fuel * d.fuelMul; M.fuel = M.fuelMax;
  M.hull = M.hullMax = d.hullHits;
  P = computeParams(); placeShip(); snapCamera();
  if (M.mission.travel) { fx.zoom = 1 - 0.3 * envAt(ship.x, ship.y).space; snapCamera(); }
  updateObjective();
}
const savedPoint = () => M && (M.ocp || M.cp);
function restart(fromStart = false) {
  if (mode === 'mission') { resetAttempt(fromStart);
    if (M.ocp) showMsg(M.ocp.pad.label || 'PONTO SALVO', 'Recomeçando daqui · ' + objectiveText(), 0);
    else showMsg(M.cp ? `BOIA ${M.cp}` : 'PRONTO', M.cp ? 'Recomeçando da última boia' : (M.mission.hint || objectiveText()), 0); }
  else if (mode === 'lab') { P = labParams(); placeShip(); snapCamera(); fuelUsed = 0; showMsg('PRONTO', 'Acione qualquer comando para começar', 0); }
}
const curObj = () => M && M.objectives[M.obj];
function objectiveText() {
  const o = curObj(); if (!o) return '';
  const name = o.pad.label || 'plataforma marcada';
  if (o.kind === 'pickup') return `Busque ${M.mission.passenger}: pouse em ${name}`;
  if (o.kind === 'drop') return `Leve ${M.mission.passenger} até ${name}`;
  return M.passenger ? `Leve ${M.mission.passenger} até ${name}` : `Entregue em ${name}`;
}
function updateObjective() { $('obj').textContent = M && !M.finished ? objectiveText() : ''; }

function missionStep(dt) {
  if (M.timing) M.time += dt;
  M.windT += dt;
  fx.wind = computeParams().windX;
  sceneStep(dt);
  if (M.climax) climaxStep(dt);
  if (M.ending) { endingStep(dt); return; }
  // combustível
  if (isFinite(M.fuelMax) && shipState !== 'crashed') {
    const before = M.fuel;
    M.fuel -= ((ship.main ? CONFIG.fuelRate : 0) + (ship.latL || ship.latR ? CONFIG.lateralFuelRate : 0)) * dt;
    if (M.fuel <= 0) { M.fuel = 0; if (before > 0) toast('Sem combustível!', 2.5); }
  }
  // embarque
  const o = curObj();
  if (M.boarding != null && o && shipState === 'landed' && landedPad === o.pad) {
    M.boarding += dt;
    if (M.boarding >= CONFIG.boardTime) {
      const m = M.mission, up = m.passengerUp || m.passenger.toUpperCase();
      M.boarding = null; M.obj++; sfx.board();
      if (o.kind === 'pickup') {
        M.passenger = true; M.boards++;
        showMsg(`${up} A BORDO`, objectiveText(), 2.2, '#4ef08a');
        talk('board'); talk('board' + M.boards);
        if (m.reactor && M.boards === m.reactor.after) { M.reactor = m.reactor.time; sfx.alarm(); }
      } else {
        M.passenger = false; M.drops++;
        M.ocp = { pad: o.pad, obj: M.obj, time: M.time, qs: M.qs.slice(), boards: M.boards, drops: M.drops };
        showMsg(`${up} EM SEGURANÇA`, objectiveText(), 2.2, '#4ef08a');
        talk('drop' + M.drops);
      }
      updateObjective();
      if (m.climax) startClimax();
    }
  }
  // reator em contagem regressiva
  if (M.reactor != null && !M.finished && shipState !== 'crashed') {
    const before = M.reactor; M.reactor -= dt;
    if (Math.floor(before) !== Math.floor(M.reactor) && M.reactor < 10) sfx.alarm(true);
    if (M.reactor <= 0) { M.reactor = 0; reactorBlast(); crash('O reator da nave alienígena explodiu'); }
  }
}

// ---------- Cenário vivo: boias, falas, gêiseres, pulsos, escuridão, zoom ----------
function talk(key) {
  for (const [k, who, text] of M.mission.talk || []) if (k === key && !M.talkDone.has(k + text)) { M.talkDone.add(k + text); M.talkQ.push([who, text]); }
}
function sceneStep(dt) {
  const m = M.mission, flying = shipState === 'flying' || shipState === 'landed';
  // falas por tempo e posição
  for (const [k] of m.talk || []) {
    if (typeof k === 'number' && M.timing && M.time >= k) talk(k);
    else if (typeof k === 'string' && k.startsWith('x:') && flying && ship.x >= +k.slice(2)) talk(k);
  }
  const o = curObj();
  if (o && o.kind === 'dest' && flying && !M.finished && Math.hypot((o.pad.x1 + o.pad.x2) / 2 - ship.x, o.pad.y - ship.y) / CONFIG.pxPerMeter < 45) talk('near');
  if (M.talkQ.length && chatterTimer <= 0 && !M.finished) chatter(M.talkQ.shift());
  // boias
  const b = world.beacons[M.cp];
  if (b && flying && shipState !== 'crashed' && ship.x >= b.x) {
    b.passed = true; M.cp++; M.cpTime = M.time; sfx.checkpoint();
    if (isFinite(M.fuelMax)) M.fuel = M.fuelMax;
    toast(`Boia ${M.cp}/${world.beacons.length} · tanque cheio`, 2);
    talk('cp' + M.cp);
  }
  // gêiseres
  for (const g of world.geysers) {
    const [st, k] = geyserAt(g, M.windT), near = Math.abs(ship.x - g.x) < 320 && Math.abs(ship.y - g.floor) < 400;
    if (st !== g.state) {
      if (st === 'warn' && near) { sfx.bubble(); if (flying) talk('geyser'); }
      if (st === 'blast' && near) sfx.geyser(clamp(1 - Math.abs(ship.x - g.x) / 600, 0.25, 1));
    }
    g.state = st; g.k = k;
    if (st === 'warn' && Math.random() < 0.25) emit({ t: 'steam', x: g.x + rand(-12, 12), y: g.floor - 2, vx: rand(-8, 8), vy: rand(-30, -10), life: 0.7, max: 0.7, size: rand(1.5, 3) });
    if (st === 'blast') for (let i = 0; i < 3; i++) { const l = rand(0.6, 1.2);
      emit({ t: 'steam', x: g.x + rand(-10, 10), y: g.floor - 4, vx: rand(-25, 25), vy: rand(-330, -200), life: l, max: l, size: rand(4, 8) }); }
  }
  // pulsos de gravidade
  if (m.pulse) {
    const p = pulseAt(m.pulse, M.windT);
    fx.pulse = p.low; fx.pulseWarn = p.warn;
    const st = p.low > 0.05 ? 'low' : p.warn > 0 ? 'warn' : 'idle';
    if (st !== M.pulseState) {
      if (st === 'warn') sfx.pulse(m.pulse.warn);
      if (st === 'low' && flying) talk('pulse');
      M.pulseState = st;
    }
  }
  // escuridão
  if (m.dark) fx.dark = m.dark.from != null ? m.dark.max * smooth01(m.dark.from, m.dark.to, ship.x)
    : m.dark.fromY != null ? m.dark.max * smooth01(m.dark.fromY, m.dark.toY, ship.y) : m.dark.max;
  if (typeof m.talk === 'object') for (const [k] of m.talk) if (typeof k === 'string' && k.startsWith('y:') && flying && ship.y >= +k.slice(2)) talk(k);
  fallStep(dt, flying);
  // nave alienígena morrendo: faíscas no casco (mais com o reator crítico)
  if (m.sparks && !M.ending) {
    const rate = M.reactor != null ? 0.5 : 0.12;
    for (const h of world.obstacles) if (h.kind === 'hull' && h.style === 'alien' && Math.random() < rate) {
      const v = h.poly[(Math.random() * h.poly.length) | 0], l = rand(0.3, 0.8), a = rand(0, TAU);
      emit({ t: 'spark', x: v[0], y: v[1], vx: Math.cos(a) * rand(30, 140), vy: Math.sin(a) * rand(30, 140), life: l, max: l, size: rand(1.5, 3) });
    }
  }
  // viagem: a câmera abre no espaço
  if (m.travel && !M.ending) fx.zoom += (1 - 0.3 * envAt(ship.x, ship.y).space - fx.zoom) * (1 - Math.exp(-dt * 0.8));
}

// ---------- Desabamento: pedras que caem das paredes (com aviso de poeira) ----------
const FALL = { warn: 1.2 };
function fallStep(dt, flying) {
  const m = M.mission; if (!world.falls.length) return;
  const top = m.fallsTop ?? 300, g = P.g * CONFIG.pxPerMeter;
  const active = m.fallsFromY == null || ship.y > m.fallsFromY;   // só desaba com a nave dentro do cânion
  for (const f of world.falls) {
    const ph = (M.windT + f.off) % f.period, st = ph < FALL.warn ? 'warn' : 'idle', near = active && Math.abs(ship.x - f.x) < 650;
    if (st !== f.state) {
      if (st === 'warn' && near) { sfx.crack(); if (flying) talk('rock'); }
      if (st === 'idle' && near) world.falling.push({ x: f.x + rand(-10, 10), y: top, vy: 40, r: rand(13, 19), seed: (Math.random() * 1e6) | 0, rot: 0 });
      f.state = st;
    }
    if (st === 'warn' && near && Math.random() < 0.5) emit({ t: 'steam', x: f.x + rand(-14, 14), y: top + rand(0, 20), vx: rand(-10, 10), vy: rand(60, 140), life: 0.8, max: 0.8, size: rand(1, 2.5) });
  }
  for (let i = world.falling.length - 1; i >= 0; i--) {
    const r = world.falling[i];
    r.vy += g * dt; r.y += r.vy * dt; r.rot += dt * 3;
    let hit = r.y + r.r >= groundY(r.x);
    for (const o of world.obstacles) if (!hit && o.kind !== 'slab' && pointInPoly(r.x, r.y + r.r, o.poly)) hit = true;
    const ds = Math.hypot(r.x - ship.x, r.y - ship.y);
    if (shipState !== 'crashed' && shipState !== 'ready' && !M.finished && ds < r.r + 12) {
      world.falling.splice(i, 1); shatter(r);
      if (!hooks.absorbHit(3)) crash('Atingido por uma pedra');
      continue;
    }
    if (hit) { world.falling.splice(i, 1); shatter(r); if (Math.abs(r.x - ship.x) < 500) { sfx.thud(); shake = Math.max(shake, 0.25); } }
  }
}
function shatter(r) {
  for (let k = 0; k < 10; k++) { const a = rand(Math.PI, TAU), sp = rand(40, 160), l = rand(0.6, 1.4);
    emit({ t: 'debris', x: r.x, y: r.y + r.r * 0.5, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: l, max: l, size: rand(2, 5), rot: rand(0, TAU), vr: rand(-10, 10) }); }
  for (let k = 0; k < 6; k++) { const l = rand(0.6, 1.2); emit({ t: 'smoke', x: r.x + rand(-8, 8), y: r.y + r.r, vx: rand(-40, 40), vy: rand(-30, -5), life: l, max: l, size: rand(5, 9) }); }
}
function reactorBlast() {
  const h = world.obstacles.filter(o => o.kind === 'hull' && o.style === 'alien');
  const pts = h.flatMap(o => o.poly), cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  fx.boom = { x: cx, y: cy, t: 0 }; fx.flash = 1; shake = 1; sfx.boom();
  for (const o of h) o.gone = true;
  const xs = pts.map(p => p[0]); for (const p of world.pads) if (p.float && p.x1 > Math.min(...xs) && p.x2 < Math.max(...xs)) p.gone = true;
  for (let k = 0; k < 80; k++) { const v = pts[(Math.random() * pts.length) | 0], a = rand(0, TAU), sp = rand(40, 260), l = rand(1.5, 4);
    emit({ t: 'debris', x: v[0], y: v[1], vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: l, max: l, size: rand(3, 8), rot: rand(0, TAU), vr: rand(-6, 6) }); }
}

hooks.onStart = () => { if (mode === 'mission') M.timing = true; hideMsg(); };
hooks.onCrash = reason => {
  if (M) M.timing = false;
  shake = 1; sfx.explosion();
  showMsg('EXPLODIU', reason + (M && M.ocp ? ' — R, espaço ou toque: volta ao ponto salvo' : M && M.cp ? ' — R, espaço ou toque: volta à última boia' : ' — R, espaço ou toque para tentar de novo'), 0, '#ff5a5a');
};
hooks.absorbHit = speed => {
  if (mode !== 'mission') return false;
  if (invuln > 0) return true;
  if (M.hull > 0 && speed <= CONFIG.lightHitSpeed) {
    M.hull--; invuln = 0.8; shake = 0.45; sfx.bump();
    toast(M.hull ? `Casco danificado · aguenta mais ${M.hull} batida` : 'Casco no limite · a próxima batida explode', 2.5);
    return true;
  }
  return false;
};
hooks.onTakeoff = pad => {
  if (mode === 'mission' && M.boarding != null) { M.boarding = null; M.qs.pop(); toast('Embarque interrompido: fique parado na plataforma', 2.5); }
};
hooks.onLand = (pad, q, st, quiet) => {
  const ratingMsg = () => showMsg(RATING[q], `toque: vert ${st.vy.toFixed(1)} m/s · horiz ${st.vx.toFixed(1)} m/s · ${st.ang.toFixed(0)}°`, 2, RATING_C[q]);
  if (mode === 'lab') { if (!quiet) { ratingMsg(); sfx.land(q); } return; }
  if (M.finished) return;
  if (isFinite(M.fuelMax) && M.fuel < M.fuelMax - 0.5) { M.fuel = M.fuelMax; sfx.refuel(); toast('Tanque cheio', 1.5); }
  const o = curObj();
  if (o && o.pad === pad) {
    M.qs.push(q); sfx.land(q);
    if (o.kind === 'pickup' || o.kind === 'drop') { M.boarding = 0; showMsg(RATING[q], o.kind === 'pickup' ? (M.mission.boardText || 'Embarcando... fique parado') : 'Desembarcando... fique parado', 2, RATING_C[q]); }
    else finishMission();
  } else if (!quiet) { ratingMsg(); sfx.land(q); }
};

function finishMission() {
  M.finished = true; M.timing = false; updateObjective();
  const m = M.mission, d = diff();
  track(`missao-${m.id}-concluida`, `Missão ${m.id} concluída (${m.title})`);
  const smooth = M.qs.every(q => q <= 1);
  const stars = 1 + (smooth ? 1 : 0) + (smooth && M.time <= m.par ? 1 : 0);
  const prev = save.missions[m.id] || { done: false, stars: 0, best: 0 };
  const lines = [];
  let pay;
  if (!prev.done) { pay = m.base + m.starBonus * stars; lines.push(['Pagamento da missão', m.base], [`Bônus ${stars} ★`, m.starBonus * stars]); }
  else {
    const extra = Math.max(0, stars - prev.stars), rep = Math.round(m.base * REPLAY_BASE_FRACTION);
    pay = m.starBonus * extra + rep;
    lines.push(['Repetição (20% da base)', rep]); if (extra) lines.push([`Estrelas novas (${extra})`, m.starBonus * extra]);
  }
  const total = Math.round(pay * d.creditMul);
  if (d.creditMul !== 1) lines.push([`${d.name} ×${d.creditMul}`, total - pay]);
  const wasComplete = planetComplete(M.planet);
  save.missions[m.id] = { done: true, stars: Math.max(prev.stars, stars), best: prev.best ? Math.min(prev.best, M.time) : M.time };
  save.credits += total; persist();
  const unlocked = !wasComplete && planetComplete(M.planet) ? PLANETS.filter(p => p.unlock && p.unlock.planet === M.planet.id) : [];
  const result = { ending: m.chapterEnd && !prev.done ? m.chapterEnd : null, stars, smooth, time: M.time, par: m.par, qs: M.qs.slice(), lines, total, unlocked, newBest: !prev.best || M.time < prev.best,
    mid: m.id, diff: save.difficulty, rankOk: M.diff0 === save.difficulty };
  const afterRadio = !save.seen[m.id + ':after'];
  const toResult = () => {
    if (mode !== 'mission') return;
    hideMsg();
    if (afterRadio) { save.seen[m.id + ':after'] = true; persist(); showRadio(m.radio.after, () => showResult(result)); }
    else showResult(result);
  };
  if (m.ending) { playEnding(toResult); return; }
  stingVictory();
  showMsg('MISSÃO CUMPRIDA', '', 0, '#4ef08a');
  setTimeout(toResult, 1400);
}

// ---------- Clímax (tempestade) e cena final ----------
function chatter(line) {
  const el = $('chatter');
  if (!line) { el.classList.remove('on'); chatterTimer = 0; return; }
  const [who, text] = line, sp = SPEAKERS[who] || { name: who, color: '#fff' };
  $('chName').textContent = sp.name; $('chName').style.color = sp.color; $('chText').textContent = text;
  el.style.setProperty('--sp', sp.color); el.classList.add('on'); sfx.radio();
  chatterTimer = 2.2 + text.length * 0.05;
}
let chatterTimer = 0;
// A fala em voo nunca fica na frente da nave: se a nave estiver atrás da caixa, ela troca de lado (cima/baixo).
function dodgeChatter() {
  const el = $('chatter'); if (!el.classList.contains('on')) return;
  const sc = effScale(), sx = (ship.x - cam.x) * sc / dpr + innerWidth / 2, sy = (ship.y - cam.y) * sc / dpr + innerHeight / 2;
  const dist = () => { const r = el.getBoundingClientRect(), m = 28;
    if (sx < r.left - m || sx > r.right + m) return 1e9;
    return sy < r.top ? r.top - sy : sy > r.bottom ? sy - r.bottom : -1; };
  const d0 = dist(); if (d0 > 28) return;
  el.classList.toggle('alt');
  if (dist() < d0) el.classList.toggle('alt');      // o outro lado é pior: volta
}
function startClimax() {
  M.climax = { t: 0, next: 0, near: false, bolt: 1.5 };
  setMusic('climax'); fx.flash = 0.8; sfx.thunder(0.2); shake = Math.max(shake, 0.35);
}
function climaxStep(dt) {
  const c = M.climax, data = M.mission.climax;
  c.t += dt;
  if (!M.ending) fx.storm = Math.min(1, fx.storm + dt * 0.6);
  if (M.finished) return;
  if (c.next < data.during.length && c.t >= data.during[c.next][0]) { const [, who, text] = data.during[c.next++]; chatter([who, text]); }
  const o = curObj();
  if (!c.near && o && Math.hypot((o.pad.x1 + o.pad.x2) / 2 - ship.x, o.pad.y - ship.y) / CONFIG.pxPerMeter < 45) { c.near = true; chatter(data.near); }
  c.bolt -= dt;
  if (c.bolt <= 0) {
    c.bolt = rand(2.5, 5.5);
    const x0 = cam.x + rand(-350, 350), gy = groundY(x0), pts = [[x0, cam.y - 600]];
    let x = x0, y = cam.y - 600; while (y < gy) { y += rand(25, 55); x += rand(-30, 30); pts.push([x, Math.min(y, gy)]); }
    fx.bolt = { pts, life: 0.35 }; fx.flash = 1; sfx.thunder(rand(0.15, 0.8));
  }
}
const ENDINGS = {
  // M6: feixe da antena
  sinal: {
    start(e) { e.mast = world.obstacles.find(o => o.kind === 'mast'); e.ring = 0; e.beep = 0;
      if (e.mast) { fx.beamX = e.mast.x; fx.beamY = e.mast.top - 4; } },
    step(e, dt) {
      fx.storm = Math.max(0, fx.storm - dt * 0.8);
      if (e.t > 0.8) fx.zoom += (0.5 - fx.zoom) * (1 - Math.exp(-dt * 1.1));
      if (e.t > 1.8 && e.mast) {
        fx.beam = Math.min(1, fx.beam + dt * 1.2);
        e.ring -= dt; if (e.ring <= 0) { e.ring = 0.6; fx.rings.push({ r: 8, h: 0 }); }
        e.beep -= dt; if (e.beep <= 0) { e.beep = 1.3; sfx.signal(); }
      }
      for (const r of fx.rings) { r.r += 110 * dt; r.h += 60 * dt; }
      fx.rings = fx.rings.filter(r => r.r < 260);
      if (e.t > 3.0 && !e.msg) { e.msg = true; showMsg('SINAL RECEBIDO', 'Não é ruído. É uma mensagem.', 0, '#9fe8ff'); }
      return e.t > 7.5;
    },
    finish(e) { if (e.mast) fx.beam = 1; },
    camera(e) { return e.mast ? [lerp(ship.x, e.mast.x, 0.5), Math.min(ship.y, e.mast.top) - 60] : null; },
  },
  // M10: a estrutura projeta a história da civilização
  estrutura: {
    start(e) { const p = landedPad || world.pads[world.pads.length - 1]; fx.holo = { t: 0, x: (p.x1 + p.x2) / 2, y: p.y }; e.lines = 0; e.beep = 0.5; },
    step(e, dt) {
      fx.holo.t = e.t; fx.dark = Math.max(0.35, fx.dark - dt * 0.2);
      fx.zoom += (0.62 - fx.zoom) * (1 - Math.exp(-dt * 1.0));
      const L = M.mission.holoLines || [];
      if (e.lines < L.length && e.t >= L[e.lines][0]) { const [, who, text] = L[e.lines++]; chatter([who, text]); }
      e.beep -= dt; if (e.beep <= 0) { e.beep = 2.2; sfx.signal(); }
      if (!e.blast && e.t > 4.4) { e.blast = true; shake = 0.7; fx.flash = 0.9; sfx.thunder(0); }
      return e.t > 11.5;
    },
    finish() { chatter(null); },
    camera(e) { return [fx.holo.x, fx.holo.y - 150]; },
  },
  // M11: a nave alienígena explode atrás do cargueiro; a tripulação de luz no convés
  resgate: {
    start(e) {
      e.pad = landedPad; const h = world.obstacles.filter(o => o.kind === 'hull' && o.style === 'alien'), pts = h.flatMap(o => o.poly);
      e.ax = pts.reduce((a, p) => a + p[0], 0) / pts.length; e.ay = pts.reduce((a, p) => a + p[1], 0) / pts.length;
      M.reactor = null;
    },
    step(e, dt) {
      fx.zoom += ((e.t < 4.4 ? 0.42 : 1.15) - fx.zoom) * (1 - Math.exp(-dt * (e.t < 4.4 ? 2.5 : 0.9)));
      if (!e.boom && e.t > 1.6 && !world.obstacles.some(o => o.gone)) { e.boom = true; reactorBlast(); }
      if (fx.boom) fx.boom.t += dt;
      if (!e.crew && e.t > 4.8) { e.crew = true; fx.crew = { x: (e.pad.x1 + e.pad.x2) / 2, y: e.pad.y, t: 0, n: 6 }; sfx.board(); }
      if (fx.crew) fx.crew.t += dt;
      if (!e.msg && e.t > 7.2) { e.msg = true; showMsg('RESGATE COMPLETO', 'Os últimos de um povo antigo. A salvo.', 0, '#9fe8ff'); }
      return e.t > 11.5;
    },
    finish() {},
    camera(e) { const k = e.t < 4.4 ? 0.55 : 0; return [lerp((e.pad.x1 + e.pad.x2) / 2, e.ax, k), e.pad.y - (e.t < 4.4 ? 80 : 30)]; },
  },
};
function playEnding(done) {
  M.ending = { t: 0, done, fired: false, kind: ENDINGS[M.mission.ending] };
  hideMsg(); toast('');
  document.body.classList.add('cine'); chatter(null); setMusic('ending');
  M.ending.kind.start(M.ending);
}
function endingStep(dt) {
  const e = M.ending; e.t += dt;
  if (e.kind.step(e, dt)) finishEnding();
}
function finishEnding() {
  const e = M && M.ending; if (!e || e.fired) return;
  e.fired = true; hideMsg();
  e.kind.finish(e);
  e.done();
}
function endingCamera() {
  const e = M.ending; return e ? e.kind.camera(e) : null;
}

// ---------- Resultado ----------
let lastResult = null;
function showResult(r) {
  lastResult = r;
  setMode('result'); show('scrResult'); setMusic('map');
  $('resTitle').textContent = M.mission.title;
  const crit = ['Pousou', 'Pouso suave', `Tempo ≤ ${fmtTime(r.par)}`];
  $('resStars').innerHTML = crit.map((c, i) => `<div class="rstar ${i < r.stars ? 'on' : ''}" style="--d:${0.25 + i * 0.35}s"><i>★</i><span></span></div>`).join('');
  [...$('resStars').children].forEach((el, i) => el.querySelector('span').textContent = crit[i]);
  for (let i = 0; i < r.stars; i++) setTimeout(() => sfx.star(i), (250 + i * 350));
  $('resStats').innerHTML = '';
  const addStat = (k, v) => { const d = document.createElement('div'); d.innerHTML = '<span></span><b></b>';
    d.firstChild.textContent = k; d.lastChild.textContent = v; $('resStats').appendChild(d); };
  addStat('Tempo', fmtTime(r.time) + (r.newBest ? ' · recorde' : ''));
  addStat('Meta', fmtTime(r.par));
  addStat('Pouso', r.qs.map(q => ['perfeito', 'bom', 'duro'][q]).join(' + '));
  const cb = $('resCredits'); cb.innerHTML = '';
  for (const [k, v] of r.lines) { const d = document.createElement('div'); d.innerHTML = '<span></span><b></b>';
    d.firstChild.textContent = k; d.lastChild.textContent = '+₡ ' + v; cb.appendChild(d); }
  const tot = document.createElement('div'); tot.className = 'tot'; tot.innerHTML = '<span>Total</span><b>+₡ 0</b>'; cb.appendChild(tot);
  let shown = 0; const step = Math.max(1, Math.round(r.total / 25));
  const iv = setInterval(() => { shown = Math.min(r.total, shown + step); tot.lastChild.textContent = '+₡ ' + shown; if (shown % (step * 3) === 0) sfx.credit();
    if (shown >= r.total) clearInterval(iv); }, 40);
  $('resUnlock').textContent = r.unlocked.length ? r.unlocked.map(p => p.name).join(', ') + ' desbloqueado!' : '';
  if (r.unlocked.length) mapPlanet = r.unlocked[0].id;
  resultRank(r);
}

// ---------- Ranking mundial ----------
const allMissions = () => PLANETS.flatMap(p => playable(p).map(m => ({ p, m })));
const rankEntry = (pos, e, mine) => {
  const li = document.createElement('li'); if (mine) li.className = 'me';
  li.innerHTML = '<span class="rp"></span><span class="rn"></span><span class="rt"></span>';
  li.children[0].textContent = pos + 'º'; li.children[1].textContent = e.n; li.children[2].textContent = fmtTime(e.t);
  return li;
};
const rkMsg = (box, html) => { const d = document.createElement('div'); d.className = 'rkmsg'; d.innerHTML = html; box.appendChild(d); return d; };
let rankSeq = 0;
async function resultRank(r) {
  const box = $('resRank'), seq = ++rankSeq; box.innerHTML = '';
  const dname = DIFFICULTY[r.diff].name;
  if (!r.rankOk) { rkMsg(box, 'Dificuldade trocada durante a missão: este tempo não vale para o ranking.'); return; }
  const status = rkMsg(box, 'Consultando o ranking mundial...');
  let list;
  try { list = await RANK.top(r.mid, r.diff); } catch (_) { if (seq === rankSeq) status.textContent = 'Ranking mundial indisponível agora (sem conexão?).'; return; }
  if (seq !== rankSeq || mode !== 'result') return;
  const place = RANK.placeOf(list, r.time);
  const viewBtn = (myId) => { const b = document.createElement('button'); b.className = 'btn small'; b.textContent = 'Ver ranking';
    b.addEventListener('click', () => { sfx.click(); openRank(r.mid, r.diff, myId); }); box.appendChild(b); };
  if (!place) { status.innerHTML = `Seu tempo não entrou no top ${RANK.SIZE} de ${dname}. O ${RANK.SIZE}º lugar fez <b></b>.`;
    status.querySelector('b').textContent = fmtTime(list[list.length - 1].t); viewBtn(null); return; }
  status.innerHTML = `Seu tempo fica em <b>${place}º lugar</b> no ranking mundial (${dname})!`;
  const form = document.createElement('form'); form.className = 'rkform';
  form.innerHTML = '<input id="rkName" type="text" maxlength="14" autocomplete="nickname" placeholder="Seu nome de piloto"><button class="btn primary small" type="submit">Salvar</button>';
  box.appendChild(form);
  const input = form.querySelector('input'), btn = form.querySelector('button');
  input.value = save.playerName || '';
  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    const name = RANK.cleanName(input.value);
    if (!name) { status.textContent = 'Nome inválido: use de 2 a 14 letras ou números, sem palavrões.'; input.focus(); return; }
    save.playerName = name; persist();
    btn.disabled = input.disabled = true; status.textContent = 'Salvando...';
    try {
      const id = await RANK.submit(r.mid, r.diff, name, r.time);
      if (seq !== rankSeq) return;
      form.remove(); status.innerHTML = 'Recorde salvo no ranking mundial!'; sfx.star(2); viewBtn(id);
    } catch (_) { if (seq !== rankSeq) return; btn.disabled = input.disabled = false; status.textContent = 'Não foi possível salvar agora. Tente de novo.'; }
  });
}

const rk = { mid: null, diff: null, mine: null, seq: 0 };
function openRank(mid, diff, mine) {
  const sel = $('rkMission');
  if (!sel.options.length) for (const { p, m } of allMissions()) {
    const o = document.createElement('option'); o.value = m.id; o.textContent = `${p.name} · ${m.title}`; sel.appendChild(o); }
  Object.assign(rk, { mid: mid || rk.mid || allMissions()[0].m.id, diff: diff || save.difficulty, mine: mine || null });
  openModal('modalRank'); renderRank();
}
async function renderRank() {
  $('rkMission').value = rk.mid;
  const tabs = $('rkTabs'); tabs.innerHTML = '';
  for (const [k, d] of Object.entries(DIFFICULTY)) {
    const b = document.createElement('button'); b.className = 'btn small' + (k === rk.diff ? ' sel' : ''); b.textContent = d.name;
    b.addEventListener('click', () => { sfx.click(); rk.diff = k; rk.mine = null; renderRank(); }); tabs.appendChild(b);
  }
  const ol = $('rkList'), seq = ++rk.seq;
  const note = t => { ol.innerHTML = '<li class="rkempty"></li>'; ol.firstChild.textContent = t; };
  note('Carregando...');
  try {
    const list = await RANK.top(rk.mid, rk.diff);
    if (seq !== rk.seq) return;
    if (!list.length) return note('Ninguém no ranking ainda. Seja o primeiro!');
    ol.innerHTML = ''; list.forEach((e, i) => ol.appendChild(rankEntry(i + 1, e, e.id === rk.mine)));
  } catch (_) { if (seq === rk.seq) note('Ranking indisponível agora (sem conexão?).'); }
}
$('rkMission').addEventListener('change', e => { rk.mid = e.target.value; rk.mine = null; renderRank(); });
$('rkClose').addEventListener('click', () => { sfx.click(); closeModal('modalRank'); });
$('mapRank').addEventListener('click', () => { sfx.click(); openRank(null, null, null); });
$('resAgain').addEventListener('click', () => { sfx.click(); startMission(M.planet, M.mission, false); });
$('resNext').addEventListener('click', () => { sfx.click(); if (lastResult && lastResult.ending) goEnd(lastResult.ending); else goMap(); });
function goEnd(ce) {
  setMode('end'); show('scrEnd'); setMusic('title');
  if (ce.credits) track('jogo-zerado', 'Jogo zerado (créditos finais)');
  $('endKicker').textContent = ce.kicker; $('endTitle').textContent = ce.title; $('endTxt').textContent = ce.text;
  const cr = $('endCredits'); cr.innerHTML = ''; cr.style.display = ce.credits ? '' : 'none';
  if (ce.credits) { const roll = document.createElement('div'); roll.className = 'roll';
    for (const [k, v] of ce.credits) { const d = document.createElement('div'); d.innerHTML = '<span></span><b></b>';
      d.firstChild.textContent = k; d.lastChild.textContent = v; roll.appendChild(d); }
    cr.appendChild(roll); if (save.music) setMusic('title'); }
  const max = PLANETS.reduce((a, p) => a + p.missions.length * 3, 0);
  $('endStars').textContent = `★ ${totalStars()} de ${max}`;
}
$('endBack').addEventListener('click', () => { sfx.click(); goMap(); });

// =====================================================================
// Laboratório
// =====================================================================
let fuelUsed = 0;
function startLab() {
  setMode('lab'); show(null); setMusic(null); M = null;
  buildWorld(labWorldDef(), LAB_THEME);
  restart();
}

// =====================================================================
// Pausa
// =====================================================================
function pause(on) {
  if (mode !== 'mission' || (M && M.finished)) return;
  paused = on; on ? openModal('modalPause') : closeModal('modalPause');
  $('pRestart').textContent = M && M.ocp ? 'Voltar ao ponto salvo' : M && M.cp ? 'Voltar à última boia' : 'Recomeçar';
  $('pFromStart').style.display = savedPoint() ? '' : 'none';
}
$('btnPause').addEventListener('click', e => { e.currentTarget.blur(); pause(true); });
$('pContinue').addEventListener('click', () => pause(false));
$('pRestart').addEventListener('click', () => { pause(false); restart(); });
$('pFromStart').addEventListener('click', () => { pause(false); restart(true); });
$('pOptions').addEventListener('click', openOptions);
$('pMap').addEventListener('click', () => { pause(false); goMap(); });

// =====================================================================
// Entrada
// =====================================================================
const keys = new Set(), touchHeld = { up: false, left: false, right: false };
const KEYMAP = { ArrowUp: 'up', KeyW: 'up', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
const NONE = { up: false, left: false, right: false };
function gameInput() {
  if (radio.lines || paused || (M && M.finished && mode === 'mission')) return NONE;
  const i = { up: keys.has('up') || touchHeld.up, left: keys.has('left') || touchHeld.left, right: keys.has('right') || touchHeld.right };
  if (mode === 'mission' && M.fuel <= 0) { i.up = false; if (scheme === 'B') i.left = i.right = false; }
  return i;
}
const playing = () => mode === 'mission' || mode === 'lab';

addEventListener('keydown', e => {
  ensureAudio();
  const ae = document.activeElement;
  if (ae && (ae.type === 'text' || ae.tagName === 'SELECT')) { if (e.code === 'Escape') ae.blur(); return; }
  if (ae && ae.tagName === 'INPUT' && KEYMAP[e.code]) ae.blur();
  if (mode === 'mission' && M && M.ending && !M.ending.fired && (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape')) { e.preventDefault(); finishEnding(); return; }
  if (radio.lines) {
    if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); if (!e.repeat) radioAdvance(); }
    else if (e.code === 'Escape') radioClose();
    return;
  }
  if (KEYMAP[e.code]) { keys.add(KEYMAP[e.code]); if (playing()) e.preventDefault(); return; }
  if (e.repeat) return;
  if (e.code === 'Escape') {
    if ($('modalRank').classList.contains('on')) closeModal('modalRank');
    else if ($('modalOptions').classList.contains('on')) closeModal('modalOptions');
    else if (mode === 'mission') pause(!paused);
    return;
  }
  if (e.code === 'KeyC') toggleScheme();
  if (!playing()) return;
  if (e.code === 'KeyP') pause(!paused);
  else if (e.code === 'KeyT' && mode === 'lab') $('panel').classList.toggle('open');
  else if (e.code === 'KeyR' && !paused && !(M && M.finished)) restart();
  else if (e.code === 'Space') { e.preventDefault(); if (shipState === 'crashed' && !paused) restart(); }
});
addEventListener('keyup', e => { if (KEYMAP[e.code]) keys.delete(KEYMAP[e.code]); });
addEventListener('blur', () => { keys.clear(); touchHeld.up = touchHeld.left = touchHeld.right = false; });

function bindPad(id, name) {
  const el = $(id), ids = new Set();
  const sync = () => { touchHeld[name] = ids.size > 0; el.classList.toggle('on', ids.size > 0); };
  el.addEventListener('pointerdown', e => {
    e.preventDefault(); ensureAudio();
    if (shipState === 'crashed' && playing() && !paused) restart();
    ids.add(e.pointerId); try { el.setPointerCapture(e.pointerId); } catch (_) {} sync();
  });
  const up = e => { ids.delete(e.pointerId); sync(); };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
}
bindPad('bLeft', 'left'); bindPad('bRight', 'right'); bindPad('bUp', 'up');
canvas.addEventListener('pointerdown', e => {
  ensureAudio();
  if (e.pointerType !== 'mouse') document.body.classList.add('touch');
  if (shipState === 'crashed' && playing() && !paused) restart();
  if (mode === 'mission' && M && M.ending && !M.ending.fired) finishEnding();
});
document.addEventListener('pointerdown', () => ensureAudio(), { capture: true });
if (matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0) document.body.classList.add('touch');
document.addEventListener('contextmenu', e => e.preventDefault());

// Botões das telas
$('btnPlay').addEventListener('click', () => { ensureAudio(); sfx.click(); goMap(); });
$('btnDiff').addEventListener('click', () => { ensureAudio(); sfx.click(); openOptions(); });
$('btnLab').addEventListener('click', () => { ensureAudio(); sfx.click(); startLab(); });
$('mapGarage').addEventListener('click', () => { sfx.click(); goGarage(); });
$('mapOptions').addEventListener('click', () => { sfx.click(); openOptions(); });
$('mapBack').addEventListener('click', () => { sfx.click(); goTitle(); });
$('garBack').addEventListener('click', () => { sfx.click(); goMap(); });
$('btnScheme').addEventListener('click', e => { e.currentTarget.blur(); toggleScheme(); });
$('btnPanel').addEventListener('click', e => { e.currentTarget.blur(); $('panel').classList.toggle('open'); });
$('btnExitLab').addEventListener('click', e => { e.currentTarget.blur(); goTitle(); });

// =====================================================================
// Painel de ajuste (Laboratório)
// =====================================================================
const sliderEls = {};
function buildPanel() {
  const box = $('sliders');
  for (const d of TUNABLES) {
    if (d[0] === 'sec') { const s = document.createElement('div'); s.className = 'sec'; s.textContent = d[1]; box.appendChild(s); continue; }
    const [key, label, min, max, stepv, unit] = d;
    const wrap = document.createElement('div'); wrap.className = 'sl';
    wrap.innerHTML = `<div class="lab"><span>${label}</span><span class="val"></span></div>`;
    const inpEl = document.createElement('input');
    Object.assign(inpEl, { type: 'range', min, max, step: stepv });
    const valEl = wrap.querySelector('.val');
    const dec = String(stepv).includes('.') ? String(stepv).split('.')[1].length : 0;
    const showV = () => valEl.textContent = (+CONFIG[key]).toFixed(dec) + ' ' + unit;
    inpEl.addEventListener('input', () => { CONFIG[key] = +inpEl.value; showV(); });
    inpEl.addEventListener('change', () => inpEl.blur());
    wrap.appendChild(inpEl); box.appendChild(wrap);
    sliderEls[key] = { inpEl, showV };
  }
  syncSliders();
}
function syncSliders() { for (const k in sliderEls) { sliderEls[k].inpEl.value = CONFIG[k]; sliderEls[k].showV(); } }
function configText() {
  const lines = Object.entries(CONFIG).map(([k, v]) => `  ${k}: ${typeof v === 'number' ? +v.toFixed(4) : JSON.stringify(v)},`);
  return 'const CONFIG = {\n' + lines.join('\n') + '\n};';
}
$('btnCopy').addEventListener('click', async e => {
  e.currentTarget.blur();
  const txt = configText();
  let ok = false;
  try { await navigator.clipboard.writeText(txt); ok = true; } catch (_) {
    const ta = document.createElement('textarea'); ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); try { ok = document.execCommand('copy'); } catch (_) {} ta.remove();
  }
  $('copied').textContent = ok ? 'Copiado! Cole em config.js.' : 'Não foi possível copiar — veja o console.';
  if (!ok) console.log(txt);
  setTimeout(() => $('copied').textContent = '', 2500);
});
$('btnReset').addEventListener('click', e => {
  e.currentTarget.blur();
  Object.assign(CONFIG, DEFAULTS); syncSliders();
  $('copied').textContent = 'Valores padrão restaurados.';
  setTimeout(() => $('copied').textContent = '', 2000);
});

// =====================================================================
// HUD
// =====================================================================
const hud = { vy: $('hVy'), vx: $('hVx'), ang: $('hAng'), time: $('hTime'), fuel: $('hFuelBar'), fuelTxt: $('hFuelTxt'), hull: $('hHull'), lab: $('hLab'), wind: $('hWind'), windRow: $('hWindRow'), grav: $('hGrav'), gravRow: $('hGravRow'), react: $('hReact'), reactRow: $('hReactRow') };
function updateHUD() {
  const ppm = CONFIG.pxPerMeter;
  const vy = ship.vy / ppm, vx = ship.vx / ppm, ang = ship.a * 180 / Math.PI;
  const dz = v => Math.abs(v) < 0.05 ? 0 : v;
  hud.vy.textContent = (vy > 0.05 ? '↓ ' : vy < -0.05 ? '↑ ' : '  ') + Math.abs(dz(vy)).toFixed(1) + ' m/s';
  hud.vy.className = vy <= P.limVy ? 'ok' : 'bad';
  hud.vx.textContent = (vx > 0.05 ? '→ ' : vx < -0.05 ? '← ' : '  ') + Math.abs(dz(vx)).toFixed(1) + ' m/s';
  hud.vx.className = Math.abs(vx) <= P.limVx ? 'ok' : 'bad';
  hud.ang.textContent = (Math.round(ang) || 0) + '°';
  hud.ang.className = Math.abs(ang) <= P.limAng ? 'ok' : 'bad';
  if (mode === 'mission') {
    hud.time.textContent = fmtTime(M.time) + ' / ' + fmtTime(M.mission.par);
    hud.time.className = M.time <= M.mission.par ? '' : 'over';
    if (isFinite(M.fuelMax)) {
      const f = M.fuel / M.fuelMax;
      hud.fuel.style.width = (f * 100).toFixed(1) + '%'; hud.fuel.className = f < 0.2 ? 'low' : '';
      hud.fuelTxt.textContent = '';
    } else { hud.fuel.style.width = '100%'; hud.fuel.className = ''; hud.fuelTxt.textContent = '∞'; }
    const wind = M.mission.wind ? P.windX : null;
    hud.windRow.style.display = wind == null ? 'none' : 'flex';
    if (wind != null) { hud.wind.textContent = (wind > 0.2 ? '→ ' : wind < -0.2 ? '← ' : '  ') + Math.abs(wind).toFixed(1) + ' m/s';
      hud.wind.className = Math.abs(wind) > 5 ? 'gust' : ''; }
    const showG = !!(M.mission.travel || M.mission.pulse || M.planet.gravityMul < 0.2);
    hud.reactRow.style.display = M.reactor != null ? 'flex' : 'none';
    if (M.reactor != null) { hud.react.textContent = M.reactor.toFixed(1) + ' s'; hud.react.className = M.reactor < 15 ? 'bad' : 'gust'; }
    hud.gravRow.style.display = showG ? 'flex' : 'none';
    if (showG) { hud.grav.textContent = P.g.toFixed(1) + ' m/s²'; hud.grav.className = P.g < CONFIG.gravity * M.planet.gravityMul * 0.6 ? 'gust' : ''; }
    hud.hull.textContent = M.hullMax ? 'Casco ' + '●'.repeat(M.hull) + '○'.repeat(M.hullMax - M.hull) : '';
  } else {
    hud.lab.textContent = `Esquema ${scheme === 'A' ? 'A · Rotação' : 'B · Direcional'} · combustível usado ${fuelUsed.toFixed(1)}`;
  }
}

// =====================================================================
// Loop principal: passo fixo + render interpolado
// =====================================================================
let lastT = performance.now(), acc = 0;
function frame(now) {
  const dt = CONFIG.physicsHz > 0 ? 1 / CONFIG.physicsHz : 1 / 60;
  let ft = (now - lastT) / 1000; lastT = now;
  if (ft > 0.25) ft = 0.25;
  if (msgTimer > 0) { msgTimer -= ft; if (msgTimer <= 0) hideMsg(); }
  if (toastTimer > 0) { toastTimer -= ft; if (toastTimer <= 0) toast(''); }
  radioUpdate(ft);
  if (chatterTimer > 0) { chatterTimer -= ft; if (chatterTimer <= 0) chatter(null); }
  fx.flash = Math.max(0, fx.flash - ft * 2.5);
  if (fx.bolt) fx.bolt.life -= ft;

  if (playing()) {
    if (!paused) {
      acc += ft;
      while (acc >= dt) {
        P = computeParams();
        physStep(dt, gameInput());
        if (mode === 'mission') missionStep(dt);
        else if (ship.main || ship.latL || ship.latR) fuelUsed += ((ship.main ? CONFIG.fuelRate : 0) + (ship.latL || ship.latR ? CONFIG.lateralFuelRate : 0)) * dt;
        acc -= dt;
      }
    }
    const alpha = paused ? 1 : acc / dt;
    const ec = mode === 'mission' && M.ending ? endingCamera() : null;
    if (ec) updateCamera(ft, ec[0], ec[1]);
    else updateCamera(ft, lerp(ship.px, ship.x, alpha), lerp(ship.py, ship.y, alpha));
    const o = mode === 'mission' && !M.finished ? curObj() : null;
    const nb = mode === 'mission' && world.beacons ? world.beacons.find(b => !b.passed) : null;
    render(alpha, { aim: nb && o ? { x: nb.x, y: nb.y } : null, target: o ? o.pad : null, targetLabel: o ? (o.kind === 'pickup' ? 'PASSAGEIRO' : 'DESTINO') : '',
      boarding: M && M.boarding != null ? M.boarding / CONFIG.boardTime : null, passenger: M && M.passenger,
      beings: M && M.mission.beings && M.boarding != null && o ? { pad: o.pad, k: M.boarding / CONFIG.boardTime, out: o.kind === 'drop' } : null });
    updateHUD();
    dodgeChatter();
    updateEngineAudio(!paused);
  } else {
    acc = 0;
    renderMenuBg(now / 1000);
    updateEngineAudio(false);
  }
  requestAnimationFrame(frame);
}

buildPanel();
resize();
P = labParams();
buildWorld(labWorldDef(), LAB_THEME);
goTitle();
window.game = { CONFIG, ship, world, save, get state() { return shipState; }, set state(v) { shipState = v; },
  get mode() { return mode; }, get M() { return M; }, startMission, physStep, restart, goMap, PLANETS,
  tick(dt, i) { P = computeParams(); physStep(dt, i); if (mode === 'mission') missionStep(dt); } };
requestAnimationFrame(t => { lastT = t; requestAnimationFrame(frame); });
