// 第三章 · 飞夺泸定桥（1935年5月29日）
import { THREE, camera, setEnv, fbm, ridged, rng, input, clamp, damp, lerp, followShadow } from '../core.js';
import { Level } from '../level.js';
import { Terrain, Water, farRing } from '../world.js';
import { Soldier, VEG, vegMat, instanced, house, M, mesh, flagPole, TEX, curvedRoof } from '../models.js';
import { FX } from '../fx.js';
import { UI, wait } from '../ui.js';
import { Audio, Music } from '../audio.js';
import { S } from '../state.js';

export const music = 'tense';
export function diary() {
  return [{ head: '五月二十八日', date: '大渡河西岸 · 雨', text: '一天一夜，走了二百四十里。\n\n路上下着大雨，山路滑，有人走着走着就睡着了，一头撞在前面人的背包上。连长让大家把绑腿解下来连在一起，一个拉着一个走。对岸也有敌人的队伍在跑，他们打着火把，我们也打着火把，隔着一条河，一起往泸定跑。\n\n天亮的时候，我们先到了。', fact: '1935年5月28日，红一军团第四团接到命令，限29日夺取泸定桥。全团冒雨急行军，一昼夜奔袭240里，于29日清晨抢先赶到泸定桥西岸。当日下午，二连连长廖大珠率22名突击队员，攀着铁索向东岸发起冲击。' },
  { head: '五月二十九日', date: '泸定桥', text: '桥是十三根铁链子。桥板被敌人抽走了，只剩光溜溜的铁索，底下是大渡河，水声大得说话都听不见。\n\n连里挑了二十二个人当突击队。我报了名。\n\n赵铁牛说：你只管往前爬，我的机枪在后头给你撑腰。', fact: '泸定桥长约100米，由13根铁链组成：底链9根，两侧扶手链各2根。守敌拆去了大部分桥板，并在东桥头布置了火力。' }];
}
export function afterword(S, L) {
  return `二十二名勇士冒着枪林弹雨攀过铁索，冲进了东桥头的火海。后续部队一边铺桥板一边冲锋，两个小时后，泸定城被攻克。<br>红军从此跨过了大渡河天险——七十二年前，太平天国石达开的数万大军，就是在这里全军覆没的。<br><br><span style="color:#a89c86">过了大渡河，前面是雪山。</span>`;
}

const HALF = 50, SAG = 2.4, LANES = [-1.05, -0.52, 0, 0.52, 1.05];
const WATER = -30;
const chainY = x => -SAG * (1 - (x / HALF) ** 2);

export default class Luding extends Level {
  build() {
    this.customCamera = true; this.customPlayer = true; this.noRegen = true;
    setEnv({
      sky: { top: 0x6a7a8a, horizon: 0xc0c4c0, bottom: 0x6a7068, clouds: 0.75, cloudColor: 0xb0b4b4 },
      sunDir: [-0.3, 0.7, 0.4], sunLight: 0xfff4e0, sunI: 1.9, hemiSky: 0xc0c8d0, hemiGround: 0x4a4a40, hemiI: 1.0,
      fog: { color: 0xa8aca8, near: 40, far: 420 }, exposure: 1.15,
      grade: { sat: 0.82, contrast: 1.1, vignette: 0.45, tint: 0xf4f0ea }, bloom: { strength: 0.45, threshold: 0.75 },
    });
    const R = rng(77);
    const h = this.h = (x, z) => {
      const ax = Math.abs(x);
      let y;
      if (ax < 34) y = WATER - 3 + (ax / 34) ** 2 * 6; // 河床
      else if (ax < 47) y = WATER + 3 + ((ax - 34) / 13) ** 1.5 * (-WATER - 4); // 峭壁
      else y = -1 + fbm(x * 0.05, z * 0.05) * 0.5;
      // 两岸大山
      const far = Math.max(0, ax - 115) + Math.max(0, Math.abs(z) - 140) * 0.5;
      y += far * 1.6 + ridged(x * 0.012, z * 0.012) * far * 0.8;
      // 峡谷两侧上下游也升高
      if (ax < 47) y += Math.max(0, Math.abs(z) - 160) * 0.8;
      return y;
    };
    this.terrain = new Terrain({ size: 380, sizeZ: 420, seg: 170, height: h, color: (x, z, y, s) => {
      if (y < WATER + 1) return 0x6a6458;
      if (s > 0.45) return 0x5e5a50;
      if (Math.abs(x) > 47 && Math.abs(x) < 115 && y < 3) return 0x8a7a5e;
      return fbm(x * 0.05, z * 0.05) > 0.5 ? 0x4a5a32 : 0x56663a;
    } });
    this.add(this.terrain.mesh);
    this.add(farRing({ inner: 190, outer: 1400, height: (x, z, r) => ridged(x * 0.004, z * 0.004) * 260 * Math.min(1, (r - 190) / 250) + 80, color: (x, z, y) => y > 250 ? 0xe8ecf0 : 0x5a6268 }));
    this.water = new Water({ w: 70, d: 420, x: 0, z: 0, y: WATER, deep: 0x4a5a58, shallow: 0x8a9a90, sky: 0xc0c8c8, foam: 0xf4f4f0, foamAmt: 0.6, flow: [0, 3.2], amp: 0.35, opacity: 0.95, freq: 1.8 });
    this.add(this.water.mesh);
    // 植被
    const trees = [], rocks = [];
    for (let i = 0; i < 700; i++) {
      const x = -190 + R() * 380, z = -210 + R() * 420, y = h(x, z);
      if (Math.abs(x) < 118 && Math.abs(z) < 60 && Math.abs(x) > 44) continue;
      if (y < WATER + 2) { if (R() < 0.3) rocks.push({ x, y, z, s: 1 + R() * 2.5, ry: R() * 6 }); continue; }
      trees.push({ x, y: y - 0.3, z, s: 0.8 + R() * 0.8, ry: R() * 6 });
    }
    this.add(instanced(VEG.pine(41), vegMat(), trees));
    this.add(instanced(VEG.rock(42, 0x7a766c), vegMat(), rocks));

    this._bridge(R);
    this._banks(R);

    // 玩家（桥上坐标系）
    this.me = new Soldier({ kind: 'red', seed: 7, uniform: 0x5f6b6c, douli: false, rifle: false });
    // 背大刀
    const blade = new THREE.Group(); blade.add(mesh(new THREE.BoxGeometry(0.06, 0.7, 0.012), M(0xb0b4b8, { metalness: 0.8, roughness: 0.3 }), 0, 0.2, 0)); blade.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.25, 6), M(0x3a2010), 0, -0.25, 0));
    blade.add(mesh(new THREE.BoxGeometry(0.12, 0.3, 0.01), M(0xc01818), 0, -0.45, 0));
    blade.position.set(-0.1, 0.32, -0.2); blade.rotation.z = 0.5; this.me.torso.add(blade);
    this.bridge.add(this.me.root);
    this.player = { pos: new THREE.Vector3(), hp: 100, stamina: 100, maxStamina: 100, lastHurt: 99, moving: false, yaw: Math.PI / 2 };
    this.player.hurt = (d, c) => this.hurtMe(d, c);
    this.me.local = new THREE.Vector3(-HALF + 4, 0, 0);
    this.lane = 2; this.laneZ = 0; this.hug = false; this.speed = 0;
    // 其他突击队员
    this.mates = [];
    [0, 1, 3, 4, 2].forEach((ln, i) => {
      const s = new Soldier({ kind: 'red', seed: 400 + i, douli: false, rifle: false });
      this.bridge.add(s.root);
      this.mates.push({ s, x: -HALF + 2 - i * 3.5, lane: ln, sp: 1.0 + R() * 0.35, pause: 0, hug: false });
    });
    // 铺板的后续部队（包括一班）
    this.layers = [];
    for (let i = 0; i < 4; i++) { const s = new Soldier({ kind: 'red', seed: 450 + i, douli: true }); this.bridge.add(s.root); this.layers.push({ s, off: i }); }
    this.boardsLaid = -HALF + 12;

    // 敌军火力
    this.mg = { state: 'idle', t: 3, lanes: [], idx: 0, aimLane: -1, suppress: 0 };
    this.coverCd = 0;
    this.fireOn = false; this.fireT = 0;
    this.sway = 0; this.gust = 0; this.gustT = 6;
    this.cpX = -HALF + 4;
    this.phase = 0;
    this.checkpoint(true);
    // 相机初始
    camera.position.set(-HALF - 6, 4, 0);
  }
  _bridge(R) {
    const b = this.bridge = new THREE.Group(); this.add(b);
    // 铁链：实例化链环
    const linkG = new THREE.TorusGeometry(0.085, 0.024, 4, 7); linkG.scale(1.7, 1, 1);
    const pts = [];
    const zs = [-1.2, -0.9, -0.6, -0.3, 0, 0.3, 0.6, 0.9, 1.2];
    for (const z of zs) pts.push({ z, dy: 0 });
    for (const z of [-1.5, 1.5]) { pts.push({ z, dy: 0.95 }); pts.push({ z, dy: 1.35 }); }
    const step = 0.3, per = Math.ceil(HALF * 2 / step) + 1;
    const im = new THREE.InstancedMesh(linkG, M(0x2a2826, { metalness: 0.75, roughness: 0.45 }), pts.length * per);
    const o = new THREE.Object3D(); let k = 0;
    for (const c of pts) for (let i = 0; i < per; i++) {
      const x = -HALF + i * step, y = chainY(x) + c.dy + (c.dy ? 0.2 * (1 - (x / HALF) ** 2) : 0);
      const slope = Math.atan(2 * SAG * x / (HALF * HALF));
      o.position.set(x, y, c.z); o.rotation.set(i % 2 ? Math.PI / 2 : 0, 0, slope); o.updateMatrix(); im.setMatrixAt(k++, o.matrix);
    }
    im.castShadow = true; im.receiveShadow = true; b.add(im);
    // 扶手链的吊索
    for (let x = -HALF + 5; x < HALF; x += 5) for (const z of [-1.5, 1.5]) b.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.4, 4), M(0x2a2826, { metalness: 0.7 }), x, chainY(x) + 0.7, z));
    // 桥板：西端已铺，东端着火
    this.planks = [];
    const pm = M(0xffffff, { map: TEX.wood });
    for (let x = -HALF + 0.4; x < HALF; x += 0.42) {
      const p = mesh(new THREE.BoxGeometry(0.36, 0.06, 2.6), pm, x, chainY(x) + 0.12, (R() - 0.5) * 0.1);
      p.rotation.y = (R() - 0.5) * 0.05; p.visible = x < -HALF + 12 || x > HALF - 13; b.add(p); this.planks.push(p);
      if (x > HALF - 13) p.material = M(0x3a2a1e, { map: TEX.wood });
    }
    // 东端火焰
    this.flames = [];
    for (let x = HALF - 12; x < HALF - 0.5; x += 1.3) {
      const f = FX.addFire(new THREE.Vector3(x, chainY(x) + 0.3, (R() - 0.5) * 1.6), 1.1);
      f.on = false; f.lx = x; this.flames.push(f);
    }
    this.fireLight = new THREE.PointLight(0xff6a20, 0, 30, 1.5); this.fireLight.position.set(HALF - 6, 1.5, 0); this.fireLight.userData.base = 0; this.add(this.fireLight);
  }
  _banks(R) {
    const h = this.h;
    // 桥台
    for (const sx of [-1, 1]) {
      const x0 = sx * (HALF + 3);
      const pier = mesh(new THREE.BoxGeometry(6, 8, 7), M(0xffffff, { map: TEX.stone }), x0, -4.5, 0); this.add(pier);
      // 铁桩
      for (const z of [-1.2, 0, 1.2]) this.add(mesh(new THREE.CylinderGeometry(0.25, 0.3, 1.2, 8), M(0x2a2826, { metalness: 0.7 }), sx * (HALF + 1), -0.1, z));
    }
    // 西桥亭
    const pav = new THREE.Group(); pav.position.set(-HALF - 4, -0.5, 0); this.add(pav);
    for (const [x, z] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) pav.add(mesh(new THREE.CylinderGeometry(0.2, 0.22, 4, 8), M(0x7a2a1a), x, 2, z));
    const roof = curvedRoof(5, 2.6, 1.8, 0.8, M(0xffffff, { map: TEX.tile, roughness: 0.8 }), 0.4); roof.position.set(0, 4, 0); pav.add(roof);
    // 东桥楼：两层城楼，机枪窗口
    const tw = this.tower = new THREE.Group(); tw.position.set(HALF + 7, -0.5, 0); this.add(tw);
    tw.add(mesh(new THREE.BoxGeometry(8, 6, 12), M(0xffffff, { map: TEX.stone }), 0, 3, 0));
    tw.add(mesh(new THREE.BoxGeometry(8.2, 3, 3.4), M(0x2a2420), -0.2, 1.5, 0)); // 门洞
    const up = house({ w: 11, d: 7, h: 3.2, rise: 2, lit: false }); up.position.set(0.5, 6, 0); up.rotation.y = Math.PI / 2; tw.add(up);
    this.mgPos = new THREE.Vector3(HALF + 3.2, 7.2, 0);
    this.mgFlash = mesh(new THREE.SphereGeometry(0.35, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd080 }), 0, 0, 0, false);
    this.mgFlash.position.copy(this.mgPos); this.mgFlash.visible = false; this.add(this.mgFlash);
    this.solidDummy = true;
    // 东岸城墙
    for (let z = -70; z <= 70; z += 4) {
      if (Math.abs(z) < 7) continue;
      this.add(mesh(new THREE.BoxGeometry(3, 5, 4.05), M(0xffffff, { map: TEX.stone }), HALF + 2, 1.8, z));
      if ((z / 4) % 2 === 0) this.add(mesh(new THREE.BoxGeometry(1, 1, 1.6), M(0xffffff, { map: TEX.stone }), HALF + 1.2, 4.8, z));
    }
    // 东岸县城
    for (let i = 0; i < 16; i++) {
      const x = HALF + 14 + R() * 50, z = (R() - 0.5) * 120;
      if (Math.abs(z) < 8 && x < HALF + 25) continue;
      const hs = house({ w: 6 + R() * 3, d: 5, h: 3 + R(), lit: false }); hs.position.set(x, h(x, z) - 0.2, z); hs.rotation.y = Math.floor(R() * 4) * Math.PI / 2; this.add(hs);
    }
    // 城墙上的守敌
    this.enemies = [];
    for (let i = 0; i < 7; i++) {
      const z = (i - 3) * 9 + (R() - 0.5) * 3; if (Math.abs(z) < 7) continue;
      const s = new Soldier({ kind: 'enemy', seed: 600 + i, rifleMode: 'hands' });
      s.root.position.set(HALF + 1.5, 4.3, z); s.root.rotation.y = -Math.PI / 2; this.add(s.root); this.enemies.push(s);
    }
    // 西岸掩护的红军
    this.covers = [];
    for (let i = 0; i < 12; i++) {
      const z = (R() - 0.5) * 60; if (Math.abs(z) < 4) continue;
      const x = -HALF - 3 - R() * 12;
      const s = new Soldier({ kind: 'red', seed: 500 + i, rifleMode: 'hands' });
      s.root.position.set(x, h(x, z), z); s.root.rotation.y = Math.PI / 2; this.add(s.root);
      this.covers.push({ s, mode: i % 3 === 0 ? 'prone' : 'aim' });
    }
    const zhao = S.member('zhao');
    this.zhaoAlive = zhao?.alive;
    const f1 = flagPole(5); f1.position.set(-HALF - 8, h(-HALF - 8, 5), 5); this.add(f1); this.flag = f1;
  }
  laneWorld(x, z) { return new THREE.Vector3(x, chainY(x), z); }
  start() {
    Music.play('tense');
    Audio.setAmb('river', 0.55); Audio.setAmb('wind', 0.15);
    UI.banner('第三章', '飞夺泸定桥', '一九三五年五月二十九日 · 四川泸定');
    this.objective('攀着铁索冲过泸定桥', new THREE.Vector3(HALF + 2, 0, 0), '东桥头');
    UI.special('<span class="k">W</span> 向前爬　<span class="k">A</span><span class="k">D</span> 换一根铁索<br><span class="k">Shift</span> 快爬（晃得厉害）　<span class="k">Q</span> 按住 抱紧铁索<br><span class="k">F</span> 呼叫机枪掩护');
    UI.hint('看清<b style="color:#ff8a60">机枪扫射的方向</b>——火力扫到你那根铁索之前，换道或者抱紧！');
    this.after(10, () => UI.hint(''));
    this.after(1, () => UI.say('二连连长 廖大珠', '突击队——跟我上！', 2.5));
    this.after(4, () => UI.say('赵铁牛', '石根！往前爬，别往下看！要掩护就喊我！', 3.5));
  }
  hurtMe(d, cause) {
    const p = this.player; if (this.done || this.failed) return;
    p.hp -= d; p.lastHurt = 0; this.onHurt(d);
    if (p.hp <= 0) { p.hp = 0; this.fail(cause || '倒在了铁索上'); }
  }
  checkpoint(silent) { this.cp = { x: this.me.local.x, hp: Math.max(this.player.hp, 70), lane: this.lane }; if (!silent) UI.toast('— 已记录进度 —'); }
  restoreCheckpoint() {
    this.me.local.set(this.cp.x, 0, LANES[this.cp.lane]); this.lane = this.cp.lane; this.laneZ = LANES[this.lane];
    this.player.hp = this.cp.hp; this.player.stamina = 100; this.mg.state = 'idle'; this.mg.t = 3; this.hug = false;
    this.me.override = null;
  }
  onRespawn() { this.me.override = null; }
  failText() { return '二十二勇士没有一个掉下去。<br>看准机枪扫射的节奏——扫过来之前抱紧铁索，或者换到它刚扫过的那一根。'; }
  meters() { const p = this.player; return [{ id: 'hp', label: '生命', value: p.hp, color: '#c23a2a', warn: p.hp < 30 }, { id: 'st', label: '体力', value: p.stamina, color: '#d8a94a' }, { id: 'cov', label: '机枪掩护', value: this.zhaoAlive === false ? 0 : 100 - this.coverCd / 16 * 100, color: '#8fb36a', text: this.coverCd > 0 ? Math.ceil(this.coverCd) + '秒' : (this.mg.suppress > 0 ? '压制中' : '就绪 [F]') }]; }
  tick(dt) {
    const t = this.t, P = this.player, me = this.me;
    const x = me.local.x;
    // 风
    this.gustT -= dt;
    if (this.gustT <= 0) { this.gust = 0.6 + Math.random() * 0.6; this.gustT = 7 + Math.random() * 6; UI.toast('一阵大风，铁索晃起来了！', true); Audio.setAmb('wind', 0.4); }
    this.gust = Math.max(0, this.gust - dt * 0.18); if (this.gust < 0.2) Audio.setAmb('wind', 0.15);
    const swayAmt = (0.25 + this.gust) * (1 - (x / HALF) ** 2 * 0.8);
    this.sway = Math.sin(t * 1.3) * swayAmt * 0.04 + Math.sin(t * 2.9) * swayAmt * 0.012;
    this.bridge.rotation.x = this.sway;
    // 输入
    const inCtl = input.enabled && !this.done && !this.failed;
    this.hug = inCtl && input.down('q');
    let fwd = 0; if (inCtl && !this.hug) { if (input.down('w')) fwd += 1; if (input.down('s')) fwd -= 0.6; }
    if (inCtl && !this.hug) { if (input.hit('a')) this.lane = Math.max(0, this.lane - 1); if (input.hit('d')) this.lane = Math.min(4, this.lane + 1); }
    // 注意：镜头朝 +x 看时，屏幕左边是 -z
    this.laneZ = damp(this.laneZ, LANES[this.lane], 10, dt);
    const scramble = inCtl && input.down('shift') && P.stamina > 5 && fwd > 0;
    const onPlank = x < this.boardsLaid;
    const burning = this.fireOn && x > HALF - 12.5;
    let sp = fwd * (onPlank ? 3.2 : scramble ? 2.5 : 1.35);
    if (scramble) P.stamina = Math.max(0, P.stamina - 22 * dt); else P.stamina = Math.min(100, P.stamina + 12 * dt);
    this.speed = damp(this.speed, sp, 8, dt);
    // 大风中快爬会滑
    if (scramble && this.gust > 0.7 && Math.random() < dt * 1.2) { this.hurtMe(12, '从铁索上滑落'); UI.say('', '<span style="color:#ff9a7a">脚下一滑——抓紧！</span>', 1.4); this.slip = 0.9; Audio.sfx('chain'); }
    if (this.slip > 0) { this.slip -= dt; this.speed = 0; }
    me.local.x = clamp(me.local.x + this.speed * dt, -HALF + 1, HALF + 3);
    me.local.z = this.laneZ;
    me.local.y = me.local.x > HALF ? -0.5 : chainY(me.local.x) + 0.1;
    const moving = Math.abs(this.speed) > 0.1;
    let mode = onPlank || me.local.x > HALF - 0.5 ? (moving ? (scramble ? 'run' : 'walk') : 'crouch') : this.hug || this.slip > 0 ? 'prone' : 'crawl';
    if (burning && moving) mode = 'run';
    me.update(dt, Math.abs(this.speed) * (mode === 'crawl' ? 1.3 : 1), this.failed ? 'dead' : mode);
    me.root.position.copy(me.local); me.root.rotation.y = Math.PI / 2;
    if (mode === 'prone' || mode === 'crawl') me.root.position.y += 0.02;
    if (moving && Math.random() < dt * 3 && !onPlank) Audio.sfx('chain');
    P.pos.copy(me.local).applyMatrix4(this.bridge.matrixWorld);
    P.moving = moving;
    // 铺板：后续部队跟在后面
    this.boardsLaid = Math.max(this.boardsLaid, Math.min(me.local.x - 14, HALF - 13));
    this.planks.forEach(p => { if (!p.visible && p.position.x < this.boardsLaid) p.visible = true; });
    this.layers.forEach((l, i) => { const lx = Math.min(this.boardsLaid - 1 - i * 1.4, me.local.x - 6); l.s.root.position.set(lx, chainY(lx) + 0.12, (i % 2 ? 0.6 : -0.6)); l.s.root.rotation.y = Math.PI / 2; l.s.update(dt, 0.5, i === 0 ? 'help' : 'walk'); });
    // 其他突击队员
    for (const m of this.mates) {
      if (m.pause > 0) { m.pause -= dt; m.hug = true; }
      else { m.hug = this.mg.state === 'fire' && Math.abs(this.mg.aimLane - m.lane) <= 1 && Math.random() < 0.9; if (Math.random() < dt * 0.2) m.pause = 1 + Math.random() * 2; }
      const target = Math.min(HALF - 13, me.local.x + 6);
      if (!m.hug && m.x < target) m.x += m.sp * dt * (m.x < this.boardsLaid ? 2 : 1);
      m.s.root.position.set(m.x, chainY(m.x) + 0.12, LANES[m.lane]); m.s.root.rotation.y = Math.PI / 2;
      m.s.update(dt, m.hug ? 0 : m.sp, m.x < this.boardsLaid ? 'walk' : m.hug ? 'prone' : 'crawl');
    }
    // 机枪
    this.updateMG(dt);
    // 火
    if (!this.fireOn && me.local.x > HALF - 22) {
      this.fireOn = true; this.flames.forEach(f => f.on = true); Audio.sfx('fire'); Audio.setAmb('fire', 0.4);
      UI.say('二连连长 廖大珠', '敌人烧桥了！冲过去——冲过去就是胜利！', 3);
      this.objective('冲过火海！火势小的时候冲', new THREE.Vector3(HALF + 2, 0, 0), '东桥头');
    }
    if (this.fireOn) {
      this.fireT += dt;
      this.fireLevel = 0.5 + 0.5 * Math.sin(this.fireT * 1.6) ** 3; // 忽大忽小
      const lv = this.fireLevel;
      this.flames.forEach(f => f.s = 0.6 + lv * 1.8);
      this.fireLight.intensity = 60 + lv * 220;
      if (burning && me.local.x < HALF) this.hurtMe((lv > 0.6 ? 34 : 6) * dt, '葬身火海');
    }
    // 检查点
    for (const cx of [-15, 20]) if (me.local.x > cx && this.cpX < cx) { this.cpX = cx; this.checkpoint(); }
    if (me.local.x > HALF + 2 && !this.done) this.finish();
    // 西岸掩护者动画
    for (const c of this.covers) c.s.update(dt, 0, c.mode);
    for (const e of this.enemies) e.update(dt, 0, 'aim');
    this.flag.userData.update(t);
    // 远处射击
    if (Math.random() < dt * 2.5) { const e = this.enemies[Math.floor(Math.random() * this.enemies.length)]; const from = e.root.position.clone().add(new THREE.Vector3(-0.5, 1.4, 0)); const to = P.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 6, (Math.random() - 0.3) * 3, (Math.random() - 0.5) * 4)); FX.tracer(from, to, 200); FX.muzzle(from, to.clone().sub(from).normalize()); Audio.sfx('rifle', from.distanceTo(P.pos)); if (!this.hug && Math.random() < 0.08 && !this.done) this.hurtMe(6, '中弹'); }
    if (Math.random() < dt * 2) { const c = this.covers[Math.floor(Math.random() * this.covers.length)]; const from = c.s.root.position.clone().add(new THREE.Vector3(0.6, 1.3, 0)); const to = new THREE.Vector3(HALF + 2, 3 + Math.random() * 4, (Math.random() - 0.5) * 40); FX.tracer(from, to, 220); Audio.sfx('rifle', from.distanceTo(P.pos)); }
    // 相机：身后上方，沿桥看过去
    const base = me.root.getWorldPosition(new THREE.Vector3());
    const look = base.clone().add(new THREE.Vector3(8, 0.5, this.laneZ * 0.3));
    const want = base.clone().add(new THREE.Vector3(-5.2, 2.4 + (this.hug ? -0.5 : 0), this.laneZ * 0.35 + Math.sin(t * 0.8) * 0.2));
    this.camYaw = (this.camYaw || 0) - input.mdx * 0.002; this.camYaw = clamp(this.camYaw * Math.exp(-dt * 0.8), -0.7, 0.7);
    want.sub(base).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.camYaw).add(base);
    camera.position.lerp(want, 1 - Math.exp(-8 * dt));
    if (this.shakeT > 0) { this.shakeT -= dt; camera.position.x += (Math.random() - 0.5) * 0.15; camera.position.y += (Math.random() - 0.5) * 0.15; }
    camera.lookAt(look);
    camera.rotateZ(this.sway * 0.6);
    followShadow(base);
    UI.objSub(this.hug ? '抱紧铁索……' : this.fireOn ? `火势：${this.fireLevel > 0.6 ? '【猛烈】' : '【减弱——快冲！】'}` : `离东桥头 ${Math.max(0, Math.round(HALF - me.local.x))} 米`);
  }
  updateMG(dt) {
    const m = this.mg, P = this.player, me = this.me;
    if (this.done) { this.mgFlash.visible = false; return; }
    if (m.suppress > 0) { m.suppress -= dt; m.state = 'idle'; m.t = Math.max(m.t, 1.2); this.mgFlash.visible = false; }
    this.coverCd = Math.max(0, this.coverCd - dt);
    if (input.hit('f') && this.coverCd <= 0 && this.zhaoAlive !== false && !this.failed) {
      this.coverCd = 16; m.suppress = 5.5; Audio.sfx('mg', 60);
      UI.say('赵铁牛', '看我的——压住它！', 1.8);
      for (let i = 0; i < 14; i++) setTimeout(() => { const from = new THREE.Vector3(-HALF - 6, 1, 3); const to = this.mgPos.clone().add(new THREE.Vector3(0, (Math.random() - 0.5) * 1.5, (Math.random() - 0.5) * 3)); FX.tracer(from, to, 260); FX.dust(to, 1.5, 0x8a8070); }, i * 90);
      Audio.sfx('mg', 60); setTimeout(() => Audio.sfx('mg', 60), 400); setTimeout(() => Audio.sfx('mg', 60), 800);
    }
    m.t -= dt;
    if (m.state === 'idle' && m.t <= 0 && m.suppress <= 0) {
      // 选择扫射方向：从一侧扫到另一侧
      const dir = Math.random() < 0.5 ? 1 : -1;
      m.lanes = dir > 0 ? [0, 1, 2, 3, 4] : [4, 3, 2, 1, 0];
      if (Math.random() < 0.35) m.lanes = [this.lane, this.lane, this.lane].concat(dir > 0 ? [Math.min(4, this.lane + 1)] : [Math.max(0, this.lane - 1)]);
      m.state = 'aim'; m.t = 1.0; m.idx = 0; m.aimLane = m.lanes[0];
      Audio.sfx('grenade');
    } else if (m.state === 'aim') {
      this.mgFlash.visible = Math.sin(this.t * 30) > 0; this.mgFlash.material.color.set(0xff4020);
      if (m.t <= 0) { m.state = 'fire'; m.t = 0.42; m.idx = 0; m.aimLane = m.lanes[0]; }
    } else if (m.state === 'fire') {
      this.mgFlash.visible = Math.random() < 0.6; this.mgFlash.material.color.set(0xffd080);
      m.aimLane = m.lanes[m.idx];
      // 弹着点：沿该铁索、玩家附近
      if (Math.random() < dt * 30) {
        const bx = me.local.x + (Math.random() - 0.4) * 7, lz = LANES[m.aimLane];
        const to = new THREE.Vector3(bx, chainY(bx) + 0.2, lz).applyMatrix4(this.bridge.matrixWorld);
        FX.tracer(this.mgPos, to, 260);
        FX.add.emit({ pos: to, count: 3, spread: 0.1, vel: { x: 0, y: 2, z: 0 }, velSpread: 3, life: 0.25, size: 0.1, color: 0xffe0a0, colorEnd: 0xff6000, gravity: 8 });
      }
      if (Math.random() < dt * 8) Audio.sfx('mg', 40);
      const hitMe = Math.abs(LANES[m.aimLane] - this.laneZ) < 0.3 && me.local.x < HALF - 0.5 && me.local.x > -HALF + 12;
      if (hitMe && !this.hug) { this.hurtMe(55 * dt, '被机枪击中'); this.shakeT = 0.1; }
      else if (hitMe && this.hug) { this.hurtMe(4 * dt, '被机枪击中'); }
      if (m.t <= 0) { m.idx++; m.t = 0.42; if (m.idx >= m.lanes.length) { m.state = 'idle'; m.t = 2.2 + Math.random() * 2.5; m.aimLane = -1; this.mgFlash.visible = false; } }
    }
    // 瞄准指示：被瞄准的铁索上闪红光
    if (!this.aimMarks) {
      this.aimMarks = LANES.map(z => { const mm = mesh(new THREE.BoxGeometry(14, 0.04, 0.12), new THREE.MeshBasicMaterial({ color: 0xff3018, transparent: true, opacity: 0, depthWrite: false }), 0, 0, z, false); this.bridge.add(mm); return mm; });
    }
    this.aimMarks.forEach((mm, i) => {
      const on = (m.state === 'aim' && m.lanes.slice(0, 1).includes(i)) || (m.state === 'fire' && m.aimLane === i) || (m.state === 'fire' && m.lanes[m.idx + 1] === i);
      mm.material.opacity = on ? (m.state === 'fire' && m.aimLane === i ? 0.42 : 0.12 + 0.14 * Math.sin(this.t * 25)) : 0;
      mm.position.x = me.local.x + 2; mm.position.y = chainY(me.local.x + 2) + 0.18;
    });
  }
  async finish() {
    this.done = true; this.objective('');
    this.flames.forEach(f => f.on = false);
    Audio.sfx('bugle');
    await UI.say('石根', '冲过来了——！', 2);
    await UI.say('二连连长 廖大珠', '占领桥头！后续部队跟上！', 2.5);
    this.done = false; this.complete();
  }
  dispose() { super.dispose(); }
}
