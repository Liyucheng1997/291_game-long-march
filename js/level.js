// 关卡基类：地面查询、碰撞、交互、检查点、HUD、死亡与完成
import { THREE, scene, input, followShadow, sky, camera, grade, disposeTree, lockPointer } from './core.js';
import { CameraRig, Player, Squad } from './actors.js';
import { UI, wait } from './ui.js';
import { FX } from './fx.js';
import { Audio, Music } from './audio.js';
import { S } from './state.js';
import { Soldier } from './models.js';
import { WIND } from './world.js';

export class Level {
  constructor(game, meta) {
    this.game = game; this.meta = meta;
    this.group = new THREE.Group(); scene.add(this.group);
    this.solids = []; this.interact = []; this.updaters = []; this.t = 0; this.waterY = -999;
    this.rig = new CameraRig(this);
    this.done = false; this.failed = false; this.paused = false;
    this.objPos = null; this.objLabel = '';
    this.hurtFx = 0; this.cold = 0; this.stats = { rescued: 0, shared: 0 };
    this.holdT = 0; this.holdTarget = null;
    this.timers = []; this.npcs = []; this.zones = [];
  }
  /* ---- 覆盖点 ---- */
  build() { }
  tick(dt) { }
  ground(x, z) { return { y: this.terrain ? this.terrain.heightAt(x, z) : 0, type: 'ground' }; }
  camGround(x, z) { return this.ground(x, z).y; }
  meters() { const p = this.player; return [{ id: 'hp', label: '生命', value: p.hp, color: '#c23a2a', warn: p.hp < 30 }, { id: 'st', label: '体力', value: p.stamina, color: '#d8a94a' }]; }

  /* ---- 工具 ---- */
  add(o) { this.group.add(o); return o; }
  solidCircle(x, z, r) { this.solids.push({ c: 1, x, z, r }); }
  solidBox(x1, z1, x2, z2, y1 = -1e9, y2 = 1e9) { this.solids.push({ c: 0, x1: Math.min(x1, x2), z1: Math.min(z1, z2), x2: Math.max(x1, x2), z2: Math.max(z1, z2), y1, y2 }); }
  blocked(x, z, y) { return this.bounds && (x < this.bounds[0] || x > this.bounds[2] || z < this.bounds[1] || z > this.bounds[3]); }
  pushOut(p, r) {
    for (const s of this.solids) {
      if (s.c) {
        const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz), m = s.r + r;
        if (d < m && d > 1e-4) { p.x = s.x + dx / d * m; p.z = s.z + dz / d * m; }
      } else if (p.y > s.y1 - 1.5 && p.y < s.y2) {
        if (p.x > s.x1 - r && p.x < s.x2 + r && p.z > s.z1 - r && p.z < s.z2 + r) {
          const l = p.x - (s.x1 - r), rr = (s.x2 + r) - p.x, t = p.z - (s.z1 - r), b = (s.z2 + r) - p.z, m = Math.min(l, rr, t, b);
          if (m === l) p.x = s.x1 - r; else if (m === rr) p.x = s.x2 + r; else if (m === t) p.z = s.z1 - r; else p.z = s.z2 + r;
        }
      }
    }
  }
  /** 开场前把近景要用的高精度模型先生成好，避免走近时卡顿 */
  prewarm(ms = 3500) {
    const t0 = performance.now(), L = []; if (this.player?.s) L.push(this.player.s); if (this.squad) for (const f of this.squad.list) L.push(f.s); for (const s of this.extras || []) L.push(s); for (const n of this.npcs) L.push(n.s);
    for (const s of L) { if (performance.now() - t0 > ms) break; s.prewarm(); }
  }
  after(sec, fn) { this.timers.push({ t: sec, fn }); }
  /** 路人 NPC：o.path 为折线 [[x,z],...] 时沿路行走 */
  npc(o) {
    const s = new Soldier(o.flag ? { rifle: false, ...o } : o); this.add(s.root);
    const n = { s, pos: new THREE.Vector3(o.x ?? 0, 0, o.z ?? 0), yaw: o.yaw ?? 0, mode: o.mode ?? 'idle', speed: o.speed ?? 1.3, d: o.d ?? 0, loop: o.loop ?? true, path: null, lens: null, active: true, offset: o.offset ?? 0 };
    if (o.path) this.setPath(n, o.path);
    else n.pos.y = this.ground(n.pos.x, n.pos.z).y;
    s.root.position.copy(n.pos); s.root.rotation.y = n.yaw;
    this.npcs.push(n); return n;
  }
  setPath(n, path) {
    n.path = path.map(p => new THREE.Vector3(p[0], 0, p[1])); n.lens = [0];
    for (let i = 1; i < n.path.length; i++) n.lens.push(n.lens[i - 1] + n.path[i].distanceTo(n.path[i - 1]));
    n.total = n.lens[n.lens.length - 1];
  }
  updateNPCs(dt) {
    for (const n of this.npcs) {
      if (!n.active) continue;
      if (n.path && n.speed > 0) {
        n.d += n.speed * dt;
        if (n.d > n.total) { if (n.loop) n.d -= n.total; else { n.d = n.total; n.done = true; } }
        let i = 1; while (i < n.lens.length - 1 && n.lens[i] < n.d) i++;
        const a = n.path[i - 1], b = n.path[i], u = (n.d - n.lens[i - 1]) / Math.max(0.001, n.lens[i] - n.lens[i - 1]);
        const x = a.x + (b.x - a.x) * u, z = a.z + (b.z - a.z) * u;
        const side = n.offset, nx = -(b.z - a.z), nz = (b.x - a.x), nl = Math.hypot(nx, nz) || 1;
        n.pos.set(x + nx / nl * side, 0, z + nz / nl * side);
        n.pos.y = this.ground(n.pos.x, n.pos.z).y;
        n.yaw = Math.atan2(b.x - a.x, b.z - a.z);
        n.s.update(dt, n.done ? 0 : n.speed, n.done ? 'idle' : (n.walkMode || 'walk'));
      } else n.s.update(dt, 0, n.mode);
      n.s.root.position.copy(n.pos); n.s.root.rotation.y = n.yaw;
    }
  }
  zone(pos, r, fn, once = true) { this.zones.push({ pos, r, fn, once, hit: false }); }
  updateZones() {
    const p = this.player; if (!p) return;
    for (const z of this.zones) {
      if (z.hit && z.once) continue;
      const inside = Math.hypot(p.pos.x - z.pos.x, p.pos.z - z.pos.z) < z.r;
      if (inside && !z.hit) { z.hit = true; z.fn(); } else if (!inside && !z.once) z.hit = false;
    }
  }
  objective(text, pos = null, label = '', sub = '') { UI.objective(text, sub); this.objPos = pos; this.objLabel = label; }
  interactable(o) { const it = { r: 2, hold: 0, enabled: () => true, ...o }; this.interact.push(it); return it; }
  removeInteract(it) { const i = this.interact.indexOf(it); if (i >= 0) this.interact.splice(i, 1); }

  spawnPlayer(x, z, yaw = 0, model) {
    this.player = new Player(this, { model });
    this.player.place(x, z, yaw);
    this.rig.snap(this.player.pos, yaw);
    return this.player;
  }
  spawnSquad() {
    const members = S.alive();
    this.squad = new Squad(this, members);
    this.squad.place(this.player.pos, this.player.yaw);
    return this.squad;
  }
  checkpoint(silent = false) {
    const p = this.player;
    this.cp = { x: p.pos.x, z: p.pos.z, yaw: p.yaw, hp: Math.max(p.hp, 60), squad: this.squad?.snapshot(), extra: this.saveExtra?.() };
    if (!silent) UI.toast('— 已记录进度 —');
  }
  restoreCheckpoint() {
    const c = this.cp, p = this.player;
    p.place(c.x, c.z, c.yaw); p.hp = c.hp; p.stamina = p.maxStamina; p.carry = null; p.forceMode = null; p.frozen = false;
    if (this.squad && c.squad) { this.squad.restore(c.squad); this.squad.place(p.pos, p.yaw); }
    this.loadExtra?.(c.extra);
    this.rig.snap(p.pos, c.yaw);
  }
  async fail(reason = '') {
    if (this.failed || this.done) return;
    this.failed = true; S.run.stats.deaths++;
    input.enabled = false;
    this.player.forceMode = 'dead';
    Audio.sfx('fall');
    await wait(900);
    await UI.fade(1, 1.0);
    UI.hud(false); UI.clearSubs();
    lockPointer(false);
    const o = UI.overlay(`<div class="ov-dark"><div class="card" style="text-align:center">
      <h2>倒下了</h2><div class="when">${reason || ''}</div>
      <p>${this.failText?.(reason) || '长征路上，每一步都有人倒下。<br>但队伍不能停——站起来，继续走。'}</p>
      <div class="center"><button class="btn red" id="retry">从检查点继续</button><button class="btn small" id="restartCh">重新开始本章</button></div></div></div>`);
    await UI.fade(0, 0.6);
    await new Promise(r => {
      o.querySelector('#retry').onclick = () => r('cp');
      o.querySelector('#restartCh').onclick = () => { UI.closeOverlay(); this.game.startChapter(this.game.chapterIndex, true); r(null); };
    }).then(async (v) => {
      if (!v) return;
      UI.closeOverlay();
      this.restoreCheckpoint();
      this.failed = false; input.enabled = true;
      UI.hud(true); lockPointer(true);
      this.onRespawn?.();
    });
  }
  async complete(extra) {
    if (this.done) return;
    this.done = true; input.enabled = false;
    // 把本章伤亡写入全局
    if (this.squad) for (const f of this.squad.list) {
      const m = S.member(f.m.id); if (!m) continue;
      if (f.dead) S.kill(m.id, f.fate || `牺牲于${this.meta.title}`); else m.hp = Math.max(40, Math.round(f.hp));
    }
    await wait(400);
    this.game.chapterDone(this, extra);
  }
  onHurt(d) { this.hurtFx = Math.min(1, this.hurtFx + d / 25); Audio.sfx('hit'); this.rig.shake(0.3); }

  /* ---- 主循环 ---- */
  update(dt) {
    this.t += dt;
    for (let i = this.timers.length - 1; i >= 0; i--) { const tm = this.timers[i]; tm.t -= dt; if (tm.t <= 0) { this.timers.splice(i, 1); tm.fn(); } }
    const p = this.player;
    if (p && !this.customPlayer) p.update(dt, this.rig);
    if (this.squad) this.squad.update(dt, p);
    this.tick(dt);
    this.updateNPCs(dt);
    this.updateZones();
    for (const u of this.updaters) u(dt, this.t);
    if (p && !this.customCamera) this.rig.update(dt, p.pos, false, p.moving, p.yaw);
    sky.position.copy(camera.position);
    if (p) { followShadow(p.pos); WIND.uPush.value.set(p.pos.x, p.pos.y, p.pos.z, 0.75); }
    FX.update(dt, this.t);
    this.water?.update(this.t);
    // 交互
    this.updateInteract(dt);
    // HUD
    if (p) {
      UI.meters(this.meters());
      if (this.squad) UI.squad(this.squad.hudList());
      if (this.objPos) {
        const d = Math.hypot(this.objPos.x - p.pos.x, this.objPos.z - p.pos.z);
        UI.marker(this.objPos, (this.objLabel ? this.objLabel + ' ' : '') + Math.round(d) + '米');
      } else UI.marker(null);
      // 受伤与寒冷滤镜
      this.hurtFx = Math.max(0, this.hurtFx - dt * 0.8);
      const low = p.hp < 30 ? (30 - p.hp) / 30 * 0.6 : 0;
      grade.uniforms.uHurt.value = Math.min(1, this.hurtFx + low * (0.7 + 0.3 * Math.sin(this.t * 5)));
      grade.uniforms.uCold.value = this.cold;
      Audio.heartbeat(p.hp < 30 && !this.done ? 70 + (30 - p.hp) * 2 : 0);
      if (p.hp < 100 && p.lastHurt > 6 && !this.noRegen) p.hp = Math.min(100, p.hp + dt * 2);
    }
    Audio.tick();
  }
  updateInteract(dt) {
    const p = this.player; if (!p || this.done || this.failed) { UI.prompt(null); return; }
    let best = null, bd = 1e9;
    for (const it of this.interact) {
      if (!it.enabled()) continue;
      const pos = typeof it.pos === 'function' ? it.pos() : it.pos;
      const d = Math.hypot(pos.x - p.pos.x, pos.z - p.pos.z) - it.r;
      if (d < 0 && d < bd && Math.abs(pos.y - p.pos.y) < 3) { bd = d; best = it; }
    }
    if (best !== this.holdTarget) { this.holdT = 0; this.holdTarget = best; }
    if (!best) { UI.prompt(null); return; }
    const text = typeof best.text === 'function' ? best.text() : best.text;
    if (best.hold > 0) {
      if (input.down('e')) { this.holdT += dt / best.hold; best.holding?.(dt); }
      else this.holdT = Math.max(0, this.holdT - dt * 2);
      UI.prompt(text, this.holdT);
      if (this.holdT >= 1) { this.holdT = 0; best.use(); }
    } else {
      UI.prompt(text, 0);
      if (input.hit('e')) best.use();
    }
  }
  dispose() {
    for (const t of this.timers) t.fn = () => { };
    scene.remove(this.group);
    disposeTree(this.group);
    FX.reset();
    Audio.silenceAll();
    grade.uniforms.uCold.value = 0; grade.uniforms.uHurt.value = 0;
    this.rig.fixed = null;
  }
}
