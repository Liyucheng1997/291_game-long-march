// 角色：蒙皮骨骼、步态与姿势动画、逆向运动学持枪、细节层级
import { THREE, rng, camera, Q } from './core.js';
import { Kit, uberMat, surface, kitMat } from './kit.js';
import { BONES, B, DIM, ARM_A, bodyGeo, headGeo, FACE0 } from './body.js';
import { gunGeo } from './arms.js';

const SKINS = [[0.68, 0.43, 0.29], [0.60, 0.365, 0.235], [0.74, 0.49, 0.345], [0.54, 0.32, 0.205], [0.64, 0.40, 0.265]];
const RED = [0x59676b, 0x626d6a, 0x546268, 0x68706a, 0x4f5d61, 0x6c7170];
const V3 = THREE.Vector3;
/* 每位战友自己的脸 */
export const FACES = {
  shigen: { age: 0.12, gaunt: 0.3, child: 0.35, jawW: 0.94, eye: 1.05, seed: 3 },
  zhou: { age: 1, gaunt: 0.95, faceW: 0.99, noseW: 1.12, noseL: 1.08, brow: 1.4, beard: 1, eye: 0.88, lip: 0.85, hairC: 0x4a4744, seed: 11 },
  liu: { age: 0.45, gaunt: 0, faceW: 1.09, jawW: 1.18, noseW: 1.2, noseB: 0.4, lip: 1.2, beard: 0.5, seed: 23 },
  chen: { age: 0, gaunt: 0.05, child: 1, faceW: 0.98, jawW: 0.86, noseW: 0.9, noseL: 0.88, eye: 1.12, seed: 37 },
  huang: { age: 0.3, gaunt: 0.6, faceW: 0.95, jawW: 0.88, noseW: 0.9, noseL: 1.05, noseB: 1.5, brow: 0.7, eye: 0.96, seed: 41 },
  zhao: { age: 0.45, gaunt: 0.35, faceW: 1.06, jawW: 1.2, noseW: 1.15, brow: 1.7, beard: 0.7, eye: 0.92, seed: 53 },
  he: { age: 0.12, gaunt: 0.25, child: 0.45, faceW: 1.0, jawW: 0.95, noseW: 1.05, eye: 1.0, lip: 1.1, seed: 67 },
};
const POOL = [
  { age: 0.3, gaunt: 0.5, seed: 2 }, { age: 0.2, gaunt: 0.2, faceW: 1.05, noseW: 1.1, jawW: 1.08, seed: 5 }, { age: 0.55, gaunt: 0.75, noseL: 1.06, brow: 1.3, beard: 0.6, seed: 8 }, { age: 0.1, gaunt: 0.15, child: 0.6, seed: 13 }, { age: 0.4, gaunt: 0.65, faceW: 0.95, jawW: 0.92, noseB: 1.3, beard: 0.35, seed: 17 },
];
const FEM = [{ female: 1, age: 0.45, gaunt: 0.2, jawW: 0.88, noseW: 0.9, seed: 4 }, { female: 1, age: 0.95, gaunt: 0.8, jawW: 0.9, lip: 0.8, hairC: 0x8a8680, seed: 9 }];
const face = (f) => ({ ...FACE0, ...f });

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
const sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const bump = (p, c, w) => { let d = Math.abs(p - c); d = Math.min(d, 1 - d); return d > w * 2 ? 0 : Math.pow(Math.cos(Math.min(1, d / (w * 2)) * Math.PI / 2), 2); };
const _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler();

function basis(m, a, b) { const x = _a.copy(a).normalize(); const y = _b.copy(b).addScaledVector(x, -b.dot(x)).normalize(); const z = _c.crossVectors(x, y); return m.makeBasis(x, y, z); }

export class Soldier {
  constructor(o = {}) {
    const R = rng(o.seed ?? Math.floor(Math.random() * 1e9)); this.o = o;
    const kind = this.kind = o.kind || 'red', soldier = kind === 'red' || kind === 'enemy';
    const s = this.scale = (o.scale ?? (kind === 'red' ? 0.97 + R() * 0.07 : kind === 'woman' ? 0.93 + R() * 0.04 : 0.99 + R() * 0.06));
    const root = this.root = new THREE.Group(), body = this.body = new THREE.Group(); const wd = this.width = (o.width ?? 0.94) * s; body.scale.set(wd, s, wd * 1.02); root.add(body);
    // 骨架
    const bn = this.bn = {}; const list = BONES.map(k => { const b = new THREE.Bone(); b.name = k; bn[k] = b; return b; });
    const link = (p, c, x, y, z) => { bn[c].position.set(x, y, z); (p ? bn[p] : body).add(bn[c]); };
    link(null, 'hips', 0, DIM.hipY, 0); link('hips', 'spine', 0, DIM.spine, 0); link('spine', 'chest', 0, DIM.chest, 0); link('chest', 'neck', 0, DIM.neck, -0.010); link('neck', 'head', 0, DIM.head, 0.012);
    for (const [S, sg] of [['L', 1], ['R', -1]]) { link('chest', 'sh' + S, sg * DIM.shX, DIM.shY, -0.004); link('sh' + S, 'el' + S, 0, -DIM.ua, 0); link('el' + S, 'hand' + S, 0, -DIM.fa, 0); link('hips', 'th' + S, sg * DIM.thX, DIM.thY, 0); link('th' + S, 'kn' + S, 0, -DIM.th, 0); link('kn' + S, 'ft' + S, 0, -DIM.sh, 0); bn['sh' + S].rotation.z = sg * ARM_A; }
    // 绑定姿势的逆矩阵（每个角色都一样，按未缩放骨架计算）
    if (!Soldier.inv) { const old = body.scale.clone(); body.scale.setScalar(1); root.updateMatrixWorld(true); Soldier.inv = list.map(b => b.matrixWorld.clone().invert()); body.scale.copy(old); }
    const skel = new THREE.Skeleton(list, Soldier.inv);
    // 头部网格以头骨为原点：额外一套逆矩阵
    if (!Soldier.invH) { const off = new THREE.Matrix4().makeTranslation(0, DIM.hipY + DIM.spine + DIM.chest + DIM.neck + DIM.head, 0.002); Soldier.invH = Soldier.inv.map(m => m.clone().multiply(off)); }
    const skelH = new THREE.Skeleton(list, Soldier.invH);
    // 外观
    const c = o.uniform ?? (kind === 'red' ? RED[Math.floor(R() * RED.length)] : kind === 'enemy' ? 0x7a7250 : kind === 'tibetan' ? 0x5a3524 : kind === 'woman' ? [0x3a5276, 0x5a6a7c, 0x4a4658][Math.floor(R() * 3)] : [0x3b4f6e, 0x4d5866, 0x5c5548, 0x34435c][Math.floor(R() * 4)]);
    const sk = SKINS[Math.floor(R() * SKINS.length)], cloth = new THREE.Color(c).multiplyScalar(1.05), skinC = o.skin !== undefined ? new THREE.Color(o.skin) : new THREE.Color().setRGB(...sk);
    const mat = this.mat = uberMat({ self: true, own: true, cloth, skin: skinC, dirt: o.dirt ?? (kind === 'red' ? 0.75 : 0.5), wet: o.wet ?? 0, frost: o.frost ?? 0 }); this.u = mat.userData.u;
    const v = Math.floor(R() * 3), g = this.gear = {};
    if (kind === 'red') { Object.assign(g, { v }, o.gear ?? [{ pack: 1, rice: 1, pouch: 0 }, { pack: 1, satchel: 1 }, { pack: 1, bandolier: 1, satchel: 1 }][v]); if (o.gear === undefined && (o.douli ?? R() < 0.45)) g.douli = 1; }
    if (kind === 'enemy') Object.assign(g, o.gear ?? { pouch: 1, pack: 1 });
    if (kind === 'woman' && o.apron) g.apron = o.apron;
    for (const k in g) if (!g[k]) delete g[k];
    const fp = o.face ? (typeof o.face === 'string' ? FACES[o.face] : o.face) : kind === 'woman' ? FEM[(o.old ?? R() < 0.4) ? 1 : 0] : kind === 'villager' && R() < 0.5 ? POOL[2] : POOL[Math.floor(R() * POOL.length)];
    this.face = face(fp); if (kind === 'woman') this.face.scarfC = o.scarfColor ?? 0x2f4a72;
    this.hat = o.hat === 'none' ? null : kind === 'red' ? (o.cap === false ? null : 'cap') : kind === 'enemy' ? 'helmet' : kind === 'woman' ? (o.scarf === false ? null : 'scarf') : kind === 'tibetan' ? 'fur' : (o.hat ?? (R() < 0.5 ? 'douli' : 'towel'));
    if (this.hat === 'towel' && o.region === undefined) this.hat = 'douli';
    this.lod = 1; const mk = (geo, sk2) => { const m = new THREE.SkinnedMesh(geo, mat); m.bind(sk2, new THREE.Matrix4()); m.castShadow = m.receiveShadow = true; m.boundingSphere = new THREE.Sphere(new V3(0, 0.9, 0), 1.7); body.add(m); m.userData.soldier = this; return m; };
    this.mBody = mk(bodyGeo(kind, g, 1), skel); this.mHead = mk(headGeo(this.face, this.hat, 1), skelH);
    // bindMatrix 相对 mesh 自身：mesh 与骨架同在 body 下，用附着模式
    // 兼容旧接口的关节名
    this.hips = bn.hips; this.spine = bn.spine; this.torso = this.chest = bn.chest; this.neck = bn.neck; this.head = bn.head;
    for (const k of ['shL', 'elL', 'handL', 'shR', 'elR', 'handR', 'thL', 'knL', 'thR', 'knR', 'ftL', 'ftR']) this[k] = bn[k];
    this.rifle = null; this.rifleMode = null;
    if (o.rifle !== false && soldier) this.setRifle(o.rifleMode || 'back');
    if (o.flag) this.giveFlag(); if (o.basket) this.carryPole();
    this.phase = R() * 10; this.t = R() * 10; this.mode = 'idle'; this.cad = 0.94 + R() * 0.12; this.J = {}; this.lodT = R() * 0.3; this.skip = 0; this.accDt = 0; this.look = null;
    this.idleV = R(); this.near = o.near ?? 1;
  }
  setLod(l) { if (l === this.lod) return; this.lod = l; this.mBody.geometry = bodyGeo(this.kind, this.gear, l); this.mHead.geometry = headGeo(this.face, this.hat, l); this.mBody.castShadow = this.mHead.castShadow = true; }
  prewarm() { bodyGeo(this.kind, this.gear, 0); headGeo(this.face, this.hat, 0); }
  setFrost(f) { this.u.uFrost.value = f; }
  setWet(w) { this.u.uWet.value = w; }
  setRifle(mode, type) {
    if (!this.rifle) { this.gunType = type ?? this.o.gun ?? (this.kind === 'enemy' ? 'kar' : 'hanyang'); this.rifle = new THREE.Mesh(gunGeo(this.gunType), kitMat()); this.rifle.castShadow = this.rifle.receiveShadow = true; }
    const r = this.rifle; r.parent?.remove(r); this.rifleMode = mode;
    if (mode === 'none') return;
    this.chest.add(r); const pk = this.gear.pack;
    if (mode === 'back') { r.position.set(-0.135, 0.16, pk ? -0.205 : -0.165); r.rotation.set(-Math.PI / 2 + 0.07, 0, 0); r.rotation.order = 'YXZ'; r.rotation.y = 0.10; if (pk) { r.position.set(-0.185, 0.14, -0.16); } }
  }
  giveFlag() {
    const g = new THREE.Group(), k = new Kit(4); k.cyl(0.016, 0.019, 2.9, { c: 0x6a4a28, l: 'wood', seg: 8 }, 0, 0.85, 0); k.lathe([[0, 0.16], [0.012, 0.10], [0.026, 0.05], [0.012, 0.02], [0.016, 0]], { c: 0xb08a38, l: 'metal', m: 0.9, r: 0.35, seg: 10 }, 0, 2.3, 0); const p = k.mesh(); g.add(p);
    this.flagObj = flagCloth(1.25, 0.82, 'red'); this.flagObj.mesh.position.set(0.012, 1.86, 0); g.add(this.flagObj.mesh); this.flag = g; this.chest.add(g);
  }
  carryPole() {
    const k = new Kit(9); k.add(surface((u, v) => { const a = u * Math.PI * 2, z = (v - 0.5) * 1.75, y = -z * z * 0.085; return [Math.sin(a) * 0.022, y + Math.cos(a) * 0.013, z]; }, 8, 20, true), { c: 0xa07838, l: 'wood', g: 2, r: 0.55 });
    const g = new THREE.Group(); g.add(k.mesh()); this.loads = [];
    for (const z of [-0.80, 0.80]) { const q = new Kit(Math.round(z * 10) + 20), L = new THREE.Group(); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.78; q.tube([[0, 0, 0], [Math.cos(a) * 0.09, -0.30, Math.sin(a) * 0.09], [Math.cos(a) * 0.21, -0.56, Math.sin(a) * 0.21]], 0.0045, { c: 0x7a6236, l: 'straw', seg: 4 }); }
      q.add(surface((u, v) => { const a = -u * Math.PI * 2, r = 0.155 + 0.075 * Math.pow(v, 0.7) + 0.003 * Math.sin(u * 200) * Math.sin(v * 40); return [Math.sin(a) * r, -0.84 + v * 0.28, Math.cos(a) * r]; }, 48, 10, true), { c: 0xa07c40, l: 'straw' }); q.add(surface((u, v) => { const a = u * Math.PI * 2, r = 0.15 + 0.07 * v; return [Math.sin(a) * r, -0.83 + v * 0.27, Math.cos(a) * r]; }, 32, 3, true), { c: 0x5a4422, l: 'straw' }); q.cyl(0.155, 0.155, 0.01, { c: 0x6a5228, l: 'straw' }, 0, -0.84, 0); q.add(new THREE.TorusGeometry(0.232, 0.010, 6, 40).rotateX(Math.PI / 2), { c: 0x8a6830, l: 'straw' }, 0, -0.56, 0);
      for (let i = 0; i < 5; i++) q.box(0.14 + q.R() * 0.05, 0.11, 0.10, { c: [0x6a4a2a, 0x7a7058, 0x4a4a44, 0x8a7a50][i % 4], l: i % 2 ? 'canvas' : 'wood', b: 0.012 }, (q.R() - 0.5) * 0.18, -0.70 + (i > 2 ? 0.13 : 0), (q.R() - 0.5) * 0.18, 0, q.R() * 3, 0);
      L.add(q.mesh()); L.position.set(0, -0.054, z); g.add(L); this.loads.push(L); }
    this.pole = g; g.position.set(-0.10, 0.375, -0.02); this.chest.add(g);
  }
  _carryPole() { this.carryPole(); }

  /** 胸腔坐标系内的双骨 IK；pole 为肘的朝向 */
  arm(S, x, y, z, px, py, pz, w = 1) {
    const sg = S === 'L' ? 1 : -1, sh = this.bn['sh' + S], el = this.bn['el' + S], L1 = DIM.ua, L2 = DIM.fa; _d.set(x, y, z).sub(sh.position); let d = clamp(_d.length(), 0.12, L1 + L2 - 0.004);
    const ce = clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1), be = Math.PI - Math.acos(ce); // 肘弯角
    const v0 = new V3(0, -L1 - L2 * Math.cos(be), L2 * Math.sin(be)), e0 = new V3(0, -1, 0); basis(_m1, v0, e0); basis(_m2, _d.normalize(), new V3(px, py, pz)); _m2.multiply(_m1.transpose()); _q.setFromRotationMatrix(_m2);
    if (w >= 1) { sh.quaternion.copy(_q); el.rotation.set(-be, 0, 0); } else { sh.quaternion.slerp(_q, w); _q2.setFromEuler(_e.set(-be, 0, 0)); el.quaternion.slerp(_q2, w); }
  }

  /** 每帧更新动画。mode: idle/walk/run/carry/crouch/prone/crawl/dead/sit/down/climb/wave/aim/help/hang/cheer/throw/eat/pull/write */
  update(dt, speed = 0, mode = this.mode) {
    // 细节层级
    this.lodT -= dt; const wp = this.root.position;
    if (this.lodT <= 0) { this.lodT = 0.2 + Math.random() * 0.15; const p = this.root.getWorldPosition(_a), d = camera.position.distanceTo(p) / (Q.p.lod * (this.near ?? 1)) / (this.root.scale.x > 1.5 ? this.root.scale.x : 1); this.dist = d; this.setLod(d < 9 + (this.lod === 0 ? 1 : 0) ? 0 : d < 32 + (this.lod === 1 ? 2 : 0) ? 1 : 2); }
    this.mode = mode; this.t += dt;
    const sp = speed, stride = (0.98 + 0.36 * sp) * this.scale; this.phase += dt * sp * 2 * Math.PI / Math.max(0.6, mode === 'crawl' || mode === 'climb' ? 0.9 : stride) * 1;
    if (this.lod === 2 && !this.force) { this.accDt += dt; if (++this.skip % 3) return; dt = this.accDt; this.accDt = 0; }
    const t = this.t, ph = (((this.phase / (2 * Math.PI)) % 1) + 1) % 1, s = Math.sin(ph * 2 * Math.PI), c = Math.cos(ph * 2 * Math.PI), br = Math.sin(t * 1.5 + this.idleV * 6);
    const T = { hy: 0, hp: 0, hyaw: 0, hr: 0, tx: 0.03 + 0.012 * br, ty: 0, tz: 0, cx: 0.0, nx: -0.02, ny: 0.10 * Math.sin(t * 0.37 + this.idleV * 9), nz: 0,
      lx: 0.03, ly: 0, lz: 0.14, rx: 0.03, ry: 0, rz: -0.14, le: -0.20, re: -0.20, tl: -0.03, tr: 0.03, kl: 0.06, kr: 0.05, al: 0, ar: 0, zl: 0.05, zr: -0.05, gnd: 1, lift: 0, sx: 0 };
    let ik = null; const hands = this.rifleMode === 'hands', wk = sm(0, 1.0, sp), rn = mode === 'run' ? Math.max(0.6, sm(1.8, 4.4, sp)) : sm(2.4, 5, sp) * 0.8;
    const gait = () => {
      const leg = (p) => { const A = lerp(0.40, 0.62, rn) * wk; const h = -(A * Math.cos(p * 2 * Math.PI) + lerp(0.03, 0.12, rn) * wk + lerp(0, 0.22, rn) * bump(p, 0.86, 0.14)); const k = 0.05 + (lerp(0.20, 0.42, rn) * bump(p, 0.14, 0.10) + lerp(1.0, 1.55, rn) * bump(p, 0.72, 0.135)) * wk; const f = -(h + k) + (lerp(0.55, 0.8, rn) * bump(p, 0.62, 0.09) - 0.28 * bump(p, 0.0, 0.07)) * wk + (p > 0.68 && p < 0.98 ? (h + k) * 0.55 * wk : 0); return [h, k, clamp(f, -0.75, 0.75)]; };
      [T.tl, T.kl, T.al] = leg(ph); [T.tr, T.kr, T.ar] = leg((ph + 0.5) % 1);
      T.lift = 0.045 * rn * Math.max(0, -Math.cos(ph * 4 * Math.PI + 0.6)) * wk; T.hr = 0.045 * s * wk; T.sx = 0.018 * s * wk; T.hyaw = -0.10 * c * wk; T.ty = 0.16 * c * wk; T.tx = lerp(0.07, 0.24, rn) * wk + 0.02; T.cx = 0.03; T.nx = -lerp(0.04, 0.16, rn) * wk; T.ny *= 0.4;
      const Aa = lerp(0.42, 0.72, rn) * wk; T.lx = Aa * c * 1 + 0.02; T.rx = -Aa * c + 0.02; T.le = -lerp(0.28, 1.35, rn) - 0.22 * Math.max(0, -c) * wk; T.re = -lerp(0.28, 1.35, rn) - 0.22 * Math.max(0, c) * wk; T.lz = 0.16; T.rz = -0.16;
    };
    const rifleHeld = (rx, ry, rz, yaw, pit, roll, gx = 0) => { const r = this.rifle; r.position.set(rx, ry, rz); r.rotation.order = 'YXZ'; r.rotation.set(pit, yaw, roll); r.updateMatrix(); const g = _a.set(0, -0.035, -0.10).applyMatrix4(r.matrix), G = [g.x, g.y, g.z], f = _a.set(0, -0.030, 0.26).applyMatrix4(r.matrix), Fp = [f.x, f.y, f.z]; ik = { R: [...G, -0.7, -0.7, -0.25], L: [...Fp, 0.6, -0.8, 0.1] }; };
    switch (mode) {
      case 'walk': case 'run': gait(); break;
      case 'carry': gait(); T.tx = 0.42; T.cx = 0.22; T.nx = -0.45; ik = { L: [0.17, -0.06, -0.16, 0.9, -0.4, -0.5], R: [-0.17, -0.06, -0.16, -0.9, -0.4, -0.5] }; break;
      case 'crouch': T.tl = -1.55; T.kl = 2.05; T.al = -0.35; T.tr = -0.55; T.kr = 2.15; T.ar = 0.55; T.tx = 0.30; T.cx = 0.16; T.nx = -0.32; T.zl = 0.16; T.zr = -0.10; T.lx = -0.75; T.rx = -0.45; T.le = -1.0; T.re = -1.1; break;
      case 'prone': T.gnd = 0; T.hy = 0.13; T.hp = Math.PI / 2 - 0.03; T.tx = -0.18; T.cx = -0.16; T.nx = -0.62; T.lx = -2.3; T.rx = -2.3; T.lz = 0.55; T.rz = -0.55; T.le = -1.25; T.re = -1.25; T.zl = 0.22; T.zr = -0.26; T.tl = 0.06; T.tr = -0.02; T.kl = 0.05; T.kr = 0.12; T.al = 0.7; T.ar = 0.7; break;
      case 'crawl': T.gnd = 0; T.hy = 0.19; T.hp = Math.PI / 2 - 0.06; T.tx = -0.14; T.cx = -0.12; T.nx = -0.62; T.lx = -2.25 + 0.45 * s; T.rx = -2.25 - 0.45 * s; T.lz = 0.38; T.rz = -0.38; T.le = -0.85 - 0.45 * Math.max(0, c); T.re = -0.85 - 0.45 * Math.max(0, -c); T.tl = -0.45 - 0.42 * s; T.tr = -0.45 + 0.42 * s; T.kl = 0.95 + 0.4 * s; T.kr = 0.95 - 0.4 * s; T.zl = 0.42; T.zr = -0.42; T.ty = 0.13 * s; T.al = 0.6; T.ar = 0.6; T.hr = 0.08 * s; break;
      case 'dead': T.gnd = 0; T.hy = 0.125; T.hp = -Math.PI / 2; T.tx = 0.03; T.cx = 0.05; T.nx = 0.12; T.ny = 0.75; T.lx = -0.15; T.lz = 1.15; T.rx = -0.35; T.rz = -0.35; T.le = -0.35; T.re = -1.5; T.tl = -0.10; T.tr = -0.42; T.kl = 0.16; T.kr = 0.85; T.zl = 0.18; T.zr = -0.24; T.al = 0.5; T.ar = 0.4; break;
      case 'sit': case 'eat': case 'write': T.gnd = 0; T.hy = 0.135; T.hp = -0.18; T.tl = -1.75; T.tr = -1.62; T.kl = 1.95; T.kr = 1.72; T.al = -0.15; T.ar = -0.12; T.tx = 0.30; T.cx = 0.24; T.nx = 0.02 + 0.02 * br; T.zl = 0.22; T.zr = -0.22; ik = { L: [0.15, -0.09, 0.32, 0.8, -0.5, -0.2], R: [-0.14, -0.08, 0.33, -0.8, -0.5, -0.2] };
        if (mode === 'eat') { const k = 0.5 + 0.5 * Math.sin(t * 2.4); ik = { L: [0.05, 0.08, 0.27, 0.8, -0.6, -0.1], R: [-0.05, 0.14 + 0.16 * k, 0.25 - 0.04 * k, -0.8, -0.6, 0] }; T.nx = 0.16; }
        if (mode === 'write') { ik = { L: [0.07, 0.0, 0.29, 0.8, -0.6, -0.1], R: [-0.045 + 0.02 * Math.sin(t * 7), 0.02, 0.29 + 0.008 * Math.sin(t * 11), -0.8, -0.6, 0] }; T.nx = 0.30; } break;
      case 'down': T.gnd = 0; T.hy = 0.30; T.hp = 0.15; T.tl = -1.25; T.tr = -0.62; T.kl = 2.25; T.kr = 2.05; T.al = 0.6; T.ar = 0.6; T.tx = 0.55 + 0.03 * br; T.cx = 0.34; T.nx = 0.38; ik = { L: [0.10, -0.02, 0.30, 0.8, -0.6, 0], R: [-0.13, -0.36, 0.26, -0.8, -0.3, -0.4] }; T.zl = 0.1; T.zr = -0.12; break;
      case 'climb': T.gnd = 0; T.hy = 0.84; T.tx = -0.06; T.cx = -0.04; T.nx = -0.34; T.tl = -1.05 - 0.38 * s; T.tr = -1.05 + 0.38 * s; T.kl = 1.55 + 0.35 * s; T.kr = 1.55 - 0.35 * s; T.al = -0.1; T.ar = -0.1; T.zl = 0.38; T.zr = -0.38; T.hr = 0.07 * s; ik = { L: [0.20, 0.62 + 0.13 * s, 0.22, 0.9, 0.1, -0.5], R: [-0.20, 0.62 - 0.13 * s, 0.22, -0.9, 0.1, -0.5] }; break;
      case 'hang': T.gnd = 0; T.hy = 0.84; T.lx = -1.0; T.rx = -1.0; T.lz = 0.28; T.rz = -0.28; T.le = -0.5; T.re = -0.5; T.tl = -0.85; T.tr = -0.8; T.kl = 1.0; T.kr = 1.1; T.zl = 0.34; T.zr = -0.34; T.al = 0.5; T.ar = 0.5; T.tx = 0.22; T.nx = 0.35; T.ny = 0.55; break;
      case 'wave': { const w = Math.sin(t * 6.5); T.rx = -0.4; T.rz = -2.55 + 0.10 * w; T.re = -0.55 - 0.32 * w; T.ty = 0.05; T.nx = -0.06; break; }
      case 'cheer': { const w = Math.abs(Math.sin(t * 5 + this.idleV * 5)); T.rx = -2.75; T.rz = -0.35; T.re = -0.55 * (1 - w) - 0.12; T.lift = 0.05 * w; if (this.idleV > 0.45) { T.lx = -2.65; T.lz = 0.4; T.le = -0.7 * (1 - w) - 0.15; } T.nx = -0.16; T.tx = -0.05; T.kl = 0.12 + 0.2 * (1 - w); T.kr = T.kl; T.tl = T.tr = -T.kl / 2; T.al = T.ar = -T.kl / 2; break; }
      case 'aim': T.hyaw = -0.55; T.ty = -0.18; T.tx = 0.12; T.cx = 0.03; T.nx = 0.02; T.ny = 0.62; T.nz = 0.10; T.tl = -0.42; T.kl = 0.42; T.al = 0.02; T.tr = 0.34; T.kr = 0.20; T.ar = -0.4; T.zl = 0.12; T.zr = -0.12; break;
      case 'kneelaim': T.hyaw = -0.55; T.ty = -0.15; T.tx = 0.14; T.cx = 0.04; T.ny = 0.62; T.nz = 0.10; T.tl = -1.5; T.kl = 1.55; T.al = 0; T.tr = 0.10; T.kr = 1.62; T.ar = 0.6; T.zl = 0.15; T.zr = -0.1; break;
      case 'help': T.tl = -1.45; T.kl = 1.75; T.al = -0.2; T.tr = 0.05; T.kr = 1.60; T.ar = 0.62; T.tx = 0.52; T.cx = 0.30; T.nx = -0.05; ik = { L: [0.13, -0.10 + 0.02 * br, 0.42, 0.8, -0.4, -0.3], R: [-0.13, -0.10 - 0.02 * br, 0.42, -0.8, -0.4, -0.3] }; break;
      case 'throw': { const k = this.throwT ?? 0, u = clamp(1 - k, 0, 1); T.hyaw = -0.45 + 0.6 * sm(0.2, 0.6, u); T.tx = -0.12 + 0.5 * sm(0.2, 0.7, u); T.ty = -0.35 + 0.65 * sm(0.2, 0.6, u); T.tl = -0.5; T.kl = 0.35; T.tr = 0.38; T.kr = 0.3; T.ar = -0.3; const q = sm(0.15, 0.6, u); ik = { R: [lerp(-0.34, -0.12, q), lerp(0.42, 0.10, q), lerp(-0.28, 0.48, q), -0.8, 0.1, -0.5], L: [0.22, lerp(0.40, 0.02, q), lerp(0.42, 0.10, q), 0.8, -0.5, 0] }; break; }
      case 'pull': { const w = Math.sin(t * 5); T.tl = -0.75; T.kl = 0.85; T.al = -0.1; T.tr = 0.42; T.kr = 0.32; T.ar = -0.3; T.tx = -0.16 - 0.06 * w; T.cx = 0.05; T.nx = 0.0; ik = { L: [0.07, 0.12, 0.40 + 0.05 * w, 0.8, -0.5, -0.2], R: [-0.07, 0.08, 0.36 + 0.05 * w, -0.8, -0.5, -0.2] }; break; }
      case 'bugle': T.tx = -0.10; T.cx = -0.05; T.nx = -0.16; T.ny = 0; ik = { R: [-0.03, 0.42, 0.25, -0.9, -0.3, 0.1], L: [0.12, -0.18, 0.13, 0.9, 0, -0.5] }; break;
      default: { const w = Math.sin(t * 0.55 + this.idleV * 12); T.sx = 0.018 * w; T.hr = 0.025 * w; T.kl = 0.05 + 0.08 * Math.max(0, w); T.kr = 0.05 + 0.08 * Math.max(0, -w); T.tl = -T.kl / 2 - 0.02; T.tr = -T.kr / 2 + 0.03; T.al = -(T.tl + T.kl); T.ar = -(T.tr + T.kr); T.ty = 0.04 * w; T.re = -0.32; T.le = -0.28; }
    }
    // 腿着地的姿势：脚掌自动放平
    if (['aim', 'help', 'pull', 'throw', 'kneelaim'].includes(mode)) { if (T.al > -0.5 && T.al < 0.3) T.al = -(T.tl + T.kl) - 0; if (mode !== 'help' && mode !== 'kneelaim') T.ar = -(T.tr + T.kr) + 0.25; }
    if (this.look !== null) { T.ny = clamp(this.look, -1.1, 1.1); }
    if (this.override) Object.assign(T, this.override);
    const kk = mode === 'walk' || mode === 'run' ? 22 : 11, k = 1 - Math.exp(-kk * dt), J = this.J; for (const q in T) J[q] = J[q] === undefined ? T[q] : J[q] + (T[q] - J[q]) * k;
    const b = this.bn;
    b.hips.rotation.set(J.hp, J.hyaw, J.hr); b.spine.rotation.set(J.tx * 0.55, J.ty * 0.5 - J.hyaw * 0.4, -J.hr * 0.7); b.chest.rotation.set(J.tx * 0.45 + J.cx, J.ty * 0.5 - J.hyaw * 0.35, J.tz - J.hr * 0.4);
    b.neck.rotation.set(J.nx * 0.45, J.ny * 0.45, J.nz * 0.5); b.head.rotation.set(J.nx * 0.55, J.ny * 0.55, J.nz * 0.5);
    b.shL.rotation.set(J.lx, J.ly, J.lz); b.shR.rotation.set(J.rx, J.ry, J.rz); b.elL.rotation.set(J.le, 0, 0); b.elR.rotation.set(J.re, 0, 0); b.handL.rotation.set(0, 0, 0); b.handR.rotation.set(0, 0, 0);
    b.thL.rotation.set(J.tl, 0, J.zl); b.thR.rotation.set(J.tr, 0, J.zr); b.knL.rotation.x = J.kl; b.knR.rotation.x = J.kr; b.ftL.rotation.x = J.al; b.ftR.rotation.x = J.ar;
    // 髋部高度：让较低的脚踩在地面
    const foot = (h, kn, an) => { const a = h + kn, f = a + an; return DIM.th * Math.cos(h) + DIM.sh * Math.cos(a) + Math.max(0.05 * Math.cos(f) + 0.13 * Math.sin(f), 0.05 * Math.cos(f) - 0.08 * Math.sin(f), 0.03); };
    const need = Math.max(foot(J.tl, J.kl, J.al), foot(J.tr, J.kr, J.ar)); b.hips.position.set(J.sx, lerp(J.hy, need - DIM.thY, J.gnd) + J.lift, 0);
    // 持枪
    if (this.rifle && hands && !ik) {
      if (mode === 'aim' || mode === 'kneelaim') { b.hips.updateMatrix(); rifleHeld(-0.085, 0.385, 0.26, 0.55 + 0.18, 0.02 - (J.tx + J.cx) * 0.9, 0); ik.R[3] = -0.9; ik.R[4] = -0.35; }
      else if (mode === 'prone') { rifleHeld(-0.10, 0.52, 0.20, 0, -Math.PI / 2 + 0.38, 0); ik.L[3] = 0.8; ik.L[5] = 0.6; ik.R[5] = 0.6; }
      else if (mode === 'run' || mode === 'walk') rifleHeld(-0.02, 0.05 + 0.012 * c * wk, 0.215, 0.95 + 0.05 * s * wk, -0.55, 0.15);
      else if (mode === 'crouch') rifleHeld(-0.03, 0.05, 0.24, 0.85, -0.50, 0.1);
      else rifleHeld(-0.02, -0.02, 0.205, 1.0, -0.62, 0.15);
    }
    if (this.flag) { const lean = 0.10 + 0.05 * s * wk; this.flag.position.set(-0.10, 0.03, 0.27); this.flag.rotation.set(lean, 0, 0.03); if (!ik || !ik.R) ik = { ...ik, R: [-0.10, 0.02, 0.25, -0.8, -0.6, -0.1], L: [-0.07, 0.24, 0.29, 0.7, -0.7, 0] }; this.flagObj.update(t + this.idleV * 5, 0.9 + sp * 0.12); }
    if (this.pole && this.pole.visible) { const w = Math.abs(c) * wk; this.pole.rotation.x = -(J.tx + J.cx) * 0.9 + 0.03 * s * wk; this.loads.forEach((l, i) => { l.rotation.x = 0.06 * Math.sin(this.phase * 2 + i) * wk; l.position.y = -0.054 - 0.03 * w; }); if (!ik) ik = {}; if (mode === 'walk' || mode === 'run' || mode === 'idle') ik.R = [-0.10, 0.36, 0.24, -0.9, -0.3, 0.2]; }
    if (ik) { this.ikW = Math.min(1, (this.ikW ?? 1) + dt * 6); if (ik.L) this.arm('L', ...ik.L); if (ik.R) this.arm('R', ...ik.R); } else this.ikW = 0;
    if (this.onPose) this.onPose(this, dt);
  }
  dispose() { this.mat.dispose(); this.flagObj?.dispose(); }
}

/* ---------------- 飘动的旗帜 ---------------- */
import { flagTex } from './decals.js';
let flagMats = {};
export function flagCloth(w, h, type = 'red') {
  const nx = 26, ny = 14, g = new THREE.PlaneGeometry(w, h, nx, ny); g.translate(w / 2, 0, 0);
  const mat = flagMats[type] ??= (() => { const m = new THREE.MeshStandardMaterial({ map: flagTex(type), side: THREE.DoubleSide, roughness: 0.82 }); m.userData.shared = true; m.map.userData.shared = true; m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS>0
        { float bk=saturate(-dot(normal,directionalLights[0].direction)); reflectedLight.directDiffuse+=directionalLights[0].color*diffuseColor.rgb*bk*0.16; }
      #endif`); }; return m; })();
  const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; const p0 = g.attributes.position.array.slice();
  return { mesh: m, update(t, wind = 1) {
    const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = Math.max(0, p0[i * 3]), y = p0[i * 3 + 1], u = x / w, a = Math.pow(u, 0.8); const ph = x * 5.6 / Math.max(0.8, w * 0.75) - t * 5.2 * wind; const z = (Math.sin(ph + y * 1.4) * 0.105 + Math.sin(ph * 1.9 + y * 3.1 + 1.3) * 0.036 + Math.sin(ph * 0.43 - y) * 0.06) * a * Math.sqrt(w); p.setXYZ(i, x * (1 - 0.055 * a), y - (0.13 / wind) * u * u * w * 0.7 + Math.sin(ph * 0.7 + 2) * 0.02 * a, z); } p.needsUpdate = true; g.computeVertexNormals(); }, dispose() { g.dispose(); } };
}
