// 特效：粒子（火、烟、爆炸、水花）、曳光弹、闪光灯
import { THREE, scene, camera, envHooks } from './core.js';
envHooks.push((e) => FX.norm && FX.setLight(e.smoke ?? 0xffffff));
import { TEX, texInit } from './tex.js';

class Particles {
  constructor(cap, additive) {
    this.cap = cap; this.n = 0;
    this.pos = new Float32Array(cap * 3); this.vel = new Float32Array(cap * 3);
    this.col = new Float32Array(cap * 3); this.c0 = new Float32Array(cap * 3); this.c1 = new Float32Array(cap * 3);
    this.size = new Float32Array(cap); this.s0 = new Float32Array(cap); this.s1 = new Float32Array(cap);
    this.alpha = new Float32Array(cap); this.a0 = new Float32Array(cap);
    this.life = new Float32Array(cap); this.max = new Float32Array(cap); this.grav = new Float32Array(cap); this.drag = new Float32Array(cap); this.seed = new Float32Array(cap);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1));
    g.setAttribute('seed', new THREE.BufferAttribute(this.seed, 1));
    const u = this.uni = { map: { value: additive ? TEX.soft : TEX.smoke }, uLight: { value: new THREE.Color(1, 1, 1) }, uAdd: { value: additive ? 1 : 0 }, uT: { value: 0 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: u,
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, vertexColors: true,
      vertexShader: `attribute float size,alpha,seed; uniform float uT; varying vec3 vC; varying float vA; varying vec2 vR; varying float vS; varying vec3 vFogPos2;
        void main(){ vC=color; vA=alpha; vS=seed; float a=seed*6.283+uT*(seed-.5)*.8; vR=vec2(cos(a),sin(a)); vec4 mv=modelViewMatrix*vec4(position,1.0); vFogPos2=mv.xyz; gl_Position=projectionMatrix*mv; gl_PointSize=min(size*projectionMatrix[1][1]*620.0/max(-mv.z,0.1),900.0); vA*=smoothstep(0.25,1.4,-mv.z); }`,
      fragmentShader: `uniform sampler2D map; uniform vec3 uLight; uniform float uAdd; varying vec3 vC; varying float vA,vS; varying vec2 vR; void main(){ vec2 p=gl_PointCoord-.5; p=mat2(vR.x,-vR.y,vR.y,vR.x)*p; vec4 t=texture2D(map,p+.5); float a=t.a*vA; if(uAdd<.5&&dot(p,p)>.25) discard; if(a<0.004) discard; vec3 c=uAdd>.5?vC*2.4:vC*uLight*(.55+.6*t.r)*(1.0-.35*p.y); gl_FragColor=vec4(c,a); }`,
    });
    this.points = new THREE.Points(g, mat); this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 3 : 2;
  }
  emit(o) {
    const n = o.count ?? 1;
    for (let k = 0; k < n; k++) {
      let i = this.n;
      if (i >= this.cap) { i = Math.floor(Math.random() * this.cap); } else this.n++;
      const sp = o.spread ?? 0, vs = o.velSpread ?? 0;
      this.pos[i * 3] = o.pos.x + (Math.random() - 0.5) * sp;
      this.pos[i * 3 + 1] = o.pos.y + (Math.random() - 0.5) * sp * (o.flatY ? 0.1 : 1);
      this.pos[i * 3 + 2] = o.pos.z + (Math.random() - 0.5) * sp;
      const v = o.vel || { x: 0, y: 0, z: 0 };
      this.vel[i * 3] = v.x + (Math.random() - 0.5) * vs; this.vel[i * 3 + 1] = v.y + (Math.random() - 0.5) * vs * (o.vsY ?? 1); this.vel[i * 3 + 2] = v.z + (Math.random() - 0.5) * vs;
      const c0 = new THREE.Color(o.color ?? 0xffffff), c1 = new THREE.Color(o.colorEnd ?? o.color ?? 0xffffff);
      this.c0.set([c0.r, c0.g, c0.b], i * 3); this.c1.set([c1.r, c1.g, c1.b], i * 3);
      const j = 1 + (Math.random() - 0.5) * (o.sizeJitter ?? 0.4);
      this.s0[i] = (o.size ?? 0.5) * j; this.s1[i] = (o.sizeEnd ?? o.size ?? 0.5) * j;
      this.a0[i] = o.alpha ?? 1; this.seed[i] = Math.random();
      this.max[i] = this.life[i] = (o.life ?? 1) * (0.7 + Math.random() * 0.6);
      this.grav[i] = o.gravity ?? 0; this.drag[i] = o.drag ?? 0;
    }
  }
  update(dt) {
    for (let i = 0; i < this.n; i++) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        const l = --this.n;
        if (i !== l) {
          for (const arr of [this.pos, this.vel, this.c0, this.c1]) { arr[i * 3] = arr[l * 3]; arr[i * 3 + 1] = arr[l * 3 + 1]; arr[i * 3 + 2] = arr[l * 3 + 2]; }
          for (const arr of [this.s0, this.s1, this.a0, this.life, this.max, this.grav, this.drag, this.seed]) arr[i] = arr[l];
          i--;
        }
        continue;
      }
      const t = 1 - this.life[i] / this.max[i], d = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[i * 3] *= d; this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * d - this.grav[i] * dt; this.vel[i * 3 + 2] *= d;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      for (let k = 0; k < 3; k++) this.col[i * 3 + k] = this.c0[i * 3 + k] + (this.c1[i * 3 + k] - this.c0[i * 3 + k]) * t;
      this.size[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * t;
      this.alpha[i] = this.a0[i] * Math.min(1, t * 8) * (1 - t) * (1 - t) * 1.4;
    }
    const g = this.points.geometry;
    g.setDrawRange(0, this.n);
    for (const k of ['position', 'color', 'size', 'alpha', 'seed']) g.attributes[k].needsUpdate = true;
  }
  clear() { this.n = 0; }
}

/* 火舌：始终朝向相机的面片，噪声向上流动 */
const FLAME_G = new THREE.PlaneGeometry(1, 1, 1, 1).translate(0, 0.5, 0); FLAME_G.userData.shared = true;
function flameMesh(seed) {
  const m = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uS: { value: seed }, uP: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vU; void main(){ vU=uv; vec3 o=modelMatrix[3].xyz; vec2 s=vec2(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz)); vec3 d=normalize(vec3(cameraPosition.x-o.x,0.,cameraPosition.z-o.z)); vec3 r=normalize(cross(vec3(0,1,0),d)); vec3 p=o+r*position.x*s.x+vec3(0,1,0)*position.y*s.y+d*.05; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: `uniform float uT,uS,uP; varying vec2 vU; float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); } float fb(vec2 p){ return n(p)*.5+n(p*2.1+3.)*.27+n(p*4.3+7.)*.15+n(p*8.9)*.08; }
      void main(){ vec2 u=vU; float x=(u.x-.5)*2.,y=u.y; float t=uT*1.5+uS; x+=(fb(vec2(y*1.8-t*1.1,uS))-.5)*1.1*y; float w=fb(vec2(x*2.2+uS*3.,y*2.4-t*2.0)); float shp=1.-smoothstep(0.,1.,abs(x)/(.62*pow(1.-y,.55)+.02)); float f=shp*1.25+(w-.62)*1.9*(0.25+y*1.2)-y*.35; f*=smoothstep(0.,.10,y+.06); f=clamp(f,0.,1.); f*=smoothstep(1.,.62,y);
        vec3 c=mix(vec3(.75,.05,.004),vec3(1.,.30,.03),smoothstep(.08,.40,f)); c=mix(c,vec3(1.,.72,.25),smoothstep(.40,.72,f)); c=mix(c,vec3(1.,.93,.70),smoothstep(.78,1.,f)); gl_FragColor=vec4(c*smoothstep(.03,.30,f)*2.9*uP,1.); }` });
  const q = new THREE.Mesh(FLAME_G, m); q.frustumCulled = false; q.renderOrder = 3; return q;
}
export const FX = {
  init() {
    if (this.add) return;
    texInit();
    this.add = new Particles(3000, true);
    this.norm = new Particles(4000, false);
    this.flashes = [];
    for (let i = 0; i < 3; i++) { const l = new THREE.PointLight(0xffaa55, 0, 40, 1.6); scene.add(l); this.flashes.push({ l, t: 0, max: 1, I: 0 }); }
    this.tracers = [];
    const tg = new THREE.CylinderGeometry(0.03, 0.03, 1, 4, 1, true); tg.rotateX(Math.PI / 2); tg.translate(0, 0, 0.5);
    this.tracerGeo = tg;
    this.tracerMat = new THREE.MeshBasicMaterial({ color: 0xffd080, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
    this.tracerMat.color.multiplyScalar(3);
    this.tracerPool = [];
    this.fires = [];
    this.decals = [];
  },
  attach() { scene.add(this.add.points); scene.add(this.norm.points); for (const f of this.flashes) if (!f.l.parent) scene.add(f.l); },
  reset() {
    this.add.clear(); this.norm.clear(); for (const f of this.fires) f.m.forEach(q => { scene.remove(q); q.material.dispose(); }); this.fires = [];
    for (const t of this.tracers) { t.m.visible = false; this.tracerPool.push(t.m); }
    this.tracers = [];
    for (const f of this.flashes) { f.t = 0; f.l.intensity = 0; }
  },
  flash(pos, color = 0xffaa55, I = 30, dur = 0.25, dist = 40) {
    let f = this.flashes.find(q => q.t <= 0) || this.flashes.reduce((a, b) => a.t < b.t ? a : b);
    f.l.position.copy(pos); f.l.color.set(color); f.l.distance = dist; f.I = I; f.t = f.max = dur;
  },
  explosion(pos, s = 1, water = false) {
    this.flash(new THREE.Vector3(pos.x, pos.y + 1.5, pos.z), 0xffa050, 900 * s, 0.35, 60 * s);
    this.add.emit({ pos, count: 26 * s, spread: 1.2 * s, vel: { x: 0, y: 4 * s, z: 0 }, velSpread: 9 * s, life: 0.5, size: 1.8 * s, sizeEnd: 0.4, color: 0xffe0a0, colorEnd: 0xff3000, drag: 3 });
    this.add.emit({ pos, count: 30 * s, spread: 0.5, vel: { x: 0, y: 8, z: 0 }, velSpread: 16 * s, life: 0.9, size: 0.12, color: 0xffd070, colorEnd: 0xff4000, gravity: 12, drag: 0.5, sizeJitter: 0.8 });
    if (water) {
      this.norm.emit({ pos, count: 45 * s, spread: 1.2 * s, vel: { x: 0, y: 12 * s, z: 0 }, velSpread: 4 * s, vsY: 0.5, life: 1.3, size: 0.45 * s, sizeEnd: 0.9 * s, color: 0xd8dcd8, colorEnd: 0x9a9890, gravity: 15, alpha: 0.85 });
    } else {
      this.norm.emit({ pos, count: 34 * s, spread: 0.8 * s, vel: { x: 0, y: 11 * s, z: 0 }, velSpread: 11 * s, vsY: 0.8, life: 1.5, size: 0.16 * s, sizeEnd: 0.10, color: 0x2e2418, gravity: 15, alpha: 1, sizeJitter: 1.4 });
      this.norm.emit({ pos, count: 26 * s, spread: 0.9 * s, vel: { x: 0, y: 9 * s, z: 0 }, velSpread: 5 * s, vsY: 1.2, life: 1.7, size: 0.9 * s, sizeEnd: 2.2 * s, color: 0x3a2c1e, colorEnd: 0x5e5040, gravity: 9, alpha: 0.95, drag: 0.6 });
    }
    this.norm.emit({ pos: { x: pos.x, y: pos.y + 1, z: pos.z }, count: (water ? 8 : 18) * s, spread: 2 * s, vel: { x: 0, y: 2.5, z: 0 }, velSpread: 3 * s, life: 3.5, size: 2 * s, sizeEnd: 5.5 * s, color: water ? 0xa8aaa6 : 0x3a3530, colorEnd: water ? 0xb8b8b4 : 0x8a8580, drag: 0.8, alpha: water ? 0.35 : 0.7 });
  },
  muzzle(pos, dir) {
    this.add.emit({ pos, count: 4, spread: 0.1, vel: { x: dir.x * 6, y: dir.y * 6, z: dir.z * 6 }, velSpread: 2, life: 0.07, size: 0.6, sizeEnd: 0.2, color: 0xfff0b0, colorEnd: 0xff8020 });
    this.norm.emit({ pos, count: 2, spread: 0.1, vel: { x: dir.x * 2, y: 0.5, z: dir.z * 2 }, velSpread: 0.6, life: 0.8, size: 0.3, sizeEnd: 1.2, color: 0xbbbbbb, alpha: 0.35, drag: 1 });
  },
  tracer(from, to, speed = 180, color) {
    const m = this.tracerPool.pop() || new THREE.Mesh(this.tracerGeo, this.tracerMat);
    if (!m.parent) scene.add(m);
    m.visible = true;
    const dir = to.clone().sub(from), len = dir.length(); dir.normalize();
    m.position.copy(from); m.lookAt(to); m.scale.set(1, 1, 3);
    this.tracers.push({ m, dir, len, d: 0, speed });
  },
  splash(pos, s = 1) {
    this.norm.emit({ pos, count: 10 * s, spread: 0.4, vel: { x: 0, y: 3 * s, z: 0 }, velSpread: 2.5, life: 0.6, size: 0.25, sizeEnd: 0.5, color: 0xe6eef0, gravity: 9, alpha: 0.8 });
  },
  dust(pos, s = 1, color = 0x9a8a70) {
    this.norm.emit({ pos, count: 4 * s, spread: 0.4, vel: { x: 0, y: 0.6, z: 0 }, velSpread: 1, life: 1.2, size: 0.4 * s, sizeEnd: 1.2 * s, color, alpha: 0.35, drag: 1.5 });
  },
  snowPuff(pos, s = 1) { this.dust(pos, s, 0xf4f8ff); },
  /** 注册一堆持续燃烧的火 */
  addFire(pos, s = 1, light = null) { const f = { pos: pos.clone(), s, light, acc: 0, on: true, m: [flameMesh(Math.random() * 50), flameMesh(Math.random() * 50)] }; f.m.forEach((q, i) => { q.position.set(pos.x + (i ? 0.07 : -0.05) * s, pos.y - 0.06 * s, pos.z); scene.add(q); }); this.fires.push(f); return f; },
  setLight(c) { this.norm.uni.uLight.value.set(c); },
  update(dt, t) {
    this.norm.uni.uT.value = t;
    for (const f of this.fires) {
      f.m.forEach((q, i) => { q.visible = f.on; q.material.uniforms.uT.value = t * (1 + i * 0.13); const k = f.s * (i ? 0.75 : 1) * (1 + 0.06 * Math.sin(t * 9 + i * 2)); q.scale.set(1.35 * k, 1.75 * k, 1); q.position.set(f.pos.x + (i ? 0.07 : -0.05) * f.s, f.pos.y - 0.06 * f.s, f.pos.z); });
      if (!f.on) { if (f.light) f.light.intensity = 0; continue; }
      if (camera.position.distanceToSquared(f.pos) < 8100) f.acc += dt * 9 * Math.min(2, f.s + 0.3);
      while (f.acc > 1) {
        f.acc -= 1; const r = Math.random();
        if (r < 0.5) this.norm.emit({ pos: { x: f.pos.x, y: f.pos.y + 1.5 * f.s, z: f.pos.z }, count: 1, spread: 0.25 * f.s, vel: { x: 0.25, y: 1.1 + f.s * 0.3, z: 0.05 }, velSpread: 0.35, life: 3.6, size: 0.5 * f.s, sizeEnd: 2.4 * f.s, color: 0x2a2623, colorEnd: 0x5a5652, alpha: 0.22, drag: 0.15 });
        else this.add.emit({ pos: { x: f.pos.x, y: f.pos.y + 0.4 * f.s, z: f.pos.z }, count: 1, spread: 0.45 * f.s, vel: { x: 0.15, y: 1.9, z: 0 }, velSpread: 1.3, life: 1.7, size: 0.028, sizeEnd: 0.012, color: 0xffa040, colorEnd: 0xff3000, drag: 0.35, sizeJitter: 0.9 });
      }
      if (f.light) f.light.intensity = f.light.userData.base * (0.8 + 0.2 * Math.sin(t * 17 + f.pos.x) + 0.1 * Math.sin(t * 31));
    }
    for (const q of this.flashes) { if (q.t > 0) { q.t -= dt; q.l.intensity = q.I * Math.max(0, q.t / q.max); } else q.l.intensity = 0; }
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i]; tr.d += tr.speed * dt;
      if (tr.d >= tr.len) { tr.m.visible = false; this.tracerPool.push(tr.m); this.tracers.splice(i, 1); continue; }
      tr.m.position.addScaledVector(tr.dir, tr.speed * dt);
    }
    this.add.update(dt); this.norm.update(dt);
  },
};
