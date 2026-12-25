// 标题画面：破晓的山脊上，一支望不到头的队伍
import { THREE, scene, camera, setEnv, sky, followShadow, fbm, rng, disposeTree } from './core.js';
import { Soldier, Forest, rocks, scatter, tuftGeo } from './models.js';
import { Terrain, farRing, mountain, GrassRing, mistBank, Motes, WIND } from './world.js';
import { FX } from './fx.js';

export class TitleScene {
  constructor() {
    this.group = new THREE.Group(); scene.add(this.group);
    setEnv({
      sky: { top: 0x24406e, horizon: 0xf0a468, bottom: 0x7a5444, sunColor: 0xffb468, sunSize: 1.5, glow: 1.0, clouds: 0.5, cloudColor: 0xffb888, cloudDark: 0x5c5470 },
      sunDir: [0.42, 0.105, -0.9], sunLight: 0xffa860, sunI: 5.2, hemiSky: 0x7088b8, hemiGround: 0x3a2c24, hemiI: 0.2, env: 0.95,
      fog: { color: 0xc08a72, density: 0.0021, falloff: 0.016, base: 6, sun: 1.1, sunColor: 0xff9a50 }, exposure: 1.02, rays: 1.0, smoke: 0xd0a890,
      grade: { sat: 1.1, contrast: 1.14, vignette: 0.42, tint: 0xfff6ec, shadow: 0x04060c }, bloom: { strength: 0.34, threshold: 1.1, radius: 0.8 }, shadow: 30,
    });
    WIND.uWind.value.set(1, 0.3, 1.3);
    const ridgeZ = this.rz = x => Math.sin(x * 0.03) * 5 + Math.sin(x * 0.011 + 1) * 6;
    const h = this.h = (x, z) => { const dz = z - ridgeZ(x), a = Math.abs(dz); let y = 24 + Math.sin(x * 0.035 + 0.6) * 1.8 + (fbm(x * 0.05, 3, 3) - 0.5) * 3; y -= Math.max(0, a - 1.4) * 0.42 + Math.pow(Math.max(0, a - 8), 1.35) * 0.14; y += (fbm(x * 0.09, z * 0.09) - 0.5) * 2.6 * Math.min(1, a / 5) + (mountain(x, z, 0.02, 5) - 0.35) * 14 * Math.min(1, Math.max(0, a - 10) / 40); return y + (fbm(x * 0.7, z * 0.7, 2) - 0.5) * 0.12; };
    const t = this.terrain = new Terrain({ size: 300, seg: 380, height: h, layers: ['dry', 'dirt', 'rock', 'snow'], surf: (x, z, y, s) => { const d = Math.abs(z - ridgeZ(x)), n = fbm(x * 0.12, z * 0.12); return [d < 1.1 ? 0.15 : 1, d < 1.3 ? 1.3 : n > 0.6 ? 0.7 : 0.1, s > 0.16 ? 1.8 : n > 0.66 ? 0.8 : 0, 0]; } }); this.group.add(t.mesh);
    this.group.add(farRing({ inner: 140, outer: 3200, segA: 320, segR: 90, height: (x, z, r) => mountain(x, z, 0.00115, 7) * 950 * Math.min(1, (r - 130) / 1500) + mountain(x + 900, z, 0.004, 5) * 120 * Math.min(1, (r - 130) / 300) - 130, surf: (x, z, y, s) => { const sn = Math.min(1, Math.max(0, (y - 150 - fbm(x * 0.004, z * 0.004) * 140) / 90)); return [Math.max(0, 1 - sn - s), 0.1, s > 0.3 ? 1 - sn * 0.6 : 0.15, sn * 2]; }, forest: 0.7, scale: 1.4, bump: 1.2 }));
    const R = rng(5), pines = [], rk = [], tu = [];
    for (let i = 0; i < 420; i++) { const x = (R() - 0.5) * 280, z = (R() - 0.5) * 280, d = Math.abs(z - ridgeZ(x)), y = h(x, z); if (d < 9) continue; if (R() < 0.7) pines.push({ x, y: y - 0.2, z, s: 0.7 + R() * 0.7, ry: R() * 6 }); else rk.push({ x, y: y - 0.2, z, s: 0.6 + R() * 1.8, ry: R() * 6 }); }
    for (let i = 0; i < 60; i++) { const x = -20 + R() * 50, s = R() < 0.5 ? -1 : 1, z = ridgeZ(x) + s * (1.9 + R() * 5); rk.push({ x, y: h(x, z) - 0.05, z, s: 0.10 + R() * 0.42, ry: R() * 6 }); } for (let i = 0; i < 260; i++) { const x = -30 + R() * 70, s = R() < 0.5 ? -1 : 1, z = ridgeZ(x) + s * (1.7 + R() * 9); tu.push({ x, y: h(x, z) - 0.04, z, s: 0.6 + R() * 0.7, ry: R() * 6 }); }
    this.group.add(new Forest('spruce', pines, { near: 22 }).group); this.group.add(rocks(rk)); this.group.add(scatter(tuftGeo('dry', 2), tu, { shadow: true }));
    this.group.add(new GrassRing(t, { mask: (x, z, y) => { const d = Math.abs(z - ridgeZ(x)); return [d < 1.1 ? 0 : 0.5 + fbm(x * 0.12, z * 0.12) * 0.6, 0.9, 0.9]; }, height: 0.34 }).group);
    const mist = []; for (let i = 0; i < 60; i++) { const a = -2.6 + R() * 2.2, r = 90 + R() * 420; mist.push({ x: Math.cos(a) * r, y: -20 + R() * 34, z: Math.sin(a) * r, s: 1 + R() * 2.4 }); } this.group.add(mistBank(mist, { color: 0xe8b090, opacity: 0.30, size: 46 }));
    this.motes = new Motes({ count: 700, area: 16, color: 0xffd8a0, size: 0.010, opacity: 0.8, drift: [1.4, 0.1, 0.3] }); this.group.add(this.motes.points);
    // 队伍
    this.men = []; const cast = [{ flag: true, rifle: false, face: 'zhao', seed: 53, gear: { bandolier: 1, pack: 1 } }, { face: 'zhou', seed: 11, gear: { pack: 1, satchel: 1 } }, { face: 'shigen', seed: 7, uniform: 0x5b696d, gear: { pack: 1, rice: 1, douli: 1 } }, { face: 'chen', seed: 37, scale: 0.9, rifle: false, gear: { bugle: 1, satchel: 1 } }, { face: 'huang', seed: 41 }, { face: 'liu', seed: 23, basket: true, rifle: false, gear: { rice: 1 } }];
    for (let i = 0; i < 30; i++) { const fl = i === 10 || i === 19, bk = i === 14 || i === 22, s = new Soldier({ kind: 'red', seed: 100 + i, basket: bk, flag: fl, rifle: !(bk || fl), near: i < 8 ? 2 : 1, ...(cast[i] || {}) }); if (i < 7) s.prewarm(); this.group.add(s.root); this.men.push({ s, x: 2.6 - i * 1.75 + (R() - 0.5) * 0.4, off: (R() - 0.5) * 0.7, sp: 0.92 }); }
    this.time = 0; this.L = 7.2 + 30 * 1.75;
  }
  update(dt) {
    this.time += dt; camera.fov = 36; camera.updateProjectionMatrix();
    for (const m of this.men) { m.x += m.sp * dt; if (m.x > 26) { m.x -= this.L + 19; } const z = this.rz(m.x) + m.off, y = this.terrain.heightAt(m.x, z), z2 = this.rz(m.x + 1) + m.off; m.s.root.position.set(m.x, y, z); m.s.root.rotation.y = Math.atan2(1, z2 - z); m.s.update(dt, m.sp, 'walk'); }
    const a = this.time * 0.05, cx = -2.2 + Math.sin(a) * 1.8, cz = this.rz(cx) + 8.2 + Math.cos(a * 0.7) * 0.6; camera.position.set(cx, this.terrain.heightAt(cx, cz) + 1.25, cz); const tz = this.rz(1.2); camera.lookAt(0.2 + Math.sin(a) * 0.8, this.h(1.2, tz) + 2.35, tz);
    sky.position.copy(camera.position); followShadow(new THREE.Vector3(2, this.h(2, 0), this.rz(2))); this.motes.update(dt); FX.update(dt, this.time);
    if (Math.random() < dt * 5) { const m = this.men[Math.floor(Math.random() * 12)]; FX.dust(m.s.root.position, 0.5, 0x8a7258); }
  }
  dispose() { scene.remove(this.group); disposeTree(this.group); camera.fov = 50; camera.updateProjectionMatrix(); WIND.uWind.value.set(1, 0.4, 0.8); }
}
