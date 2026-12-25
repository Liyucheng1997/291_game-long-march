// 第四章 · 翻越夹金山（1935年6月12日）
import { THREE, scene, setEnv, fbm, ridged, rng, input, clamp, damp, smooth } from '../core.js';
import { Level } from '../level.js';
import { Terrain, farRing, mountain, GrassRing, mistBank, plume, Weather, WIND } from '../world.js';
import { Soldier, Forest, rocks, scatter, tuftGeo, stoneHouse, flagPole, firepit, Kit, kitMat2, surface, M, mesh } from '../models.js';
import { noise3 } from '../sdf.js';
import { FX } from '../fx.js';
import { UI, wait } from '../ui.js';
import { Audio, Music } from '../audio.js';
import { S } from '../state.js';

export const music = 'cold';
export function diary() {
  return [{ head: '六月十一日', date: '宝兴 · 山脚', text: '前面这座山，老乡叫它"夹金山"，说是神山，连鸟都飞不过去。\n\n六月天，山脚下还是夏天，抬头看，山顶全是雪。我们穿的还是单衣，脚上是草鞋。\n\n带路的老乡说：过山要赶在中午以前；上了山不能停，不能坐，更不能睡——一坐下，就再也起不来了。\n\n老班长把自己的辣椒分给我们，一人两个。', fact: '夹金山位于四川宝兴县与小金县之间，主峰海拔4000多米，终年积雪，空气稀薄，气候变化无常。1935年6月，中央红军翻越夹金山，这是长征途中翻越的第一座大雪山。许多衣衫单薄的红军战士长眠在了雪山上。' }];
}
export function afterword(S, L) {
  const r = L.stats.rescued;
  return `翻过夹金山，红一方面军在懋功达维与红四方面军会师。两支队伍的战士们抱在一起，又哭又笑。<br>${r ? `这一路，你扶起了 ${r} 个倒在雪里的战友。` : ''}可还有很多人，永远留在了山上——他们坐下来歇一歇，就再也没有站起来。<br><br><span style="color:#a89c86">会师之后，红军决定北上。前面，是一片没有人烟的大草地。</span>`;
}

// 上山小路（折线）
const PATH = [[0, 150], [8, 122], [-18, 96], [18, 70], [-14, 44], [22, 18], [-8, -8], [18, -34], [-6, -60], [14, -86], [0, -116], [-8, -150], [0, -186]];
const SUMMIT_Z = -116;
function pathDist(x, z) { let best = 1e9, bt = 0, acc = 0; for (let i = 1; i < PATH.length; i++) { const [ax, az] = PATH[i - 1], [bx, bz] = PATH[i]; const vx = bx - ax, vz = bz - az, L = Math.hypot(vx, vz); const t = clamp(((x - ax) * vx + (z - az) * vz) / (L * L), 0, 1); const d = Math.hypot(x - ax - vx * t, z - az - vz * t); if (d < best) { best = d; bt = acc + t * L; } acc += L; } return [best, bt]; }
function profile(z) { if (z > SUMMIT_Z) return 100 * smooth(160, SUMMIT_Z, z) ** 1.15; return 100 - (SUMMIT_Z - z) * 0.55; }

export default class Jiajin extends Level {
  build() {
    this.env = {
      sky: { top: 0x2f5c98, horizon: 0xc4d4e2, bottom: 0xb8c4d0, sunColor: 0xfff0d8, sunSize: 0.9, glow: 0.7, clouds: 0.62, cloudColor: 0xffffff, cloudDark: 0x8896a8, cloudH: 0.9 },
      sunDir: [0.34, 0.86, 0.60], sunLight: 0xfff2e0, sunI: 3.5, hemiSky: 0xb8d0f0, hemiGround: 0x9aa4b0, hemiI: 0.45, env: 1.35,
      fog: { color: 0xbccad8, density: 0.0028, falloff: 0.004, base: 0, sun: 0.4 }, exposure: 1.16, rays: 0.5, smoke: 0xf0f4f8,
      grade: { sat: 0.95, contrast: 1.12, vignette: 0.30, tint: 0xf8fbff, shadow: 0x03060c }, bloom: { strength: 0.22, threshold: 1.25 }, shadow: 40,
    };
    setEnv(this.env);
    const R = rng(88);
    const h = this.h = (x, z) => {
      const [d] = pathDist(x, z); let y = profile(z);
      const n = fbm(x * 0.03, z * 0.03) * 8 + ridged(x * 0.015, z * 0.015) * 14, corridor = smooth(3, 16, d);
      y += n * (0.25 + 0.75 * corridor) + Math.abs(x) * 0.18 * corridor + d * 0.06 + (mountain(x, z, 0.03, 5) - 0.3) * 9 * smooth(8, 30, d);
      y += Math.max(0, Math.abs(x) - 70) * 0.9;
      // 风吹雪的波纹与踩出的小路
      const sn = smooth(20, 34, y); y += sn * (Math.sin(x * 0.55 + z * 0.22 + fbm(x * 0.1, z * 0.1) * 6) * 0.05 + (fbm(x * 0.35, z * 0.35, 2) - 0.5) * 0.22) * corridor - (1 - smooth(0.4, 1.9, d)) * 0.16 * (0.5 + sn);
      return y;
    };
    this.terrain = new Terrain({ size: 260, sizeZ: 380, seg: 330, cz: -18, height: h, layers: ['grass', 'dirt', 'rock', 'snow'], surf: (x, z, y, s) => {
      const n = fbm(x * 0.1, z * 0.1), sl = 20 + n * 12, [d] = pathDist(x, z), sn = clamp((y - sl) / 5, 0, 1), rk = clamp((s - 0.24) * 5, 0, 1) * (0.7 + n * 0.8), pt = clamp(1.6 - d / 1.4, 0, 1);
      return [(1 - sn) * (1 - rk) * (1 - pt * 0.8), (1 - sn) * (pt + (n > 0.62 ? 0.5 : 0.08)) + sn * pt * 0.10, rk * (1.2 - sn * 0.15), sn * (1 - rk * 0.75) * 1.4, 1, 1, 1];
    } }).selfShadow();
    this.add(this.terrain.mesh);
    this.add(farRing({ inner: 185, outer: 3600, segA: 340, segR: 100, cz: -18, height: (x, z, r) => mountain(x, z, 0.0013, 7) * 1150 * Math.min(1, (r - 175) / 900) + mountain(x + 50, z, 0.005, 5) * 160 * Math.min(1, (r - 175) / 160) - (z > 0 ? 40 : -20) * Math.min(1, (r - 175) / 200), surf: (x, z, y, s) => { const sn = clamp((y - 95 - fbm(x * 0.006, z * 0.006) * 130) / 60, 0, 1); return [1 - sn, 0.1, s > 0.34 ? 1.2 - sn * 0.5 : 0.1, sn * 2]; }, forest: 0.8, bump: 1.25 }));
    // 植被：山脚冷杉 → 雪线附近披雪的矮树
    const pines = [], snowP = [], rk = [], srk = [], tuft = [], bush = [];
    for (let i = 0; i < 1500; i++) {
      const x = -125 + R() * 250, z = -200 + R() * 370, y = h(x, z), [d] = pathDist(x, z); if (d < 4.5) continue;
      if (y < 20) { if (R() < 0.72) pines.push({ x, y: y - 0.2, z, s: 0.8 + R() * 0.65, ry: R() * 6 }); else bush.push({ x, y: y - 0.05, z, s: 0.7 + R(), ry: R() * 6 }); }
      else if (y < 38 && R() < 0.75) snowP.push({ x, y: y - 0.2, z, s: (0.45 + R() * 0.5) * (1.25 - (y - 20) / 30), ry: R() * 6 }); else if (R() < 0.42) srk.push({ x, y: y - 0.25, z, s: 0.5 + R() * R() * 2.6, ry: R() * 6 });
    }
    for (let i = 0; i < 80; i++) { const t = R(), p = pathDistPoint(t), a = R() * 6.28, r = 2.4 + R() * 3, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r, y = h(x, z); (y > 24 ? srk : rk).push({ x, y: y - 0.05, z, s: 0.15 + R() * 0.45, ry: R() * 6 }); }
    for (let i = 0; i < 500; i++) { const x = -60 + R() * 120, z = 40 + R() * 125, y = h(x, z); if (y < 30 && pathDist(x, z)[0] > 1.8) tuft.push({ x, y: y - 0.04, z, s: 0.6 + R() * 0.8, ry: R() * 6 }); }
    this.terrain.ground([...pines, ...snowP], 2, 0.45); this.add(new Forest('spruce', pines, { near: 30 }).group); this.add(new Forest('spruce', snowP, { near: 30, snow: 0.85, seeds: [4, 5] }).group); this.add(new Forest('bush', bush, { near: 22 }).group); this.add(rocks(rk)); this.add(rocks(srk, { c: 0x6c6c70, snow: 0.95, moss: 0, seed: 11 })); this.add(scatter(tuftGeo('dry', 1), tuft));
    this.add(new GrassRing(this.terrain, { mask: (x, z, y) => { const [d] = pathDist(x, z); return [y > 24 ? 0 : clamp((d - 1.2) / 2, 0, 1) * (0.4 + fbm(x * 0.1, z * 0.1)) * clamp((24 - y) / 6, 0, 1), 0.9, 0.35]; }, height: 0.38, flower: 0.05 }).group);
    // 路标：插着红布条的竹竿
    this.cloths = []; const pk = new Kit(5);
    for (let i = 0; i < PATH.length - 1; i++) {
      const [ax, az] = PATH[i], [bx, bz] = PATH[i + 1], n = Math.floor(Math.hypot(bx - ax, bz - az) / 14);
      for (let k = 0; k < n; k++) {
        const t = k / n, x = ax + (bx - ax) * t + 2.2, z = az + (bz - az) * t, y = h(x, z); if (y < 20) continue;
        pk.cyl(0.018, 0.026, 2.3, { c: 0x9a8a54, l: 'wood', seg: 7 }, x, y + 1.1, z, (R() - 0.5) * 0.1, 0, (R() - 0.5) * 0.14);
        const q = new Kit(i * 9 + k); q.add(surface((u, v) => [u * 0.62, -0.10 * v * (1 - u * 0.6) + Math.sin(u * 7) * 0.03 * u, Math.sin(u * 9 + v) * 0.05 * u], 14, 3), { c: 0xc01014, l: 'canvas', r: 0.9, e: 0.06, j: 0 }); const m = q.mesh(kitMat2()); m.position.set(x, y + 2.08, z); this.add(m); this.cloths.push(m);
      }
    }
    this.add(pk.mesh());
    // 山脚村庄（石碉房）
    [[-22, 150, 0.35], [20, 158, -0.45], [-30, 126, 0.7], [31, 134, -1.0]].forEach(([x, z, r], i) => { const g = stoneHouse({ seed: 5 + i, w: 6.5 + i * 0.4, h: 4.6 + (i % 2) * 0.7 }); g.position.set(x, h(x, z) - 0.2, z); g.rotation.y = r + Math.PI * (z > 145 ? 1 : 0) * 0; this.add(g); this.solidCircle(x, z, 4.5); this.add(plume(x - 1, h(x, z) + 6.5, z, { h: 16, w: 2.6, color: 0x9a9a98, top: 0xc8ccd0, opacity: 0.35, lean: 0.8 })); });
    // 山口：玛尼堆与经幡
    const top = new THREE.Vector3(0, h(0, SUMMIT_Z), SUMMIT_Z); this.summit = top;
    const ck = new Kit(33); for (let i = 0; i < 190; i++) { const t = Math.pow(i / 190, 0.75), r = 1.7 * (1 - t) * Math.sqrt(R()) + 0.05, a = R() * 6.28; ck.ball(0.16 + R() * 0.16, { c: [0x8a8680, 0x76736e, 0x9a958c][i % 3], l: 'rockobj', seg: 7, hs: 5 }, Math.cos(a) * r, t * 2.6 + 0.05, Math.sin(a) * r, 1.4, 0.55, 1.1, 0, a, (R() - 0.5) * 0.3); } ck.cyl(0.05, 0.06, 5.2, { c: 0x6a5a40, l: 'wood' }, 0, 2.6, 0); const cm = ck.mesh(); cm.position.set(4.5, h(4.5, SUMMIT_Z), SUMMIT_Z); this.add(cm);
    const cols = [0x2456b8, 0xe8e8e4, 0xb81c1c, 0x1f8040, 0xd8b41c]; this.prayer = []; const y0 = h(4.5, SUMMIT_Z) + 5.0, lk = new Kit(34);
    for (const [ex, ez] of [[-9, 6], [-7, -8], [15, 7], [14, -9]]) { const ex2 = 4.5 + ex, ez2 = SUMMIT_Z + ez, ey = h(ex2, ez2) + 1.0, pts = []; for (let i = 0; i <= 22; i++) { const t = i / 22; pts.push(new THREE.Vector3(4.5 + ex * t, y0 + (ey - y0) * t - Math.sin(t * Math.PI) * 0.9, SUMMIT_Z + ez * t)); } lk.tube(pts, 0.008, { c: 0x5a4a38, l: 'straw', seg: 4 }); lk.cyl(0.04, 0.05, 1.4, { c: 0x6a5a40, l: 'wood' }, ex2, ey - 0.6, ez2); for (let i = 1; i < 22; i++) { const q = new Kit(i); q.add(surface((u, v) => [(u - 0.5) * 0.40, -v * 0.42, Math.sin(v * 5 + i) * 0.05 * v], 5, 8), { c: cols[i % 5], l: 'canvas', r: 0.95, j: 0.15 }); const f = q.mesh(kitMat2()); f.position.copy(pts[i]); f.rotation.order = 'YXZ'; f.userData.ry = Math.atan2(-ez, ex); this.add(f); this.prayer.push(f); } } this.add(lk.mesh());
    // 山下：达维（会师）
    const davi = this.davi = new THREE.Vector3(0, h(0, -184), -184); const fp = flagPole(7, false, 1.5); fp.position.set(5, h(5, -187), -187); this.add(fp); this.daviFlag = fp;
    this.fourth = [];
    for (let i = 0; i < 16; i++) { const x = -14 + (i % 8) * 3.6 + R(), z = -190 - Math.floor(i / 8) * 2.6 - R(); const n = this.npc({ kind: 'red', seed: 800 + i, x, z, yaw: 0, mode: 'wave', uniform: 0x5a6060, flag: i === 3 }); this.fourth.push(n); }
    // 半山腰避风的石窝（有火）
    this.shelter = new THREE.Vector3(pathDistPoint(0.46).x, 0, pathDistPoint(0.46).z); this.shelter.x += 5; this.shelter.y = h(this.shelter.x, this.shelter.z);
    const sh = []; for (let i = 0; i < 9; i++) { const a = -0.6 + i * 0.48, x = this.shelter.x + Math.cos(a) * 4.3, z = this.shelter.z + Math.sin(a) * 4.3; sh.push({ x, y: h(x, z) + 0.5, z, s: 1.5 + R() * 0.7, sy: 1.9 + R() * 0.8, ry: R() * 6 }); } this.add(rocks(sh, { c: 0x66666a, snow: 0.95, moss: 0, seed: 21, flat: 0.9 }));
    const fl = new THREE.PointLight(0xff8a40, 26, 18, 1.6); fl.position.copy(this.shelter).add(new THREE.Vector3(0, 1.0, 0)); fl.userData.base = 26; this.add(fl);
    const pit = firepit(); pit.position.copy(this.shelter); this.add(pit); FX.addFire(this.shelter.clone().add(new THREE.Vector3(0, 0.12, 0)), 0.75, fl);
    for (let i = 0; i < 3; i++) this.npc({ kind: 'red', seed: 830 + i, x: this.shelter.x + Math.cos(i * 2) * 1.8, z: this.shelter.z + Math.sin(i * 2) * 1.8, yaw: -(i * 2) - Math.PI / 2, mode: 'sit', frost: 0.35 });
    // 路边倒下的战士（已冻僵，覆着雪）
    for (const t of [0.3, 0.52, 0.64, 0.78]) { const p = pathDistPoint(t); p.x += 3; p.y = h(p.x, p.z); this.npc({ kind: 'red', seed: 860 + t * 100, x: p.x, z: p.z, yaw: R() * 6, mode: 'down', frost: 0.80 }); }
    // 前面望不到头的队伍
    const cp = PATH.map(p => [p[0] + 0.3, p[1]]); for (let i = 0; i < 18; i++) this.npc({ kind: 'red', seed: 880 + i, path: cp.slice(0, 11), speed: 0.95, d: 30 + i * 14.5, offset: (R() - 0.5) * 0.9, flag: i === 9, basket: i % 9 === 5, rifle: i % 9 !== 5, frost: 0.25 });
    // 辣椒
    this.chilis = [];
    for (const t of [0.12, 0.24, 0.36, 0.5, 0.6, 0.7, 0.8, 0.88]) {
      const p = pathDistPoint(t); p.x += (R() - 0.5) * 4; p.y = h(p.x, p.z);
      const g = new THREE.Group(); g.position.copy(p); const ck2 = new Kit(70 + this.chilis.length);
      for (let k = 0; k < 4; k++) ck2.at((k - 1.5) * 0.07, 0.10, (k % 2) * 0.05, 0.9, k * 1.4, 0.5, () => { ck2.tube([[0, 0, 0], [0.01, -0.09, 0.01], [0.035, -0.17, 0.02], [0.075, -0.22, 0.03]], 0.018, { c: 0xc4120c, l: 'plain', r: 0.22, e: 0.10, seg: 8 }); ck2.cyl(0.004, 0.011, 0.05, { c: 0x3a6a24 }, 0, 0.02, 0); });
      ck2.add(new THREE.CircleGeometry(0.24, 18).rotateX(-Math.PI / 2), { c: 0x9a8a68, l: 'canvas' }, 0, 0.015, 0); g.add(ck2.mesh());
      const glow = mesh(new THREE.RingGeometry(0.38, 0.42, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.6, depthWrite: false }), 0, 0.08, 0, false); g.add(glow);
      this.add(g); this.chilis.push({ g, got: false });
    }
    // 雪
    this.snow = new Weather({ count: 9000, type: 'snow', area: 20, height: 14, size: 0.022, speed: 2.5, wind: [2, 0], opacity: 0.85 });
    this.add(this.snow.points);

    this.spawnPlayer(0, 146, Math.PI); this.rig.pitch = 0.10;
    this.spawnSquad();
    this.warm = 100; this.idleT = 0; this.blizzard = 0; this.blizT = 30; this.brace = false;
    this.collapseAt = [0.2, 0.45, 0.62, 0.8]; this.collapseIdx = 0;
    this.phase = 0; this.progress = 0;
    this.checkpoint(true);
    this.saveExtra = () => ({ warm: this.warm, ci: this.collapseIdx });
    this.loadExtra = (e) => { this.warm = Math.max(70, e?.warm ?? 100); this.collapseIdx = e?.ci ?? this.collapseIdx; };
    // 老乡
    const guide = this.npc({ kind: 'tibetan', x: 4, z: 140, yaw: 2.5, seed: 21, mode: 'idle' });
    this.guide = guide;
    this.interactable({ pos: guide.pos, r: 2.5, text: '喝老乡的姜汤', enabled: () => !this.soup, use: async () => { this.soup = true; this.warm = 100; S.add('morale', 3); Audio.sfx('good'); UI.toast('一碗滚烫的姜汤　体温回满'); await UI.say('带路的老乡', '喝了暖暖身子。记住，上了山，千万不能停下来。', 3.5); } });
  }
  ground(x, z) {
    const y = this.terrain.heightAt(x, z);
    const [d] = pathDist(x, z);
    const deep = y > 22 && d > 5;
    return { y, type: y > 22 ? 'snow' : 'ground', mul: deep ? 0.55 : 1 };
  }
  blocked(x, z) { return x < -110 || x > 110 || z > 168 || z < -196; }
  meters() {
    const p = this.player;
    return [
      { id: 'hp', label: '生命', value: p.hp, color: '#c23a2a', warn: p.hp < 30 },
      { id: 'st', label: '体力', value: p.stamina, max: 100, color: '#d8a94a', text: `${Math.round(p.stamina)} / ${Math.round(p.maxStamina)}` },
      { id: 'wm', label: '体温', value: this.warm, color: '#6ab0e8', warn: this.warm < 30 },
      { id: 'alt', label: '海拔', value: this.alt, max: 4100, color: '#aab', text: `${Math.round(this.alt)} 米` },
    ];
  }
  start() {
    Music.play('cold');
    Audio.setAmb('wind', 0.25);
    UI.banner('第四章', '翻越夹金山', '一九三五年六月 · 四川宝兴');
    this.objective('翻过夹金山山口', this.summit, '山口');
    UI.special('<span class="k">Q</span> 按住 低头顶风<br><span class="k">E</span> 按住 扶起倒下的战友<br>不要停下来');
    this.after(2, () => UI.say('老班长 周德胜', '大家跟紧，一步一步走，谁也不许坐下！', 3));
    UI.hint('路边插着<b style="color:#ff7060">红布条</b>的竹竿是前面部队留下的路标。离开小路，雪会没过膝盖。');
    this.after(10, () => UI.hint(''));
    this.zone(this.shelter, 5, () => { this.checkpoint(); UI.say('一个战士', '同志，过来烤烤火！就一会儿，别坐下。', 3); });
    this.zone(this.summit, 8, () => this.atSummit());
  }
  async atSummit() {
    this.phase = 1; this.checkpoint();
    Audio.sfx('good');
    this.objective('下山，到达维去', this.davi, '达维');
    await UI.say('老班长 周德胜', '翻过来了……都还在吗？报数！', 3);
    UI.hint('下坡路可以按住 <span class="k">Shift</span> 往下滑');
    this.after(6, () => UI.hint(''));
    this.zone(this.davi, 12, () => this.finish());
  }
  async finish() {
    if (this.phase !== 1) return; this.phase = 2;
    this.objective(''); Audio.sfx('bugle');
    for (const n of this.fourth) n.mode = 'cheer';
    await UI.say('红四方面军战士', '同志！我们是四方面军的！可把你们等来了！', 3.5);
    await UI.say('陈水生', '石根哥……我能吹号了吗？', 2.5);
    this.complete();
  }
  collapse() {
    const cands = this.squad.list.filter(f => !f.dead && f.state === 'follow');
    if (!cands.length) return;
    cands.sort((a, b) => a.hp - b.hp + (Math.random() - 0.5) * 30);
    const f = cands[0];
    f.state = 'down'; f.tag = '倒下'; f.freeze = 30;
    Audio.sfx('thud');
    UI.toast(`${f.m.name} 倒在雪地里了！`, true);
    UI.say(f.m.name, ['……我歇一下，就歇一下……', '腿……不听使唤了……', '你们先走……别管我……'][Math.floor(Math.random() * 3)], 3);
    const it = this.interactable({ pos: f.pos, r: 2.2, hold: 2.2, text: `扶起 ${f.m.name}（消耗体力）`, enabled: () => f.state === 'down' && !f.dead,
      holding: () => { f.freeze = Math.max(f.freeze, 3); },
      use: () => { f.state = 'follow'; f.tag = ''; this.player.stamina = Math.max(0, this.player.stamina - 25); this.removeInteract(it); this.stats.rescued++; S.run.stats.rescued++; Audio.sfx('good'); UI.say('石根', `${f.m.name.slice(-2)}，起来！咱们说好了一起到陕北！`, 3); } });
  }
  onSquadDeath(f) { UI.toast(`${f.m.name} 永远留在了夹金山上`, true); f.tag = ''; f.deadMode = 'down'; Audio.sfx('bad'); }
  onRespawn() { for (const f of this.squad.list) if (f.state === 'down' && !f.dead) f.freeze = 30; }
  failText(r) { return r === '冻僵了' ? '体温一点点流失，你终于迈不动步子了。<br>别停下——一直走，吃辣椒，躲进石窝烤火，暴风雪来时低头顶风。' : undefined; }
  tick(dt) {
    const P = this.player, t = this.t;
    const y = P.pos.y;
    this.alt = 2100 + clamp(y, 0, 100) * 20;
    // 高原缺氧：体力上限随海拔下降
    P.maxStamina = clamp(100 - Math.max(0, y - 15) * 0.55, 45, 100);
    P.stamina = Math.min(P.stamina, P.maxStamina);
    this.staminaRegen = 1 - clamp(y / 160, 0, 0.5);
    // 暴风雪
    this.blizT -= dt;
    if (this.blizT <= 0 && this.blizzard <= 0 && y > 25 && this.phase < 2) { this.blizzard = 11; UI.toast('暴风雪来了！按住 Q 低头顶风', true); Audio.setAmb('wind', 0.7, 1.5); }
    if (this.blizzard > 0) { this.blizzard -= dt; if (this.blizzard <= 0) { this.blizT = 22 + Math.random() * 10; Audio.setAmb('wind', 0.25, 2); } }
    const bz = this.blizzard > 0 ? Math.min(1, this.blizzard, (11 - this.blizzard) * 0.6) : 0;
    this.snow.wind = [3 + bz * 16, -bz * 2]; this.snow.speed = 1.6 + bz * 3; this.snow.uni.uOp.value = 0.25 + clamp((y - 12) / 30, 0, 0.55) + bz * 0.2; WIND.uWind.value.z = 0.8 + bz * 2;
    scene.fog.density = 0.0028 + clamp((y - 40) / 80, 0, 1) * 0.0025 + bz * 0.040;
    // 霜雪逐渐结在衣服上
    const fr = clamp((y - 24) / 60, 0, 0.45) + bz * 0.12; P.s.setFrost(damp(P.s.u.uFrost.value, fr, 0.4, dt)); for (const f of this.squad.list) f.s.setFrost(damp(f.s.u.uFrost.value, f.state === 'down' ? 0.7 : fr, 0.4, dt)); this.cloths.forEach((c, i) => { c.rotation.y = -0.25 + Math.sin(t * 5 + i) * 0.22 * (1 + bz); c.rotation.z = Math.sin(t * 7 + i * 2) * 0.1; });
    // 顶风
    this.brace = input.down('q') && !this.done;
    P.speedMul = this.brace ? 0.55 : 1;
    if (bz > 0.2 && !this.brace && !this.failed) { P.pos.x += bz * 1.4 * dt; this.rig.shake(bz * 0.02); }
    if (this.brace && P.moving) P.forceMode = 'carry'; else P.forceMode = null;
    // 体温
    const height = clamp((y - 15) / 70, 0, 1);
    const g = this.ground(P.pos.x, P.pos.z);
    let drain = (0.25 + height * 1.1) * (1 + bz * (this.brace ? 0.6 : 1.6)) * (g.mul < 1 ? 1.4 : 1);
    const near = (p) => Math.hypot(P.pos.x - p.x, P.pos.z - p.z);
    if (P.moving) { drain *= 0.6; this.idleT = 0; } else { this.idleT += dt; drain *= this.idleT > 3 ? 2.2 : 1.2; }
    if (near(this.shelter) < 5) drain = -14;
    if (y < 18 || this.phase === 2) drain = Math.min(drain, -4);
    if (!this.done && !this.failed) this.warm = clamp(this.warm - drain * dt, 0, 100);
    if (this.idleT > 4 && y > 25 && drain > 0 && Math.floor(this.idleT) !== this._idleSay) { this._idleSay = Math.floor(this.idleT); if (this._idleSay % 5 === 0) UI.say('老班长 周德胜', '石根！不能停！起来走！', 2); }
    if (this.warm <= 0 && !this.failed) P.hurt(7 * dt, '冻僵了');
    this.cold = clamp(1 - this.warm / 70, 0, 1) * 0.9;
    Audio.heartbeat(this.warm < 20 ? 60 : 0);
    // 辣椒
    for (const c of this.chilis) {
      if (c.got) continue;
      c.g.children[1].material.opacity = 0.4 + 0.3 * Math.sin(t * 4);
      if (near(c.g.position) < 1.6) { c.got = true; c.g.visible = false; this.warm = Math.min(100, this.warm + 28); Audio.sfx('pick'); UI.toast('嚼了几个辣椒，身上暖和了些　体温 +28'); }
    }
    // 进度（路径上的比例）
    const [, along] = pathDist(P.pos.x, P.pos.z);
    this.progress = Math.max(this.progress, along / TOTAL);
    if (this.collapseIdx < this.collapseAt.length && this.progress > this.collapseAt[this.collapseIdx]) { this.collapseIdx++; this.collapse(); }
    // 战友冻僵计时
    for (const f of this.squad.list) {
      if (f.state === 'down' && !f.dead) {
        f.freeze -= dt;
        f.tag = `倒下 ${Math.max(0, Math.ceil(f.freeze))}秒`;
        if (f.freeze <= 0) this.squad.damage(f, 999, '1935年6月 牺牲于夹金山');
      }
    }
    UI.objSub(this.squad.list.some(f => f.state === 'down' && !f.dead) ? '有战友倒下了——回去扶他！' : this.blizzard > 0 ? '暴风雪！' : '');
    // 下坡滑行
    if (this.phase === 1 && input.down('shift') && P.moving) { const n = this.terrain.normalAt(P.pos.x, P.pos.z); if (n.y < 0.95) { P.pos.x += n.x * 9 * dt; P.pos.z += n.z * 9 * dt; P.forceMode = 'crouch'; FX.snowPuff(P.pos, 1); } }
    // 经幡
    this.prayer.forEach((f, i) => { f.rotation.y = f.userData.ry; f.rotation.x = -0.45 + Math.sin(t * 5.3 + i * 1.3) * 0.35; });
    this.daviFlag.userData.update(t);
    this.snow.update(dt, P.pos, t);
  }
}
let TOTAL = 0; for (let i = 1; i < PATH.length; i++) TOTAL += Math.hypot(PATH[i][0] - PATH[i - 1][0], PATH[i][1] - PATH[i - 1][1]);
function pathDistPoint(frac) {
  let target = frac * TOTAL, acc = 0;
  for (let i = 1; i < PATH.length; i++) { const [ax, az] = PATH[i - 1], [bx, bz] = PATH[i]; const L = Math.hypot(bx - ax, bz - az); if (acc + L >= target) { const t = (target - acc) / L; return new THREE.Vector3(ax + (bx - ax) * t, 0, az + (bz - az) * t); } acc += L; }
  return new THREE.Vector3(PATH[PATH.length - 1][0], 0, PATH[PATH.length - 1][1]);
}
