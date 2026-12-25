// 世界：分层材质地形、按深度着色的水面与倒影、环绕相机的草海、天气
import { THREE, renderer, scene, camera, sun, sunDir, skyU, FOG, rng, clamp, fbm, ridged, post, Q } from './core.js';
import { groundTex, GI, bakeArray } from './bake.js';
import { TEX, texInit } from './tex.js';

/* ---------------- 全局动态对象与风 ---------------- */
export const WIND = { uTime: { value: 0 }, uWind: { value: new THREE.Vector3(1, 0.4, 0.8) }, uPush: { value: new THREE.Vector4(0, -99, 0, 0) } };
const dyn = new Set();
export function addDynamic(root, update) { const d = { root, update, seen: false }; dyn.add(d); return d; }
const attached = (o) => { while (o.parent) o = o.parent; return o === scene; };
post.before.push(() => { WIND.uTime.value = performance.now() / 1000; for (const d of dyn) { if (attached(d.root)) { d.seen = true; d.update(); } else if (d.seen) { dyn.delete(d); d.root.traverse?.(o => { if (o.isMesh && o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); }); } } });

/* ---------------- 地形 ---------------- */
const TERR_V = `attribute vec4 aW; varying vec4 vW; varying vec3 vWp; varying vec3 vWn;
`;
const TERR_F = `precision highp sampler2DArray; uniform sampler2DArray tA,tN; uniform vec4 uL; uniform vec4 uS; uniform float uWaterY,uSnowUp; varying vec4 vW; varying vec3 vWp; varying vec3 vWn;
  float gH,gR,gAO; vec3 gC,gN;
  float th(vec3 p){ p=fract(p*0.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
  float tnz(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(th(vec3(i,1.)),th(vec3(i+vec2(1,0),1.)),f.x),mix(th(vec3(i+vec2(0,1),1.)),th(vec3(i+vec2(1,1),1.)),f.x),f.y); }
  void lay(int k,float L,float sc,vec3 tw,float far,float w0,inout float best,inout vec4 acc){ // acc: 权重
    float s=1.0/sc; vec4 a=vec4(0.),n4=vec4(0.); vec3 n=vec3(0.); vec3 dx=dFdx(vWp)*s, dy=dFdy(vWp)*s, p=vWp*s;
    if(w0<0.004) return;
    float ks=0.137;
    if(tw.y>0.02){ vec4 q=textureGrad(tA,vec3(p.xz,L),dx.xz,dy.xz), m=textureGrad(tN,vec3(p.xz,L),dx.xz,dy.xz); vec4 q2=textureGrad(tA,vec3(p.xz*ks+.37,L),dx.xz*ks,dy.xz*ks), m2=textureGrad(tN,vec3(p.xz*ks+.37,L),dx.xz*ks,dy.xz*ks); q=mix(q,q2,far); m=mix(m,m2,far); a+=q*tw.y; n4+=m*tw.y; n+=vec3(m.x-.5,0.,m.y-.5)*tw.y; }
    if(tw.x>0.02){ vec4 q=textureGrad(tA,vec3(p.zy,L),dx.zy,dy.zy), m=textureGrad(tN,vec3(p.zy,L),dx.zy,dy.zy); vec4 q2=textureGrad(tA,vec3(p.zy*ks,L),dx.zy*ks,dy.zy*ks), m2=textureGrad(tN,vec3(p.zy*ks,L),dx.zy*ks,dy.zy*ks); q=mix(q,q2,far); m=mix(m,m2,far); a+=q*tw.x; n4+=m*tw.x; n+=vec3(0.,m.y-.5,m.x-.5)*tw.x; }
    if(tw.z>0.02){ vec4 q=textureGrad(tA,vec3(p.xy,L),dx.xy,dy.xy), m=textureGrad(tN,vec3(p.xy,L),dx.xy,dy.xy); vec4 q2=textureGrad(tA,vec3(p.xy*ks,L),dx.xy*ks,dy.xy*ks), m2=textureGrad(tN,vec3(p.xy*ks,L),dx.xy*ks,dy.xy*ks); q=mix(q,q2,far); m=mix(m,m2,far); a+=q*tw.z; n4+=m*tw.z; n+=vec3(m.x-.5,m.y-.5,0.)*tw.z; }
    float h=w0*(0.35+a.a)+w0*w0*.6; float k2=exp((h-best)*9.0); // 高度混合
    float w=w0*exp(h*7.0); gC+=a.rgb*w; gN+=n*2.0*w; gR+=n4.b*w; gAO+=n4.a*w; acc.x+=w;
  }
`;
const terrMats = [];
export function terrainMat(layers, { scale = [2.6, 2.4, 6, 3.4], waterY = -999, bump = 1 } = {}) {
  const g = groundTex(), L = layers.map(k => GI[k]);
  const u = { tA: { value: g.albedo }, tN: { value: g.normal }, uL: { value: new THREE.Vector4(...L) }, uS: { value: new THREE.Vector4(...scale) }, uWaterY: { value: waterY }, uBump: { value: bump } };
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }); m.userData.u = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = TERR_V + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vW=aW; vWp=(modelMatrix*vec4(position,1.0)).xyz; vWn=normalize(mat3(modelMatrix)*normal);');
    s.fragmentShader = 'uniform float uBump;' + TERR_F + s.fragmentShader.replace('#include <color_fragment>', `
      { gC=vec3(0.); gN=vec3(0.); gR=0.; gAO=0.; vec4 acc=vec4(0.); float best=0.;
        vec3 wn=normalize(vWn), tw=abs(wn); tw=tw*tw; tw*=tw*tw; tw/=tw.x+tw.y+tw.z; tw=max(tw-0.06,0.0); tw/=tw.x+tw.y+tw.z;
        float dist=length(vWp-cameraPosition); float far=smoothstep(14.0,75.0,dist)*0.75+0.18*tnz(vWp.xz*0.21);
        lay(0,uL.x,uS.x,tw,far,vW.x,best,acc); lay(1,uL.y,uS.y,tw,far,vW.y,best,acc); lay(2,uL.z,uS.z,tw,far,vW.z,best,acc); lay(3,uL.w,uS.w,tw,far,vW.w,best,acc);
        float iw=1.0/max(acc.x,1e-5); gC*=iw; gN*=iw; gR*=iw; gAO*=iw;
        float mac=tnz(vWp.xz*0.045)*.55+tnz(vWp.xz*0.013+7.)*.45; gC*=0.72+0.56*mac;
        diffuseColor.rgb=gC*vColor.rgb*mix(1.0,gAO*1.5,0.75);
        float wet=smoothstep(uWaterY+0.55+0.3*tnz(vWp.xz*.9),uWaterY-0.02,vWp.y); diffuseColor.rgb*=1.0-0.55*wet; gR=mix(gR,.22,wet*.85);
      }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(gR,.08,1.0);')
      .replace('#include <normal_fragment_maps>', `{ float dd=length(vViewPosition); vec3 N=normalize(normalize(vWn)+gN*uBump*(0.65+0.35*smoothstep(120.0,10.0,dd))); normal=normalize((viewMatrix*vec4(N,0.0)).xyz); }`);
  };
  m.customProgramCacheKey = () => 'terrain'; return m;
}
export class Terrain {
  /** surf(x,z,y,slope) → [w0,w1,w2,w3, 色调r,g,b]，对应 layers 四种地表；slope: 0 平 1 直立 */
  constructor({ size = 400, sizeZ, seg = 160, segZ, cx = 0, cz = 0, height, surf, layers = ['grass', 'dirt', 'rock', 'snow'], scale, waterY, bump, far = null }) {
    const sx = size, sz = sizeZ ?? size, nx = seg, nz = segZ ?? Math.round(seg * sz / sx), W = nx + 1;
    this.x0 = cx - sx / 2; this.z0 = cz - sz / 2; this.dx = sx / nx; this.dz = sz / nz; this.nx = nx; this.nz = nz; this.sx = sx; this.sz = sz;
    const H = this.H = new Float32Array(W * (nz + 1));
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) H[j * W + i] = height(this.x0 + i * this.dx, this.z0 + j * this.dz);
    const N = W * (nz + 1), pos = new Float32Array(N * 3), nor = new Float32Array(N * 3), col = this.col = new Float32Array(N * 3), w = this.w = new Float32Array(N * 4), I = new Uint32Array(nx * nz * 6); let q = 0;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const k = j * W + i, x = this.x0 + i * this.dx, z = this.z0 + j * this.dz, y = H[k];
      const hl = H[j * W + Math.max(0, i - 1)], hr = H[j * W + Math.min(nx, i + 1)], hd = H[Math.max(0, j - 1) * W + i], hu = H[Math.min(nz, j + 1) * W + i];
      let ax = (hl - hr) / (2 * this.dx), az = (hd - hu) / (2 * this.dz); const l = 1 / Math.hypot(ax, 1, az);
      pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z; nor[k * 3] = ax * l; nor[k * 3 + 1] = l; nor[k * 3 + 2] = az * l;
      const curv = (hl + hr + hd + hu) / 4 - y, s = surf(x, z, y, 1 - l), t = s[0] + s[1] + s[2] + s[3] || 1; for (let c = 0; c < 4; c++) w[k * 4 + c] = s[c] / t;
      const oc = clamp(1 - Math.max(0, curv) * 0.9 / this.dx, 0.55, 1); col[k * 3] = (s[4] ?? 1) * oc; col[k * 3 + 1] = (s[5] ?? 1) * oc; col[k * 3 + 2] = (s[6] ?? 1) * oc;
      if (i < nx && j < nz) { const a = k, b = k + W, c = k + 1, d = k + W + 1; I[q++] = a; I[q++] = b; I[q++] = c; I[q++] = c; I[q++] = b; I[q++] = d; }
    }
    const g = this.geo = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aW', new THREE.BufferAttribute(w, 4)); g.setIndex(new THREE.BufferAttribute(I, 1));
    this.mat = far ? farMat(layers, far) : terrainMat(layers, { scale, waterY, bump }); this.mesh = new THREE.Mesh(g, this.mat); this.mesh.receiveShadow = true; this.mesh.castShadow = false;
  }
  /** 地形自身投影（峡谷、悬崖用） */
  selfShadow() { this.mesh.castShadow = true; this.mat.shadowSide = THREE.DoubleSide; return this; }
  /** 树根、墙脚的接地阴影 */
  ground(items, r = 1.6, k = 0.5) { const W = this.nx + 1, c = this.col; for (const it of items) { const R = r * (it.s || 1), i0 = Math.max(0, Math.floor((it.x - R - this.x0) / this.dx)), i1 = Math.min(this.nx, Math.ceil((it.x + R - this.x0) / this.dx)), j0 = Math.max(0, Math.floor((it.z - R - this.z0) / this.dz)), j1 = Math.min(this.nz, Math.ceil((it.z + R - this.z0) / this.dz)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = Math.hypot(this.x0 + i * this.dx - it.x, this.z0 + j * this.dz - it.z) / R; if (d < 1) { const m = 1 - k * (1 - d) * (1 - d * 0.3), q = (j * W + i) * 3; c[q] *= m; c[q + 1] *= m; c[q + 2] *= m; } } } this.geo.attributes.color.needsUpdate = true; }
  tex() { if (!this.ht) { const t = this.ht = new THREE.DataTexture(this.H, this.nx + 1, this.nz + 1, THREE.RedFormat, THREE.FloatType); t.needsUpdate = true; } return this.ht; }
  heightAt(x, z) {
    let fx = (x - this.x0) / this.dx, fz = (z - this.z0) / this.dz; fx = clamp(fx, 0, this.nx - 0.0001); fz = clamp(fz, 0, this.nz - 0.0001);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, W = this.nx + 1, H = this.H, h00 = H[j * W + i], h10 = H[j * W + i + 1], h01 = H[(j + 1) * W + i], h11 = H[(j + 1) * W + i + 1];
    if (u + v <= 1) return h00 + (h10 - h00) * u + (h01 - h00) * v; return h11 + (h01 - h11) * (1 - u) + (h10 - h11) * (1 - v);
  }
  normalAt(x, z, e = 0.5) { const hx = this.heightAt(x + e, z) - this.heightAt(x - e, z), hz = this.heightAt(x, z + e) - this.heightAt(x, z - e); return new THREE.Vector3(-hx, 2 * e, -hz).normalize(); }
  slopeAt(x, z) { return 1 - this.normalAt(x, z, 0.8).y; }
}
/** 远山材质：不用近景贴图，靠多尺度噪声做岩壁、林带、雪线 */
const FARC = { grass: [0.085, 0.105, 0.045], dirt: [0.17, 0.125, 0.08], rock: [0.19, 0.18, 0.165], snow: [0.80, 0.85, 0.92], mud: [0.09, 0.07, 0.05], dry: [0.25, 0.20, 0.10], loess: [0.38, 0.28, 0.16], gravel: [0.25, 0.23, 0.2] };
export function farMat(layers, { forest = 0.6, scale = 1, bump = 1 } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), u = { uC4: { value: layers.map(k => new THREE.Vector3(...FARC[k])) }, uFor: { value: forest }, uFs: { value: scale }, uBump: { value: bump }, uSn: { value: new THREE.Vector4(...layers.map(k => k === 'snow' ? 1 : 0)) } };
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u);
    s.vertexShader = TERR_V + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vW=aW; vWp=(modelMatrix*vec4(position,1.0)).xyz; vWn=normalize(mat3(modelMatrix)*normal);');
    s.fragmentShader = `uniform vec3 uC4[4]; uniform vec4 uSn; uniform float uFor,uFs,uBump; varying vec4 vW; varying vec3 vWp; varying vec3 vWn; vec3 gB;
      float fh(vec2 p){ vec3 q=fract(vec3(p.xyx)*0.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      vec3 nd(vec2 p){ vec2 i=floor(p),f=fract(p),u=f*f*(3.-2.*f),du=6.*f*(1.-f); float a=fh(i),b=fh(i+vec2(1,0)),c=fh(i+vec2(0,1)),d=fh(i+vec2(1,1)); return vec3(a+(b-a)*u.x+(c-a)*u.y+(a-b-c+d)*u.x*u.y,du*(vec2(b-a,c-a)+(a-b-c+d)*u.yx)); }
      ` + s.fragmentShader.replace('#include <color_fragment>', `
      { vec3 wn=normalize(vWn); float st=1.0-wn.y; vec2 p=vWp.xz/uFs+vec2(vWp.y*.37,vWp.y*-.29)/uFs; float dist=length(vWp-cameraPosition);
        float s=0.,am=.5,fr=.012; vec2 g=vec2(0.); float px=max(length(dFdx(vWp)),length(dFdy(vWp)))/uFs; for(int i=0;i<8;i++){ float fd=smoothstep(.75,.25,px*fr); vec3 n=nd(p*fr+float(i)*17.3); float r=1.-abs(n.x*2.-1.); s+=am*mix(.5,mix(n.x,r,.5),fd); g+=n.yz*am*fd*(i>1?1.:.4); am*=.62; fr*=2.13; p=mat2(.8,.6,-.6,.8)*p; }
        vec4 w=vW; float sn=dot(w,uSn); vec3 c=(uC4[0]*w.x+uC4[1]*w.y+uC4[2]*w.z+uC4[3]*w.w)/max(w.x+w.y+w.z+w.w,.001);
        float band=.5+.5*sin(vWp.y*.16/uFs+s*9.); c*=.55+.75*s/1.15; c*=mix(1.,.82+.3*band,smoothstep(.2,.5,st)*(1.-sn));
        float fo=uFor*w.x*smoothstep(.50,.62,s)*(1.-smoothstep(.45,.7,st)); c=mix(c,vec3(.022,.036,.020)*(.6+.9*fh(floor(vWp.xz*.35/uFs))),fo*.85);
        float rk=smoothstep(.42,.62,st+(s-.6)*.5)*sn; c=mix(c,uC4[2]*.75*(.5+s*.6),rk);
        diffuseColor.rgb=c*vColor.rgb; gB=vec3(g.x,0.,g.y)*(.42+.8*st)*uBump*mix(1.,.35,sn*(1.-rk)); }`)
      .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(normalize(normalize(vWn)-gB),0.0)).xyz);'); };
  m.customProgramCacheKey = () => 'farmat'; return m;
}
/** 远景山脉：环形网格，近密远疏；带同款地表材质 */
export function farRing({ inner = 300, outer = 1400, segA = 220, segR = 60, height, surf, layers, cx = 0, cz = 0, drop = 30, forest, scale, bump }) {
  const N = (segA + 1) * (segR + 1), pos = new Float32Array(N * 3), col = new Float32Array(N * 3), w = new Float32Array(N * 4), I = []; const at = (a, r) => { const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; return [x, height(x, z, r) - drop * Math.pow(clamp(1 - (r - inner) / (inner * 0.35), 0, 1), 2), z]; };
  for (let j = 0; j <= segR; j++) for (let i = 0; i <= segA; i++) { const r = inner * Math.pow(outer / inner, j / segR), a = i / segA * Math.PI * 2, p = at(a, r); pos.set(p, (j * (segA + 1) + i) * 3); if (i < segA && j < segR) { const k = j * (segA + 1) + i; I.push(k, k + 1, k + segA + 1, k + 1, k + segA + 2, k + segA + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(I); g.computeVertexNormals(); const nr = g.attributes.normal;
  for (let j = 0; j <= segR; j++) { const a = j * (segA + 1), b = a + segA; for (const f of ['X', 'Y', 'Z']) { const v = (nr['get' + f](a) + nr['get' + f](b)) / 2; nr['set' + f](a, v); nr['set' + f](b, v); } }
  for (let k = 0; k < N; k++) { const s = surf(pos[k * 3], pos[k * 3 + 2], pos[k * 3 + 1], 1 - nr.getY(k)), t = s[0] + s[1] + s[2] + s[3] || 1; for (let c = 0; c < 4; c++) w[k * 4 + c] = s[c] / t; col[k * 3] = s[4] ?? 1; col[k * 3 + 1] = s[5] ?? 1; col[k * 3 + 2] = s[6] ?? 1; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aW', new THREE.BufferAttribute(w, 4)); const m = new THREE.Mesh(g, farMat(layers || ['grass', 'dirt', 'rock', 'snow'], { forest, scale, bump })); m.receiveShadow = false; m.frustumCulled = false; return m;
}
/** 侵蚀感更强的山形噪声 */
export function mountain(x, z, f, oct = 6) { let a = 0.5, s = 0, t = 0, w = 1; const wx = fbm(x * f * 0.7 + 3, z * f * 0.7, 3) * 1.4, wz = fbm(x * f * 0.7, z * f * 0.7 + 9, 3) * 1.4; let px = x * f + wx, pz = z * f + wz; for (let i = 0; i < oct; i++) { let n = 1 - Math.abs(fbm(px, pz, 1) * 2 - 1); n *= n; s += a * n * w; t += a; w = clamp(n * 1.6, 0, 1); a *= 0.5; px = px * 2.07 + 1.3; pz = pz * 2.07 + 4.1; } return s / t; }

/* ---------------- 水 ---------------- */
let wtex = null;
const waterTex = () => wtex ??= bakeArray([{ n: 5, body: `float a=fb(u+vec2(fb(u,4.,3),fb(u+.4,4.,3))*.12,5.,5), b=rg(u+vec2(fb(u,3.,3))*.1,6.,4); hgt=a*.6+b*.4; rgh=wo(u+vec2(fb(u,6.,3))*.08,12.,1.).x;` }], 512, false).normal;
export class Water {
  constructor({ w = 200, d = 200, x = 0, z = 0, y = 0, seg = 120, terrain = null, deep = 0x10262a, shallow = 0x3d5a50, foam = 0xdfe6e4, foamAmt = 0.25, shore = 1, flow = [0, 0], amp = 0.05, clarity = 0.9, rough = 1, reflect = false, sunK = 1, scale = 1 }) {
    this.y = y; const u = this.uniforms = { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: WIND.uTime, tW: { value: waterTex() }, uFlow: { value: new THREE.Vector2(...flow) }, uDeep: { value: new THREE.Color(deep) }, uShal: { value: new THREE.Color(shallow) }, uFoam: { value: new THREE.Color(foam) }, uFA: { value: foamAmt }, uShore: { value: shore }, uAmp: { value: amp }, uClar: { value: clarity }, uRough: { value: rough }, uSunK: { value: sunK }, uSc: { value: scale },
      tH: { value: null }, uHB: { value: new THREE.Vector4() }, uHasH: { value: 0 }, tR: { value: null }, uRM: { value: new THREE.Matrix4() }, uHasR: { value: 0 }, uSkyT: skyU.top, uSkyH: skyU.horizon, uSunD: skyU.sunDir, uSunC: skyU.sunColor, uGlow: skyU.glow, uCC: skyU.cloudColor, uLight: { value: 1 } };
    u.fogP = { value: FOG }; if (terrain) { u.tH.value = terrain.tex(); u.uHB.value.set(terrain.x0, terrain.z0, terrain.dx, terrain.dz); u.uHasH.value = 1; }
    const mat = new THREE.ShaderMaterial({
      uniforms: u, transparent: true, fog: true, depthWrite: true,
      vertexShader: `uniform float uTime,uAmp; uniform vec2 uFlow; varying vec3 vW; varying vec2 vS; uniform mat4 uRM; varying vec4 vR;
        #include <fog_pars_vertex>
        void main(){ vec4 wp=modelMatrix*vec4(position,1.0); vec2 p=wp.xz-uFlow*uTime*0.8; float t=uTime; vR=uRM*wp;
          vec2 k1=vec2(.55,.32),k2=vec2(-.37,.71),k3=vec2(1.21,-.83); float a=dot(p,k1)+t*1.1,b=dot(p,k2)+t*1.4,c=dot(p,k3)+t*2.0;
          wp.y+=uAmp*(sin(a)*.5+sin(b)*.35+sin(c)*.2); vS=uAmp*(k1*cos(a)*.5+k2*cos(b)*.35+k3*cos(c)*.2); vW=wp.xyz;
          vec4 mvPosition=viewMatrix*wp; gl_Position=projectionMatrix*mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `precision highp sampler2DArray; uniform sampler2DArray tW; uniform sampler2D tH,tR; uniform vec4 uHB; uniform float uHasH,uHasR,uTime,uFA,uShore,uClar,uRough,uSunK,uGlow,uSc,uLight; uniform vec2 uFlow; uniform vec3 uDeep,uShal,uFoam,uSkyT,uSkyH,uSunD,uSunC,uCC; varying vec3 vW; varying vec2 vS; varying vec4 vR;
        #include <fog_pars_fragment>
        float hgt(vec2 p){ vec2 q=(p-uHB.xy)/uHB.zw; ivec2 s=textureSize(tH,0)-2; ivec2 i=clamp(ivec2(floor(q)),ivec2(0),s); vec2 f=clamp(q-vec2(i),0.,1.); float a=texelFetch(tH,i,0).r,b=texelFetch(tH,i+ivec2(1,0),0).r,c=texelFetch(tH,i+ivec2(0,1),0).r,d=texelFetch(tH,i+ivec2(1,1),0).r; return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
        vec4 fl(vec2 uv,float sp){ float t=uTime*.35*sp; float p0=fract(t),p1=fract(t+.5); vec2 v=uFlow*.9/uSc; vec4 a=texture(tW,vec3(uv-v*(p0-.5)/max(sp,.01)*.4,0.)),b=texture(tW,vec3(uv+.37-v*(p1-.5)/max(sp,.01)*.4,0.)); return mix(a,b,abs(p0*2.-1.)); }
        void main(){
          vec3 V=normalize(cameraPosition-vW); float dist=length(cameraPosition-vW); vec2 p=vW.xz/uSc;
          float dep=uHasH>.5?max(vW.y-hgt(vW.xz),0.0):3.0;
          float L=length(uFlow); vec4 a=fl(p*.13,1.),b=fl(p.yx*vec2(.31,-.31)+.2,1.4),c=texture(tW,vec3(p*.037+uTime*.004,0.));
          vec2 n=((a.xy-.5)*1.3+(b.yx-.5)*.9+(c.xy-.5)*.7)*uRough; n*=mix(1.0,.35,smoothstep(20.,160.,dist));
          vec3 N=normalize(vec3(n.x*.55-vS.x,1.0,n.y*.55-vS.y));
          float nv=max(dot(N,V),0.02), F=0.02+0.98*pow(1.0-nv,5.0);
          vec3 R=reflect(-V,N); R.y=abs(R.y);
          vec3 sky=mix(uSkyH,uSkyT,pow(clamp(R.y,0.,1.),.5)); sky=mix(sky,uCC*.8,.25*smoothstep(.1,.5,R.y)); float sd=max(dot(R,uSunD),0.); sky+=uSunC*uGlow*(pow(sd,6.)*.18+pow(sd,60.)*.35);
          if(uHasR>.5){ vec2 q=vR.xy/vR.w+N.xz*vec2(.09,.14)*(1.-smoothstep(0.,300.,dist)*.6); vec4 r=texture2D(tR,clamp(q,.002,.998)); sky=r.rgb; }
          vec3 spec=uSunC*(pow(sd,900.)*22.+pow(sd,160.)*1.0)*uSunK;
          float tr=exp(-dep*uClar*(1.+.6/max(V.y,.12)*.25)); vec3 body=mix(uDeep,uShal,exp(-dep*uClar*.7))*uLight; body*=.8+.5*max(dot(N,uSunD),0.);
          vec3 col=body*(1.-F)+sky*F+spec; float al=1.0-tr*(1.0-F)*.96;
          // 泡沫：岸边 + 急流
          vec2 dir=L>.001?uFlow/L:vec2(1.,0.); vec2 s=vec2(dot(vW.xz,dir)-uTime*L,dot(vW.xz,vec2(-dir.y,dir.x)))/uSc; float st=texture(tW,vec3(s*vec2(.035,.16),0.)).b, st2=texture(tW,vec3(s*vec2(.09,.33)+.4,0.)).b, cell=fl(p*.21,1.).b;
          float rap=smoothstep(.60,.14,st*.62+st2*.45)*uFA; float edge=smoothstep(.42,.0,dep)*uShore*uHasH; float wob=.5+.5*sin(uTime*1.3+dep*16.+a.a*7.); float ef=edge*smoothstep(.55,.2,cell)*(.35+.65*wob);
          float f=clamp(rap+ef*.75,0.,1.); f*=.55+.55*smoothstep(.6,.1,cell); f=clamp(f,0.,1.);
          col=mix(col,uFoam*(.35+.65*uLight)*(.55+.45*max(dot(N,uSunD),0.)),f); al=max(al,f*.95); al*=smoothstep(0.0,.035,dep);
          gl_FragColor=vec4(col,al);
          #include <fog_fragment>
        }`,
    });
    const g = new THREE.PlaneGeometry(w, d, seg, Math.max(2, Math.round(seg * d / w))); g.rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.position.set(x, y, z); this.mesh.renderOrder = 1;
    this.hide = [this.mesh]; if (reflect && Q.p.reflect) this._mirror();
  }
  update() { }
  /** 平面倒影：镜像相机渲染到半分辨率贴图 */
  _mirror() {
    const cam = new THREE.PerspectiveCamera(), rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 0 }), pl = new THREE.Plane(), v = new THREE.Vector3(), q = new THREE.Vector4(), cp = new THREE.Vector4(), bias = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1), sz = new THREE.Vector2(); const U = this.uniforms; U.tR.value = rt.texture; U.uHasR.value = 1; cam.matrixAutoUpdate = false; const M = new THREE.Matrix4(); this.rt = rt;
    addDynamic(this.mesh, () => {
      if (camera.position.y < this.y || !this.mesh.visible) return; renderer.getDrawingBufferSize(sz); const W = sz.x >> 1, H = sz.y >> 1; if (rt.width !== W || rt.height !== H) rt.setSize(W, H);
      camera.updateMatrixWorld(); M.set(1, 0, 0, 0, 0, -1, 0, 2 * this.y, 0, 0, 1, 0, 0, 0, 0, 1); const cw = M.clone().multiply(camera.matrixWorld); // 镜像后手性翻转：再翻转本地 x
      cw.multiply(new THREE.Matrix4().makeScale(-1, 1, 1)); cam.matrixWorld.copy(cw); cam.matrix.copy(cw); cam.matrixWorldInverse.copy(cw).invert(); cam.matrixWorldAutoUpdate = false;
      cam.projectionMatrix.copy(camera.projectionMatrix); cam.projectionMatrix.elements[8] *= -1; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); cam.near = camera.near; cam.far = camera.far;
      U.uRM.value.copy(bias).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
      pl.set(v.set(0, 1, 0), -this.y + 0.02).applyMatrix4(cam.matrixWorldInverse); cp.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant); const P = cam.projectionMatrix; q.set((Math.sign(cp.x) + P.elements[8]) / P.elements[0], (Math.sign(cp.y) + P.elements[9]) / P.elements[5], -1, (1 + P.elements[10]) / P.elements[14]); cp.multiplyScalar(2 / cp.dot(q)); P.elements[2] = cp.x; P.elements[6] = cp.y; P.elements[10] = cp.z + 1; P.elements[14] = cp.w;
      const vis = this.hide.map(o => o.visible); this.hide.forEach(o => o.visible = false); const au = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; const lf = skyU.disc.value;
      const old = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(old); renderer.shadowMap.autoUpdate = au; this.hide.forEach((o, i) => o.visible = vis[i]);
    });
  }
}

/* ---------------- 草海 ---------------- */
/** 环绕相机的实例化草丛。mask(x,z) → [密度0-1, 高度倍率, 枯黄0-1]，在地形网格上预采样 */
export class GrassRing {
  constructor(terrain, { mask, base = [0.045, 0.062, 0.016], tip = [0.16, 0.185, 0.05], dry = [0.34, 0.27, 0.11], height = 0.42, width = 0.011, blades = 7, radius = 26, cell = 0.30, far = true, stiff = 1, flower = 0 } = {}) {
    this.group = new THREE.Group(); const W = terrain.nx + 1, Hn = terrain.nz + 1, m = new Uint8Array(W * Hn * 4); for (let j = 0; j < Hn; j++) for (let i = 0; i < W; i++) { const r = mask(terrain.x0 + i * terrain.dx, terrain.z0 + j * terrain.dz, terrain.H[j * W + i]), k = (j * W + i) * 4; m[k] = clamp(r[0], 0, 1) * 255; m[k + 1] = clamp((r[1] ?? 1) / 2, 0, 1) * 255; m[k + 2] = clamp(r[2] ?? 0, 0, 1) * 255; m[k + 3] = 255; }
    const mt = new THREE.DataTexture(m, W, Hn); mt.magFilter = mt.minFilter = THREE.LinearFilter; mt.needsUpdate = true; this.mt = mt;
    const U = this.u = { tH: { value: terrain.tex() }, tM: { value: mt }, uHB: { value: new THREE.Vector4(terrain.x0, terrain.z0, terrain.dx, terrain.dz) }, uNZ: { value: new THREE.Vector2(W, Hn) }, uBase: { value: new THREE.Vector3(...base) }, uTip: { value: new THREE.Vector3(...tip) }, uDry: { value: new THREE.Vector3(...dry) }, uHt: { value: height }, uStiff: { value: stiff }, uFlower: { value: flower }, ...WIND };
    const q = Q.p.grass; this._ring(U, radius, cell / Math.sqrt(q), blades, width, 1, 0); if (far) this._ring(U, radius * 3.4, cell * 3.6 / Math.sqrt(q), blades, width * 3.6, 1.12, radius * 0.72);
    this.uniforms = U;
  }
  _ring(U, R, cell, blades, width, hk, inner) {
    const n = Math.floor(R * 2 / cell), cnt = n * n, g = new THREE.InstancedBufferGeometry(), pos = [], nor = [], idx = [], rr = rng(17 + Math.round(R));
    const S = inner ? 2 : 3; for (let b = 0; b < blades; b++) { const a = rr() * 6.283, r = Math.sqrt(rr()) * cell * 0.85, bx = Math.cos(a) * r, bz = Math.sin(a) * r, f = rr() * 6.283, h = 0.55 + rr() * 0.6, bend = (0.25 + rr() * 0.55) * h, id = rr(), i0 = pos.length / 3; for (let s = 0; s <= S; s++) { const t = s / S, wd = width * (1 - t * 0.9) * (0.8 + id * 0.5), cx = Math.cos(f) * bend * t * t, cz = Math.sin(f) * bend * t * t, px = -Math.sin(f) * wd, pz = Math.cos(f) * wd; pos.push(bx + cx - px, h * t, bz + cz - pz, bx + cx + px, h * t, bz + cz + pz); const nx = Math.cos(f), nz = Math.sin(f); nor.push(nx * 0.35 + px * 20, 1, nz * 0.35 + pz * 20, nx * 0.35 - px * 20, 1, nz * 0.35 - pz * 20); if (s < S) { const k = i0 + s * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); const c = new Float32Array(cnt * 2); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { c[(j * n + i) * 2] = (i + 0.5) * cell; c[(j * n + i) * 2 + 1] = (j + 0.5) * cell; } g.setAttribute('aC', new THREE.InstancedBufferAttribute(c, 2)); g.instanceCount = cnt;
    const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.78 }), u2 = { uR: { value: n * cell / 2 }, uIn: { value: inner }, uHk: { value: hk }, uCam: { value: new THREE.Vector3() } };
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, U, u2);
      s.vertexShader = `attribute vec2 aC; uniform sampler2D tH,tM; uniform vec4 uHB; uniform vec2 uNZ; uniform vec3 uCam,uWind,uBase,uTip,uDry; uniform vec4 uPush; uniform float uR,uIn,uHk,uHt,uTime,uStiff,uFlower; varying vec3 vG;
        float gh(vec2 p){ vec3 q=fract(vec3(p.xyx)*0.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
        float gn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(gh(i),gh(i+vec2(1,0)),f.x),mix(gh(i+vec2(0,1)),gh(i+vec2(1,1)),f.x),f.y); }
        float th(vec2 p){ vec2 q=clamp((p-uHB.xy)/uHB.zw,vec2(0.),uNZ-1.001); ivec2 i=ivec2(floor(q)); vec2 f=q-vec2(i); float a=texelFetch(tH,i,0).r,b=texelFetch(tH,i+ivec2(1,0),0).r,c=texelFetch(tH,i+ivec2(0,1),0).r,d=texelFetch(tH,i+ivec2(1,1),0).r; return f.x+f.y<=1.?a+(b-a)*f.x+(c-a)*f.y:d+(c-d)*(1.-f.x)+(b-d)*(1.-f.y); }
        ` + s.vertexShader.replace('#include <beginnormal_vertex>', `
        vec2 gb=aC-uR+floor((uCam.xz-(aC-uR))/(2.*uR)+.5)*2.*uR; vec2 gid=floor(gb*37.7); float r1=gh(gid),r2=gh(gid+3.1),r3=gh(gid+7.7); gb+=(vec2(r1,r2)-.5)*0.22;
        vec2 muv=((gb-uHB.xy)/uHB.zw+.5)/uNZ; vec4 mk=texture2D(tM,muv); float inb=step(0.,muv.x)*step(muv.x,1.)*step(0.,muv.y)*step(muv.y,1.); float gd=distance(gb,uCam.xz);
        float vis=step(r3,mk.r*inb)*(1.-smoothstep(uR*.72,uR*.98,gd))*(uIn>0.?smoothstep(uIn,uIn*1.35,gd):1.); float hv=uHt*uHk*mk.g*2.*(.65+.7*r2)*vis*(.75+.5*gn(gb*.35));
        float ga=r1*6.283; mat2 gr=mat2(cos(ga),-sin(ga),sin(ga),cos(ga)); vec3 objectNormal=vec3(gr*normal.xz,normal.y).xzy; objectNormal=normalize(objectNormal);`)
        .replace('#include <begin_vertex>', `
        vec3 transformed; { float t=position.y; vec2 off=gr*position.xz; off=off*(vis>0.?1.:0.); vec2 wv=uWind.xy/(length(uWind.xy)+1e-4); float gust=gn(gb*.09-wv*uTime*1.7)*1.3+gn(gb*.33-wv*uTime*2.6)*.45; float sw=(gust*.55+.12*sin(uTime*3.1+r1*9.+gb.x))*uWind.z; float bn=t*t*hv; vec2 disp=wv*sw*bn*uStiff;
          vec2 dp=gb-uPush.xz; float pd=length(dp); float pk=smoothstep(uPush.w,0.,pd); disp+=normalize(dp+1e-4)*pk*t*hv*1.1; float hy=t*hv*(1.-.55*pk)-dot(disp,disp)*.35/max(hv,.05);
          transformed=vec3(gb.x+off.x+disp.x,th(gb+off*.7)+hy-.02,gb.y+off.y+disp.y); if(vis<=0.) transformed=vec3(gb.x,-9999.,gb.y);
          float dr=clamp(mk.b+(r2-.5)*.5+(gn(gb*.13)-.5)*.5,0.,1.); vec3 tc=mix(uTip,uDry,dr); vG=mix(uBase*mix(1.,1.7,dr),tc*(.75+.5*r3),pow(t,1.15))*(.62+.38*smoothstep(0.,.5,t)); if(uFlower>0.&&r1<uFlower&&t>.95) vG=r2<.5?vec3(.62,.48,.70):vec3(.75,.72,.45); }`);
      s.vertexShader = s.vertexShader.replace('objectNormal=vec3(gr*normal.xz,normal.y).xzy', 'objectNormal=vec3((gr*normal.xz).x,normal.y,(gr*normal.xz).y)');
      s.fragmentShader = 'varying vec3 vG;\n' + leafLit(s.fragmentShader, 0.55).replace('#include <color_fragment>', 'diffuseColor.rgb=vG;').replace(/float faceDirection = gl_FrontFacing \? 1\.0 : - 1\.0;/, 'float faceDirection=1.0;').replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
    };
    mat.customProgramCacheKey = () => 'grass'; const me = new THREE.Mesh(g, mat); me.frustumCulled = false; me.receiveShadow = true; me.castShadow = false; this.group.add(me); addDynamic(me, () => { u2.uCam.value.copy(camera.position); });
  }
}
/** 叶片光照：背光透射 */
export function leafLit(fs, k = 0.5) {
  return fs.replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );\n}\nvoid RE_Indirect', `float bk=saturate(-dot(geometryNormal,directLight.direction)); float vb=pow(saturate(-dot(geometryViewDir,directLight.direction)),4.0); reflectedLight.directDiffuse += (irradiance + directLight.color*(bk*${k.toFixed(2)}+vb*.22)*vec3(1.05,1.1,.55)) * BRDF_Lambert( material.diffuseColor );\n}\nvoid RE_Indirect`));
}

/* ---------------- 天气 ---------------- */
/** 环绕相机的雨雪（GPU 位移） */
export class Weather {
  constructor({ count = 6000, type = 'snow', area = 22, height = 18, color = 0xffffff, size = 0.035, speed = 2, wind = [0, 0], opacity = 0.9 }) {
    texInit(); this.type = type; this.speed = speed; this.wind = wind; const rain = type === 'rain';
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const s = new Float32Array(count * 4); for (let i = 0; i < s.length; i++) s[i] = Math.random(); g.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = count;
    this.uni = { uOff: { value: new THREE.Vector3() }, uC: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(area * 2, height, area * 2) }, uSize: { value: size }, uColor: { value: new THREE.Color(color) }, uOp: { value: opacity }, uT: WIND.uTime, uVel: { value: new THREE.Vector3() }, uRain: { value: rain ? 1 : 0 } };
    const m = new THREE.ShaderMaterial({ uniforms: this.uni, transparent: true, depthWrite: false, fog: false,
      vertexShader: `attribute vec4 aS; uniform vec3 uOff,uC,uBox,uVel; uniform float uSize,uT,uRain; varying vec2 vU; varying float vA; void main(){ vU=position.xy; vec3 p=aS.xyz*uBox+uOff*(.75+.5*aS.w); if(uRain<.5) p+=vec3(sin(uT*1.3+aS.w*40.),0.,cos(uT*1.1+aS.w*50.))*.35; p=mod(p-uC+uBox*.5,uBox)-uBox*.5+uC; vec4 mv=viewMatrix*vec4(p,1.0); float d=-mv.z; float sz=uSize*(.5+aS.w);
        vec3 vv=(viewMatrix*vec4(uVel,0.)).xyz; vec2 dir=normalize(vv.xy+1e-5); float ln=uRain>.5?26.0:clamp(1.0+length(vv.xy)*.09,1.0,5.0); vec2 q=vec2(-dir.y,dir.x)*position.x*sz*(uRain>.5?.32:1.)+dir*position.y*sz*ln; mv.xy+=q; gl_Position=projectionMatrix*mv; vA=smoothstep(.4,1.6,d)*(1.-smoothstep(uBox.x*.3,uBox.x*.5,d)); }`,
      fragmentShader: `uniform vec3 uColor; uniform float uOp,uRain; varying vec2 vU; varying float vA; void main(){ float r=length(vU); float a=uRain>.5?(1.-abs(vU.x))*(1.-vU.y*vU.y)*.5:smoothstep(1.,.2,r); gl_FragColor=vec4(uColor,a*uOp*vA); }` });
    this.points = new THREE.Mesh(g, m); this.points.frustumCulled = false; this.points.renderOrder = 4;
  }
  update(dt, center) { const v = this.uni.uVel.value.set(this.wind[0], -this.speed, this.wind[1]); this.uni.uOff.value.addScaledVector(v, dt); this.uni.uC.value.copy(camera.position); }
}

/* ---------------- 空气中的浮尘/火星/薄雾 ---------------- */
export class Motes { constructor({ count = 500, area = 14, height = 7, color = 0xfff0d0, size = 0.012, opacity = 0.5, drift = [0.25, 0.05, 0.1] } = {}) { this.w = new Weather({ count, area, height, color, size, speed: -drift[1], wind: [drift[0], drift[2]], opacity }); this.points = this.w.points; } update(dt, c) { this.w.update(dt, c); } }
/** 贴地雾带：大块柔软面片 */
export function mistBank(items, { color = 0xc8d0d8, opacity = 0.25, size = 30 } = {}) {
  texInit(); const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const s = new Float32Array(items.length * 4), t = new Float32Array(items.length); items.forEach((it, i) => { s.set([it.x, it.y, it.z, (it.s ?? 1) * size], i * 4); t[i] = Math.random(); }); g.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 4)); g.setAttribute('aT', new THREE.InstancedBufferAttribute(t, 1)); g.instanceCount = items.length;
  const m = new THREE.ShaderMaterial({ uniforms: { uC: { value: new THREE.Color(color) }, uO: { value: opacity }, uT: WIND.uTime }, transparent: true, depthWrite: false, vertexShader: `attribute vec4 aS; attribute float aT; uniform float uT; varying vec2 vU; varying float vA,vT; void main(){ vU=position.xy; vT=aT; vec3 p=aS.xyz; p.x+=sin(uT*.05+aT*6.28)*aS.w*.4; vec4 mv=viewMatrix*vec4(p,1.); mv.xy+=position.xy*aS.w*vec2(1.,.32); vA=smoothstep(3.,aS.w*.8,-mv.z); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 uC; uniform float uO,uT; varying vec2 vU; varying float vA,vT; float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); } void main(){ float r=dot(vU,vU); vec2 p=vU*vec2(3.,1.6)+vT*30.+uT*.04; float f=n(p)*.55+n(p*2.1)*.3+n(p*4.3)*.15; float a=(1.-smoothstep(.1,1.,r))*smoothstep(.25,.8,f)*uO*vA; gl_FragColor=vec4(uC,a); }` });
  const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.renderOrder = 3; return me;
}

/** 升腾的烟柱：立式面片，噪声向上翻卷、随风倾斜 */
export function plume(x, y, z, { h = 60, w = 16, color = 0x2a2522, top = 0x7a7066, opacity = 0.85, lean = 0.5, speed = 1 } = {}) {
  const g = new THREE.PlaneGeometry(1, 1, 8, 20).translate(0, 0.5, 0), m = new THREE.ShaderMaterial({ uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uT: WIND.uTime, uW: { value: new THREE.Vector4(w, h, lean, speed) }, uA: { value: new THREE.Color(color) }, uB: { value: new THREE.Color(top) }, uO: { value: opacity }, uS: { value: Math.abs(x * 1.7 + z) % 37 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true,
    vertexShader: `uniform vec4 uW; uniform float uT; varying vec2 vU;
      #include <fog_pars_vertex>
      void main(){ vU=uv; vec3 o=modelMatrix[3].xyz; vec3 d=normalize(vec3(cameraPosition.x-o.x,0.,cameraPosition.z-o.z)); vec3 r=normalize(cross(vec3(0,1,0),d)); float v=uv.y; vec3 p=o+r*position.x*uW.x*(.22+1.5*pow(v,.8))+vec3(uW.z*uW.y*pow(v,1.5),v*uW.y,uW.z*.3*uW.y*pow(v,1.5)); vec4 mvPosition=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `uniform vec4 uW; uniform vec3 uA,uB; uniform float uT,uO,uS; varying vec2 vU;
      #include <fog_pars_fragment>
      float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); } float fb(vec2 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*n(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }
      void main(){ float v=vU.y,t=uT*.16*uW.w; float wd=.22+1.5*pow(v,.8); vec2 p=vec2((vU.x-.5)*wd*3.2+uS,v*uW.y/uW.x*1.7-t*2.2); vec2 q=vec2(fb(p+t*.3),fb(p+5.2)); float f=fb(p+q*1.6), g=fb(p+q*1.6+vec2(-.35,.30)); float e=1.-smoothstep(.12,.98,abs(vU.x-.5)*2.+(.5-f)*.9); float a=e*smoothstep(.26,.62,f+.18*(1.-v))*uO*(1.-smoothstep(.45,1.,v))*smoothstep(0.,.03,v); float lit=clamp(.5+(f-g)*2.6,0.,1.); vec3 c=mix(uA,uB,clamp(v*1.1+lit*.45-.15,0.,1.))*(.7+.6*lit); gl_FragColor=vec4(c,a);
      #include <fog_fragment>
      }` });
  m.uniforms.fogP = { value: FOG }; const me = new THREE.Mesh(g, m); me.position.set(x, y, z); me.frustumCulled = false; me.renderOrder = 2; return me;
}
