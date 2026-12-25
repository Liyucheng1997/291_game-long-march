// 通用材质 + 几何拼装器：所有人物、建筑、道具共用一套带程序化细节的 PBR 材质，整件物体合并为一次绘制
import { THREE, rng } from './core.js';
import { detailTex, LAYER, LSCALE } from './bake.js';

/* ---------------- 通用材质 ---------------- */
const PARS_V = `attribute vec4 aM; varying vec4 vM; varying vec3 vP; varying vec3 vN;
#ifndef SELFP
attribute vec3 aP; attribute vec3 aN;
#endif
`;
const PARS_F = `precision highp sampler2DArray; uniform sampler2DArray tDet; uniform float uLS[16]; uniform vec3 uCloth,uSkin; uniform float uFrost,uWet,uDirt; varying vec4 vM; varying vec3 vP; varying vec3 vN; float gSkin=0.0;
float uh(vec3 p){ p=fract(p*0.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float un(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(uh(i),uh(i+vec3(1,0,0)),f.x),mix(uh(i+vec3(0,1,0)),uh(i+vec3(1,1,0)),f.x),f.y),mix(mix(uh(i+vec3(0,0,1)),uh(i+vec3(1,0,1)),f.x),mix(uh(i+vec3(0,1,1)),uh(i+vec3(1,1,1)),f.x),f.y),f.z); }
`;
const COLOR_F = `#include <color_fragment>
  vec4 dt; vec3 dG; {
    vec3 tw=abs(normalize(vN)); tw=tw*tw; tw*=tw; tw/=tw.x+tw.y+tw.z;
    int L=int(vM.x+0.5); float sc=1.0/uLS[L]; float fl=float(L);
    vec4 tx=texture(tDet,vec3(vP.zy*sc,fl)), ty=texture(tDet,vec3(vP.xz*sc,fl)), tz=texture(tDet,vec3(vP.xy*sc,fl));
    dt=tx*tw.x+ty*tw.y+tz*tw.z;
    dG=tw.x*vec3(0.,tx.y-.5,tx.x-.5)+tw.y*vec3(ty.x-.5,0.,ty.y-.5)+tw.z*vec3(tz.x-.5,tz.y-.5,0.); dG*=-2.0;
    if(L==2) diffuseColor.rgb*=uCloth; if(L==1){ diffuseColor.rgb*=uSkin; gSkin=1.0; }
    diffuseColor.rgb*=dt.a*1.5;
    float big=un(vP*2.3)*.6+un(vP*7.1)*.4; if(L!=1&&L!=0) diffuseColor.rgb*=0.80+0.40*big;
    if(uDirt>0.0&&L!=0){ float dm=smoothstep(0.75,0.0,vP.y+(big-.5)*.5)*uDirt; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.13,.095,.06)*(.6+.8*big),dm*.75); }
    if(uWet>0.0) diffuseColor.rgb*=1.0-uWet*(L==1?.12:.42);
  }
  float frostK=0.0; if(uFrost>0.0){ float up=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition))*mat3(viewMatrix)).y; up=abs(up); frostK=smoothstep(1.0-uFrost,1.25-uFrost,up*.65+un(vP*26.)*.35+.12)*min(1.,uFrost*1.6); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.85,.92),frostK); }
`;
const NORMAL_F = `#include <normal_fragment_maps>
  { vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition); vec3 r1=cross(sy,normal), r2=cross(normal,sx); float det=dot(sx,r1); vec2 dh=vec2(dot(dG,dFdx(vP)),dot(dG,dFdy(vP)))*(1.0-frostK*.8);
    float fd=length(vViewPosition); dh*=smoothstep(60.0,8.0,fd);
    normal=normalize(abs(det)*normal-sign(det)*(dh.x*r1+dh.y*r2)); }
`;
const RE = THREE.ShaderChunk.lights_physical_pars_fragment.replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );\n}\nvoid RE_Indirect',
  `vec3 wrapW=vec3(.40,.15,.08)*gSkin; reflectedLight.directDiffuse += saturate((vec3(dot( geometryNormal, directLight.direction ))+wrapW)/(1.0+wrapW)) * directLight.color * BRDF_Lambert( material.diffuseColor );\n}\nvoid RE_Indirect`);
if (!RE.includes('wrapW')) console.error('skin patch missed');
const LS = new Float32Array(LSCALE);
let base = null;
const ONE = new THREE.Color(1, 1, 1);
export function uberMat(o = {}) {
  const u = { tDet: { value: detailTex() }, uLS: { value: LS }, uCloth: { value: o.cloth ?? ONE }, uSkin: { value: o.skin ?? ONE }, uFrost: { value: o.frost ?? 0 }, uWet: { value: o.wet ?? 0 }, uDirt: { value: o.dirt ?? 0 } };
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: o.side ?? THREE.FrontSide, envMapIntensity: 1 });
  if (o.self) m.defines = { ...m.defines, SELFP: '' };
  m.userData.u = u; m.userData.shared = !o.own;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = PARS_V + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vM=aM;
      #ifdef SELFP
        vP=position; vN=normal;
      #else
        vP=aP; vN=aN;
      #endif`);
    s.fragmentShader = PARS_F + s.fragmentShader.replace('#include <color_fragment>', COLOR_F)
      .replace('#include <lights_physical_pars_fragment>', RE)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=clamp(vM.y*(.45+.62*dt.b),.04,1.0); roughnessFactor=mix(roughnessFactor,.25,uWet*.6); roughnessFactor=mix(roughnessFactor,.75,frostK);`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor=vM.z*(1.0-frostK);`)
      .replace('#include <normal_fragment_maps>', NORMAL_F)
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance+=vColor.rgb*vM.w;`);
  };
  m.customProgramCacheKey = () => 'uber' + (o.self ? 's' : '');
  return m;
}
export function kitMat() { return base ??= uberMat(); }
let two = null; export function kitMat2() { return two ??= uberMat({ side: THREE.DoubleSide }); }

/* ---------------- 拼装器 ---------------- */
const _c = new THREE.Color(), _v = new THREE.Vector3(), _n = new THREE.Vector3(), _nm = new THREE.Matrix3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3();
export function xf(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s));
}
export class Kit {
  constructor(seed = 1) { this.R = rng(seed * 7919 + 13); this.pos = []; this.nor = []; this.col = []; this.m = []; this.p = []; this.n = []; this.idx = []; this.stack = [new THREE.Matrix4()]; this.sk = null; }
  get mat() { return this.stack[this.stack.length - 1]; }
  /** 进入局部坐标系，fn 内的部件都相对它 */
  at(x, y, z, rx, ry, rz, s, fn) {
    if (typeof rx === 'function') { fn = rx; rx = ry = rz = 0; s = 1; } else if (typeof ry === 'function') { fn = ry; ry = rx; rx = rz = 0; s = 1; } else if (typeof s === 'function') { fn = s; s = 1; }
    this.stack.push(this.mat.clone().multiply(xf(x, y, z, rx, ry, rz, s))); fn(this); this.stack.pop(); return this;
  }
  /** o: {c 颜色, l 材质层, r 粗糙度, m 金属度, e 自发光, j 颜色抖动, f(x,y,z,n)->倍率, g 纹理方向轴} */
  add(geo, o = {}, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
    const M4 = this.mat.clone().multiply(x.isMatrix4 ? x : xf(x, y, z, rx, ry, rz, s));
    _nm.getNormalMatrix(M4);
    const P = geo.attributes.position, N = geo.attributes.normal, C = geo.attributes.color, b0 = this.pos.length / 3, R = this.R;
    _c.set(o.c ?? 0xffffff); const j = 1 + (R() - 0.5) * (o.j ?? 0.12); const cr = _c.r * j, cg = _c.g * j, cb = _c.b * j;
    const L = typeof o.l === 'number' ? o.l : LAYER[o.l ?? 'plain'], ro = o.r ?? 0.9, me = o.m ?? 0, em = o.e ?? 0;
    const ox = R() * 7, oy = R() * 7, oz = R() * 7, ax = o.g ?? geo.userData.grain ?? 1, sc = o.ts ?? 1;
    for (let i = 0; i < P.count; i++) {
      const px = P.getX(i), py = P.getY(i), pz = P.getZ(i), nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i);
      _v.set(px, py, pz).applyMatrix4(M4); _n.set(nx, ny, nz).applyMatrix3(_nm).normalize();
      this.pos.push(_v.x, _v.y, _v.z); this.nor.push(_n.x, _n.y, _n.z);
      let k = o.f ? o.f(px, py, pz, _n, _v) : 1, kr = k, kg = k, kb = k; if (Array.isArray(k)) { kr = k[0]; kg = k[1]; kb = k[2]; }
      if (C) { kr *= C.getX(i); kg *= C.getY(i); kb *= C.getZ(i); }
      this.col.push(cr * kr, cg * kg, cb * kb); this.m.push(L, ro, me, em);
      if (ax === 0) { this.p.push(py * sc + oy, px * sc + ox, pz * sc + oz); this.n.push(ny, nx, nz); }
      else if (ax === 2) { this.p.push(px * sc + ox, pz * sc + oz, py * sc + oy); this.n.push(nx, nz, ny); }
      else { this.p.push(px * sc + ox, py * sc + oy, pz * sc + oz); this.n.push(nx, ny, nz); }
      if (this.sk) { const w = this.sk(_v.x, _v.y, _v.z, o); for (let q = 0; q < 4; q++) { this.si.push(w[q * 2] ?? 0); this.sw.push(w[q * 2 + 1] ?? 0); } }
    }
    const flip = M4.determinant() < 0;
    const put = (a, b, c) => flip ? this.idx.push(b0 + a, b0 + c, b0 + b) : this.idx.push(b0 + a, b0 + b, b0 + c);
    if (geo.index) { const I = geo.index; for (let i = 0; i < I.count; i += 3) put(I.getX(i), I.getX(i + 1), I.getX(i + 2)); }
    else for (let i = 0; i < P.count; i += 3) put(i, i + 1, i + 2);
    if (!geo.userData.shared) geo.dispose();
    return this;
  }
  /** 倒角方块：默认按最长边确定纹理走向 */
  box(w, h, d, o, x, y, z, rx, ry, rz) { const g = chamfer(w, h, d, o?.b ?? Math.min(w, h, d) * 0.09); g.userData.grain = w >= h && w >= d ? 0 : d > h ? 2 : 1; return this.add(g, o, x, y, z, rx, ry, rz); }
  cyl(r1, r2, h, o, x, y, z, rx, ry, rz) { return this.add(new THREE.CylinderGeometry(r1, r2, h, o?.seg ?? 12, o?.hs ?? 1, o?.open ?? false), o, x, y, z, rx, ry, rz); }
  ball(r, o, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) { return this.add(new THREE.SphereGeometry(r, o?.seg ?? 14, o?.hs ?? 10), o, xf(x, y, z, rx, ry, rz, [sx, sy, sz])); }
  lathe(pts, o, x, y, z, rx, ry, rz, s) { const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(Math.max(p[0], 0.0001), p[1])), o?.seg ?? 24); return this.add(g, o, x, y, z, rx, ry, rz, s); }
  tube(pts, r, o = {}) { const cv = new THREE.CatmullRomCurve3(pts.map(p => p.isVector3 ? p : new THREE.Vector3(...p)), o.closed ?? false, 'catmullrom', 0.5); const g = new THREE.TubeGeometry(cv, o.ts1 ?? pts.length * 5, r, o.seg ?? 6, o.closed ?? false); return this.add(g, o); }
  extrude(pts, depth, o = {}, x, y, z, rx, ry, rz, s) {
    let sh = pts; if (Array.isArray(pts)) { sh = new THREE.Shape(); pts.forEach((p, i) => i ? sh.lineTo(p[0], p[1]) : sh.moveTo(p[0], p[1])); sh.closePath(); }
    const b = o.b ?? 0; const g = new THREE.ExtrudeGeometry(sh, { depth: depth - 2 * b, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: o.bs ?? 2, curveSegments: o.cs ?? 12 }); g.translate(0, 0, -depth / 2 + b); return this.add(g, o, x, y, z, rx, ry, rz, s);
  }
  skin(fn) { this.sk = fn; this.si = []; this.sw = []; return this; }
  geometry() {
    const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', F(this.pos, 3)); g.setAttribute('normal', F(this.nor, 3)); g.setAttribute('color', F(this.col, 3)); g.setAttribute('aM', F(this.m, 4));
    g.setAttribute('aP', F(this.p, 3)); g.setAttribute('aN', F(this.n, 3));
    if (this.sk) { g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); g.setAttribute('skinWeight', F(this.sw, 4)); }
    g.setIndex(this.pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    return g;
  }
  mesh(mat, shadow = true) { const m = new THREE.Mesh(this.geometry(), mat ?? kitMat()); m.castShadow = shadow; m.receiveShadow = true; return m; }
}
/** 倒角方块（24 面片，硬边带高光） */
export function chamfer(w, h, d, b) {
  const x = w / 2, y = h / 2, z = d / 2; b = Math.min(b, x * 0.98, y * 0.98, z * 0.98);
  const pos = [], nor = [], idx = [];
  const face = (pts, n) => { const i = pos.length / 3; for (const p of pts) { pos.push(...p); nor.push(...n); } idx.push(i, i + 1, i + 2); if (pts.length > 3) idx.push(i, i + 2, i + 3); };
  const ord = (pts, n) => { const [a, bb, c] = pts, u = [bb[0] - a[0], bb[1] - a[1], bb[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; const cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n); face(cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] < 0 ? [...pts].reverse() : pts, n.map(q => q / l)); };
  for (const s of [-1, 1]) {
    ord([[s * x, -y + b, -z + b], [s * x, y - b, -z + b], [s * x, y - b, z - b], [s * x, -y + b, z - b]], [s, 0, 0]);
    ord([[-x + b, s * y, -z + b], [x - b, s * y, -z + b], [x - b, s * y, z - b], [-x + b, s * y, z - b]], [0, s, 0]);
    ord([[-x + b, -y + b, s * z], [x - b, -y + b, s * z], [x - b, y - b, s * z], [-x + b, y - b, s * z]], [0, 0, s]);
    for (const t of [-1, 1]) {
      ord([[s * x, t * (y - b), -z + b], [s * x, t * (y - b), z - b], [s * (x - b), t * y, z - b], [s * (x - b), t * y, -z + b]], [s, t, 0]);
      ord([[s * x, -y + b, t * (z - b)], [s * x, y - b, t * (z - b)], [s * (x - b), y - b, t * z], [s * (x - b), -y + b, t * z]], [s, 0, t]);
      ord([[-x + b, s * y, t * (z - b)], [x - b, s * y, t * (z - b)], [x - b, s * (y - b), t * z], [-x + b, s * (y - b), t * z]], [0, s, t]);
      for (const q of [-1, 1]) ord([[s * x, t * (y - b), q * (z - b)], [s * (x - b), t * y, q * (z - b)], [s * (x - b), t * (y - b), q * z]], [s, t, q]);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
/** 参数曲面：fn(u,v) → [x,y,z]；u 可闭合 */
export function surface(fn, nu, nv, closed = false) {
  const pos = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pos.push(...fn(i / nu, j / nv));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, d, b, a, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  if (closed) { const N = g.attributes.normal; for (let j = 0; j <= nv; j++) { const a = j * (nu + 1), b = a + nu; const x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); } }
  return g;
}
export { LAYER };
