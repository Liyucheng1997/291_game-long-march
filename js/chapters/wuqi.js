// 终章 · 吴起镇（1935年10月19日）
import { THREE, setEnv, fbm, ridged, rng, clamp } from '../core.js';
import { Level } from '../level.js';
import { Terrain, farRing, mountain, GrassRing, mistBank, plume, Motes } from '../world.js';
import { Soldier, Forest, rocks, scatter, tuftGeo, yaodong, flagPole, archway, millstone, haystack, handcart, sack, fence, lantern, Kit } from '../models.js';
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
      sky: { top: 0x2c6cb8, horizon: 0xf0dcb4, bottom: 0xd8c8a0, sunColor: 0xffe4b0, sunSize: 1.0, glow: 0.75, clouds: 0.42, cloudColor: 0xffffff, cloudDark: 0xb8b0b0, cloudH: 0.8 },
      sunDir: [0.62, 0.36, 0.34], sunLight: 0xffdca4, sunI: 4.0, hemiSky: 0xa8ccf8, hemiGround: 0x9a7444, hemiI: 0.25, env: 1.0,
      fog: { color: 0xe0c89c, density: 0.0021, falloff: 0.012, base: 0, sun: 0.7, sunColor: 0xffd890 }, exposure: 1.12, rays: 0.5, smoke: 0xe8dcc4,
      grade: { sat: 1.10, contrast: 1.12, vignette: 0.26, tint: 0xfffaf0, shadow: 0x060402 }, bloom: { strength: 0.26, threshold: 1.1 }, shadow: 46,
    });
    const R = rng(150);
    const h = this.h = (x, z) => {
      const base = ridged(x * 0.012, z * 0.012) * 26 + fbm(x * 0.03, z * 0.03) * 6, valley = Math.exp(-(x * x) / 1400);
      let y = base * (1 - valley * 0.85) + (1 - valley) * 6 - 4 + Math.max(0, -z - 40) * 0.05;
      const k = (1 - valley) * clamp((Math.abs(x) - 20) / 12, 0, 1), st = 2.6, f = y / st, i = Math.floor(f), t = f - i; y = y * (1 - k * 0.8) + (i + Math.pow(t, 5)) * st * k * 0.8; // 梯田
      return y + (fbm(x * 0.5, z * 0.5, 2) - 0.5) * 0.14 - Math.exp(-((x - Math.sin(z * 0.05) * 1.6) ** 2) / 3) * 0.12;
    };
    this.terrain = new Terrain({ size: 320, sizeZ: 360, seg: 380, cz: -40, height: h, layers: ['dry', 'loess', 'dirt', 'grass'], surf: (x, z, y, s) => { const n = fbm(x * 0.08, z * 0.08), d = Math.abs(x - Math.sin(z * 0.05) * 1.6), rd = clamp(1.7 - d / 1.7, 0, 1); return [s > 0.14 ? 0.05 : clamp(1.1 - rd, 0, 1) * (n > 0.36 ? 1 : 0.3), s > 0.14 ? 1.5 : 0.35 + (n < 0.4 ? 0.5 : 0) + rd, rd * 0.4, n > 0.66 && s < 0.1 ? 0.4 : 0]; } });
    this.add(this.terrain.mesh);
    this.add(farRing({ inner: 168, outer: 2400, segA: 340, segR: 90, cz: -40, height: (x, z, r) => { let y = mountain(x, z, 0.0042, 6) * 120 * Math.min(1, (r - 160) / 200) + 6; const f = y / 9, i = Math.floor(f); return y * 0.5 + (i + Math.pow(f - i, 4)) * 9 * 0.5; }, surf: (x, z, y, s) => s > 0.2 ? [0.1, 1.2, 0, 0] : [1, 0.5, 0, 0.12], layers: ['dry', 'loess', 'rock', 'grass'], forest: 0.05, scale: 0.8, bump: 1.1 }));
    // 山坡上的窑洞
    for (const [x, z, r, n] of [[-21, -99, 0.75, 3], [-33, -84, 0.95, 2], [23, -103, -0.75, 3], [35, -88, -0.95, 2], [-17, -124, 0.35, 3], [18, -128, -0.4, 3], [0, -138, 0, 4]]) { const g = yaodong({ n, seed: Math.round(x + 50) }), y = h(x + Math.sin(r) * 2.5, z + Math.cos(r) * 2.5); g.position.set(x, y - 0.1, z); g.rotation.y = r; this.add(g); this.solidCircle(x, z, 3.5); if (n > 2) this.add(plume(x, y + 5, z - 1, { h: 22, w: 2.6, color: 0xb0a898, top: 0xd8d0c0, opacity: 0.4, lean: 0.4 })); }
    // 秋树、谷垛与农具
    const trees = [], tuft = [], rk = [];
    for (let i = 0; i < 380; i++) { const x = -145 + R() * 290, z = -210 + R() * 300; if (Math.abs(x) < 9 || (Math.abs(x) < 42 && z < -76 && z > -145)) continue; if (R() < 0.62) trees.push({ x, y: h(x, z) - 0.12, z, s: 0.7 + R() * 0.55, ry: R() * 6 }); else rk.push({ x, y: h(x, z) - 0.1, z, s: 0.2 + R() * 0.6, ry: R() * 6 }); }
    for (const [x, z, s] of [[-11, -70, 1.2], [12.5, -66, 1.1], [-13, -30, 1], [11, 10, 1], [-10, 34, 1.1], [14, 40, 0.9]]) trees.push({ x, y: h(x, z) - 0.12, z, s, ry: R() * 6 });
    for (let i = 0; i < 900; i++) { const x = -70 + R() * 140, z = -140 + R() * 230; if (Math.abs(x) > 3) tuft.push({ x, y: h(x, z) - 0.04, z, s: 0.6 + R() * 0.7, ry: R() * 6 }); }
    this.terrain.ground(trees, 2, 0.4); this.add(new Forest('broad', trees, { o: { kind: 'autumn' } }).group); this.add(rocks(rk, { c: 0xb09468, moss: 0 })); this.add(scatter(tuftGeo('dry', 1), tuft));
    this.grass = new GrassRing(this.terrain, { mask: (x, z, y) => { const d = Math.abs(x - Math.sin(z * 0.05) * 1.6); return [clamp((d - 1.7) / 2, 0, 1) * (0.35 + fbm(x * 0.08, z * 0.08) * 0.9), 0.9, 1]; }, dry: [0.52, 0.40, 0.17], tip: [0.30, 0.27, 0.09], base: [0.10, 0.08, 0.03], height: 0.40 }); this.add(this.grass.group);
    const put = (o, x, z, ry, r) => { o.position.set(x, h(x, z), z); o.rotation.y = ry; this.add(o); if (r) this.solidCircle(x, z, r); };
    put(millstone(), -11, -94, 0.3, 1.3); put(haystack(1), 14, -96, 0, 1.5); put(haystack(2), 17, -93.5, 0, 1.5); put(haystack(3), -16.5, -88, 0, 1.5); put(handcart(), 9.5, -98, 1.2, 1); for (let i = 0; i < 7; i++) put(sack(1 + i % 4), 8 + (i % 4) * 0.7, -101 - Math.floor(i / 4) * 0.6, R() * 3); put(fence(7, 3), -22, -76, 0.2); put(fence(6, 4), 14, -77, -0.2);
    const motes = new Motes({ count: 420, area: 14, height: 7, color: 0xffe0a0, size: 0.010, opacity: 0.55, drift: [0.7, -0.05, 0.2] }); this.add(motes.points); this.updaters.push((dt) => motes.update(dt));
    // 迎接的队伍与红旗
    this.welcome = [];
    for (let i = 0; i < 26; i++) {
      const s = i % 2 ? 1 : -1, x = s * (3.4 + (i % 6 < 3 ? 0 : 1.7) + R() * 0.6), z = -72 - Math.floor(i / 2) * 1.75;
      const n = this.npc({ kind: i % 5 === 1 ? 'woman' : i % 3 === 0 ? 'villager' : 'red', hat: i % 3 === 0 ? 'towel' : undefined, region: 'north', seed: 1200 + i, x, z, yaw: -s * 0.9, mode: i % 4 === 2 ? 'idle' : 'wave', uniform: i % 3 === 0 || i % 5 === 1 ? undefined : 0x6a7466, flag: i === 7 || i === 10 }); this.welcome.push(n);
      if (i === 4 || i === 5) { const k = new Kit(i); k.lathe([[0, -0.16], [0.17, -0.16], [0.20, -0.08], [0.215, 0], [0.20, 0.08], [0.17, 0.16], [0, 0.16]], { c: 0xa81812, r: 0.35, f: (a, b) => Math.abs(b) > 0.155 ? [1.4, 9, 9] : 1 }, 0, 0, 0, Math.PI / 2, 0, 0); const d = k.mesh(); d.position.set(0, -0.12, 0.27); n.s.chest.add(d); }
    }
    this.flags = [];
    for (const x of [-8, 8, -11.5, 11.5]) { const f = flagPole(7.5, false, 1.5); f.position.set(x, h(x, -78), -78); f.rotation.y = 0.4; this.add(f); this.flags.push(f); }
    const gate = archway('吴起镇', { w: 8.4 }); gate.position.set(0, h(0, -92), -92); this.add(gate); this.solidCircle(-4.2, -92, 0.6); this.solidCircle(4.2, -92, 0.6); for (const x of [-2.6, 2.6]) { const l = lantern(); l.position.set(x, h(0, -92) + 3.3, -92); l.scale.setScalar(1.3); this.add(l); }
    this.spawnPlayer(0, 60, Math.PI); this.rig.pitch = 0.10;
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
  tick(dt) { this.flags.forEach(f => f.userData.update(this.t)); }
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
