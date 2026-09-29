// 核心：渲染器、场景、相机、后处理、天空、灯光、输入、噪声
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export { THREE };

/* ---------------- 渲染器 ---------------- */
export const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.getElementById('game').appendChild(renderer.domElement);

export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 3000);
camera.position.set(0, 5, 10);

/* ---------------- 后处理 ---------------- */
export const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
export const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.35, 0.6, 0.85);
composer.addPass(bloom);
composer.addPass(new OutputPass());

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 },
    uVignette: { value: 0.35 }, uGrain: { value: 0.05 }, uSat: { value: 1.0 }, uContrast: { value: 1.0 },
    uTint: { value: new THREE.Color(1, 1, 1) }, uCold: { value: 0 }, uHurt: { value: 0 }, uFade: { value: 0 },
    uBlur: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uSepia: { value: 0 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime,uVignette,uGrain,uSat,uContrast,uCold,uHurt,uFade,uBlur,uSepia; uniform vec3 uTint; uniform vec2 uRes;
    varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
    void main(){
      vec2 uv=vUv;
      vec3 c=texture2D(tDiffuse,uv).rgb;
      if(uBlur>0.0){ vec2 px=uBlur/uRes; vec3 s=c; s+=texture2D(tDiffuse,uv+vec2(px.x,0.)).rgb; s+=texture2D(tDiffuse,uv-vec2(px.x,0.)).rgb; s+=texture2D(tDiffuse,uv+vec2(0.,px.y)).rgb; s+=texture2D(tDiffuse,uv-vec2(0.,px.y)).rgb; c=s/5.0; }
      float l=dot(c,vec3(0.299,0.587,0.114));
      c=mix(vec3(l),c,uSat);
      c=(c-0.5)*uContrast+0.5;
      c*=uTint;
      vec3 sep=vec3(l*1.07,l*0.92,l*0.72); c=mix(c,sep,uSepia);
      vec2 d=uv-0.5; float r=length(d*vec2(1.2,1.0));
      c*=1.0-uVignette*smoothstep(0.35,0.95,r);
      // 冻伤：边缘结霜
      float fr=smoothstep(0.75-uCold*0.45,1.05,r+0.08*h(floor(uv*vec2(160.,90.))));
      c=mix(c,vec3(0.82,0.9,1.0),fr*uCold*0.85);
      // 受伤：边缘泛红
      c=mix(c,vec3(0.45,0.0,0.0),smoothstep(0.45,1.0,r)*uHurt);
      c+= (h(uv*uRes+fract(uTime)*97.0)-0.5)*uGrain;
      c*=1.0-uFade;
      gl_FragColor=vec4(max(c,0.0),1.0);
    }`,
};
export const grade = new ShaderPass(GradeShader);
composer.addPass(grade);

function onResize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h); composer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  grade.uniforms.uRes.value.set(w, h);
}
window.addEventListener('resize', onResize); onResize();

/* ---------------- 灯光 ---------------- */
export const hemi = new THREE.HemisphereLight(0xbfd4ff, 0x4a3a2a, 0.6);
scene.add(hemi);
export const sun = new THREE.DirectionalLight(0xffffff, 1.5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.near = 1; sun.shadow.camera.far = 300;
const SC = 45; Object.assign(sun.shadow.camera, { left: -SC, right: SC, top: SC, bottom: -SC });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
scene.add(sun); scene.add(sun.target);
const sunDir = new THREE.Vector3(0.5, 0.8, 0.3).normalize();
export function followShadow(p) {
  sun.position.set(p.x + sunDir.x * 120, p.y + sunDir.y * 120, p.z + sunDir.z * 120);
  sun.target.position.copy(p);
}

/* ---------------- 天空 ---------------- */
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: {
    top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, bottom: { value: new THREE.Color() },
    sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunColor: { value: new THREE.Color() }, sunSize: { value: 0.03 },
    stars: { value: 0 }, clouds: { value: 0.3 }, cloudColor: { value: new THREE.Color(1, 1, 1) }, time: { value: 0 },
    moon: { value: 0 },
  },
  vertexShader: `varying vec3 vDir; void main(){ vDir=normalize(position); vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position=p.xyww; }`,
  fragmentShader: `
    uniform vec3 top,horizon,bottom,sunDir,sunColor,cloudColor; uniform float sunSize,stars,clouds,time,moon; varying vec3 vDir;
    float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
    float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
    float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*n(p); p*=2.03; a*=.5; } return s; }
    void main(){
      vec3 d=normalize(vDir); float y=d.y;
      vec3 c = y>0.0 ? mix(horizon,top,pow(clamp(y,0.,1.),0.55)) : mix(horizon,bottom,clamp(-y*4.,0.,1.));
      float sd=max(dot(d,normalize(sunDir)),0.0);
      c+=sunColor*(pow(sd,8.0)*0.35+pow(sd,64.0)*0.5);
      float disc=smoothstep(1.0-sunSize*0.02,1.0-sunSize*0.015,sd);
      c=mix(c,sunColor*(moon>0.5?1.3:2.2),disc);
      if(stars>0.0 && y>0.0){ vec2 sp=d.xz/(y+0.3)*180.; float s=h(floor(sp)); float tw=0.6+0.4*sin(time*2.0+s*50.0); c+=vec3(step(0.9975,s))*stars*tw*smoothstep(0.0,0.3,y); }
      if(clouds>0.0 && y>0.0){ vec2 cp=d.xz/(y+0.12)*1.3+vec2(time*0.004,0.0); float cl=smoothstep(0.5-clouds*0.35,0.95,fbm(cp)); cl*=smoothstep(0.0,0.2,y);
        vec3 cc=cloudColor*(0.75+0.35*pow(sd,4.0)); c=mix(c,cc,cl*0.85); }
      gl_FragColor=vec4(c,1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
export const sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), skyMat);
sky.renderOrder = -1; sky.frustumCulled = false;
scene.add(sky);

/* ---------------- 环境预设 ---------------- */
const C = v => new THREE.Color(v);
export function setEnv(e) {
  const s = e.sky || {};
  skyMat.uniforms.top.value.set(s.top ?? 0x5a86c0);
  skyMat.uniforms.horizon.value.set(s.horizon ?? 0xc8d6e0);
  skyMat.uniforms.bottom.value.set(s.bottom ?? s.horizon ?? 0xc8d6e0);
  skyMat.uniforms.sunColor.value.set(s.sunColor ?? 0xfff2d0);
  skyMat.uniforms.sunSize.value = s.sunSize ?? 1;
  skyMat.uniforms.stars.value = s.stars ?? 0;
  skyMat.uniforms.clouds.value = s.clouds ?? 0.3;
  skyMat.uniforms.cloudColor.value.set(s.cloudColor ?? 0xffffff);
  skyMat.uniforms.moon.value = s.moon ? 1 : 0;
  const d = e.sunDir || [0.5, 0.8, 0.3];
  sunDir.set(d[0], d[1], d[2]).normalize();
  skyMat.uniforms.sunDir.value.copy(sunDir);
  sun.color.set(e.sunLight ?? 0xffffff); sun.intensity = e.sunI ?? 1.6;
  hemi.color.set(e.hemiSky ?? 0xbfd4ff); hemi.groundColor.set(e.hemiGround ?? 0x4a3a2a); hemi.intensity = e.hemiI ?? 0.7;
  const f = e.fog || {};
  if (f.density) scene.fog = new THREE.FogExp2(f.color ?? s.horizon ?? 0xc8d6e0, f.density);
  else scene.fog = new THREE.Fog(f.color ?? s.horizon ?? 0xc8d6e0, f.near ?? 60, f.far ?? 600);
  renderer.toneMappingExposure = e.exposure ?? 1.0;
  const g = e.grade || {};
  grade.uniforms.uSat.value = g.sat ?? 1.0;
  grade.uniforms.uContrast.value = g.contrast ?? 1.05;
  grade.uniforms.uTint.value.set(g.tint ?? 0xffffff);
  grade.uniforms.uVignette.value = g.vignette ?? 0.4;
  grade.uniforms.uGrain.value = g.grain ?? 0.045;
  grade.uniforms.uSepia.value = g.sepia ?? 0;
  const b = e.bloom || {};
  bloom.strength = b.strength ?? 0.35; bloom.radius = b.radius ?? 0.6; bloom.threshold = b.threshold ?? 0.85;
}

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
