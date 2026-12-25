// 距离场雕刻：图元、平滑布尔、表面网格化（Surface Nets，支持疏密不均的网格轴）
export const len = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => -smin(-a, -b, k);
export const ell = (x, y, z, rx, ry, rz) => { const a = x / rx, b = y / ry, c = z / rz, k0 = Math.sqrt(a * a + b * b + c * c), d = a / rx, e = b / ry, f = c / rz, k1 = Math.sqrt(d * d + e * e + f * f); return k1 < 1e-9 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1; };
/** 两端半径不同的胶囊 */
export function cone(x, y, z, ax, ay, az, bx, by, bz, r1, r2) {
  const px = x - ax, py = y - ay, pz = z - az, dx = bx - ax, dy = by - ay, dz = bz - az; let t = (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz); t = t < 0 ? 0 : t > 1 ? 1 : t;
  return len(px - dx * t, py - dy * t, pz - dz * t) - (r1 + (r2 - r1) * t);
}
export const rbox = (x, y, z, hx, hy, hz, r) => { const a = Math.abs(x) - hx + r, b = Math.abs(y) - hy + r, c = Math.abs(z) - hz + r; return len(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0) - r; };
const h3 = (x, y, z) => { let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 ^ 0x5bd1e995); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
export function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z); let u = x - xi, v = y - yi, w = z - zi; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(h3(xi, yi, zi), h3(xi + 1, yi, zi), u), l(h3(xi, yi + 1, zi), h3(xi + 1, yi + 1, zi), u), v), l(l(h3(xi, yi, zi + 1), h3(xi + 1, yi, zi + 1), u), l(h3(xi, yi + 1, zi + 1), h3(xi + 1, yi + 1, zi + 1), u), v), w);
}
export const fbm3 = (x, y, z, o = 3) => { let s = 0, a = 0.5, t = 0; for (let i = 0; i < o; i++) { s += a * noise3(x, y, z); t += a; x = x * 2.03 + 5.1; y = y * 2.03 + 1.7; z = z * 2.03 + 9.2; a *= 0.5; } return s / t; };
export const lin = (a, b, h) => { const n = Math.max(2, Math.ceil((b - a) / h)), r = new Float32Array(n + 1); for (let i = 0; i <= n; i++) r[i] = a + (b - a) * i / n; return r; };
/** 疏密可变的坐标轴：zones [[a,b,h],...] 连续拼接 */
export const axis = (...zones) => { const r = [zones[0][0]]; for (const [a, b, h] of zones) { const n = Math.max(1, Math.round((b - a) / h)); for (let i = 1; i <= n; i++) r.push(a + (b - a) * i / n); } return new Float32Array(r); };

/** 网格化。返回 {pos, nor, idx, ao} */
export function polygonize(f, xs, ys, zs, { ao = 0.6, eps = 0.0012, aoD = [0.008, 0.02, 0.045] } = {}) {
  const nx = xs.length, ny = ys.length, nz = zs.length, V = new Float32Array(nx * ny * nz), id = (i, j, k) => (k * ny + j) * nx + i, B = 5;
  for (let k0 = 0; k0 < nz; k0 += B) for (let j0 = 0; j0 < ny; j0 += B) for (let i0 = 0; i0 < nx; i0 += B) {
    const i1 = Math.min(nx, i0 + B), j1 = Math.min(ny, j0 + B), k1 = Math.min(nz, k0 + B);
    // 相邻块的体素也要覆盖，故半径按 +1 格取
    const xa = xs[Math.max(0, i0 - 1)], xb = xs[Math.min(nx - 1, i1)], ya = ys[Math.max(0, j0 - 1)], yb = ys[Math.min(ny - 1, j1)], za = zs[Math.max(0, k0 - 1)], zb = zs[Math.min(nz - 1, k1)];
    const c = f((xa + xb) / 2, (ya + yb) / 2, (za + zb) / 2), r = len(xb - xa, yb - ya, zb - za) * 0.5;
    if (Math.abs(c) > r * 1.7 + 0.012) { for (let k = k0; k < k1; k++) for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) V[id(i, j, k)] = c; continue; }
    for (let k = k0; k < k1; k++) for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) V[id(i, j, k)] = f(xs[i], ys[j], zs[k]);
  }
  const vid = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], d = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = id(i, j, k); let m = 0;
    d[0] = V[a]; d[1] = V[a + 1]; d[2] = V[a + nx]; d[3] = V[a + nx + 1]; const b = a + nx * ny; d[4] = V[b]; d[5] = V[b + 1]; d[6] = V[b + nx]; d[7] = V[b + nx + 1];
    for (let q = 0; q < 8; q++) if (d[q] < 0) m |= 1 << q;
    if (m === 0 || m === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [p, q] of E) { if ((d[p] < 0) === (d[q] < 0)) continue; const t = d[p] / (d[p] - d[q]); sx += (p & 1) + ((q & 1) - (p & 1)) * t; sy += (p >> 1 & 1) + ((q >> 1 & 1) - (p >> 1 & 1)) * t; sz += (p >> 2 & 1) + ((q >> 2 & 1) - (p >> 2 & 1)) * t; n++; }
    vid[a] = pos.length / 3; pos.push(xs[i] + (xs[i + 1] - xs[i]) * sx / n, ys[j] + (ys[j + 1] - ys[j]) * sy / n, zs[k] + (zs[k + 1] - zs[k]) * sz / n);
  }
  const quad = (a, b, c, e, fl) => { if (a < 0 || b < 0 || c < 0 || e < 0) return; fl ? idx.push(a, b, c, a, c, e) : idx.push(a, c, b, a, e, c); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = id(i, j, k), s = V[a] < 0;
    if (s !== V[a + 1] < 0) quad(vid[id(i, j - 1, k - 1)], vid[id(i, j, k - 1)], vid[a], vid[id(i, j - 1, k)], s);
    if (s !== V[a + nx] < 0) quad(vid[id(i - 1, j, k - 1)], vid[id(i - 1, j, k)], vid[a], vid[id(i, j, k - 1)], s);
    if (s !== V[a + nx * ny] < 0) quad(vid[id(i - 1, j - 1, k)], vid[id(i, j - 1, k)], vid[a], vid[id(i - 1, j, k)], s);
  }
  const N = pos.length / 3, nor = new Float32Array(N * 3), A = new Float32Array(N);
  for (let v = 0; v < N; v++) {
    let x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2]; const e = eps;
    const a = f(x + e, y - e, z - e), b = f(x - e, y - e, z + e), c = f(x - e, y + e, z - e), g = f(x + e, y + e, z + e);
    let gx = a - b - c + g, gy = -a - b + c + g, gz = -a + b - c + g; const l = len(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l;
    const d0 = (a + b + c + g) / 4; if (Math.abs(d0) < 0.004) { x -= gx * d0 * 0.8; y -= gy * d0 * 0.8; z -= gz * d0 * 0.8; pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z; }
    nor[v * 3] = gx; nor[v * 3 + 1] = gy; nor[v * 3 + 2] = gz;
    let o = 1; if (ao) for (const h of aoD) o -= ao * Math.max(0, h - f(x + gx * h, y + gy * h, z + gz * h)) / h / aoD.length;
    A[v] = Math.max(0.15, o);
  }
  return { pos: new Float32Array(pos), nor, idx, ao: A };
}
