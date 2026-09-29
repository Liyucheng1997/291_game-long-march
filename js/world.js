// 世界：低多边形地形、水面、草、天气
import { THREE, rng, clamp } from './core.js';
import { M, TEX, texInit } from './models.js';

/** 低多边形地形：平面着色 + 每面顶点色；heightAt 与网格三角形完全一致 */
export class Terrain {
  constructor({ size = 400, sizeZ, seg = 160, segZ, cx = 0, cz = 0, height, color, jitter = 0.06, seed = 3 }) {
    const sx = size, sz = sizeZ ?? size, nx = seg, nz = segZ ?? Math.round(seg * sz / sx);
    this.x0 = cx - sx / 2; this.z0 = cz - sz / 2; this.dx = sx / nx; this.dz = sz / nz; this.nx = nx; this.nz = nz;
    const H = this.H = new Float32Array((nx + 1) * (nz + 1));
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) H[j * (nx + 1) + i] = height(this.x0 + i * this.dx, this.z0 + j * this.dz);
    const R = rng(seed);
    const pos = new Float32Array(nx * nz * 18), col = new Float32Array(nx * nz * 18);
    const c = new THREE.Color();
    let k = 0;
    const put = (x, y, z, cc) => { pos[k] = x; pos[k + 1] = y; pos[k + 2] = z; col[k] = cc.r; col[k + 1] = cc.g; col[k + 2] = cc.b; k += 3; };
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x0 = this.x0 + i * this.dx, x1 = x0 + this.dx, z0 = this.z0 + j * this.dz, z1 = z0 + this.dz;
      const h00 = H[j * (nx + 1) + i], h10 = H[j * (nx + 1) + i + 1], h01 = H[(j + 1) * (nx + 1) + i], h11 = H[(j + 1) * (nx + 1) + i + 1];
      for (let t = 0; t < 2; t++) {
        let a, b, d;
        if (t === 0) { a = [x0, h00, z0]; b = [x0, h01, z1]; d = [x1, h10, z0]; }
        else { a = [x1, h10, z0]; b = [x0, h01, z1]; d = [x1, h11, z1]; }
        // 法线求坡度
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
        const nxv = uy * vz - uz * vy, nyv = uz * vx - ux * vz, nzv = ux * vy - uy * vx;
        const slope = 1 - nyv / Math.hypot(nxv, nyv, nzv);
        const mx = (a[0] + b[0] + d[0]) / 3, my = (a[1] + b[1] + d[1]) / 3, mz = (a[2] + b[2] + d[2]) / 3;
        c.set(color(mx, mz, my, slope));
        const jj = 1 + (R() - 0.5) * jitter; c.r *= jj; c.g *= jj; c.b *= jj;
        put(a[0], a[1], a[2], c); put(b[0], b[1], b[2], c); put(d[0], d[1], d[2], c);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    this.mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 }));
    this.mesh.receiveShadow = true; this.mesh.castShadow = false;
  }
  heightAt(x, z) {
    let fx = (x - this.x0) / this.dx, fz = (z - this.z0) / this.dz;
    fx = clamp(fx, 0, this.nx - 0.0001); fz = clamp(fz, 0, this.nz - 0.0001);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, W = this.nx + 1, H = this.H;
    const h00 = H[j * W + i], h10 = H[j * W + i + 1], h01 = H[(j + 1) * W + i], h11 = H[(j + 1) * W + i + 1];
    if (u + v <= 1) return h00 + (h10 - h00) * u + (h01 - h00) * v;
    return h11 + (h01 - h11) * (1 - u) + (h10 - h11) * (1 - v);
  }
  normalAt(x, z, e = 0.5) {
    const hx = this.heightAt(x + e, z) - this.heightAt(x - e, z), hz = this.heightAt(x, z + e) - this.heightAt(x, z - e);
    return new THREE.Vector3(-hx, 2 * e, -hz).normalize();
  }
}

/** 远景山（无碰撞） */
export function farRing({ inner = 300, outer = 1400, seg = 90, height, color, cx = 0, cz = 0 }) {
  const t = new Terrain({ size: outer * 2, seg, cx, cz, height: (x, z) => { const r = Math.hypot(x - cx, z - cz); if (r < inner * 0.9) return -40; return height(x, z, r); }, color, jitter: 0.08 });
  t.mesh.receiveShadow = false;
  return t.mesh;
}

/** 低多边形水面：顶点波浪 + 屏幕导数法线 + 菲涅尔 + 顺流泡沫 */
export class Water {
  constructor({ w = 200, d = 200, x = 0, z = 0, y = 0, seg = 60, deep = 0x1d3a44, shallow = 0x3f6a6a, sky = 0x9ab0c0, foam = 0xe8f0f0, foamAmt = 0.3, flow = [0, 0], amp = 0.12, opacity = 0.88, sunDir = [0.5, 0.8, 0.3], sunColor = 0xffeecc, freq = 1 }) {
    this.uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uTime: { value: 0 }, uAmp: { value: amp }, uFreq: { value: freq }, uFlow: { value: new THREE.Vector2(...flow) },
      uDeep: { value: new THREE.Color(deep) }, uShallow: { value: new THREE.Color(shallow) }, uSky: { value: new THREE.Color(sky) },
      uFoam: { value: new THREE.Color(foam) }, uFoamAmt: { value: foamAmt }, uOpacity: { value: opacity },
      uSunDir: { value: new THREE.Vector3(...sunDir).normalize() }, uSunColor: { value: new THREE.Color(sunColor) },
    }]);
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: opacity < 1, fog: true, depthWrite: true,
      vertexShader: `
        uniform float uTime,uAmp,uFreq; varying vec3 vW;
        #include <fog_pars_vertex>
        void main(){
          vec4 wp=modelMatrix*vec4(position,1.0);
          float f=uFreq;
          float w=sin(wp.x*0.35*f+uTime*1.3)*0.5+sin(wp.z*0.42*f-uTime*1.1+wp.x*0.2)*0.5+sin((wp.x+wp.z)*0.9*f+uTime*2.1)*0.25;
          wp.y+=w*uAmp; vW=wp.xyz;
          vec4 mvPosition=viewMatrix*wp; gl_Position=projectionMatrix*mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `
        uniform vec3 uDeep,uShallow,uSky,uFoam,uSunDir,uSunColor; uniform float uTime,uOpacity,uFoamAmt; uniform vec2 uFlow; varying vec3 vW;
        #include <fog_pars_fragment>
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){
          vec3 N=normalize(cross(dFdx(vW),dFdy(vW))); if(N.y<0.0) N=-N;
          vec3 V=normalize(cameraPosition-vW);
          float fr=pow(1.0-max(dot(N,V),0.0),2.5);
          vec3 c=mix(uDeep,uShallow,clamp(N.y*N.y*0.6+0.2,0.,1.));
          c=mix(c,uSky,fr*0.7);
          vec3 R=reflect(-V,N); float sp=pow(max(dot(R,normalize(uSunDir)),0.0),80.0);
          c+=uSunColor*sp*2.0;
          vec2 fl=uFlow; float L=length(fl);
          vec2 dir= L>0.001 ? fl/L : vec2(1.,0.);
          vec2 q=vec2(dot(vW.xz,dir),dot(vW.xz,vec2(-dir.y,dir.x)));
          q.x-=uTime*L;
          float f=smoothstep(0.62,0.85,n(q*vec2(0.25,1.4)))*0.7+smoothstep(0.7,0.9,n(q*vec2(0.6,2.5)+7.0))*0.5;
          c=mix(c,uFoam,clamp(f*uFoamAmt,0.,1.));
          gl_FragColor=vec4(c,uOpacity);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    });
    const g = new THREE.PlaneGeometry(w, d, seg, Math.max(2, Math.round(seg * d / w)));
    g.rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.position.set(x, y, z);
    this.mesh.receiveShadow = false; this.y = y;
  }
  update(t) { this.uniforms.uTime.value = t; }
}

/** 摇曳的草地（实例化草片 + 顶点风） */
export function grassField(items, { color = 0x7a8a40, tip = 0xb8b060, height = 0.7, width = 0.05, blades = 9 } = {}) {
  const parts = [], R = rng(7);
  const pos = [], col = [];
  const cb = new THREE.Color(color).multiplyScalar(0.8), ct = new THREE.Color(tip);
  for (let i = 0; i < blades; i++) {
    const a = R() * Math.PI * 2, r = R() * 0.25, h = height * (0.6 + R() * 0.6), bend = (R() - 0.5) * 0.3;
    const bx = Math.cos(a) * r, bz = Math.sin(a) * r, ox = Math.cos(a + 1.57) * width, oz = Math.sin(a + 1.57) * width;
    const tx = bx + Math.cos(a) * bend, tz = bz + Math.sin(a) * bend;
    pos.push(bx - ox, 0, bz - oz, bx + ox, 0, bz + oz, tx, h, tz);
    col.push(cb.r, cb.g, cb.b, cb.r, cb.g, cb.b, ct.r, ct.g, ct.b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const nrm = new Float32Array(pos.length); for (let i = 0; i < nrm.length; i += 3) { nrm[i + 1] = 1; }
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const uni = { uTime: { value: 0 }, uWind: { value: 1 } };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uni.uTime; sh.uniforms.uWind = uni.uWind;
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace(/gl_FrontFacing \? 1\.0 : - ?1\.0/, '1.0'));
    sh.vertexShader = 'uniform float uTime; uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 ip = vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]);
      float sw = sin(uTime*1.8 + ip.x*0.35 + ip.z*0.22) * 0.5 + sin(uTime*3.1 + ip.x*1.1) * 0.2;
      transformed.x += sw * position.y * 0.35 * uWind; transformed.z += sw * position.y * 0.15 * uWind;`);
  };
  const im = new THREE.InstancedMesh(g, mat, items.length);
  const o = new THREE.Object3D(), c = new THREE.Color();
  items.forEach((it, i) => { o.position.set(it.x, it.y, it.z); o.rotation.set(0, it.ry ?? 0, 0); o.scale.setScalar(it.s ?? 1); o.updateMatrix(); im.setMatrixAt(i, o.matrix); if (it.tint !== undefined) { c.set(it.tint); im.setColorAt(i, c); } });
  im.receiveShadow = true; im.castShadow = false;
  im.userData.uni = uni;
  return im;
}

/** 围绕相机的降水粒子（雨/雪） */
export class Weather {
  constructor({ count = 3000, type = 'snow', area = 40, height = 25, color = 0xffffff, size = 0.12, speed = 2, wind = [0, 0], opacity = 0.9 }) {
    texInit(); this.type = type; this.area = area; this.height = height; this.speed = speed; this.wind = wind;
    const pos = new Float32Array(count * 3), seed = new Float32Array(count);
    for (let i = 0; i < count; i++) { pos[i * 3] = (Math.random() - 0.5) * area * 2; pos[i * 3 + 1] = Math.random() * height; pos[i * 3 + 2] = (Math.random() - 0.5) * area * 2; seed[i] = Math.random(); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    this.uni = { uColor: { value: new THREE.Color(color) }, uSize: { value: size }, uOpacity: { value: opacity }, uStreak: { value: type === 'rain' ? 1 : 0 }, map: { value: TEX.soft } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uni, transparent: true, depthWrite: false, fog: false,
      vertexShader: `attribute float seed; uniform float uSize; varying float vA; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*mv; gl_PointSize=uSize*(0.6+seed*0.8)*600.0/-mv.z; vA=clamp(1.0-(-mv.z)/60.0,0.0,1.0); }`,
      fragmentShader: `uniform vec3 uColor; uniform float uOpacity,uStreak; uniform sampler2D map; varying float vA; void main(){ vec2 uv=gl_PointCoord; if(uStreak>0.5){ if(abs(uv.x-0.5)>0.08) discard; } float a=texture2D(map,uv).a; gl_FragColor=vec4(uColor,a*uOpacity*vA); }`,
    });
    this.points = new THREE.Points(g, mat); this.points.frustumCulled = false;
  }
  update(dt, center, t) {
    const p = this.points.geometry.attributes.position, s = this.points.geometry.attributes.seed, A = this.area, Hh = this.height;
    const a = p.array;
    for (let i = 0; i < p.count; i++) {
      const sd = s.array[i];
      a[i * 3 + 1] -= this.speed * (0.7 + sd * 0.6) * dt;
      a[i * 3] += (this.wind[0] + (this.type === 'snow' ? Math.sin(t * 1.3 + sd * 20) * 0.6 : 0)) * dt;
      a[i * 3 + 2] += (this.wind[1] + (this.type === 'snow' ? Math.cos(t * 1.1 + sd * 30) * 0.6 : 0)) * dt;
      let x = a[i * 3] - center.x, z = a[i * 3 + 2] - center.z, y = a[i * 3 + 1] - center.y;
      if (y < -5) y += Hh; if (y > Hh - 5) y -= Hh;
      if (x < -A) x += 2 * A; if (x > A) x -= 2 * A; if (z < -A) z += 2 * A; if (z > A) z -= 2 * A;
      a[i * 3] = x + center.x; a[i * 3 + 1] = y + center.y; a[i * 3 + 2] = z + center.z;
    }
    p.needsUpdate = true;
  }
}
