// 人体雕刻：头、手、脚、衣裤的距离场，以及装备拼装。输出带骨骼权重的几何体（按细节层级缓存）
import { THREE, rng } from './core.js';
import { Kit, surface, LAYER, chamfer, xf } from './kit.js';
import { cached } from './cache.js';
import { polygonize, axis, lin, smin, smax, ell, cone, rbox, len, noise3, fbm3 } from './sdf.js';

/* ---------------- 骨架 ---------------- */
export const BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'shL', 'elL', 'handL', 'shR', 'elR', 'handR', 'thL', 'knL', 'ftL', 'thR', 'knR', 'ftR'];
export const B = Object.fromEntries(BONES.map((k, i) => [k, i]));
export const ARM_A = 0.7; // 绑定姿势手臂外张角
export const DIM = { hipY: 0.84, spine: 0.04, chest: 0.17, neck: 0.38, head: 0.13, shX: 0.157, shY: 0.287, ua: 0.27, fa: 0.25, thX: 0.088, thY: -0.04, th: 0.38, sh: 0.37 };
const SX = DIM.shX, SY = 1.337, sA = Math.sin(ARM_A), cA = Math.cos(ARM_A);
const EX = SX + DIM.ua * sA, EY = SY - DIM.ua * cA, WX = EX + DIM.fa * sA, WY = EY - DIM.fa * cA;
const ss = (a, b, v) => { let t = (v - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
const gau = (v, w) => Math.exp(-(v * v) / (w * w));
const spline = (rows) => (y) => { // rows 按 y 升序，返回各列线性插值（平滑）
  if (y <= rows[0][0]) return rows[0]; const n = rows.length; if (y >= rows[n - 1][0]) return rows[n - 1];
  let i = 1; while (rows[i][0] < y) i++; const a = rows[i - 1], b = rows[i]; let t = (y - a[0]) / (b[0] - a[0]); t = t * t * (3 - 2 * t) * 0.5 + t * 0.5; return [y, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t];
};

/* ---------------- 头 ---------------- */
export const FACE0 = { age: 0.25, gaunt: 0.35, faceW: 1, jawW: 1, noseW: 1, noseL: 1, noseB: 1, brow: 1, lip: 1, eye: 1, child: 0, female: 0, beard: 0, seed: 1 };
function headSDF(P) {
  const { age, gaunt, faceW: fw, jawW: jw, noseW: nw, noseL: nl, child: ch, female: fe } = P, br = P.brow * (1 - fe * 0.6 - ch * 0.4), eyR = 0.0126 * (P.eye * (1 + ch * 0.08)), eX = 0.0315, eY = 0.002, eZ = 0.0705;
  const jawY = -0.098 + ch * 0.008, sd = P.seed * 13.7;
  const f = (x0, y, z) => {
    const x = Math.abs(x0) / fw, asy = x0 * 0.012 * Math.sin(sd);
    y += asy;
    let d = ell(x, y - 0.034, z + 0.010, 0.0745, 0.0835 + ch * 0.003, 0.0955);
    d = smin(d, ell(x, y + 0.030, z - 0.020, 0.0575, 0.072, 0.0645), 0.03);
    // 颞部收进
    d = smax(d, -len(x - 0.092, y - 0.022, z - 0.056) + 0.026, 0.03);
    // 下颌
    d = smin(d, cone(x, y, z, 0.049 * jw, -0.056, 0.002, 0.012 * jw, jawY, 0.060, 0.0165, 0.0155), 0.032);
    d = smin(d, ell(x, y - jawY - 0.004, z - 0.0665, 0.0175 * jw, 0.0135, 0.0125), 0.018);
    // 颧骨 / 两颊
    d = smin(d, len(x - 0.045, y + 0.016, z - 0.0545) - (0.0185 + gaunt * 0.0006 - ch * 0.001), 0.022);
    if (gaunt > 0) d = smax(d, -(len(x - 0.056, y + 0.052, z - 0.062) - 0.0055 * gaunt), 0.034);
    else d = smin(d, len(x - 0.036, y + 0.045, z - 0.060) - 0.02, 0.03);
    // 眉弓
    d = smin(d, cone(x, y, z, 0.010, 0.0215, 0.0835, 0.043, 0.0235, 0.0675, 0.0088 * (0.7 + br * 0.3), 0.007), 0.016);
    // 眼窝
    d = smax(d, -(ell(x - eX, y - eY - 0.001, z - 0.094, 0.0185, 0.0122, 0.0175)), 0.014);
    // 鼻
    const tipY = -0.031 * nl, tz = 0.1035 * (0.985 + 0.015 * P.noseB);
    d = smin(d, cone(x, y, z, 0, 0.012, 0.0825 + 0.003 * P.noseB, 0, tipY + 0.004, tz - 0.004, 0.0062 * nw, 0.0088 * nw), 0.010);
    d = smin(d, len(x, y - tipY, z - tz) - 0.0098 * nw, 0.006);
    d = smin(d, ell(x - 0.0118 * nw, y - tipY + 0.0025, z - 0.0935, 0.0072 * nw, 0.0068, 0.0095), 0.005);
    d = smax(d, -(ell(x - 0.0062 * nw, y - tipY + 0.0095, z - 0.0985, 0.0032, 0.0040, 0.0048)), 0.003);
    // 口部
    d = smin(d, ell(x, y + 0.058, z - 0.0695, 0.0255, 0.021, 0.0195), 0.018);
    const mz = 0.0880 - x * x * 11, lipY = -0.0585 - (P.smile || 0) * -x * x * 9;
    const lw = 0.0215 + fe * -0.001;
    if (x < lw + 0.01) {
      const e = Math.max(0, x - lw + 0.004), tp = 1 - ss(0.0, lw, x) * 0.62, cup = -0.0011 * gau(x, 0.004);
      d = smin(d, len(e, (y - lipY - 0.0040 * tp - cup) * 1.05, z - mz + 0.0012) - 0.0044 * tp * P.lip, 0.0042);
      d = smin(d, len(e, (y - lipY + 0.0052 * tp) * 0.95, z - mz + 0.0015) - 0.0055 * tp * P.lip, 0.0045);
      d = smax(d, -(len(e * 1.0, (y - lipY) * 1.7, z - mz - 0.003) - 0.0024), 0.0022);
    }
    d += 0.0011 * gau(y + 0.047, 0.006) * gau(x, 0.0028) * (z > 0.05 ? 1 : 0); // 人中
    // 眼睑
    const ex = x - eX, ey = y - eY, ez = z - eZ, R = len(ex, ey, ez);
    if (R < 0.03) {
      const op = eyR * 0.98, tilt = ex * (0.10 + 0.05 * Math.sin(sd * 2)), up = 0.0041 * P.eye * (1 - age * 0.22 + ch * 0.16), lo = 0.0029 * P.eye;
      const u = ex / op, h = ey - tilt - 0.0004, c = Math.max(0, 1 - Math.pow(Math.abs(u), 2.2)), lim = h > 0 ? up * Math.pow(c, 0.62) : lo * Math.pow(c, 0.75);
      const open = Math.abs(h) - lim; // <0 眼裂内
      let lid = R - (eyR + 0.0017);
      lid = smax(lid, -open, 0.0011); lid = Math.max(lid, -(R - eyR + 0.004));
      d = smin(d, lid, 0.0035);
      if (open < 0 && ez > 0) d = Math.max(d, -(Math.max(open, 0.0002 - R + 0.0) ) * 0 + d);
      d = smax(d, -Math.max(open + 0.0002, -(ez - 0.002), R - eyR - 0.012), 0.0010); // 掏出眼裂
      d += 0.0010 * gau(h - up * Math.pow(c, 0.5) - 0.0030, 0.0011) * ss(1.25, 0.8, Math.abs(u)) * (ez > 0 ? 1 : 0); // 双眼皮褶
      if (age > 0.4) d += (age - 0.4) * 0.0028 * gau(h + 0.0095 + ex * 0.15, 0.0018) * ss(1.3, 0.4, Math.abs(u + 0.1)); // 眼袋
    }
    // 皱纹
    if (age > 0.3 && z > 0) {
      const a = (age - 0.3) * 1.3;
      const nx = x - 0.0185 - (-(y + 0.030)) * 0.42; d += a * 0.0030 * gau(nx, 0.0032) * ss(-0.075, -0.055, y) * ss(-0.022, -0.036, y); // 法令纹
      const wy = y + 0.004 * Math.cos(x * 40); d += a * 0.0013 * (gau(wy - 0.048, 0.0016) + gau(wy - 0.058, 0.0016) + gau(wy - 0.068, 0.0016)) * ss(0.05, 0.02, x);
      d += a * 0.0012 * ss(0.045, 0.051, x) * gau(Math.sin((y - 0.003) * 620 + x * 90) - 1, 0.7) * gau(y - 0.004, 0.012);
      d += a * 0.0014 * gau(x - 0.0055, 0.0014) * gau(y - 0.022, 0.009);
    }
    // 耳
    const hx = Math.abs(x0) / 1 - 0.0755 * fw, rx = hx * 0.94 + (z + 0.012) * 0.34, rz = (z + 0.012) * 0.94 - hx * 0.34;
    if (Math.abs(hx) < 0.03 && Math.abs(rz) < 0.04 && Math.abs(y + 0.004) < 0.05) {
      let e = ell(rx - 0.002, y + 0.002 - rz * 0.12, rz, 0.0062, 0.0305, 0.0175);
      e = smin(e, ell(rx, y + 0.029, rz - 0.004, 0.005, 0.0095, 0.008), 0.006);
      e = smax(e, -ell(rx - 0.0075, y - 0.002, rz + 0.0005, 0.0055, 0.0225, 0.0115), 0.003);
      e = smin(e, ell(rx - 0.0035, y - 0.004, rz + 0.002, 0.004, 0.014, 0.0048), 0.003);
      e = smax(e, -len(rx - 0.006, y + 0.007, rz - 0.003) + 0.0058, 0.003);
      d = smin(d, e, 0.005);
    }
    // 颈
    if (y < -0.02) {
      const nr = 0.0485 - fe * 0.005 - ch * 0.006 - gaunt * 0.002;
      let n = cone(x, y, z, 0, -0.24, -0.030, 0, -0.03, -0.016, nr + 0.006, nr);
      n = smin(n, cone(x, y, z, 0.018, -0.19, 0.012, 0.058, -0.04, -0.022, 0.0085, 0.010), 0.012); // 胸锁乳突肌
      n = smin(n, len(x, (y + 0.128) * 0.8, z - 0.024) - (0.0125 - fe * 0.006 - ch * 0.004), 0.012); // 喉结
      d = smin(d, n, 0.020);
    }
    d += (noise3(x0 * 90 + sd, y * 90, z * 90) - 0.5) * 0.0006 * (1 + age);
    return d;
  };
  f.eye = [eX * fw, eY, eZ, eyR];
  return f;
}
const hairLine = (x, y, z, P) => { // >0 表示有头发
  const a = Math.abs(x); let v = (y - 0.060 - ss(0.02, 0.06, a) * -0.002);
  if (a > 0.045) v = Math.max(v, Math.min(y - 0.004 + (P.female ? 0.044 : 0), 0.026 - z + (a - 0.05) * 0.4 + ss(0.0, 0.05, y) * 0.04));
  if (z < -0.02) v = Math.max(v, y + 0.052 + (P.female ? 0.046 : 0) - ss(0.0, 0.05, a) * 0.01);
  return v;
};
const geoHead = new Map();
/** lod 0/1/2 */
export function headGeo(P, hat, lod) {
  const key = JSON.stringify([P, hat, lod]); let g = geoHead.get(key); if (g) return g;
  const f = headSDF(P), k = [1, 2.2, 4.2][lod], fine = 0.0025 * k, mid = 0.0052 * k, co = 0.0085 * k;
  const yb = -0.185;
  const xs = axis([-0.105, -0.055, mid], [-0.055, 0.055, fine], [0.055, 0.105, mid]);
  const ys = axis([yb, -0.115, co], [-0.115, -0.080, mid], [-0.080, 0.034, fine], [0.034, 0.128, mid]);
  const zs = axis([-0.120, 0.030, co], [0.030, 0.060, mid], [0.060, 0.118, fine]);
  const pk = JSON.stringify(P); const M = cached('head' + pk + lod, () => polygonize(f, xs, ys, zs, { ao: 0.75, eps: 0.0009 * Math.sqrt(k), aoD: [0.005, 0.018] }));
  const n = M.pos.length / 3, sd = P.seed * 7.1;
  const col = new Float32Array(n * 3), am = new Float32Array(n * 4);
  const [eX, eY] = f.eye;
  for (let i = 0; i < n; i++) {
    const x = M.pos[i * 3], y = M.pos[i * 3 + 1], z = M.pos[i * 3 + 2], a = Math.abs(x); let r = 1, gg = 1, b = 1; const mul = (R, G, Bb, w) => { r *= 1 + (R - 1) * w; gg *= 1 + (G - 1) * w; b *= 1 + (Bb - 1) * w; };
    const nn = noise3(x * 60 + sd, y * 60, z * 60), n2 = noise3(x * 22 + sd, y * 22, z * 22);
    mul(0.90, 0.88, 0.86, n2 * 0.7);
    // 血色：鼻头、颧、耳
    mul(1.06, 0.80, 0.74, (gau(len(x, y + 0.031, z - 0.105), 0.016) * 0.7 + gau(len(a - 0.043, y + 0.020, z - 0.068), 0.022) * (0.6 + P.child * 0.3 + P.female * 0.2) + ss(0.074, 0.082, a) * 0.8) * (0.7 + 0.6 * nn));
    mul(0.80, 0.70, 0.68, gau(len(a - eX, (y - eY) * 1.3, z - 0.082), 0.0165) * (0.55 + P.age * 0.4)); // 眼周
    const lipM = z > 0.07 ? ss(1.15, 0.80, Math.hypot(x / 0.0235, (y + 0.0592) / (0.0098 * P.lip * (1 - ss(0, 0.024, a) * 0.5)))) : 0;
    mul(P.female ? 0.86 : 0.80, 0.52, 0.50, lipM * 0.85); mul(0.35, 0.22, 0.20, z > 0.07 ? gau(y + 0.0585, 0.0011 * Math.sqrt(k)) * ss(0.0235, 0.019, a) * 0.8 : 0);
    // 眉
    const by = y - (0.0215 + 0.0035 * ss(0.012, 0.034, a) - 0.004 * ss(0.036, 0.05, a)) + P.age * 0.001; const bm = z > 0.05 ? ss(0.0115, 0.0155, a) * ss(0.0505, 0.043, a) * gau(by, 0.0032 * (P.female ? 0.6 : 1)) : 0;
    const hs = 0.55 + 0.9 * noise3(x * 520, y * 260 + a * 200, z * 60); mul(0.14, 0.12, 0.11, Math.min(1, bm * hs * 1.25));
    // 胡茬
    const bd = (P.beard * 0.9 + P.age * 0.25) * (1 - P.child) * (1 - P.female); if (bd > 0 && z > 0.0) { const zone = Math.max(ss(-0.042, -0.052, y) * ss(0.115, 0.02, Math.abs(y + 0.075)) * ss(-0.01, 0.03, z), 0) * (1 - lipM); mul(0.42, 0.42, 0.44, Math.min(0.85, zone * bd * (0.5 + 0.8 * noise3(x * 420, y * 420, z * 420)))); }
    // 泥污
    mul(0.62, 0.55, 0.47, ss(0.58, 0.76, fbm3(x * 26 + sd, y * 26, z * 26, 3)) * 0.42 * (1 - lipM));
    const ao = M.ao[i]; const sh = 0.35 + 0.65 * ao; r *= 0.45 + 0.55 * ao; gg *= sh * (0.8 + 0.2 * ao); b *= sh * (0.75 + 0.25 * ao);
    col[i * 3] = r; col[i * 3 + 1] = gg; col[i * 3 + 2] = b;
    am[i * 4] = LAYER.skin; am[i * 4 + 1] = 0.62 - lipM * 0.2 - gau(len(x, y + 0.03, z - 0.1), 0.012) * 0.12; am[i * 4 + 2] = 0; am[i * 4 + 3] = 0;
  }
  const part = { pos: M.pos, nor: M.nor, idx: M.idx, col, am };
  const kit = new Kit(3); const W = (x, y) => { const h = ss(-0.165, -0.085, y); return [B.head, h, B.neck, 1 - h]; };
  kit.skin((x, y, z) => W(x, y));
  addPart(kit, part, W);
  // 眼球：巩膜、虹膜、瞳孔
  const [ex, ey, ez, er] = f.eye;
  for (const s of [-1, 1]) {
    const seg = lod === 0 ? 28 : 12; const g = new THREE.SphereGeometry(er, seg, lod === 0 ? 22 : 9); g.rotateX(Math.PI / 2);
    const c = []; const p = g.attributes.position, iris = er * 0.54 * (1 + P.child * 0.05);
    for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getX(i), p.getY(i)), fr = p.getZ(i) > 0; if (fr && r < iris * 0.45) c.push(0.004, 0.004, 0.004); else if (fr && r < iris * 0.93) c.push(0.050, 0.024, 0.012); else if (fr && r < iris * 1.02) c.push(0.010, 0.007, 0.006); else c.push(0.40, 0.345, 0.305); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    kit.add(g, { l: 'plain', r: 0.16, j: 0 }, s * ex, ey, ez, 0.03, s * 0.03, 0);
  }
  // 头发：贴头皮的一层壳
  if (P.hair !== 0) {
    const hv = new THREE.Color(P.hairC ?? 0x14100d), thick = P.female ? 0.011 : 0.0038 + P.child * 0.001;
    const hf = (x, y, z) => { const v = hairLine(x, y, z, P); let d = f(x, y, z) - thick * ss(0, 0.012, v) - noise3(x * 150, y * 60, z * 150) * 0.0025; if (P.female) d = smin(d, ell(x, y + 0.006, z + 0.105, 0.036, 0.034, 0.028), 0.012); if (y < -0.085) d = 0.05; return smax(d, -v + (noise3(x * 260, y * 90, z * 260) - 0.5) * 0.008, 0.003); };
    const h = Math.max(0.0042 * k, 0.0042); const H = cached('hair' + pk + lod, () => polygonize(hf, lin(-0.1, 0.1, h * 1.3), lin(-0.1, 0.136, h * 1.3), lin(P.female ? -0.15 : -0.125, 0.09, h * 1.3), { ao: 0.5, eps: 0.0012, aoD: [0.006, 0.016] }));
    const m = H.pos.length / 3, c = new Float32Array(m * 3), a = new Float32Array(m * 4);
    for (let i = 0; i < m; i++) { const q = (0.55 + 0.9 * noise3(H.pos[i * 3] * 300, H.pos[i * 3 + 1] * 60, H.pos[i * 3 + 2] * 300)) * (0.4 + 0.6 * H.ao[i]); c[i * 3] = hv.r * q; c[i * 3 + 1] = hv.g * q; c[i * 3 + 2] = hv.b * q; a[i * 4] = LAYER.hair; a[i * 4 + 1] = 0.62; }
    addPart(kit, { pos: H.pos, nor: H.nor, idx: H.idx, col: c, am: a }, W);
  }
  if (P.beard > 0.7 && lod < 2) { // 山羊胡
    const R = rng(5); for (let i = 0; i < 90; i++) { const x = (R() - 0.5) * 0.034, y0 = -0.092 - R() * 0.012, l = 0.016 + R() * 0.018; kit.add(new THREE.ConeGeometry(0.0011, l, 3), { c: R() < 0.5 ? 0x55504a : 0x2a2622, l: 'hair', r: 0.7 }, x, y0 - l * 0.35, 0.071 - x * x * 14, Math.PI - 0.3 + R() * 0.3, 0, (R() - 0.5) * 0.4); }
  }
  if (hat) HATS[hat]?.(kit, lod, P);
  g = kit.geometry(); g.userData.shared = true; geoHead.set(key, g); return g;
}
/** 把网格化结果并入 kit（带权重） */
function addPart(kit, p, W) {
  const b0 = kit.pos.length / 3, n = p.pos.length / 3;
  for (let i = 0; i < n; i++) {
    const x = p.pos[i * 3], y = p.pos[i * 3 + 1], z = p.pos[i * 3 + 2];
    kit.pos.push(x, y, z); kit.nor.push(p.nor[i * 3], p.nor[i * 3 + 1], p.nor[i * 3 + 2]); kit.col.push(p.col[i * 3], p.col[i * 3 + 1], p.col[i * 3 + 2]);
    kit.m.push(p.am[i * 4], p.am[i * 4 + 1], p.am[i * 4 + 2], p.am[i * 4 + 3]);
    const gx = p.P ? p.P[i * 3] : x, gy = p.P ? p.P[i * 3 + 1] : y, gz = p.P ? p.P[i * 3 + 2] : z;
    kit.p.push(gx, gy, gz); kit.n.push(p.N ? p.N[i * 3] : p.nor[i * 3], p.N ? p.N[i * 3 + 1] : p.nor[i * 3 + 1], p.N ? p.N[i * 3 + 2] : p.nor[i * 3 + 2]);
    const w = W(x, y, z); for (let q = 0; q < 4; q++) { kit.si.push(w[q * 2] ?? 0); kit.sw.push(w[q * 2 + 1] ?? 0); }
  }
  for (const i of p.idx) kit.idx.push(b0 + i);
}

/* ---------------- 头饰 ---------------- */
export function starGeo(R, r, d) { // 立体五角星
  const pos = [], idx = []; pos.push(0, 0, d);
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r : R; pos.push(Math.cos(a) * q, Math.sin(a) * q, 0); }
  for (let i = 0; i < 10; i++) idx.push(0, 1 + i, 1 + (i + 1) % 10);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const h = g.toNonIndexed(); h.computeVertexNormals(); return h;
}
export function strawHat(kit, R, H, o = {}) { // 斗笠：竹篾编织，带骨圈
  const nu = o.lod ? 28 : 72, nv = o.lod ? 5 : 14, T = Math.PI * 2;
  const top = surface((u, v) => { const a = -u * T, r = v * R, y = H * Math.pow(1 - v, 1.12) + Math.sin(a * 36) * 0.0012 * v + (o.lod ? 0 : Math.sin(v * 60) * 0.0012); const w = 1 + 0.012 * Math.sin(a * 3 + 1); return [Math.cos(a) * r * w, y, Math.sin(a) * r * w]; }, nu, nv, true);
  kit.add(top, { c: o.c ?? 0xb58f4e, l: 'straw', r: 0.82, bone: o.bone, f: (x, y, z) => { const r = Math.hypot(x, z) / R; return (0.72 + 0.28 * Math.min(1, r * 3)) * (0.86 + 0.2 * noise3(x * 30, y * 30, z * 30)); } });
  const und = surface((u, v) => { const a = u * T, r = v * R * 0.995; return [Math.cos(a) * r, H * Math.pow(1 - v, 1.12) - 0.006, Math.sin(a) * r]; }, nu, 4, true);
  kit.add(und, { c: 0x7a5c30, l: 'straw', r: 0.9, bone: o.bone });
  if (!o.lod) for (const v of [0.35, 0.68, 0.995]) kit.add(new THREE.TorusGeometry(R * v, v > 0.9 ? 0.0055 : 0.0028, 5, 48).rotateX(Math.PI / 2), { c: 0x8a6a38, l: 'wood', bone: o.bone }, 0, H * Math.pow(1 - v, 1.12) + 0.002, 0);
}
const HATS = {
  // 红军八角帽
  cap(k, lod) {
    const T = Math.PI * 2, bw = 0.0835, bd = 0.1035, zc = -0.008, y0 = 0.050, nu = lod === 0 ? 96 : lod === 1 ? 40 : 16;
    const oct = (a) => { const s = Math.PI / 4, q = ((a % s) + s) % s - s / 2; return Math.cos(s / 2) / Math.cos(q); };
    const tilt = (x, y, z) => [x, y - (z - zc) * 0.13, z];
    // 帽墙
    k.add(surface((u, v) => { const a = -u * T, e = 1 + 0.02 * v; return tilt(Math.sin(a) * bw * e, y0 + v * 0.028, zc + Math.cos(a) * bd * e); }, nu, 3, true), { c: 0xe8e8e8, l: 'cloth', r: 0.95, j: 0 });
    // 帽冠：外张再收成八角平顶，布料微塌
    const prof = [[1.02, 0.028], [1.10, 0.036], [1.225, 0.050], [1.275, 0.057], [1.26, 0.063], [1.06, 0.0675], [0.6, 0.071], [0.02, 0.073]];
    k.add(surface((u, v) => {
      const a = -u * T, f = v * (prof.length - 1), i = Math.min(prof.length - 2, Math.floor(f)), t = f - i; let r = prof[i][0] + (prof[i + 1][0] - prof[i][0]) * t, y = prof[i][1] + (prof[i + 1][1] - prof[i][1]) * t;
      const o = ss(0.0, 0.4, v); const oc = 1 + (oct(a) * 1.035 - 1) * o; r *= oc; const sag = (noise3(Math.sin(a) * 2 + 4, Math.cos(a) * 2, v * 3) - 0.5) * 0.009 * ss(0.15, 0.5, v); y += sag; r *= 1 + sag * 1.6;
      return tilt(Math.sin(a) * bw * r, y0 + y, zc + Math.cos(a) * bd * r);
    }, nu, lod === 0 ? 21 : 7, true), { c: 0xffffff, l: 'cloth', r: 0.95, j: 0, f: (x, y, z) => { const a = Math.atan2(x, z - zc), s = Math.PI / 4, q = Math.abs(((a % s) + s) % s - s / 2); const seam = y > y0 + 0.05 ? 1 - 0.35 * gau(s / 2 - q, 0.03) : 1; return seam * (0.88 + 0.2 * noise3(x * 40, y * 40, z * 40)); } });
    // 帽檐
    const br = (u, v, o) => { const a = (u - 0.5) * 2.35, r = 1.0 + v * 0.46 * Math.pow(Math.cos(a * 0.66), 0.75); const x = Math.sin(a) * bw * (1 + (r - 1) * 0.72), z = zc + Math.cos(a) * bd * r; return tilt(x, y0 + 0.003 - v * 0.012 - x * x * 1.3 * v + o, z); };
    const vn = lod === 0 ? 36 : 14;
    k.add(surface((u, v) => br(u, v, 0.0035), vn, 6), { c: 0xb8b8b8, l: 'cloth', r: 0.9, j: 0, f: (x, y, z) => 0.8 + 0.2 * noise3(x * 50, 1, z * 50) }); k.add(surface((u, v) => br(1 - u, v, 0), vn, 6), { c: 0x8a8a8a, l: 'cloth', r: 0.9, j: 0 });
    k.add(surface((u, v) => { const p = br(u, 1, 0), q = br(u, 1, 0.0035); return [p[0] + (q[0] - p[0]) * v, p[1] + (q[1] - p[1]) * v, p[2]]; }, vn, 1), { c: 0x909090, l: 'cloth', j: 0 });
    // 红五星
    const zs = zc + bd * 1.165; const [, sy] = tilt(0, y0 + 0.040, zs);
    k.add(starGeo(0.0195, 0.0080, 0.0045), { c: 0xb80a10, l: 'plain', r: 0.42, e: 0.05, j: 0 }, 0, sy, zs + 0.004, 0.62, 0, 0);
  },
  helmet(k, lod) {
    const T = Math.PI * 2, nu = lod === 0 ? 64 : 24, zc = -0.008;
    const pr = [[0.02, 0.142], [0.35, 0.137], [0.66, 0.120], [0.88, 0.090], [0.985, 0.055], [1.0, 0.034], [1.02, 0.026], [1.16, 0.010], [1.21, 0.002]];
    const S = (off) => (u, v) => { const a = u * T, f = v * (pr.length - 1), i = Math.min(pr.length - 2, Math.floor(f)), t = f - i; let r = pr[i][0] + (pr[i + 1][0] - pr[i][0]) * t - off, y = pr[i][1] + (pr[i + 1][1] - pr[i][1]) * t; const c = Math.cos(a), low = ss(0.72, 1, v); y -= low * (0.022 * ss(0.2, -0.5, c) + 0.012 * ss(0.5, 0.0, Math.abs(c))); r += low * 0.05 * ss(0.5, 1, c); return [Math.sin(a) * 0.098 * r, y - 0.002, zc + c * 0.124 * r]; };
    k.add(surface(S(0), nu, 24, true), { c: 0x4d5340, l: 'metal', r: 0.62, m: 0.25, f: (x, y, z) => 0.8 + 0.4 * noise3(x * 30, y * 30, z * 30) });
    const s2 = S(0.03); k.add(surface((u, v) => s2(1 - u, 0.35 + v * 0.65), nu, 8, true), { c: 0x2a2a22, l: 'leather' });
    if (lod < 2) { for (const s of [-1, 1]) k.tube([[s * 0.088, 0.02, 0.0], [s * 0.081, -0.04, 0.012], [s * 0.045, -0.095, 0.03], [0, -0.121, 0.052]], 0.0035, { c: 0x3a2816, l: 'leather', seg: 5 });
      k.add(new THREE.CircleGeometry(0.013, 14), { c: 0x1b3a8a, l: 'plain', r: 0.5, j: 0 }, 0.096, 0.062, 0.02, 0, Math.PI / 2 - 0.1, 0); }
  },
  douli(k, lod) { k.at(0, 0.066, -0.004, -0.05, 0, 0, () => strawHat(k, 0.255, 0.115, { lod })); if (lod < 2) k.tube([[-0.082, 0.05, 0.01], [-0.074, -0.05, 0.02], [0, -0.121, 0.055], [0.074, -0.05, 0.02], [0.082, 0.05, 0.01]], 0.0025, { c: 0x6a5a3a, l: 'cloth' }); },
  towel(k, lod) { // 白羊肚手巾
    k.add(surface((u, v) => { const a = -u * Math.PI * 2, w = v * Math.PI * 2, r = 0.013 + 0.004 * noise3(Math.sin(a) * 5, Math.cos(a) * 5, v * 3), y = 0.048 + 0.012 * Math.cos(a); return [Math.sin(a) * (0.080 + Math.cos(w) * r), y + Math.sin(w) * 0.026, -0.008 + Math.cos(a) * (0.100 + Math.cos(w) * r)]; }, lod === 0 ? 64 : 20, 10, true), { c: 0xcfc8b8, l: 'canvas', r: 0.95 });
    for (const s of [-1, 1]) k.ball(0.022, { c: 0xcfc8b8, l: 'canvas' }, s * 0.02, 0.055, 0.108, 1.3, 0.7, 0.6, 0, 0, s * 0.6);
  },
  scarf(k, lod, P) { // 蓝头巾
    const f = headSDF(P); const h = [0.006, 0.012, 0.02][lod];
    const sf = (x, y, z) => { let d = f(x, y, z) - 0.017 - 0.004 * noise3(x * 40, y * 40, z * 40); d = smin(d, ell(x, y + 0.01, z + 0.11, 0.045, 0.045, 0.034) - 0.004, 0.02); const cut = Math.max(z - 0.050 + (y - 0.055) * -0.9, -(y + 0.075) - (z < 0 ? -z * 0.6 : 0)); d = smax(d, cut, 0.008); return y < -0.13 ? 0.05 : d; };
    const M = polygonize(sf, lin(-0.12, 0.12, h), lin(-0.14, 0.15, h), lin(-0.17, 0.11, h), { ao: 0.5, aoD: [0.01, 0.025] }), n = M.pos.length / 3, c = new Float32Array(n * 3), a = new Float32Array(n * 4), C = new THREE.Color(P.scarfC ?? 0x2f4a72);
    for (let i = 0; i < n; i++) { const dot = Math.sin(M.pos[i * 3] * 190) * Math.sin((M.pos[i * 3 + 1] + M.pos[i * 3 + 2]) * 190) > 0.86 ? 2.6 : 1, q = (0.35 + 0.65 * M.ao[i]) * dot; c[i * 3] = C.r * q; c[i * 3 + 1] = C.g * q; c[i * 3 + 2] = C.b * q; a[i * 4] = LAYER.canvas; a[i * 4 + 1] = 0.95; }
    addPart(k, { pos: M.pos, nor: M.nor, idx: M.idx, col: c, am: a }, () => [B.head, 1]);
  },
  fur(k, lod) { // 藏式皮帽
    const M = polygonize((x, y, z) => { let d = ell(x, y - 0.085, z + 0.008, 0.118, 0.062, 0.135) - 0.004; d = smax(d, -(y - 0.040), 0.01); return d - noise3(x * 110, y * 110, z * 110) * 0.010 - noise3(x * 45, y * 45, z * 45) * 0.008; }, lin(-0.16, 0.16, [0.006, 0.012, 0.02][lod]), lin(0.01, 0.19, [0.006, 0.012, 0.02][lod]), lin(-0.18, 0.17, [0.006, 0.012, 0.02][lod]), { aoD: [0.006, 0.014] }), n = M.pos.length / 3, c = new Float32Array(n * 3), a = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { const q = 0.3 + 0.7 * M.ao[i]; c[i * 3] = 0.30 * q; c[i * 3 + 1] = 0.19 * q; c[i * 3 + 2] = 0.10 * q; a[i * 4] = LAYER.hair; a[i * 4 + 1] = 0.95; }
    addPart(k, { pos: M.pos, nor: M.nor, idx: M.idx, col: c, am: a }, () => [B.head, 1]);
  },
};

/* ---------------- 躯干衣物 ---------------- */
const TORSO = { // y, 半宽, 半厚, 中心z
  uniform: spline([[0.66, 0.190, 0.140, 0.004], [0.76, 0.183, 0.134, 0.004], [0.84, 0.170, 0.122, 0.003], [0.895, 0.152, 0.106, 0.002], [0.95, 0.161, 0.111, 0.004], [1.05, 0.166, 0.115, 0.007], [1.18, 0.177, 0.120, 0.008], [1.29, 0.176, 0.114, 0.002], [1.36, 0.150, 0.096, -0.006], [1.405, 0.098, 0.078, -0.010], [1.435, 0.068, 0.070, -0.010], [1.48, 0.062, 0.066, -0.006]]),
  loose: spline([[0.60, 0.205, 0.150, 0.004], [0.76, 0.196, 0.144, 0.004], [0.90, 0.178, 0.128, 0.004], [1.05, 0.176, 0.122, 0.006], [1.18, 0.180, 0.122, 0.008], [1.29, 0.176, 0.114, 0.002], [1.36, 0.150, 0.096, -0.006], [1.405, 0.098, 0.078, -0.010], [1.435, 0.068, 0.070, -0.010], [1.48, 0.062, 0.066, -0.006]]),
  robe: spline([[0.20, 0.245, 0.195, 0.0], [0.60, 0.215, 0.165, 0.002], [0.84, 0.186, 0.135, 0.003], [0.90, 0.165, 0.118, 0.003], [0.98, 0.186, 0.134, 0.010], [1.10, 0.192, 0.136, 0.010], [1.25, 0.186, 0.124, 0.004], [1.36, 0.155, 0.100, -0.006], [1.41, 0.098, 0.080, -0.010], [1.44, 0.072, 0.074, -0.010], [1.48, 0.068, 0.072, -0.006]]),
};
const HEM = { uniform: 0.70, loose: 0.66, robe: 0.24 };
function jacketSDF(cut, noArm = false) {
  const T = TORSO[cut], hem = HEM[cut], belted = cut !== 'loose', sr = cut === 'uniform' ? 1 : 1.16;
  return (x0, y, z) => {
    const x = Math.abs(x0), sg = x0 < 0 ? 7.3 : 0, [, w, d0, zc] = T(y), zz = z - zc, ang = Math.atan2(x0, zz);
    const px = x / w, pz = Math.abs(zz) / d0, q = Math.pow(Math.pow(px, 2.35) + Math.pow(pz, 2.35), 1 / 2.35);
    let d = (q - 1) * Math.min(w, d0) * 0.96;
    if (y > 1.26) d = smin(d, cone(x, y, z, 0.040, 1.396, -0.012, SX, SY + 0.002, -0.006, 0.047, 0.054 * sr), 0.045);
    // 躯干衣褶
    let fo = 0;
    if (d < 0.05) {
      if (belted) { fo += 0.0075 * gau(y - 0.945, 0.055) * (noise3(ang * 5.5, y * 4, 3) - 0.35) * 1.6; fo += 0.010 * ss(0.88, 0.74, y) * (noise3(ang * 4.2 + 9, y * 1.5, 1) - 0.4) * 1.7; }
      else fo += 0.010 * ss(1.1, 0.7, y) * (noise3(ang * 3.6 + 2, y * 1.8, 1) - 0.4) * 1.7;
      const r1 = noise3((x0 + y * 0.75) * 20 + 3, (y - x0 * 0.75) * 5, z * 7); fo += 0.0048 * (1 - Math.abs(r1 * 2 - 1)) * ss(0.9, 1.0, y) * ss(1.40, 1.3, y);
      fo += 0.004 * (noise3(x0 * 16, y * 16, z * 16) - 0.5);
      d -= fo;
      if (cut === 'uniform' && z > 0 && y > hem) {
        if (y < 1.43) { d -= 0.0022 * ss(-0.010, -0.006, x0) * ss(0.026, 0.022, x0); d += 0.0028 * gau(x0 + 0.0095, 0.0035); }
        const pk = (cx, cy, hw, hh) => { const e = Math.max(Math.abs(x - cx) - hw, Math.abs(y - cy) - hh); return -0.0045 * ss(0.002, -0.004, e) + 0.0024 * gau(e - 0.002, 0.003); };
        d += pk(0.078, 1.205, 0.041, 0.048); if (Math.abs(x - 0.078) < 0.042) d += 0.003 * gau(y - 1.226 + 0.010 * (1 - Math.abs(x - 0.078) / 0.041), 0.003);
      } else if (cut !== 'uniform' && z > 0 && y > hem) d += 0.0035 * gau(x0 - (cut === 'robe' ? 0.03 + (y - 1.0) * -0.35 : 0.0), 0.004) * ss(1.44, 1.38, y);
    }
    if (noArm) return y > 1.40 ? smax(d, y - 1.462, 0.006) : d;
    // 袖
    const sx = x - SX, sy = y - SY; const s = sx * sA - sy * cA, t = sx * cA + sy * sA; // s 沿臂，t 垂直
    let a;
    if (s < DIM.ua) a = cone(x, y, z, SX, SY, -0.004, EX, EY, -0.004, 0.0550 * sr, 0.0490 * sr); else a = cone(x, y, z, EX, EY, -0.004, WX, WY, 0, 0.0485 * sr, (cut === 'uniform' ? 0.0400 : 0.056));
    if (a < 0.04) {
      const an = Math.atan2(t, z), e = s - DIM.ua; const r2 = noise3(s * 40 + sg + Math.sin(an) * 1.3, an * 0.8 + 5, sg), rr = 1 - Math.abs(r2 * 2 - 1);
      a -= 0.0085 * gau(e, 0.055) * rr * (0.7 + 0.3 * Math.cos(an)) + 0.0055 * (1 - gau(e, 0.055)) * (noise3(s * 20 + sg, an * 1.3 + Math.sin(s * 14), 2 + sg) - 0.4) + 0.006 * gau(s - 0.46, 0.035) * rr;
      if (cut === 'uniform') a -= 0.0022 * ss(0.468, 0.472, s) - 0.0;
    }
    a = Math.max(a, s - (DIM.fa + DIM.ua - (cut === 'uniform' ? 0.012 : 0.045)));
    if (s > 0.36) a = Math.max(a, -(Math.hypot(t, z) - 0.030) * (s > 0.47 ? 1 : 0) - (s > 0.47 ? 0 : 1)); // 袖口中空
    d = smin(d, a, 0.030);
    d = smax(d, hem + 0.006 * Math.sin(ang * 5) - y, 0.008);
    d = smax(d, y - 1.462, 0.006);
    if (y > 1.42) d = smax(d, -(Math.hypot(x0 / 0.96, (z + 0.008)) - 0.0565 - (y - 1.42) * 0.03), 0.004); // 领口
    if (cut === 'uniform' && y > 1.405) { d += 0.003 * gau(y - 1.415, 0.006); if (z > 0) d += 0.006 * gau(x0, 0.006) * ss(1.43, 1.45, y); }
    return d;
  };
}
function trouserSDF(wide) {
  return (x0, y, z) => {
    const x = Math.abs(x0), sg = x0 < 0 ? 5.1 : 0; let d = ell(x, y - 0.86, z - 0.0, 0.158, 0.11, 0.112);
    const zc = -0.004; let l;
    if (wide) l = y > 0.42 ? cone(x, y, z, 0.082, 0.80, 0, 0.092, 0.42, 0, 0.092, 0.080) : cone(x, y, z, 0.092, 0.42, 0, 0.092, 0.14, -0.006, 0.080, 0.076);
    else l = y > 0.42 ? cone(x, y, z, 0.082, 0.80, 0, 0.090, 0.42, 0.002, 0.090, 0.068) : cone(x, y, z, 0.090, 0.42, 0.002, 0.090, 0.33, zc, 0.068, 0.058);
    const an = Math.atan2(x - 0.088, z), rr = 1 - Math.abs(noise3(y * 26 + sg + Math.sin(an) * 1.4, an * 0.9, 3 + sg) * 2 - 1);
    l -= (0.010 * gau(y - 0.40, 0.06) + 0.0065 * gau(y - 0.74, 0.07)) * rr + 0.0055 * (noise3(x0 * 14, y * 7, z * 14 + sg) - 0.4);
    if (wide) l -= 0.008 * ss(0.5, 0.2, y) * (noise3(an * 2.2, y * 3, sg) - 0.4) * 1.6;
    d = smin(d, l, 0.028); d = Math.max(d, y - 0.95);
    return Math.max(d, (wide ? 0.155 : 0.335) - y);
  };
}
const PUT = spline([[0.05, 0.0385, 0.040, -0.006], [0.09, 0.0385, 0.041, -0.008], [0.16, 0.0425, 0.046, -0.012], [0.25, 0.0520, 0.058, -0.016], [0.32, 0.0550, 0.060, -0.013], [0.39, 0.0565, 0.060, -0.004], [0.42, 0.054, 0.058, 0]]);
const SPIRAL = 0.036;
function putteeSDF() {
  return (x0, y, z) => {
    const x = Math.abs(x0) - 0.0895, [, w, d0, zc] = PUT(y), zz = z - zc; const an = Math.atan2(x, zz) / 6.2832; let ph = y / SPIRAL + an + 0.2 * Math.sin(an * 6.28); ph -= Math.floor(ph);
    let d = (Math.hypot(x / w, zz / d0) - 1) * Math.min(w, d0); d -= 0.0042 * ph * ss(1, 0.90, ph) + 0.0015 * noise3(x0 * 60, y * 90, z * 60);
    return smax(smax(d, 0.058 - y, 0.006), y - 0.405, 0.008);
  };
}
/* 脚：局部坐标，脚踝在 (0,0.05,0)；内侧为 -x（左脚） */
function footSDF(shoe) {
  const Y = 0.012;
  if (shoe) return (x, y, z) => { let d = cone(x, y, z, 0, 0.040, -0.045, 0.002, 0.030, 0.085, 0.036, 0.034); d = smin(d, ell(x - 0.004, y - 0.028, z - 0.105, 0.040, 0.026, 0.050), 0.02); d = smin(d, cone(x, y, z, 0, shoe === 'boot' ? 0.32 : 0.15, -0.012, 0, 0.06, -0.012, shoe === 'boot' ? 0.056 : 0.040, 0.040), 0.03); d = Math.max(d, y - (shoe === 'boot' ? 0.30 : 0.10)); return smax(d, 0.004 - y, 0.008); };
  const toes = [[-0.020, 0.0165, 0.137, 0.0140], [-0.0005, 0.0145, 0.143, 0.0102], [0.0145, 0.0140, 0.136, 0.0096], [0.0275, 0.0135, 0.125, 0.0090], [0.0385, 0.0125, 0.110, 0.0086]];
  return (x, y0, z) => {
    const y = y0 - Y; let d = ell(x, y - 0.030, z + 0.050, 0.030, 0.034, 0.034);
    d = smin(d, cone(x, y, z, 0.004, 0.028, -0.03, 0.006, 0.020, 0.085, 0.026, 0.024), 0.02); d = smin(d, ell(x - 0.008, y - 0.019, z - 0.080, 0.040, 0.0185, 0.040), 0.022);
    d = smin(d, cone(x, y, z, 0, 0.085, -0.008, 0.002, 0.040, 0.045, 0.030, 0.020), 0.03); d = smin(d, cone(x, y, z, 0, 0.14, -0.012, 0, 0.05, -0.016, 0.033, 0.032), 0.02);
    d = smin(d, len(x - 0.028, y - 0.058, z + 0.012) - 0.011, 0.012); d = smin(d, len(x + 0.027, y - 0.064, z + 0.008) - 0.011, 0.012);
    for (const [tx, ty, tz, r] of toes) d = smin(d, cone(x, y, z, tx * 0.85, ty + 0.004, tz - 0.045, tx, ty, tz, r * 0.95, r), 0.0045);
    return smax(d, 0.0025 - y, 0.004);
  };
}
/* 手：局部坐标，腕在原点，指向 -y，掌心 -x（左手），拇指 +z */
function handSDF(curl) {
  const F = [[0.0285, 0.040, 0.024, 0.021, 0.0086], [0.0098, 0.0435, 0.0275, 0.022, 0.0089], [-0.0090, 0.0405, 0.026, 0.0215, 0.0085], [-0.0268, 0.0325, 0.0195, 0.0185, 0.0076]], segs = [];
  F.forEach(([z, a, b, c, r], i) => { let x = 0.002, y = -0.086 + Math.abs(i - 1.2) * 0.003, zz = z, an = 0; const st = [a, b, c], cu = [curl * 0.75 + i * 0.05, curl * 1.15, curl * 0.7]; let zd = (i - 1.4) * -0.035; for (let q = 0; q < 3; q++) { an += cu[q]; const nx = x - Math.sin(an) * st[q], ny = y - Math.cos(an) * st[q], nz = zz + zd * st[q]; segs.push([x, y, zz, nx, ny, nz, r * (1 - q * 0.07), r * (0.95 - q * 0.08), i]); x = nx; y = ny; zz = nz; } });
  const th = [[-0.003, -0.022, 0.026, -0.012, -0.052, 0.047, 0.0125, 0.0105], [-0.012, -0.052, 0.047, -0.024 - curl * 0.012, -0.078, 0.050 - curl * 0.012, 0.0100, 0.0092], [-0.024 - curl * 0.012, -0.078, 0.050 - curl * 0.012, -0.034 - curl * 0.022, -0.098, 0.045 - curl * 0.026, 0.0090, 0.0075]];
  return (x, y, z) => {
    let d = rbox(x - 0.002, y + 0.048, z - 0.001, 0.0125, 0.042, 0.0385, 0.012); d = smin(d, ell(x + 0.008, y + 0.045, z - 0.022, 0.012, 0.028, 0.016), 0.012); d = smin(d, ell(x + 0.007, y + 0.055, z + 0.020, 0.010, 0.030, 0.014), 0.012);
    let w = ell(x, 0, z, 0.0205, 1, 0.0270); w = Math.hypot(x / 0.0205, z / 0.027); w = Math.max((w - 1) * 0.0205, y - 0.05, -0.03 - y); d = smin(d, w, 0.016);
    const fg = [9, 9, 9, 9]; for (const s of segs) { const q = cone(x, y, z, s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7]); if (q < fg[s[8]]) fg[s[8]] = smin(fg[s[8]], q, 0.0025); }
    let fm = smin(fg[0], fg[1], 0.0018); fm = smin(fm, fg[2], 0.0018); fm = smin(fm, fg[3], 0.0018);
    for (let i = 0; i < 4; i++) fm = smin(fm, len(x - 0.009, y + 0.085, z - F[i][0]) - 0.0068, 0.004);
    let t = 9; for (const s of th) t = smin(t, cone(x, y, z, ...s), 0.004);
    d = smin(d, fm, 0.007); return smin(d, t, 0.009);
  };
}

/* ---------------- 权重 ---------------- */
function torsoW(x0, y, z) {
  const x = Math.abs(x0), L = x0 > 0, sx = x - SX, sy = y - SY, s = sx * sA - sy * cA, t = sx * cA + sy * sA;
  const arm = ss(-0.055, 0.060, s + Math.min(0, t) * 0.5) * ss(0.105, 0.150, x + ss(1.2, 1.3, y) * 0.02) * ss(-0.115, -0.060, t);
  if (arm > 0.999 || (x > 0.24)) { const e = ss(DIM.ua - 0.055, DIM.ua + 0.055, s), a = x > 0.24 ? 1 : arm; return a >= 0.999 ? [L ? B.shL : B.shR, 1 - e, L ? B.elL : B.elR, e] : [L ? B.shL : B.shR, a * (1 - e), L ? B.elL : B.elR, a * e, B.chest, 1 - a]; }
  const ch = ss(0.98, 1.14, y), hp = 1 - ss(0.86, 0.96, y), sp = Math.max(0, 1 - ch - hp); const b = 1 - arm;
  if (y < 0.86) { const k = ss(0.84, 0.62, y) * 0.62, m = ss(-0.05, 0.05, x0); return [B.hips, 1 - k, B.thL, k * m, B.thR, k * (1 - m)]; }
  return arm > 0 ? [B.chest, ch * b, B.spine, sp * b, B.hips, hp * b, L ? B.shL : B.shR, arm] : [B.chest, ch, B.spine, sp, B.hips, hp];
}
function legW(x0, y, z) {
  const m = ss(-0.03, 0.03, x0), hp = ss(0.70, 0.86, y - Math.abs(x0) * -0.1), kn = 1 - ss(0.345, 0.475, y);
  if (y < 0.55) return x0 > 0 ? [B.thL, 1 - kn, B.knL, kn] : [B.thR, 1 - kn, B.knR, kn];
  return [B.hips, hp, B.thL, (1 - hp) * m, B.thR, (1 - hp) * (1 - m)];
}

/* ---------------- 装备：沿衣物表面走带子 ---------------- */
function hug(f, px, py, pz, dx, dy, dz, off) { let t = 0.80; for (let i = 0; i < 60; i++) { const d = f(px + dx * t, py + dy * t, pz + dz * t) - off; if (d < 0.0008) break; t -= d * 0.8; if (t < 0.02) break; } return [px + dx * t, py + dy * t, pz + dz * t]; }
/** 绕躯干一圈的闭合路径：过 c 点、法线 n 的平面 */
function loop(f, c, n, off, N = 48) {
  const nn = new THREE.Vector3(...n).normalize(), u = new THREE.Vector3(0, 0, 1).addScaledVector(nn, -nn.z).normalize(), v = new THREE.Vector3().crossVectors(nn, u), r = [];
  for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, d = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a)); r.push(new THREE.Vector3(...hug(f, c[0], c[1], c[2], d.x, d.y, d.z, off))); } return r;
}
function ribbon(f, pts, w, th, closed = true) {
  const n = pts.length, pos = [], idx = [], N = new THREE.Vector3(), T = new THREE.Vector3(), S = new THREE.Vector3(), e = 0.004;
  const m = closed ? n + 1 : n;
  for (let i = 0; i < m; i++) { const p = pts[i % n]; T.subVectors(pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)]).normalize(); N.set(f(p.x + e, p.y, p.z) - f(p.x - e, p.y, p.z), f(p.x, p.y + e, p.z) - f(p.x, p.y - e, p.z), f(p.x, p.y, p.z + e) - f(p.x, p.y, p.z - e)).normalize(); S.crossVectors(T, N).normalize(); N.crossVectors(S, T);
    for (const [a, b] of [[-1, 0], [-0.86, 1], [0.86, 1], [1, 0]]) pos.push(p.x + S.x * a * w / 2 + N.x * b * th, p.y + S.y * a * w / 2 + N.y * b * th, p.z + S.z * a * w / 2 + N.z * b * th); }
  for (let i = 0; i < m - 1; i++) for (let j = 0; j < 3; j++) { const a = i * 4 + j; idx.push(a, a + 1, a + 4, a + 1, a + 5, a + 4); }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g = g.toNonIndexed(); g.computeVertexNormals(); return g;
}
function sausage(pts, r, o, kit) { // 米袋：扎成一节一节
  const cv = new THREE.CatmullRomCurve3(pts, true), n = o.lod ? 40 : 110, m = o.lod ? 7 : 12; const fr = cv.computeFrenetFrames(n, true);
  const g = surface((u, v) => { const i = Math.round(v * n) % n, p = cv.getPointAt(v % 1), a = -u * Math.PI * 2, R = r * (1 + 0.13 * Math.sin(v * Math.PI * 2 * 9) + 0.12 * (noise3(Math.cos(a) * 2 + v * 40, Math.sin(a) * 2, 1) - 0.5)); const N = fr.normals[i], Bn = fr.binormals[i]; return [p.x + (N.x * Math.cos(a) + Bn.x * Math.sin(a)) * R, p.y + (N.y * Math.cos(a) + Bn.y * Math.sin(a)) * R, p.z + (N.z * Math.cos(a) + Bn.z * Math.sin(a)) * R]; }, m, n, true);
  kit.add(g, o);
}

const J = {}; const jf = (c, n) => J[c + (n ? 1 : 0)] ??= jacketSDF(c, n);
const PC = new Map(); // 雕刻结果缓存：同一套衣服换装备时不必重算
const part = (key, fn) => { let r = PC.get(key); if (!r) PC.set(key, r = cached(key, fn)); return r; };
const geoBody = new Map();
/** kind: red/enemy/villager/woman/tibetan；gear: {pack,hat,rice,satchel,bandolier,mg,...} */
export function bodyGeo(kind, gear, lod) {
  const key = JSON.stringify([kind, gear, lod]); let g = geoBody.get(key); if (g) return g;
  const soldier = kind === 'red' || kind === 'enemy', cut = soldier ? 'uniform' : kind === 'tibetan' ? 'robe' : 'loose', f = jf(cut), k = [1, 2.1, 4][lod], kit = new Kit(11);
  kit.skin((x, y, z, o) => o.bone !== undefined ? (typeof o.bone === 'function' ? o.bone(x, y, z) : [o.bone, 1]) : y > 0.86 ? torsoW(x, y, z) : legW(x, y, z));
  const skin = (M, c, l, r, W, cf) => { const n = M.pos.length / 3, col = new Float32Array(n * 3), am = new Float32Array(n * 4), C = new THREE.Color(c); for (let i = 0; i < n; i++) { const x = M.pos[i * 3], y = M.pos[i * 3 + 1], z = M.pos[i * 3 + 2]; let q = 0.22 + 0.78 * M.ao[i] * M.ao[i]; const e = cf ? cf(x, y, z) : 1, cr = Array.isArray(e) ? e : [e, e, e]; col[i * 3] = C.r * q * cr[0]; col[i * 3 + 1] = C.g * q * cr[1]; col[i * 3 + 2] = C.b * q * cr[2]; am[i * 4] = LAYER[l]; am[i * 4 + 1] = r; } addPart(kit, { ...M, col, am }, W); };
  // 上衣
  const c1 = 0.0085 * k, h0 = HEM[cut] - 0.02;
  const JM = part('J' + cut + lod, () => polygonize(f, axis([-0.56, -0.035, c1], [-0.035, 0.035, lod ? c1 : 0.0055], [0.035, 0.56, c1]), axis([h0, 0.90, c1 * 1.15], [0.90, 1.475, c1]), lin(-0.19 - (cut === 'robe' ? 0.03 : 0), 0.19 + (cut === 'robe' ? 0.03 : 0), c1), { ao: 0.8, aoD: [0.008, 0.020, 0.045], eps: 0.002 * Math.sqrt(k) }));
  const wear = (x, y, z) => { const w = fbm3(x * 9, y * 9, z * 9, 3), p = noise3(x * 55, y * 55, z * 55); return (0.80 + 0.36 * w) * (0.94 + 0.12 * p); };
  skin(JM, 0xffffff, 'cloth', 0.96, torsoW, (x, y, z) => { let q = wear(x, y, z); if (soldier) { const px = Math.abs(x), patch = (cx, cy, h, w) => Math.max(Math.abs(px - cx) - w, Math.abs(y - cy) - h) < 0; if (kind === 'red' && x > 0 && x > 0.32 && x < 0.40 && y > 1.09 && y < 1.17 && z < 0) q *= 0.72; } return q; });
  // 裤
  const wide = !soldier, tf = trouserSDF(wide), c2 = 0.0095 * k;
  if (kind !== 'tibetan') skin(part('T' + kind + lod, () => polygonize(tf, lin(-0.21, 0.21, c2), lin(wide ? 0.13 : 0.315, cut === 'uniform' ? 0.90 : 0.86, c2), lin(-0.15, 0.15, c2), { ao: 0.8, eps: 0.002 * Math.sqrt(k), aoD: [0.008, 0.02, 0.04] })), kind === 'villager' || kind === 'woman' ? 0x23262e : 0xe2e2e2, wide ? 'canvas' : 'cloth', 0.96, legW, (x, y, z) => wear(x + 3, y, z) * (kind === 'red' && x < 0 && z > 0.02 && Math.abs(x + 0.09) < 0.032 && Math.abs(y - 0.47) < 0.04 ? 0.7 : 1));
  // 绑腿
  if (soldier) skin(part('P' + lod, () => polygonize(putteeSDF(), axis([-0.16, -0.02, 0.0065 * k], [-0.02, 0.02, 0.02], [0.02, 0.16, 0.0065 * k]), lin(0.045, 0.415, 0.0062 * k), lin(-0.09, 0.07, 0.0065 * k), { ao: 0.7, eps: 0.0015 * k, aoD: [0.005, 0.012, 0.03] })), kind === 'red' ? 0x86806a : 0x6d6748, 'canvas', 0.97, legW, (x0, y, z) => { const x = Math.abs(x0) - 0.0895, [, , , zc] = PUT(y), an = Math.atan2(x, z - zc) / 6.2832; let ph = y / SPIRAL + an + 0.2 * Math.sin(an * 6.28); ph -= Math.floor(ph); return (lod === 2 ? 0.85 : 0.50 + 0.5 * ss(0.0, 0.22, ph)) * (0.85 + 0.3 * noise3(x0 * 30, y * 30, z * 30)); });
  else if (kind !== 'tibetan') { const cf = (x0, y, z) => { const x = Math.abs(x0) - 0.09, [, w, d0, zc] = PUT(y); return Math.max((Math.hypot(x / (w * 0.92), (z - zc) / (d0 * 0.92)) - 1) * w, y - 0.22, 0.05 - y); }; skin(polygonize(cf, lin(-0.16, 0.16, 0.01 * k), lin(0.04, 0.23, 0.012 * k), lin(-0.08, 0.06, 0.01 * k), { ao: 0 }), 0xffffff, 'skin', 0.7, legW); }
  // 脚
  const shoe = kind === 'enemy' ? 'shoe' : kind === 'tibetan' ? 'boot' : kind === 'woman' ? 'shoe' : null, ff = footSDF(shoe), c3 = (shoe ? 0.0062 : 0.0046) * k;
  const FM = part('F' + kind + lod, () => polygonize(ff, lin(-0.06, 0.065, c3), lin(-0.004, shoe === 'boot' ? 0.31 : 0.115, c3), lin(-0.095, 0.168, c3), { ao: 0.7, eps: 0.0012 * k, aoD: [0.004, 0.01, 0.02] }));
  for (const s of [1, -1]) {
    const M = mirror(FM, s, s * DIM.thX), W = () => [s > 0 ? B.ftL : B.ftR, 1], WA = (x, y) => { const q = ss(0.055, 0.105, y); return s > 0 ? [B.ftL, 1 - q, B.knL, q] : [B.ftR, 1 - q, B.knR, q]; };
    skin(M, shoe ? (kind === 'tibetan' ? 0x4a2c1c : 0x16151a) : 0xf0e4dc, shoe ? (kind === 'tibetan' ? 'leather' : 'canvas') : 'skin', shoe ? 0.85 : 0.7, WA, (x, y, z) => shoe ? 0.9 : (y < 0.03 ? 0.62 : 0.82) + 0.2 * noise3(x * 40, y * 40, z * 40));
    if (!shoe) kit.at(s * DIM.thX, 0, 0, 0, 0, 0, [s, 1, 1], () => sandal(kit, W()[0], lod));
    else if (kind === 'enemy' || kind === 'woman') kit.at(s * DIM.thX, 0, 0, 0, 0, 0, [s, 1, 1], () => kit.add(sole(0.010, 1.04), { c: kind === 'woman' ? 0xb8ae98 : 0x2a1c12, l: 'leather', bone: W()[0] }, 0, 0.003, 0));
  }
  // 手
  const hf = handSDF(gear.grip ?? 0.62), c4 = 0.0040 * k, HM = part('H' + (gear.grip ?? 0) + lod, () => polygonize(hf, lin(-0.085, 0.03, c4), lin(-0.185, 0.05, c4), lin(-0.05, 0.072, c4), { ao: 0.8, eps: 0.001 * k, aoD: [0.004, 0.010, 0.02] }));
  for (const s of [1, -1]) {
    const M = mirror(HM, s, 0), mt = new THREE.Matrix4().makeRotationZ(s * ARM_A).setPosition(s * WX, WY, 0); M.P = M.pos.slice(); M.N = M.nor.slice(); const v = new THREE.Vector3(), rot = new THREE.Matrix3().setFromMatrix4(mt);
    const loc = M.P; for (let i = 0; i < M.pos.length; i += 3) { v.set(M.pos[i], M.pos[i + 1], M.pos[i + 2]).applyMatrix4(mt); M.pos[i] = v.x; M.pos[i + 1] = v.y; M.pos[i + 2] = v.z; v.set(M.nor[i], M.nor[i + 1], M.nor[i + 2]).applyMatrix3(rot); M.nor[i] = v.x; M.nor[i + 1] = v.y; M.nor[i + 2] = v.z; }
    let vi = 0; skin(M, 0xf2e2d8, 'skin', 0.66, () => [s > 0 ? B.handL : B.handR, 1], () => { const y = loc[vi * 3 + 1], x = loc[vi * 3], z = loc[vi * 3 + 2]; vi++; const kn = gau(y + 0.086, 0.010) * 0.12; return [(0.92 + 0.2 * noise3(x * 60, y * 60, z * 60)), 0.9 - kn + 0.1 * noise3(x * 60, y * 60, z * 60), 0.87 - kn]; });
  }
  const ft = jf(cut, true); if (soldier) uniformBits(kit, ft, kind, gear, lod); else folkBits(kit, ft, kind, gear, lod);
  g = kit.geometry(); g.userData.shared = true; geoBody.set(key, g); return g;
}
function mirror(M, s, dx) { const n = M.pos.length, p = new Float32Array(n), q = new Float32Array(n); for (let i = 0; i < n; i += 3) { p[i] = M.pos[i] * s + dx; p[i + 1] = M.pos[i + 1]; p[i + 2] = M.pos[i + 2]; q[i] = M.nor[i] * s; q[i + 1] = M.nor[i + 1]; q[i + 2] = M.nor[i + 2]; } let idx = M.idx; if (s < 0) { idx = M.idx.slice(); for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } } return { pos: p, nor: q, idx, ao: M.ao }; }
function sole(h, s = 1) { const sh = new THREE.Shape(); const L = [[-0.030, -0.075], [-0.036, -0.03], [-0.034, 0.03], [-0.044, 0.09], [-0.040, 0.135], [-0.018, 0.158], [0.010, 0.158], [0.036, 0.138], [0.050, 0.10], [0.046, 0.06], [0.034, 0.0], [0.034, -0.05], [0.022, -0.085], [-0.014, -0.090]]; const cv = new THREE.CatmullRomCurve3(L.map(p => new THREE.Vector3(p[0] * s, p[1] * s, 0)), true).getPoints(40); cv.forEach((p, i) => i ? sh.lineTo(p.x, p.y) : sh.moveTo(p.x, p.y)); const g = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2 }); g.rotateX(Math.PI / 2); g.scale(1, 1, 1); g.translate(0, h + 0.002, 0); return g; }
export function sandal(kit, bone, lod) { // 草鞋
  kit.add(sole(0.009), { c: 0xa8874a, l: 'straw', r: 0.95, bone });
  if (lod === 2) return; const o = { c: 0x9a7a40, l: 'straw', r: 0.95, seg: 5, bone };
  for (const s of [-1, 1]) { kit.tube([[-0.009, 0.014, 0.128], [-0.008 + s * 0.008, 0.044, 0.095], [s * 0.030 + 0.004, 0.040, 0.055], [s * 0.036, 0.016, 0.028]], 0.0034, o); kit.tube([[s * 0.036, 0.016, 0.028], [s * 0.038, 0.038, -0.02], [s * 0.026, 0.058, -0.062], [0, 0.062, -0.082]], 0.0032, o); }
  kit.tube([[-0.040, 0.030, 0.0], [-0.030, 0.082, 0.022], [0, 0.092, 0.040], [0.030, 0.082, 0.022], [0.040, 0.030, 0.0]], 0.0034, o);
  if (lod === 0) for (let i = 0; i < 5; i++) kit.tube([[-0.040 + i * 0.001, 0.010, 0.075 + i * 0.012], [-0.030, 0.036 - i * 0.001, 0.078 + i * 0.012], [0.02, 0.037 - i * 0.001, 0.078 + i * 0.011], [0.048 - i * 0.002, 0.010, 0.07 + i * 0.011]], 0.0022, o);
}
function quilt(kit, o, W, H, D, lod) { // 井字捆扎的被包
  const h = [0.010, 0.020, 0.035][lod], M = cached('quilt' + [W, H, D, lod], () => polygonize((x, y, z) => { const c = Math.min(gau(0, 1), 1); let d = rbox(x, y, z, W / 2, H / 2, D / 2, 0.035); const st = gau(Math.abs(x) - W * 0.22, 0.013) + gau(Math.abs(y) - H * 0.24, 0.013); d -= 0.012 * (1 - Math.min(1, st)) - 0.006 + 0.010 * (noise3(x * 14, y * 14, z * 14) - 0.5) + 0.004 * Math.sin(y * 130 + noise3(x * 9, y * 9, z) * 4) * ss(0.4, 1, Math.abs(z) / (D / 2)) * 0; if (Math.abs(x) > W * 0.42) d += 0.005 * Math.sin(Math.hypot(y / H, z / D) * 34); return d; }, lin(-W / 2 - 0.03, W / 2 + 0.03, h), lin(-H / 2 - 0.03, H / 2 + 0.03, h), lin(-D / 2 - 0.03, D / 2 + 0.03, h), { ao: 0.9, aoD: [0.01, 0.025, 0.05] }));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(M.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(M.nor, 3)); g.setIndex(new THREE.BufferAttribute(M.idx, 1)); const n = M.ao.length, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.fill(0.2 + 0.8 * M.ao[i], i * 3, i * 3 + 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  kit.add(g, o); if (lod < 2) for (const s of [-1, 1]) { kit.add(new THREE.TorusGeometry(0.5, 0.012, 4, 28), { c: 0x4a4230, l: 'canvas', bone: o.bone }, xf(s * W * 0.22, 0, 0, 0, Math.PI / 2, 0, [D * 0.98, H * 0.98, 0.4])); kit.add(new THREE.TorusGeometry(0.5, 0.012, 4, 28), { c: 0x4a4230, l: 'canvas', bone: o.bone }, xf(0, s * H * 0.24, 0, Math.PI / 2, 0, 0, [W * 0.97, D * 0.98, 0.4])); }
}
function uniformBits(kit, f, kind, gear, lod) {
  const N = lod === 0 ? 56 : lod === 1 ? 24 : 12, red = kind === 'red', ch = B.chest;
  // 腰带
  kit.add(ribbon(f, loop(f, [0, 0.905, 0], [0, 1, 0.04], 0.001, N), 0.044, 0.0045), { c: red ? 0x3a2413 : 0x2e1c10, l: 'leather', r: 0.62, j: 0.05 });
  const bk = hug(f, 0, 0.905, 0, 0, 0, 1, 0.006); kit.add(new THREE.TorusGeometry(0.018, 0.0032, 6, 4).rotateZ(Math.PI / 4), { c: 0x8a7238, l: 'metal', r: 0.4, m: 0.85, bone: B.hips }, xf(0.012, bk[1], bk[2], 0, 0, 0, [1.25, 1, 1])); if (lod === 0) kit.box(0.03, 0.004, 0.004, { c: 0x8a7238, l: 'metal', r: 0.4, m: 0.85, bone: B.hips }, 0.012, bk[1], bk[2] + 0.004);
  // 扣子
  if (lod < 2) for (let i = 0; i < 6; i++) { const y = 1.425 - i * 0.092; if (Math.abs(y - 0.905) < 0.03) continue; const p = hug(f, 0.008, y, 0, 0, 0, 1, 0); kit.add(new THREE.CylinderGeometry(0.0062, 0.0068, 0.0035, 10).rotateX(Math.PI / 2), { c: red ? 0x6a5a40 : 0x7a6a3a, l: 'plain', r: 0.45, m: red ? 0 : 0.5 }, p[0], p[1], p[2] + 0.001); }
  // 领章
  if (red || lod < 2) for (const s of [-1, 1]) { const d = [s * 0.45, 0, 0.89], p = hug(f, 0, 1.441, -0.006, d[0], 0, d[2], 0.0015); kit.add(chamfer(0.030, 0.021, 0.003, 0.0008), { c: red ? 0xb00c12 : 0x9a1a18, l: 'canvas', r: 0.9, e: red ? 0.04 : 0, bone: ch, j: 0 }, p[0], p[1], p[2], -0.08, s * 0.47, 0); }
  if (gear.rice) { const pts = loop(f, [0, 1.20, 0], [0.90, 0.435, 0.0], 0.022, 30); sausage(pts, 0.029, { c: 0xa39878, l: 'canvas', r: 0.97, lod }, kit); }
  if (gear.satchel) {
    kit.add(ribbon(f, loop(f, [0, 1.20, 0], [-0.90, 0.435, 0.05], 0.003, N), 0.026, 0.003), { c: 0x6a6248, l: 'canvas', r: 0.95 });
    kit.at(-0.198, 0.80, -0.012, 0, -1.45, 0.05, () => { kit.add(chamfer(0.20, 0.165, 0.048, 0.016), { c: 0x7d7454, l: 'canvas', bone: B.hips }); kit.add(chamfer(0.204, 0.095, 0.008, 0.003), { c: 0x857b5a, l: 'canvas', bone: B.hips }, 0, 0.038, 0.027); kit.add(starGeo(0.016, 0.0066, 0.002), { c: red ? 0xa81016 : 0x555040, bone: B.hips }, 0, 0.018, 0.0325); kit.box(0.014, 0.034, 0.005, { c: 0x4a3018, l: 'leather', bone: B.hips }, 0, -0.018, 0.031); });
  }
  if (gear.bandolier) { // 布制子弹带，一格一格
    const L = loop(f, [0, 1.20, 0], [0.88, 0.47, 0.0], 0.006, 44), g = ribbon(f, L, 0.052, 0.010); kit.add(g, { c: 0x857a58, l: 'canvas', r: 0.95 });
    if (lod < 2) { const e = 0.004; for (let i = 0; i < 44; i += 2) { const p = L[i], q = L[(i + 1) % 44], n = new THREE.Vector3(f(p.x + e, p.y, p.z) - f(p.x - e, p.y, p.z), f(p.x, p.y + e, p.z) - f(p.x, p.y - e, p.z), f(p.x, p.y, p.z + e) - f(p.x, p.y, p.z - e)).normalize(), t = q.clone().sub(p).normalize(), s = new THREE.Vector3().crossVectors(n, t).normalize(); const m = new THREE.Matrix4().makeBasis(t, s, n).setPosition(p.clone().addScaledVector(n, 0.013)); kit.add(chamfer(0.031, 0.048, 0.016, 0.006), { c: 0x8f8460, l: 'canvas' }, m); } }
  }
  if (gear.pouch) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const a = s * (0.32 + i * 0.36), p = hug(f, 0, 0.905, 0, Math.sin(a), 0, Math.cos(a), 0.018); kit.at(p[0], p[1] - 0.004, p[2], 0, a, 0, () => { kit.add(chamfer(0.052, 0.066, 0.034, 0.008), { c: 0x4a2e18, l: 'leather', r: 0.6 }); kit.add(chamfer(0.055, 0.036, 0.007, 0.0025), { c: 0x3e2614, l: 'leather', r: 0.55 }, 0, 0.017, 0.018); kit.ball(0.004, { c: 0x8a7a40, l: 'metal', m: 0.8, r: 0.4, seg: 6, hs: 5 }, 0, 0.004, 0.023); }); }
  if (gear.pack) {
    const c = red ? [0x787560, 0x6b6e60, 0x807858][gear.v ?? 0] : 0x55513a, zb = -0.205;
    kit.at(0, 1.185, zb, 0.05, 0, 0, () => { quilt(kit, { c, l: 'canvas', r: 0.97, bone: ch }, 0.30, 0.33, 0.135, lod); });
    // 背带
    for (const s of [-1, 1]) { const pts = [];
      for (const t of [2.55, 2.1, 1.7, 1.3, 0.85, 0.4, 0.0]) pts.push(new THREE.Vector3(...hug(f, s * 0.092, 1.25, 0, 0, Math.sin(t), Math.cos(t), 0.002)));
      for (const [a, y] of [[0.75, 1.17], [1.1, 1.13], [1.5, 1.10], [1.9, 1.09], [2.3, 1.09]]) pts.push(new THREE.Vector3(...hug(f, 0, y, 0, s * Math.sin(a), 0, Math.cos(a), 0.002)));
      kit.add(ribbon(f, new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5).getPoints(lod === 0 ? 40 : 14), 0.030, 0.0035, false), { c: 0x57503a, l: 'canvas', r: 0.95 }); }
    if (red && lod < 2) { // 备用草鞋、搪瓷缸
      kit.at(0.125, 1.03, -0.285, 0.2, 0, 0.25, () => { for (const s of [-1, 1]) kit.add(sole(0.009, 0.92), { c: 0xa98a4c, l: 'straw', bone: ch }, s * 0.012, 0.02, 0.0, Math.PI / 2 + s * 0.05, 0, s * 0.12); });
      kit.at(-0.165, 1.00, -0.20, 0, 0.6, 0.12, () => { kit.lathe([[0, 0], [0.036, 0], [0.039, 0.006], [0.039, 0.078], [0.0415, 0.081], [0.0405, 0.083], [0.036, 0.080], [0.036, 0.008], [0, 0.008]], { c: 0x9a978c, l: 'plain', r: 0.32, seg: 18, bone: ch }); kit.tube([[0.038, 0.064, 0], [0.062, 0.060, 0], [0.064, 0.030, 0], [0.038, 0.020, 0]], 0.0036, { c: 0xcfcabc, l: 'plain', r: 0.3, bone: ch }); kit.add(new THREE.TorusGeometry(0.0405, 0.0018, 4, 18).rotateX(Math.PI / 2), { c: 0x1d2a55, l: 'plain', r: 0.4, bone: ch }, 0, 0.082, 0); });
    }
  }
  if (gear.douli) kit.at(0.01, 1.19, gear.pack ? -0.30 : -0.155, -Math.PI / 2 - 0.10, 0, 0.0, () => strawHat(kit, 0.265, 0.115, { lod, bone: ch }));
  if (gear.sword) kit.at(-0.02, 1.19, -0.165, 0, 0, 0.62, () => { // 大刀
    kit.extrude([[-0.030, -0.36], [0.022, -0.36], [0.030, 0.05], [0.040, 0.22], [0.012, 0.34], [-0.022, 0.20]], 0.006, { c: 0x9a9ea2, l: 'metal', r: 0.32, m: 0.9, b: 0.002, bone: ch }, 0, -0.08, 0, 0, 0, Math.PI); kit.cyl(0.013, 0.013, 0.20, { c: 0x6a1712, l: 'canvas', bone: ch }, 0, 0.385, 0); kit.add(new THREE.TorusGeometry(0.022, 0.005, 6, 16), { c: 0x7a7e82, l: 'metal', m: 0.8, r: 0.4, bone: ch }, 0, 0.505, 0); kit.box(0.10, 0.012, 0.024, { c: 0x5a5e62, l: 'metal', m: 0.8, r: 0.45, bone: ch }, 0, 0.283, 0);
    kit.add(surface((u, v) => [0.012 + (u - 0.5) * 0.05 + Math.sin(v * 5) * 0.02, 0.50 - v * 0.24, -0.014 - Math.sin(v * 4 + u) * 0.018], 6, 14), { c: 0xb01418, l: 'canvas', bone: ch }); kit.add(surface((u, v) => [0.012 + (0.5 - u) * 0.05 + Math.sin(v * 5) * 0.02, 0.50 - v * 0.24, -0.015 - Math.sin(v * 4 + 1 - u) * 0.018], 6, 14), { c: 0xb01418, l: 'canvas', bone: ch }); });
  if (gear.nades) for (let i = 0; i < 4; i++) { const a = [0.55, 0.85, -0.55, -0.85][i], p = hug(f, 0, 0.90, 0, Math.sin(a), 0, Math.cos(a), 0.02); kit.at(p[0], p[1], p[2], 0, a, 0, () => grenadeStick(kit, B.hips)); }
  if (gear.bugle) kit.at(-0.10, 1.10, 0.155, 0.1, -0.5, 1.9, () => bugle(kit, ch));
}
export function grenadeStick(kit, bone) { kit.cyl(0.011, 0.012, 0.13, { c: 0x7a5a34, l: 'wood', bone }, 0, 0.05, 0); kit.cyl(0.0245, 0.0245, 0.075, { c: 0x2c2e28, l: 'metal', r: 0.6, m: 0.5, bone, seg: 12 }, 0, -0.05, 0); kit.cyl(0.0255, 0.0255, 0.006, { c: 0x2c2e28, l: 'metal', r: 0.6, m: 0.5, bone }, 0, -0.012, 0); }
export function bugle(kit, bone) {
  const br = { c: 0xa87e34, l: 'metal', r: 0.30, m: 0.95, bone, j: 0 };
  kit.tube([[0, -0.17, 0], [0, 0.0, 0], [0, 0.10, 0.004], [0.028, 0.135, 0.006], [0.056, 0.10, 0.006], [0.056, -0.04, 0.006], [0.030, -0.075, 0.004], [0.004, -0.045, 0.012], [0.004, 0.05, 0.014]], 0.0062, { ...br, seg: 8 });
  kit.lathe([[0.006, 0], [0.008, 0.05], [0.013, 0.10], [0.024, 0.135], [0.046, 0.158], [0.049, 0.160], [0.045, 0.157], [0.02, 0.13], [0.008, 0.09]], br, 0.004, 0.05, 0.014); kit.lathe([[0.004, 0], [0.011, -0.012], [0.012, -0.018], [0.006, -0.012]], br, 0, -0.168, 0);
  kit.tube([[0.0, 0.05, 0], [0.02, -0.02, 0.03], [0.045, 0.04, 0.02]], 0.004, { c: 0xb01418, l: 'canvas', bone }); kit.add(surface((u, v) => [0.02 + (u - 0.5) * 0.07 * (0.5 + v), -0.02 - v * 0.11, 0.03 + Math.sin(u * 6 + v * 3) * 0.008], 8, 6), { c: 0xb81418, l: 'canvas', bone }); kit.add(surface((u, v) => [0.02 + (0.5 - u) * 0.07 * (0.5 + v), -0.02 - v * 0.11, 0.029 + Math.sin((1 - u) * 6 + v * 3) * 0.008], 8, 6), { c: 0xb81418, l: 'canvas', bone });
}
function folkBits(kit, f, kind, gear, lod) {
  const N = lod ? 24 : 48;
  if (kind === 'tibetan') { kit.add(ribbon(f, loop(f, [0, 0.905, 0], [0, 1, 0], 0.002, N), 0.10, 0.012), { c: 0x9a2a1c, l: 'canvas' }); kit.add(ribbon(f, loop(f, [0, 1.36, -0.01], [0.55, 0.8, -0.2], 0.004, N), 0.07, 0.014), { c: 0xb8a68a, l: 'hair', r: 0.95 }); kit.tube(loop(f, [0, 1.30, 0], [0, 0.75, 0.66], 0.008, 30), 0.009, { c: 0x8a2a18, l: 'plain', r: 0.4, closed: true }); return; }
  if (kind === 'villager') { kit.add(ribbon(f, loop(f, [0, 0.93, 0], [0, 1, 0.03], 0.002, N), 0.07, 0.009), { c: 0x3a3632, l: 'canvas' }); if (lod < 2) for (let i = 0; i < 5; i++) { const p = hug(f, 0, 1.42 - i * 0.105, 0, 0, 0, 1, 0.002); if (Math.abs(p[1] - 0.93) < 0.05) continue; kit.tube([[-0.034, p[1], p[2] - 0.004], [0, p[1] + 0.001, p[2] + 0.004], [0.034, p[1], p[2] - 0.004]], 0.0032, { c: 0x15161a, l: 'cloth' }); kit.ball(0.007, { c: 0x15161a, seg: 8, hs: 6 }, 0.004, p[1], p[2] + 0.004); } }
  if (kind === 'woman') { // 围裙
    const g = surface((u, v) => { const a = (u - 0.5) * 1.9, y = 1.16 - v * 0.52, p = hug(f, 0, y, 0, Math.sin(a), 0, Math.cos(a), 0.006 + 0.012 * v + 0.006 * Math.sin(u * 22) * v); const w = y > 0.98 ? 0.55 : 1; const a2 = a * w, q = hug(f, 0, y, 0, Math.sin(a2), 0, Math.cos(a2), 0.006 + 0.010 * v + 0.007 * Math.sin(u * 22) * v); return q; }, lod ? 12 : 36, lod ? 8 : 24);
    kit.add(g, { c: gear.apron ?? 0x26365a, l: 'canvas', f: (x, y, z) => (y > 1.12 || (y < 0.70) ? 1.9 : 1) * (0.85 + 0.3 * noise3(x * 20, y * 20, z * 20)) }); kit.add(ribbon(f, loop(f, [0, 0.965, 0], [0, 1, 0], 0.005, N), 0.028, 0.004), { c: 0x1c2438, l: 'canvas' });
  }
}
