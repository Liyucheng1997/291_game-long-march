// 终章 · 吴起镇（1935年10月19日）
import { THREE, setEnv, fbm, ridged, rng, clamp } from '../core.js';
import { Level } from '../level.js';
import { Terrain, farRing, grassField } from '../world.js';
import { Soldier, VEG, vegMat, instanced, M, mesh, yaodong, flagPole, TEX } from '../models.js';
import { UI, wait } from '../ui.js';
import { Audio, Music } from '../audio.js';
import { S } from '../state.js';

export const music = 'hope';
export function diary() {
  return [{ head: '十月十九日', date: '陕北 · 晴', text: '过了六盘山，过了洛河。\n\n今天早上，前面山梁上有人在朝我们招手，举着红旗。是陕北的红军。\n\n我数了数，我们这一路上来的人，比出发时少了太多太多。可是他们说，你们到了。\n\n我摸了摸腰里那本日记。走了一年，快写满了。', fact: '1935年10月19日，中央红军到达陕北吴起镇，长征胜利结束。这一年里，红军共经过14个省，翻越18座大山，跨过24条大河，走过荒草地，翻过雪山，转战二万五千余里。出发时8.6万余人，到达陕北时仅剩数千人。' }];
}
export function afterword() { return ''; }

export default class Wuqi extends Level {
  build() {
    setEnv({
      sky: { top: 0x4a86c8, horizon: 0xf0e0c0, bottom: 0xd8c8a0, sunColor: 0xfff4d0, sunSize: 1.0, clouds: 0.35, cloudColor: 0xffffff },
      sunDir: [0.5, 0.7, -0.4], sunLight: 0xfff0d0, sunI: 2.4, hemiSky: 0xc8e0ff, hemiGround: 0x8a6a40, hemiI: 1.1,
      fog: { color: 0xead8b0, near: 80, far: 500 }, exposure: 1.1,
      grade: { sat: 1.1, contrast: 1.06, vignette: 0.3, tint: 0xfff4e0 }, bloom: { strength: 0.35, threshold: 0.8 },
    });
    const R = rng(150);
    const h = this.h = (x, z) => {
      const base = ridged(x * 0.012, z * 0.012) * 26 + fbm(x * 0.03, z * 0.03) * 6;
      const valley = Math.exp(-(x * x) / 1400);
      return base * (1 - valley * 0.85) + (1 - valley) * 6 - 4 + Math.max(0, -z - 40) * 0.05;
    };
    this.terrain = new Terrain({ size: 320, sizeZ: 360, seg: 170, cz: -40, height: h, color: (x, z, y, s) => {
      if (s > 0.42) return 0xb08a58;
      return fbm(x * 0.08, z * 0.08) > 0.5 ? 0xb8a060 : 0xa8944e;
    } });
    this.add(this.terrain.mesh);
    this.add(farRing({ inner: 170, outer: 1200, cz: -40, height: (x, z, r) => ridged(x * 0.005, z * 0.005) * 80 * Math.min(1, (r - 170) / 250), color: () => 0xa88a5a }));
    // 山坡上的窑洞
    for (const [x, z, r] of [[-22, -100, 0.6], [-30, -112, 0.5], [24, -104, -0.6], [30, -118, -0.7], [-16, -124, 0.3], [18, -130, -0.4]]) {
      const y = h(x, z); const g = yaodong({ lit: false }); g.position.set(x, y, z); g.rotation.y = r; this.add(g);
    }
    const trees = [], grass = [];
    for (let i = 0; i < 300; i++) { const x = -140 + R() * 280, z = -200 + R() * 280, y = h(x, z); if (Math.abs(x) < 8) continue; trees.push({ x, y: y - 0.2, z, s: 0.6 + R() * 0.5, ry: R() * 6 }); }
    this.add(instanced(VEG.broadleaf(71, 0xb8a040), vegMat(), trees));
    for (let i = 0; i < 3500; i++) { const x = -120 + R() * 240, z = -180 + R() * 260; grass.push({ x, y: h(x, z), z, s: 0.5 + R() * 0.6, ry: R() * 6 }); }
    this.grass = grassField(grass, { color: 0xa8964a, tip: 0xd8c070, height: 0.55 }); this.add(this.grass);
    // 迎接的队伍与红旗
    this.welcome = [];
    for (let i = 0; i < 14; i++) {
      const x = (i % 2 ? 1 : -1) * (5 + R() * 6), z = -84 - Math.floor(i / 2) * 3;
      const n = this.npc({ kind: i % 3 === 0 ? 'villager' : 'red', seed: 1200 + i, x, z, yaw: Math.PI, mode: 'wave', uniform: i % 3 ? 0x6a7660 : undefined, flag: i === 3 });
      this.welcome.push(n);
    }
    this.flags = [];
    for (const x of [-9, 9, -12, 12]) { const f = flagPole(6); f.position.set(x, h(x, -78), -78); this.add(f); this.flags.push(f); }
    // 吴起镇牌楼
    const gate = new THREE.Group(); gate.position.set(0, h(0, -92), -92);
    for (const x of [-4, 4]) gate.add(mesh(new THREE.BoxGeometry(0.7, 6, 0.7), M(0x8a2a1a), x, 3, 0));
    gate.add(mesh(new THREE.BoxGeometry(10, 0.8, 0.9), M(0x8a2a1a), 0, 6, 0));
    gate.add(mesh(new THREE.BoxGeometry(11.2, 0.3, 1.4), M(0x3a2e28), 0, 6.6, 0));
    this.add(gate);
    this.spawnPlayer(0, 60, Math.PI);
    this.spawnSquad();
    this.squadSpeed = 0.9;
    this.checkpoint(true);
  }
  ground(x, z) { return { y: this.terrain.heightAt(x, z), type: 'dust' }; }
  blocked(x, z) { return x < -60 || x > 60 || z > 90 || z < -140; }
  meters() { return []; }
  start() {
    Music.play('hope');
    Audio.setAmb('wind', 0.06);
    UI.banner('终章', '吴起镇', '一九三五年十月十九日 · 陕北');
    this.objective('走向山梁上的红旗', new THREE.Vector3(0, 0, -84), '吴起镇');
    UI.hint('这一章没有敌人。慢慢走。');
    this.after(8, () => UI.hint(''));
    this.zone(new THREE.Vector3(0, 0, -84), 9, () => this.finish());
  }
  async finish() {
    this.objective('');
    for (const n of this.welcome) n.mode = 'cheer';
    Audio.sfx('bugle');
    const alive = S.alive();
    const talker = alive.find(m => m.id === 'chen') || alive.find(m => m.id === 'huang') || alive[0];
    await UI.say('陕北红军', '同志们！可把你们盼来了！', 3);
    if (talker) await UI.say(talker.name, talker.id === 'chen' ? '石根哥……我终于……能吹一回号了！' : '石根，到了。到陕北了。', 3.5);
    await UI.say('石根', '到了。……娘，我们到了。', 3.5);
    this.complete();
  }
  tick(dt) { this.grass.userData.uni.uTime.value = this.t; this.flags.forEach(f => f.userData.update(this.t)); }
}

/** 结局：日记 + 统计 */
export async function showEnding(game) {
  const R = S.run, alive = S.alive(), dead = R.squad.filter(m => !m.alive);
  const kind = alive.length >= 5 ? '几乎完整地走到了终点' : alive.length >= 3 ? '有人没能走到终点' : '只有寥寥几人走到了终点';
  const pages = [{ head: '最后一页', date: '一九三五年十月', text: `我叫石根，今年十八。\n\n从于都到吴起，我走了一年。一班${kind}。\n\n${dead.length ? dead.map(m => `${m.name}，${m.fate?.replace(/^\d{4}年\d+月\s*/, '') || '牺牲了'}。`).join('\n') + '\n\n他们的名字，我都写在这本日记里了。' : '一班六个人，一个都没有少。'}\n\n走到能停下来的地方。黄有才说过，那就是家。`, fact: '长征是人类历史上的伟大壮举。红军以极大的牺牲，保存了革命的火种。' }];
  await UI.diary(pages);
  const st = R.stats;
  const o = UI.overlay(`<div class="ov-dark"><div class="card"><h2>长征 · 终</h2><div class="when">1934.10 — 1935.10</div>
    <div class="ros">${R.squad.map(m => `<div class="${m.alive ? '' : 'dead'}"><span>${m.name}${m.title ? '（' + m.title + '）' : ''}</span><b>${m.alive ? '<span style="color:#9fbf80">走到了陕北</span>' : (m.fate || '牺牲')}</b></div>`).join('')}</div>
    <div class="stat"><div><span>救起的战友与伤员</span><b>${st.rescued}</b></div><div><span>倒下的次数</span><b>${st.deaths}</b></div><div><span>分出的口粮</span><b>${st.shared}</b></div><div><span>最终士气</span><b>${R.morale}</b></div></div>
    <p style="color:#a89c86;font-size:13px">红军出发时8.6万余人，到达陕北时仅剩数千人。这是他们的故事。</p>
    <div class="center"><button class="btn red" id="fin">回到标题</button></div></div></div>`);
  Music.play('hope');
  await new Promise(r => o.querySelector('#fin').onclick = r);
  UI.closeOverlay();
}
