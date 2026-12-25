// 核心：渲染器、场景、相机、后处理管线、天空、环境光照、大气雾、输入、噪声
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

export { THREE };

/* ---------------- 画质 ---------------- */
const qs = new URLSearchParams(location.search);
const safe = (f, d) => { try { return f() ?? d; } catch (e) { return d; } };
export const Q = {
  level: qs.get('q') || safe(() => localStorage.getItem('changzheng_q'), 'high'),
  presets: {
    high: { pr: 1.5, msaa: 4, shadow: 4096, grass: 1, ao: 1, rays: 1, reflect: 1, lod: 1 },
    mid: { pr: 1, msaa: 4, shadow: 2048, grass: 0.55, ao: 1, rays: 1, reflect: 0, lod: 0.65 },
    low: { pr: 0.8, msaa: 0, shadow: 1024, grass: 0.25, ao: 0, rays: 0, reflect: 0, lod: 0.4 },
  },
  get p() { return this.presets[this.level] || this.presets.high; },
  scale: 1, // 自适应分辨率
  set(l) { this.level = l; this.scale = 1; try { localStorage.setItem('changzheng_q', l); } catch (e) { } applyQuality(); },
};

/* ---------------- 大气雾（替换 three 的雾：高度雾 + 朝阳散射，所有材质共用） ---------------- */
// [密度倍率, 高度衰减, 基准高度, 最大不透明度, 日向xyz, 散射量, 散射色rgb, 起始距离]
export const FOG = new Float32Array([1, 0.02, 0, 1, 0, 1, 0, 0.5, 1, 0.9, 0.7, 0]);
THREE.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG
  varying vec3 vFogPos;
#endif`;
THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG
  vFogPos = mvPosition.xyz;
#endif`;
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
  uniform vec3 fogColor; varying vec3 vFogPos; uniform vec4 fogP[3];
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear; uniform float fogFar;
  #endif
  vec4 airFog(vec3 rel, float dens){
    float d=length(rel); vec3 dir=rel/max(d,1e-4); float d2=max(d-fogP[2].w,0.0);
    float k=fogP[0].y, h0=cameraPosition.y-fogP[0].z, dy=dir.y*d2*k;
    float integ=abs(dy)>1e-3 ? (1.0-exp(-dy))/dy : 1.0;
    float od=dens*fogP[0].x*exp(-clamp(h0*k,-2.0,30.0))*integ*d2;
    float f=min(1.0-exp(-od),fogP[0].w);
    float s=max(dot(dir,fogP[1].xyz),0.0);
    vec3 c=fogColor+fogP[2].rgb*(pow(s,6.0)*0.7+pow(s,2.0)*0.18)*fogP[1].w;
    return vec4(c,f);
  }
#endif`;
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  { vec3 fr=vFogPos*mat3(viewMatrix);
    #ifdef FOG_EXP2
      vec4 fg=airFog(fr,fogDensity);
    #else
      vec4 fg=airFog(fr,2.2/fogFar);
    #endif
    gl_FragColor.rgb=mix(gl_FragColor.rgb,fg.rgb,fg.a); }
#endif`;
THREE.UniformsLib.fog.fogP = { value: FOG };
for (const k in THREE.ShaderLib) { const u = THREE.ShaderLib[k].uniforms; if (u && u.fogColor) u.fogP = { value: FOG }; }

/* ---------------- 渲染器 ---------------- */
export const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NoToneMapping; // 色调映射在最后一道后处理里做
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.info.autoReset = false;
renderer.debug.checkShaderErrors = qs.has('fixed'); // 正式运行时跳过同步检查，加快着色器载入
document.getElementById('game').appendChild(renderer.domElement);

export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.12, 4000);
camera.position.set(0, 5, 10);

/* ---------------- 后处理管线 ---------------- */
const FSV = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }`;
const mkMat = (uniforms, fragmentShader, o = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: FSV, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...o });
const V2 = (x = 1, y = 1) => new THREE.Vector2(x, y);
const DEPTH = `uniform sampler2D tDepth; uniform mat4 uInvP; uniform vec2 uNF;
  vec3 vpos(vec2 uv){ float d=textureLod(tDepth,uv,0.0).x; vec4 p=uInvP*vec4(uv*2.0-1.0,d*2.0-1.0,1.0); return p.xyz/p.w; }`;
const shared = { tDepth: { value: null }, uInvP: { value: new THREE.Matrix4() }, uP: { value: new THREE.Matrix4() }, uNF: { value: V2() } };
const aoMat = mkMat({ ...shared, uRes: { value: V2() }, uR: { value: 0.9 } }, `${DEPTH} uniform mat4 uP; uniform vec2 uRes; uniform float uR; varying vec2 vUv;
  void main(){
    float dz=texture2D(tDepth,vUv).x; if(dz>=1.0){ gl_FragColor=vec4(1.0,1.0,0.0,1.0); return; }
    vec3 P=vpos(vUv); vec2 px=1.0/uRes;
    vec3 r=vpos(vUv+vec2(px.x,0.))-P, l=P-vpos(vUv-vec2(px.x,0.)), u=vpos(vUv+vec2(0.,px.y))-P, d=P-vpos(vUv-vec2(0.,px.y));
    vec3 N=normalize(cross(abs(r.z)<abs(l.z)?r:l, abs(u.z)<abs(d.z)?u:d));
    float ign=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715)))), sum=0.0;
    float rs=clamp(uR*uP[1][1]*0.5/-P.z,0.004,0.16); float asp=uRes.x/uRes.y;
    for(int i=0;i<14;i++){ float f=(float(i)+ign)/14.0; float a=f*6.2831*4.0+ign*6.2831; float q=rs*sqrt(f);
      vec3 V=vpos(vUv+vec2(cos(a)/asp,sin(a))*q)-P; float vv=dot(V,V);
      sum+=max(dot(V,N)+P.z*0.0016,0.0)/(vv+0.02)*smoothstep(uR*uR*2.2,0.0,vv); }
    float ao=clamp(1.0-sum*uR*0.105,0.0,1.0);
    gl_FragColor=vec4(ao,clamp(-P.z/400.0,0.0,1.0),0.0,1.0);
  }`);
const aoBlur = mkMat({ tAO: { value: null }, uRes: { value: V2() }, ...shared }, `${DEPTH} uniform sampler2D tAO; uniform vec2 uRes; varying vec2 vUv;
  void main(){ float d0=textureLod(tDepth,vUv,0.0).x; if(d0>=1.0){ gl_FragColor=vec4(1.,1.,0.,1.); return; } float z=-vpos(vUv).z/400.0; float s=0.0001,w=0.0001; vec2 q0=(floor(vUv*uRes-0.5)+0.5)/uRes; for(int x=-1;x<=2;x++)for(int y=-1;y<=2;y++){ vec4 q=textureLod(tAO,q0+vec2(float(x),float(y))/uRes,0.0); float k=exp(-abs(q.g-z)/(z*0.012+0.00002)); s+=q.r*k; w+=k; } gl_FragColor=vec4(s/w,z,0.,1.); }`);
const rayMat = mkMat({ tColor: { value: null }, ...shared, uSun: { value: V2() }, uAsp: { value: 1 } }, `uniform sampler2D tColor,tDepth; uniform vec2 uSun; uniform float uAsp; varying vec2 vUv;
  void main(){ vec2 d=(uSun-vUv); float ign=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715)))); vec3 s=vec3(0.); float w=1.,t=0.;
    for(int i=0;i<36;i++){ vec2 q=vUv+d*(float(i)+ign)/36.0*0.92; float sky=step(0.99999,textureLod(tDepth,q,0.0).x); vec3 c=min(textureLod(tColor,q,0.0).rgb,vec3(6.0));
      float near=exp(-dot((q-uSun)*vec2(uAsp,1.),(q-uSun)*vec2(uAsp,1.))*7.0); s+=c*sky*near*w; t+=w; w*=0.965; } gl_FragColor=vec4(s/t,1.); }`);
const compMat = mkMat({ tColor: { value: null }, tAO: { value: null }, tRays: { value: null }, uAO: { value: 1 }, uRays: { value: 0 }, uRayCol: { value: new THREE.Color(1, 1, 1) } },
  `uniform sampler2D tColor,tAO,tRays; uniform float uAO,uRays; uniform vec3 uRayCol; varying vec2 vUv;
  void main(){ vec3 c=max(texture2D(tColor,vUv).rgb,0.0); c=min(c,vec3(60.0)); if(!(c.r<100.0)) c=vec3(0.); vec4 a=texture2D(tAO,vUv);
    float k=uAO*exp(-a.g*400.0*0.018); float ao=mix(1.0,a.r,k); c*=mix(vec3(ao),vec3(1.0),0.12*(1.0-ao)*c);
    c+=texture2D(tRays,vUv).rgb*uRayCol*uRays; gl_FragColor=vec4(c,1.0); }`);
export const grade = mkMat({
  tDiffuse: { value: null }, tDepth: { value: null }, uTime: { value: 0 }, uExposure: { value: 1 },
  uVignette: { value: 0.3 }, uGrain: { value: 0.03 }, uSat: { value: 1.0 }, uContrast: { value: 1.0 },
  uTint: { value: new THREE.Color(1, 1, 1) }, uShadow: { value: new THREE.Color(0, 0, 0) }, uCold: { value: 0 }, uHurt: { value: 0 }, uFade: { value: 0 },
  uBlur: { value: 0 }, uRes: { value: V2() }, uSepia: { value: 0 }, uDof: { value: 0 }, uFocus: { value: 8 }, uNF: shared.uNF,
}, `
  uniform sampler2D tDiffuse,tDepth; uniform float uTime,uExposure,uVignette,uGrain,uSat,uContrast,uCold,uHurt,uFade,uBlur,uSepia,uDof,uFocus; uniform vec3 uTint,uShadow; uniform vec2 uRes,uNF;
  varying vec2 vUv;
  float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*0.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
  vec3 aces(vec3 v){ v=mat3(0.59719,0.076,0.0284,0.35458,0.90834,0.13383,0.04823,0.01566,0.83777)*v; v=(v*(v+0.0245786)-0.000090537)/(v*(0.983729*v+0.4329510)+0.238081);
    return clamp(mat3(1.60475,-0.10208,-0.00327,-0.53108,1.10813,-0.07276,-0.07367,-0.00605,1.07602)*v,0.,1.); }
  float lz(vec2 uv){ float d=textureLod(tDepth,uv,0.0).x; return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); }
  float coc(vec2 uv){ float z=lz(uv); return clamp(abs(1.0/uFocus-1.0/z)*uDof,0.0,1.0); }
  void main(){
    vec2 uv=vUv, px=1.0/uRes; vec3 c=texture2D(tDiffuse,uv).rgb;
    // 轻度锐化
    vec3 nb=(texture2D(tDiffuse,uv+vec2(px.x,0.)).rgb+texture2D(tDiffuse,uv-vec2(px.x,0.)).rgb+texture2D(tDiffuse,uv+vec2(0.,px.y)).rgb+texture2D(tDiffuse,uv-vec2(0.,px.y)).rgb)*0.25;
    c=max(c+clamp((c-nb)*0.22,-0.06,0.06),0.0);
    if(uDof>0.0){ float r0=coc(uv); vec3 s=c; float w=1.; float ig=h(gl_FragCoord.xy)*6.28;
      for(int i=0;i<28;i++){ float f=(float(i)+0.5)/28.0,a=float(i)*2.39996+ig; vec2 q=uv+vec2(cos(a),sin(a))*sqrt(f)*px*uRes.y*0.012; float k=max(coc(q)*step(0.0,1.0),0.0); k=smoothstep(sqrt(f)-0.15,sqrt(f)+0.15,max(k,r0*0.0+min(k,1.0))); s+=textureLod(tDiffuse,q,0.0).rgb*k; w+=k; } c=mix(c,s/w,1.0); }
    if(uBlur>0.0){ vec3 s=c; for(int i=0;i<8;i++){ float a=float(i)*0.785; s+=textureLod(tDiffuse,uv+vec2(cos(a),sin(a))*px*uBlur*3.0,0.0).rgb; } c=s/9.0; }
    c=aces(c*uExposure);
    c=pow(c,vec3(1.0/2.2));
    float l=dot(c,vec3(0.299,0.587,0.114));
    c=mix(vec3(l),c,uSat);
    c=clamp(c,0.,1.); vec3 sc=c*c*(3.0-2.0*c); c=mix(c,sc,(uContrast-1.0)*2.0);
    c=c*uTint+uShadow*(1.0-l)*(1.0-l);
    vec3 sep=vec3(l*1.07,l*0.92,l*0.72); c=mix(c,sep,uSepia);
    vec2 d=uv-0.5; float r=length(d*vec2(1.2,1.0));
    c*=1.0-uVignette*smoothstep(0.35,0.98,r);
    // 冻伤：边缘结霜（冰晶纹理）
    if(uCold>0.0){ vec2 q=uv*vec2(uRes.x/uRes.y,1.)*9.0; float cr=0.; float am=.5; for(int i=0;i<4;i++){ cr+=am*abs(vn(q)*2.-1.); q=mat2(1.6,1.2,-1.2,1.6)*q; am*=.5; }
      float fr=smoothstep(0.92-uCold*0.5,1.12,r+0.42*(0.55-cr)); c=mix(c,vec3(0.80,0.89,0.98)*(0.72+0.4*(1.-cr)),fr*uCold); }
    c=mix(c,vec3(0.36,0.0,0.0),smoothstep(0.42,1.0,r)*uHurt);
    c+=(h(gl_FragCoord.xy+fract(uTime)*917.0)-0.5)*uGrain;
    c*=1.0-uFade;
    gl_FragColor=vec4(max(c,0.0),1.0);
  }`);
const quad = new FullScreenQuad();
export const bloom = new UnrealBloomPass(V2(256, 256), 0.35, 0.6, 0.85);
bloom.enabled = true;
const RT = {};
const hf = { type: THREE.HalfFloatType, depthBuffer: false };
export const post = { ao: 1, rays: 0.5, sunVis: 0, before: [] };
const _sun = new THREE.Vector3(), _fwd = new THREE.Vector3(), size = V2();
const pass = (mat, rt) => { quad.material = mat; renderer.setRenderTarget(rt); quad.render(renderer); };
export const composer = {
  render() {
    renderer.info.reset();
    for (const f of post.before) f();
    camera.updateMatrixWorld();
    renderer.setRenderTarget(RT.scene); renderer.clear(); renderer.render(scene, camera);
    shared.tDepth.value = RT.scene.depthTexture; shared.uInvP.value.copy(camera.projectionMatrixInverse); shared.uP.value.copy(camera.projectionMatrix); shared.uNF.value.set(camera.near, camera.far);
    const useAO = Q.p.ao && post.ao > 0;
    if (useAO) { pass(aoMat, RT.ao); aoBlur.uniforms.tAO.value = RT.ao.texture; pass(aoBlur, RT.ao2); }
    compMat.uniforms.tAO.value = useAO ? RT.ao2.texture : white; compMat.uniforms.uAO.value = useAO ? post.ao : 0;
    // 体积光
    _sun.copy(skyU.sunDir.value); camera.getWorldDirection(_fwd); const facing = _sun.dot(_fwd);
    let rays = 0;
    if (Q.p.rays && post.rays > 0 && facing > 0.05) {
      _sun.multiplyScalar(1000).add(camera.position).project(camera);
      rayMat.uniforms.uSun.value.set(_sun.x * 0.5 + 0.5, _sun.y * 0.5 + 0.5); rayMat.uniforms.uAsp.value = camera.aspect; rayMat.uniforms.tColor.value = RT.scene.texture;
      const off = Math.max(Math.abs(_sun.x), Math.abs(_sun.y)); rays = post.rays * THREE.MathUtils.smoothstep(facing, 0.05, 0.5) * (1 - THREE.MathUtils.smoothstep(off, 1.1, 2));
      if (rays > 0.01) pass(rayMat, RT.rays);
    }
    compMat.uniforms.tRays.value = rays > 0.01 ? RT.rays.texture : black; compMat.uniforms.uRays.value = rays;
    compMat.uniforms.tColor.value = RT.scene.texture; pass(compMat, RT.comp);
    if (bloom.enabled && bloom.strength > 0) bloom.render(renderer, null, RT.comp, 0, false);
    grade.uniforms.tDiffuse.value = RT.comp.texture; grade.uniforms.tDepth.value = RT.scene.depthTexture;
    pass(grade, null);
  },
};
const px1 = (r, g, b) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.needsUpdate = true; return t; };
const white = px1(255, 255, 255), black = px1(0, 0, 0);
function onResize() {
  const w = window.innerWidth, h = window.innerHeight, pr = Math.min((window.devicePixelRatio || 1) * (Q.p.pr > 1 ? 1 : 1), Q.p.pr) * Q.scale;
  renderer.setPixelRatio(pr); renderer.setSize(w, h); renderer.getDrawingBufferSize(size);
  for (const k in RT) { RT[k].depthTexture?.dispose(); RT[k].dispose(); }
  const W = size.x, H = size.y, hw = Math.max(1, W >> 1), hh = Math.max(1, H >> 1);
  RT.scene = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: Q.p.msaa, depthBuffer: true });
  RT.scene.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType);
  RT.ao = new THREE.WebGLRenderTarget(hw, hh, hf); RT.ao2 = new THREE.WebGLRenderTarget(W, H, hf);
  RT.rays = new THREE.WebGLRenderTarget(W >> 2 || 1, H >> 2 || 1, hf); RT.comp = new THREE.WebGLRenderTarget(W, H, hf);
  bloom.setSize(W, H);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  aoMat.uniforms.uRes.value.set(hw, hh); aoBlur.uniforms.uRes.value.set(hw, hh); grade.uniforms.uRes.value.set(W, H);
}
export function applyQuality() {
  const s = Q.p.shadow; if (sun.shadow.mapSize.x !== s) { sun.shadow.mapSize.set(s, s); sun.shadow.map?.dispose(); sun.shadow.map = null; }
  onResize();
}
/** 帧率过低时自动降低渲染分辨率 */
let ftAcc = 0, ftN = 0;
export function adaptive(rawDt) {
  if (rawDt > 0.25 || document.hidden || qs.has('fixed')) { ftAcc = ftN = 0; return; }
  ftAcc += rawDt; ftN++;
  if (ftAcc < 2.5) return;
  const fps = ftN / ftAcc; ftAcc = ftN = 0;
  if (fps < 38 && Q.scale > 0.6) { Q.scale = Math.max(0.6, Q.scale - 0.12); onResize(); }
}

/* ---------------- 灯光 ---------------- */
export const hemi = new THREE.HemisphereLight(0xbfd4ff, 0x4a3a2a, 0.3);
scene.add(hemi);
export const sun = new THREE.DirectionalLight(0xffffff, 1.5);
sun.castShadow = true;
sun.shadow.mapSize.set(Q.p.shadow, Q.p.shadow);
sun.shadow.camera.near = 1; sun.shadow.camera.far = 420;
sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.045; sun.shadow.radius = 2.2;
scene.add(sun); scene.add(sun.target);
export const sunDir = new THREE.Vector3(0.5, 0.8, 0.3).normalize();
export const shadowCfg = { r: 48 };
let shR = 0;
const _m = new THREE.Matrix4(), _t = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _im = new THREE.Matrix4();
export function followShadow(p) {
  const r = shadowCfg.r;
  if (shR !== r) { shR = r; Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r }); sun.shadow.camera.updateProjectionMatrix(); }
  // 对齐到阴影贴图纹素，移动时阴影边缘不会闪烁
  _m.lookAt(sunDir, _t.set(0, 0, 0), _up); _im.copy(_m).invert();
  const tx = 2 * r / sun.shadow.mapSize.x; _t.copy(p).applyMatrix4(_im); _t.x = Math.round(_t.x / tx) * tx; _t.y = Math.round(_t.y / tx) * tx; _t.applyMatrix4(_m);
  sun.target.position.copy(_t); sun.position.copy(_t).addScaledVector(sunDir, 200);
}

/* ---------------- 天空 ---------------- */
const SKY_FN = `
  uniform vec3 top,horizon,bottom,sunDir,sunColor,cloudColor,cloudDark; uniform float sunSize,stars,clouds,time,moon,glow,disc,envI,cloudH;
  float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*0.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
  float fbm(vec2 p,int o){ float s=0.,a=.5; mat2 m=mat2(1.6,1.2,-1.2,1.6); for(int i=0;i<7;i++){ if(i>=o) break; s+=a*n(p); p=m*p+3.1; a*=.5; } return s; }
  float cov(vec2 p,int o){ float b=fbm(p*0.35+9.0,3); float f=fbm(p+vec2(b*1.3,b*0.7),o); return f*0.72+b*0.36; }
  vec3 skyCol(vec3 d){
    float y=d.y; vec3 s=normalize(sunDir); float sd=max(dot(d,s),0.0);
    float t=pow(clamp(y,0.,1.),0.48);
    vec3 c = y>0.0 ? mix(horizon,top,t) : mix(horizon,bottom,clamp(-y*5.,0.,1.));
    // 朝阳一侧地平线更亮
    float az=0.5+0.5*dot(normalize(d.xz+1e-4),normalize(s.xz+1e-4)); float hz=exp(-abs(y)*5.5);
    c+=sunColor*glow*(hz*pow(az,3.0)*0.38+pow(sd,6.0)*0.22+pow(sd,42.0)*0.55+pow(sd,300.0)*1.2);
    float night=stars;
    if(night>0.0 && y>0.0){
      vec3 q=d*190.0; vec2 sp=vec2(atan(d.z,d.x)*60.,asin(y)*60.); vec2 id=floor(sp*2.0), f=fract(sp*2.0)-0.5; float r=h(id); vec2 o=vec2(h(id+7.),h(id+13.))-0.5;
      float st=smoothstep(0.10,0.0,length(f-o*0.7))*step(0.86,r); float tw=0.65+0.35*sin(time*(1.5+r*3.0)+r*80.0);
      vec3 sc=mix(vec3(0.7,0.82,1.0),vec3(1.0,0.86,0.7),h(id+3.)); c+=sc*st*tw*night*pow(max(r-0.80,0.0),1.5)*26.0*smoothstep(0.02,0.25,y);
      float mw=exp(-pow(dot(d,normalize(vec3(0.55,0.35,-0.75)))*3.2,2.0)); float mf=fbm(sp*0.12,5); c+=vec3(0.55,0.62,0.85)*mw*pow(mf,2.0)*0.12*night*smoothstep(0.05,0.4,y);
    }
    float sz=sunSize*0.0125; float ang=acos(clamp(dot(d,s),-1.,1.)); float dk=smoothstep(sz,sz*0.92,ang)*disc;
    if(moon>0.5){ vec3 r=normalize(cross(s,vec3(0,1,0))),u=cross(r,s); vec2 mp=vec2(dot(d,r),dot(d,u))/sz; float cr=fbm(mp*2.2+4.,4); vec3 mc=sunColor*(1.5+0.9*(1.-smoothstep(0.35,0.62,cr))); c=mix(c,mc,dk); }
    else c=mix(c,sunColor*22.0,dk);
    if(clouds>0.0 && y>0.005){
      vec2 cp=d.xz/(y+0.16)*cloudH+vec2(time*0.0035,time*0.0012); float th=0.86-clouds*0.52;
      float a=cov(cp,6), den=smoothstep(th,th+0.24,a);
      if(den>0.0){ vec2 sh=normalize(s.xz+1e-4)*0.22; float b=cov(cp+sh*0.6,4),e=cov(cp+sh*1.6,3); float lit=clamp(1.0-(smoothstep(th-0.1,th+0.45,b)*0.6+smoothstep(th-0.1,th+0.45,e)*0.45),0.0,1.0);
        float edge=pow(1.0-den,1.5); vec3 cc=mix(cloudDark,cloudColor,lit*0.85+edge*0.25)+sunColor*glow*(pow(sd,8.0)*edge*1.8+pow(sd,3.0)*0.18*lit);
        float fd=smoothstep(0.005,0.17,y); cc=mix(horizon,cc,0.35+0.65*fd); c=mix(c,cc,den*fd*0.94); }
      // 高空卷云
      vec2 q=d.xz/(y+0.3)*vec2(0.7,2.4)*0.9+vec2(time*0.002,3.); float ci=smoothstep(0.52,0.9,fbm(q+fbm(q*0.5,3),5))*0.32*smoothstep(0.08,0.4,y)*clamp(clouds*2.0,0.,1.); c=mix(c,cloudColor*1.05,ci*(1.0-den));
    }
    return c;
  }`;
const skyU = {
  top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, bottom: { value: new THREE.Color() },
  sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunColor: { value: new THREE.Color() }, sunSize: { value: 1 }, glow: { value: 1 },
  stars: { value: 0 }, clouds: { value: 0.3 }, cloudColor: { value: new THREE.Color(1, 1, 1) }, cloudDark: { value: new THREE.Color(0.5, 0.5, 0.55) }, time: { value: 0 },
  moon: { value: 0 }, disc: { value: 1 }, envI: { value: 1 }, cloudH: { value: 0.75 },
};
export { skyU, SKY_FN };
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
  vertexShader: `varying vec3 vDir; void main(){ vDir=position; vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position=p.xyww; }`,
  fragmentShader: `varying vec3 vDir; ${SKY_FN} void main(){ gl_FragColor=vec4(skyCol(normalize(vDir)),1.0); }`,
});
export const sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 48, 24), skyMat);
sky.renderOrder = 10; sky.frustumCulled = false; // 最后画：被遮住的像素不计算云
scene.add(sky);

/* 环境光照：把天空烘焙成 PMREM，所有 PBR 材质受天空颜色照明 */
const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene();
const envU = {}; for (const k in skyU) envU[k] = { value: skyU[k].value };
envU.disc = { value: 0 }; envU.ground = { value: new THREE.Color() };
envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), new THREE.ShaderMaterial({
  side: THREE.BackSide, uniforms: envU, vertexShader: `varying vec3 vDir; void main(){ vDir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `uniform vec3 ground; varying vec3 vDir; ${SKY_FN} void main(){ vec3 d=normalize(vDir); vec3 c=skyCol(vec3(d.x,max(d.y,0.0),d.z)); c=mix(c,ground,smoothstep(0.03,-0.12,d.y)); gl_FragColor=vec4(min(c,vec3(8.0))*envI,1.0); }`,
})));
let envRT = null;
function bakeEnv() {
  for (const k in skyU) if (k !== 'disc' && k !== 'envI') envU[k].value = skyU[k].value;
  const rt = pmrem.fromScene(envScene, 0.02, 0.1, 50); scene.environment = rt.texture; envRT?.dispose(); envRT = rt;
}

/* ---------------- 环境预设 ---------------- */
export const envHooks = [];
export function setEnv(e) {
  const s = e.sky || {}, col = (u, v) => u.value.set(v);
  col(skyU.top, s.top ?? 0x3a6ab0); col(skyU.horizon, s.horizon ?? 0xb8cde0); col(skyU.bottom, s.bottom ?? s.horizon ?? 0xb8cde0);
  col(skyU.sunColor, s.sunColor ?? 0xffe8c0); skyU.sunSize.value = s.sunSize ?? 1; skyU.glow.value = s.glow ?? 1;
  skyU.stars.value = s.stars ?? 0; skyU.clouds.value = s.clouds ?? 0.4; skyU.cloudH.value = s.cloudH ?? 0.75;
  col(skyU.cloudColor, s.cloudColor ?? 0xffffff); col(skyU.cloudDark, s.cloudDark ?? 0x7c8796); skyU.moon.value = s.moon ? 1 : 0;
  if (s.boost) for (const k of ['top', 'horizon', 'bottom', 'cloudColor', 'cloudDark']) skyU[k].value.multiplyScalar(s.boost);
  const d = e.sunDir || [0.5, 0.8, 0.3];
  sunDir.set(d[0], d[1], d[2]).normalize(); skyU.sunDir.value.copy(sunDir);
  sun.color.set(e.sunLight ?? 0xffffff); sun.intensity = e.sunI ?? 3;
  hemi.color.set(e.hemiSky ?? 0xbfd4ff); hemi.groundColor.set(e.hemiGround ?? 0x4a3a2a); hemi.intensity = e.hemiI ?? 0.25;
  envU.ground.value.set(e.hemiGround ?? 0x4a3a2a); envU.envI.value = e.env ?? 1;
  const f = e.fog || {};
  scene.fog = new THREE.FogExp2(f.color ?? s.horizon ?? 0xb8cde0, f.density ?? 0.003);
  if (s.boost && f.color === undefined) scene.fog.color.multiplyScalar(s.boost);
  const sc = new THREE.Color(f.sunColor ?? s.sunColor ?? 0xffe8c0);
  FOG.set([1, f.falloff ?? 0.012, f.base ?? 0, f.max ?? 0.97, sunDir.x, sunDir.y, sunDir.z, f.sun ?? 0.5, sc.r, sc.g, sc.b, f.start ?? 0]);
  const u = grade.uniforms, g = e.grade || {}, b = e.bloom || {};
  u.uExposure.value = e.exposure ?? 1; u.uSat.value = g.sat ?? 1.02; u.uContrast.value = g.contrast ?? 1.08;
  u.uTint.value.set(g.tint ?? 0xffffff); u.uShadow.value.set(g.shadow ?? 0x000000); u.uVignette.value = g.vignette ?? 0.28; u.uGrain.value = g.grain ?? 0.025; u.uSepia.value = g.sepia ?? 0;
  u.uDof.value = e.dof ?? 0; u.uFocus.value = e.focus ?? 8;
  bloom.strength = b.strength ?? 0.22; bloom.radius = b.radius ?? 0.7; bloom.threshold = b.threshold ?? 1.0;
  post.ao = e.ao ?? 1; post.rays = e.rays ?? 0.5; compMat.uniforms.uRayCol.value.copy(sc).lerp(new THREE.Color(1, 1, 1), 0.3);
  shadowCfg.r = e.shadow ?? 48;
  bakeEnv(); for (const f of envHooks) f(e);
}
window.addEventListener('resize', onResize); onResize();

/* ---------------- 噪声与随机 ---------------- */
export function hash2(x, y) { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); }
export function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, oct = 4) { let s = 0, a = 0.5, f = 1, t = 0; for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, y * f); t += a; a *= 0.5; f *= 2.03; } return s / t; }
export function ridged(x, y, oct = 4) { let s = 0, a = 0.5, f = 1, t = 0; for (let i = 0; i < oct; i++) { s += a * (1 - Math.abs(vnoise(x * f, y * f) * 2 - 1)); t += a; a *= 0.5; f *= 2.1; } return s / t; }
export function rng(seed = 1) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function damp(a, b, lambda, dt) { return lerp(a, b, 1 - Math.exp(-lambda * dt)); }
export function angDamp(a, b, lambda, dt) { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * (1 - Math.exp(-lambda * dt)); }

/* ---------------- 输入 ---------------- */
export const input = {
  held: new Set(), pressed: new Set(), mdx: 0, mdy: 0, wheel: 0, mouseDown: false, clicked: false, rclick: false, rightHeld: false,
  mx: 0, my: 0, locked: false, enabled: true,
  down(k) { return this.held.has(k); },
  hit(k) { return this.pressed.has(k); },
  endFrame() { this.pressed.clear(); this.mdx = 0; this.mdy = 0; this.wheel = 0; this.clicked = false; this.rclick = false; },
};
const keyName = e => {
  const c = e.code;
  if (c.startsWith('Key')) return c.slice(3).toLowerCase();
  if (c.startsWith('Digit')) return c.slice(5);
  return { Space: 'space', ShiftLeft: 'shift', ShiftRight: 'shift', ControlLeft: 'ctrl', ControlRight: 'ctrl', Escape: 'esc', Enter: 'enter', Tab: 'tab',
    ArrowUp: 'w', ArrowDown: 's', ArrowLeft: 'a', ArrowRight: 'd' }[c] || c;
};
window.addEventListener('keydown', e => {
  const k = keyName(e);
  if (['space', 'tab'].includes(k) || e.code.startsWith('Arrow')) e.preventDefault();
  if (!input.held.has(k)) input.pressed.add(k);
  input.held.add(k);
});
window.addEventListener('keyup', e => input.held.delete(keyName(e)));
window.addEventListener('blur', () => input.held.clear());
const cv = renderer.domElement;
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('mousedown', e => {
  if (e.button === 0) { input.mouseDown = true; input.clicked = true; }
  if (e.button === 2) { input.rightHeld = true; input.rclick = true; }
  if (input.wantLock && !input.locked) cv.requestPointerLock?.();
});
window.addEventListener('mouseup', e => { if (e.button === 0) input.mouseDown = false; if (e.button === 2) input.rightHeld = false; });
window.addEventListener('mousemove', e => {
  input.mx = e.clientX; input.my = e.clientY;
  if (input.locked || (input.dragLook && (input.mouseDown || input.rightHeld))) { input.mdx += e.movementX; input.mdy += e.movementY; }
});
window.addEventListener('wheel', e => { input.wheel += Math.sign(e.deltaY); }, { passive: true });
document.addEventListener('pointerlockchange', () => { input.locked = document.pointerLockElement === cv; });
export function lockPointer(on) {
  input.wantLock = on;
  if (on) cv.requestPointerLock?.(); else if (document.pointerLockElement) document.exitPointerLock();
}
input.dragLook = true;

/* ---------------- 工具 ---------------- */
export const clock = new THREE.Clock();
export const raycaster = new THREE.Raycaster();
export function disposeTree(o) {
  o.traverse(c => {
    if (c.geometry && !c.geometry.userData.shared) c.geometry.dispose();
    if (c.material && !Array.isArray(c.material) && !c.material.userData.shared) { c.material.map?.userData?.shared || c.material.map?.dispose(); c.material.dispose(); }
  });
}
export function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  t.anisotropy = 4;
  return t;
}
