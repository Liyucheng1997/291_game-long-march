// 第一章 · 血战湘江（1934年11月30日 · 广西全州凤凰嘴渡口）
import { THREE, setEnv, fbm, ridged, rng, input, clamp } from '../core.js';
import { Level } from '../level.js';
import { Terrain, Water, farRing, mountain, GrassRing, mistBank, plume } from '../world.js';
import { Forest, rocks, scatter, tuftGeo, treeGeo, kitMat, Kit, crate, sack, biplane, printPress, handcart, tent, stretcher, boat, floatHat, woundedFlag, Soldier } from '../models.js';
import { FX } from '../fx.js';
import { UI, wait } from '../ui.js';
import { Audio, Music } from '../audio.js';
import { S } from '../state.js';

export const music = 'tense';
export function diary(S) {
  return [{ head: '十一月三十日', date: '湘江边 · 阴', text: '走了一个多月，过了三道封锁线。队伍拉得很长，挑着机器、印刷机、成箱的文件，一天只能走几十里。\n\n今天天没亮就听见炮响。连长说，敌人从南北两面压过来，我们必须抢在他们合拢之前过江。\n\n老班长把绑腿重新扎了一遍，对我说：待会儿听见飞机叫，就趴下。趴下，不丢人。', fact: '湘江战役（1934年11月25日—12月1日）是长征中最惨烈的一战。中央红军在广西全州、兴安一带强渡湘江，突破国民党军第四道封锁线，付出了极其惨重的代价：部队由出发时的8.6万余人锐减至3万余人。' }];
}
export function afterword(S, L) {
  const r = L.stats.rescued;
  return `你们过了湘江。<br>${r ? `你从江边背回了 ${r} 名伤员。` : ''}渡口的江水被染红了，后来当地流传着"三年不喝湘江水，四年不吃湘江鱼"的说法。<br>担任后卫的红34师几乎全部牺牲在江东，师长陈树湘负伤被俘后，断肠明志。<br><br><span style="color:#a89c86">过江之后，队伍在通道、黎平开会，改变了行军方向——往敌人兵力薄弱的贵州去。</span>`;
}

const WY = 0; // 水面
const FORD = 16; // 浅滩半宽
export default class Xiangjiang extends Level {
  build() {
    setEnv({
      sky: { top: 0x52606e, horizon: 0xb8a088, bottom: 0x6a5c4c, sunColor: 0xffc88c, sunSize: 0.7, glow: 0.8, clouds: 0.86, cloudColor: 0xb8aa9a, cloudDark: 0x4e4a4a, cloudH: 0.6 },
      sunDir: [-0.55, 0.42, -0.45], sunLight: 0xffd4a4, sunI: 2.6, hemiSky: 0xa8a8b0, hemiGround: 0x4a3c2e, hemiI: 0.35, env: 1.25,
      fog: { color: 0x9a8872, density: 0.0050, falloff: 0.022, base: 0, sun: 0.75, sunColor: 0xffb878 }, exposure: 1.62, rays: 0.7, smoke: 0xb0a090,
      grade: { sat: 0.80, contrast: 1.16, vignette: 0.36, tint: 0xfff4e6, shadow: 0x040302, grain: 0.035 }, bloom: { strength: 0.28, threshold: 1.0 }, shadow: 46,
    });
    const R = rng(33);
    // 弹坑（避开道路正中，不挡路）
    const craters = []; for (let i = 0; i < 46; i++) { const x = i < 30 ? -92 + R() * 88 : 80 + R() * 74, z = (R() - 0.5) * 80; craters.push([x, z, 1.4 + R() * 2.2]); }
    const h = this.h = (x, z) => {
      let y = fbm(x * 0.012 + 5, z * 0.012) * 10;
      if (x < 0) y = y * 0.5 + 2.5 + Math.max(0, -x - 20) * 0.04;
      if (x >= -4 && x <= 74) {
        const inRiver = x > 2 && x < 68, bank = x < 2 ? (x + 4) / 6 : x > 68 ? (74 - x) / 6 : 1;
        const ford = Math.abs(z) < FORD ? 1 : Math.abs(z) < FORD + 8 ? 1 - (Math.abs(z) - FORD) / 8 : 0;
        const sb = Math.max(0, 1 - Math.hypot((x - 36) / 7, z / 16)); const bed = Math.max(-0.75 - (1 - ford) * 3.4 + fbm(x * 0.1, z * 0.1) * 0.25, -1 + sb * 1.6);
        y = inRiver ? bed : y * (1 - bank) + bed * bank;
      }
      if (x > 74) { const up = (x - 74) * 0.2, pass = Math.exp(-(z * z) / 300); y = y * 0.6 + up * (1 - pass * 0.45) + 0.5 + ridged(x * 0.02, z * 0.02) * (x - 74) * 0.12 * (1 - pass); }
      const side = Math.max(0, Math.abs(z) - 55); y += side * side * 0.012 + mountain(x, z, 0.014, 4) * side * 0.35;
      for (const [cx, cz, r] of craters) { const d = Math.hypot(x - cx, z - cz) / r; if (d < 1.6) y += d < 1 ? -0.34 * r * (1 - d * d) * 0.62 : 0.16 * (1.6 - d) * 0.8; }
      return y + (fbm(x * 0.8, z * 0.8, 2) - 0.5) * 0.10;
    };
    const cr = (x, z) => { let m = 0; for (const [cx, cz, r] of craters) m = Math.max(m, 1.5 - Math.hypot(x - cx, z - cz) / r); return clamp(m, 0, 1); };
    const burnt = (x, z) => Math.exp(-((x + 35) ** 2 + (z - 10) ** 2) / 900) + Math.exp(-((x - 95) ** 2 + (z + 20) ** 2) / 500) + Math.exp(-((x + 72) ** 2 + (z + 22) ** 2) / 300);
    this.terrain = new Terrain({ size: 320, sizeZ: 240, seg: 400, cx: 30, height: h, waterY: WY, layers: ['dry', 'dirt', 'mud', 'gravel'], surf: (x, z, y, s) => {
      if (x > -4 && x < 74 && y < WY + 0.5) return [0, 0.3, 0.5, 1, 0.8, 0.74, 0.66];
      const n = fbm(x * 0.07, z * 0.07), rd = clamp(1.3 - Math.abs(z - this.road(x)) / 3.2, 0, 1), c = cr(x, z), b = clamp(burnt(x, z) * n * 2.2 - 0.3, 0, 1), k = 1 - b * 0.62; return [Math.max(0.02, 1 - rd * 1.2 - c * 1.5), rd * 0.9 + c * 1.1 + (n > 0.6 ? 0.6 : 0.1) + s * 2, rd * 0.75 + c * 0.6 + b * 0.5, 0, k, k * 0.98, k * 0.95];
    } });
    this.add(this.terrain.mesh);
    // 远处：桂北峰林
    const karst = (x, z) => { let m = 0; const c = 95, i = Math.floor(x / c), j = Math.floor(z / c); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const q = Math.sin((i + a) * 127.1 + (j + b) * 311.7) * 43758.5, r1 = q - Math.floor(q), r2 = (r1 * 97.3) % 1, r3 = (r1 * 47.7) % 1, px = (i + a + 0.2 + r2 * 0.6) * c, pz = (j + b + 0.2 + r3 * 0.6) * c, w = 26 + r1 * 24, d = Math.hypot(x - px, z - pz) / w; if (r2 > 0.25) m = Math.max(m, (60 + r3 * 120) * Math.exp(-Math.pow(d, 3.2))); } return m * (0.8 + 0.4 * fbm(x * 0.05, z * 0.05)); };
    this.add(farRing({ inner: 175, outer: 1500, segA: 420, segR: 110, cx: 30, height: (x, z, r) => karst(x, z) * Math.min(1, (r - 170) / 180) + 14 * Math.min(1, (r - 160) / 80), surf: (x, z, y, s) => s > 0.42 ? [0.55, 0, 1, 0] : [1, 0.2, 0.1, 0], layers: ['grass', 'dry', 'rock', 'snow'], forest: 0.9, scale: 0.7, bump: 1.2 }));
    this.water = new Water({ w: 78, d: 240, x: 35, z: 0, y: WY, terrain: this.terrain, deep: 0x241a12, shallow: 0x5a4028, foam: 0xb8a48c, foamAmt: 0.22, flow: [0, 0.8], amp: 0.045, clarity: 1.5, rough: 1.0, reflect: true, sunK: 0.6 });
    this.waterY = WY; this.add(this.water.mesh);
    this.bounds = [-95, -58, 158, 58];

    // 植被：岸边多已被炸毁烧焦
    const trees = [], pines = [], bushes = [], rk = [], dead = [], tuft = [], clear = (x, z) => (x > -10 && x < 80 && Math.abs(z) < 50) || Math.abs(z - this.road(x)) < 5;
    for (let i = 0; i < 760; i++) {
      const x = -100 + R() * 260, z = -110 + R() * 220, y = h(x, z); if (y < WY + 0.8 || clear(x, z)) continue;
      const it = { x, y: y - 0.12, z, s: 0.7 + R() * 0.6, ry: R() * 6 }, k = R(), near = Math.abs(z) < 48;
      if (near && (burnt(x, z) > 0.35 || cr(x, z) > 0 || k < 0.10)) { if (R() < 0.5) dead.push({ ...it, s: 0.6 + R() * 0.8, rx: (R() - 0.5) * 0.3, rz: (R() - 0.5) * 0.4 }); continue; }
      if (k < 0.34) trees.push(it); else if (k < 0.62) pines.push(it); else if (k < 0.86) bushes.push({ ...it, s: 0.9 + R() }); else rk.push({ ...it, s: 0.4 + R() * 1.1 });
    }
    for (let i = 0; i < 700; i++) { const x = -95 + R() * 250, z = -56 + R() * 112, y = h(x, z); if (y > WY + 0.35 && Math.abs(z - this.road(x)) > 2.2 && cr(x, z) < 0.3) tuft.push({ x, y: y - 0.04, z, s: 0.6 + R() * 0.9, ry: R() * 6 }); }
    this.terrain.ground([...trees, ...pines], 2.2, 0.5);
    this.add(new Forest('broad', trees, { tint: 0xd8c8a0 }).group); this.add(new Forest('pine', pines, { tint: 0xe0d0b0 }).group); this.add(new Forest('bush', bushes, { near: 24, tint: 0xd8c49c }).group); this.add(rocks(rk)); this.add(scatter(tuftGeo('dry', 1), tuft));
    [1, 2, 3].forEach(q => { const L = dead.filter((_, i) => i % 3 === q - 1); if (L.length) { this.add(scatter(treeGeo('dead', q).wood[0], L)); } });
    this.grass = new GrassRing(this.terrain, { mask: (x, z, y) => [x > -4 && x < 74 || cr(x, z) > 0.1 ? 0 : clamp(1.05 - burnt(x, z) * 1.4 - clamp(1.4 - Math.abs(z - this.road(x)) / 3, 0, 1) * 1.2, 0, 1) * (0.4 + fbm(x * 0.1, z * 0.1)), 0.9, 0.75], height: 0.40 }); this.add(this.grass.group); this.water.hide.push(this.grass.group);
    // 江中标桩与牵绳（浅滩路线）
    const pk = new Kit(3); for (const z of [-FORD + 1, FORD - 1]) { const pts = []; for (let x = 4; x < 68; x += 5) { const y = h(x, z); pk.cyl(0.05, 0.075, 2.6, { c: 0x4e3a26, l: 'bark', seg: 8 }, x, y + 1.1, z, (R() - 0.5) * 0.12, 0, (R() - 0.5) * 0.16); pts.push([x, WY + 0.85, z], [x + 2.5, WY + 0.55, z]); } pts.pop(); pk.tube(pts, 0.014, { c: 0x8a7650, l: 'straw', seg: 5 }); }
    // 被炸断的浮桥（北面）
    for (let x = 4; x < 66; x += 3.4) { const gone = x > 22 && x < 44; if (gone && R() < 0.6) continue; const b = boat(5.4, 1.6); b.position.set(x, WY - (gone ? 0.25 : 0.05), 42 + R() * 1.5); b.rotation.set((R() - 0.5) * (gone ? 0.7 : 0.12), (R() - 0.5) * (gone ? 1.6 : 0.2), (R() - 0.5) * (gone ? 0.9 : 0.15)); this.add(b); if (!gone) for (let q = 0; q < 4; q++) pk.box(0.85, 0.06, 2.6, { c: 0x5a4430, l: 'wood', j: 0.4 }, x - 1.3 + q * 0.88, WY + 0.55 + R() * 0.05, 42.6, (R() - 0.5) * 0.1, (R() - 0.5) * 0.2, (R() - 0.5) * 0.1); }
    this.add(pk.mesh());
    // 江面漂浮物：斗笠、木箱、门板
    this.floaters = [];
    for (let i = 0; i < 26; i++) { const k = R(); let o; if (k < 0.55) o = floatHat(i); else if (k < 0.8) { o = crate(0.7, 0.35, 0.45); o.rotation.x = 0.3; } else { const q = new Kit(i + 60); for (let j = 0; j < 4; j++) q.box(0.22, 0.05, 1.9, { c: 0x5a4430, l: 'wood', j: 0.4 }, j * 0.23 - 0.35, 0, 0); o = q.mesh(); } o.position.set(5 + R() * 60, WY, -60 + R() * 120); o.rotation.y = R() * 6; this.add(o); this.floaters.push(o); }
    this.props(R);
    // 战场烟柱
    this.smokes = [[-45, 20], [-70, -25], [100, 40], [55, -45], [-20, -40]].map(([x, z]) => new THREE.Vector3(x, h(x, z), z));
    this.smokes.forEach((p, i) => this.add(plume(p.x, p.y - 0.3, p.z, { h: 46 + i * 9, w: 9 + i * 1.5, lean: 0.45, top: 0x6e6052 })));
    const fl = [[-45, 20, 70], [100, 40, 60]];
    this.fireLights = fl.map(([x, z, I]) => { const l = new THREE.PointLight(0xff7a30, I, 40, 1.6); l.position.set(x, h(x, z) + 2, z); l.userData.base = I; this.add(l); return l; });
    FX.addFire(new THREE.Vector3(-45, h(-45, 20) + 0.1, 20), 1.8, this.fireLights[0]); FX.addFire(new THREE.Vector3(100, h(100, 40) + 0.1, 40), 1.6, this.fireLights[1]); FX.addFire(new THREE.Vector3(-70, h(-70, -25) + 0.1, -25), 1.3); FX.addFire(new THREE.Vector3(-46.4, h(-46.4, 21) + 0.1, 21), 1.1);
    for (const [x, z] of [[-45, 20], [100, 40]]) { const w = handcart(); w.position.set(x + 0.4, h(x, z) - 0.1, z); w.rotation.set(0.3, 1, 0.5); this.add(w); }
    const mist = []; for (let i = 0; i < 40; i++) mist.push({ x: -90 + R() * 240, y: 2 + R() * 6, z: (R() - 0.5) * 120, s: 0.8 + R() * 1.2 }); const mb = mistBank(mist, { color: 0xa8967e, opacity: 0.16, size: 22 }); this.add(mb); this.water.hide.push(mb);

    // 卫生队
    this.medic = new THREE.Vector3(86, h(86, 12), 12);
    const tn = tent(4.2, 2.5, 4.6, 0x9a9478); tn.position.set(this.medic.x + 2.6, h(this.medic.x + 2.6, 15), 15); tn.rotation.y = -0.6; this.add(tn); this.solidCircle(this.medic.x + 2.6, 15, 2.2);
    const wf = woundedFlag(); wf.position.set(this.medic.x - 1, this.medic.y, this.medic.z - 1); this.add(wf); this.updaters.push((dt, t) => wf.userData.update(t));
    for (let i = 0; i < 3; i++) { const st = stretcher(), x = this.medic.x - 1.4 + i * 1.3, z = this.medic.z + 2.6; st.position.set(x, h(x, z) + 0.02, z); st.rotation.y = 0.1 * i; this.add(st); }
    this.npc({ kind: 'red', x: this.medic.x, z: this.medic.z - 1.5, yaw: -1.8, seed: 900, mode: 'help', rifle: false, gear: { satchel: 1 } });
    this.npc({ kind: 'red', x: this.medic.x + 1.5, z: this.medic.z + 0.5, yaw: 3, seed: 901, mode: 'sit', rifle: false });
    // 沿途阵亡与断后的战士
    for (const [x, z, m, yw] of [[-58, 8, 'dead', 1], [-31, -7, 'dead', 2.6], [-12, 9, 'dead', 4], [29, 12, 'dead', 0.6], [44, -10, 'dead', 3], [112, 9, 'dead', 5], [-66, -14, 'prone', 3.3], [-62, -16, 'prone', 3.2], [-70, 17, 'prone', -0.1], [-64, 19, 'prone', 0.2]]) { const n = this.npc({ kind: 'red', x, z, yaw: yw, seed: 940 + Math.round(x), mode: m, rifleMode: m === 'prone' ? 'hands' : 'back', dirt: 1 }); if (n.pos.y < WY - 0.15) n.pos.y = WY - 0.12; }
    // 一起过江的队伍
    const col = [[-95, this.road(-95)], [-60, this.road(-60)], [-30, this.road(-30)], [-4, -3], [36, 3], [70, -2], [100, 2], [156, 0]];
    for (let i = 0; i < 16; i++) this.npc({ kind: 'red', seed: 960 + i, path: col, speed: 2.1 + (i % 3) * 0.12, d: i * 15.5, offset: (i % 2 ? 2.6 : -2.6) + (R() - 0.5), basket: i % 6 === 2, rifle: i % 6 !== 2, dirt: 1 });

    // 伤员
    this.wounded = [];
    for (const [x, z] of [[-22, 8], [18, -9], [37, 7], [58, -6], [96, -10]]) {
      const s = new Soldier({ kind: 'red', seed: 700 + x, rifle: false, dirt: 1, gear: { rice: 1 } });
      const w = { s, pos: new THREE.Vector3(x, h(x, z), z), state: 'lying', yaw: R() * 6 };
      w.pos.y = Math.max(w.pos.y, WY - 0.2);
      s.root.position.copy(w.pos); s.root.rotation.y = w.yaw; this.add(s.root);
      this.wounded.push(w);
      w.it = this.interactable({ pos: w.pos, r: 1.8, hold: 1.2, text: '背起伤员', enabled: () => w.state === 'lying' && !this.player.carry, use: () => this.pickUp(w) });
    }
    this.interactable({ pos: this.medic, r: 4, text: '把伤员交给卫生队', enabled: () => !!this.player.carry, use: () => this.dropOff() });

    // 飞机 / 炸弹
    this.planes = [];
    for (let i = 0; i < 2; i++) { const p = biplane(); p.visible = false; this.add(p); this.planes.push({ m: p, active: false }); }
    this.markers = [];
    const ringG = new THREE.RingGeometry(0.955, 1, 56); ringG.rotateX(-Math.PI / 2);
    const discG = new THREE.CircleGeometry(1, 32); discG.rotateX(-Math.PI / 2);
    for (let i = 0; i < 16; i++) {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(ringG, new THREE.MeshBasicMaterial({ color: 0xff3a20, transparent: true, opacity: 0.9, depthWrite: false, depthTest: false })));
      const d = new THREE.Mesh(discG, new THREE.MeshBasicMaterial({ color: 0xff2010, transparent: true, opacity: 0.18, depthWrite: false, depthTest: false })); g.add(d);
      g.visible = false; g.renderOrder = 5; this.add(g); this.markers.push(g);
    }
    this.bombs = [];
    this.nextPlane = 12; this.nextShell = 8; this.intensity = 0;

    // 玩家
    this.spawnPlayer(-85, this.road(-85), Math.PI / 2);
    this.spawnSquad();
    this.squadSpeed = 0.78;
    this.checkpoint(true);
    this.phase = 0; this.prone = false;
    // 担子
    this.loadIt = this.interactable({ pos: new THREE.Vector3(-40, h(-40, this.road(-40)), this.road(-40) + 2.5), r: 3.5, text: '下令：丢下担子里的机器，轻装过江', hold: 1, enabled: () => !S.run.flags.dropLoad, use: () => this.dropLoad() });
    const liu = this.squad.list.find(f => f.m.id === 'liu');
    if (liu) { this.liu = liu; liu.s._carryPole(liu.s.torso); liu.tag = '挑担'; }
  }
  road(x) { return Math.sin(x * 0.04) * 6 + (x > 74 ? -Math.sin(x * 0.04) * 6 : 0); }
  props(R) {
    const h = this.h, put = (o, x, z, ry, r = 0) => { o.position.set(x, h(x, z) - 0.03, z); o.rotation.y = ry; this.add(o); if (r) this.solidCircle(x, z, r); return o; };
    put(printPress(), -37, this.road(-37) + 3.5, 0.4, 1.1); put(handcart(), -52, this.road(-52) - 4.2, 1.2, 1.0); const hc = put(handcart(), -24, this.road(-24) + 5, 2.2, 1.0); hc.rotation.z = 1.2; hc.position.y += 0.5;
    for (let i = 0; i < 30; i++) { const x = -86 + R() * 78, z = this.road(x) + (R() < 0.5 ? -1 : 1) * (2.6 + R() * 4), c = R() < 0.6 ? crate(0.7 + Math.round(R() * 3) * 0.12, 0.5, 0.6, R() < 0.3) : sack(1 + i % 4); put(c, x, z, R() * 6); if (R() < 0.35) c.rotation.z = (R() - 0.5) * 1.2; }
    // 散落的文件与书页
    const k = new Kit(44); for (let i = 0; i < 260; i++) { const x = -60 + R() * 52, z = this.road(x) + (R() - 0.5) * 11, y = h(x, z) + 0.025; k.add(new THREE.PlaneGeometry(0.19, 0.27).rotateX(-Math.PI / 2), { c: R() < 0.8 ? 0xcfc4a4 : 0xb8a880, l: 'canvas', r: 1 }, x, y + R() * 0.02, z, (R() - 0.5) * 0.4, R() * 6, (R() - 0.5) * 0.4); } this.add(k.mesh(null, false));
  }
  ground(x, z) {
    const y = this.terrain.heightAt(x, z);
    if (y < WY - 1.6) return { y, type: 'ground', wall: true };
    return { y, type: y < WY + 0.1 ? 'mud' : 'ground' };
  }
  camGround(x, z) { return Math.max(this.terrain.heightAt(x, z), WY + 0.2); }
  meters() {
    const m = super.meters();
    return m;
  }
  start() {
    Music.play('tense');
    Audio.setAmb('river', 0.18); Audio.setAmb('wind', 0.06); Audio.setAmb('rumble', 0.25); Audio.setAmb('fire', 0.04);
    UI.banner('第一章', '血战湘江', '一九三四年十一月三十日 · 广西全州');
    this.objective('向湘江渡口前进', new THREE.Vector3(-4, 0, 0), '渡口');
    UI.special('<span class="k">Q</span> 按住卧倒（全班跟着卧倒）<br><span class="k">E</span> 按住背起伤员');
    this.after(3, () => UI.say('老班长 周德胜', '都跟紧了！听见飞机声就找我，我喊趴下就趴下！'));
    this.zone(new THREE.Vector3(-40, 0, this.road(-40)), 12, async () => {
      if (S.run.flags.dropLoad) return;
      await UI.say('刘满仓', '班长……这机器死沉死沉的，走一步喘三口气。', 3);
      await UI.say('老班长 周德胜', '石根，你看呢？上头说过，东西不能丢……可再这样挑下去，人都要丢在这江边了。', 5);
      UI.hint('走到路边的印刷机旁，<span class="k">E</span> 按住 可以下令丢掉担子（全班走得更快）');
      this.after(10, () => UI.hint(''));
    });
    this.zone(new THREE.Vector3(-2, 0, 0), 8, () => this.reachRiver());
    this.intensity = 0.35;
  }
  dropLoad() {
    S.run.flags.dropLoad = true;
    this.squadSpeed = 1.0;
    if (this.liu) { this.liu.s.pole.visible = false; this.liu.tag = ''; }
    Audio.sfx('thud');
    UI.toast('全班轻装前进：行进速度提高');
    UI.say('刘满仓', '……好。命要紧，人要紧。', 3);
    S.add('morale', 3);
  }
  async reachRiver() {
    this.phase = 1; this.checkpoint();
    this.intensity = 0.7;
    this.objective('涉水过江，到江心沙洲', new THREE.Vector3(36, 0, 0), '沙洲');
    await UI.say('连长', '顺着标桩走！别往深处去！过了江就是活路！', 3.5);
    this.zone(new THREE.Vector3(36, 0, 0), 7, () => this.sandbar());
  }
  sandbar() {
    this.phase = 2; this.checkpoint();
    this.intensity = 1;
    this.objective('冲上西岸，翻过山口', new THREE.Vector3(150, 0, 0), '山口');
    UI.say('老班长 周德胜', '别停！后面的同志还在江里，我们得给他们让出路来！', 4);
    this.zone(new THREE.Vector3(80, 0, 0), 9, () => { this.checkpoint(); this.phase = 3; if (this.wounded.some(w => w.state !== 'saved')) UI.say('卫生员', '伤员往这边送！', 2.5); });
    this.zone(new THREE.Vector3(150, 0, 0), 9, () => this.finish());
  }
  async finish() {
    if (this.player.carry) { UI.toast('先把伤员送到卫生队', true); this.zones.find(z => z.pos.x === 150).hit = false; return; }
    this.phase = 4; this.intensity = 0;
    this.objective('');
    const lost = this.squad.list.filter(f => f.dead).length;
    await UI.say('老班长 周德胜', lost ? '……回头数一数，一班还剩几个人。' : '一班……一个都不少。好，好。', 4);
    this.complete();
  }
  pickUp(w) {
    w.state = 'carried'; this.player.carry = w; Audio.sfx('gasp');
    UI.toast('背起了伤员——送到西岸的卫生队（行动变慢）');
    this.objective(this.phase >= 2 ? '把伤员送到西岸卫生队' : UI._lastObj || '把伤员送到西岸卫生队', this.medic, '卫生队');
  }
  dropOff() {
    const w = this.player.carry; if (!w) return;
    w.state = 'saved'; this.player.carry = null;
    w.pos.set(this.medic.x + 1 + this.stats.rescued * 0.9, this.medic.y, this.medic.z + 3);
    w.s.root.position.copy(w.pos); w.s.root.rotation.set(0, 1.2, 0);
    this.stats.rescued++; S.run.stats.rescued++; S.add('morale', 3);
    Audio.sfx('good'); UI.toast(`救下一名伤员（${this.stats.rescued}）　士气 +3`);
    this.objective('冲上西岸，翻过山口', new THREE.Vector3(150, 0, 0), '山口');
  }
  // 投弹
  launchPlane() {
    const pl = this.planes.find(p => !p.active); if (!pl) return;
    const P = this.player.pos;
    const ang = Math.random() * Math.PI * 2, dir = new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang));
    const lead = this.player.moveDir && this.player.moving ? this.player.moveDir.clone().multiplyScalar(4) : new THREE.Vector3();
    const center = P.clone().add(lead).add(new THREE.Vector3((Math.random() - 0.5) * 6, 0, (Math.random() - 0.5) * 6));
    pl.active = true; pl.dir = dir; pl.pos = center.clone().addScaledVector(dir, -260); pl.pos.y = 55 + Math.random() * 15; pl.speed = 48;
    pl.m.visible = true;
    const n = 5 + Math.floor(Math.random() * 3 + this.intensity * 2);
    pl.drops = [];
    for (let i = 0; i < n; i++) {
      const bp = center.clone().addScaledVector(dir, (i - (n - 1) / 2) * 7.5);
      bp.x += (Math.random() - 0.5) * 2; bp.z += (Math.random() - 0.5) * 2;
      pl.drops.push({ pos: bp, along: 260 + (i - (n - 1) / 2) * 7.5 });
    }
    pl.dist = 0;
    UI.say('', '<span style="color:#ff9a7a">——飞机！</span>', 1.5);
  }
  dropBomb(pos, fuse = 2.3, r = 6, dmg = 75) {
    const mk = this.markers.find(m => !m.visible); if (mk) { mk.visible = true; mk.position.set(pos.x, Math.max(this.terrain.heightAt(pos.x, pos.z), WY) + 0.08, pos.z); mk.scale.setScalar(r); }
    this.bombs.push({ pos: pos.clone(), t: fuse, T: fuse, r, dmg, mk });
    if (fuse > 1.5) Audio.sfx('whistle');
  }
  explode(b) {
    const gy = this.terrain.heightAt(b.pos.x, b.pos.z), water = gy < WY - 0.1;
    const p = new THREE.Vector3(b.pos.x, Math.max(gy, WY), b.pos.z);
    FX.explosion(p, b.r / 6 * 1.2, water);
    const d = p.distanceTo(this.player.pos);
    Audio.sfx('boom', d);
    this.rig.shake(Math.max(0, 1.2 - d / 30));
    // 伤害
    const hit = (dist, prone) => { if (dist > b.r) return 0; const k = 1 - dist / b.r; return b.dmg * k * (prone && dist > 1.5 ? 0.3 : 1); };
    const pd = hit(d, this.prone);
    if (pd > 0) this.player.hurt(pd, '倒在了湘江边的轰炸中');
    if (this.squad) for (const f of this.squad.list) {
      if (f.dead) continue;
      const dd = hit(f.pos.distanceTo(p), f.state === 'prone');
      if (dd > 0) {
        this.squad.damage(f, dd * 0.9, '1934年11月 牺牲于湘江');
        if (!f.dead && f.hp < 35 && f.state !== 'down') this.downMember(f);
      }
    }
    for (const w of this.wounded) if (w.state === 'lying' && w.pos.distanceTo(p) < b.r * 0.5) { w.state = 'dead'; }
    if (b.mk) b.mk.visible = false;
  }
  downMember(f) {
    f.state = 'down'; f.tag = '负伤';
    UI.toast(`${f.m.name} 负伤倒地！按住 E 扶他起来`, true);
    const it = this.interactable({ pos: f.pos, r: 2, hold: 1.5, text: `扶起 ${f.m.name}`, enabled: () => f.state === 'down' && !f.dead, use: () => { f.state = 'follow'; f.hp = Math.max(f.hp, 45); f.tag = ''; this.removeInteract(it); Audio.sfx('good'); UI.say(f.m.name, '……没事，还能走！', 2); } });
  }
  onSquadDeath(f) {
    f.tag = ''; Audio.sfx('bad');
    UI.toast(`${f.m.name} 牺牲了`, true);
    UI.say('', `<span style="color:#d88">${f.m.name}……</span>`, 2.5);
  }
  onRespawn() {
    for (const b of this.bombs) if (b.mk) b.mk.visible = false;
    this.bombs = []; this.nextPlane = 8; this.nextShell = 6;
    for (const pl of this.planes) { pl.active = false; pl.m.visible = false; }
    for (const w of this.wounded) if (w.state === 'carried') { w.state = 'lying'; }
  }
  saveExtra() { return { drop: !!S.run.flags.dropLoad }; }
  tick(dt) {
    const t = this.t, P = this.player;
    // 卧倒
    const wantProne = input.down('q') && !P.carry && !this.done && !this.failed;
    if (wantProne !== this.prone) {
      this.prone = wantProne;
      if (this.squad) for (const f of this.squad.list) { if (f.dead || f.state === 'down') continue; f.state = wantProne ? 'prone' : 'follow'; }
    }
    P.forceMode = this.failed ? 'dead' : this.prone ? 'prone' : null;
    P.frozen = this.prone;
    // 伤员跟着玩家
    for (const w of this.wounded) {
      if (w.state === 'carried') {
        const back = new THREE.Vector3(-Math.sin(P.yaw) * 0.30, 0.42, -Math.cos(P.yaw) * 0.30);
        w.s.root.position.copy(P.pos).add(back); w.s.root.rotation.set(0.35, P.yaw, 0, 'YXZ');
        w.s.update(dt, 0, 'hang');
      } else if (w.state === 'lying' || w.state === 'saved') { w.s.update(dt, 0, 'dead'); }
      else if (w.state === 'dead') { w.s.update(dt, 0, 'dead'); w.s.root.visible = true; }
    }
    // 投弹节奏
    if (this.intensity > 0 && !this.failed) {
      this.nextPlane -= dt;
      if (this.nextPlane <= 0) { this.launchPlane(); this.nextPlane = 14 - this.intensity * 5 + Math.random() * 4; }
      this.nextShell -= dt;
      if (this.nextShell <= 0 && this.phase >= 1) {
        const a = Math.random() * 6.28, r = 7 + Math.random() * 14;
        this.dropBomb(new THREE.Vector3(P.pos.x + Math.cos(a) * r, 0, P.pos.z + Math.sin(a) * r), 1.6, 4.5, 50);
        this.nextShell = 5.5 - this.intensity * 2.5 + Math.random() * 2;
      }
    }
    let planeNear = 0;
    for (const pl of this.planes) {
      if (!pl.active) continue;
      pl.dist += pl.speed * dt;
      pl.pos.addScaledVector(pl.dir, pl.speed * dt);
      pl.m.position.copy(pl.pos); pl.m.rotation.set(0, Math.atan2(pl.dir.x, pl.dir.z), Math.sin(t * 2) * 0.05);
      pl.m.userData.prop.rotation.z += dt * 40;
      // 在到达投弹点前 2.3 秒放下炸弹
      for (const d of pl.drops) if (!d.done && pl.dist + pl.speed * 2.3 >= d.along) { d.done = true; this.dropBomb(d.pos, 2.4, 5.5, 85); }
      const dd = pl.pos.distanceTo(P.pos); planeNear = Math.max(planeNear, clamp(1 - dd / 280, 0, 1));
      if (pl.dist > 540) { pl.active = false; pl.m.visible = false; }
    }
    Audio.setPlane(planeNear, 1 + planeNear * 0.15);
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const b = this.bombs[i]; b.t -= dt;
      if (b.mk) { const k = 1 - b.t / b.T; b.mk.children[0].material.opacity = 0.5 + 0.5 * Math.sin(t * 20 * (0.3 + k)); b.mk.children[1].material.opacity = 0.05 + k * 0.22; b.mk.scale.setScalar(b.r * (1.15 - 0.15 * k)); }
      if (b.t <= 0) { this.bombs.splice(i, 1); this.explode(b); }
    }
    // 远处的战斗：炮火与曳光
    if (Math.random() < dt * 1.2) {
      const side = Math.random() < 0.5 ? -1 : 1;
      const from = new THREE.Vector3(P.pos.x + (Math.random() - 0.5) * 120, 18 + Math.random() * 10, side * (60 + Math.random() * 20));
      const to = new THREE.Vector3(P.pos.x + (Math.random() - 0.5) * 80, 0, side * (10 + Math.random() * 25));
      FX.tracer(from, to, 160);
      if (Math.random() < 0.3) Audio.sfx('mg', 80);
    }
    if (Math.random() < dt * 0.5) Audio.sfx('boom', 150 + Math.random() * 100);
    // 漂浮物
    for (const f of this.floaters) { f.position.z += dt * 0.7; if (f.position.z > 60) f.position.z = -60; f.position.y = WY + Math.sin(t + f.position.x) * 0.05; }
    // HUD
    if (this.phase < 4) UI.objSub(this.player.carry ? '背着伤员 · 不能奔跑' : (this.prone ? '卧倒中……' : ''));
  }
}
