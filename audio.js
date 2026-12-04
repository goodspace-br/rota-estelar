'use strict';
// =====================================================================
// Som — tudo sintetizado com Web Audio (motor, efeitos e trilha de aventura).
// =====================================================================
let actx = null, sfxBus, musicBus, engGain, engFilt, rumbleGain, latGain, noiseBuf, whiteBuf;
const audioPrefs = { music: true, sfx: true };

function ensureAudio() {
  if (actx) { if (actx.state === 'suspended') actx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  actx = new AC();
  sfxBus = actx.createGain(); sfxBus.connect(actx.destination);
  musicBus = actx.createGain(); musicBus.connect(actx.destination);
  applyAudioPrefs();
  noiseBuf = actx.createBuffer(1, actx.sampleRate * 2, actx.sampleRate);
  const d = noiseBuf.getChannelData(0); let last = 0;
  for (let i = 0; i < d.length; i++) { last = (last + 0.04 * (Math.random() * 2 - 1)) / 1.04; d[i] = last * 3.5; }
  whiteBuf = actx.createBuffer(1, actx.sampleRate, actx.sampleRate);
  const w = whiteBuf.getChannelData(0); for (let i = 0; i < w.length; i++) w[i] = Math.random() * 2 - 1;
  const mkNoise = () => { const s = actx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.start(); return s; };

  engFilt = actx.createBiquadFilter(); engFilt.type = 'lowpass'; engFilt.frequency.value = 300; engFilt.Q.value = 0.8;
  engGain = actx.createGain(); engGain.gain.value = 0;
  mkNoise().connect(engFilt); engFilt.connect(engGain); engGain.connect(sfxBus);
  const osc = actx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = 48;
  const of = actx.createBiquadFilter(); of.type = 'lowpass'; of.frequency.value = 140;
  rumbleGain = actx.createGain(); rumbleGain.gain.value = 0;
  osc.connect(of); of.connect(rumbleGain); rumbleGain.connect(sfxBus); osc.start();
  const lf = actx.createBiquadFilter(); lf.type = 'bandpass'; lf.frequency.value = 1400; lf.Q.value = 1.2;
  latGain = actx.createGain(); latGain.gain.value = 0;
  mkNoise().connect(lf); lf.connect(latGain); latGain.connect(sfxBus);

  setInterval(musicTick, 100);
  if (music.mood) { music.next = actx.currentTime + 0.1; music.bar = 0; }
}
function applyAudioPrefs() {
  if (!actx) return;
  const t = actx.currentTime;
  sfxBus.gain.setTargetAtTime(audioPrefs.sfx ? CONFIG.volume : 0, t, 0.05);
  musicBus.gain.setTargetAtTime(audioPrefs.music ? CONFIG.musicVolume : 0, t, 0.3);
}

function updateEngineAudio(active) {
  if (!actx) return;
  const t = actx.currentTime, f = active ? ship.flame : 0;
  engGain.gain.setTargetAtTime(f * 1.1, t, 0.04);
  engFilt.frequency.setTargetAtTime(220 + 700 * f, t, 0.05);
  rumbleGain.gain.setTargetAtTime(f * 0.18, t, 0.05);
  latGain.gain.setTargetAtTime(active && (ship.latL || ship.latR) && shipState !== 'crashed' ? 0.35 : 0, t, 0.03);
}

// ---------- efeitos ----------
function tone(freq, t, dur, { type = 'sine', vol = 0.25, attack = 0.01, bus = sfxBus, slideTo = null } = {}) {
  const o = actx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  const g = actx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.05);
}
function noiseHit(t, dur, { from = 2500, to = 60, vol = 1, bus = sfxBus, buf = null } = {}) {
  const s = actx.createBufferSource(); s.buffer = buf || noiseBuf;
  const f = actx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = actx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f); f.connect(g); g.connect(bus); s.start(t); s.stop(t + dur + 0.05);
}
const sfx = {
  explosion() { if (!actx) return; noiseHit(actx.currentTime, 1.6, { vol: 2.2 }); tone(70, actx.currentTime, 0.9, { vol: 0.5, slideTo: 30 }); },
  land(q) { if (!actx) return; const t = actx.currentTime;
    (q === 0 ? [660, 990] : q === 1 ? [660, 830] : [330]).forEach((f, i) => tone(f, t + i * 0.1, 0.35)); },
  bump() { if (!actx) return; noiseHit(actx.currentTime, 0.3, { from: 900, to: 80, vol: 1.2 }); },
  radio() { if (!actx) return; const t = actx.currentTime; tone(1320, t, 0.06, { type: 'square', vol: 0.06 }); tone(1760, t + 0.07, 0.06, { type: 'square', vol: 0.06 }); },
  click() { if (!actx) return; tone(880, actx.currentTime, 0.05, { type: 'triangle', vol: 0.12 }); },
  star(i) { if (!actx) return; const t = actx.currentTime; tone([784, 988, 1175][i] || 1175, t, 0.5, { type: 'triangle', vol: 0.22 }); tone(([784, 988, 1175][i] || 1175) * 2, t, 0.3, { vol: 0.06 }); },
  credit() { if (!actx) return; const t = actx.currentTime; tone(1568, t, 0.08, { type: 'square', vol: 0.05 }); tone(2093, t + 0.05, 0.12, { type: 'square', vol: 0.05 }); },
  board() { if (!actx) return; const t = actx.currentTime; [523, 659, 784].forEach((f, i) => tone(f, t + i * 0.08, 0.3, { type: 'triangle', vol: 0.18 })); },
  refuel() { if (!actx) return; tone(300, actx.currentTime, 0.4, { type: 'triangle', vol: 0.12, slideTo: 700 }); },
  thunder(delay = 0) { if (!actx) return; const t = actx.currentTime + delay;
    noiseHit(t, 2.2, { from: 700, to: 40, vol: 1.6 }); noiseHit(t, 0.25, { from: 3000, to: 400, vol: 0.5, buf: whiteBuf }); },
  signal() { if (!actx) return; const t = actx.currentTime;
    [880, 1320, 990, 1320].forEach((f, i) => tone(f, t + i * 0.14, 0.12, { vol: 0.12 })); },
  checkpoint() { if (!actx) return; const t = actx.currentTime; [659, 880, 1319].forEach((f, i) => tone(f, t + i * 0.07, 0.25, { type: 'triangle', vol: 0.14 })); },
  bubble() { if (!actx) return; const t = actx.currentTime; for (let i = 0; i < 6; i++) tone(rand(180, 320), t + i * 0.18, 0.12, { vol: 0.08, slideTo: rand(350, 600) }); },
  geyser(v = 1) { if (!actx) return; const t = actx.currentTime; noiseHit(t, 1.5, { from: 4000, to: 600, vol: 0.9 * v, buf: whiteBuf }); noiseHit(t, 1.2, { from: 500, to: 60, vol: 1.2 * v }); },
  pulse(warn = 1.4) { if (!actx) return; const t = actx.currentTime;
    tone(55, t, warn + 2.2, { vol: 0.3, attack: warn, slideTo: 41 }); tone(220, t, warn + 0.4, { vol: 0.05, attack: warn * 0.9, slideTo: 440 }); },
  crack() { if (!actx) return; const t = actx.currentTime; noiseHit(t, 0.5, { from: 3000, to: 300, vol: 0.5, buf: whiteBuf }); tone(110, t, 0.4, { vol: 0.15, slideTo: 70 }); },
  thud() { if (!actx) return; noiseHit(actx.currentTime, 0.6, { from: 500, to: 50, vol: 1.3 }); },
  boom() { if (!actx) return; const t = actx.currentTime; noiseHit(t, 3.5, { from: 1800, to: 30, vol: 2.6 }); tone(55, t, 3, { vol: 0.6, slideTo: 25 }); noiseHit(t + 0.1, 0.4, { from: 5000, to: 800, vol: 0.6, buf: whiteBuf }); },
  alarm(short) { if (!actx) return; const t = actx.currentTime; (short ? [988] : [988, 740, 988, 740]).forEach((f, i) => tone(f, t + i * 0.22, 0.18, { type: 'square', vol: 0.07 })); },
  buy() { if (!actx) return; const t = actx.currentTime; [392, 523, 659, 784].forEach((f, i) => tone(f, t + i * 0.06, 0.25, { type: 'square', vol: 0.06 })); },
};

// ---------- trilha (procedural, Ré menor: i–VI–III–VII) ----------
const mtof = n => 440 * Math.pow(2, (n - 69) / 12);
const CHORDS = { Dm: [50, 53, 57, 62], Bb: [46, 50, 53, 58], F: [45, 48, 53, 57], C: [48, 52, 55, 60], A: [45, 49, 52, 57], D: [50, 54, 57, 62] };
const BASS = { Dm: 38, Bb: 34, F: 41, C: 36, A: 33, D: 38 };
const music = { mood: null, next: 0, bar: 0 };

function pad(notes, t, dur, vol = 0.05) {
  for (const n of notes) for (const det of [-6, 6]) {
    const o = actx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(n); o.detune.value = det;
    const f = actx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
    const g = actx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.3);
    g.gain.setValueAtTime(vol, t + dur * 0.75); g.gain.linearRampToValueAtTime(0, t + dur * 1.05);
    o.connect(f); f.connect(g); g.connect(musicBus); o.start(t); o.stop(t + dur * 1.1);
  }
}
function horn(n, t, dur, vol = 0.09) {
  const o = actx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(n);
  const lfo = actx.createOscillator(); lfo.frequency.value = 5; const lg = actx.createGain(); lg.gain.value = 4;
  lfo.connect(lg); lg.connect(o.detune);
  const f = actx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 2;
  f.frequency.setValueAtTime(400, t); f.frequency.linearRampToValueAtTime(1600, t + 0.12); f.frequency.linearRampToValueAtTime(900, t + dur);
  const g = actx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.08);
  g.gain.setValueAtTime(vol, t + dur * 0.8); g.gain.linearRampToValueAtTime(0, t + dur);
  o.connect(f); f.connect(g); g.connect(musicBus); o.start(t); o.stop(t + dur + 0.05); lfo.start(t); lfo.stop(t + dur + 0.05);
}
function bass(n, t, dur, vol = 0.16) { tone(mtof(n), t, dur, { type: 'triangle', vol, attack: 0.02, bus: musicBus }); }
function pluck(n, t, vol = 0.05) { tone(mtof(n), t, 0.6, { type: 'triangle', vol, attack: 0.005, bus: musicBus }); }
function timp(t, vol = 0.5) { tone(90, t, 0.9, { vol, attack: 0.005, bus: musicBus, slideTo: 55 }); noiseHit(t, 0.25, { from: 600, to: 80, vol: vol * 0.5, bus: musicBus }); }
function tick(t, vol = 0.04) { noiseHit(t, 0.05, { from: 8000, to: 3000, vol, bus: musicBus, buf: whiteBuf }); }

const TRACKS = {
  title: { bar: 2.4, prog: ['Dm', 'Bb', 'F', 'C', 'Dm', 'Bb', 'C', 'Dm'],
    melody: [[[69, 0, 1.2], [74, 1.2, 1.2]], [[77, 0, 1.8], [74, 1.8, 0.6]], [[72, 0, 1.2], [69, 1.2, 1.2]], [[67, 0, 1.6], [64, 1.6, 0.8]],
             [[69, 0, 1.2], [74, 1.2, 1.2]], [[77, 0, 1.2], [79, 1.2, 1.2]], [[76, 0, 1.2], [72, 1.2, 1.2]], [[74, 0, 2.4]]],
    play(t, b, chord) {
      pad(CHORDS[chord], t, this.bar); bass(BASS[chord], t, 1.1); bass(BASS[chord], t + 1.2, 1.1);
      if (b % 2 === 0) timp(t, 0.35);
      if (b % 8 === 7) { timp(t + 1.8, 0.2); timp(t + 2.1, 0.25); }
      for (const [n, at, d] of this.melody[b % 8]) horn(n, t + at, d);
    } },
  map: { bar: 3.2, prog: ['Dm', 'Bb', 'F', 'C'],
    play(t, b, chord) {
      pad(CHORDS[chord], t, this.bar, 0.035); bass(BASS[chord], t, 3.0, 0.1);
      const c = CHORDS[chord], pat = [0, 1, 2, 3, 2, 1, 2, 3];
      pat.forEach((k, i) => pluck(c[k] + 12, t + i * 0.4, 0.035));
      if (b % 4 === 3) horn(c[2] + 12, t + 1.6, 1.6, 0.04);
    } },
  climax: { bar: 2.0, prog: ['Dm', 'Bb', 'C', 'A'],
    melody: [[[74, 0, 1], [77, 1, 1]], [[79, 0, 1.5], [77, 1.5, 0.5]], [[76, 0, 1], [72, 1, 1]], [[73, 0, 2]],
             [[74, 0, 0.5], [77, 0.5, 0.5], [81, 1, 1]], [[82, 0, 1.5], [81, 1.5, 0.5]], [[79, 0, 1], [76, 1, 1]], [[81, 0, 2]]],
    play(t, b, chord) {
      pad(CHORDS[chord], t, this.bar, 0.04);
      for (let i = 0; i < 8; i++) bass(BASS[chord] + (i % 2 ? 12 : 0), t + i * 0.25, 0.22, 0.11);
      timp(t, 0.4); timp(t + 1.0, 0.25);
      if (b % 4 === 3) { timp(t + 1.5, 0.2); timp(t + 1.75, 0.3); }
      for (let i = 0; i < 8; i++) tick(t + i * 0.25 + 0.125, 0.02);
      if (b >= 2) for (const [n, at, d] of this.melody[b % 8]) horn(n, t + at, d, 0.08);
    } },
  ending: { bar: 2.6, prog: ['D', 'Bb', 'F', 'D'],
    play(t, b, chord) {
      if (b > 4) return;
      pad(CHORDS[chord], t, this.bar * 1.1, 0.045); bass(BASS[chord], t, 2.4, 0.14);
      if (b === 0) { [62, 66, 69].forEach((n, i) => horn(n, t + i * 0.18, 0.35, 0.1)); horn(74, t + 0.54, 1.9, 0.11); horn(69, t + 0.54, 1.9, 0.07); timp(t + 0.54, 0.5); }
      if (b === 1) { horn(74, t, 1.2, 0.09); horn(77, t + 1.2, 1.3, 0.09); }
      if (b === 2) { horn(81, t, 2.4, 0.1); timp(t, 0.3); }
      if (b === 3) { horn(78, t, 2.6, 0.1); horn(74, t, 2.6, 0.07); horn(69, t, 2.6, 0.06); timp(t, 0.45); timp(t + 1.3, 0.3); }
    } },
  mission: { bar: 3.0, prog: ['Dm', 'Dm', 'Bb', 'A'],
    play(t, b, chord) {
      pad(CHORDS[chord].slice(0, 3), t, this.bar, 0.025);
      for (let i = 0; i < 4; i++) { bass(BASS[chord], t + i * 0.75, 0.5, 0.09); tick(t + i * 0.75 + 0.375, 0.025); }
      if (b % 4 === 3) timp(t + 2.25, 0.18);
    } },
};

function setMusic(mood) {
  if (music.mood === mood) return;
  music.mood = mood; music.bar = 0;
  if (actx) {
    const t = actx.currentTime;
    musicBus.gain.cancelScheduledValues(t); musicBus.gain.setValueAtTime(musicBus.gain.value, t);
    musicBus.gain.linearRampToValueAtTime(0, t + 0.4);
    musicBus.gain.linearRampToValueAtTime(audioPrefs.music ? CONFIG.musicVolume : 0, t + 1.0);
    music.next = t + 0.45;
  }
}
function musicTick() {
  if (!actx || !music.mood || !TRACKS[music.mood]) return;
  const tr = TRACKS[music.mood];
  if (music.next < actx.currentTime) music.next = actx.currentTime + 0.05;
  while (music.next < actx.currentTime + 0.3) {
    tr.play(music.next, music.bar, tr.prog[music.bar % tr.prog.length]);
    music.next += tr.bar; music.bar++;
  }
}
// Fanfarra de missão cumprida (toca por cima de tudo)
function stingVictory() {
  if (!actx || !audioPrefs.music) return;
  const t = actx.currentTime + 0.05;
  [62, 65, 69].forEach((n, i) => horn(n, t + i * 0.16, 0.3, 0.1));
  horn(74, t + 0.48, 1.4, 0.11); horn(69, t + 0.48, 1.4, 0.07); horn(66, t + 0.48, 1.4, 0.06);
  pad(CHORDS.D, t + 0.48, 2.2, 0.04); timp(t + 0.48, 0.45);
}
