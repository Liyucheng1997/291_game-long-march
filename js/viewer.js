// 调试用：白天光照下查看人物模型
import { THREE, scene, camera, setEnv, sky, followShadow } from './core.js';
import { Soldier, house, biplane, boat } from './models.js';

export class Viewer {
  constructor(mode = 'people') {
    this.group = new THREE.Group(); scene.add(this.group);
    setEnv({ sky: { top: 0x5a86c0, horizon: 0xd8e0e8 }, sunDir: [0.4, 0.8, 0.6], sunI: 2.2, hemiI: 1.0, fog: { near: 50, far: 200 }, grade: { vignette: 0.2 } });
    const g = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: 0x8a8a70 })); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; this.group.add(g);
    this.people = [];
    const kinds = [['red', {}], ['red', { rifleMode: 'hands' }], ['red', { flag: true }], ['enemy', {}], ['villager', {}], ['woman', {}], ['red', { basket: true }]];
    kinds.forEach(([k, o], i) => { const s = new Soldier({ kind: k, seed: 10 + i, ...o }); s.root.position.set((i - 3) * 1.1, 0, 0); this.group.add(s.root); this.people.push(s); });
    this.modes = ['idle', 'walk', 'run', 'crouch', 'prone', 'crawl', 'dead', 'sit', 'down', 'climb', 'hang', 'wave', 'cheer', 'aim', 'help', 'carry', 'eat', 'pull'];
    this.mode = 'idle'; this.t = 0; this.rot = 0.4; this.dist = 5; this.h = 1.2;
    window.addEventListener('keydown', e => { const i = this.modes.indexOf(this.mode); if (e.key === 'ArrowRight') this.mode = this.modes[(i + 1) % this.modes.length]; if (e.key === 'ArrowLeft') this.rot += 0.3; });
  }
  update(dt) {
    this.t += dt;
    for (const s of this.people) s.update(dt, this.mode === 'run' ? 5 : this.mode === 'walk' || this.mode === 'carry' ? 3 : this.mode === 'crawl' || this.mode === 'climb' ? 1 : 0, this.mode);
    camera.position.set(Math.sin(this.rot) * this.dist, this.h + 0.5, Math.cos(this.rot) * this.dist); camera.lookAt(0, this.h, 0);
    sky.position.copy(camera.position); followShadow(new THREE.Vector3());
  }
  dispose() { scene.remove(this.group); }
}
