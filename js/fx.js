// 特效：粒子（火、烟、爆炸、水花）、曳光弹、闪光灯
import { THREE, scene } from './core.js';
import { TEX, texInit } from './models.js';

class Particles {
  constructor(cap, additive) {
    this.cap = cap; this.n = 0;
    this.pos = new Float32Array(cap * 3); this.vel = new Float32Array(cap * 3);
    this.col = new Float32Array(cap * 3); this.c0 = new Float32Array(cap * 3); this.c1 = new Float32Array(cap * 3);
    this.size = new Float32Array(cap); this.s0 = new Float32Array(cap); this.s1 = new Float32Array(cap);
    this.alpha = new Float32Array(cap); this.a0 = new Float32Array(cap);
    this.life = new Float32Array(cap); this.max = new Float32Array(cap); this.grav = new Float32Array(cap); this.drag = new Float32Array(cap);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: TEX.soft }, fogColor: { value: new THREE.Color() }, fogNear: { value: 1 }, fogFar: { value: 1000 } },
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, vertexColors: true,
      vertexShader: `attribute float size; attribute float alpha; varying vec3 vC; varying float vA;
        void main(){ vC=color; vA=alpha; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*mv; gl_PointSize=size*700.0/max(-mv.z,0.1); }`,
      fragmentShader: `uniform sampler2D map; varying vec3 vC; varying float vA; void main(){ float a=texture2D(map,gl_PointCoord).a*vA; if(a<0.004) discard; gl_FragColor=vec4(vC,a); }`,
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
      this.a0[i] = o.alpha ?? 1;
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
          for (const arr of [this.s0, this.s1, this.a0, this.life, this.max, this.grav, this.drag]) arr[i] = arr[l];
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
    for (const k of ['position', 'color', 'size', 'alpha']) g.attributes[k].needsUpdate = true;
  }
  clear() { this.n = 0; }
}

export const FX = {
  init() {
    if (this.add) return;
    texInit();
    this.add = new Particles(3000, true);
    this.norm = new Particles(2500, false);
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
    this.add.clear(); this.norm.clear(); this.fires = [];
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
      this.norm.emit({ pos, count: 30 * s, spread: 1 * s, vel: { x: 0, y: 7 * s, z: 0 }, velSpread: 10 * s, vsY: 0.6, life: 1.3, size: 0.35 * s, sizeEnd: 0.2, color: 0x5a4a38, gravity: 14, alpha: 1 });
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
  addFire(pos, s = 1, light = null) { const f = { pos: pos.clone(), s, light, acc: 0, on: true }; this.fires.push(f); return f; },
  update(dt, t) {
    for (const f of this.fires) {
      if (!f.on) { if (f.light) f.light.intensity = 0; continue; }
      f.acc += dt * 30 * f.s;
      while (f.acc > 1) {
        f.acc -= 1;
        this.add.emit({ pos: f.pos, count: 1, spread: 0.35 * f.s, vel: { x: 0, y: 1.6 * f.s, z: 0 }, velSpread: 0.4, life: 0.7, size: 0.9 * f.s, sizeEnd: 0.15, color: 0xffc050, colorEnd: 0xd02000, drag: 0.5 });
        if (Math.random() < 0.25) this.norm.emit({ pos: { x: f.pos.x, y: f.pos.y + 1.2 * f.s, z: f.pos.z }, count: 1, spread: 0.3, vel: { x: 0.2, y: 1.2, z: 0 }, velSpread: 0.3, life: 3, size: 0.6 * f.s, sizeEnd: 2 * f.s, color: 0x333030, colorEnd: 0x777270, alpha: 0.25, drag: 0.2 });
        if (Math.random() < 0.08) this.add.emit({ pos: f.pos, count: 1, spread: 0.2, vel: { x: 0, y: 2.5, z: 0 }, velSpread: 1.2, life: 1.4, size: 0.06, color: 0xffb040, colorEnd: 0xff3000, drag: 0.3 });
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
