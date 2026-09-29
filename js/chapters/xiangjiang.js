// 第一章 · 血战湘江（1934年11月30日 · 广西全州凤凰嘴渡口）
import { THREE, setEnv, fbm, ridged, rng, input, clamp } from '../core.js';
import { Level } from '../level.js';
import { Terrain, Water, farRing, grassField } from '../world.js';
import { VEG, vegMat, instanced, M, mesh, crate, sack, biplane, TEX, Soldier } from '../models.js';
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
      sky: { top: 0x5c6068, horizon: 0xa89a88, bottom: 0x6a5e50, sunColor: 0xffd8a0, sunSize: 0.6, clouds: 0.8, cloudColor: 0x8a8580 },
      sunDir: [-0.4, 0.6, -0.5], sunLight: 0xffe0b8, sunI: 1.8, hemiSky: 0xb8b8c0, hemiGround: 0x5a4a3a, hemiI: 1.1,
      fog: { color: 0x9a8e7e, near: 25, far: 300 }, exposure: 1.2,
      grade: { sat: 0.72, contrast: 1.12, vignette: 0.5, tint: 0xfff0e0, grain: 0.06 }, bloom: { strength: 0.45, threshold: 0.8 },
    });
    const R = rng(33);
    const h = this.h = (x, z) => {
      let y = fbm(x * 0.012 + 5, z * 0.012) * 10;
      // 东岸（x<0）：缓坡下到江边
      if (x < 0) y = y * 0.5 + 2.5 + Math.max(0, -x - 20) * 0.04;
      // 江：x 0..70
      if (x >= -4 && x <= 74) {
        const inRiver = x > 2 && x < 68;
        const bank = x < 2 ? (x + 4) / 6 : x > 68 ? (74 - x) / 6 : 1;
        const ford = Math.abs(z) < FORD ? 1 : Math.abs(z) < FORD + 8 ? 1 - (Math.abs(z) - FORD) / 8 : 0;
        const deep = -0.75 - (1 - ford) * 3.4 + fbm(x * 0.1, z * 0.1) * 0.25;
        let bed = deep;
        // 江心沙洲
        const sb = Math.max(0, 1 - Math.hypot((x - 36) / 7, z / 16));
        bed = Math.max(bed, -1 + sb * 1.6);
        y = inRiver ? bed : y * (1 - bank) + bed * bank;
      }
      // 西岸：上坡到山口
      if (x > 74) {
        const up = (x - 74) * 0.2;
        const pass = Math.exp(-(z * z) / 300);
        y = y * 0.6 + up * (1 - pass * 0.45) + 0.5 + ridged(x * 0.02, z * 0.02) * (x - 74) * 0.12 * (1 - pass);
      }
      // 南北两侧高山（敌军阵地）
      const side = Math.max(0, Math.abs(z) - 55);
      y += side * side * 0.02 + ridged(x * 0.015, z * 0.015) * side * 0.4;
      return y;
    };
    this.terrain = new Terrain({ size: 320, sizeZ: 240, seg: 180, cx: 30, cz: 0, height: h, color: (x, z, y, s) => {
      if (y < WY + 0.15) return x > 2 && x < 68 ? 0x7a6a52 : 0x6a5a44;
      if (y < WY + 0.6) return 0x8c7c60;
      if (s > 0.35) return 0x6a5a48;
      const n = fbm(x * 0.07, z * 0.07);
      const burnt = Math.exp(-((x + 35) ** 2 + (z - 10) ** 2) / 900) + Math.exp(-((x - 95) ** 2 + (z + 20) ** 2) / 500);
      if (burnt * n > 0.35) return 0x3a3228;
      return n > 0.55 ? 0x6a6a3a : 0x5a6232;
    } });
    this.add(this.terrain.mesh);
    this.add(farRing({ inner: 180, outer: 1200, cx: 30, height: (x, z, r) => ridged(x * 0.005, z * 0.005) * 120 * Math.min(1, (r - 180) / 250), color: () => 0x5a5a58 }));
    this.water = new Water({ w: 70, d: 240, x: 35, z: 0, y: WY, deep: 0x3a2a20, shallow: 0x6a4a36, sky: 0x9a8a80, foam: 0xb8a890, foamAmt: 0.35, flow: [0, 0.7], amp: 0.08, opacity: 0.9, sunDir: [-0.4, 0.6, -0.5] });
    this.waterY = WY; this.add(this.water.mesh);
    this.bounds = [-95, -58, 158, 58];

    // 植被
    const trees = [], pines = [], bushes = [], rocks = [];
    for (let i = 0; i < 700; i++) {
      const x = -100 + R() * 260, z = -110 + R() * 220, y = h(x, z);
      if (y < WY + 0.8) continue;
      if (x > -10 && x < 80 && Math.abs(z) < 50) continue;
      if (Math.abs(z - this.road(x)) < 5) continue;
      const it = { x, y: y - 0.2, z, s: 0.7 + R() * 0.7, ry: R() * 6 }, k = R();
      if (k < 0.3) trees.push(it); else if (k < 0.6) pines.push(it); else if (k < 0.85) bushes.push(it); else rocks.push({ ...it, s: 0.5 + R() * 1.2 });
    }
    this.add(instanced(VEG.broadleaf(12, 0x4a5a2a), vegMat(), trees));
    this.add(instanced(VEG.pine(13), vegMat(), pines));
    this.add(instanced(VEG.bush(14, 0x4a5228), vegMat(), bushes));
    this.add(instanced(VEG.rock(15, 0x6a655c), vegMat(), rocks));
    const grass = [];
    for (let i = 0; i < 2200; i++) { const x = -95 + R() * 250, z = -58 + R() * 116, y = h(x, z); if (y < WY + 0.5) continue; grass.push({ x, y, z, s: 0.6 + R() * 0.8, ry: R() * 6 }); }
    this.grass = grassField(grass, { color: 0x6a6a38, tip: 0xa8a060, height: 0.65 }); this.add(this.grass);
    // 江中标桩（浅滩路线）
    for (let x = 4; x < 68; x += 5) for (const z of [-FORD + 1, FORD - 1]) { const y = h(x, z); const p = mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.2, 5), M(0x4a3420), x, y + 1, z); p.rotation.z = (R() - 0.5) * 0.3; this.add(p); }
    // 被炸断的浮桥（北面）
    for (let x = 4; x < 66; x += 3.4) { if (x > 22 && x < 44) continue; const b = mesh(new THREE.BoxGeometry(1.4, 0.5, 5), M(0x4a3422, { map: TEX.wood }), x, WY - 0.05, 42 + R() * 1.5); b.rotation.set((R() - 0.5) * 0.3, R() * 0.4, (R() - 0.5) * 0.3); this.add(b); }
    // 江面漂浮物
    this.floaters = [];
    for (let i = 0; i < 16; i++) {
      const obj = R() < 0.5 ? mesh(new THREE.ConeGeometry(0.3, 0.1, 14), M(0xffffff, { map: TEX.straw })) : mesh(new THREE.BoxGeometry(0.8, 0.2, 0.5), M(0x5a4030, { map: TEX.wood }));
      obj.position.set(5 + R() * 60, WY, -60 + R() * 120); obj.rotation.y = R() * 6; this.add(obj); this.floaters.push(obj);
    }
    // 东岸被丢下的辎重
    this.props(R);
    // 战场烟柱
    this.smokes = [[-45, 20], [-70, -25], [100, 40], [55, -45], [-20, -40]].map(([x, z]) => new THREE.Vector3(x, h(x, z), z));
    const fl = [[-45, 20, 150], [100, 40, 120]];
    this.fireLights = fl.map(([x, z, I]) => { const l = new THREE.PointLight(0xff7a30, I, 40, 1.5); l.position.set(x, h(x, z) + 2, z); l.userData.base = I; this.add(l); return l; });
    FX.addFire(new THREE.Vector3(-45, h(-45, 20) + 0.3, 20), 1.8, this.fireLights[0]);
    FX.addFire(new THREE.Vector3(100, h(100, 40) + 0.3, 40), 1.5, this.fireLights[1]);
    FX.addFire(new THREE.Vector3(-70, h(-70, -25) + 0.3, -25), 1.2);

    // 卫生队
    this.medic = new THREE.Vector3(86, h(86, 12), 12);
    const tent = mesh(new THREE.ConeGeometry(3, 2.6, 4), M(0xb8b0a0), this.medic.x + 2, this.medic.y + 1.3, this.medic.z + 2); tent.rotation.y = Math.PI / 4; this.add(tent); this.solidCircle(this.medic.x + 2, this.medic.z + 2, 2.2);
    const rc = new THREE.Group(); rc.add(mesh(new THREE.CylinderGeometry(0.04, 0.05, 3.5, 5).translate(0, 1.75, 0), M(0x6a4a2a)));
    const cloth = mesh(new THREE.PlaneGeometry(1.2, 0.8), M(0xf0ece0, { side: THREE.DoubleSide }), 0.6, 3.1, 0); rc.add(cloth);
    rc.add(mesh(new THREE.PlaneGeometry(0.5, 0.15), M(0xc01818, { side: THREE.DoubleSide }), 0.6, 3.1, 0.01)); rc.add(mesh(new THREE.PlaneGeometry(0.15, 0.5), M(0xc01818, { side: THREE.DoubleSide }), 0.6, 3.1, 0.01));
    rc.position.set(this.medic.x - 1, this.medic.y, this.medic.z - 1); this.add(rc);
    this.npc({ kind: 'red', x: this.medic.x, z: this.medic.z - 1.5, yaw: -1.8, seed: 900, mode: 'help' });
    this.npc({ kind: 'red', x: this.medic.x + 1.5, z: this.medic.z + 0.5, yaw: 3, seed: 901, mode: 'sit' });

    // 伤员
    this.wounded = [];
    for (const [x, z] of [[-22, 8], [18, -9], [37, 7], [58, -6], [96, -10]]) {
      const s = new Soldier({ kind: 'red', seed: 700 + x, rifle: false });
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
    const ringG = new THREE.RingGeometry(0.93, 1, 40); ringG.rotateX(-Math.PI / 2);
    const discG = new THREE.CircleGeometry(1, 32); discG.rotateX(-Math.PI / 2);
    for (let i = 0; i < 16; i++) {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(ringG, new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0.9, depthWrite: false })));
      const d = new THREE.Mesh(discG, new THREE.MeshBasicMaterial({ color: 0xff2010, transparent: true, opacity: 0.18, depthWrite: false })); g.add(d);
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
    const h = this.h;
    // 印刷机、箱子、麻袋
    const press = new THREE.Group();
    press.add(mesh(new THREE.BoxGeometry(1.6, 1.1, 1.2), M(0x3a3a38, { metalness: 0.5, roughness: 0.5 }), 0, 0.55, 0));
    for (const y of [0.9, 0.6]) press.add(mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.5, 12).rotateZ(Math.PI / 2), M(0x222222, { metalness: 0.7, roughness: 0.4 }), 0, y + 0.3, 0.5));
    press.add(mesh(new THREE.TorusGeometry(0.35, 0.05, 6, 16), M(0x444444, { metalness: 0.7 }), 0.85, 0.9, 0));
    press.position.set(-37, h(-37, this.road(-37) + 3.5), this.road(-37) + 3.5); press.rotation.y = 0.4; this.add(press); this.solidCircle(press.position.x, press.position.z, 1.1);
    for (let i = 0; i < 14; i++) {
      const x = -80 + R() * 70, z = this.road(x) + (R() < 0.5 ? -1 : 1) * (3 + R() * 3);
      const c = R() < 0.6 ? crate(0.7 + R() * 0.4, 0.5 + R() * 0.3, 0.6) : sack();
      c.position.set(x, h(x, z), z); c.rotation.y = R() * 6; this.add(c);
    }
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
    this.grass.userData.uni.uTime.value = t;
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
        const back = new THREE.Vector3(-Math.sin(P.yaw) * 0.3, 0.85, -Math.cos(P.yaw) * 0.3);
        w.s.root.position.copy(P.pos).add(back); w.s.root.rotation.set(-0.3, P.yaw, 0);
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
    for (const s of this.smokes) if (Math.random() < dt * 4) FX.norm.emit({ pos: { x: s.x, y: s.y + 2, z: s.z }, count: 1, spread: 2, vel: { x: 0.6, y: 2.2, z: 0.2 }, velSpread: 0.6, life: 9, size: 3, sizeEnd: 12, color: 0x2a2622, colorEnd: 0x6a6460, alpha: 0.45, drag: 0.1 });
    // 漂浮物
    for (const f of this.floaters) { f.position.z += dt * 0.7; if (f.position.z > 60) f.position.z = -60; f.position.y = WY + Math.sin(t + f.position.x) * 0.05; }
    // HUD
    if (this.phase < 4) UI.objSub(this.player.carry ? '背着伤员 · 不能奔跑' : (this.prone ? '卧倒中……' : ''));
  }
}
