// 第二章 · 四渡赤水（1935年1月—3月）——沙盘推演
import { THREE, camera, setEnv, fbm, ridged, rng, input, raycaster, lockPointer, followShadow, damp, clamp } from '../core.js';
import { Level } from '../level.js';
import { Terrain, Water, mistBank, mountain } from '../world.js';
import { Soldier, Forest, house, M, mesh, flagPole, boat, Kit } from '../models.js';
import { UI, wait } from '../ui.js';
import { Audio, Music } from '../audio.js';
import { S } from '../state.js';
import * as B from './chishui_logic.js';

export const music = 'calm';
export function diary() {
  return [
    { head: '一月十七日', date: '遵义 · 雨', text: '在遵义住了十来天。城里有电灯，有学校，老百姓敢出来看我们了。\n\n听说上级开了个很长的会，开完会，连长说话的样子都不一样了。他说：以后不跟敌人硬拼了，要走活路，要会打圈子。\n\n黄有才说，这叫"运动战"。我记下了这三个字。', fact: '1935年1月15日至17日，中共中央政治局在遵义召开扩大会议，结束了"左"倾教条主义在中央的统治，事实上确立了毛泽东在党中央和红军的领导地位。这是党的历史上一个生死攸关的转折点。' },
    { head: '一月二十日', date: '往土城去', text: '四十万敌军从四面围上来：北面是川军，西面是滇军，南面和东面是蒋介石的中央军。\n\n我们只有三万多人。\n\n老班长说：不怕。敌人是一群牛，我们是一根绳子，要牵着牛鼻子走。', fact: '沙盘推演：你指挥中央红军在赤水河两岸机动。敌军的情报总是慢一步——它们扑向的是你"上一回合"的位置。利用渡口来回穿插，调动敌人，最终南渡乌江，跳出包围圈。' },
  ];
}
export function afterword(S, L, x) {
  const st = L.state;
  const four = st.crossings >= 4;
  return `红军${four ? '四渡赤水' : `渡赤水 ${st.crossings} 次`}，南渡乌江，跳出了敌人数十万大军的包围圈。<br>你保存了 <b style="color:#e0b25a">${st.troops.toLocaleString()}</b> 名指战员${st.troops >= 34000 ? '——几乎没有打过一场硬仗。' : '。'}<br>${four ? '毛泽东后来说，四渡赤水是他一生中的"得意之笔"。' : '历史上，红军用了四次渡河才把敌人彻底调动开。'}<br><br><span style="color:#a89c86">此后红军佯攻贵阳，逼出滇军，再急行军直插云南，于五月初巧渡金沙江。</span>`;
}

const DATE0 = new Date(1935, 0, 19);
export default class Chishui extends Level {
  build() {
    this.customCamera = true;
    setEnv({
      sky: { top: 0x4a78ac, horizon: 0xe0d8c8, bottom: 0x8a8070, clouds: 0.5, cloudColor: 0xffffff, sunColor: 0xffe8c0 },
      sunDir: [-0.55, 0.60, 0.40], sunLight: 0xffeccc, sunI: 3.4, hemiSky: 0xb8d0f0, hemiGround: 0x6a5a40, hemiI: 0.2, env: 0.95,
      fog: { color: 0xd8d4c8, density: 0.0011, falloff: 0.0, base: 0, sun: 0.2 }, exposure: 1.12, rays: 0, ao: 1,
      grade: { sat: 1.02, contrast: 1.14, vignette: 0.40, tint: 0xfffaf2 }, bloom: { strength: 0.18, threshold: 1.2 }, shadow: 95,
    });
    const R = rng(55);
    // 赤水河折线
    this.river = [[6, -90], [2, -60], [0, -34], [-2, -16], [-2, 0], [0, 16], [0, 32], [-4, 50], [-16, 66], [-30, 100]];
    const wj = [[-40, 90], [0, 88], [30, 84], [60, 88], [90, 84], [130, 92]]; // 乌江
    const dseg = (x, z, pts) => { let best = 1e9; for (let i = 1; i < pts.length; i++) { const [ax, az] = pts[i - 1], [bx, bz] = pts[i]; const vx = bx - ax, vz = bz - az; const t = clamp(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz), 0, 1); best = Math.min(best, Math.hypot(x - ax - vx * t, z - az - vz * t)); } return best; };
    const h = this.h = (x, z) => {
      let y = fbm(x * 0.03, z * 0.03) * 6 + mountain(x + 70, z, 0.016, 6) * 17 - 3.4;
      // 节点附近平整
      for (const k in B.NODES) { const n = B.NODES[k]; const d = Math.hypot(x - n.x, z - n.z); if (d < 9) y = y * (d / 9) + 1.2 * (1 - d / 9); }
      const dr = Math.min(dseg(x, z, this.river), dseg(x, z, wj) * 0.8);
      if (dr < 7) y = y * (dr / 7) - 2.2 * (1 - dr / 7);
      return y;
    };
    this.terrain = new Terrain({ size: 260, sizeZ: 230, seg: 380, cx: -8, cz: 10, height: h, waterY: -0.6, layers: ['grass', 'dirt', 'rock', 'dry'], far: { scale: 0.16, forest: 0.45, bump: 1.1 }, surf: (x, z, y, s) => {
      const n = fbm(x * 0.1, z * 0.1); if (y < -0.2) return [0.1, 1, 0.2, 0]; if (s > 0.20) return [0.4, 0, 1.4, 0, 1.1, 1.1, 1.1]; if (y > 7) return [1, 0, 0.4 + n * 0.5, 0, 0.8, 0.95, 0.75]; return n > 0.6 ? [0.2, 0.1, 0, 1, 1.1, 1.05, 0.9] : [1, n < 0.4 ? 0.5 : 0, 0, 0.25, 1.1, 1.15, 0.95];
    } }).selfShadow();
    this.add(this.terrain.mesh);
    // 沙盘木框
    const tk = new Kit(2), wd = { c: 0x4a2f1c, l: 'wood', ts: 0.12, r: 0.5 }; tk.box(286, 10, 256, { ...wd, c: 0x35210f }, -8, -10.5, 10); for (const s of [-1, 1]) { tk.box(290, 13, 6, wd, -8, -4, 10 + s * 118, 0, 0, 0); tk.box(6, 13, 240, wd, -8 + s * 133, -4, 10); } this.add(tk.mesh());
    this.water = new Water({ w: 259, d: 229, x: -8, z: 10, y: -0.6, seg: 60, terrain: this.terrain, deep: 0x1c4458, shallow: 0x4e8a94, foam: 0xffffff, foamAmt: 0.10, flow: [0, 0.9], amp: 0.02, clarity: 1.1, rough: 0.8, scale: 3 });
    this.add(this.water.mesh);
    const mist = []; for (let i = 0; i < 26; i++) mist.push({ x: -130 + R() * 250, y: 9 + R() * 7, z: -100 + R() * 210, s: 0.7 + R() }); this.add(mistBank(mist, { color: 0xf4f4f0, opacity: 0.20, size: 20 }));
    // 植被
    const pines = [], trees = [];
    for (let i = 0; i < 2200; i++) {
      const x = -130 + R() * 250, z = -100 + R() * 220, y = h(x, z);
      if (y < 0.5) continue;
      let near = false; for (const k in B.NODES) { const n = B.NODES[k]; if (Math.hypot(x - n.x, z - n.z) < 8) near = true; }
      if (near) continue;
      (R() < 0.6 ? pines : trees).push({ x, y: y - 0.1, z, s: 0.30 + R() * 0.24, ry: R() * 6 });
    }
    this.terrain.ground([...pines, ...trees], 3, 0.35); this.add(new Forest('spruce', pines, { near: 0 }).group); this.add(new Forest('broad', trees, { near: 0 }).group);

    // 道路
    for (const [a, b, kind] of B.EDGES) {
      const A = B.NODES[a], Bn = B.NODES[b];
      const pts = [];
      for (let i = 0; i <= 16; i++) { const t = i / 16; const x = A.x + (Bn.x - A.x) * t, z = A.z + (Bn.z - A.z) * t; pts.push(new THREE.Vector3(x, Math.max(h(x, z), -0.4) + 0.35, z)); }
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, kind ? 0.5 : 0.4, 4), kind ? M(0x3a7ab0, { emissive: 0x2060a0, ei: 0.6 }) : M(0xc8a874, { roughness: 1 }));
      tube.receiveShadow = true; this.add(tube);
      if (kind) { const bt = boat(4, 1.2); bt.scale.setScalar(0.8); bt.position.set((A.x + Bn.x) / 2, -0.7, (A.z + Bn.z) / 2 + 3); bt.rotation.y = Math.atan2(Bn.x - A.x, Bn.z - A.z); this.add(bt); }
    }
    // 城镇
    this.pick = [];
    this.labels = document.createElement('div'); this.labels.id = 'boardLabels';
    this.labels.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:4';
    document.body.appendChild(this.labels);
    this.nodeObj = {};
    for (const k in B.NODES) {
      const n = B.NODES[k], y = h(n.x, n.z);
      const g = new THREE.Group(); g.position.set(n.x, y, n.z); this.add(g);
      const base = mesh(new THREE.CylinderGeometry(5, 5.6, 0.5, 40), M(n.goal ? 0xb89a68 : 0x9a8a6a, { roughness: 1 }), 0, 0.2, 0); g.add(base);
      const ring = new THREE.Mesh(new THREE.RingGeometry(5.6, 6.4, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd060, transparent: true, opacity: 0, depthWrite: false }));
      ring.position.y = 0.5; g.add(ring);
      const nh = n.goal ? 1 : 4;
      for (let i = 0; i < nh; i++) { const hs = house({ w: 6.5, d: 4.6, h: 3, rise: 1.5, clutter: false, disc: false, gable: i % 2 ? 'plain' : 'horse', seed: i * 7 + Math.round(n.x) }); hs.scale.setScalar(0.40); hs.position.set(Math.cos(i * 1.57 + 0.5) * 3.2, 0.4, Math.sin(i * 1.57 + 0.5) * 3.2); hs.rotation.y = i * 1.3; g.add(hs); }
      if (n.goal) { const fp = flagPole(6); fp.position.set(0, 0.4, 0); g.add(fp); this.goalFlag = fp; }
      const hit = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 6.5, 6, 12), new THREE.MeshBasicMaterial({ visible: false })); hit.position.y = 2; hit.userData.node = k; g.add(hit); this.pick.push(hit);
      const lab = document.createElement('div');
      lab.style.cssText = 'position:absolute;transform:translate(-50%,-100%);font-family:var(--kai);font-size:17px;color:#2a2017;background:rgba(239,229,207,.88);padding:1px 8px;border-radius:2px;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,.35);letter-spacing:2px';
      lab.textContent = n.name + (n.ford ? ' ⛵' : ''); if (n.goal) { lab.style.background = '#b3161b'; lab.style.color = '#fff'; }
      this.labels.appendChild(lab);
      this.nodeObj[k] = { g, ring, lab, pos: new THREE.Vector3(n.x, y, n.z) };
    }
    // 地名：河流
    for (const [txt, x, z] of [['赤 水 河', 4, -72], ['乌 江', 80, 90], ['川 南', -60, -30], ['黔 北', 70, -20]]) {
      const lab = document.createElement('div'); lab.style.cssText = 'position:absolute;transform:translate(-50%,-50%);font-family:var(--kai);font-size:22px;color:rgba(255,250,240,.85);text-shadow:0 1px 6px rgba(0,0,0,.6);letter-spacing:6px;white-space:nowrap';
      lab.textContent = txt; this.labels.appendChild(lab); this.nodeObj['_' + txt] = { lab, pos: new THREE.Vector3(x, h(x, z) + 1, z), deco: true };
    }
    // 部队棋子
    this.state = B.newState();
    this.redTok = this.makeToken('red');
    this.enemyTok = {};
    for (const e of this.state.enemies) this.enemyTok[e.id] = this.makeToken(e.type, e);
    this.arrows = new THREE.Group(); this.add(this.arrows);
    this.placeTokens(true);
    // 相机
    this.cam = { x: 6, z: 14, dist: 138, yaw: 0, pitch: 0.86 };
    this.busy = false; this.forcedMode = false; this.forcedFirst = null;
    this.hover = null;
    this.panel();
  }
  makeToken(type, e) {
    const g = new THREE.Group(); this.add(g);
    const red = type === 'red';
    const n = red ? 3 : 2, men = [];
    for (let i = 0; i < n; i++) {
      const s = new Soldier({ kind: red ? 'red' : 'enemy', seed: (red ? 1 : 50) + i + (e ? e.id.charCodeAt(1) * 7 : 0), rifle: !(red && i === 0), near: 0.35, flag: red && i === 0, uniform: !red ? B.ENEMY_TYPES[type].color : undefined });
      s.root.scale.setScalar(3.1); s.root.position.set((i - (n - 1) / 2) * 2.1, 0, i === 0 ? 1 : -0.8); g.add(s.root); men.push(s);
    }
    if (!red) {
      const fp = flagPole(5.5, true); fp.scale.setScalar(0.9); fp.position.set(1.8, 0, -1.4); g.add(fp); g.userData.flag = fp;
      const disc = mesh(new THREE.CylinderGeometry(3.2, 3.2, 0.25, 20), M(B.ENEMY_TYPES[type].color, { transparent: true, opacity: 0.8 }), 0, 0.5, 0, false); g.add(disc);
      const lab = document.createElement('div');
      lab.style.cssText = 'position:absolute;transform:translate(-50%,0);font-size:12px;color:#fff;background:rgba(40,40,60,.8);padding:1px 6px;border-radius:2px;white-space:nowrap;border-left:3px solid #' + new THREE.Color(B.ENEMY_TYPES[type].color).getHexString();
      lab.textContent = e.label; this.labels.appendChild(lab); g.userData.lab = lab;
    } else {
      const disc = mesh(new THREE.CylinderGeometry(3.4, 3.4, 0.25, 20), M(0xb3161b, { emissive: 0x400000 }), 0, 0.5, 0, false); g.add(disc);
    }
    g.userData.men = men; g.userData.moving = 0;
    return g;
  }
  nodePos(k) { return this.nodeObj[k].pos; }
  placeTokens(snap) {
    const st = this.state;
    const tgt = (g, k, off) => { const p = this.nodePos(k).clone().add(off || new THREE.Vector3()); p.y += 0.4; if (snap) g.position.copy(p); g.userData.target = p; };
    tgt(this.redTok, st.red);
    const count = {};
    for (const e of st.enemies) {
      const g = this.enemyTok[e.id];
      if (!e.alive) { g.visible = false; if (g.userData.lab) g.userData.lab.style.display = 'none'; continue; }
      const c = count[e.node] = (count[e.node] || 0) + 1;
      tgt(g, e.node, new THREE.Vector3(c > 1 ? 4 : 0, 0, c > 1 ? 3 : 0));
    }
  }
  drawArrows() {
    this.arrows.clear();
    const plan = B.plan(this.state);
    for (const e of this.state.enemies) {
      if (!e.alive) continue;
      const to = plan[e.id]; if (to === e.node) continue;
      const a = this.nodePos(e.node), b = this.nodePos(to);
      const mid = a.clone().add(b).multiplyScalar(0.5); mid.y += 8;
      const curve = new THREE.QuadraticBezierCurve3(a.clone().add(new THREE.Vector3(0, 3, 0)), mid, b.clone().add(new THREE.Vector3(0, 3, 0)).lerp(a, 0.18));
      const hit = to === this.state.red;
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.45, 5), new THREE.MeshBasicMaterial({ color: hit ? 0xff3020 : 0x3a58b0, transparent: true, opacity: 0.85 }));
      this.arrows.add(tube);
      const end = curve.getPoint(1), tan = curve.getTangent(1);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.4, 3, 8), tube.material);
      cone.position.copy(end); cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan); this.arrows.add(cone);
    }
  }
  panel() {
    const el = this.pan = document.createElement('div');
    el.style.cssText = 'position:fixed;left:22px;top:84px;width:250px;background:rgba(20,14,10,.82);border:1px solid rgba(224,178,90,.35);padding:14px 16px;z-index:6;font-size:14px;line-height:1.8;color:#e8dcc4;pointer-events:auto';
    document.body.appendChild(el);
    const log = this.logEl = document.createElement('div');
    log.style.cssText = 'position:fixed;right:22px;top:84px;width:300px;max-height:56vh;overflow:hidden;z-index:6;font-size:13.5px;line-height:1.7;display:flex;flex-direction:column;gap:6px;pointer-events:none';
    document.body.appendChild(log);
    this.refreshPanel();
  }
  refreshPanel() {
    const st = this.state;
    const d = new Date(DATE0.getTime() + st.turn * 3 * 86400000);
    this.pan.innerHTML = `<div style="font-family:var(--kai);font-size:20px;color:#f3e7cf;letter-spacing:2px">${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日</div>
      <div style="color:#a89c86;font-size:12px;margin-bottom:6px">第 ${st.turn + 1} 回合 / 24（每回合约三天）</div>
      <div>兵力　<b style="color:${st.troops < 26000 ? '#ff8a70' : '#f0e2c4'};font-weight:400">${st.troops.toLocaleString()}</b> 人</div>
      <div>士气　<b style="color:#f0e2c4;font-weight:400">${st.morale}</b></div>
      <div>渡过赤水　<b style="color:#e0b25a;font-weight:400">${st.crossings}</b> 次</div>
      <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap">
        <button class="btn small" id="cs_rest" style="margin:0">原地休整</button>
        <button class="btn small ${this.forcedMode ? 'red' : ''}" id="cs_forced" style="margin:0" ${st.forced <= 0 ? 'disabled' : ''}>急行军 ×${st.forced}</button>
      </div>
      <div style="color:#a89c86;font-size:12px;margin-top:8px;line-height:1.6">点击相邻地点行军。<span style="color:#7aa0ff">蓝色箭头</span>是敌军下一步动向，<span style="color:#ff6a50">红色</span>表示要扑向你。<br>急行军：一回合走两步（消耗士气）。<br>右键拖动平移 · 滚轮缩放</div>`;
    this.pan.querySelector('#cs_rest').onclick = () => this.act(null);
    this.pan.querySelector('#cs_forced').onclick = () => { this.forcedMode = !this.forcedMode; this.forcedFirst = null; Audio.sfx('ui'); this.refreshPanel(); this.highlight(); };
  }
  log(html, color = '#e0b25a') {
    const d = document.createElement('div');
    d.style.cssText = `background:rgba(20,14,10,.8);border-left:3px solid ${color};padding:6px 10px;animation:subin .4s`;
    d.innerHTML = html; this.logEl.prepend(d);
    while (this.logEl.children.length > 7) this.logEl.lastChild.remove();
  }
  highlight() {
    const st = this.state, from = this.forcedFirst || st.red;
    for (const k in B.NODES) this.nodeObj[k].ring.material.opacity = 0;
    if (this.busy || st.over) return;
    for (const n of B.adj(from)) if (n !== st.red) this.nodeObj[n].ring.material.opacity = 0.75;
    if (this.forcedFirst) this.nodeObj[this.forcedFirst].ring.material.opacity = 1;
  }
  start() {
    lockPointer(false); this.noPauseOnUnlock = true;
    Music.play('calm');
    UI.hud(true);
    UI.banner('第二章', '四渡赤水', '一九三五年一月 — 三月 · 黔北 川南');
    this.objective('调动敌人，南渡乌江', null, '', '目标：到达右下角的"乌江渡口"');
    UI.special('');
    document.getElementById('meters').style.display = 'none';
    document.getElementById('squad').style.display = 'none';
    this.drawArrows(); this.highlight();
    this.log('遵义会议之后，红军决定北上，从川南渡过长江。敌军四十万正从四面合围。', '#b3161b');
    this.after(2.5, () => this.log('提示：直接往南打，会撞上中央军主力。试着先把敌人引开。', '#8a8a8a'));
  }
  async act(to) {
    const st = this.state; if (this.busy || st.over) return;
    let to2 = null;
    if (this.forcedMode) {
      if (to && !this.forcedFirst) { this.forcedFirst = to; Audio.sfx('ui'); this.highlight(); return; }
      if (this.forcedFirst) { to2 = to; to = this.forcedFirst; if (!to2) return; }
    }
    this.busy = true; this.highlight();
    this.forcedMode = false; this.forcedFirst = null;
    const r = B.redMove(st, to, to2);
    if (r.error) { this.busy = false; return; }
    const path = [to, to2].filter(Boolean);
    for (const e of r.ev) this.showEvent(e);
    // 行军动画
    const visited = path.slice(0, path.indexOf(st.red) + 1);
    for (const n of visited) await this.moveTok(this.redTok, this.nodePos(n));
    if (!visited.length && path.length) { const back = this.redTok.position.clone(); await this.moveTok(this.redTok, back.clone().lerp(this.nodePos(path[0]), 0.4)); await this.moveTok(this.redTok, back); }
    this.placeTokens(); await wait(200);
    if (st.over === 'win') return this.win();
    const ev = B.enemyTurn(st);
    for (const e of ev) if (e.type === 'move') this.moveTok(this.enemyTok[e.e.id], this.nodePos(e.to));
    await wait(900);
    for (const e of ev) this.showEvent(e);
    this.placeTokens();
    this.refreshPanel();
    this.drawArrows();
    if (st.over === 'lose') return this.lose(ev.find(e => e.type === 'lose')?.why);
    this.busy = false; this.highlight();
  }
  showEvent(e) {
    const st = this.state;
    if (e.type === 'cross') {
      const names = ['', '一', '二', '三', '四', '五', '六', '七', '八'];
      Audio.sfx('splash');
      this.log(`<b>${names[Math.min(8, e.n)]}渡赤水</b>　红军在${e.at}渡过赤水河。`);
      if (e.n === 4) UI.toast('四渡赤水！');
    } else if (e.type === 'battle') {
      Audio.sfx('boom', 20); this.rigShake = 0.8;
      if (e.win) { this.log(`击溃${e.enemy.label}！缴获大批物资，士气大振。`, '#8fbf60'); UI.toast(`击溃${B.ENEMY_TYPES[e.enemy.type].name}`); }
      else { this.log(`与${e.enemy.label}遭遇，激战后撤出。损失 <b style="color:#ff8a70">${e.loss}</b> 人。`, '#d23a2a'); UI.toast(`损失 ${e.loss} 人`, true); }
    } else if (e.type === 'rest') this.log('部队原地休整，士气回升。', '#8a8a8a');
  }
  moveTok(g, to) {
    return new Promise(res => {
      const from = g.position.clone(); const T = 1.0; let t = 0;
      g.lookAt(to.x, g.position.y, to.z); g.rotation.x = 0; g.rotation.z = 0;
      g.userData.anim = (dt) => { t += dt / T; const k = Math.min(1, t); g.position.lerpVectors(from, to, k); g.position.y = from.y + (to.y - from.y) * k + 0.4 + Math.sin(k * Math.PI) * 1.5; if (k >= 1) { g.userData.anim = null; res(); } };
    });
  }
  async win() {
    this.busy = true; Audio.sfx('bugle');
    this.log('<b>南渡乌江！</b>红军跳出了敌人的包围圈。', '#e0b25a');
    const st = this.state;
    S.add('morale', st.crossings >= 4 ? 12 : 6);
    if (st.troops < 30000) S.add('morale', -5);
    S.run.flags.chishui = { troops: st.troops, crossings: st.crossings };
    await wait(2500);
    this.complete();
  }
  async lose(why) {
    this.busy = true; Audio.sfx('bad');
    this.log(`<b>${why}</b>`, '#d23a2a');
    await wait(1500);
    const o = UI.overlay(`<div class="ov-dark"><div class="card" style="text-align:center"><h2>陷入重围</h2><div class="when">${why}</div>
      <p>硬碰硬，红军拼不过数十倍于己的敌人。<br>要像历史上那样"走"——让敌人跟着你跑，在它们扑空的时候转身。</p>
      <div class="center"><button class="btn red" id="again">重新推演</button></div></div></div>`);
    o.querySelector('#again').onclick = () => { UI.closeOverlay(); this.reset(); };
  }
  reset() {
    this.state = B.newState();
    for (const e of this.state.enemies) { const g = this.enemyTok[e.id]; g.visible = true; if (g.userData.lab) g.userData.lab.style.display = ''; }
    this.placeTokens(true); this.drawArrows(); this.refreshPanel(); this.logEl.innerHTML = '';
    this.busy = false; this.highlight();
    this.log('重新推演。记住：敌人扑向的，是你上一步的位置。', '#8a8a8a');
  }
  restoreCheckpoint() { this.reset(); }
  tick(dt) {
    const c = this.cam;
    // 相机控制
    if (input.rightHeld && (input.mdx || input.mdy)) { c.x -= input.mdx * c.dist * 0.0018; c.z -= input.mdy * c.dist * 0.0018; }
    let kx = 0, kz = 0; if (input.down('a')) kx -= 1; if (input.down('d')) kx += 1; if (input.down('w')) kz -= 1; if (input.down('s')) kz += 1;
    c.x += kx * dt * 60; c.z += kz * dt * 60;
    c.x = clamp(c.x, -90, 90); c.z = clamp(c.z, -70, 90);
    if (input.wheel) c.dist = clamp(c.dist + input.wheel * 12, 60, 220);
    this.cd = this.cd ?? c.dist; this.cd = damp(this.cd, c.dist, 6, dt);
    const shake = (this.rigShake || 0); this.rigShake = Math.max(0, shake - dt * 2);
    camera.position.set(c.x + (Math.random() - 0.5) * shake, this.cd * Math.sin(c.pitch), c.z + this.cd * Math.cos(c.pitch) + (Math.random() - 0.5) * shake);
    camera.lookAt(c.x, 0, c.z);
    followShadow(new THREE.Vector3(c.x, 0, c.z));
    // 悬停与点击
    const ndc = new THREE.Vector2(input.mx / innerWidth * 2 - 1, -(input.my / innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObjects(this.pick)[0];
    const hk = hit?.object.userData.node || null;
    document.body.style.cursor = hk && this.canGo(hk) ? 'pointer' : '';
    if (input.clicked && hk && this.canGo(hk)) this.act(hk);
    // 动画
    const tt = this.t;
    for (const g of [this.redTok, ...Object.values(this.enemyTok)]) {
      if (g.userData.anim) g.userData.anim(dt);
      else if (g.userData.target) g.position.lerp(g.userData.target, 1 - Math.exp(-6 * dt));
      for (const s of g.userData.men) s.update(dt, g.userData.anim ? 2 : 0, g.userData.anim ? 'walk' : 'idle');
      g.userData.flag?.userData.update(tt);
    }
    this.goalFlag?.userData.update(tt);
    for (const k in B.NODES) { const r = this.nodeObj[k].ring; if (r.material.opacity > 0) r.material.opacity = 0.55 + 0.3 * Math.sin(tt * 4); }
    // 标签
    const v = new THREE.Vector3();
    for (const k in this.nodeObj) { const o = this.nodeObj[k]; v.copy(o.pos); v.y += o.deco ? 0 : 7; v.project(camera); o.lab.style.left = (v.x * 0.5 + 0.5) * innerWidth + 'px'; o.lab.style.top = (-v.y * 0.5 + 0.5) * innerHeight + 'px'; o.lab.style.display = v.z < 1 ? '' : 'none'; }
    for (const e of this.state.enemies) { const g = this.enemyTok[e.id]; if (!g.userData.lab || !e.alive) continue; v.copy(g.position); v.project(camera); g.userData.lab.style.left = (v.x * 0.5 + 0.5) * innerWidth + 'px'; g.userData.lab.style.top = (-v.y * 0.5 + 0.5) * innerHeight + 8 + 'px'; }
  }
  canGo(k) {
    if (this.busy || this.state.over) return false;
    const from = this.forcedFirst || this.state.red;
    return B.adj(from).includes(k) && k !== this.state.red;
  }
  dispose() {
    super.dispose();
    this.labels?.remove(); this.pan?.remove(); this.logEl?.remove();
    document.getElementById('meters').style.display = ''; document.getElementById('squad').style.display = '';
    document.body.style.cursor = '';
  }
}
