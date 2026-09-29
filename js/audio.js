// 声音：全部用 WebAudio 实时合成（无需音频文件）
let AC = null, master, musicBus, sfxBus, ambBus, noiseBuf;
const amb = {};
export const Audio = {
  get ctx() { return AC; },
  init() {
    if (AC) { if (AC.state === 'suspended') AC.resume(); return; }
    AC = new (window.AudioContext || window.webkitAudioContext)();
    master = AC.createGain(); master.gain.value = 0.8; master.connect(AC.destination);
    const comp = AC.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(master);
    musicBus = AC.createGain(); musicBus.gain.value = 0.32; musicBus.connect(comp);
    sfxBus = AC.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(comp);
    ambBus = AC.createGain(); ambBus.gain.value = 0.7; ambBus.connect(comp);
    noiseBuf = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // 环境循环：风、河、雨、火、人声低语
    const loop = (name, type, freq, q) => {
      const src = AC.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
      const f = AC.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = AC.createGain(); g.gain.value = 0;
      src.connect(f); f.connect(g); g.connect(ambBus); src.start();
      amb[name] = { g, f };
    };
    loop('wind', 'bandpass', 500, 0.6); loop('river', 'lowpass', 700, 0.3); loop('rain', 'highpass', 2500, 0.2); loop('fire', 'bandpass', 1800, 2);
    loop('rumble', 'lowpass', 90, 1);
    // 风声的起伏
    const lfo = AC.createOscillator(); lfo.frequency.value = 0.13; const lg = AC.createGain(); lg.gain.value = 250; lfo.connect(lg); lg.connect(amb.wind.f.frequency); lfo.start();
    // 飞机引擎
    const po = AC.createOscillator(); po.type = 'sawtooth'; po.frequency.value = 62;
    const po2 = AC.createOscillator(); po2.type = 'sawtooth'; po2.frequency.value = 64.5;
    const pf = AC.createBiquadFilter(); pf.type = 'lowpass'; pf.frequency.value = 420;
    const pg = AC.createGain(); pg.gain.value = 0;
    po.connect(pf); po2.connect(pf); pf.connect(pg); pg.connect(ambBus); po.start(); po2.start();
    amb.plane = { g: pg, o: po, o2: po2 };
    // 心跳
    amb.heart = { next: 0, rate: 0 };
  },
  setAmb(name, v, time = 0.8) { if (!AC || !amb[name]) return; amb[name].g.gain.setTargetAtTime(v, AC.currentTime, time); },
  setPlane(v, pitch = 1) { if (!AC) return; amb.plane.g.gain.setTargetAtTime(v * 0.25, AC.currentTime, 0.2); amb.plane.o.frequency.setTargetAtTime(62 * pitch, AC.currentTime, 0.2); amb.plane.o2.frequency.setTargetAtTime(64.5 * pitch, AC.currentTime, 0.2); },
  silenceAll() { if (!AC) return; for (const k of ['wind', 'river', 'rain', 'fire', 'rumble']) this.setAmb(k, 0, 0.3); this.setPlane(0); },
  heartbeat(rate) { if (!AC) return; amb.heart.rate = rate; },
  tick() {
    if (!AC) return;
    const h = amb.heart;
    if (h.rate > 0 && AC.currentTime > h.next) { h.next = AC.currentTime + 60 / h.rate; this.thump(0.5); setTimeout(() => this.thump(0.35), 180); }
  },
  thump(v) { const t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain(); o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.12); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18); o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + 0.2); },
  noise(dur, { type = 'lowpass', freq = 1000, q = 1, vol = 0.5, attack = 0.002, freqEnd, delay = 0 } = {}) {
    if (!AC) return;
    const t = AC.currentTime + delay, s = AC.createBufferSource(); s.buffer = noiseBuf;
    const f = AC.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    const g = AC.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(sfxBus); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  },
  tone(freq, dur, { type = 'sine', vol = 0.2, freqEnd, attack = 0.01, delay = 0, bus } = {}) {
    if (!AC) return;
    const t = AC.currentTime + delay, o = AC.createOscillator(), g = AC.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); if (freqEnd) o.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(bus || sfxBus); o.start(t); o.stop(t + dur + 0.05);
  },
  sfx(kind, dist = 0) {
    if (!AC) return;
    const att = 1 / (1 + dist * 0.03);
    switch (kind) {
      case 'step': this.noise(0.08, { type: 'bandpass', freq: 600 + Math.random() * 300, q: 1.2, vol: 0.12 }); break;
      case 'stepSnow': this.noise(0.14, { type: 'bandpass', freq: 1400 + Math.random() * 400, q: 0.8, vol: 0.1 }); break;
      case 'stepWater': this.noise(0.22, { type: 'bandpass', freq: 900, q: 0.8, vol: 0.18, freqEnd: 400 }); break;
      case 'stepMud': this.noise(0.2, { type: 'lowpass', freq: 400, q: 3, vol: 0.2, freqEnd: 150 }); break;
      case 'stepWood': this.noise(0.06, { type: 'bandpass', freq: 350, q: 3, vol: 0.25 }); this.tone(180 + Math.random() * 40, 0.06, { type: 'triangle', vol: 0.08 }); break;
      case 'chain': for (let i = 0; i < 3; i++) this.tone(1800 + Math.random() * 1500, 0.15, { type: 'triangle', vol: 0.05, delay: i * 0.04 }); break;
      case 'rifle': this.noise(0.35 * (1 + dist * 0.01), { type: 'lowpass', freq: 3000 * att + 300, vol: 0.7 * att, freqEnd: 200 }); this.tone(120, 0.12, { vol: 0.3 * att, freqEnd: 50 }); break;
      case 'mg': for (let i = 0; i < 5; i++) { this.noise(0.12, { type: 'lowpass', freq: 2200 * att + 300, vol: 0.45 * att, freqEnd: 300, delay: i * 0.075 }); } break;
      case 'boom': this.noise(1.6, { type: 'lowpass', freq: 900 * att + 80, vol: 1.0 * Math.min(1, att * 1.5), freqEnd: 40, attack: 0.005 }); this.tone(60, 0.8, { vol: 0.7 * att, freqEnd: 25 }); break;
      case 'whistle': this.tone(1400, 1.6, { type: 'sine', vol: 0.12, freqEnd: 500, attack: 0.3 }); break;
      case 'splash': this.noise(0.5, { type: 'bandpass', freq: 1200, q: 0.6, vol: 0.4, freqEnd: 300 }); break;
      case 'hit': this.noise(0.15, { type: 'lowpass', freq: 800, vol: 0.6 }); this.tone(90, 0.15, { vol: 0.4, freqEnd: 50 }); break;
      case 'pick': this.tone(880, 0.12, { type: 'triangle', vol: 0.15 }); this.tone(1320, 0.2, { type: 'triangle', vol: 0.12, delay: 0.08 }); break;
      case 'good': [523, 659, 784].forEach((f, i) => this.tone(f, 0.4, { type: 'triangle', vol: 0.12, delay: i * 0.09 })); break;
      case 'bad': this.tone(220, 0.4, { type: 'square', vol: 0.06, freqEnd: 160 }); break;
      case 'ui': this.tone(660, 0.06, { type: 'triangle', vol: 0.08 }); break;
      case 'pen': this.noise(0.05, { type: 'highpass', freq: 3000, vol: 0.03 }); break;
      case 'page': this.noise(0.4, { type: 'bandpass', freq: 2500, q: 0.5, vol: 0.12, attack: 0.1 }); break;
      case 'bugle': [392, 523, 659, 784, 659, 784].forEach((f, i) => this.tone(f, i === 5 ? 0.9 : 0.22, { type: 'sawtooth', vol: 0.06, delay: i * 0.2, attack: 0.02 })); break;
      case 'grenade': this.noise(0.1, { type: 'highpass', freq: 2000, vol: 0.1 }); break;
      case 'fall': this.tone(500, 1.2, { vol: 0.12, freqEnd: 80 }); break;
      case 'gasp': this.noise(0.45, { type: 'bandpass', freq: 900, q: 1.5, vol: 0.1, attack: 0.1 }); break;
      case 'flare': this.noise(1.2, { type: 'highpass', freq: 1500, vol: 0.15, attack: 0.05, freqEnd: 4000 }); break;
      case 'thud': this.noise(0.2, { type: 'lowpass', freq: 300, vol: 0.5 }); break;
      case 'fire': this.noise(0.8, { type: 'bandpass', freq: 600, q: 0.5, vol: 0.4, attack: 0.05 }); break;
    }
  },
};

/* ---------------- 音乐：五声音阶的程序化旋律（笛子 + 持续低音） ---------------- */
const PENTA = [0, 2, 4, 7, 9];
let mus = null;
export const Music = {
  play(mood = 'calm') {
    if (!AC) return;
    this.stop();
    const cfg = {
      title: { root: 57, tempo: 64, drone: 0.1, drum: 0, density: 0.65, oct: 1 },
      calm: { root: 57, tempo: 72, drone: 0.08, drum: 0, density: 0.55, oct: 1 },
      night: { root: 55, tempo: 60, drone: 0.08, drum: 0, density: 0.45, oct: 1 },
      tense: { root: 52, tempo: 110, drone: 0.1, drum: 0.5, density: 0.5, oct: 0 },
      cold: { root: 50, tempo: 54, drone: 0.1, drum: 0, density: 0.35, oct: 1 },
      sad: { root: 52, tempo: 56, drone: 0.09, drum: 0, density: 0.45, oct: 1, minor: true },
      hope: { root: 60, tempo: 76, drone: 0.09, drum: 0.15, density: 0.7, oct: 1 },
    }[mood] || {};
    const g = AC.createGain(); g.gain.value = 0; g.connect(musicBus); g.gain.setTargetAtTime(1, AC.currentTime, 1.5);
    const m = mus = { g, cfg, next: AC.currentTime + 0.3, step: 0, deg: 2, alive: true, nodes: [] };
    // 持续低音（根音 + 五度）
    for (const [iv, v] of [[0, 1], [7, 0.6], [12, 0.25]]) {
      const o = AC.createOscillator(); o.type = 'sine'; o.frequency.value = midi(cfg.root - 24 + iv);
      const og = AC.createGain(); og.gain.value = cfg.drone * v; o.connect(og); og.connect(g); o.start(); m.nodes.push(o);
    }
    const tick = () => {
      if (!m.alive) return;
      while (m.next < AC.currentTime + 0.4) { this._step(m); }
      m.timer = setTimeout(tick, 120);
    };
    tick();
  },
  _step(m) {
    const c = m.cfg, beat = 60 / c.tempo, t = m.next;
    const scale = c.minor ? [0, 3, 5, 7, 10] : PENTA;
    if (c.drum && m.step % 4 === 0) drum(t, c.drum, m.g);
    if (c.drum && m.step % 4 === 2 && Math.random() < 0.5) drum(t, c.drum * 0.5, m.g);
    let dur = beat;
    if (Math.random() < c.density) {
      m.deg += [-2, -1, -1, 0, 1, 1, 2][Math.floor(Math.random() * 7)];
      m.deg = Math.max(0, Math.min(9, m.deg));
      const note = c.root + c.oct * 12 + scale[m.deg % 5] + 12 * Math.floor(m.deg / 5) - 12;
      const long = Math.random() < 0.3; dur = beat * (long ? 2 : 1);
      flute(midi(note), t, dur * 0.95, m.g);
      if (long) m.step++;
    }
    m.step++; m.next += dur;
    if (m.step % 16 === 0) m.next += beat; // 乐句呼吸
  },
  stop() {
    if (!mus) return;
    const m = mus; m.alive = false; clearTimeout(m.timer);
    m.g.gain.setTargetAtTime(0, AC.currentTime, 0.6);
    setTimeout(() => { m.nodes.forEach(o => o.stop()); m.g.disconnect(); }, 3000);
    mus = null;
  },
};
function midi(n) { return 440 * Math.pow(2, (n - 69) / 12); }
function flute(f, t, dur, out) {
  const o = AC.createOscillator(); o.type = 'sine'; o.frequency.value = f;
  const o2 = AC.createOscillator(); o2.type = 'triangle'; o2.frequency.value = f * 2;
  const vib = AC.createOscillator(); vib.frequency.value = 5.2; const vg = AC.createGain(); vg.gain.value = f * 0.006; vib.connect(vg); vg.connect(o.frequency); vg.connect(o2.frequency);
  const g = AC.createGain(), g2 = AC.createGain(); g2.gain.value = 0.12;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.06); g.gain.setTargetAtTime(0.1, t + 0.1, 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.25);
  // 气声
  const n = AC.createBufferSource(); n.buffer = noiseBuf; const nf = AC.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = f * 2; nf.Q.value = 3; const ng = AC.createGain(); ng.gain.value = 0.05;
  n.connect(nf); nf.connect(ng); ng.connect(g);
  o.connect(g); o2.connect(g2); g2.connect(g); g.connect(out);
  // 简单混响（延迟）
  const dl = AC.createDelay(); dl.delayTime.value = 0.23; const fb = AC.createGain(); fb.gain.value = 0.3; g.connect(dl); dl.connect(fb); fb.connect(dl); const wet = AC.createGain(); wet.gain.value = 0.35; dl.connect(wet); wet.connect(out);
  for (const x of [o, o2, vib, n]) { x.start(t); x.stop(t + dur + 0.4); }
  setTimeout(() => { try { dl.disconnect(); fb.disconnect(); } catch (e) { } }, (t - AC.currentTime + dur + 3) * 1000);
}
function drum(t, v, out) {
  const o = AC.createOscillator(), g = AC.createGain();
  o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.25);
  g.gain.setValueAtTime(v * 0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
  o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.4);
}
