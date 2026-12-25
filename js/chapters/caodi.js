// 第五章 · 过草地（1935年8月）
import { THREE, scene, setEnv, fbm, rng, input, clamp, damp, grade } from '../core.js';
import { Level } from '../level.js';
import { Terrain, Water, farRing, mountain, GrassRing, mistBank, plume, Weather, WIND } from '../world.js';
import { Soldier, scatter, tuftGeo, house, pot, firepit, Kit, surface, M, mesh } from '../models.js';
import { FX } from '../fx.js';
import { UI, wait } from '../ui.js';
import { Audio, Music } from '../audio.js';
import { S } from '../state.js';

export const music = 'sad';
export function diary() {
  return [{ head: '八月二十一日', date: '毛儿盖 · 阴，有雨', text: '明天进草地。\n\n通司（翻译）说，草地里没有路，没有人家，连一棵树都没有。草底下是烂泥潭，踩错一步，人就陷下去，拉都拉不上来。\n\n每人发了十几斤青稞，炒熟了磨成面，装在米袋里。老班长把他那根针弯的鱼钩又磨了磨。\n\n他说：进了草地，只管踩着前面人的脚印走。', fact: '松潘草地位于川西北，纵横数百里，海拔3500米以上，气候恶劣，一日数变。草丛下是积水的泥沼，一旦陷入往往难以自拔。1935年8月，红军在极度缺粮的情况下，用了六七天时间走出草地，大批战士牺牲在这片沼泽里。' }];
}
export function afterword(S, L) {
  const zhou = S.member('zhou');
  return `走出草地的时候，前面的班佑升起了炊烟。<br>${zhou && !zhou.alive ? '老班长没能走出来。他的鱼钩你一直带在身上，后来你把它交给了连队，放进了纪念馆。' : '老班长一路钓鱼给大家熬汤，自己一口也舍不得喝。'}<br>据统计，仅红一方面军在草地就牺牲了数百人——他们大多是饿死、冻死，或者陷进了泥沼。<br><br><span style="color:#a89c86">出了草地，红军在包座打了个大胜仗。北上的路，只剩最后一道天险：腊子口。</span>`;
}

// 路线（从南往北）
const ROUTE = [[0, 190], [14, 150], [-10, 112], [8, 70], [-6, 30], [4, 0], [18, -40], [-4, -82], [10, -122], [-6, -160], [0, -196]];
const CAMP = new THREE.Vector3(4, 0, 0);
function segDist(x, z) { let best = 1e9, bt = 0, acc = 0; for (let i = 1; i < ROUTE.length; i++) { const [ax, az] = ROUTE[i - 1], [bx, bz] = ROUTE[i]; const vx = bx - ax, vz = bz - az, L = Math.hypot(vx, vz); const t = clamp(((x - ax) * vx + (z - az) * vz) / (L * L), 0, 1); const d = Math.hypot(x - ax - vx * t, z - az - vz * t); if (d < best) { best = d; bt = acc + t * L; } acc += L; } return [best, bt]; }
// 路线上故意埋的几处泥沼（路标被冲歪了，需要探路绕开）
const TRAPS = [[12, 140, 3.2], [2, 88, 3.5], [-2, 44, 3], [10, -20, 3.4], [4, -104, 3.4], [-4, -148, 3]];
const bogRaw = (x, z) => fbm(x * 0.07 + 11, z * 0.07 - 4, 3);
function isBog(x, z) {
  for (const [tx, tz, r] of TRAPS) if (Math.hypot(x - tx, z - tz) < r) return true;
  const [d] = segDist(x, z);
  if (d < 2.2) return false;
  if (Math.hypot(x - CAMP.x, z - CAMP.z) < 12) return false;
  return bogRaw(x, z) > 0.56;
}

export default class Caodi extends Level {
  build() {
    this.dayEnv = {
      sky: { top: 0x4c6480, horizon: 0xc4c4b4, bottom: 0x8a8a74, sunColor: 0xffe8c0, sunSize: 0.6, glow: 0.7, clouds: 0.84, cloudColor: 0xd4d4cc, cloudDark: 0x5c6670, cloudH: 1.0 },
      sunDir: [0.42, 0.36, -0.72], sunLight: 0xffe8c4, sunI: 2.5, hemiSky: 0xb0bcc8, hemiGround: 0x4c4c30, hemiI: 0.3, env: 1.15,
      fog: { color: 0xa8b0a8, density: 0.0062, falloff: 0.030, base: 0, sun: 0.8, sunColor: 0xffdca0 }, exposure: 1.22, rays: 0.7, smoke: 0xc4c4bc,
      grade: { sat: 0.90, contrast: 1.12, vignette: 0.36, tint: 0xfbfaf0, shadow: 0x020405 }, bloom: { strength: 0.24, threshold: 1.05 }, shadow: 36,
    };
    setEnv(this.dayEnv);
    const R = rng(99);
    const h = this.h = (x, z) => {
      let y = fbm(x * 0.02, z * 0.02) * 1.6 - 0.4; if (isBog(x, z)) y -= 0.18; const far = Math.max(0, Math.hypot(x, z * 0.6) - 150);
      return y + far * 0.05 + (fbm(x * 0.55, z * 0.55, 2) - 0.5) * 0.16;
    };
    this.terrain = new Terrain({ size: 300, sizeZ: 420, seg: 300, height: h, waterY: -0.35, layers: ['grass', 'dry', 'mud', 'dirt'], surf: (x, z, y, s) => {
      const n = fbm(x * 0.15, z * 0.15); if (y < -0.22) return [0.25, 0, 1.3, 0]; if (isBog(x, z)) return [1.2, 0, 0.55 * (n > 0.5 ? 1.5 : 0.7), 0, 0.85, 1.25, 0.62]; // 泥沼：更绿、更“肥”
      const [d] = segDist(x, z), t = clamp(1.4 - d / 0.9, 0, 1); return [0.35, 1.1 * (1 - t * 0.7), t * 0.9 + (n > 0.62 ? 0.35 : 0), t * 0.5];
    } });
    this.add(this.terrain.mesh);
    this.add(farRing({ inner: 200, outer: 2600, height: (x, z, r) => fbm(x * 0.004, z * 0.004) * 70 * Math.min(1, (r - 200) / 500) + mountain(x, z, 0.0016, 6) * 420 * clamp((r - 700) / 1100, 0, 1) - 2, surf: (x, z, y, s) => { const sn = clamp((y - 210) / 60, 0, 1); return [0.5 * (1 - sn), 1 - sn, s > 0.35 ? 0.8 : 0, sn * 2]; }, layers: ['grass', 'dry', 'rock', 'snow'], forest: 0.05 }));
    // 水洼：映着天光
    this.water = new Water({ w: 300, d: 420, seg: 40, y: -0.35, terrain: this.terrain, deep: 0x0e1410, shallow: 0x2e3020, foamAmt: 0, shore: 0.12, amp: 0.004, clarity: 2.4, rough: 0.35, reflect: true, sunK: 0.6 });
    this.add(this.water.mesh); this.waterY = -0.35;
    // 草海与草墩
    this.grass = new GrassRing(this.terrain, { mask: (x, z, y) => { if (y < -0.30) return [0]; const [d] = segDist(x, z); return isBog(x, z) ? [0.95, 0.72, 0.0] : [clamp(0.25 + d * 0.5, 0, 1), 0.8 + fbm(x * 0.06, z * 0.06) * 0.7, 0.78]; }, base: [0.050, 0.062, 0.018], tip: [0.17, 0.26, 0.055], dry: [0.40, 0.33, 0.14], height: 0.52, width: 0.0105, blades: 8, radius: 28, flower: 0.03 }); this.add(this.grass.group); this.water.hide.push(this.grass.group);
    const tus = [], reeds = []; for (let i = 0; i < 5200; i++) { const x = -130 + R() * 260, z = -200 + R() * 400, y = h(x, z), [d] = segDist(x, z); if (d < 1.6) continue; if (y < -0.2 && y > -0.6 && R() < 0.5) reeds.push({ x, y: y - 0.05, z, s: 0.55 + R() * 0.5, ry: R() * 6 }); else if (!isBog(x, z) && R() < 0.45) tus.push({ x, y: y - 0.05, z, s: 0.7 + R() * 0.6, ry: R() * 6 }); }
    [1, 2, 3].forEach(q => this.add(scatter(tuftGeo('tussock', q), tus.filter((_, i) => i % 3 === q - 1), { shadow: true }))); this.add(scatter(tuftGeo('reed', 1), reeds, { shadow: false }));
    // 贴地的水汽
    const mist = []; for (let i = 0; i < 110; i++) mist.push({ x: (R() - 0.5) * 240, y: 0.6 + R() * 2.2, z: (R() - 0.5) * 400, s: 0.7 + R() * 1.3 }); const mb = mistBank(mist, { color: 0xc4ccc4, opacity: 0.17, size: 18 }); this.add(mb); this.water.hide.push(mb); this.mist = mb;
    // 路标：前面部队留下的草结竹竿
    this.markers = []; const pk = new Kit(6);
    for (let i = 0; i < ROUTE.length - 1; i++) {
      const [ax, az] = ROUTE[i], [bx, bz] = ROUTE[i + 1], n = Math.max(1, Math.floor(Math.hypot(bx - ax, bz - az) / 12));
      for (let k = 0; k < n; k++) { const t = k / n, x = ax + (bx - ax) * t + 1.2, z = az + (bz - az) * t; pk.at(x, h(x, z), z, (R() - 0.5) * 0.2, R() * 6, (R() - 0.5) * 0.3, () => { pk.cyl(0.016, 0.024, 1.8, { c: 0x8a7a48, l: 'wood', seg: 7 }, 0, 0.85, 0); for (let q = 0; q < 16; q++) { const a = q * 0.39; pk.add(new THREE.ConeGeometry(0.007, 0.26, 4), { c: 0xb89c54, l: 'straw' }, Math.cos(a) * 0.05, 1.42 + (q % 2) * 0.12, Math.sin(a) * 0.05, Math.sin(a) * 0.8, 0, -Math.cos(a) * 0.8); } pk.add(new THREE.TorusGeometry(0.035, 0.016, 6, 12).rotateX(Math.PI / 2), { c: 0x9a8044, l: 'straw' }, 0, 1.46, 0); }); }
    }
    // 先行部队丢下的东西
    for (let i = 0; i < 9; i++) { const [d0] = [0], j = 1 + i, [ax, az] = ROUTE[j % (ROUTE.length - 1)], x = ax + (R() - 0.5) * 4 + 2.4, z = az + 6 + R() * 8, y = h(x, z); if (y > -0.25 && !isBog(x, z)) pk.at(x, y + 0.02, z, 0, R() * 6, 0.2, () => { pk.box(0.30, 0.10, 0.22, { c: 0x6b6e5a, l: 'canvas', b: 0.03 }, 0, 0.05, 0); pk.cyl(0.036, 0.036, 0.075, { c: 0x9a978c, r: 0.35 }, 0.3, 0.036, 0.1, 0, 0, Math.PI / 2); }); }
    this.add(pk.mesh());
    // 野菜
    this.plants = [];
    const kinds = ['onion', 'plantain', 'wolf', 'mush'];
    for (let i = 0; i < 70; i++) {
      const t = R();
      const [d, along] = [0, 0];
      const idx = Math.floor(R() * (ROUTE.length - 1)); const [ax, az] = ROUTE[idx], [bx, bz] = ROUTE[idx + 1];
      let x = ax + (bx - ax) * t + (R() - 0.5) * 18, z = az + (bz - az) * t + (R() - 0.5) * 6;
      if (isBog(x, z) || h(x, z) < -0.3) continue;
      const kind = kinds[Math.floor(R() * 4)];
      const g = this.plant(kind); g.position.set(x, h(x, z), z); g.rotation.y = R() * 6; this.add(g);
      const p = { g, kind, eaten: false };
      this.plants.push(p);
      this.interactable({ pos: g.position, r: 1.5, text: () => `采来吃（${{ onion: '紫色圆球花', plantain: '贴地宽叶', wolf: '粉白小花一簇簇', mush: '红伞白点蘑菇' }[kind]}）`, enabled: () => !p.eaten && this.phase !== 1, use: () => this.eat(p) });
    }
    // 泥沼气泡
    this.bubbles = [];
    for (let i = 0; i < 500 && this.bubbles.length < 120; i++) { const x = -60 + R() * 120, z = -200 + R() * 400; if (isBog(x, z)) this.bubbles.push(new THREE.Vector3(x, h(x, z) + 0.05, z)); }
    // 探路标记
    const disc = new THREE.CircleGeometry(0.55, 14); disc.rotateX(-Math.PI / 2);
    this.probeMarks = [];
    for (let i = 0; i < 120; i++) { const m = new THREE.Mesh(disc, new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0, depthWrite: false })); m.visible = false; m.renderOrder = 4; this.add(m); this.probeMarks.push({ m, t: 0 }); }
    this.probeCd = 0;
    // 营地
    this.camp = CAMP.clone(); this.camp.y = h(CAMP.x, CAMP.z);
    this.firepit = new THREE.Group(); this.firepit.position.copy(this.camp); this.add(this.firepit);
    this.firepit.add(pot(), firepit());
    this.campLight = new THREE.PointLight(0xff8a40, 0, 24, 1.6); this.campLight.position.copy(this.camp).add(new THREE.Vector3(0, 1.2, 0)); this.campLight.userData.base = 34; this.add(this.campLight);
    this.campFire = FX.addFire(this.camp.clone().add(new THREE.Vector3(0, 0.1, 0)), 0.52, this.campLight); this.campFire.on = false;
    // 出口：班佑的炊烟
    this.exit = new THREE.Vector3(0, h(0, -194), -194);
    [[-8, -205, 0.2], [6, -209, -0.1], [17, -201, -0.4], [-18, -198, 0.6]].forEach(([x, z, r], i) => { const hs = house({ w: 5.5 + i * 0.3, d: 4.2, h: 2.5, rise: 1.0, mud: true, thatch: true, lit: true, seed: 300 + i, clutter: true, porch: false }); hs.position.set(x, h(x, z) - 0.1, z); hs.rotation.y = r; this.add(hs); });
    this.smokeAt = [new THREE.Vector3(-8, h(-8, -205) + 3, -205), new THREE.Vector3(16, h(16, -200) + 3, -200)];
    for (const p of this.smokeAt) this.add(plume(p.x, p.y, p.z, { h: 34, w: 4.5, color: 0xa8a8a4, top: 0xc8c8c4, opacity: 0.5, lean: 0.4 }));
    // 雨
    this.rain = new Weather({ count: 6000, type: 'rain', area: 15, height: 12, size: 0.011, speed: 15, wind: [2.5, 0], color: 0xc8d4e0, opacity: 0.42 });
    this.rain.points.visible = false; this.add(this.rain.points);
    this.rainT = 25; this.raining = 0;

    this.spawnPlayer(0, 186, Math.PI); this.rig.pitch = 0.16;
    this.spawnSquad();
    this.squadGap = 1.1; this.squadSpread = 0; // 草地里一个踩着一个的脚印走
    this.sink = 0; this.nausea = 0;
    this.food = S.run.food;
    this.day = 1; this.phase = 0;
    this.checkpoint(true);
    this.saveExtra = () => ({ food: this.food });
    this.loadExtra = (e) => { this.food = Math.max(25, e?.food ?? this.food); this.sink = 0; };
  }
  plant(kind) {
    const k = new Kit(Math.floor(Math.random() * 9999)), R = k.R;
    const leaf = (len, w, c, o = {}) => k.add(surface((u, v) => { const q = w * Math.sin(Math.PI * Math.pow(v, 0.7)) * (1 + 0.08 * Math.sin(v * 22)), x = (u - 0.5) * 2 * q; return [x, len * v * (o.up ?? 0.25) - Math.abs(u - 0.5) * -0.35 * q - (o.droop ?? 0.18) * len * v * v, len * v * (o.out ?? 0.95)]; }, 6, 9), { c, l: 'leather', r: 0.55, f: (x) => Math.abs(x) < w * 0.06 ? 1.5 : 1 });
    if (kind === 'onion') { for (let i = 0; i < 12; i++) { const a = R() * 6.28, o = 0.05 + R() * 0.13, hh = 0.26 + R() * 0.18; k.tube([[Math.cos(a) * 0.02, 0, Math.sin(a) * 0.02], [Math.cos(a) * o * 0.4, hh * 0.6, Math.sin(a) * o * 0.4], [Math.cos(a) * o, hh, Math.sin(a) * o]], 0.0045, { c: 0x4a7a34, seg: 5 }); } for (let s = 0; s < 3; s++) { const a = s * 2.1, ox = Math.cos(a) * 0.07, oz = Math.sin(a) * 0.07, hh = 0.44 + s * 0.05; k.tube([[0, 0, 0], [ox * 0.4, hh * 0.5, oz * 0.4], [ox, hh, oz]], 0.0045, { c: 0x5a8a44 }); for (let i = 0; i < 60; i++) { const u = 1 - 2 * (i + 0.5) / 60, r = Math.sqrt(1 - u * u), b = i * 2.4; k.add(new THREE.ConeGeometry(0.0085, 0.024, 5), { c: i % 3 ? 0x8a4ac0 : 0xb07ad8, r: 0.6, e: 0.12 }, ox + r * Math.cos(b) * 0.040, hh + 0.02 + u * 0.040, oz + r * Math.sin(b) * 0.040, Math.acos(u) * Math.sin(b), 0, -Math.acos(u) * Math.cos(b)); } } }
    else if (kind === 'plantain') { for (let i = 0; i < 9; i++) k.at(0, 0.01, 0, 0, i * 0.70 + R() * 0.2, 0, () => leaf(0.21 + R() * 0.07, 0.058, i % 2 ? 0x3e6a26 : 0x4e7a30)); for (let i = 0; i < 4; i++) { const a = i * 1.6; k.tube([[0, 0, 0], [Math.cos(a) * 0.02, 0.14, Math.sin(a) * 0.02], [Math.cos(a) * 0.06, 0.24, Math.sin(a) * 0.06]], 0.0038, { c: 0x6a7a3c }); k.cyl(0.005, 0.0075, 0.09, { c: 0x7a6a40, l: 'hair', seg: 7 }, Math.cos(a) * 0.068, 0.27, Math.sin(a) * 0.068, 0.1, 0, -0.1); } }
    else if (kind === 'wolf') { for (let i = 0; i < 11; i++) { const a = i * 0.571 + R() * 0.3, o = 0.05 + R() * 0.11, hh = 0.26 + R() * 0.10, tx = Math.cos(a) * o, tz = Math.sin(a) * o; k.tube([[Math.cos(a) * 0.02, 0, Math.sin(a) * 0.02], [tx * 0.5, hh * 0.5, tz * 0.5], [tx, hh, tz]], 0.0042, { c: 0x5a6a34 }); for (let q = 0; q < 8; q++) k.at(tx * 0.35 + tx * 0.6 * q / 8, hh * (0.25 + 0.085 * q), tz * 0.35 + tz * 0.6 * q / 8, 0, q * 2.4, 0, () => leaf(0.045, 0.007, 0x5a7a38, { up: 0.5 })); for (let q = 0; q < 22; q++) { const u = q / 22, r = 0.034 * Math.sqrt(u), b = q * 2.4; k.ball(0.0075, { c: q % 3 === 0 ? 0xc02850 : 0xf0dce4, r: 0.6, e: 0.12, seg: 6, hs: 4 }, tx + Math.cos(b) * r, hh + 0.024 - r * r * 12, tz + Math.sin(b) * r); } } }
    else { for (const [x, z, s] of [[0, 0, 1], [0.11, 0.05, 0.62], [-0.07, 0.09, 0.45]]) k.at(x, 0, z, 0, 0, 0, s, () => { k.lathe([[0, 0], [0.034, 0.0], [0.036, 0.018], [0.024, 0.03], [0.020, 0.10], [0.021, 0.115], [0.034, 0.108], [0.030, 0.118], [0.018, 0.13], [0, 0.13]], { c: 0xe4dcc8, r: 0.7 }); k.lathe([[0.012, 0.118], [0.092, 0.128], [0.105, 0.134], [0.102, 0.148], [0.080, 0.182], [0.045, 0.203], [0, 0.210]], { c: 0xb8140c, r: 0.28 }); for (let i = 0; i < 26; i++) { const u = Math.sqrt((i + 0.5) / 26), b = i * 2.4, r = u * 0.094, y = 0.134 + 0.076 * Math.sqrt(Math.max(0, 1 - u * u)); k.ball(0.0055 + R() * 0.004, { c: 0xf0e8d8, r: 0.9, seg: 6, hs: 4 }, Math.cos(b) * r, y, Math.sin(b) * r, 1, 0.6, 1); } }); }
    const g = new THREE.Group(); g.add(k.mesh()); g.scale.setScalar(1.55); return g;
  }
  eat(p) {
    p.eaten = true; p.g.visible = false;
    Audio.sfx('pick');
    if (p.kind === 'onion' || p.kind === 'plantain') {
      this.food = Math.min(100, this.food + 14); UI.toast(`${p.kind === 'onion' ? '野葱' : '车前草'}，能吃　粮食 +14`);
    } else {
      this.player.hurt(p.kind === 'mush' ? 30 : 22, '误食毒草');
      this.nausea = 9; UI.toast(`${p.kind === 'mush' ? '毒蘑菇' : '狼毒花'}！有毒——头晕目眩`, true);
      const z = this.squad.list.find(f => f.m.id === 'zhou' && !f.dead);
      UI.say(z ? '老班长 周德胜' : '黄有才', '快吐出来！那个碰不得！', 2.5);
    }
  }
  ground(x, z) {
    const y = this.terrain.heightAt(x, z);
    return { y, type: isBog(x, z) ? 'bog' : 'ground' };
  }
  meters() {
    const p = this.player;
    return [
      { id: 'hp', label: '生命', value: p.hp, color: '#c23a2a', warn: p.hp < 30 },
      { id: 'st', label: '体力', value: p.stamina, color: '#d8a94a' },
      { id: 'fd', label: '粮食', value: this.food, color: '#8fb36a', warn: this.food < 15, text: this.food <= 0 ? '断粮' : Math.round(this.food) },
      ...(this.sink > 0.02 ? [{ id: 'sk', label: '下陷', value: this.sink / 1.25 * 100, color: '#7a5a3a', warn: true, text: '快退回去！' }] : []),
    ];
  }
  start() {
    Music.play('sad');
    Audio.setAmb('wind', 0.12);
    UI.banner('第五章', '过草地', '一九三五年八月 · 松潘草地');
    this.objective('第一天：沿着路标，走到今晚宿营的地方', this.camp, '宿营地');
    UI.special('<span class="k">Q</span> 用棍子探路（显示前方的泥沼）<br><span class="k">E</span> 采野菜 / 拉起陷住的战友<br><span style="font-size:12px;color:#bbb">能吃：<b style="color:#c8a0f0;font-weight:400">紫色圆球花（野葱）</b>、<b style="color:#8fbf60;font-weight:400">贴地宽叶（车前草）</b><br>有毒：<b style="color:#ff9aa8;font-weight:400">粉白小花（狼毒）</b>、<b style="color:#ff6a5a;font-weight:400">红伞白点蘑菇</b></span>');
    this.after(2, async () => {
      await UI.say('老班长 周德胜', '看见颜色特别绿、特别肥的草没有？底下都是烂泥潭。拿棍子戳一戳再下脚。', 4.5);
      await UI.say('老班长 周德胜', '野菜认准了再吃。开紫球花的是野葱，贴着地长宽叶子的是车前草，这两样能吃。一簇簇粉白小花的是狼毒，红蘑菇更碰不得。', 6);
    });
    this.zone(this.camp, 7, () => this.nightCamp());
  }
  probe() {
    const P = this.player;
    const dir = P.moveDir || this.rig.forward();
    const c = P.pos.clone().addScaledVector(dir, 2.6);
    P.forceMode = 'help'; this.after(0.5, () => { if (P.forceMode === 'help') P.forceMode = null; });
    Audio.sfx('stepMud');
    let found = 0;
    for (let dx = -4.5; dx <= 4.5; dx += 1.1) for (let dz = -4.5; dz <= 4.5; dz += 1.1) {
      if (dx * dx + dz * dz > 22) continue;
      const x = c.x + dx, z = c.z + dz;
      if (!isBog(x, z)) continue;
      const pm = this.probeMarks.find(q => q.t <= 0); if (!pm) break;
      pm.t = 7; pm.m.visible = true; pm.m.position.set(x, this.terrain.heightAt(x, z) + 0.08, z);
      found++;
    }
    FX.dust(c, 0.6, 0x3a3020);
    if (found) UI.toast(`前面有泥沼！（红色标记处）`, true); else UI.toast('前面是实地');
  }
  async nightCamp() {
    if (this.phase !== 0) return; this.phase = 1;
    input.enabled = false;
    this.objective('');
    await UI.fade(1, 1.2);
    // 夜晚
setEnv({ ...this.dayEnv, sky: { top: 0x0a1428, horizon: 0x22304a, bottom: 0x10141a, clouds: 0.42, cloudColor: 0x3c4a64, cloudDark: 0x0e1420, stars: 0.9, sunColor: 0xc0d0ff, moon: true, sunSize: 2.0, glow: 0.4 }, sunDir: [-0.5, 0.45, -0.7], sunLight: 0x8ca4d8, sunI: 0.9, hemiSky: 0x5a78b0, hemiGround: 0x201c14, hemiI: 0.4, env: 1.6, fog: { color: 0x141e30, density: 0.008, falloff: 0.05, sun: 0.3, sunColor: 0x7890c0 }, exposure: 1.5, smoke: 0x565c68, grade: { sat: 1.0, contrast: 1.12, vignette: 0.42 }, bloom: { strength: 0.42, threshold: 0.9 } });
    this.campFire.on = true; this.mist.material.uniforms.uC.value.set(0x3a4c70); this.mist.material.uniforms.uO.value = 0.12;
    this.rain.points.visible = false; this.raining = 0;
    const P = this.player;
    P.place(this.camp.x + 2.2, this.camp.z + 0.5, -Math.PI / 2); P.forceMode = 'sit';
    const alive = this.squad.list.filter(f => !f.dead);
    alive.forEach((f, i) => { const a = (i + 1) / (alive.length + 1) * Math.PI * 2 + Math.PI; f.state = 'hold'; f.mode = 'sit'; f.pos.set(this.camp.x + Math.cos(a) * 2.2, this.camp.y, this.camp.z + Math.sin(a) * 2.2); f.yaw = Math.atan2(this.camp.x - f.pos.x, this.camp.z - f.pos.z); });
    this.rig.fixed = { pos: this.camp.clone().add(new THREE.Vector3(3.6, 1.7, 4.4)), look: this.camp.clone().add(new THREE.Vector3(0, 0.7, 0)), speed: 3 };
    this.rig.update(0, P.pos, true);
    Music.play('night');
    await UI.fade(0, 1.5);
    const zhou = this.squad.list.find(f => f.m.id === 'zhou' && !f.dead);
    const chen = this.squad.list.find(f => f.m.id === 'chen' && !f.dead);
    await UI.say('', '夜里，草地上起了风。大家围着一小堆火。', 3.5);
    if (zhou) {
      zhou.mode = 'idle';
      await UI.say('老班长 周德胜', '我去水塘边转转。', 2.5);
      zhou.pos.set(this.camp.x - 7, this.camp.y, this.camp.z - 3); zhou.yaw = -1; zhou.mode = 'pull';
      await wait(1500);
      await UI.say('', '过了好一阵，老班长提着两条小鱼回来，放进锅里，煮了一锅鱼汤。', 4.5);
      zhou.pos.set(this.camp.x - 2.2, this.camp.y, this.camp.z); zhou.yaw = Math.PI / 2; zhou.mode = 'sit'; alive.forEach(f => { if (f !== zhou) f.mode = 'eat'; });
      await UI.say('老班长 周德胜', `${chen ? '水生' : '石根'}，你们几个小的先喝。我早吃过了，在塘边嚼了几口鱼头。`, 4.5);
      await UI.say('', '你看见他蹲在锅边，把碗里剩下的鱼骨头嚼了又嚼，咽了下去。', 4.5);
      this.food = Math.min(100, this.food + 18);
      UI.toast('喝了鱼汤　粮食 +18');
    } else {
      await UI.say('黄有才', '要是老班长还在，他准能从水塘里钓出鱼来……', 4);
    }
    // 选择：煮皮带
    const talker = alive.find(f => f.m.id !== 'zhou');
    await UI.say(talker ? talker.m.name : '石根', '明天还有一整天。皮带煮一煮，也能嚼。', 3);
    const o = UI.overlay(`<div class="ov-dark"><div class="card"><h2>草地的夜</h2><div class="when">米袋里只剩一点点青稞面了</div>
      <p>身上值得吃的东西，只剩下腰里的牛皮带。</p>
      <div class="choices">
        <button class="choice" id="c1">把皮带解下来，切成段煮软了嚼<small>粮食 +12 · 腰里只能系根草绳了</small></button>
        <button class="choice" id="c2">把最后一点青稞面分给大家<small>粮食 -8 · 全班恢复体力，士气 +6</small></button>
        <button class="choice" id="c3">什么都不做，早点睡<small>留着明天用</small></button>
      </div></div></div>`);
    const pick = await new Promise(r => { o.querySelector('#c1').onclick = () => r(1); o.querySelector('#c2').onclick = () => r(2); o.querySelector('#c3').onclick = () => r(3); });
    UI.closeOverlay(); Audio.sfx('ui');
    if (pick === 1) { this.food = Math.min(100, this.food + 12); UI.toast('煮皮带　粮食 +12'); S.run.flags.belt = true; }
    if (pick === 2) { this.food = Math.max(0, this.food - 8); for (const f of this.squad.list) if (!f.dead) f.hp = Math.min(100, f.hp + 30); S.add('morale', 6); S.run.stats.shared++; UI.toast('全班恢复　士气 +6'); }
    await wait(800);
    await UI.fade(1, 1.5);
    // 第二天
    setEnv(this.dayEnv); this.mist.material.uniforms.uC.value.set(0xc4ccc4); this.mist.material.uniforms.uO.value = 0.2;
    scene.fog.density = 0.0095;
    this.campFire.on = false;
    alive.forEach(f => { f.state = 'follow'; f.mode = null; });
    this.squad.place(P.pos, Math.PI);
    P.forceMode = null; P.place(this.camp.x, this.camp.z - 2, Math.PI);
    this.squad.place(P.pos, Math.PI);
    this.rig.fixed = null; this.rig.snap(P.pos, Math.PI);
    this.day = 2; this.phase = 2;
    this.checkpoint(true);
    Music.play('sad');
    await UI.fade(0, 1.5);
    input.enabled = true;
    UI.banner('第二天', '走出草地', '', 2.5);
    this.objective('第二天：往北，走出草地', this.exit, '班佑');
    this.zone(new THREE.Vector3(-4, 0, -110), 12, () => this.oldSquadLeader());
    this.zone(this.exit, 12, () => this.finish());
  }
  async oldSquadLeader() {
    const zhou = this.squad.list.find(f => f.m.id === 'zhou' && !f.dead);
    if (!zhou) return;
    input.enabled = false;
    this.player.forceMode = null;
    zhou.state = 'down'; zhou.tag = '';
    Audio.sfx('thud');
    await UI.say('', '走着走着，老班长一头栽倒在草地上。', 3);
    Music.play('sad');
    this.player.forceMode = 'help';
    this.rig.fixed = { pos: zhou.pos.clone().add(new THREE.Vector3(3, 2.2, 3)), look: zhou.pos.clone().add(new THREE.Vector3(0, 0.6, 0)), speed: 2 };
    await UI.say('石根', '班长！班长！', 2);
    await UI.say('老班长 周德胜', '……不碍事。我这把老骨头……走不动了。', 4);
    await UI.say('老班长 周德胜', '石根，这个鱼钩……你拿着。往北走，别回头。', 4.5);
    await UI.say('老班长 周德胜', '带他们……走出去。', 3.5);
    await wait(1500);
    zhou.dead = true; zhou.state = 'dead'; zhou.deadMode = 'dead'; zhou.fate = '1935年8月 牺牲于草地'; zhou.hp = 0;
    await UI.say('', '你们用草盖住了他。那根鱼钩，被你攥得发烫。', 4.5);
    S.run.flags.hook = true;
    this.rig.fixed = null; this.player.forceMode = null;
    input.enabled = true;
    UI.toast('得到：老班长的鱼钩');
  }
  async finish() {
    if (this.phase !== 2) return; this.phase = 3;
    this.objective('');
    await UI.say('黄有才', '看——炊烟！是班佑！我们走出来了！', 3);
    S.run.food = Math.max(20, Math.round(this.food));
    this.complete();
  }
  onSquadDeath(f) { UI.toast(`${f.m.name} 陷进了泥沼……`, true); Audio.sfx('bad'); f.tag = ''; f.s.root.visible = false; }
  onRespawn() { this.sink = 0; for (const f of this.squad.list) if (f.state === 'stuck') { f.state = 'follow'; f.sink = 0; } }
  failText(r) { return r === '陷进了泥沼' ? '草地里，一步踩错就再也拔不出来。<br>看见颜色特别绿的草就停下来，按 Q 用棍子戳一戳。' : r === '饿倒了' ? '粮食吃光了。<br>路边的野葱和车前草能吃——认准了再吃。' : undefined; }
  tick(dt) {
    const P = this.player, t = this.t;
    { const wet = this.raining > 0 ? 0.85 : 0.15; for (const q of [P.s, ...this.squad.list.map(f => f.s)]) q.setWet(damp(q.u.uWet.value, wet, 0.25, dt)); }
    // 探路
    this.probeCd -= dt;
    if (input.hit('q') && this.probeCd <= 0 && input.enabled && !this.failed) { this.probeCd = 0.8; this.probe(); }
    for (const pm of this.probeMarks) if (pm.t > 0) { pm.t -= dt; pm.m.material.opacity = Math.min(0.55, pm.t * 0.4) * (0.75 + 0.25 * Math.sin(t * 6)); if (pm.t <= 0) pm.m.visible = false; }
    // 泥沼：下陷
    const g = this.ground(P.pos.x, P.pos.z);
    if (g.type === 'bog' && !this.failed && this.phase !== 1) {
      this.sink = Math.min(1.3, this.sink + dt * (P.moving ? 0.34 : 0.22));
      if (this.sink > 0.15 && !this._sinkSaid) { this._sinkSaid = true; UI.say('', '<span style="color:#ff9a7a">脚下一软——陷进去了！往回退！</span>', 2.2); Audio.sfx('stepMud'); }
      if (this.sink >= 1.25) P.hurt(999, '陷进了泥沼');
    } else { this.sink = Math.max(0, this.sink - dt * 0.6); if (this.sink < 0.05) this._sinkSaid = false; }
    P.speedMul = 1 - Math.min(0.75, this.sink * 1.1);
    P.root.position.y -= this.sink;
    if (this.sink > 0.1 && Math.random() < dt * 6) FX.dust(P.pos, 0.5, 0x3a3020);
    // 战友陷住
    for (const f of this.squad.list) {
      if (f.dead) continue;
      if (f.state === 'follow' && isBog(f.pos.x, f.pos.z) && this.phase !== 1) {
        f.state = 'stuck'; f.sink = 0; f.tag = '陷住了';
        UI.toast(`${f.m.name} 陷进泥沼了！快去拉他（按住 E）`, true);
        UI.say(f.m.name, '救命——腿拔不出来了！', 2);
        const it = this.interactable({ pos: f.pos, r: 2.4, hold: 1.8, text: `拉 ${f.m.name} 出来`, enabled: () => f.state === 'stuck' && !f.dead,
          holding: () => { this.player.forceMode = 'pull'; },
          use: () => { f.state = 'follow'; f.tag = ''; f.sink = 0; this.player.forceMode = null; this.removeInteract(it); this.stats.rescued++; S.run.stats.rescued++; Audio.sfx('good');
            // 把他拉到实地上
            f.pos.copy(this.player.pos); } });
      }
      if (f.state === 'stuck') {
        f.sink = (f.sink || 0) + dt * 0.08;
        f.s.root.position.y = f.pos.y - f.sink;
        f.tag = `陷住了 ${Math.round(f.sink / 1.3 * 100)}%`;
        if (f.sink >= 1.3) this.squad.damage(f, 999, '1935年8月 陷没于草地泥沼');
      }
    }
    if (!input.down('e') && this.player.forceMode === 'pull') this.player.forceMode = null;
    // 饥饿
    if (this.phase !== 1 && !this.failed) {
      this.food = Math.max(0, this.food - dt * (P.moving ? 0.3 : 0.14));
      if (this.food <= 0) { P.hurt(dt * 2.2, '饿倒了'); P.lastHurt = 0; }
      if (this.food < 20) for (const f of this.squad.list) if (!f.dead && f.state === 'follow') f.hp = Math.max(15, f.hp - dt * 0.4);
    }
    // 中毒
    if (this.nausea > 0) { this.nausea -= dt; grade.uniforms.uBlur.value = Math.min(3, this.nausea * 0.5) * (1 + 0.5 * Math.sin(t * 3)); this.rig.yaw += Math.sin(t * 1.7) * dt * 0.15; }
    else grade.uniforms.uBlur.value = 0;
    // 下雨
    this.rainT -= dt;
    if (this.rainT <= 0 && this.phase !== 1) { if (this.raining > 0) { this.raining = 0; this.rainT = 30 + Math.random() * 20; } else { this.raining = 1; this.rainT = 18 + Math.random() * 10; UI.toast('又下起了冰冷的雨'); } }
    this.rain.points.visible = this.raining > 0;
    Audio.setAmb('rain', this.raining ? 0.35 : 0, 1.5);
    if (this.raining) this.rain.update(dt, P.pos, t);
    // 泥沼冒泡
    if (Math.random() < dt * 20) { const b = this.bubbles[Math.floor(Math.random() * this.bubbles.length)]; if (b && b.distanceTo(P.pos) < 25) FX.norm.emit({ pos: b, count: 1, spread: 0.3, vel: { x: 0, y: 0.3, z: 0 }, life: 0.7, size: 0.12, sizeEnd: 0.25, color: 0x8a9a70, alpha: 0.7 }); }
    if (this.phase !== 1) UI.objSub(this.squad.list.some(f => f.state === 'stuck' && !f.dead) ? '有战友陷进泥沼了！' : this.food <= 0 ? '断粮了！找野菜！' : '');
  }
  dispose() { super.dispose(); grade.uniforms.uBlur.value = 0; }
}
