// 角色：第三人称相机、玩家控制器、跟随的战友
import { THREE, camera, input, clamp, damp, angDamp, lerp } from './core.js';
import { Soldier } from './models.js';
import { Audio } from './audio.js';
/* 每位战友的装备 */
export const KIT = {
  zhou: { gear: { pack: 1, satchel: 1 }, scale: 1.0 }, liu: { gear: { rice: 1, satchel: 1 }, scale: 1.05, width: 1.0, rifle: false }, chen: { gear: { bugle: 1, satchel: 1 }, rifle: false },
  huang: { gear: { pack: 1, satchel: 1, rice: 1 }, scale: 1.02, width: 0.90 }, zhao: { gear: { bandolier: 1, pack: 1, nades: 1 }, gun: 'zb26', scale: 1.07, width: 1.02 }, he: { gear: { pack: 1, bandolier: 1, douli: 1 }, scale: 0.99 },
};
import { FX } from './fx.js';

/* ---------------- 第三人称相机 ---------------- */
export class CameraRig {
  constructor(level) {
    this.level = level; this.yaw = 0; this.pitch = 0.24; this.dist = 4.3; this.distT = 4.3; this.height = 1.48;
    this.target = new THREE.Vector3(); this.shakeAmt = 0; this.auto = true; this.idleT = 0; this.minDist = 2.2; this.maxDist = 9;
    this.side = 0.55; this.mode = 'follow'; this.fixed = null; this.pos = new THREE.Vector3();
    this.lookOffset = new THREE.Vector3();
  }
  shake(a) { this.shakeAmt = Math.min(1.5, this.shakeAmt + a); }
  snap(p, yaw) { this.target.set(p.x, p.y + this.height, p.z); this.yaw = yaw + Math.PI; this.update(0.001, p, true); }
  update(dt, p, snap = false, moving = false, faceYaw = 0) {
    if (this.fixed) { // 过场镜头
      const f = this.fixed;
      camera.position.lerp(f.pos, snap ? 1 : 1 - Math.exp(-f.speed * dt));
      this.lookOffset.lerp(f.look, snap ? 1 : 1 - Math.exp(-f.speed * dt));
      camera.lookAt(this.lookOffset);
      return;
    }
    const sens = 0.0026;
    if (input.mdx || input.mdy) { this.yaw -= input.mdx * sens; this.pitch = clamp(this.pitch + input.mdy * sens, -0.35, 1.25); this.idleT = 0; }
    else this.idleT += dt;
    if (input.wheel) this.distT = clamp(this.distT + input.wheel * 0.6, this.minDist, this.maxDist);
    // 长时间没有转动鼠标且在移动时，相机缓慢回到角色身后
    if (this.auto && moving && this.idleT > 1.6) this.yaw = angDamp(this.yaw, faceYaw + Math.PI, 1.2, dt);
    this.dist = damp(this.dist, this.distT, 6, dt);
    this.target.x = damp(this.target.x, p.x, 14, dt); this.target.z = damp(this.target.z, p.z, 14, dt);
    this.target.y = damp(this.target.y, p.y + this.height, 8, dt);
    if (snap) this.target.set(p.x, p.y + this.height, p.z);
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const sx = Math.cos(this.yaw) * this.side, sz = -Math.sin(this.yaw) * this.side;
    let d = this.dist;
    const cam = this.pos.set(this.target.x + Math.sin(this.yaw) * cp * d + sx, this.target.y + sp * d, this.target.z + Math.cos(this.yaw) * cp * d + sz);
    // 地形避让
    for (let i = 0; i < 4; i++) {
      const g = this.level.camGround(cam.x, cam.z);
      if (cam.y < g + 0.35) cam.y = g + 0.35; else break;
    }
    const mid = this.level.camGround((cam.x + this.target.x) / 2, (cam.z + this.target.z) / 2);
    if (mid + 0.4 > (cam.y + this.target.y) / 2) cam.y += (mid + 0.4 - (cam.y + this.target.y) / 2) * 2;
    camera.position.copy(cam);
    if (this.shakeAmt > 0) {
      const s = this.shakeAmt * 0.25;
      camera.position.x += (Math.random() - 0.5) * s; camera.position.y += (Math.random() - 0.5) * s; camera.position.z += (Math.random() - 0.5) * s;
      this.shakeAmt = Math.max(0, this.shakeAmt - dt * 2.2);
    }
    camera.lookAt(this.target.x + sx * 0.6, this.target.y, this.target.z + sz * 0.6);
  }
  /** 相机前方（水平）单位向量 */
  forward(v = new THREE.Vector3()) { return v.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); }
}

/* ---------------- 玩家 ---------------- */
export class Player {
  constructor(level, o = {}) {
    this.level = level;
    this.s = new Soldier({ kind: 'red', seed: 7, uniform: 0x5b696d, face: 'shigen', scale: 1.0, near: 3, gear: { pack: 1, rice: 1, douli: 1 }, ...o.model });
    this.root = this.s.root;
    level.group.add(this.root);
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.yaw = 0;
    this.hp = 100; this.maxHp = 100; this.stamina = 100; this.maxStamina = 100; this.staminaLock = 0;
    this.walk = 3.1; this.run = 5.6; this.grounded = true; this.vy = 0; this.frozen = false;
    this.mode = 'idle'; this.speed = 0; this.moving = false; this.stepPhase = 0; this.carry = null; this.forceMode = null;
    this.speedMul = 1; this.runAllowed = true; this.radius = 0.35; this.lastHurt = 99;
    this.noJump = false; this.surface = 'ground';
  }
  place(x, z, yaw = 0) {
    this.pos.set(x, this.level.ground(x, z).y, z); this.yaw = yaw; this.vel.set(0, 0, 0); this.vy = 0;
    this.root.position.copy(this.pos); this.root.rotation.y = yaw;
  }
  update(dt, rig) {
    const L = this.level;
    this.lastHurt += dt;
    let ix = 0, iz = 0;
    if (!this.frozen && input.enabled) {
      if (input.down('w')) iz += 1; if (input.down('s')) iz -= 1;
      if (input.down('a')) ix -= 1; if (input.down('d')) ix += 1;
    }
    const f = rig.forward(), r = new THREE.Vector3(-f.z, 0, f.x);
    const dir = new THREE.Vector3().addScaledVector(f, iz).addScaledVector(r, ix);
    const want = dir.lengthSq() > 0;
    if (want) dir.normalize();
    const g0 = L.ground(this.pos.x, this.pos.z);
    this.surface = g0.type;
    let mul = this.speedMul * (g0.mul ?? 1);
    const wy = L.waterY, depth = wy - g0.y;
    if (depth > 0.25) mul *= Math.max(0.38, 1 - depth * 0.55);
    if (this.carry) mul *= 0.62;
    const canRun = this.runAllowed && !this.carry && depth < 0.5 && this.stamina > 0 && this.staminaLock <= 0;
    const running = want && input.down('shift') && canRun;
    const target = want ? (running ? this.run : this.walk) * mul : 0;
    this.speed = damp(this.speed, target, want ? 7 : 10, dt);
    if (running) { this.stamina -= 17 * dt; if (this.stamina <= 0) { this.stamina = 0; this.staminaLock = 1.5; } }
    else { this.staminaLock -= dt; this.stamina = Math.min(this.maxStamina, this.stamina + (want ? 9 : 16) * dt * (L.staminaRegen ?? 1)); }
    if (want) this.moveDir = dir;
    const md = this.moveDir || f;
    if (this.speed > 0.05) {
      const step = this.speed * dt;
      const nx = this.pos.x + md.x * step, nz = this.pos.z + md.z * step;
      this._tryMove(nx, nz, step);
    }
    if (want) this.yaw = angDamp(this.yaw, Math.atan2(dir.x, dir.z), 10, dt);
    // 跳跃 / 重力
    const g = L.ground(this.pos.x, this.pos.z);
    if (this.grounded && input.hit('space') && !this.frozen && !this.noJump && depth < 0.6 && !this.carry) { this.vy = 5.2; this.grounded = false; Audio.sfx('gasp'); }
    if (!this.grounded) {
      this.vy -= 16 * dt; this.pos.y += this.vy * dt;
      if (this.pos.y <= g.y) { this.pos.y = g.y; this.grounded = true; if (this.vy < -9) this.hurt((-this.vy - 9) * 6, '摔伤'); this.vy = 0; Audio.sfx(g.type === 'wood' ? 'stepWood' : 'step'); }
    } else {
      if (g.y < this.pos.y - 0.6 && !g.snap) { this.grounded = false; this.vy = 0; }
      else this.pos.y = damp(this.pos.y, g.y, 20, dt);
    }
    if (g.fall) L.onFall?.(g);
    // 动画
    this.moving = this.speed > 0.2;
    let mode = this.forceMode || (!this.grounded ? 'run' : this.carry ? 'carry' : this.moving ? (running && this.speed > 4 ? 'run' : 'walk') : 'idle');
    if (depth > 0.9 && this.moving && !this.forceMode) mode = 'walk';
    this.mode = mode;
    this.s.update(dt, this.speed, mode);
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
    // 脚步声
    if (this.grounded && this.moving) {
      const before = Math.floor(this.stepPhase / Math.PI);
      this.stepPhase = this.s.phase;
      if (Math.floor(this.stepPhase / Math.PI) !== before) this.footstep(g, depth);
    }
  }
  footstep(g, depth) {
    if (depth > 0.15) { Audio.sfx('stepWater'); if (Math.random() < 0.6) FX.splash(new THREE.Vector3(this.pos.x, this.level.waterY, this.pos.z), 0.5); return; }
    const t = g.type;
    Audio.sfx(t === 'snow' ? 'stepSnow' : t === 'wood' ? 'stepWood' : t === 'mud' || t === 'bog' ? 'stepMud' : 'step');
    if (t === 'snow') FX.snowPuff(this.pos, 0.6); else if (t === 'dust') FX.dust(this.pos, 0.6);
  }
  _tryMove(nx, nz, step) {
    const L = this.level;
    const cur = this.pos.y, ng = L.ground(nx, nz);
    const rise = ng.y - cur;
    const ok = (gy, s) => !(this.grounded && gy - cur > Math.max(0.45, s * 1.25)) && !L.blocked(nx, nz, gy);
    if (ok(ng.y, step) && !ng.wall) { this.pos.x = nx; this.pos.z = nz; }
    else {
      // 沿坡滑动：分别尝试 x / z
      const gx = L.ground(nx, this.pos.z), gz = L.ground(this.pos.x, nz);
      if (!gx.wall && !(this.grounded && gx.y - cur > Math.max(0.45, step * 1.25)) && !L.blocked(nx, this.pos.z, gx.y)) this.pos.x = nx;
      else if (!gz.wall && !(this.grounded && gz.y - cur > Math.max(0.45, step * 1.25)) && !L.blocked(this.pos.x, nz, gz.y)) this.pos.z = nz;
    }
    L.pushOut(this.pos, this.radius);
  }
  hurt(d, cause = '') {
    if (this.level.invuln || d <= 0) return;
    this.hp -= d; this.lastHurt = 0;
    this.level.onHurt?.(d, cause);
    if (this.hp <= 0) { this.hp = 0; this.level.fail(cause); }
  }
}

/* ---------------- 战友（跟随） ---------------- */
export class Squad {
  constructor(level, members) {
    this.level = level; this.trail = []; this.list = [];
    members.forEach((m, i) => {
      const s = new Soldier({ kind: 'red', seed: m.seed, uniform: m.uniform, face: m.id, near: 2, ...KIT[m.id], ...(m.scale ? { scale: m.scale + 0.04 } : {}) });
      level.group.add(s.root);
      this.list.push({ m, s, i, pos: new THREE.Vector3(), yaw: 0, speed: 0, hp: m.hp ?? 100, state: 'follow', dead: false, down: false, downT: 0, tag: '', extra: {} });
    });
  }
  get alive() { return this.list.filter(f => !f.dead); }
  place(p, yaw) {
    const back = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    this.trail = [];
    for (let k = 40; k >= 0; k--) this.trail.push(new THREE.Vector3(p.x + back.x * k * 0.4, 0, p.z + back.z * k * 0.4));
    this.list.forEach((f, i) => {
      const d = 1.8 + i * 1.3;
      f.pos.set(p.x + back.x * d + (i % 2 ? 0.4 : -0.4), 0, p.z + back.z * d);
      f.pos.y = this.level.ground(f.pos.x, f.pos.z).y; f.yaw = yaw; f.s.root.position.copy(f.pos); f.s.root.rotation.y = yaw;
    });
  }
  record(p) {
    const last = this.trail[this.trail.length - 1];
    if (!last || last.distanceToSquared(p) > 0.16) { this.trail.push(new THREE.Vector3(p.x, p.y, p.z)); if (this.trail.length > 400) this.trail.shift(); }
  }
  trailPoint(dist) {
    const T = this.trail; let acc = 0;
    for (let i = T.length - 1; i > 0; i--) { const d = T[i].distanceTo(T[i - 1]); if (acc + d >= dist) { return T[i].clone().lerp(T[i - 1], (dist - acc) / d); } acc += d; }
    return T[0]?.clone() ?? new THREE.Vector3();
  }
  snapshot() { return this.list.map(f => ({ hp: f.hp, dead: f.dead, down: false, state: f.state === 'dead' ? 'dead' : 'follow' })); }
  restore(snap) { snap.forEach((s, i) => { const f = this.list[i]; f.hp = s.hp; f.dead = s.dead; f.down = false; f.state = s.state; f.s.root.visible = true; }); }
  damage(f, d, fate) {
    if (f.dead || this.level.squadInvuln) return;
    f.hp -= d;
    if (f.hp <= 0) { f.hp = 0; f.dead = true; f.state = 'dead'; f.fate = fate; this.level.onSquadDeath?.(f); }
  }
  update(dt, player) {
    const L = this.level;
    this.record(player.pos);
    let k = 0;
    for (const f of this.list) {
      if (f.dead) { f.s.update(dt, 0, f.deadMode || 'dead'); f.s.root.position.copy(f.pos); continue; }
      if (f.state === 'script') { f.s.root.position.copy(f.pos); f.s.root.rotation.y = f.yaw; f.s.update(dt, f.speed, f.mode || 'idle'); continue; }
      if (f.state === 'down' || f.state === 'hold' || f.state === 'stuck') {
        f.s.update(dt, 0, f.state === 'down' ? 'down' : f.state === 'stuck' ? 'pull' : (f.mode || 'idle'));
        f.s.root.position.copy(f.pos); f.s.root.rotation.y = f.yaw;
        continue;
      }
      if (f.state === 'prone') { f.s.update(dt, 0, 'prone'); f.s.root.position.copy(f.pos); f.s.root.rotation.y = f.yaw; continue; }
      const gap = L.squadGap ?? 1.3;
      const tp = this.trailPoint(2.2 + k * gap);
      // 左右错开，避免挡住镜头
      { const q = this.trailPoint(2.2 + k * gap + 0.6); const ax = tp.x - q.x, az = tp.z - q.z, al = Math.hypot(ax, az) || 1; const sd = (k % 2 ? 1 : -1) * (L.squadSpread ?? 0.75); tp.x += -az / al * sd; tp.z += ax / al * sd; }
      k++;
      const dx = tp.x - f.pos.x, dz = tp.z - f.pos.z, d = Math.hypot(dx, dz);
      const pdist = Math.hypot(player.pos.x - f.pos.x, player.pos.z - f.pos.z);
      if (pdist > 40 && !L.noTeleport) { f.pos.copy(this.trailPoint(4 + k * gap)); f.pos.y = L.ground(f.pos.x, f.pos.z).y; }
      let want = d < 0.25 ? 0 : clamp(d * 1.8, 0, 6.2) * (L.squadSpeed ?? 1);
      const gd = L.ground(f.pos.x, f.pos.z); const depth = L.waterY - gd.y;
      if (depth > 0.25) want *= Math.max(0.45, 1 - depth * 0.5);
      f.speed = damp(f.speed, want, 6, dt);
      if (d > 0.01) {
        let mx = dx / d * f.speed * dt, mz = dz / d * f.speed * dt;
        // 与其他人保持距离
        for (const o of this.list) { if (o === f || o.dead) continue; const ox = f.pos.x - o.pos.x, oz = f.pos.z - o.pos.z, od = Math.hypot(ox, oz); if (od < 0.7 && od > 0.001) { mx += ox / od * (0.7 - od) * 0.5; mz += oz / od * (0.7 - od) * 0.5; } }
        const ox = f.pos.x - player.pos.x, oz = f.pos.z - player.pos.z, od = Math.hypot(ox, oz); if (od < 0.8 && od > 0.001) { mx += ox / od * (0.8 - od) * 0.6; mz += oz / od * (0.8 - od) * 0.6; }
        f.pos.x += mx; f.pos.z += mz;
        if (f.speed > 0.3) f.yaw = angDamp(f.yaw, Math.atan2(dx, dz), 8, dt);
      }
      const g = L.ground(f.pos.x, f.pos.z);
      f.pos.y = damp(f.pos.y, g.y, 15, dt);
      L.pushOut(f.pos, 0.3);
      const mode = f.speed > 4.2 ? 'run' : f.speed > 0.25 ? 'walk' : 'idle';
      f.s.update(dt, f.speed, f.forceMode || mode);
      f.s.root.position.copy(f.pos); f.s.root.rotation.y = f.yaw;
    }
    for (const f of this.list) { const d = camera.position.distanceTo(f.pos) ; f.s.root.visible = d > 2.1; }
  }
  hudList() { return this.list.map(f => ({ name: f.m.name, hp: f.hp, dead: f.dead, down: f.state === 'down' || f.state === 'stuck', tag: f.tag })); }
}
export { lerp };
