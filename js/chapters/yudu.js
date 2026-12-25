// 序章 · 于都河（1934年10月17日 夜）
import { THREE, setEnv, fbm, rng } from '../core.js';
import { Level } from '../level.js';
import { Terrain, Water, farRing, mountain, GrassRing, mistBank, Motes } from '../world.js';
import { Forest, rocks, scatter, tuftGeo, house, lantern, boat, flagPole, crate, sack, well, firepit, torch, haystack, fence, millstone, handcart, Kit, kitMat } from '../models.js';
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
      sky: { top: 0x0a1530, horizon: 0x2c4468, bottom: 0x0c1420, sunColor: 0xc8d8f8, sunSize: 2.6, glow: 0.42, stars: 1, clouds: 0.34, cloudColor: 0x5a6c90, cloudDark: 0x141e34, moon: true },
      sunDir: [0.70, 0.46, -0.62], sunLight: 0x9db8ee, sunI: 1.5, hemiSky: 0x6a88c8, hemiGround: 0x2a2018, hemiI: 0.75, env: 1.9,
      fog: { color: 0x18263e, density: 0.0052, falloff: 0.035, base: 0, sun: 0.35, sunColor: 0x8098c8 }, exposure: 1.55, rays: 0.25, smoke: 0x5a6070,
      grade: { sat: 1.05, contrast: 1.12, vignette: 0.38, tint: 0xf2f4ff, shadow: 0x02040a }, bloom: { strength: 0.42, threshold: 0.9, radius: 0.75 }, shadow: 42,
    });
    const R = rng(21), rx0 = (RIVER_X0 + RIVER_X1) / 2, hw = (RIVER_X1 - RIVER_X0) / 2;
    const h = this.h = (x, z) => {
      let y = fbm(x * 0.015, z * 0.015) * 7 - 2;
      const village = Math.exp(-(x * x + z * z) / 1600);
      y = y * (1 - village) + 0.2 * village;
      const d = Math.abs(x - rx0 - Math.sin(z * 0.01) * 4);
      if (d < hw + 10) { const k = Math.min(1, Math.max(0, (hw + 10 - d) / 10)), e = k * k * (3 - 2 * k); y = y * (1 - e) + (-3.2 + Math.max(0, d - hw * 0.3) * 0.05) * e; }
      const far = Math.max(0, Math.hypot(x - 40, z) - 110); y += Math.pow(far, 1.5) * 0.010 + mountain(x, z, 0.012, 4) * far * 0.10;
      if (x > RIVER_X1 + 6) { const rd = Math.exp(-((z - (x - RIVER_X1) * 0.12) ** 2) / 8); y = y * (1 - rd * 0.6); }
      return y + (fbm(x * 0.6, z * 0.6, 2) - 0.5) * 0.10;
    };
    const roadAt = (x, z) => { // 村路与渡口路
      let m = 0; const seg = (ax, az, bx, bz, w) => { const vx = bx - ax, vz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz))); m = Math.max(m, 1 - Math.hypot(x - ax - vx * t, z - az - vz * t) / w); };
      seg(-40, 4, 0, 0, 3.4); seg(0, 0, 18, 4.2, 3.4); seg(18, 4.2, 32, 4.4, 3.4); seg(32, 4.4, RIVER_X0 - 2, 0, 3.6); seg(30, -40, 34, -10, 3); seg(34, -10, RIVER_X0 - 4, 0, 3); seg(0, 0, 0, 24, 3); seg(-2, -20, 0, 0, 3); if (x > RIVER_X1) seg(RIVER_X1, 0, RIVER_X1 + 80, 9.6, 3.6); return Math.max(0, m); };
    const paddy = (x, z) => x < -26 && z > 12 && x > -96 && z < 90;
    this.terrain = new Terrain({ size: 440, seg: 420, cx: 30, cz: 0, height: h, waterY: WATER_Y, layers: ['grass', 'dirt', 'dry', 'gravel'], surf: (x, z, y, s) => {
      if (y < WATER_Y + 0.35) return [0, 0.5, 0, 1, 0.8, 0.78, 0.74];
      const n = fbm(x * 0.09, z * 0.09), rd = roadAt(x, z), vil = Math.max(0, 1 - Math.hypot(x, z) / 30);
      if (paddy(x, z)) { const row = Math.abs(((x * 0.4) % 1 + 1) % 1 - 0.5) < 0.12; return [0.05, row ? 0.9 : 0.35, 1, 0]; }
      const dirt = Math.min(1.6, rd * 3 + vil * 1.6 * (0.4 + n) + (s > 0.12 ? (Math.hypot(x, z) < 60 ? 1 : 0.25) : 0) + (n > 0.62 ? 0.7 : 0)); return [Math.max(0.02, 1.1 - dirt), dirt, 0.25 * n, rd > 0.35 ? 0.35 : 0];
    } });
    this.add(this.terrain.mesh);
    this.add(farRing({ inner: 205, outer: 1700, cx: 30, height: (x, z, r) => mountain(x, z, 0.0026) * 210 * Math.min(1, (r - 190) / 420) - 4, surf: (x, z, y, s) => s > 0.4 ? [0.3, 0, 1, 0] : [1, 0.15, 0.1, 0, 0.8, 0.9, 0.85], forest: 0.85 }));
    this.water = new Water({ w: 64, d: 440, x: 62, z: 0, y: WATER_Y, terrain: this.terrain, deep: 0x050c12, shallow: 0x16242a, foam: 0x7a8aa0, foamAmt: 0.10, flow: [0, 0.55], amp: 0.025, clarity: 0.9, rough: 0.8, reflect: true, sunK: 0.32, scale: 1 }); this.water.uniforms.uLight.value = 0.5;
    this.waterY = WATER_Y;
    this.add(this.water.mesh);
    this.bounds = [-110, -150, 170, 150];

    // 村庄
    const houses = [[-16, -12, 0], [-16, 12, 2], [14, -14, 0], [-2, -22, 0], [12, 15, 2], [-30, 0, 1], [-30, -20, 1], [26, -2, 3], [-6, 26, 2], [28, 22, 3]], slog = { 0: '打土豪分田地', 2: '扩大红军保卫苏区', 4: '工农红军万岁', 7: '一切为着战争' };
    const foot = [];
    houses.forEach(([x, z, r], i) => {
      const w = 7.4 + R() * 1.8, d = 5 + R() * 1.0, hh = 3.1 + R() * 0.5, y = this.h(x, z);
      const hs = house({ w, d, h: hh, lit: i % 3 !== 1, couplet: i % 2 === 0, gable: i % 3 === 0 ? 'horse' : 'plain', mud: i === 5 || i === 8, seed: 30 + i, slogan: slog[i], sloganSide: slog[i] ? (i % 4 ? 1 : -1) : 0, open: i === 2 ? 1.2 : 0, thatch: i === 5 });
      hs.position.set(x, y - 0.05, z); hs.rotation.y = r * Math.PI / 2; this.add(hs);
      const [aw, ad] = r % 2 ? [d, w] : [w, d];
      this.solidBox(x - aw / 2 - 0.2, z - ad / 2 - 0.2, x + aw / 2 + 0.2, z + ad / 2 + 0.2);
      for (let q = 0; q < 14; q++) foot.push({ x: x + (R() - 0.5) * aw * 1.25, z: z + (R() - 0.5) * ad * 1.35, s: 1.2 });
      if (i % 2 === 0) for (const sx of [-1.55, 1.55]) {
        const l = lantern(), off = new THREE.Vector3(sx, hh - 0.62, d / 2 + 0.62).applyAxisAngle(new THREE.Vector3(0, 1, 0), r * Math.PI / 2);
        l.position.set(x + off.x, y + off.y, z + off.z); this.add(l); this.updaters.push((dt, t) => { l.rotation.z = Math.sin(t * 1.3 + i + sx) * 0.07; });
      }
    });
    // 暖光（数量固定）
    const lights = [[0, 1.4, 0, 46], [-13, 2.2, -8.2, 14], [44, 2.4, 0, 30], [83, 2.4, 3, 26], [14, 2.3, -10.4, 14], [12, 2.3, 11.4, 12]];
    this.fireLights = lights.map(([x, y, z, I], i) => { const l = new THREE.PointLight(i === 0 || i === 2 || i === 3 ? 0xff8030 : 0xff7a3a, I, 34, 1.7); l.position.set(x, this.h(x, z) + y, z); l.userData.base = I; this.add(l); return l; });
    this.fireLights[0].castShadow = true; this.fireLights[0].shadow.mapSize.set(1024, 1024); this.fireLights[0].shadow.bias = -0.004; this.fireLights[0].shadow.normalBias = 0.05; this.fireLights[0].shadow.camera.far = 30;
    // 村中篝火
    FX.addFire(new THREE.Vector3(0, this.h(0, 0) + 0.12, 0), 1.0, this.fireLights[0]);
    const put = (o, x, z, ry = 0, r = 0, dy = 0) => { o.position.set(x, this.h(x, z) + dy, z); o.rotation.y = ry; this.add(o); if (r) this.solidCircle(x, z, r); foot.push({ x, z, s: Math.max(0.5, r) }); return o; };
    put(firepit(), 0, 0, 0, 0.9);
    put(well(), -8, 4, 0.5, 1.1); put(millstone(), -23, 7, 0.4, 1.3); put(handcart(), 7.5, 8, 2.3, 1.0); put(haystack(1), -24, 20, 0, 1.4); put(haystack(2), -27.5, 23, 0, 1.4); put(haystack(3), 20, 28, 1, 1.4);
    for (const [x, z, n] of [[3.6, -4.2, 0], [4.4, -4.6, 1], [3.9, -5.1, 2], [36, 5.4, 0], [36.9, 5.9, 1], [36.2, 6.6, 2], [37.6, 4.9, 0], [9.6, -8.9, 1]]) put(n === 2 ? sack(1) : crate(0.75 + n * 0.1, 0.5 + n * 0.06, 0.55), x, z, R() * 3, 0.5);
    for (const [x, z, ry, L] of [[-10, 17, 0.1, 5], [18, -8.5, 1.5, 4], [-22, -4.5, 1.6, 5], [6.5, 23, 0.3, 6]]) put(fence(L, Math.round(x + 40)), x, z, ry);
    // 老樟树
    const big = new Forest('broad', [{ x: 22, y: this.h(22, 8) - 0.3, z: 8, s: 1.25, ry: 1 }], { seeds: [9], o: { big: true }, near: 90 }); this.add(big.group); this.solidCircle(22, 8, 0.9);
    // 植被
    const bamboo = [], trees = [], pines = [], bushes = [], rk = [];
    for (let i = 0; i < 820; i++) {
      const x = -100 + R() * 260, z = -140 + R() * 280, y = this.h(x, z);
      if (y < WATER_Y + 0.5 || Math.abs(x) < 36 && Math.abs(z) < 34 || (x > RIVER_X0 - 10 && x < RIVER_X1 + 8) || (x > RIVER_X1 && Math.abs(z - (x - RIVER_X1) * 0.12) < 7) || roadAt(x, z) > 0) continue;
      if (paddy(x, z)) { if (R() < 0.03) put(haystack(i % 3 + 1), x, z); continue; }
      const it = { x, y: y - 0.12, z, s: 0.75 + R() * 0.55, ry: R() * 6 }, k = R();
      if (k < 0.24) bamboo.push(it); else if (k < 0.48) trees.push(it); else if (k < 0.72) pines.push(it); else if (k < 0.93) bushes.push({ ...it, s: 0.9 + R() }); else rk.push({ ...it, s: 0.4 + R() * 0.9 });
    }
    for (const [x, z] of [[-24, -30], [-36, 16], [34, -20], [-22, 32], [36, 30], [-37, -8], [5, -31], [19, -24], [33, 12]]) bamboo.push({ x, y: this.h(x, z), z, s: 1, ry: R() * 6 });
    for (let i = 0; i < 26; i++) { const a = R() * 6.28, r = 24 + R() * 12, x = Math.cos(a) * r, z = Math.sin(a) * r; if (x < 36 && roadAt(x, z) < 0.01 && !houses.some(q => Math.hypot(q[0] - x, q[1] - z) < 6.5)) bushes.push({ x, y: this.h(x, z) - 0.05, z, s: 0.7 + R() * 0.7, ry: R() * 6 }); }
    this.terrain.ground([...bamboo, ...trees, ...pines], 2.2, 0.55); this.terrain.ground(foot, 1.5, 0.35); this.terrain.ground(bushes, 1, 0.4);
    for (const [k, a, o] of [['bamboo', bamboo], ['broad', trees], ['pine', pines], ['bush', bushes, { near: 24 }]]) this.add(new Forest(k, a, o).group);
    this.add(rocks(rk));
    // 河边芦苇与石头
    const reeds = [], rr = [];
    for (let i = 0; i < 900; i++) { const z = -140 + R() * 280, side = R() < 0.5, x = side ? RIVER_X0 + 2 - R() * 11 : RIVER_X1 - 3 + R() * 11, y = this.h(x, z); if (y > WATER_Y - 0.35 && y < WATER_Y + 0.7 && Math.abs(z) > 4.5) { if (R() < 0.75 && fbm(z * 0.08, x * 0.05) > 0.45) reeds.push({ x, y: y - 0.05, z, s: 0.8 + R() * 0.6, ry: R() * 6 }); else if (R() < 0.35) rr.push({ x, y: y - 0.1, z, s: 0.15 + R() * 0.4, ry: R() * 6 }); } }
    [1, 2].forEach(k => this.add(scatter(tuftGeo('reed', k), reeds.filter((_, i) => i % 2 === k - 1), { shadow: false }))); this.add(rocks(rr, { seed: 5 }));
    this.grass = new GrassRing(this.terrain, { mask: (x, z, y) => { const rd = roadAt(x, z), hs = houses.some(([a, b, r]) => Math.abs(x - a) < (r % 2 ? 3.4 : 4.6) && Math.abs(z - b) < (r % 2 ? 4.6 : 3.4)); if (y < WATER_Y + 0.4 || rd > 0.1 || hs || Math.hypot(x, z) < 7) return [0]; return paddy(x, z) ? [0.75, 0.5, 1] : [0.35 + fbm(x * 0.12, z * 0.12) * 0.9 - Math.max(0, 1 - Math.hypot(x, z) / 26) * 0.6, 0.8, 0.35]; }, height: 0.36 });
    this.add(this.grass.group); this.water.hide.push(this.grass.group);
    // 江面薄雾与火星
    const mist = []; for (let i = 0; i < 26; i++) mist.push({ x: RIVER_X0 - 4 + R() * 46, y: WATER_Y + 0.8 + R() * 1.2, z: (R() - 0.5) * 220, s: 0.7 + R() * 0.8 }); const mb = mistBank(mist, { color: 0x3c5072, opacity: 0.13, size: 16 }); this.add(mb); this.water.hide.push(mb);

    this._bridge();
    this._people(R);

    // 玩家与全班
    this.spawnPlayer(-3.2, 9.5, Math.PI * 0.86);
    this.spawnSquad();
    this.rig.yaw = -0.42; this.rig.pitch = 0.13;
    const spots = {
      zhou: { x: -4, z: -3, yaw: 0.8, mode: 'idle', line: ['老班长 周德胜', '石根，来了？东西收拾好没有？……这回路远，草鞋多带两双。跟紧我。'] },
      liu: { x: 9, z: -8, yaw: -1.2, mode: 'idle', line: ['刘满仓', '嘿！石根，来搭把手——这担子是公家的东西，一斤都不能少！'] },
      chen: { x: 18, z: 8, yaw: 1.8, mode: 'wave', line: ['陈水生', '石根哥！班长说了，到了地方就让我吹冲锋号！你听，我吹得响不响？'] },
      huang: { x: -11.4, z: -6.0, yaw: 2.6, mode: 'write', line: ['黄有才', '等一下，最后一个字……好了。石根，昨天教你的"路"字，还记得怎么写吗？'] },
      zhao: { x: -20, z: 5, yaw: 0.5, mode: 'sit', line: ['赵铁牛', '这挺机枪是咱班的宝贝，谁也别想碰。……走吧，我跟着你。'] },
      he: { x: 5.6, z: 20.4, yaw: 3.0, mode: 'idle', line: ['何春生', '娘，我跟石根一起，丢不了。打完仗就回来。'] },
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
      if (f.m.id === 'he') { const mom = this.npc({ kind: 'woman', x: 6.5, z: 21.2, yaw: -2.4, seed: 77, old: false, scale: 0.92, mode: 'idle' }); this.mom = mom; }
    }
    this.total = this.squad.list.length;
    // 老大娘送草鞋
    const granny = this.npc({ kind: 'woman', x: 3, z: 5, yaw: -2.2, seed: 91, old: true, scale: 0.86, scarfColor: 0x2a3042, mode: 'idle' });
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
  _bridge() {
    // 浮桥：木船 + 乡亲们拆下的门板
    const g = new THREE.Group(); this.add(g); const boats = [], R = rng(9);
    for (let x = RIVER_X0 - 0.5; x <= RIVER_X1 + 0.5; x += 3.2) { const b = boat(6.0, 1.7); b.position.set(x, WATER_Y + 0.02, 0); g.add(b); boats.push(b); }
    const k = new Kit(6), cols = [0x5a3e28, 0x4a3020, 0x6e5034, 0x7a2c1c, 0x3f2c1e, 0x5e4a38];
    for (const [a, b] of [[RIVER_X0 - 9, RIVER_X0 - 3.0], [RIVER_X1 + 9, RIVER_X1 + 3.0]]) { const n = 13; for (let i = 0; i < n; i++) { const x = a + (b - a) * (i + 0.5) / n, y = this.ramp(x) ?? DECK, y2 = this.ramp(x + 0.1) ?? DECK; k.box(Math.abs(b - a) / n - 0.02, 0.06, 2.5 + (R() - 0.5) * 0.2, { c: cols[Math.floor(R() * cols.length)], l: 'wood', j: 0.3 }, x, y - 0.03, (R() - 0.5) * 0.1, 0, 0, Math.atan2(y2 - y, 0.1)); if (i % 4 === 1) for (const z of [-0.9, 0.9]) k.cyl(0.05, 0.06, 1.6, { c: 0x5a4228, l: 'bark', seg: 7 }, x, y - 0.8, z); } }
    for (const z of [-0.95, 0, 0.95]) k.cyl(0.075, 0.08, RIVER_X1 - RIVER_X0 + 7, { c: 0x6a5236, l: 'bark', seg: 8 }, (RIVER_X0 + RIVER_X1) / 2, DECK - 0.13, z, 0, 0, Math.PI / 2);
    for (let x = RIVER_X0 - 3, i = 0; x <= RIVER_X1 + 3; x += 0.98, i++) { // 每块门板都不一样：门闩、门环、残留的门神
      const c = cols[Math.floor(R() * cols.length)], kind = R(); k.at(x, DECK - 0.025, (R() - 0.5) * 0.18, (R() - 0.5) * 0.02, (R() - 0.5) * 0.05, (R() - 0.5) * 0.03, () => {
        const n = kind < 0.4 ? 3 : 4; for (let q = 0; q < n; q++) k.box(0.93 / n - 0.008, 0.055, 2.45 + (R() - 0.5) * 0.12, { c, l: 'wood', j: 0.35 }, -0.465 + (q + 0.5) * 0.93 / n, 0, 0);
        if (kind < 0.5) for (const z of [-0.8, 0, 0.8]) k.box(0.9, 0.03, 0.09, { c: 0x3a281a, l: 'wood' }, 0, 0.038, z); if (kind > 0.45 && kind < 0.7) k.add(new THREE.TorusGeometry(0.055, 0.009, 6, 16).rotateX(Math.PI / 2), { c: 0x2c2b2a, l: 'metal', m: 0.7, r: 0.5 }, 0.3, 0.036, 0.1); if (kind > 0.8) k.box(0.5, 0.004, 0.75, { c: 0x8c2a1a, l: 'canvas', r: 1 }, 0, 0.032, 0.5, 0, 0.1, 0); }); }
    for (const z of [-1.32, 1.32]) { const pts = []; for (let x = RIVER_X0 - 0.5; x <= RIVER_X1 + 0.5; x += 3.2) { k.cyl(0.035, 0.045, 1.15, { c: 0x5a4228, l: 'bark', seg: 7 }, x, DECK + 0.45, z, 0, 0, (R() - 0.5) * 0.1); pts.push([x, DECK + 0.92, z], [x + 1.6, DECK + 0.76, z]); } pts.pop(); k.tube(pts, 0.016, { c: 0x9a8656, l: 'straw', ts1: pts.length * 4 }); }
    g.add(k.mesh());
    // 岸边停靠的小船
    for (const [x, z, ry] of [[RIVER_X0 + 1.5, 13, 0.3], [RIVER_X0 + 2.4, -17, -0.2], [RIVER_X1 - 2, 19, 0.15]]) { const b = boat(5, 1.4); b.position.set(x, WATER_Y + 0.02, z); b.rotation.y = ry; g.add(b); boats.push(b); }
    const torches = [[RIVER_X0 - 4, -3], [RIVER_X0 - 4, 3], [RIVER_X1 + 4, -3], [RIVER_X1 + 4, 3.5]];
    torches.forEach(([x, z], i) => { const y = this.h(x, z), t = torch(); t.position.set(x, y, z); t.rotation.z = (i % 2 ? 1 : -1) * 0.05; g.add(t); FX.addFire(new THREE.Vector3(x + (i % 2 ? -0.1 : 0.1), y + 2.28, z), 0.36, i === 0 ? this.fireLights[2] : i === 2 ? this.fireLights[3] : null); });
    this.updaters.push((dt, t) => { boats.forEach((b, i) => { b.position.y = WATER_Y + 0.02 + Math.sin(t * 1.2 + i * 0.7) * 0.03; b.rotation.x = Math.sin(t * 0.9 + i) * 0.015; b.rotation.z = Math.sin(t * 0.7 + i * 1.7) * 0.02; }); });
    const fl = flagPole(6.2, false, 1.3); fl.position.set(RIVER_X1 + 6, this.h(RIVER_X1 + 6, 5), 5); fl.rotation.y = 0.5; this.add(fl);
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
      if (i < 3) { const l = lantern(i === 1); l.scale.setScalar(0.62); l.position.set(0, -0.34, 0.02); n.s.handL.add(l); }
    });
  }
  /** 两岸的跳板坡道高度；不在坡道上返回 null */
  ramp(x) {
    for (const [a, b] of [[RIVER_X0 - 9, RIVER_X0 - 3.4], [RIVER_X1 + 9, RIVER_X1 + 3.4]]) { const t = (x - a) / (b - a); if (t >= 0 && t <= 1) { const y0 = this.terrain.heightAt(a, 0); return y0 + (DECK - y0) * t; } }
    return null;
  }
  ground(x, z) {
    // 引桥跳板
    if (Math.abs(z) < 1.3) { const r = this.ramp(x); if (r !== null && r > this.terrain.heightAt(x, z)) return { y: r, type: 'wood' }; }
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
    // 何春生的娘一直望着
    if (this.mom) { const f = this.squad.list.find(q => q.m.id === 'he'); if (f && f.state === 'follow') this.mom.mode = 'wave'; this.mom.yaw = Math.atan2(f.pos.x - this.mom.pos.x, f.pos.z - this.mom.pos.z); }
    if (this.granny) this.granny.yaw = Math.atan2(this.player.pos.x - this.granny.pos.x, this.player.pos.z - this.granny.pos.z);
  }
}
