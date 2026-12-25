// 调试用：在自然光下查看模型。?viewer=faces|line|poses|lod
import { THREE, scene, camera, setEnv, sky, followShadow } from './core.js';
import { Soldier, FACES } from './soldier.js';
import * as P from './models.js';
import { Terrain, GrassRing, Water, farRing, mountain } from './world.js';
import { fbm, rng } from './core.js';

const PIh = Math.PI / 2;
export class Viewer {
  constructor(mode = 'line') {
    this.group = new THREE.Group(); scene.add(this.group); this.people = []; this.t = 0; this.mode = 'idle'; this.speed = 0;
    setEnv({ sky: { top: 0x3f6ea8, horizon: 0xb9c8d2, clouds: 0.45, sunColor: 0xffe2b8 }, sunDir: [0.55, 0.6, 0.6], sunLight: 0xfff0dc, sunI: 3.2, hemiI: 0.15, env: 1.2, exposure: 1.45, fog: { density: 0.002 }, hemiGround: 0x5a4a38, shadow: mode.startsWith('w') ? 45 : 8 });
    const g = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: 0x6b6350, roughness: 1 })); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; this.group.add(g);
    const add = (o, x, z = 0, m = 'idle', sp = 0, yaw = 0) => { const t0 = performance.now(); const s = new Soldier(o); s.setLod(0); s.near = 99; s.root.position.set(x, 0, z); s.root.rotation.y = yaw; this.group.add(s.root); this.people.push({ s, m, sp }); this.log = (this.log || '') + (performance.now() - t0).toFixed(0) + ' '; return s; };
    if (mode.startsWith('w')) { this.group.remove(g); this.world(mode); }
    else if (mode === 'faces') Object.keys(FACES).forEach((k, i) => add({ seed: FACES[k].seed, face: k, douli: false }, (i - 3) * 0.55));
    else if (mode === 'folk') [['enemy', {}], ['villager', { hat: 'douli' }], ['woman', { old: false }], ['woman', { old: true }], ['tibetan', {}], ['villager', { hat: 'towel', region: 'north' }]].forEach(([k, o], i) => add({ kind: k, seed: 40 + i, ...o }, (i - 2.5) * 0.8));
    else if (mode === 'poses') { ['walk', 'run', 'carry', 'crouch', 'aim', 'help', 'sit', 'down', 'wave', 'cheer', 'pull', 'throw', 'climb', 'prone', 'crawl', 'dead', 'hang', 'eat'].forEach((m, i) => add({ seed: 7, rifleMode: m === 'aim' || m === 'prone' ? 'hands' : 'back' }, (i % 6 - 2.5) * 1.5, -Math.floor(i / 6) * 2.4, m, { walk: 1.4, run: 5, carry: 1.2, crawl: 0.8, climb: 0.5 }[m] || 0, m === 'walk' || m === 'run' ? 0.9 : 0.5)); }
    else if (mode === 'lod') [0, 1, 2].forEach((l, i) => { const s = add({ seed: 7, face: 'zhou' }, (i - 1) * 0.9); s.setLod(l); s.lodT = 1e9; });
    else { add({ seed: 7, face: 'shigen', gear: { pack: 1, rice: 1, douli: 1 } }, -2.4); add({ seed: 11, face: 'zhou', gear: { pack: 1, satchel: 1 }, rifleMode: 'hands' }, -1.6); add({ seed: 53, face: 'zhao', gun: 'zb26', rifleMode: 'hands', gear: { bandolier: 1, pack: 1 } }, -0.8); add({ seed: 37, face: 'chen', scale: 0.9, gear: { bugle: 1, satchel: 1 }, rifle: false }, 0); add({ seed: 5, flag: true, rifle: false }, 0.8); add({ seed: 23, face: 'liu', basket: true, rifle: false, gear: { rice: 1 } }, 1.9, 0, 'walk', 0.001); }
    this.cam = [0, 1.3, 4.2]; this.look = [0, 1.05, 0]; this.fov = 40;
  }
  world(mode) {
    const h = (x, z) => fbm(x * 0.03, z * 0.03) * 5 - 1.6 - 3.2 * Math.exp(-((z - 14) ** 2) / 60);
    const T = new Terrain({ size: 160, seg: 260, height: h, waterY: -1.6, surf: (x, z, y, s) => y < -1.2 ? [0, 0.4, 0, 1] : s > 0.12 ? [0.1, 0.3, 1, 0] : [1, fbm(x * 0.1, z * 0.1) > 0.55 ? 1.4 : 0.1, 0, 0], layers: ['grass', 'dirt', 'rock', 'gravel'] }); this.group.add(T.mesh);
    this.group.add(farRing({ inner: 80, outer: 1500, height: (x, z, r) => mountain(x, z, 0.0022) * 330 * Math.min(1, (r - 70) / 400) - 6, surf: (x, z, y, s) => y > 150 ? [0, 0, 0.3, 1] : s > 0.22 ? [0.2, 0, 1, 0] : [1, 0.2, 0, 0, 0.7, 0.85, 0.6] }));
    const W = new Water({ w: 160, d: 40, z: 14, y: -1.6, terrain: T, flow: [0.6, 0], reflect: true }); this.group.add(W.mesh);
    const G = new GrassRing(T, { mask: (x, z, y) => [y < -1.1 ? 0 : fbm(x * 0.1, z * 0.1) > 0.55 ? 0.15 : 1, 1, 0.3] }); this.group.add(G.group); W.hide.push(G.group);
    const R = rng(4), put = (n, f) => Array.from({ length: n }, () => { const x = (R() - 0.5) * 150, z = -8 - R() * 60; return { x, z, y: h(x, z) - 0.1, s: 0.8 + R() * 0.5, ry: R() * 6 }; }).filter(f || (() => true));
    if (mode === 'wtrees') { ['spruce', 'pine', 'broad', 'bamboo', 'bush'].forEach((k, i) => { const a = put(28); a.push({ x: (i - 2) * 6, z: -2, y: h((i - 2) * 6, -2) - 0.1, s: 1, ry: 0 }); T.ground(a, 2, 0.6); this.group.add(new P.Forest(k, a).group); }); this.group.add(P.rocks([[-9, 3], [-5, 4], [4, 4], [8, 5]].map(([x, z], i) => ({ x, z, y: h(x, z), s: 0.5 + i * 0.3, ry: i })))); }
    if (mode === 'whouse') { const H = [P.house({ w: 8.5, d: 5.5, couplet: 1, gable: 'horse', seed: 3 }), P.house({ w: 7, d: 5, mud: 1, seed: 4, slogan: '打土豪分田地', sloganSide: 1 }), P.house({ w: 8, lit: 1, seed: 5 })]; H.forEach((q, i) => { q.position.set((i - 1) * 11, h((i - 1) * 11, -4), -4); this.group.add(q); }); const pr = [P.well(), P.haystack(), P.millstone(), P.handcart(), P.printPress(), P.crate(), P.sack(), P.firepit(), P.pot(), P.lantern(), P.fence()]; pr.forEach((q, i) => { const x = (i - 5) * 2.4; q.position.set(x, h(x, 3) + (i === 9 ? 1.4 : 0), 3); this.group.add(q); }); const b = P.boat(); b.position.set(0, -1.5, 13); b.rotation.y = 1.3; this.group.add(b); }
    if (mode === 'wbig') { const L = [P.gateTower({ text: '泸定桥' }), P.pavilion({ plaque: '桥亭' }), P.stoneHouse(), P.yaodong(), P.archway('吴起镇'), P.blockhouse()]; L.forEach((q, i) => { const x = (i - 2.5) * 14; q.position.set(x, h(x, -4), -4 - (i % 2) * 6); if (i === 0) q.rotation.y = PIh; this.group.add(q); }); const b = P.biplane(); b.position.set(0, 14, -2); b.rotation.set(0.1, 0.8, 0.25); this.group.add(b); }
    this.cam = [0, 1.8, 11]; this.look = [0, 1.4, 0]; this.fov = 50;
  }
  update(dt) { this.t += dt; for (const p of this.people) { p.s.lodT = 9; p.s.update(dt, p.sp, p.m); if (this.spin) p.s.root.rotation.y = this.spin; } if (this.fov !== camera.fov) { camera.fov = this.fov; camera.updateProjectionMatrix(); } camera.position.set(...this.cam); camera.lookAt(...this.look); sky.position.copy(camera.position); followShadow(new THREE.Vector3(this.look[0], 0, 0)); }
  dispose() { scene.remove(this.group); }
}
