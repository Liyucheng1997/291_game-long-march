// 序章 · 于都河（1934年10月17日 夜）
import { THREE, setEnv, fbm, ridged, rng, input } from '../core.js';
import { Level } from '../level.js';
import { Terrain, Water, farRing, grassField } from '../world.js';
import { VEG, vegMat, instanced, house, lantern, boat, M, mesh, flagPole, crate, sack, TEX } from '../models.js';
import { FX } from '../fx.js';
import { UI, wait } from '../ui.js';
import { Audio, Music } from '../audio.js';
import { S } from '../state.js';

export const music = 'night';
export function diary() {
  return [{ head: '十月十七日', date: '于都 · 晴，夜里有月亮', text: '今天下午连里通知：天黑以后过河。\n\n去哪里，没人说。老班长只讲了一句：东西捆紧，脚上的草鞋系牢。\n\n村里的老表们都来了，拆了自家的门板去河上搭桥。娘没有来，她不知道我今晚走。\n\n我在村口站了很久。', fact: '1934年10月17日起，中央红军主力在江西于都县境内的十个渡口渡过于都河。为了隐蔽，部队多在黄昏后行动。于都百姓连夜用船只和自家的门板、床板架设浮桥。' }];
}
export function afterword(S) {
  return `这一夜，8.6万红军渡过了于都河。<br>许多人再也没有回来。于都的老乡们一直记得那句话——"红军什么时候回来？"<br><br><span style="color:#a89c86">战友们跟上了你。前面是敌人设下的四道封锁线。</span>`;
}

const RIVER_X0 = 44, RIVER_X1 = 80, WATER_Y = -0.8, DECK = WATER_Y + 0.62;

export default class Yudu extends Level {
  build() {
    setEnv({
      sky: { top: 0x070d1e, horizon: 0x283a5a, bottom: 0x0a0f18, sunColor: 0xdfe8ff, sunSize: 2.2, stars: 1, clouds: 0.25, cloudColor: 0x3a4a6a, moon: true },
      sunDir: [-0.35, 0.55, -0.6], sunLight: 0xa8bce8, sunI: 1.0, hemiSky: 0x4a5f90, hemiGround: 0x241c16, hemiI: 0.75,
      fog: { color: 0x1c2a44, near: 30, far: 330 }, exposure: 1.25,
      grade: { sat: 0.9, contrast: 1.08, vignette: 0.55, tint: 0xe8eeff }, bloom: { strength: 0.9, threshold: 0.6, radius: 0.6 },
    });
    const R = rng(21);
    const h = this.h = (x, z) => {
      let y = fbm(x * 0.015, z * 0.015) * 7 - 2;
      const village = Math.exp(-(x * x + z * z) / 1600);
      y = y * (1 - village) + 0.2 * village;
      // 河道
      const rx = (RIVER_X0 + RIVER_X1) / 2, hw = (RIVER_X1 - RIVER_X0) / 2;
      const d = Math.abs(x - rx - Math.sin(z * 0.01) * 4);
      if (d < hw + 10) { const k = Math.min(1, Math.max(0, (hw + 10 - d) / 10)); y = y * (1 - k) + (-3.2 + Math.max(0, d - hw * 0.3) * 0.05) * k; }
      // 远处的山
      const far = Math.max(0, Math.hypot(x - 40, z) - 110);
      y += far * far * 0.004 + ridged(x * 0.01, z * 0.01) * far * 0.15;
      // 对岸大路
      if (x > RIVER_X1 + 6) { const rd = Math.exp(-((z - (x - RIVER_X1) * 0.12) ** 2) / 8); y = y * (1 - rd * 0.6); }
      return y;
    };
    this.terrain = new Terrain({ size: 440, seg: 170, cx: 30, cz: 0, height: h, color: (x, z, y, s) => {
      if (y < WATER_Y + 0.4) return 0x5a5040;
      if (s > 0.3) return 0x5b4a36;
      const n = fbm(x * 0.08, z * 0.08);
      if (Math.abs(x) < 34 && Math.abs(z) < 34) return n > 0.5 ? 0x8a7650 : 0x7a6a48; // 村中泥地
      if (x < -20 && z > 10 && x > -90) return n > 0.55 ? 0xa89050 : 0x9a8448; // 收割后的稻田
      return n > 0.55 ? 0x4c5e30 : 0x566a36;
    } });
    this.add(this.terrain.mesh);
    this.add(farRing({ inner: 220, outer: 1400, cx: 30, height: (x, z, r) => ridged(x * 0.004, z * 0.004) * 130 * Math.min(1, (r - 220) / 300) - 10, color: (x, z, y) => 0x2a3448 }));
    this.water = new Water({ w: 60, d: 440, x: 62, z: 0, y: WATER_Y, deep: 0x0c1826, shallow: 0x1d3048, sky: 0x4a6088, foam: 0x8aa0c0, foamAmt: 0.25, flow: [0, 0.4], amp: 0.06, opacity: 0.92, sunDir: [-0.35, 0.55, -0.6], sunColor: 0xc8d8ff });
    this.waterY = WATER_Y;
    this.add(this.water.mesh);
    this.bounds = [-110, -150, 170, 150];

    // 村庄
    const houses = [[-16, -12, 0], [-16, 12, 2], [14, -14, 0], [-2, -22, 0], [12, 15, 2], [-30, 0, 1], [-30, -20, 1], [26, -2, 3], [-6, 26, 2], [28, 22, 3]];
    houses.forEach(([x, z, r], i) => {
      const w = 7 + R() * 2, d = 5 + R() * 1.2, hh = 3 + R() * 0.6;
      const hs = house({ w, d, h: hh, lit: i % 3 !== 1, couplet: i % 2 === 0 });
      hs.position.set(x, this.h(x, z) - 0.1, z); hs.rotation.y = r * Math.PI / 2; this.add(hs);
      const [aw, ad] = r % 2 ? [d, w] : [w, d];
      this.solidBox(x - aw / 2, z - ad / 2, x + aw / 2, z + ad / 2);
      // 屋檐下的灯笼
      if (i % 2 === 0) {
        const l = lantern(); const off = new THREE.Vector3(1.4, hh - 0.2, d / 2 + 0.6).applyAxisAngle(new THREE.Vector3(0, 1, 0), r * Math.PI / 2);
        l.position.set(x + off.x, this.h(x, z) + off.y, z + off.z); this.add(l);
        this.updaters.push((dt, t) => { l.rotation.z = Math.sin(t * 1.3 + i) * 0.06; });
      }
    });
    // 暖光（数量固定）
    const lights = [[0, 3, 0, 110], [-7, 3, 4, 40], [44, 2.5, 0, 80], [80, 2.5, 3, 70], [14, 3, -6, 60]];
    this.fireLights = lights.map(([x, y, z, I]) => { const l = new THREE.PointLight(0xff9a40, I, 30, 1.6); l.position.set(x, this.h(x, z) + y, z); l.userData.base = I; this.add(l); return l; });
    // 村中篝火
    FX.addFire(new THREE.Vector3(0, this.h(0, 0) + 0.2, 0), 1.1, this.fireLights[0]);
    const fp = this._firepit(); fp.position.set(0, this.h(0, 0), 0); this.add(fp);
    this.solidCircle(0, 0, 0.9);
    // 井
    const well = new THREE.Group();
    well.add(mesh(new THREE.CylinderGeometry(0.8, 0.9, 0.8, 10, 1, true), M(0xffffff, { map: TEX.stone, side: THREE.DoubleSide }), 0, 0.4, 0));
    well.position.set(-8, this.h(-8, 4), 4); this.add(well); this.solidCircle(-8, 4, 1);
    // 大樟树
    const bigTree = new THREE.Mesh(VEG.broadleaf(9, 0x2e4a24), vegMat()); bigTree.scale.setScalar(2.4); bigTree.position.set(22, this.h(22, 6) - 0.3, 6); bigTree.castShadow = true; this.add(bigTree); this.solidCircle(22, 6, 0.9);
    // 植被
    const bamboo = [], trees = [], pines = [], bushes = [], hay = [];
    for (let i = 0; i < 700; i++) {
      const x = -100 + R() * 260, z = -140 + R() * 280, y = this.h(x, z);
      if (y < WATER_Y + 0.5) continue;
      if (Math.abs(x) < 36 && Math.abs(z) < 34) continue;
      if (x > RIVER_X0 - 10 && x < RIVER_X1 + 8) continue;
      if (x > RIVER_X1 && Math.abs(z - (x - RIVER_X1) * 0.12) < 6) continue;
      const it = { x, y: y - 0.2, z, s: 0.7 + R() * 0.6, ry: R() * 6 };
      const k = R();
      if (x < -20 && z > 10 && x > -90) { if (k < 0.05) hay.push(it); continue; }
      if (k < 0.25) bamboo.push(it); else if (k < 0.5) trees.push(it); else if (k < 0.75) pines.push(it); else bushes.push(it);
    }
    for (const [x, z] of [[-24, -30], [-36, 16], [34, -20], [-22, 30], [36, 30]]) bamboo.push({ x, y: this.h(x, z), z, s: 1, ry: R() * 6 });
    this.add(instanced(VEG.bamboo(2), vegMat(), bamboo));
    this.add(instanced(VEG.broadleaf(5, 0x3a5a28), vegMat(), trees));
    this.add(instanced(VEG.pine(6), vegMat(), pines));
    this.add(instanced(VEG.bush(7), vegMat(), bushes));
    const hayG = new THREE.ConeGeometry(1.2, 2.4, 8); hayG.translate(0, 1.2, 0);
    this.add(instanced(hayG, M(0xb89a5a, { map: TEX.straw, flat: true }), hay));
    // 河边芦苇
    const reeds = [];
    for (let i = 0; i < 260; i++) { const z = -140 + R() * 280, side = R() < 0.5; const x = side ? RIVER_X0 - 2 - R() * 6 : RIVER_X1 + 1 + R() * 6; const y = this.h(x, z); if (y > WATER_Y - 0.3 && y < WATER_Y + 1.5 && Math.abs(z) > 4) reeds.push({ x, y, z, s: 0.8 + R() * 0.6, ry: R() * 6 }); }
    this.add(instanced(VEG.reed(3), vegMat(), reeds, { shadow: false }));
    // 草
    const grass = [];
    for (let i = 0; i < 2500; i++) { const x = -90 + R() * 240, z = -120 + R() * 240, y = this.h(x, z); if (y < WATER_Y + 0.4 || (Math.abs(x) < 30 && Math.abs(z) < 30)) continue; grass.push({ x, y, z, s: 0.6 + R() * 0.7, ry: R() * 6 }); }
    const gf = grassField(grass, { color: 0x5a6a38, tip: 0x9aa060, height: 0.6 }); this.add(gf); this.grass = gf;

    this._bridge();
    this._people(R);

    // 玩家与全班
    this.spawnPlayer(-4, 8, Math.PI * 0.85);
    this.spawnSquad();
    this.rig.yaw = -0.4; this.rig.pitch = 0.25;
    const spots = {
      zhou: { x: -4, z: -3, yaw: 0.8, mode: 'idle', line: ['老班长 周德胜', '石根，来了？东西收拾好没有？……这回路远，草鞋多带两双。跟紧我。'] },
      liu: { x: 9, z: -8, yaw: -1.2, mode: 'idle', line: ['刘满仓', '嘿！石根，来搭把手——这担子是公家的东西，一斤都不能少！'] },
      chen: { x: 18, z: 8, yaw: 1.8, mode: 'wave', line: ['陈水生', '石根哥！班长说了，到了地方就让我吹冲锋号！你听，我吹得响不响？'] },
      huang: { x: -12, z: -6.3, yaw: 3.14, mode: 'aim', line: ['黄有才', '等一下，最后一个字……好了。石根，昨天教你的"路"字，还记得怎么写吗？'] },
      zhao: { x: -20, z: 5, yaw: 0.5, mode: 'sit', line: ['赵铁牛', '这挺机枪是咱班的宝贝，谁也别想碰。……走吧，我跟着你。'] },
      he: { x: 6, z: 20, yaw: 3.0, mode: 'idle', line: ['何春生', '娘，我跟石根一起，丢不了。打完仗就回来。'] },
    };
    this.recruited = 0;
    for (const f of this.squad.list) {
      const sp = spots[f.m.id]; if (!sp) continue;
      f.state = 'hold'; f.mode = sp.mode; f.pos.set(sp.x, this.h(sp.x, sp.z), sp.z); f.yaw = sp.yaw;
      f.s.root.position.copy(f.pos); f.s.root.rotation.y = f.yaw;
      f.tag = '未归队';
      const it = this.interactable({ pos: f.pos, r: 2.2, text: `和${f.m.name}说话`, use: async () => {
        this.removeInteract(it);
        f.yaw = Math.atan2(this.player.pos.x - f.pos.x, this.player.pos.z - f.pos.z);
        f.mode = 'idle';
        if (f.m.id === 'he') { await UI.say('何大娘', '春生，跟着石根，别走散了……到了外头，记得捎个信回来。'); }
        await UI.say(sp.line[0], sp.line[1]);
        f.state = 'follow'; f.tag = '';
        this.recruited++;
        Audio.sfx('good');
        this.updateGoal();
      } });
      if (f.m.id === 'he') { const mom = this.npc({ kind: 'woman', x: 6.5, z: 21.2, yaw: -2.4, seed: 77, mode: 'idle' }); this.mom = mom; }
    }
    this.total = this.squad.list.length;
    // 老大娘送草鞋
    const granny = this.npc({ kind: 'woman', x: 3, z: 5, yaw: -2.2, seed: 91, scarfColor: 0x2a3a5a, mode: 'idle' });
    granny.s.body.scale.setScalar(0.88);
    this.granny = granny;
    const git = this.interactable({ pos: granny.pos, r: 2.2, text: '和老大娘说话', use: async () => {
      this.removeInteract(git);
      granny.mode = 'wave';
      await UI.say('老大娘', '伢子，这两双草鞋是我连夜打的，你拿着。还有几个煮鸡蛋，路上饿了吃。');
      S.add('food', 6); S.add('morale', 5);
      UI.toast('得到：草鞋两双、煮鸡蛋　粮食 +6　士气 +5');
      Audio.sfx('pick');
      await UI.say('老大娘', '红军……什么时候回来？');
      granny.mode = 'idle';
      await UI.say('石根', '……会回来的，大娘。');
    } });
    this.checkpoint(true);
    this.phase = 0;
  }
  _firepit() {
    const g = new THREE.Group();
    for (let i = 0; i < 9; i++) g.add(mesh(new THREE.DodecahedronGeometry(0.16, 0), M(0x55524c), Math.cos(i / 9 * 6.28) * 0.6, 0.08, Math.sin(i / 9 * 6.28) * 0.6));
    for (let i = 0; i < 5; i++) { const l = mesh(new THREE.CylinderGeometry(0.06, 0.07, 1, 5), M(0x2a1a0e), 0, 0.2, 0); l.rotation.set(1.2, i * 1.25, 0); g.add(l); }
    return g;
  }
  _bridge() {
    // 浮桥：船 + 门板
    const g = new THREE.Group(); this.add(g);
    const boats = [];
    for (let x = RIVER_X0 - 1; x <= RIVER_X1 + 1; x += 3.2) {
      const b = boat(5.5, 1.5); b.position.set(x, WATER_Y - 0.2, 0); g.add(b); boats.push(b);
    }
    this.bridgeBoats = boats;
    const doorCols = [0x6b4a2e, 0x5a3c24, 0x7a5634, 0x4e3420];
    const planks = [];
    for (let x = RIVER_X0 - 3; x <= RIVER_X1 + 3; x += 1.0) {
      const p = mesh(new THREE.BoxGeometry(0.96, 0.08, 2.6), M(doorCols[Math.floor(Math.abs(Math.sin(x * 7)) * 4)], { map: TEX.wood }), x, DECK, (Math.sin(x * 3) * 0.08));
      p.rotation.y = Math.sin(x * 11) * 0.03; g.add(p); planks.push(p);
      // 门板上的铁钉
      if (Math.sin(x * 5) > 0.3) p.add(mesh(new THREE.BoxGeometry(0.06, 0.03, 0.06), M(0x222222), 0.3, 0.05, 0.9));
    }
    this.planks = planks;
    // 绳栏
    for (const z of [-1.35, 1.35]) {
      const pts = [];
      for (let x = RIVER_X0 - 1; x <= RIVER_X1 + 1; x += 3.2) { pts.push(new THREE.Vector3(x, DECK + 0.9, z)); g.add(mesh(new THREE.CylinderGeometry(0.04, 0.05, 1, 5), M(0x4a3420), x, DECK + 0.45, z)); }
      const rope = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.02, 4), M(0x8a7a5a)); g.add(rope);
    }
    // 火把
    const torches = [[RIVER_X0 - 4, -3], [RIVER_X0 - 4, 3], [RIVER_X1 + 4, -3], [RIVER_X1 + 4, 3.5]];
    torches.forEach(([x, z], i) => {
      const y = this.h(x, z);
      g.add(mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.2, 5), M(0x3a2818), x, y + 1.1, z));
      FX.addFire(new THREE.Vector3(x, y + 2.3, z), 0.45, i === 0 ? this.fireLights[2] : i === 2 ? this.fireLights[3] : null);
    });
    this.updaters.push((dt, t) => {
      boats.forEach((b, i) => { b.position.y = WATER_Y - 0.2 + Math.sin(t * 1.2 + i * 0.7) * 0.04; b.rotation.x = Math.sin(t * 0.9 + i) * 0.02; });
    });
    // 红旗
    const fl = flagPole(5.5); fl.position.set(RIVER_X1 + 6, this.h(RIVER_X1 + 6, 5), 5); this.add(fl);
    this.updaters.push((dt, t) => fl.userData.update(t));
  }
  _people(R) {
    // 渡河的队伍：从村子走向桥，过河后沿大路东去
    const path = [[30, -40], [34, -10], [RIVER_X0 - 6, -1.2], [RIVER_X1 + 5, -0.6], [RIVER_X1 + 30, 3], [RIVER_X1 + 80, 10]];
    for (let i = 0; i < 26; i++) {
      const n = this.npc({ kind: 'red', seed: 300 + i, path, speed: 1.35, d: i * 3.6, offset: (i % 2 ? 0.45 : -0.45), flag: i === 0, basket: i % 7 === 3 });
    }
    // 老乡：提灯送行
    const folks = [[RIVER_X0 - 7, -5, 'wave'], [RIVER_X0 - 8, 5, 'idle'], [RIVER_X0 - 10, 7, 'wave'], [RIVER_X0 - 6, 8.5, 'idle'], [RIVER_X0 - 9, -8, 'idle'], [-3, 14, 'idle'], [8, -3, 'idle'], [-14, -2, 'idle']];
    folks.forEach(([x, z, mode], i) => {
      const n = this.npc({ kind: i % 2 ? 'villager' : 'woman', x, z, yaw: x > 30 ? 1.3 : R() * 6, seed: 500 + i, mode });
      if (i < 3) { const l = lantern(); l.scale.setScalar(0.6); l.position.set(0, -0.25, 0.1); n.s.handL.add(l); }
    });
  }
  ground(x, z) {
    // 浮桥桥面
    if (x > RIVER_X0 - 3.5 && x < RIVER_X1 + 3.5 && Math.abs(z) < 1.3) {
      const ty = this.terrain.heightAt(x, z);
      if (ty < DECK) return { y: DECK + Math.sin(this.t * 1.2 + x * 0.22) * 0.03, type: 'wood' };
    }
    const y = this.terrain.heightAt(x, z);
    if (y < WATER_Y - 1.0) return { y, type: 'ground', wall: true };
    return { y, type: 'ground' };
  }
  camGround(x, z) { return Math.max(this.terrain.heightAt(x, z), WATER_Y + 0.3); }
  updateGoal() {
    if (this.phase === 0) {
      if (this.recruited < this.total) {
        this.objective(`找到班里的战友（${this.recruited}/${this.total}）`, null, '', '在村子里转转，按 E 和他们说话');
      } else {
        this.phase = 1;
        this.objective('到于都河渡口集合', new THREE.Vector3(RIVER_X0 - 5, 0, 0), '渡口');
        UI.say('老班长 周德胜', '人齐了。走，去渡口。');
      }
    }
  }
  start() {
    Music.play('night');
    Audio.setAmb('river', 0.12); Audio.setAmb('fire', 0.05); Audio.setAmb('wind', 0.04);
    UI.banner('序章', '于都河', '一九三四年十月十七日 · 夜');
    UI.hint('<span class="k">W A S D</span>走动　<span class="k">鼠标</span>转动视角　<span class="k">Shift</span>奔跑　<span class="k">E</span>互动');
    this.after(9, () => UI.hint(''));
    this.updateGoal();
    this.zone(new THREE.Vector3(RIVER_X0 - 5, 0, 0), 5, () => this.atBridge());
  }
  async atBridge() {
    if (this.phase < 1) { this.zones.find(z => z.pos.x === RIVER_X0 - 5).hit = false; return; }
    this.phase = 2;
    this.checkpoint(true);
    await UI.say('连长', '一班，跟上！过桥脚步放轻，不许说话，不许打手电。');
    this.objective('过浮桥，到对岸大路上跟上队伍', new THREE.Vector3(RIVER_X1 + 34, 0, 3.5), '');
    this.zone(new THREE.Vector3((RIVER_X0 + RIVER_X1) / 2, 0, 0), 3, async () => {
      await UI.say('老班长 周德胜', '回头看一眼吧。下回再看见这条河，不晓得是哪一年了。', 4.5);
    });
    this.zone(new THREE.Vector3(RIVER_X1 + 34, 0, 3.5), 6, () => this.finish());
  }
  async finish() {
    if (this.phase !== 2) return;
    this.phase = 3;
    this.objective('');
    await UI.say('黄有才', '石根，今天的日记，记得写上"于都河"三个字。', 3.5);
    this.complete();
  }
  tick(dt) {
    this.grass.userData.uni.uTime.value = this.t;
    // 何春生的娘一直望着
    if (this.mom) { const f = this.squad.list.find(q => q.m.id === 'he'); if (f && f.state === 'follow') this.mom.mode = 'wave'; this.mom.yaw = Math.atan2(f.pos.x - this.mom.pos.x, f.pos.z - this.mom.pos.z); }
    if (this.granny) this.granny.yaw = Math.atan2(this.player.pos.x - this.granny.pos.x, this.player.pos.z - this.granny.pos.z);
  }
}
