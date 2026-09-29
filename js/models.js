// 程序化建模：红军战士、敌军、老乡、民居、船、飞机、道具
import { THREE, canvasTex, rng } from './core.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/* ---------------- 材质缓存 ---------------- */
const MC = new Map();
export function M(color, o = {}) {
  const key = color + '|' + JSON.stringify(o, (k, v) => (v && v.isTexture) ? v.uuid : v);
  let m = MC.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: o.roughness ?? 0.88, metalness: o.metalness ?? 0, flatShading: o.flat ?? false, ...o.extra });
    if (o.map) m.map = o.map;
    if (o.emissive) { m.emissive = new THREE.Color(o.emissive); m.emissiveIntensity = o.ei ?? 1; }
    if (o.side) m.side = o.side;
    if (o.transparent) { m.transparent = true; m.opacity = o.opacity ?? 1; m.depthWrite = o.depthWrite ?? true; }
    if (o.vc) m.vertexColors = true;
    m.userData.shared = true;
    MC.set(key, m);
  }
  return m;
}
const GC = new Map();
function G(key, make) { let g = GC.get(key); if (!g) { g = make(); g.userData.shared = true; GC.set(key, g); } return g; }
function mesh(geo, mat, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z);
  m.castShadow = shadow; m.receiveShadow = shadow; return m;
}

/* ---------------- 纹理 ---------------- */
export const TEX = {};
export function texInit() {
  if (TEX.puttee) return;
  TEX.puttee = canvasTex(32, 64, (g, w, h) => {
    g.fillStyle = '#7d7d68'; g.fillRect(0, 0, w, h);
    for (let y = -h; y < h * 2; y += 7) { g.strokeStyle = 'rgba(40,40,30,.55)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + 9); g.stroke(); }
  });
  TEX.straw = canvasTex(32, 32, (g, w, h) => {
    g.fillStyle = '#c9ad6a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) { g.strokeStyle = `rgba(${120 + Math.random() * 60},${90 + Math.random() * 40},40,.5)`; g.beginPath(); const x = Math.random() * w; g.moveTo(x, 0); g.lineTo(x + Math.random() * 4 - 2, h); g.stroke(); }
  });
  TEX.tile = canvasTex(64, 64, (g, w, h) => {
    g.fillStyle = '#3d3f42'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 8) { const gr = g.createLinearGradient(x, 0, x + 8, 0); gr.addColorStop(0, '#2a2c2e'); gr.addColorStop(.5, '#55585a'); gr.addColorStop(1, '#2a2c2e'); g.fillStyle = gr; g.fillRect(x, 0, 8, h); }
    for (let y = 0; y < h; y += 16) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, y, w, 2); }
  });
  TEX.tile.wrapS = TEX.tile.wrapT = THREE.RepeatWrapping;
  TEX.plaster = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#d9d2c2'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(${90 + Math.random() * 60},${80 + Math.random() * 50},60,${Math.random() * .08})`; g.fillRect(Math.random() * w, Math.random() * h, 3 + Math.random() * 10, 2 + Math.random() * 6); }
    const gr = g.createLinearGradient(0, h * .7, 0, h); gr.addColorStop(0, 'rgba(70,60,40,0)'); gr.addColorStop(1, 'rgba(70,60,40,.35)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  TEX.wood = canvasTex(64, 128, (g, w, h) => {
    g.fillStyle = '#6b4a2e'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(30,18,8,${Math.random() * .4})`; g.beginPath(); const x = Math.random() * w; g.moveTo(x, 0); g.bezierCurveTo(x + 3, h * .3, x - 3, h * .6, x + 1, h); g.stroke(); }
  });
  TEX.stone = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#77736b'; g.fillRect(0, 0, w, h);
    let y = 0; while (y < h) { const rh = 14 + Math.random() * 10; let x = -Math.random() * 20; while (x < w) { const rw = 20 + Math.random() * 26; const v = 95 + Math.random() * 40; g.fillStyle = `rgb(${v},${v - 4},${v - 10})`; g.fillRect(x + 1, y + 1, rw - 2, rh - 2); x += rw; } y += rh; }
  });
  TEX.stone.wrapS = TEX.stone.wrapT = THREE.RepeatWrapping;
  TEX.flag = canvasTex(256, 160, (g, w, h) => {
    g.fillStyle = '#b3161b'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#f2c230'; star2d(g, 48, 40, 20, 8); g.fill();
    // 镰刀
    g.beginPath(); g.arc(78, 96, 34, -0.35 * Math.PI, 0.72 * Math.PI, false); g.arc(84, 90, 27, 0.72 * Math.PI, -0.35 * Math.PI, true); g.closePath(); g.fill();
    g.save(); g.translate(58, 128); g.rotate(-0.8); g.fillRect(-4, 0, 8, 22); g.restore();
    // 锤子
    g.save(); g.translate(80, 98); g.rotate(-0.78); g.fillRect(-4, -34, 8, 62); g.fillRect(-15, -44, 30, 14); g.restore();
  });
  TEX.enemyFlag = canvasTex(128, 96, (g, w, h) => {
    g.fillStyle = '#c21e1e'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1b2f7a'; g.fillRect(0, 0, w / 2, h / 2);
    g.fillStyle = '#fff'; g.beginPath(); g.arc(w / 4, h / 4, 10, 0, 7); g.fill();
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.beginPath(); g.moveTo(w / 4 + Math.cos(a) * 18, h / 4 + Math.sin(a) * 18); g.lineTo(w / 4 + Math.cos(a + .2) * 10, h / 4 + Math.sin(a + .2) * 10); g.lineTo(w / 4 + Math.cos(a - .2) * 10, h / 4 + Math.sin(a - .2) * 10); g.fill(); }
  });
  TEX.roundel = canvasTex(64, 64, (g, w, h) => {
    g.fillStyle = '#1b2f7a'; g.beginPath(); g.arc(32, 32, 31, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(32, 32, 11, 0, 7); g.fill();
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.beginPath(); g.moveTo(32 + Math.cos(a) * 22, 32 + Math.sin(a) * 22); g.lineTo(32 + Math.cos(a + .22) * 11, 32 + Math.sin(a + .22) * 11); g.lineTo(32 + Math.cos(a - .22) * 11, 32 + Math.sin(a - .22) * 11); g.fill(); }
  });
  TEX.glow = canvasTex(64, 64, (g) => {
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.3, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  });
  TEX.soft = canvasTex(64, 64, (g) => {
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(.6, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  });
}
function star2d(g, cx, cy, R, r) {
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r : R; g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
  g.closePath();
}
export function starShape(R, r) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r : R; if (i === 0) s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); else s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  s.closePath(); return s;
}

/* ---------------- 人物 ---------------- */
const SKIN = [0xc99873, 0xb98660, 0xd4a57e, 0xa97550];
const RED_UNIFORM = [0x5d6a6c, 0x66706c, 0x58646a, 0x6a716a, 0x5a6566];
function capsule(r, len) { return G(`cap${r}_${len}`, () => { const g = new THREE.CapsuleGeometry(r, Math.max(0.001, len - 2 * r), 3, 8); g.translate(0, -len / 2, 0); return g; }); }
function cyl(rt, rb, len, seg = 8) { return G(`cyl${rt}_${rb}_${len}_${seg}`, () => { const g = new THREE.CylinderGeometry(rt, rb, len, seg); g.translate(0, -len / 2, 0); return g; }); }

/**
 * 构建人物。kind: 'red' 红军 / 'enemy' 国民党军 / 'villager' 老乡 / 'woman' 妇女 / 'tibetan' 藏民
 * 返回 Soldier 对象，root 在脚底，面向 +Z。
 */
export class Soldier {
  constructor(o = {}) {
    texInit();
    const R = rng(o.seed ?? Math.floor(Math.random() * 1e9));
    const kind = this.kind = o.kind || 'red';
    const skin = M(o.skin ?? SKIN[Math.floor(R() * SKIN.length)]);
    let cloth, pants;
    if (kind === 'red') { const c = o.uniform ?? RED_UNIFORM[Math.floor(R() * RED_UNIFORM.length)]; cloth = M(c); pants = M(new THREE.Color(c).multiplyScalar(0.9).getHex()); }
    else if (kind === 'enemy') { cloth = M(o.uniform ?? 0x6f6b4c); pants = M(0x5f5c42); }
    else if (kind === 'tibetan') { cloth = M(0x5a3a2a); pants = M(0x3a2a20); }
    else { const c = o.uniform ?? [0x2f4466, 0x3b4f6e, 0x4a4a52, 0x2a3a58][Math.floor(R() * 4)]; cloth = M(c); pants = M(kind === 'woman' ? 0x2b2f3f : 0x33363d); }
    const dark = M(0x1d1a17), leather = M(0x5a3b22), strap = M(0x4a4436);
    const s = this.scale = o.scale ?? (kind === 'red' ? 0.92 + R() * 0.07 : 0.95 + R() * 0.06);

    const root = this.root = new THREE.Group();
    const body = this.body = new THREE.Group(); body.scale.setScalar(s); root.add(body);
    const hips = this.hips = new THREE.Group(); hips.position.y = 0.84; body.add(hips);
    const pelvisGeo = G('pelvis', () => { const g = new THREE.LatheGeometry([new THREE.Vector2(0.001, -0.12), new THREE.Vector2(0.13, -0.12), new THREE.Vector2(0.168, -0.05), new THREE.Vector2(0.17, 0.06), new THREE.Vector2(0.001, 0.06)], 10); g.scale(1, 1, 0.66); return g; });
    hips.add(mesh(pelvisGeo, pants));
    const torso = this.torso = new THREE.Group(); torso.position.y = 0.04; hips.add(torso);
    const torsoGeo = G('torso', () => { const g = new THREE.LatheGeometry([new THREE.Vector2(0.001, -0.02), new THREE.Vector2(0.168, -0.02), new THREE.Vector2(0.176, 0.1), new THREE.Vector2(0.2, 0.3), new THREE.Vector2(0.207, 0.41), new THREE.Vector2(0.175, 0.5), new THREE.Vector2(0.075, 0.555), new THREE.Vector2(0.001, 0.56)], 12); g.scale(1, 1, 0.62); return g; });
    torso.add(mesh(torsoGeo, cloth));
    // 衣摆
    const hemGeo = G('hem', () => { const g = new THREE.CylinderGeometry(0.172, 0.188, 0.15, 12, 1, true); g.scale(1, 1, 0.66); return g; });
    torso.add(mesh(hemGeo, cloth, 0, -0.06, 0));
    if (kind === 'red' || kind === 'enemy') {
      const belt = mesh(G('belt', () => { const g = new THREE.CylinderGeometry(0.178, 0.178, 0.05, 12, 1, true); g.scale(1, 1, 0.66); return g; }), leather, 0, 0.03, 0); torso.add(belt);
      torso.add(mesh(G('buckle', () => new THREE.BoxGeometry(0.05, 0.04, 0.012)), M(0x8a7a50, { metalness: 0.5, roughness: 0.5 }), 0, 0.03, 0.12));
      // 胸袋
      const pk = G('pocket', () => new THREE.BoxGeometry(0.075, 0.07, 0.012));
      torso.add(mesh(pk, cloth, 0.075, 0.34, 0.127)); torso.add(mesh(pk, cloth, -0.075, 0.34, 0.127));
      // 领子
      torso.add(mesh(G('collar', () => new THREE.CylinderGeometry(0.075, 0.09, 0.06, 10, 1, true)), cloth, 0, 0.55, 0));
      if (kind === 'red') {
        const tab = G('tab', () => new THREE.BoxGeometry(0.035, 0.028, 0.008));
        const red = M(0xc4161c, { emissive: 0x400000, ei: 0.4 });
        const t1 = mesh(tab, red, 0.05, 0.535, 0.058); t1.rotation.y = 0.5; torso.add(t1);
        const t2 = mesh(tab, red, -0.05, 0.535, 0.058); t2.rotation.y = -0.5; torso.add(t2);
      }
    } else {
      // 老乡：对襟布扣
      for (let i = 0; i < 4; i++) torso.add(mesh(G('knot', () => new THREE.SphereGeometry(0.01, 5, 4)), M(0x222222), 0, 0.12 + i * 0.1, 0.118));
      if (kind === 'woman' || kind === 'villager') torso.add(mesh(G('apron', () => new THREE.BoxGeometry(0.22, 0.3, 0.01)), M(o.apron ?? 0x1f2a44), 0, 0.02, 0.113));
    }
    // 颈 + 头
    const neck = this.neck = new THREE.Group(); neck.position.y = 0.55; torso.add(neck);
    neck.add(mesh(cyl(0.045, 0.05, 0.07), skin, 0, 0.07, 0));
    const head = this.head = new THREE.Group(); head.position.y = 0.13; head.scale.setScalar(1.12); neck.add(head);
    const headGeo = G('head', () => { const g = new THREE.SphereGeometry(0.105, 16, 12); g.scale(0.93, 1.1, 1); return g; });
    head.add(mesh(headGeo, skin));
    const eye = G('eye', () => new THREE.SphereGeometry(0.011, 6, 5));
    head.add(mesh(eye, dark, 0.036, 0.012, 0.092, false)); head.add(mesh(eye, dark, -0.036, 0.012, 0.092, false));
    const brow = G('brow', () => new THREE.BoxGeometry(0.03, 0.007, 0.01));
    const b1 = mesh(brow, dark, 0.037, 0.034, 0.094, false); b1.rotation.z = -0.1; head.add(b1);
    const b2 = mesh(brow, dark, -0.037, 0.034, 0.094, false); b2.rotation.z = 0.1; head.add(b2);
    const nose = mesh(G('nose', () => { const g = new THREE.ConeGeometry(0.016, 0.04, 4); g.rotateX(Math.PI / 2 + 0.3); return g; }), skin, 0, -0.008, 0.107, false); head.add(nose);
    head.add(mesh(G('mouth', () => new THREE.BoxGeometry(0.032, 0.006, 0.006)), M(0x7a4035), 0, -0.045, 0.096, false));
    const ear = G('ear', () => { const g = new THREE.SphereGeometry(0.022, 6, 5); g.scale(0.5, 1, 0.8); return g; });
    head.add(mesh(ear, skin, 0.1, 0, 0)); head.add(mesh(ear, skin, -0.1, 0, 0));
    // 头发
    const hairGeo = G('hair', () => { const g = new THREE.SphereGeometry(0.11, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55); g.scale(0.96, 1.08, 1.04); g.rotateX(-0.35); return g; });
    const hair = mesh(hairGeo, M(o.hair ?? 0x15110e), 0, 0.012, -0.01); head.add(hair);

    // 头饰
    if (kind === 'red') this._redCap(head, o, R);
    else if (kind === 'enemy') this._helmet(head, o);
    else if (kind === 'woman') {
      head.add(mesh(G('bun', () => new THREE.SphereGeometry(0.05, 8, 6)), M(0x15110e), 0, 0.02, -0.11));
      if (o.scarf !== false) { const sc = mesh(G('scarf', () => { const g = new THREE.SphereGeometry(0.118, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5); g.scale(1, 1.1, 1.08); g.rotateX(-0.75); return g; }), M(o.scarfColor ?? 0x3c5a8a), 0, 0.01, -0.005); head.add(sc); }
    } else if (kind === 'tibetan') {
      const hat = mesh(G('fur', () => new THREE.CylinderGeometry(0.13, 0.12, 0.09, 12)), M(0x8a7a5a), 0, 0.1, 0); head.add(hat);
    } else if (o.hat === 'douli' || (o.hat == null && R() < 0.4)) {
      head.add(mesh(G('douli', () => new THREE.ConeGeometry(0.3, 0.13, 18)), M(0xc9ad6a, { map: TEX.straw }), 0, 0.14, 0));
    } else {
      const tw = mesh(G('towel', () => new THREE.TorusGeometry(0.1, 0.03, 6, 14)), M(0xe8e4d8), 0, 0.06, 0); tw.rotation.x = Math.PI / 2; head.add(tw);
    }

    // 手臂
    const mkArm = (side) => {
      const sh = new THREE.Group(); sh.position.set(side * 0.205, 0.455, 0); torso.add(sh);
      sh.add(mesh(G('shoulder', () => new THREE.SphereGeometry(0.062, 8, 6)), cloth));
      sh.add(mesh(capsule(0.058, 0.3), cloth));
      const el = new THREE.Group(); el.position.y = -0.27; sh.add(el);
      el.add(mesh(capsule(0.05, 0.26), cloth));
      // 袖口
      el.add(mesh(G('cuff', () => new THREE.CylinderGeometry(0.054, 0.054, 0.05, 8)), cloth, 0, -0.21, 0));
      const hand = new THREE.Group(); hand.position.y = -0.25; el.add(hand);
      hand.add(mesh(G('hand', () => { const g = new THREE.SphereGeometry(0.044, 8, 6); g.scale(0.85, 1.15, 0.7); return g; }), skin, 0, -0.03, 0));
      return { sh, el, hand };
    };
    const aL = mkArm(1), aR = mkArm(-1);
    this.shL = aL.sh; this.elL = aL.el; this.handL = aL.hand; this.shR = aR.sh; this.elR = aR.el; this.handR = aR.hand;
    // 腿
    const putteeMat = kind === 'red' || kind === 'enemy' ? M(0xffffff, { map: TEX.puttee }) : pants;
    const mkLeg = (side) => {
      const th = new THREE.Group(); th.position.set(side * 0.09, -0.04, 0); hips.add(th);
      th.add(mesh(capsule(0.085, 0.42), pants));
      const kn = new THREE.Group(); kn.position.y = -0.38; th.add(kn);
      kn.add(mesh(cyl(0.064, 0.047, 0.35, 9), putteeMat));
      const ft = new THREE.Group(); ft.position.y = -0.37; kn.add(ft);
      if (kind === 'red' || kind === 'villager' || kind === 'woman') {
        // 草鞋
        ft.add(mesh(G('sandal', () => new THREE.BoxGeometry(0.09, 0.02, 0.23)), M(0xffffff, { map: TEX.straw }), 0, -0.035, 0.04));
        ft.add(mesh(G('foot', () => { const g = new THREE.BoxGeometry(0.075, 0.05, 0.19); return g; }), skin, 0, -0.005, 0.04));
        ft.add(mesh(G('rope', () => new THREE.BoxGeometry(0.085, 0.012, 0.015)), M(0x8a7040), 0, 0.02, 0.07));
      } else {
        ft.add(mesh(G('shoe', () => new THREE.BoxGeometry(0.085, 0.06, 0.22)), dark, 0, -0.01, 0.04));
      }
      return { th, kn, ft };
    };
    const lL = mkLeg(1), lR = mkLeg(-1);
    this.thL = lL.th; this.knL = lL.kn; this.thR = lR.th; this.knR = lR.kn;

    // 装备
    if (kind === 'red') this._redGear(torso, o, R);
    if (kind === 'enemy') this._enemyGear(torso, o);
    if (o.basket) this._carryPole(torso);

    this.rifle = null;
    if (o.rifle !== false && (kind === 'red' || kind === 'enemy')) this.setRifle(o.rifleMode || 'back');
    if (o.flag) this.giveFlag();

    // 动画状态
    this.phase = R() * 10; this.t = R() * 10; this.mode = 'idle'; this.speed = 0;
    this.J = {}; // 当前关节角
    this.root.traverse(c => { if (c.isMesh) c.userData.soldier = this; });
  }

  _redCap(head, o, R) {
    const cap = new THREE.Group(); cap.position.set(0, 0.052, -0.006); cap.rotation.x = -0.08; head.add(cap);
    const capMat = M(o.capColor ?? 0x5b6769);
    cap.add(mesh(G('capband', () => new THREE.CylinderGeometry(0.114, 0.11, 0.045, 16)), capMat, 0, 0.0, 0));
    const crownGeo = G('capcrown', () => { const g = new THREE.CylinderGeometry(0.152, 0.116, 0.058, 8); g.rotateY(Math.PI / 8); return g; });
    cap.add(mesh(crownGeo, M(o.capColor ?? 0x5b6769, { flat: true }), 0, 0.05, 0));
    cap.add(mesh(G('captop', () => { const g = new THREE.CylinderGeometry(0.138, 0.152, 0.014, 8); g.rotateY(Math.PI / 8); return g; }), M(o.capColor ?? 0x5b6769, { flat: true }), 0, 0.085, 0));
    const visor = mesh(G('visor', () => new THREE.CylinderGeometry(0.142, 0.142, 0.01, 16, 1, false, -Math.PI * 0.42, Math.PI * 0.84)), M(0x3f4a4c), 0, -0.012, 0.0);
    visor.rotation.x = 0.14; cap.add(visor);
    const star = mesh(G('star', () => { const g = new THREE.ExtrudeGeometry(starShape(0.024, 0.01), { depth: 0.006, bevelEnabled: false }); return g; }), M(0xd4161c, { emissive: 0x800000, ei: 0.5 }), 0, 0.047, 0.131, false);
    star.rotation.x = -0.3; cap.add(star);
  }
  _helmet(head, o) {
    const g = G('helmet', () => new THREE.LatheGeometry([new THREE.Vector2(0.001, 0.14), new THREE.Vector2(0.07, 0.132), new THREE.Vector2(0.112, 0.1), new THREE.Vector2(0.128, 0.05), new THREE.Vector2(0.132, 0.0), new THREE.Vector2(0.152, -0.03), new THREE.Vector2(0.158, -0.037), new THREE.Vector2(0.13, -0.02)], 14));
    head.add(mesh(g, M(o.helmet ?? 0x4a4f3e, { roughness: 0.6, metalness: 0.2 }), 0, 0.02, -0.01));
  }
  _redGear(torso, o, R) {
    // 背包（被包，井字捆扎）
    const pack = new THREE.Group(); pack.position.set(0, 0.3, -0.15); torso.add(pack);
    const blanket = M([0x8b8a7a, 0x7d7f73, 0x938d7a][Math.floor(R() * 3)]);
    pack.add(mesh(G('bedroll', () => { const g = new THREE.BoxGeometry(0.3, 0.3, 0.12, 2, 2, 1); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, p.getZ(i) * (1 - 0.25 * (Math.abs(x) / 0.15) * (Math.abs(y) / 0.15))); } g.computeVertexNormals(); return g; }), blanket));
    const st = G('packstrap', () => new THREE.BoxGeometry(0.016, 0.31, 0.13));
    const sth = G('packstraph', () => new THREE.BoxGeometry(0.31, 0.016, 0.13));
    pack.add(mesh(st, M(0x3d3a30), 0.06, 0, 0)); pack.add(mesh(st, M(0x3d3a30), -0.06, 0, 0));
    pack.add(mesh(sth, M(0x3d3a30), 0, 0.06, 0)); pack.add(mesh(sth, M(0x3d3a30), 0, -0.06, 0));
    // 背后斗笠
    if (o.douli ?? R() < 0.55) {
      const d = mesh(G('douli2', () => new THREE.ConeGeometry(0.3, 0.1, 18)), M(0xffffff, { map: TEX.straw }), 0, 0.02, -0.1);
      d.rotation.x = -Math.PI / 2 + 0.12; pack.add(d);
    }
    // 挂着的草鞋
    if (R() < 0.6) { const sa = mesh(G('spare', () => new THREE.BoxGeometry(0.08, 0.2, 0.02)), M(0xffffff, { map: TEX.straw }), 0.1, -0.2, -0.02); sa.rotation.z = 0.2; pack.add(sa); }
    // 搪瓷缸
    const mug = mesh(G('mug', () => new THREE.CylinderGeometry(0.035, 0.035, 0.07, 10)), M(0xe6e2d6, { roughness: 0.4 }), -0.12, -0.2, 0.02); pack.add(mug);
    // 斜挎米袋
    const bag = mesh(G('ricebag', () => { const g = new THREE.TorusGeometry(0.25, 0.042, 6, 22); g.scale(1.06, 1, 0.74); return g; }), M(0xb9ae8e), 0, 0.26, 0);
    bag.rotation.set(0, 0, 0.72); torso.add(bag);
    // 挎包
    const sat = mesh(G('satchel', () => new THREE.BoxGeometry(0.05, 0.13, 0.16)), M(0x8d8466), 0.195, 0.05, 0.02); torso.add(sat);
  }
  _enemyGear(torso, o) {
    const pack = mesh(G('epack', () => new THREE.BoxGeometry(0.28, 0.26, 0.1)), M(0x5a563c), 0, 0.3, -0.14); torso.add(pack);
    for (let i = -1; i <= 1; i++) torso.add(mesh(G('pouch', () => new THREE.BoxGeometry(0.06, 0.05, 0.03)), M(0x4c3a24), i * 0.08, 0.08, 0.115));
  }
  _carryPole(torso) {
    const g = new THREE.Group(); g.position.set(0.12, 0.52, 0); torso.add(g);
    g.add(mesh(G('pole', () => { const q = new THREE.CylinderGeometry(0.02, 0.02, 1.6, 6); q.rotateX(Math.PI / 2); return q; }), M(0x8a6a3a)));
    for (const z of [-0.75, 0.75]) {
      g.add(mesh(G('rope2', () => new THREE.CylinderGeometry(0.004, 0.004, 0.7, 3)), M(0x6a5a3a), 0, -0.35, z));
      g.add(mesh(G('basket', () => new THREE.CylinderGeometry(0.2, 0.15, 0.3, 10)), M(0xa88a50, { map: TEX.straw }), 0, -0.75, z));
    }
    this.pole = g;
  }
  setRifle(mode) {
    if (!this.rifle) {
      const r = new THREE.Group();
      r.add(mesh(G('stock', () => { const g = new THREE.BoxGeometry(0.045, 0.07, 0.75); g.translate(0, 0, -0.1); return g; }), M(0x5b3a1e)));
      r.add(mesh(G('stockbutt', () => { const g = new THREE.BoxGeometry(0.045, 0.12, 0.18); g.translate(0, -0.03, -0.52); return g; }), M(0x5b3a1e)));
      r.add(mesh(G('barrel', () => { const g = new THREE.CylinderGeometry(0.011, 0.011, 0.55, 6); g.rotateX(Math.PI / 2); g.translate(0, 0.025, 0.5); return g; }), M(0x2a2a2a, { metalness: 0.6, roughness: 0.4 })));
      r.add(mesh(G('bolt', () => new THREE.BoxGeometry(0.06, 0.015, 0.015)), M(0x333333, { metalness: 0.6 }), 0.03, 0.045, 0.05));
      this.rifle = r;
    }
    const r = this.rifle; r.parent?.remove(r); this.rifleMode = mode;
    if (mode === 'back') { r.position.set(0.02, 0.28, -0.24); r.rotation.set(Math.PI / 2 - 0.15, 0, 0.6); this.torso.add(r); }
    else if (mode === 'hands') { r.position.set(0, -0.05, 0.05); r.rotation.set(0, 0, 0); this.handR.add(r); }
    else if (mode === 'shoulder') { r.position.set(0, -0.02, 0); r.rotation.set(-Math.PI / 2 + 0.2, 0, 0); this.handR.add(r); }
  }
  giveFlag() {
    const g = new THREE.Group();
    g.add(mesh(G('fpole', () => { const q = new THREE.CylinderGeometry(0.018, 0.018, 2.6, 6); q.translate(0, 1.0, 0); return q; }), M(0x7a5a34)));
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.65, 10, 6), M(0xffffff, { map: TEX.flag, side: THREE.DoubleSide }));
    cloth.position.set(0.5, 1.95, 0); cloth.castShadow = true; g.add(cloth);
    this.flagCloth = cloth; this.flagBase = cloth.geometry.attributes.position.array.slice();
    g.position.set(0, -0.04, 0); g.rotation.set(0.25, 0, 0);
    this.handR.add(g); this.flag = g;
  }

  /** 每帧更新动画。mode: idle/walk/run/carry/crouch/prone/crawl/dead/sit/down/climb/wave/aim/help/hang/cheer/throw */
  update(dt, speed = 0, mode = this.mode) {
    this.mode = mode; this.t += dt;
    const sp = speed;
    const rate = mode === 'run' ? 1.75 : mode === 'crawl' ? 1.3 : mode === 'climb' ? 1.4 : 2.3;
    this.phase += dt * sp * rate;
    const p = this.phase, s = Math.sin(p), c = Math.cos(p), t = this.t;
    const J = {
      hy: 0.9, hx: 0, hz: 0, tx: 0.03 * Math.sin(t * 1.6), ty: 0, tz: 0, nx: 0, ny: 0,
      lx: 0.05, rx: 0.05, lz: 0.1, rz: -0.1, lel: -0.15, rel: -0.15,
      tl: 0, tr: 0, kl: 0.05, kr: 0.05, tzl: 0, tzr: 0,
    };
    const walkAmt = Math.min(1, sp / 1.2);
    switch (mode) {
      case 'walk': case 'carry': case 'run': {
        const run = mode === 'run', A = run ? 0.85 : 0.5 * walkAmt, K = run ? 1.35 : 0.85 * walkAmt;
        J.tl = -A * s; J.tr = A * s;
        J.kl = 0.08 + K * Math.max(0, c); J.kr = 0.08 + K * Math.max(0, -c);
        J.hy = 0.9 - (run ? 0.06 : 0.02) + (run ? 0.05 : 0.025) * Math.abs(c);
        J.tx = run ? 0.28 : 0.07 * walkAmt; J.ty = 0.12 * s * walkAmt;
        J.lx = (run ? 0.8 : 0.45) * s * walkAmt; J.rx = -(run ? 0.8 : 0.45) * s * walkAmt;
        J.lel = run ? -1.2 : -0.35; J.rel = run ? -1.2 : -0.35;
        if (mode === 'carry') { J.tx = 0.5; J.lx = 0.7; J.rx = 0.7; J.lel = -1.4; J.rel = -1.4; J.lz = 0.35; J.rz = -0.35; J.nx = -0.35; }
        if (this.rifleMode === 'hands' && mode !== 'carry') { J.rx = -0.6; J.rel = -1.2; J.lx = -0.9; J.lel = -0.9; J.lz = -0.3; }
        break;
      }
      case 'crouch': J.hy = 0.52; J.tl = -1.4; J.tr = -1.1; J.kl = 2.1; J.kr = 1.9; J.tx = 0.55; J.nx = -0.35; J.lx = -0.5; J.rx = -0.4; J.lel = -1.0; J.rel = -1.0; break;
      case 'prone': J.hy = 0.14; J.hx = Math.PI / 2; J.nx = -0.9; J.lx = -2.7; J.rx = -2.7; J.lz = 0.4; J.rz = -0.4; J.lel = -0.4; J.rel = -0.4; J.tl = 0.05; J.tr = 0.05; J.tzl = 0.12; J.tzr = -0.12; break;
      case 'crawl': J.hy = 0.2; J.hx = Math.PI / 2 - 0.05; J.nx = -1.0; J.lx = -2.3 + 0.55 * s; J.rx = -2.3 - 0.55 * s; J.lz = 0.35; J.rz = -0.35; J.lel = -0.6 - 0.4 * Math.max(0, c); J.rel = -0.6 - 0.4 * Math.max(0, -c);
        J.tl = -0.35 - 0.35 * s; J.tr = -0.35 + 0.35 * s; J.kl = 0.8 + 0.4 * c; J.kr = 0.8 - 0.4 * c; J.tzl = 0.25; J.tzr = -0.25; J.ty = 0.1 * s; break;
      case 'dead': J.hy = 0.12; J.hx = -Math.PI / 2; J.nx = 0.3; J.ny = 0.6; J.lx = -0.3; J.rx = -1.4; J.lz = 1.1; J.rz = -0.6; J.tl = -0.2; J.tr = 0.15; J.kl = 0.5; J.tzl = 0.1; J.tzr = -0.2; break;
      case 'sit': J.hy = 0.36; J.tl = -1.45; J.tr = -1.35; J.kl = 1.5; J.kr = 1.2; J.tx = 0.2; J.lx = -0.6; J.rx = -0.5; J.lel = -0.9; J.rel = -1.0; J.tzl = 0.15; J.tzr = -0.15; break;
      case 'down': J.hy = 0.34; J.tl = -1.3; J.tr = -1.5; J.kl = 1.8; J.kr = 1.6; J.tx = 0.95 + 0.04 * Math.sin(t * 0.8); J.nx = 0.5; J.lx = -0.2; J.rx = -0.1; J.lz = 0.3; J.rz = -0.3; J.lel = -1.4; J.rel = -1.2; break;
      case 'climb': J.hy = 0.9; J.tx = -0.1; J.nx = -0.4; J.lx = -2.7 + 0.45 * s; J.rx = -2.7 - 0.45 * s; J.lel = -0.3; J.rel = -0.3; J.lz = 0.15; J.rz = -0.15;
        J.tl = -0.75 - 0.45 * s; J.tr = -0.75 + 0.45 * s; J.kl = 1.2 + 0.4 * s; J.kr = 1.2 - 0.4 * s; break;
      case 'hang': J.hy = 0.9; J.lx = -2.9; J.rx = -2.9; J.lel = -0.2; J.rel = -0.2; J.tl = -0.3 + 0.2 * Math.sin(t * 2); J.tr = -0.1 - 0.2 * Math.sin(t * 2); J.kl = 0.5; J.kr = 0.4; J.nx = -0.4; break;
      case 'wave': J.rx = -2.6; J.rz = -0.35 + 0.3 * Math.sin(t * 9); J.rel = -0.5; J.nx = -0.1; break;
      case 'cheer': J.rx = -2.9; J.lx = -2.9; J.rz = -0.4; J.lz = 0.4; J.rel = -0.3 - 0.3 * Math.sin(t * 7); J.lel = -0.3 - 0.3 * Math.sin(t * 7 + 1); J.hy = 0.9 + 0.03 * Math.abs(Math.sin(t * 7)); break;
      case 'aim': J.rx = -1.45; J.rel = -0.5; J.lx = -1.5; J.lel = -0.4; J.lz = -0.45; J.rz = 0.1; J.ty = 0.3; J.ny = -0.3; J.tx = 0.08; break;
      case 'help': J.hy = 0.62; J.tx = 0.95; J.tl = -1.2; J.tr = -0.6; J.kl = 1.6; J.kr = 0.9; J.lx = -1.3; J.rx = -1.3; J.lel = -0.2; J.rel = -0.2; J.nx = -0.4; break;
      case 'throw': { const k = this.throwT ?? 0; J.rx = k < 0.5 ? -2.6 + 1.5 * (0.5 - k) : -2.6 + (k - 0.5) * 4; J.rel = -0.4; J.lx = -1.0; J.ty = k < 0.5 ? -0.4 : 0.3; J.tx = 0.1; break; }
      case 'eat': J.hy = 0.36; J.tl = -1.45; J.tr = -1.35; J.kl = 1.5; J.kr = 1.2; J.tx = 0.25; J.rx = -1.0 + 0.3 * Math.sin(t * 3); J.rel = -1.9; J.lx = -0.9; J.lel = -1.4; J.tzl = 0.15; J.tzr = -0.15; J.nx = 0.25; break;
      case 'pull': J.hy = 0.7; J.tx = -0.35; J.tl = -0.9; J.tr = 0.2; J.kl = 1.1; J.kr = 0.4; J.lx = -1.3 + 0.2 * Math.sin(t * 6); J.rx = -1.3 + 0.2 * Math.sin(t * 6); J.lel = -0.3; J.rel = -0.3; break;
      default: break;
    }
    if (this.override) Object.assign(J, this.override);
    const k = 1 - Math.exp(-14 * dt), cur = this.J;
    for (const key in J) cur[key] = cur[key] === undefined ? J[key] : cur[key] + (J[key] - cur[key]) * k;
    this.hips.position.y = cur.hy * 0.933; this.hips.rotation.set(cur.hx, 0, cur.hz);
    this.torso.rotation.set(cur.tx, cur.ty, cur.tz);
    this.neck.rotation.set(cur.nx, cur.ny, 0);
    this.shL.rotation.set(cur.lx, 0, cur.lz); this.shR.rotation.set(cur.rx, 0, cur.rz);
    this.elL.rotation.x = cur.lel; this.elR.rotation.x = cur.rel;
    this.thL.rotation.set(cur.tl, 0, cur.tzl); this.thR.rotation.set(cur.tr, 0, cur.tzr);
    this.knL.rotation.x = cur.kl; this.knR.rotation.x = cur.kr;
    if (this.flagCloth) {
      const pa = this.flagCloth.geometry.attributes.position, b = this.flagBase;
      for (let i = 0; i < pa.count; i++) { const x = b[i * 3] + 0.5; pa.setZ(i, Math.sin(x * 5 - t * 7 + b[i * 3 + 1] * 2) * 0.09 * x); }
      pa.needsUpdate = true; this.flagCloth.geometry.computeVertexNormals();
    }
    // 走动时轻微摆动
    if (this.pole) this.pole.rotation.x = Math.sin(p * 2) * 0.05 * walkAmt;
  }
}

/* ---------------- 自然物（合并几何 + 顶点色，用于实例化） ---------------- */
function paint(g, color, jitter = 0, R = Math.random) {
  g = g.index ? g.toNonIndexed() : g;
  g.deleteAttribute('uv');
  const n = g.attributes.position.count, col = new Float32Array(n * 3), c = new THREE.Color(color);
  for (let i = 0; i < n; i += 3) {
    const j = 1 + (R() - 0.5) * jitter;
    for (let k = 0; k < 3; k++) { col[(i + k) * 3] = c.r * j; col[(i + k) * 3 + 1] = c.g * j; col[(i + k) * 3 + 2] = c.b * j; }
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
function jitterVerts(g, amt, R) {
  const p = g.attributes.position, map = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    let d = map.get(k); if (!d) { d = [(R() - 0.5) * amt, (R() - 0.5) * amt, (R() - 0.5) * amt]; map.set(k, d); }
    p.setXYZ(i, p.getX(i) + d[0], p.getY(i) + d[1], p.getZ(i) + d[2]);
  }
  return g;
}
function finish(list) { const g = mergeGeometries(list); g.computeVertexNormals(); g.userData.shared = true; return g; }
export const VEG = {
  pine(seed = 1, snow = 0) {
    const R = rng(seed), parts = [];
    parts.push(paint(new THREE.CylinderGeometry(0.12, 0.2, 2.2, 6).translate(0, 1.1, 0), 0x4a3322, 0.2, R));
    const tiers = [[1.7, 2.4, 2.1], [1.35, 2.2, 3.3], [1.0, 2.0, 4.4], [0.6, 1.6, 5.4]];
    tiers.forEach(([r, h, y], i) => {
      const g = jitterVerts(new THREE.ConeGeometry(r, h, 7, 1), 0.25, R).translate(0, y, 0);
      parts.push(paint(g, [0x2c4a2a, 0x2f5230, 0x335a32, 0x3a6236][i], 0.25, R));
      if (snow) { const s = new THREE.ConeGeometry(r * 0.75, h * 0.35, 7, 1).translate(0, y + h * 0.3, 0); parts.push(paint(s, 0xf0f4f8, 0.05, R)); }
    });
    return finish(parts);
  },
  broadleaf(seed = 1, tint = 0x4a6a2e) {
    const R = rng(seed), parts = [];
    parts.push(paint(new THREE.CylinderGeometry(0.15, 0.25, 2.6, 6).translate(0, 1.3, 0), 0x4b3624, 0.2, R));
    const c = new THREE.Color(tint);
    for (let i = 0; i < 4; i++) {
      const r = 1.1 + R() * 0.7, g = jitterVerts(new THREE.IcosahedronGeometry(r, 0), 0.3, R);
      g.translate((R() - 0.5) * 1.6, 2.9 + R() * 1.2, (R() - 0.5) * 1.6);
      parts.push(paint(g, c.clone().offsetHSL((R() - 0.5) * 0.04, 0, (R() - 0.5) * 0.08).getHex(), 0.2, R));
    }
    return finish(parts);
  },
  bamboo(seed = 1) {
    const R = rng(seed), parts = [];
    const n = 7 + Math.floor(R() * 5);
    for (let i = 0; i < n; i++) {
      const h = 5 + R() * 4, x = (R() - 0.5) * 1.4, z = (R() - 0.5) * 1.4, lx = (R() - 0.5) * 0.25, lz = (R() - 0.5) * 0.25;
      const g = new THREE.CylinderGeometry(0.045, 0.06, h, 5, 4).translate(0, h / 2, 0);
      const p = g.attributes.position; for (let k = 0; k < p.count; k++) { const y = p.getY(k) / h; p.setX(k, p.getX(k) + x + lx * y * y * h); p.setZ(k, p.getZ(k) + z + lz * y * y * h); }
      parts.push(paint(g, 0x6f8a3a, 0.15, R));
      for (let j = 0; j < 5; j++) {
        const yy = h * (0.55 + j * 0.1), f = (yy / h) ** 2;
        const l = new THREE.ConeGeometry(0.35 + R() * 0.2, 0.9, 4).rotateZ(Math.PI / 2 + (R() - 0.5)).rotateY(R() * 6.28).translate(x + lx * f * h, yy, z + lz * f * h);
        parts.push(paint(l, R() < 0.5 ? 0x4f7a2c : 0x5d8a34, 0.2, R));
      }
    }
    return finish(parts);
  },
  bush(seed = 1, tint = 0x3e5a28) {
    const R = rng(seed), parts = [];
    for (let i = 0; i < 3; i++) { const g = jitterVerts(new THREE.IcosahedronGeometry(0.5 + R() * 0.4, 0), 0.2, R).translate((R() - 0.5) * 0.8, 0.35 + R() * 0.2, (R() - 0.5) * 0.8); parts.push(paint(g, new THREE.Color(tint).offsetHSL(0, 0, (R() - 0.5) * 0.1).getHex(), 0.2, R)); }
    return finish(parts);
  },
  rock(seed = 1, color = 0x77736a) {
    const R = rng(seed);
    const g = jitterVerts(new THREE.DodecahedronGeometry(1, 0), 0.45, R); g.scale(1, 0.7, 1);
    return finish([paint(g, color, 0.18, R)]);
  },
  tussock(seed = 1) { // 草墩
    const R = rng(seed), parts = [];
    parts.push(paint(jitterVerts(new THREE.CylinderGeometry(0.45, 0.55, 0.35, 7), 0.1, R).translate(0, 0.1, 0), 0x5a5a30, 0.2, R));
    for (let i = 0; i < 14; i++) {
      const a = R() * 6.28, r = R() * 0.4, h = 0.5 + R() * 0.5;
      const b = new THREE.ConeGeometry(0.06, h, 3).translate(0, h / 2, 0).rotateX((R() - 0.5) * 0.6).rotateZ((R() - 0.5) * 0.6).translate(Math.cos(a) * r, 0.25, Math.sin(a) * r);
      parts.push(paint(b, [0x8a8a3a, 0x7a8a38, 0x9a9048][Math.floor(R() * 3)], 0.2, R));
    }
    return finish(parts);
  },
  reed(seed = 1) {
    const R = rng(seed), parts = [];
    for (let i = 0; i < 9; i++) { const h = 1 + R() * 0.8; const b = new THREE.ConeGeometry(0.03, h, 3).translate(0, h / 2, 0).rotateX((R() - 0.5) * 0.4).rotateZ((R() - 0.5) * 0.4).translate((R() - 0.5) * 0.6, 0, (R() - 0.5) * 0.6); parts.push(paint(b, 0x7a8040, 0.25, R)); }
    return finish(parts);
  },
};
export function vegMat() { return M(0xffffff, { vc: true, flat: true, roughness: 0.95 }); }

/** 实例化散布。items: [{x,y,z,s,ry,tint?}] */
export function instanced(geo, mat, items, { shadow = true, receive = true } = {}) {
  const im = new THREE.InstancedMesh(geo, mat, Math.max(1, items.length));
  const o = new THREE.Object3D(), col = new THREE.Color();
  items.forEach((it, i) => {
    o.position.set(it.x, it.y, it.z); o.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0);
    const s = it.s || 1; o.scale.set(it.sx || s, it.sy || s, it.sz || s); o.updateMatrix();
    im.setMatrixAt(i, o.matrix);
    if (it.tint !== undefined) { col.set(it.tint); im.setColorAt(i, col); }
  });
  im.count = items.length;
  im.castShadow = shadow; im.receiveShadow = receive;
  im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
  return im;
}

/* ---------------- 建筑 ---------------- */
export function curvedRoof(len, halfW, rise, over, mat, upturn = 0.28) {
  const g = new THREE.Group(), L = len + over * 2;
  for (const sd of [-1, 1]) {
    const pg = new THREE.PlaneGeometry(L, 1, 8, 8), p = pg.attributes.position, uv = pg.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const zz = p.getX(i), u = 0.5 - p.getY(i); // u:0 屋脊 → 1 屋檐
      const e = Math.abs(zz) / (L / 2);
      const x = sd * u * (halfW + over), y = rise * Math.pow(1 - u, 1.5) + upturn * Math.pow(e, 3) * Math.pow(u, 3);
      p.setXYZ(i, x, y, zz);
      uv.setXY(i, zz * 0.9, u * (halfW + over) * 0.9);
    }
    pg.computeVertexNormals();
    const m = new THREE.Mesh(pg, mat); m.castShadow = true; m.receiveShadow = true;
    m.material.side = THREE.DoubleSide;
    g.add(m);
  }
  // 屋脊
  const ridge = mesh(new THREE.BoxGeometry(0.22, 0.22, L * 0.96), M(0x2e3033), 0, rise + 0.05, 0); g.add(ridge);
  for (const z of [-1, 1]) { const tip = mesh(new THREE.ConeGeometry(0.1, 0.5, 5), M(0x2e3033), 0, rise + 0.28, z * L * 0.48); tip.rotation.x = -z * 0.9; g.add(tip); }
  return g;
}
/** 南方民居：白墙青瓦，木门木窗 */
export function house(o = {}) {
  texInit();
  const w = o.w ?? 7, d = o.d ?? 5, h = o.h ?? 3.2;
  const g = new THREE.Group();
  const wallTex = TEX.plaster;
  const wall = M(o.wall ?? 0xffffff, { map: o.mud ? null : wallTex });
  const wallMesh = mesh(new THREE.BoxGeometry(w, h, d), o.mud ? M(0xa88660) : wall, 0, h / 2, 0); g.add(wallMesh);
  g.add(mesh(new THREE.BoxGeometry(w + 0.1, 0.5, d + 0.1), M(0x6e6a62, { map: TEX.stone }), 0, 0.25, 0));
  // 山墙
  const rise = o.rise ?? 1.8;
  const gs = new THREE.Shape(); gs.moveTo(-d / 2, 0); gs.lineTo(0, rise * 0.92); gs.lineTo(d / 2, 0);
  const gg = new THREE.ShapeGeometry(gs);
  for (const sx of [-1, 1]) { const m = mesh(gg, o.mud ? M(0xa88660, { side: THREE.DoubleSide }) : M(0xe6e0d2, { side: THREE.DoubleSide }), sx * w / 2, h, 0); m.rotation.y = Math.PI / 2; g.add(m); }
  const roof = curvedRoof(w, d / 2, rise, 0.7, M(0xffffff, { map: TEX.tile, roughness: 0.8 }));
  roof.rotation.y = Math.PI / 2; roof.position.y = h; g.add(roof);
  // 门
  const doorM = M(0xffffff, { map: TEX.wood });
  g.add(mesh(new THREE.BoxGeometry(1.2, 2.1, 0.12), doorM, 0, 1.05 + 0.15, d / 2 + 0.02));
  g.add(mesh(new THREE.BoxGeometry(1.5, 0.15, 0.2), M(0x4a3020), 0, 2.35, d / 2 + 0.05));
  // 窗（夜里发光）
  const winM = o.lit ? M(0x2a1a08, { emissive: 0xffa040, ei: 1.3 }) : M(0x1e1a16);
  for (const sx of [-1, 1]) {
    g.add(mesh(new THREE.BoxGeometry(0.9, 0.8, 0.1), winM, sx * w * 0.3, 1.9, d / 2 + 0.02));
    for (let i = -1; i <= 1; i++) g.add(mesh(new THREE.BoxGeometry(0.05, 0.8, 0.14), M(0x3a2818), sx * w * 0.3 + i * 0.25, 1.9, d / 2 + 0.03));
    g.add(mesh(new THREE.BoxGeometry(1.0, 0.06, 0.16), M(0x3a2818), sx * w * 0.3, 1.9, d / 2 + 0.03));
  }
  // 对联 / 标语
  if (o.couplet) for (const sx of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.28, 1.5, 0.02), M(0xb81c1c), sx * 0.85, 1.3, d / 2 + 0.03));
  g.userData.box = { w: w + 0.2, d: d + 0.2 };
  return g;
}
/** 陕北窑洞门脸 */
export function yaodong(o = {}) {
  const g = new THREE.Group(), w = o.w ?? 3.2, h = o.h ?? 3.4;
  const face = new THREE.Shape(); face.moveTo(-w / 2 - 0.5, 0); face.lineTo(-w / 2 - 0.5, h + 0.8); face.lineTo(w / 2 + 0.5, h + 0.8); face.lineTo(w / 2 + 0.5, 0); face.lineTo(w / 2, 0); face.lineTo(w / 2, h - w / 2); face.absarc(0, h - w / 2, w / 2, 0, Math.PI, false); face.lineTo(-w / 2, 0); face.closePath();
  g.add(mesh(new THREE.ExtrudeGeometry(face, { depth: 0.4, bevelEnabled: false }), M(0xb89a70), 0, 0, 0));
  const inner = new THREE.Shape(); inner.moveTo(-w / 2, 0); inner.lineTo(-w / 2, h - w / 2); inner.absarc(0, h - w / 2, w / 2, Math.PI, 0, true); inner.lineTo(w / 2, 0); inner.closePath();
  const win = mesh(new THREE.ShapeGeometry(inner), o.lit ? M(0x3a2a18, { emissive: 0xffb050, ei: 0.9 }) : M(0x5a4430), 0, 0, 0.1); g.add(win);
  // 窗棂格
  for (let i = -3; i <= 3; i++) g.add(mesh(new THREE.BoxGeometry(0.04, h - 0.2, 0.06), M(0x6a4a2a), i * w / 7, (h - 0.2) / 2, 0.14));
  for (let j = 1; j < 6; j++) g.add(mesh(new THREE.BoxGeometry(w, 0.04, 0.06), M(0x6a4a2a), 0, j * h / 6.5, 0.14));
  g.add(mesh(new THREE.BoxGeometry(0.9, 1.9, 0.08), M(0x5a3a22), -w * 0.25, 0.95, 0.17));
  // 窗花（红）
  for (let k = 0; k < 4; k++) g.add(mesh(new THREE.BoxGeometry(0.25, 0.25, 0.02), M(0xc01818, { emissive: 0x300000 }), w * 0.12 + (k % 2) * 0.5, 1.6 + Math.floor(k / 2) * 0.6, 0.18));
  return g;
}
/** 灯笼 */
export function lantern(red = true) {
  const g = new THREE.Group();
  g.add(mesh(G('lanternBody', () => { const q = new THREE.SphereGeometry(0.22, 12, 8); q.scale(1, 0.85, 1); return q; }), M(red ? 0xb01818 : 0xd8c090, { emissive: red ? 0xff3010 : 0xffc060, ei: 1.6 }), 0, 0, 0, false));
  g.add(mesh(G('lanternCap', () => new THREE.CylinderGeometry(0.1, 0.1, 0.05, 8)), M(0x222222), 0, 0.2, 0, false));
  g.add(mesh(G('lanternCap', () => new THREE.CylinderGeometry(0.1, 0.1, 0.05, 8)), M(0x222222), 0, -0.2, 0, false));
  g.add(mesh(G('tassel', () => new THREE.CylinderGeometry(0.02, 0.04, 0.2, 5)), M(0xd8a020), 0, -0.32, 0, false));
  return g;
}
/** 木船（浮桥用） */
export function boat(len = 6, wid = 1.6) {
  texInit();
  const g = new THREE.Group();
  const hull = new THREE.BoxGeometry(wid, 0.7, len, 1, 1, 6);
  const p = hull.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i) / (len / 2), y = p.getY(i);
    const taper = 1 - Math.pow(Math.abs(z), 3) * 0.75;
    p.setX(i, p.getX(i) * taper * (y < 0 ? 0.75 : 1));
    p.setY(i, y + Math.pow(Math.abs(z), 2.5) * 0.35);
  }
  hull.computeVertexNormals();
  g.add(mesh(hull, M(0xffffff, { map: TEX.wood }), 0, 0.1, 0));
  g.add(mesh(new THREE.BoxGeometry(wid * 0.9, 0.05, len * 0.8), M(0x3a2818), 0, 0.42, 0));
  return g;
}
/** 双翼飞机（国民党空军） */
export function biplane() {
  texInit();
  const g = new THREE.Group(), body = M(0x6d7358, { roughness: 0.6 }), dark = M(0x2a2a2a);
  const fus = new THREE.CylinderGeometry(0.45, 0.2, 7, 8); fus.rotateX(Math.PI / 2); g.add(mesh(fus, body, 0, 0, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.55, 0.5, 0.8, 10).rotateX(Math.PI / 2), dark, 0, 0, 3.6));
  for (const y of [-0.4, 1.1]) g.add(mesh(new THREE.BoxGeometry(10, 0.12, 1.6), body, 0, y, 0.8));
  for (const x of [-3.5, -1.2, 1.2, 3.5]) g.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.5), dark, x, 0.35, 0.8));
  g.add(mesh(new THREE.BoxGeometry(3.4, 0.1, 1), body, 0, 0.1, -3.2));
  g.add(mesh(new THREE.BoxGeometry(0.1, 1.2, 1), body, 0, 0.6, -3.3));
  const prop = mesh(new THREE.BoxGeometry(2.6, 0.18, 0.05), dark, 0, 0, 4.05); g.add(prop); g.userData.prop = prop;
  for (const x of [-4, 4]) { const r = mesh(new THREE.CircleGeometry(0.55, 16), M(0xffffff, { map: TEX.roundel, side: THREE.DoubleSide }), x, 1.17, 0.8); r.rotation.x = -Math.PI / 2; g.add(r); }
  g.add(mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.12, 10).rotateZ(Math.PI / 2), dark, 0.8, -1.3, 1.4));
  g.add(mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.12, 10).rotateZ(Math.PI / 2), dark, -0.8, -1.3, 1.4));
  g.scale.setScalar(1.2);
  return g;
}
/** 飘动的红旗 */
export function flagPole(h = 5, enemy = false) {
  texInit();
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.04, 0.05, h, 6).translate(0, h / 2, 0), M(0x6a4a2a)));
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.15, 12, 8), M(0xffffff, { map: enemy ? TEX.enemyFlag : TEX.flag, side: THREE.DoubleSide }));
  cloth.position.set(0.9, h - 0.65, 0); cloth.castShadow = true; g.add(cloth);
  const base = cloth.geometry.attributes.position.array.slice();
  g.userData.update = (t) => {
    const pa = cloth.geometry.attributes.position;
    for (let i = 0; i < pa.count; i++) { const x = base[i * 3] + 0.9; pa.setZ(i, Math.sin(x * 3.5 - t * 5 + base[i * 3 + 1]) * 0.14 * x); }
    pa.needsUpdate = true; cloth.geometry.computeVertexNormals();
  };
  return g;
}
export function crate(w = 0.8, h = 0.6, d = 0.6) {
  texInit();
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(w, h, d), M(0xffffff, { map: TEX.wood }), 0, h / 2, 0));
  for (const x of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.06, h + 0.02, d + 0.02), M(0x3a2818), x * (w / 2 - 0.05), h / 2, 0));
  return g;
}
export function sack() {
  const g = new THREE.SphereGeometry(0.35, 8, 6); g.scale(1, 0.6, 0.75);
  return mesh(G('sack', () => g), M(0xb8a47a), 0, 0.2, 0);
}
/** 篝火模型（木柴+石圈），火焰粒子另加 */
export function firepit() {
  const g = new THREE.Group();
  for (let i = 0; i < 5; i++) { const l = mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.9, 5), M(0x3a2414), 0, 0.12, 0); l.rotation.set(Math.PI / 2 - 0.35, i / 5 * Math.PI * 2, 0); l.position.set(Math.cos(i / 5 * 6.28) * 0.2, 0.15, Math.sin(i / 5 * 6.28) * 0.2); g.add(l); }
  for (let i = 0; i < 9; i++) g.add(mesh(G('fstone', () => new THREE.DodecahedronGeometry(0.14, 0)), M(0x55524c), Math.cos(i / 9 * 6.28) * 0.55, 0.06, Math.sin(i / 9 * 6.28) * 0.55));
  g.add(mesh(new THREE.CircleGeometry(0.45, 12).rotateX(-Math.PI / 2), M(0x1a0c04, { emissive: 0xff4010, ei: 0.8 }), 0, 0.03, 0, false));
  return g;
}
/** 锅 */
export function pot() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.SphereGeometry(0.35, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), M(0x222222, { metalness: 0.5, roughness: 0.5, side: THREE.DoubleSide }), 0, 0.5, 0));
  for (let i = 0; i < 3; i++) { const l = mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.3), M(0x4a3020), Math.cos(i * 2.1) * 0.4, 0.55, Math.sin(i * 2.1) * 0.4); l.rotation.set(Math.sin(i * 2.1) * 0.35, 0, -Math.cos(i * 2.1) * 0.35); g.add(l); }
  return g;
}
export { mesh, G };
