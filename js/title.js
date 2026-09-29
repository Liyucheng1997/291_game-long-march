// 标题画面：黄昏山脊上行进的队伍
import { THREE, scene, camera, setEnv, sky, followShadow, fbm, ridged, rng, disposeTree } from './core.js';
import { Soldier, VEG, vegMat, instanced } from './models.js';
import { Terrain, farRing } from './world.js';
import { FX } from './fx.js';

export class TitleScene {
  constructor() {
    this.group = new THREE.Group(); scene.add(this.group);
    setEnv({
      sky: { top: 0x2b3a5c, horizon: 0xf0a060, bottom: 0x6a4a3a, sunColor: 0xffc070, sunSize: 1.4, clouds: 0.45, cloudColor: 0xf0a878 },
      sunDir: [-0.9, 0.12, -0.35], sunLight: 0xffb070, sunI: 2.2, hemiSky: 0x8090b0, hemiGround: 0x3a2a20, hemiI: 0.55,
      fog: { color: 0xd89070, near: 40, far: 420 }, exposure: 1.0,
      grade: { sat: 1.05, contrast: 1.08, vignette: 0.55, tint: 0xfff0e0 }, bloom: { strength: 0.5, threshold: 0.75, radius: 0.7 },
    });
    const ridgeZ = x => Math.sin(x * 0.02) * 6;
    const h = (x, z) => {
      const dz = z - ridgeZ(x);
      const ridge = 22 * Math.exp(-(dz * dz) / 900) + fbm(x * 0.02, z * 0.02) * 10 - 6 + ridged(x * 0.01 + 3, z * 0.01) * 18 * Math.min(1, Math.abs(dz) / 60);
      const path = Math.exp(-(dz * dz) / 4) * 0.8;
      return ridge - path * 0.5;
    };
    this.h = h;
    const t = new Terrain({ size: 420, seg: 140, height: h, color: (x, z, y, s) => s > 0.35 ? 0x5a5040 : y > 18 ? 0x6a6a3a : 0x4a5a30 });
    this.group.add(t.mesh); this.terrain = t;
    this.group.add(farRing({ inner: 200, outer: 1200, height: (x, z, r) => ridged(x * 0.004, z * 0.004) * 140 * Math.min(1, (r - 200) / 300) - 20, color: (x, z, y) => y > 90 ? 0x8a7a8a : 0x4a4a5a }));
    // 树
    const R = rng(5), pines = [], leaves = [];
    for (let i = 0; i < 260; i++) {
      const x = (R() - 0.5) * 400, z = (R() - 0.5) * 400, dz = Math.abs(z - ridgeZ(x));
      if (dz < 5) continue;
      const it = { x, y: h(x, z) - 0.2, z, s: 0.8 + R() * 0.7, ry: R() * 6 };
      (R() < 0.6 ? pines : leaves).push(it);
    }
    this.group.add(instanced(VEG.pine(3), vegMat(), pines));
    this.group.add(instanced(VEG.broadleaf(4, 0x4a5a2a), vegMat(), leaves));
    // 队伍
    this.men = [];
    for (let i = 0; i < 26; i++) {
      const s = new Soldier({ kind: 'red', seed: 100 + i, flag: i === 2, douli: i % 3 !== 0, basket: i === 14 || i === 19 });
      this.group.add(s.root);
      this.men.push({ s, x: 30 - i * 2.4 + (R() - 0.5) * 0.6, off: (R() - 0.5) * 0.8, sp: 1.25 + R() * 0.1 });
    }
    this.time = 0;
  }
  update(dt) {
    this.time += dt;
    for (const m of this.men) {
      m.x += m.sp * dt * 1.0; if (m.x > 60) m.x -= 64;
      const z = Math.sin(m.x * 0.02) * 6 + m.off, y = this.terrain.heightAt(m.x, z);
      m.s.root.position.set(m.x, y, z);
      const z2 = Math.sin((m.x + 1) * 0.02) * 6;
      m.s.root.rotation.y = Math.atan2(1, z2 - z + m.off);
      m.s.update(dt, m.sp, 'walk');
    }
    const a = this.time * 0.02;
    camera.position.set(8 + Math.sin(a) * 6, this.h(8, 16) + 1.2, 16 + Math.cos(a) * 2);
    camera.lookAt(-2, this.h(0, 0) + 3.5, -1);
    sky.position.copy(camera.position);
    followShadow(new THREE.Vector3(0, this.h(0, 0), 0));
    FX.update(dt, this.time);
  }
  dispose() { scene.remove(this.group); disposeTree(this.group); }
}
