// 第四章 · 翻越夹金山（1935年6月12日）
import { THREE, scene, setEnv, fbm, ridged, rng, input, clamp, damp, smooth } from '../core.js';
import { Level } from '../level.js';
import { Terrain, farRing, Weather } from '../world.js';
import { Soldier, VEG, vegMat, instanced, M, mesh, TEX, flagPole } from '../models.js';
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
      sky: { top: 0x8a9aae, horizon: 0xdde4ea, bottom: 0xc8d0d8, sunColor: 0xffffff, sunSize: 0.5, clouds: 0.9, cloudColor: 0xe8ecf0 },
      sunDir: [0.3, 0.7, 0.5], sunLight: 0xf4f8ff, sunI: 1.8, hemiSky: 0xd8e4f0, hemiGround: 0x8a8a90, hemiI: 1.25,
      fog: { color: 0xd6dde4, density: 0.008 }, exposure: 1.05,
      grade: { sat: 0.75, contrast: 1.05, vignette: 0.45, tint: 0xf0f4ff }, bloom: { strength: 0.3, threshold: 0.85 },
    };
    setEnv(this.env);
    const R = rng(88);
    const h = this.h = (x, z) => {
      const [d] = pathDist(x, z);
      let y = profile(z);
      const n = fbm(x * 0.03, z * 0.03) * 8 + ridged(x * 0.015, z * 0.015) * 14;
      const corridor = smooth(3, 16, d);
      y += n * (0.25 + 0.75 * corridor) + Math.abs(x) * 0.18 * corridor + d * 0.06;
      // 两侧的高山
      y += Math.max(0, Math.abs(x) - 70) * 0.9;
      return y;
    };
    this.terrain = new Terrain({ size: 260, sizeZ: 380, seg: 150, cz: -18, height: h, color: (x, z, y, s) => {
      const snowLine = 22 + fbm(x * 0.1, z * 0.1) * 10;
      if (y > snowLine) { if (s > 0.55) return 0x7a7a80; return s > 0.35 ? 0xc8d0d8 : 0xf0f4f8; }
      if (y > snowLine - 6) return s > 0.4 ? 0x6a6a60 : 0xb0b4a8;
      return s > 0.4 ? 0x5a5a48 : fbm(x * 0.08, z * 0.08) > 0.5 ? 0x4a6a34 : 0x3e5a2c;
    } });
    this.add(this.terrain.mesh);
    this.add(farRing({ inner: 180, outer: 1400, cz: -18, height: (x, z, r) => ridged(x * 0.004, z * 0.004) * 300 * Math.min(1, (r - 180) / 300) + 60, color: (x, z, y) => y > 160 ? 0xf0f4f8 : 0x8a9098 }));
    // 植被：山脚松林（带雪）
    const pines = [], snowPines = [], rocks = [];
    for (let i = 0; i < 1100; i++) {
      const x = -125 + R() * 250, z = -200 + R() * 370, y = h(x, z);
      const [d] = pathDist(x, z); if (d < 5) continue;
      if (y < 20) pines.push({ x, y: y - 0.2, z, s: 0.8 + R() * 0.6, ry: R() * 6 });
      else if (y < 34 && R() < 0.6) snowPines.push({ x, y: y - 0.2, z, s: 0.6 + R() * 0.5, ry: R() * 6 });
      else if (R() < 0.25) rocks.push({ x, y: y - 0.3, z, s: 0.6 + R() * 1.6, ry: R() * 6 });
    }
    this.add(instanced(VEG.pine(51), vegMat(), pines));
    this.add(instanced(VEG.pine(52, 1), vegMat(), snowPines));
    this.add(instanced(VEG.rock(53, 0x6a6a70), vegMat(), rocks));
    // 路标：插着红布条的竹竿
    for (let i = 0; i < PATH.length - 1; i++) {
      const [ax, az] = PATH[i], [bx, bz] = PATH[i + 1];
      const n = Math.floor(Math.hypot(bx - ax, bz - az) / 14);
      for (let k = 0; k < n; k++) {
        const t = k / n, x = ax + (bx - ax) * t + 2.2, z = az + (bz - az) * t; const y = h(x, z);
        if (y < 20) continue;
        const g = new THREE.Group(); g.position.set(x, y, z);
        g.add(mesh(new THREE.CylinderGeometry(0.03, 0.04, 2, 5).translate(0, 1, 0), M(0x8a7a50)));
        const cl = mesh(new THREE.PlaneGeometry(0.4, 0.2), M(0xc01818, { side: THREE.DoubleSide, emissive: 0x400000 }), 0.2, 1.85, 0); g.add(cl);
        this.add(g);
      }
    }
    // 山脚村庄（石头房）
    for (const [x, z, r] of [[-22, 150, 0.2], [20, 158, -0.3], [-30, 128, 0.5], [30, 135, 1.2]]) {
      const g = new THREE.Group(); g.position.set(x, h(x, z) - 0.3, z); g.rotation.y = r;
      g.add(mesh(new THREE.BoxGeometry(7, 4.5, 6), M(0xffffff, { map: TEX.stone }), 0, 2.25, 0));
      g.add(mesh(new THREE.BoxGeometry(7.6, 0.4, 6.6), M(0x5a4a3a), 0, 4.6, 0));
      g.add(mesh(new THREE.BoxGeometry(4, 1.4, 3.5), M(0xffffff, { map: TEX.stone }), -1, 5.5, 0));
      for (const wx of [-2, 2]) g.add(mesh(new THREE.BoxGeometry(0.8, 0.9, 0.1), M(0x2a2018), wx, 2.8, 3.02));
      g.add(mesh(new THREE.BoxGeometry(1.1, 2, 0.1), M(0x6a2a1a), 0, 1, 3.02));
      this.add(g); this.solidCircle(x, z, 4.5);
    }
    // 山口：经幡与玛尼堆
    const top = new THREE.Vector3(0, h(0, SUMMIT_Z), SUMMIT_Z);
    this.summit = top;
    const cairn = new THREE.Group(); cairn.position.set(4, top.y, SUMMIT_Z);
    for (let i = 0; i < 14; i++) cairn.add(mesh(new THREE.DodecahedronGeometry(0.5 - i * 0.025, 0), M(0x8a8680, { flat: true }), (Math.random() - 0.5) * 0.8, i * 0.28, (Math.random() - 0.5) * 0.8));
    this.add(cairn);
    const flagCols = [0x2a60c0, 0xf0f0f0, 0xc02020, 0x2a9040, 0xe0c020];
    const pts = [new THREE.Vector3(4, top.y + 4, SUMMIT_Z), new THREE.Vector3(-8, top.y + 1.5, SUMMIT_Z + 6)];
    this.prayer = [];
    for (let i = 0; i < 18; i++) { const t = i / 17; const p = pts[0].clone().lerp(pts[1], t); p.y -= Math.sin(t * Math.PI) * 1; const f = mesh(new THREE.PlaneGeometry(0.4, 0.5), M(flagCols[i % 5], { side: THREE.DoubleSide }), p.x, p.y - 0.25, p.z); this.add(f); this.prayer.push(f); }
    this.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 4.5, 5).translate(0, 2.25, 0), M(0x6a5a40), 4, top.y, SUMMIT_Z));
    // 山下：达维（会师）
    const davi = this.davi = new THREE.Vector3(0, h(0, -184), -184);
    const fp = flagPole(6); fp.position.copy(davi).add(new THREE.Vector3(5, 0, -3)); this.add(fp); this.daviFlag = fp;
    this.fourth = [];
    for (let i = 0; i < 12; i++) { const x = -10 + (i % 6) * 4, z = -190 - Math.floor(i / 6) * 3; const n = this.npc({ kind: 'red', seed: 800 + i, x, z, yaw: 0, mode: 'wave', uniform: 0x5a6060 }); this.fourth.push(n); }
    // 半山腰避风的石窝（有火）
    this.shelter = new THREE.Vector3(pathDistPoint(0.46).x, 0, pathDistPoint(0.46).z);
    this.shelter.x += 5; this.shelter.y = h(this.shelter.x, this.shelter.z);
    const sh = new THREE.Group(); sh.position.copy(this.shelter);
    for (let i = 0; i < 7; i++) { const a = -0.4 + i * 0.55; sh.add(mesh(new THREE.DodecahedronGeometry(1.6, 0), M(0x5e5c58, { flat: true }), Math.cos(a) * 4, 1, Math.sin(a) * 4)); }
    this.add(sh);
    const fl = new THREE.PointLight(0xff8a40, 80, 18, 1.5); fl.position.copy(this.shelter).add(new THREE.Vector3(0, 1.2, 0)); fl.userData.base = 80; this.add(fl);
    FX.addFire(this.shelter.clone().add(new THREE.Vector3(0, 0.2, 0)), 0.7, fl);
    for (let i = 0; i < 3; i++) this.npc({ kind: 'red', seed: 830 + i, x: this.shelter.x + Math.cos(i * 2) * 1.8, z: this.shelter.z + Math.sin(i * 2) * 1.8, yaw: i * 2 + Math.PI, mode: 'sit' });
    // 路边倒下的战士（已冻僵，覆着雪）
    for (const t of [0.3, 0.52, 0.64, 0.78]) {
      const p = pathDistPoint(t); p.x += 3; p.y = h(p.x, p.z);
      const n = this.npc({ kind: 'red', seed: 860 + t * 100, x: p.x, z: p.z, yaw: R() * 6, mode: 'down' });
      n.s.root.traverse(o => { if (o.isMesh && o.material && !o.material.map) o.material = o.material.clone(), o.material.color.lerp(new THREE.Color(0xe8eef4), 0.55); });
    }
    // 辣椒
    this.chilis = [];
    for (const t of [0.12, 0.24, 0.36, 0.5, 0.6, 0.7, 0.8, 0.88]) {
      const p = pathDistPoint(t); p.x += (R() - 0.5) * 4; p.y = h(p.x, p.z);
      const g = new THREE.Group(); g.position.copy(p);
      for (let k = 0; k < 3; k++) { const c = mesh(new THREE.ConeGeometry(0.06, 0.28, 6), M(0xd01810, { emissive: 0x500000, roughness: 0.4 }), (k - 1) * 0.1, 0.15, 0); c.rotation.z = Math.PI + (k - 1) * 0.3; g.add(c); }
      const glow = mesh(new THREE.RingGeometry(0.35, 0.45, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.6 }), 0, 0.05, 0, false); g.add(glow);
      this.add(g); this.chilis.push({ g, got: false });
    }
    // 雪
    this.snow = new Weather({ count: 5000, type: 'snow', area: 35, height: 22, size: 0.09, speed: 2.5, wind: [2, 0] });
    this.add(this.snow.points);

    this.spawnPlayer(0, 146, Math.PI);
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
    this.snow.wind = [3 + bz * 16, -bz * 2]; this.snow.speed = 2.5 + bz * 3;
    scene.fog.density = 0.006 + clamp((y - 20) / 80, 0, 1) * 0.008 + bz * 0.035;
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
      c.g.rotation.y += dt; c.g.children[3].material.opacity = 0.4 + 0.3 * Math.sin(t * 4);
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
    this.prayer.forEach((f, i) => { f.rotation.y = Math.sin(t * 3 + i) * 0.4; f.rotation.x = Math.sin(t * 2.3 + i * 1.3) * 0.3; });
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
