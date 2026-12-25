// 第六章 · 突破腊子口（1935年9月17日 夜）
import { THREE, camera, setEnv, fbm, ridged, rng, input, clamp, damp, followShadow, lockPointer } from '../core.js';
import { Level } from '../level.js';
import { Terrain, Water, farRing, mountain, GrassRing, mistBank, terrainMat } from '../world.js';
import { Soldier, Forest, rocks, rockGeo, scatter, tuftGeo, blockhouse, grenade, sack, Kit, M, mesh } from '../models.js';
import { FX } from '../fx.js';
import { UI, wait } from '../ui.js';
import { Audio, Music } from '../audio.js';
import { S } from '../state.js';

export const music = 'tense';
export function diary() {
  return [{ head: '九月十六日', date: '腊子口外 · 夜', text: '腊子口是两座大山夹出来的一道缝，最窄的地方只有三十来米。沟底一条急流，上面架着一座小木桥，桥头修着碉堡。\n\n四团从正面冲了好几次，都被压了回来。\n\n连长找来一个贵州的苗族小战士，大家叫他"云贵川"。他说，他从小在山里采药，这样的崖子，他爬得上去。\n\n连长让一班跟着他。', fact: '腊子口位于甘肃迭部县，是川西北通往甘南的咽喉，两侧峭壁高达百米。1935年9月17日，红四团在正面强攻受阻后，组织突击队从侧面攀上绝壁。守敌碉堡没有顶盖，红军从崖顶向下投掷手榴弹，一举突破天险。' }];
}
export function afterword(S, L) {
  return `九月十七日凌晨，信号弹升起，红军从崖顶和正面同时发起攻击，一举攻克腊子口。<br>聂荣臻后来回忆，这一仗打开了北上的最后一道门——守敌的碉堡偏偏没有盖顶，这是它的致命弱点。<br><br><span style="color:#a89c86">几天后，红军在哈达铺的旧报纸上读到：陕北有红军，有根据地。</span>`;
}

const WALLZ = -30, TOP = 36, BH = new THREE.Vector3(-4.2, 0, 9); // 碉堡
export default class Lazikou extends Level {
  build() {
    setEnv({
      sky: { top: 0x08112a, horizon: 0x24385c, bottom: 0x080a0e, stars: 1, clouds: 0.30, cloudColor: 0x4a5a80, cloudDark: 0x101828, sunColor: 0xd4e0ff, moon: true, sunSize: 2.2, glow: 0.4 },
      sunDir: [0.30, 0.62, -0.72], sunLight: 0xa0b8f0, sunI: 2.0, hemiSky: 0x6484c8, hemiGround: 0x2a2620, hemiI: 1.0, env: 2.8,
      fog: { color: 0x18263e, density: 0.0060, falloff: 0.03, base: 0, sun: 0.35, sunColor: 0x8098c8 }, exposure: 1.85, rays: 0.3, smoke: 0x646c7c,
      grade: { sat: 0.98, contrast: 1.14, vignette: 0.40, tint: 0xf0f4ff, shadow: 0x02040a }, bloom: { strength: 0.40, threshold: 0.95, radius: 0.7 }, shadow: 40,
    });
    const R = rng(123);
    const cl = (z, q) => (fbm(z * 0.09 + q, q, 3) - 0.5) * 3.4 * clamp(Math.abs(z - 8) / 8 - 0.7, 0, 1); // 崖线起伏（碉堡一带保持笔直）
    const h = this.h = (x, z) => {
      let y = fbm(x * 0.05, z * 0.05) * 1.5; y -= Math.exp(-(x * x) / 10) * 1.6;
      const n = fbm(x * 0.2, z * 0.2) * 3;
      if (x < -7.5 + cl(z, 1) && z > WALLZ + 0.8) y = TOP + ridged(x * 0.03, z * 0.03) * 6 + n;
      if (x < -7.5 && x > -16 && z > 3 && z < 13) y = 14 + n * 0.3 + Math.max(0, -12 - x) * 3;
      if (x > 7.5 + cl(z, 2) && z > -8) y = TOP + 6 + ridged(x * 0.03 + 3, z * 0.03) * 14 + n;
      y += Math.max(0, Math.abs(x) - 45) * 1.2 + mountain(x, z, 0.02, 4) * Math.max(0, Math.abs(x) - 30) * 0.25;
      return y;
    };
    this.terrain = new Terrain({ size: 160, sizeZ: 260, seg: 260, segZ: 420, cz: -20, height: h, waterY: -0.9, layers: ['grass', 'dirt', 'rock', 'gravel'], surf: (x, z, y, s) => {
      const n = fbm(x * 0.1, z * 0.1); if (y < -0.45) return [0, 0.2, 0.4, 1, 0.9, 0.9, 0.9]; if (s > 0.22) return [0.1, 0, 1.6, 0]; const p = Math.exp(-((x + 8 + (z + 70) * 0.05) ** 2) / 9) * (z < WALLZ ? 1 : 0); return [1 - p * 0.8, 0.25 + n * 0.6 + p, y > TOP - 4 && n > 0.58 ? 0.8 : 0, 0.1];
    } }).selfShadow();
    this.add(this.terrain.mesh);
    this.add(farRing({ inner: 138, outer: 1800, cz: -20, height: (x, z, r) => mountain(x, z, 0.0024, 6) * 420 * Math.min(1, (r - 130) / 300) + 46 * Math.min(1, (r - 130) / 60), surf: (x, z, y, s) => { const sn = clamp((y - 260) / 60, 0, 1); return [1 - sn, 0.1, s > 0.32 ? 1.2 : 0.1, sn * 2]; }, forest: 0.85 }));
    this.water = new Water({ w: 9, d: 260, z: -20, y: -0.9, seg: 24, terrain: this.terrain, deep: 0x070e12, shallow: 0x1c2c30, foam: 0xa0b4c4, foamAmt: 0.9, flow: [0, -3.2], amp: 0.05, clarity: 1.2, rough: 1.2, sunK: 0.4 }); this.water.uniforms.uLight.value = 0.5;
    this.add(this.water.mesh); this.waterY = -0.9;
    // 林木、溪石与贴壁的危岩
    const pines = [], rk = [], cliff = [], stream = [], tuft = [], onWall = (x, z) => x > -34 && x < -2 && z > WALLZ - 16 && z < WALLZ + 3;
    for (let i = 0; i < 1100; i++) { const x = -75 + R() * 150, z = -140 + R() * 250, y = h(x, z); if (Math.abs(x) < 3.5 || onWall(x, z) || Math.abs(x) < 7 && z > -8 || (x > -17 && x < -6 && z > 1 && z < 15)) continue; if (this.slope?.(x, z) || (Math.abs(x) > 5.5 && Math.abs(x) < 11 && z > WALLZ - 2)) continue; if (R() < 0.74) pines.push({ x, y: y - 0.25, z, s: 0.8 + R() * 0.7, ry: R() * 6 }); else rk.push({ x, y: y - 0.2, z, s: 0.4 + R() * 1.1, ry: R() * 6 }); }
    for (let i = 0; i < 190; i++) { const z = -140 + R() * 250, s = R() < 0.5 ? -1 : 1; stream.push({ x: s * (1.6 + R() * 2.4), y: h(s * 3, z) - 0.5 + R() * 0.2, z, s: 0.2 + R() * 0.7, ry: R() * 6 }); }
    for (let i = 0; i < 120; i++) { const s = i % 2 ? -1 : 1, z = s < 0 ? WALLZ + 6 + R() * 130 : -6 + R() * 110, y = 2 + R() * (TOP - 6); if (s < 0 && z > -2 && z < 18) continue; const x = s * 7.5 + cl(z, s < 0 ? 1 : 2) + s * (0.9 + R() * 0.8); cliff.push({ x, y, z, s: 1.6 + R() * 2.6, ry: R() * 6, rz: (R() - 0.5) * 0.5 }); }
    for (let i = 0; i < 26; i++) { const x = R() < 0.5 ? -29 - R() * 9 : -9.5 - R() * 2.0, y = R() * (TOP + 1); cliff.push({ x, y, z: WALLZ + 0.9 + R() * 0.5, s: 1.4 + R() * 1.6, ry: R() * 6 }); }
    for (let i = 0; i < 600; i++) { const x = (R() - 0.5) * 60, z = -130 + R() * 100, y = h(x, z); if (Math.abs(x) > 4) tuft.push({ x, y: y - 0.04, z, s: 0.6 + R() * 0.8, ry: R() * 6 }); }
    this.terrain.ground(pines, 2, 0.5); this.add(new Forest('spruce', pines, { near: 28 }).group); this.add(rocks(rk)); this.add(rocks(stream, { c: 0x6a6c68, seed: 7, moss: 0.2 })); this.add(rocks(cliff, { c: 0x7c766a, seed: 31, moss: 0.25, flat: 0.95 })); this.add(scatter(tuftGeo('dry', 1), tuft));
    this.add(new GrassRing(this.terrain, { mask: (x, z, y) => [y < -0.4 || Math.abs(x) > 6 && z > WALLZ && y < 10 ? 0 : 0.35 + fbm(x * 0.12, z * 0.12) * 0.8, 0.85, 0.45], height: 0.36 }).group);
    const mist = []; for (let i = 0; i < 50; i++) mist.push({ x: (R() - 0.5) * 40, y: 0.6 + R() * 4, z: -130 + R() * 200, s: 0.7 + R() }); this.add(mistBank(mist, { color: 0x5870a0, opacity: 0.13, size: 13 }));
    // 木桥与碉堡
    const bk = new Kit(7); for (let i = 0; i < 26; i++) bk.box(0.42, 0.10, 2.3 + (R() - 0.5) * 0.2, { c: 0x5a452f, l: 'wood', j: 0.4 }, -5.7 + i * 0.455, 0.66 + (R() - 0.5) * 0.03, 12, 0, (R() - 0.5) * 0.05, 0); for (const z of [-0.8, 0.8]) bk.cyl(0.17, 0.19, 12.4, { c: 0x4e3c2a, l: 'bark' }, 0, 0.46, 12 + z, 0, 0, Math.PI / 2); for (const z of [-1.08, 1.08]) { bk.cyl(0.035, 0.04, 12, { c: 0x5a452f, l: 'wood' }, 0, 1.55, 12 + z, 0, 0, Math.PI / 2); for (let x = -5.6; x < 6; x += 1.4) bk.cyl(0.04, 0.05, 1.0, { c: 0x5a452f, l: 'wood' }, x, 1.08, 12 + z); } for (const x of [-2.2, 2.2]) for (const z of [-0.8, 0.8]) bk.cyl(0.12, 0.14, 2.4, { c: 0x43352a, l: 'bark' }, x, -0.7, 12 + z, 0, 0, x * 0.05); this.add(bk.mesh());
    const bh = this.bh = new THREE.Group(); bh.position.copy(BH); bh.position.y = h(BH.x, BH.z); this.add(bh); bh.add(blockhouse(3, 6));
    for (let i = 0; i < 16; i++) { const a = -1.5 + i * 0.16, q = sack(1 + i % 4); q.position.set(Math.cos(a) * 4.6, (i % 2) * 0.28 + 0.1, Math.sin(a) * 4.6); q.rotation.y = -a + Math.PI / 2; bh.add(q); }
    this.slits = [];
    for (let i = 0; i < 4; i++) { const a = -0.2 + i * 0.5; const s = mesh(new THREE.BoxGeometry(0.15, 0.25, 0.8), M(0x1a0800, { emissive: 0xff8020, ei: 0 }), Math.cos(a) * 3.22, 3.5, Math.sin(a) * 3.22, false); s.rotation.y = -a; bh.add(s); this.slits.push(s); }
    this.bhLight = new THREE.PointLight(0xffa040, 0, 25, 1.8); this.bhLight.position.set(BH.x + 3, 4, BH.z); this.bhLight.userData.base = 0; this.add(this.bhLight);
    // 碉堡里的敌兵（从顶上能看见）
    this.bhMen = [];
    for (let i = 0; i < 3; i++) { const s = new Soldier({ kind: 'enemy', seed: 900 + i, rifleMode: 'hands' }); s.root.position.set(Math.cos(i * 2) * 1.5, 0.2, Math.sin(i * 2) * 1.5); s.root.rotation.y = 1.2; bh.add(s.root); this.bhMen.push(s); }
    // 南面：正面强攻的红军（被火力压住）
    this.front = [];
    for (let i = 0; i < 10; i++) { const x = (R() - 0.5) * 16, z = -24 - R() * 20; const n = this.npc({ kind: 'red', seed: 950 + i, x, z, yaw: 0, mode: i % 3 ? 'prone' : 'aim', rifleMode: 'hands' }); this.front.push(n); }
    // 照明弹
    this.flare = { t: 0, on: false, next: 14, pos: new THREE.Vector3(), vy: 0 };
    this.flareLight = new THREE.PointLight(0xfff0d0, 0, 160, 1.2); this.add(this.flareLight);
    this.flareMesh = mesh(new THREE.SphereGeometry(0.25, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(14, 13, 11) }), 0, -100, 0, false); this.add(this.flareMesh);
    this.spotted = 0;
    // 攀岩：岩点
    const HX0 = -22, HX1 = -12;
    const layout = (seed) => {
      const Q = rng(seed), L = [];
      for (let y = 1.2; y < TOP - 0.5; y += 1.05) for (let x = HX0; x <= HX1; x += 1.3) { if (Q() < 0.35) continue; L.push(new THREE.Vector3(x + (Q() - 0.5) * 0.7, y + (Q() - 0.5) * 0.4, WALLZ - 0.35)); }
      let cx = -17; for (let y = 1.2; y < TOP; y += 1.2) { cx = clamp(cx + (Q() - 0.5) * 2, HX0 + 1, HX1 - 1); if (!L.some(p => Math.hypot(p.x - cx, p.y - y) < 1.2)) L.push(new THREE.Vector3(cx, y, WALLZ - 0.35)); }
      return L;
    };
    // 用与操作完全相同的规则搜索：从任何能到达的岩点出发，都必须还能爬到崖顶
    const solvable = (L) => {
      this.holds = L; const dirs = [[0, 1], [0, -1], [1, 0.25], [-1, 0.25]], to = L.map((_, i) => dirs.map(d => this.pickHold(i, d[0], d[1])).filter(j => j >= 0)), s0 = this.startHold(), seen = new Set([s0]), q = [s0];
      while (q.length) for (const j of to[q.pop()]) if (!seen.has(j)) { seen.add(j); q.push(j); }
      const up = new Set([...seen].filter(i => L[i].y > TOP - 1.8)); if (!up.size) return false; let grew = true; while (grew) { grew = false; for (const i of seen) if (!up.has(i) && to[i].some(j => up.has(j))) { up.add(i); grew = true; } } return up.size === seen.size;
    };
    for (let seed = 1; seed < 400 && !solvable(layout(seed)); seed++);
    this.add(rocks(this.holds.map(p => ({ x: p.x, y: p.y, z: p.z + 0.14, s: 1, sx: 0.27, sy: 0.17, sz: 0.24, ry: R() * 3 })), { c: 0xa39c8c, seed: 3, moss: 0, flat: 0.85, res: 0.16 }));
    // 岩壁：层理、裂隙与小檐
    const nx = 110, ny = 230, wp = [], wn = [], ww = [], wc = [], wi = [], wz = (x, y) => { const f = fbm(x * 0.5 + 3, y * 0.5) * 0.9 - 0.45 + fbm(x * 2, y * 2) * 0.2, st = (fbm(x * 0.4, y * 2.4, 3) - 0.5) * 0.30, cr = -Math.pow(1 - Math.abs(fbm(x * 0.7 + 8, y * 0.22, 3) * 2 - 1), 9) * 0.45; return -(f + st) * 0.8 - cr * 0.6; };
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const x = -26.5 + i / nx * 19, y = -1.5 + j / ny * (TOP + 3), e = 0.1; const gx = (wz(x + e, y) - wz(x - e, y)) / (2 * e), gy = (wz(x, y + e) - wz(x, y - e)) / (2 * e), l = Math.hypot(gx, gy, 1); wp.push(x, y, WALLZ + 0.12 + wz(x, y)); wn.push(gx / l, gy / l, -1 / l); ww.push(0.05 + Math.max(0, gy) * 0.3, 0, 1, 0); const o = 0.82 + 0.3 * fbm(x * 0.8, y * 0.8); wc.push(o, o, o); if (i < nx && j < ny) { const a = j * (nx + 1) + i; wi.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); } }
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3)); wg.setAttribute('normal', new THREE.Float32BufferAttribute(wn, 3)); wg.setAttribute('aW', new THREE.Float32BufferAttribute(ww, 4)); wg.setAttribute('color', new THREE.Float32BufferAttribute(wc, 3)); wg.setIndex(wi); const wall = new THREE.Mesh(wg, terrainMat(['grass', 'dirt', 'rock', 'gravel'], { scale: [2, 2, 4.2, 2] })); wall.receiveShadow = wall.castShadow = true; this.add(wall);
    const wt = []; for (let i = 0; i < 90; i++) { const x = -25 + R() * 16, y = 1 + R() * TOP; wt.push({ x, y, z: WALLZ + 0.02 + wz(x, y), s: 0.35 + R() * 0.5, ry: R() * 6, rx: -0.5 }); } this.add(scatter(tuftGeo('dry', 2), wt));
    // 两处歇脚的岩台
    this.ledges = [12.5, 24.5].map(y => { this.add(rocks([-19.2, -17.6, -16.0, -14.8].map((x, i) => ({ x, y: y - 0.62, z: WALLZ - 0.02, s: 1, sx: 1.2, sy: 0.55, sz: 0.62, ry: i * 0.12 })), { c: 0x8a8274, seed: 41, moss: 0.4, flat: 0.7 })); return { y, x0: -19.5, x1: -14.5 }; });
    // "云贵川"：在前面攀爬的苗族小战士 + 垂下的绳子
    this.miao = new Soldier({ kind: 'red', seed: 5, rifle: false, near: 2, scale: 0.92, face: { age: 0.1, gaunt: 0.4, child: 0.55, noseW: 1.1, seed: 13 }, gear: { bandolier: 1, nades: 1 } }); this.add(this.miao.root); this.extras = [this.miao];
    const rk2 = new Kit(9); rk2.cyl(0.02, 0.02, 1, { c: 0xa08c5c, l: 'straw', seg: 7 }, 0, -0.5, 0); this.rope = mesh(rk2.geometry(), rk2.mesh().material, -16, TOP + 0.5, WALLZ - 0.5); this.rope.visible = false; this.add(this.rope);
    // 落石
    this.rocksFalling = [];
    this.rockG = rockGeo(2);
    this.nextRock = 5;
    // 手榴弹
    this.grenades = []; this.hits = 0; this.nades = 6;
    this.trajDots = [];
    const dotG = new THREE.SphereGeometry(0.035, 10, 8);
    for (let i = 0; i < 30; i++) { const d = new THREE.Mesh(dotG, new THREE.MeshBasicMaterial({ color: 0xffc040, transparent: true, opacity: 0.8 })); d.visible = false; this.add(d); this.trajDots.push(d); }
    // 起点
    this.spawnPlayer(-6, -110, 0);
    this.spawnSquad();
    this.stage = 'approach';
    this.grip = 100;
    this.checkpoint(true);
    this.saveExtra = () => ({ stage: this.stage, hold: this.holdIdx });
    this.loadExtra = (e = {}) => {
      this.spotted = 0;
      if (e.stage === 'climb') { this.stage = 'climb'; this.grip = 100; this.setHold(e.hold); }
      else if (e.stage === 'top') { this.stage = 'top'; this.nades = Math.max(this.nades, 3); }
    };
  }
  ground(x, z) {
    const y = this.terrain.heightAt(x, z);
    const n = this.terrain.normalAt(x, z);
    return { y, type: 'ground', wall: n.y < 0.55 };
  }
  camGround(x, z) { return Math.max(-0.5, Math.min(this.terrain.heightAt(x, z), this.stage === 'approach' && x < -7 && z > WALLZ - 1 ? -99 : 999)); }
  blocked(x, z) { return this.stage === 'approach' && (z > WALLZ - 1.2 || x < -40 || x > 30 || z < -125); }
  meters() {
    const p = this.player;
    const m = [{ id: 'hp', label: '生命', value: p.hp, color: '#c23a2a', warn: p.hp < 30 }];
    if (this.stage === 'climb') m.push({ id: 'gr', label: '握力', value: this.grip, color: '#d8a94a', warn: this.grip < 25 });
    else if (this.stage === 'top') m.push({ id: 'nd', label: '手榴弹', value: this.nades, max: 6, color: '#8a9a6a', text: `${this.nades} 颗` }, { id: 'hit', label: '命中碉堡', value: this.hits, max: 3, color: '#e0b25a', text: `${this.hits} / 3` });
    else m.push({ id: 'st', label: '体力', value: p.stamina, color: '#d8a94a' });
    if (this.flare.on) m.push({ id: 'sp', label: '暴露', value: this.spotted, color: '#ff7050', warn: this.spotted > 50 });
    return m;
  }
  start() {
    Music.play('tense');
    Audio.setAmb('river', 0.2); Audio.setAmb('wind', 0.08);
    UI.banner('第六章', '突破腊子口', '一九三五年九月十六日 · 夜 · 甘肃迭部');
    this.objective('摸到西侧绝壁下面', new THREE.Vector3(-17, 0, WALLZ - 3), '绝壁');
    UI.special('<b style="color:#ffd080;font-weight:400">照明弹升起时——不要动！</b><br><span class="k">Shift</span> 小跑');
    this.after(2, () => UI.say('云贵川', '跟着我，别出声。照明弹一亮，就趴着别动。', 3.5));
    this.zone(new THREE.Vector3(-17, 0, WALLZ - 3), 4, () => this.beginClimb());
  }
  /* ---------- 照明弹 ---------- */
  updateFlare(dt) {
    const f = this.flare;
    f.next -= dt;
    if (!f.on && f.next <= 0 && this.stage !== 'done') {
      f.on = true; f.t = 7; f.pos.set(4 + Math.random() * 6, 8, 10 + Math.random() * 10); f.vy = 26;
      Audio.sfx('flare'); UI.toast('照明弹！别动！', true);
    }
    if (f.on) {
      f.t -= dt; f.vy = Math.max(-1.2, f.vy - 14 * dt); f.pos.y += f.vy * dt;
      const k = Math.min(1, (7 - f.t) * 2) * Math.min(1, f.t / 1.5);
      this.flareLight.position.copy(f.pos); this.flareLight.intensity = 2600 * k;
      this.flareMesh.position.copy(f.pos); this.flareMesh.visible = true;
      if (Math.random() < dt * 20) FX.add.emit({ pos: f.pos, count: 1, spread: 0.2, vel: { x: 0, y: -1, z: 0 }, velSpread: 0.5, life: 0.6, size: 0.4, color: 0xffffff, colorEnd: 0xffa040 });
      // 移动就会暴露
      const moving = this.stage === 'approach' ? this.player.moving : this.stage === 'climb' ? this.climbing > 0 : false;
      if (moving && k > 0.3) this.spotted = Math.min(100, this.spotted + dt * 90);
      else this.spotted = Math.max(0, this.spotted - dt * 25);
      if (this.spotted >= 100 && !this.failed) { this.spotted = 30; this.exposed(); }
      if (f.t <= 0) { f.on = false; f.next = 11 + Math.random() * 6; this.flareLight.intensity = 0; this.flareMesh.visible = false; this.spotted = 0; }
    }
  }
  exposed() {
    UI.say('', '<span style="color:#ff8a70">被发现了！</span>', 1.5);
    const P = this.player.pos;
    for (let i = 0; i < 10; i++) setTimeout(() => { const from = new THREE.Vector3(8 + Math.random() * 3, TOP + 6, 4 + Math.random() * 6); FX.tracer(from, P.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 2, (Math.random() - 0.5) * 3)), 200); Audio.sfx('mg', 40); }, i * 70);
    if (this.stage === 'approach') { const gp = P.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, 0, 2)); setTimeout(() => { FX.explosion(gp, 0.6); Audio.sfx('boom', 5); this.rig.shake(0.6); }, 900); }
    this.player.hurt(30, '暴露在照明弹下');
  }
  /* ---------- 攀岩 ---------- */
  async beginClimb() {
    if (this.stage !== 'approach') return;
    this.stage = 'climb';
    this.objective('攀上绝壁', new THREE.Vector3(-17, TOP, WALLZ), '崖顶');
    UI.special('<span class="k">W A S D</span> 抓向那个方向的岩点<br>停在<b style="font-weight:400;color:#e0b25a">岩台</b>上可以恢复握力<br>听见碎石声——赶紧横着躲开<br><b style="color:#ffd080;font-weight:400">照明弹亮时不要动</b>');
    // 找最低的起始岩点
    const best = this.startHold();
    this.setHold(best);
    this.customPlayer = true; this.customCamera = true;
    for (const f of this.squad.list) if (!f.dead) { f.state = 'hold'; f.mode = 'idle'; }
    this.miaoY = 6; this.climbing = 0;
    this.checkpoint(true);
    await UI.say('云贵川', '我先上，到顶了放绳子。你踩着我踩过的地方！', 3);
  }
  setHold(i) { this.holdIdx = i; const p = this.holds[i]; this.climbPos = p.clone(); this.player.pos.set(p.x, p.y - 1.6, p.z - 0.05); }
  /** 起始岩点：最低一排里离正中最近的 */
  startHold() { let best = -1; this.holds.forEach((p, i) => { if (p.y < 2 && (best < 0 || Math.abs(p.x + 17) < Math.abs(this.holds[best].x + 17))) best = i; }); return best; }
  /** 从岩点 i 朝 (dx,dy) 能抓到的下一个岩点，没有则返回 -1 */
  pickHold(i0, dx, dy) {
    const cur = this.holds[i0]; let best = -1, bs = -1e9;
    this.holds.forEach((p, i) => { if (i === i0) return; const vx = p.x - cur.x, vy = p.y - cur.y, d = Math.hypot(vx, vy); if (d < 0.5 || d > 2.0) return; const dot = (vx * dx + vy * dy) / d; if (dot < 0.35) return; const sc = dot * 2.2 - d * 0.5; if (sc > bs) { bs = sc; best = i; } });
    return best;
  }
  tryReach(dx, dy) {
    const best = this.pickHold(this.holdIdx, dx, dy);
    if (best < 0) { UI.toast('够不着——换个方向'); return; }
    this.from = this.holds[this.holdIdx].clone(); this.holdIdx = best; this.climbing = 0.45;
    this.grip = Math.max(0, this.grip - 2.5);
    Audio.sfx('step');
  }
  onLedge() { const y = this.holds[this.holdIdx].y - 1.4; return this.ledges.some(l => Math.abs(y - l.y) < 1.1); }
  updateClimb(dt) {
    const P = this.player;
    if (this.climbing > 0) {
      this.climbing -= dt;
      const k = 1 - Math.max(0, this.climbing) / 0.45;
      this.climbPos.lerpVectors(this.from, this.holds[this.holdIdx], k * k * (3 - 2 * k));
    } else if (input.enabled && !this.failed) {
      if (input.hit('w')) this.tryReach(0, 1); else if (input.hit('s')) this.tryReach(0, -1);
      else if (input.hit('a')) this.tryReach(1, 0.25); else if (input.hit('d')) this.tryReach(-1, 0.25);
    }
    // 握力
    const ledge = this.onLedge();
    if (ledge) { this.grip = Math.min(100, this.grip + dt * 22); if (!this._ledgeCp || this._ledgeCp !== this.holdIdx) { this._ledgeCp = this.holdIdx; if (this.cp?.extra?.hold !== this.holdIdx) this.checkpoint(); } }
    else this.grip = Math.max(0, this.grip - dt * 1.2);
    if (this.grip <= 0 && !this.failed) { Audio.sfx('fall'); P.hurt(999, '握不住，从绝壁上摔了下去'); }
    P.pos.set(this.climbPos.x, this.climbPos.y - 1.55, WALLZ - 0.52);
    const s = P.s; s.update(dt, this.climbing > 0 ? 3 : 0, this.failed ? 'dead' : ledge && this.climbing <= 0 ? 'idle' : 'climb');
    P.root.position.copy(P.pos); P.root.rotation.y = 0;
    // 云贵川在上方
    this.miaoY = Math.min(TOP + 0.5, Math.max(this.miaoY, this.climbPos.y + 5) + dt * 0.3);
    this.miao.root.position.set(-16 + Math.sin(this.miaoY) * 1.2, this.miaoY - 1.6, WALLZ - 0.55);
    this.miao.update(dt, this.miaoY < TOP ? 1 : 0, this.miaoY < TOP ? 'climb' : 'help');
    if (this.miaoY >= TOP && !this.rope.visible) { this.rope.visible = true; this.rope.scale.y = TOP - 1; UI.say('云贵川', '绳子放下来了！抓住往上爬！', 2.5); }
    // 落石
    this.nextRock -= dt;
    if (this.nextRock <= 0) {
      this.nextRock = 3.5 + Math.random() * 3;
      const x = this.climbPos.x + (Math.random() - 0.5) * 2.5;
      this.rocksFalling.push({ x, y: Math.min(TOP + 2, this.climbPos.y + 16), vy: 0, warn: 1.3, m: null });
      Audio.sfx('grenade');
    }
    for (let i = this.rocksFalling.length - 1; i >= 0; i--) {
      const r = this.rocksFalling[i];
      if (r.warn > 0) { r.warn -= dt; if (Math.random() < dt * 25) FX.norm.emit({ pos: { x: r.x, y: r.y, z: WALLZ - 0.4 }, count: 1, spread: 0.4, vel: { x: 0, y: -4, z: 0 }, velSpread: 0.5, life: 1, size: 0.08, color: 0xa09a90, gravity: 10 }); continue; }
      if (!r.m) { r.m = rocks([{ x: 0, y: 0, z: 0, s: 0.42 }], { seed: 2 }); r.m.position.set(r.x, r.y, WALLZ - 0.7); this.add(r.m); }
      r.vy -= 22 * dt; r.y += r.vy * dt; r.m.position.y = r.y; r.m.rotation.x += dt * 5;
      const dy = r.y - (this.climbPos.y - 0.5);
      if (Math.abs(r.x - this.climbPos.x) < 0.85 && Math.abs(dy) < 1.2 && !r.hit) { r.hit = true; P.hurt(34, '被落石砸中'); this.rig.shake(0.6); }
      if (r.y < -2) { this.group.remove(r.m); this.rocksFalling.splice(i, 1); }
    }
    // 到顶
    if (this.climbPos.y > TOP - 1.8 && this.climbing <= 0 && this.stage === 'climb') this.reachTop();
    // 相机
    const c = this.climbPos;
    this.cy = damp(this.cy ?? c.y, c.y, 4, dt);
    this.camYaw = clamp((this.camYaw || 0) - input.mdx * 0.002, -0.8, 0.8);
    const want = new THREE.Vector3(c.x + Math.sin(this.camYaw) * 7.5, Math.max(this.cy - 0.6, 1.2), WALLZ - Math.cos(this.camYaw) * 6.2);
    camera.position.lerp(want, 1 - Math.exp(-6 * dt));
    camera.lookAt(c.x, this.cy + 1.2, WALLZ);
    followShadow(P.pos);
    UI.objSub(this.rocksFalling.some(r => r.warn > 0) ? '上面有碎石落下来！' : ledge ? '在岩台上歇口气' : `离崖顶 ${Math.max(0, Math.round(TOP - c.y))} 米`);
  }
  async reachTop() {
    this.stage = 'top-move';
    input.enabled = false;
    await UI.fade(1, 0.8);
    // 移到碉堡正上方的崖边
    this.climbPos = null;
    const P = this.player;
    this.edge = new THREE.Vector3(-8.4, this.terrain.heightAt(-8.4, 8), 8);
    P.pos.copy(this.edge); P.root.position.copy(P.pos); P.root.rotation.y = Math.PI / 2;
    this.miao.root.position.set(-9.4, this.terrain.heightAt(-9.4, 10.8), 10.8); this.miao.root.rotation.y = Math.PI / 2;
    // 一班也爬上来了
    this.squad.list.filter(f => !f.dead).forEach((f, i) => { f.state = 'hold'; f.mode = 'crouch'; f.pos.set(-10.5 - i * 1.1, 0, 4.5 + (i % 2) * 2); f.pos.y = this.terrain.heightAt(f.pos.x, f.pos.z); f.yaw = Math.PI / 2; });
    this.stage = 'top';
    this.aimYaw = 0.35; this.aimPitch = -1.05; this.charge = 0;
    this.checkpoint(true);
    this.objective('往碉堡里扔手榴弹', BH.clone().setY(6), '碉堡');
    UI.special('移动鼠标 瞄准<br><span class="k">鼠标左键</span> 按住蓄力，松开投掷<br>碉堡<b style="color:#e0b25a;font-weight:400">没有顶盖</b>——扔进去！');
    lockPointer(true);
    await UI.fade(0, 0.8);
    input.enabled = true;
    await UI.say('云贵川', '看！碉堡是敞着顶的！往里扔！', 3);
  }
  updateTop(dt) {
    const P = this.player;
    if (input.enabled && !this.failed) { this.aimYaw = clamp(this.aimYaw - input.mdx * 0.0022, -0.9, 0.9); this.aimPitch = clamp(this.aimPitch - input.mdy * 0.0022, -1.45, 0.4); }
    const dir = new THREE.Vector3(Math.cos(this.aimPitch) * Math.cos(this.aimYaw), Math.sin(this.aimPitch), Math.cos(this.aimPitch) * Math.sin(this.aimYaw));
    // 相机：肩后
    const eye = this.edge.clone().add(new THREE.Vector3(-1.4, 5, -1.6));
    camera.position.lerp(eye, 1 - Math.exp(-8 * dt));
    camera.lookAt(eye.clone().addScaledVector(dir, 10));
    // 蓄力与投掷
    const throwing = input.mouseDown && input.enabled && this.nades > 0 && !this.failed;
    if (throwing) this.charge = Math.min(1, this.charge + dt * 0.8);
    const v0 = 2.5 + this.charge * 12;
    const vel = dir.clone().multiplyScalar(v0);
    const origin = this.edge.clone().add(new THREE.Vector3(0.3, 1.7, 0));
    // 轨迹预览
    const p = origin.clone(), v = vel.clone();
    this.trajDots.forEach((d, i) => { for (let k = 0; k < 5; k++) { v.y -= 9.8 * 0.02; p.addScaledVector(v, 0.02); } d.position.copy(p); d.visible = i > 1 && this.nades > 0 && p.y > -1; d.material.opacity = 0.9 - i * 0.02; });
    if (!input.mouseDown && this.charge > 0) {
      this.nades--; this.grenades.push({ p: origin.clone(), v: vel.clone(), m: grenade(), fuse: 4 });
      this.add(this.grenades[this.grenades.length - 1].m);
      this.charge = 0; Audio.sfx('grenade'); P.s.throwT = 1;
    }
    P.s.throwT = Math.max(0, (P.s.throwT || 0) - dt * 2);
    P.s.update(dt, 0, this.charge > 0 ? 'throw' : P.s.throwT > 0 ? 'throw' : 'crouch');
    if (this.charge > 0) P.s.throwT = 0.2;
    P.root.rotation.y = Math.PI / 2 - this.aimYaw;
    // 手榴弹飞行
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i]; g.v.y -= 9.8 * dt; g.p.addScaledVector(g.v, dt); g.m.position.copy(g.p); g.m.rotation.x += dt * 10;
      const inside = Math.hypot(g.p.x - BH.x, g.p.z - BH.z) < 2.8 && g.p.y < this.bh.position.y + 6.2;
      const gy = this.terrain.heightAt(g.p.x, g.p.z);
      if (inside || g.p.y < gy + 0.1 || g.p.y < -1) {
        this.group.remove(g.m); this.grenades.splice(i, 1);
        const at = inside ? new THREE.Vector3(BH.x, this.bh.position.y + 1, BH.z) : new THREE.Vector3(g.p.x, Math.max(gy, -0.8), g.p.z);
        setTimeout(() => { FX.explosion(at, inside ? 1.1 : 0.8); Audio.sfx('boom', 25); this.rig.shake(0.3); }, inside ? 600 : 300);
        if (inside) { this.hits++; UI.toast(`命中碉堡！（${this.hits}/3）`); if (this.hits >= 3) this.after(1.5, () => this.victory()); }
        else UI.toast('没扔进去');
      }
    }
    if (this.nades <= 0 && this.grenades.length === 0 && this.hits < 3 && !this._resupply) {
      this._resupply = true;
      const giver = this.squad.list.find(f => !f.dead);
      UI.say(giver ? giver.m.name : '云贵川', '接着！我这还有！', 2);
      this.after(1.5, () => { this.nades = 4; this._resupply = false; });
    }
    // 碉堡还击
    if (Math.random() < dt * 1.5 && this.hits < 3) { const from = new THREE.Vector3(BH.x + 2, this.bh.position.y + 5, BH.z); FX.tracer(from, this.edge.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, 1 + Math.random() * 3, (Math.random() - 0.5) * 4)), 180); Audio.sfx('rifle', 20); if (Math.random() < 0.12) P.hurt(8, '被碉堡里的敌人击中'); }
    followShadow(this.edge);
  }
  async victory() {
    if (this.stage === 'done') return;
    this.stage = 'done'; this.objective('');
    this.trajDots.forEach(d => d.visible = false);
    await UI.say('石根', '打哑了！发信号！', 2);
    Audio.sfx('flare');
    const sig = FX; for (let i = 0; i < 30; i++) setTimeout(() => sig.add.emit({ pos: { x: -9, y: 17 + i * 1.2, z: 8 }, count: 3, spread: 0.3, vel: { x: 0, y: 2, z: 0 }, life: 1.2, size: 0.8, color: 0xff4020, colorEnd: 0xff8040 }), i * 40);
    this.flareLight.color.set(0xff5030); this.flareLight.position.set(-10, TOP + 30, 8); this.flareLight.intensity = 2200;
    await wait(1200);
    Audio.sfx('bugle');
    for (const n of this.front) { n.mode = 'run'; this.setPath(n, [[n.pos.x, n.pos.z], [0, 6], [8, 20]]); n.speed = 4.5; n.walkMode = 'run'; n.loop = false; }
    this.bhMen.forEach(s => s.root.visible = false);
    this.rig.fixed = { pos: new THREE.Vector3(-6, 14, -20), look: new THREE.Vector3(0, 1, 6), speed: 1.5 };
    this.customCamera = false;
    await UI.say('', '冲锋号响了。崖上崖下，一齐杀声震天。', 4);
    this.complete();
  }
  failText(r) { return r === '暴露在照明弹下' ? '照明弹亮起的时候，任何动静都会招来子弹。<br>停下，等它熄灭再走。' : r?.includes('摔') ? '握力耗尽了。<br>在岩台上停一停，恢复握力再往上。' : undefined; }
  onRespawn() { if (this.stage === 'approach') { this.customPlayer = false; this.customCamera = false; } this.flare.on = false; this.flare.next = 8; this.flareLight.intensity = 0; this.flareMesh.visible = false; this.rocksFalling.forEach(r => r.m && this.group.remove(r.m)); this.rocksFalling = []; }
  restoreCheckpoint() {
    if (this.cp.extra?.stage === 'climb' || this.cp.extra?.stage === 'top') { this.player.hp = this.cp.hp; this.player.forceMode = null; this.loadExtra(this.cp.extra); return; }
    super.restoreCheckpoint();
  }
  tick(dt) {
    const P = this.player;
    this.updateFlare(dt);
    if (this.stage === 'approach') {
      P.forceMode = this.flare.on && !P.moving ? 'crouch' : null;
      if (this.failed) P.forceMode = 'dead';
    } else if (this.stage === 'climb') this.updateClimb(dt);
    else if (this.stage === 'top') this.updateTop(dt);
    else if (this.stage === 'done') { P.s.update(dt, 0, 'cheer'); }
    // 碉堡枪眼闪光：一直在压制正面
    const firing = this.stage !== 'done';
    this.slits.forEach((s, i) => { s.material.emissiveIntensity = firing && Math.random() < 0.4 ? 3 : 0.2; });
    this.bhLight.intensity = firing ? (Math.random() < 0.4 ? 40 : 5) : 0;
    if (firing && Math.random() < dt * 5) { const from = new THREE.Vector3(BH.x + 3, this.bh.position.y + 3.5, BH.z - 1); const to = new THREE.Vector3((Math.random() - 0.5) * 16, 0.3, -20 - Math.random() * 25); FX.tracer(from, to, 200); if (Math.random() < 0.3) Audio.sfx('mg', from.distanceTo(P.pos)); }
    if (firing && Math.random() < dt * 0.4) { const p = new THREE.Vector3((Math.random() - 0.5) * 14, 0, -10 - Math.random() * 18); p.y = this.terrain.heightAt(p.x, p.z); FX.explosion(p, 0.7); Audio.sfx('boom', p.distanceTo(P.pos)); }
    for (const m of this.bhMen) m.update(dt, 0, 'aim');
  }
}
