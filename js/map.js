// 行军地图：章节之间沿路线行军，并处理一次路上的事件抉择
import { UI, wait } from './ui.js';
import { Audio, Music } from './audio.js';
import { S, CHAPTERS } from './state.js';

// 归一化坐标（0-1），自南向北的示意路线
const STOPS = [
  [0.60, 0.88, '于都'], [0.54, 0.82, '湘江'], [0.44, 0.78, '通道'], [0.40, 0.70, '遵义'], [0.36, 0.68, '赤水'],
  [0.30, 0.72, '金沙江'], [0.26, 0.62, '泸定'], [0.24, 0.55, '夹金山'], [0.28, 0.44, '草地'], [0.36, 0.36, '腊子口'], [0.50, 0.24, '吴起'],
];
const CH_STOP = [0, 1, 4, 6, 7, 8, 9, 10];
const EVENTS = [
  { title: '老乡的门板', text: '离开于都的第三天，队伍在村口停下。一位老乡指着自家的大门说："拿去吧，架桥、抬伤员都用得着。"', choices: [['收下门板，向他鞠躬', '抬担架方便了　士气 +4', { morale: 4 }], ['留下几个铜板，请他收着', '粮食 -2　士气 +6', { food: -2, morale: 6 }]] },
  { title: '通道会议', text: '突破湘江后，队伍在通道停下开会。是继续北上湘西，还是转向敌人力量薄弱的贵州？争论到深夜。', choices: [['转兵贵州', '正确的决定。粮食 +6　士气 +8', { food: 6, morale: 8 }], ['听听战士们的想法', '大家很受触动　士气 +5', { morale: 5 }]] },
  { title: '金沙江边的船夫', text: '四渡赤水之后，红军巧渡金沙江。渡口只有七条小船，三万人要渡过江去。船工们日夜不停地摆渡。', choices: [['让伤员和体弱的先渡', '全班恢复体力　士气 +6', { morale: 6, heal: 20 }], ['抢时间，按建制轮流渡', '快速渡江　粮食 +3', { food: 3 }]] },
  { title: '雪山脚下', text: '前面是终年积雪的夹金山。山下的老乡说，六月天里上山，没有棉衣就是送命。', choices: [['拿出最后一点钱，向老乡买姜和辣椒', '粮食 -4　防寒 +', { food: -4, morale: 4, heal: 10 }], ['把自己的单衣缝厚一点', '士气 +3', { morale: 3 }]] },
  { title: '会师之后', text: '与红四方面军会师的喜悦还没散去，前面的路又摆在眼前：北面是一望无际的草地。', choices: [['多带青稞，能带多少带多少', '粮食 +10　行军变慢', { food: 10 }], ['轻装快走，缩短路程', '士气 +4', { morale: 4 }]] },
  { title: '班佑的炊烟', text: '走出草地，战士们躺在地上不愿起来。老乡端来了热腾腾的青稞饼。', choices: [['把饼分给最瘦的战友', '全班恢复　士气 +8', { morale: 8, heal: 25 }], ['留一半，路上还长', '粮食 +6', { food: 6 }]] },
  { title: '哈达铺的旧报纸', text: '在甘南的哈达铺，你们从一张旧报纸上读到：陕北有一块红色根据地，红军正在那里。队伍沸腾了。', choices: [['把消息告诉全班', '士气 +10', { morale: 10 }], ['先藏起来，等到了再说', '士气 +4', { morale: 4 }]] },
];

export class MapScreen {
  constructor(game) {
    this.game = game;
    const w = this.w = document.createElement('div'); w.id = 'mapwrap';
    w.innerHTML = '<canvas></canvas><div class="side"></div><div class="tip"></div>';
    document.body.appendChild(w);
    this.cv = w.querySelector('canvas'); this.side = w.querySelector('.side');
    this.fit();
    this.onResize = () => this.fit(); window.addEventListener('resize', this.onResize);
    this.upto = 0; this.raf = null; this.pos = null;
    this.draw();
  }
  fit() { const r = devicePixelRatio || 1; this.cv.width = innerWidth * r; this.cv.height = innerHeight * r; this.r = r; this.draw?.(); }
  pt(s) { const W = this.cv.width, H = this.cv.height; const S0 = Math.min(W, H * 1.4); return [W * 0.12 + s[0] * (W * 0.7), H * 0.06 + s[1] * (H * 0.88)]; }
  draw(prog = null, from = 0, to = 0) {
    const c = this.cv.getContext('2d'), W = this.cv.width, H = this.cv.height, r = this.r;
    c.clearRect(0, 0, W, H);
    const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#d9c8a0'); g.addColorStop(1, '#bfa878'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    // 纸张纹理
    for (let i = 0; i < 1400; i++) { c.fillStyle = `rgba(90,60,20,${Math.random() * 0.05})`; c.fillRect(Math.random() * W, Math.random() * H, 2 + Math.random() * 30 * r, 1 + Math.random() * 2 * r); }
    // 山脉与河流的示意
    c.strokeStyle = 'rgba(70,90,110,.45)'; c.lineWidth = 5 * r; c.lineCap = 'round';
    for (const line of [[[0.70, 0.98], [0.62, 0.7], [0.56, 0.45], [0.62, 0.2], [0.7, 0.05]], [[0.30, 0.98], [0.34, 0.8], [0.48, 0.72], [0.62, 0.66], [0.9, 0.5]]]) { c.beginPath(); line.forEach((p, i) => { const [x, y] = this.pt(p); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke(); }
    c.fillStyle = 'rgba(90,70,50,.35)';
    for (let i = 0; i < 40; i++) { const [x, y] = this.pt([0.05 + Math.random() * 0.3, 0.3 + Math.random() * 0.4]); c.beginPath(); c.moveTo(x - 12 * r, y + 8 * r); c.lineTo(x, y - 12 * r); c.lineTo(x + 12 * r, y + 8 * r); c.fill(); }
    // 已走过的路线
    c.lineWidth = 4 * r; c.strokeStyle = '#b3161b';
    const drawTo = (a, b, f) => { c.beginPath(); const p0 = this.pt(STOPS[a]); c.moveTo(p0[0], p0[1]); for (let i = a + 1; i <= b; i++) { const p = this.pt(STOPS[i]); const pp = this.pt(STOPS[i - 1]); const t = i === b ? f : 1; c.lineTo(pp[0] + (p[0] - pp[0]) * t, pp[1] + (p[1] - pp[1]) * t); } c.stroke(); };
    c.setLineDash([]);
    if (from > 0) drawTo(0, from, 1);
    // 未走的：虚线
    c.setLineDash([6 * r, 8 * r]); c.strokeStyle = 'rgba(70,40,20,.5)'; c.lineWidth = 3 * r; c.beginPath();
    STOPS.forEach((s, i) => { const [x, y] = this.pt(s); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke(); c.setLineDash([]);
    c.strokeStyle = '#b3161b'; c.lineWidth = 4 * r;
    if (prog !== null) drawTo(from, to, prog);
    // 地名
    c.font = `${17 * r}px KaiTi, STKaiti, serif`; c.textAlign = 'center';
    STOPS.forEach((s, i) => { const [x, y] = this.pt(s); c.fillStyle = i <= from ? '#b3161b' : '#4a3a28'; c.beginPath(); c.arc(x, y, 5 * r, 0, 7); c.fill(); c.fillStyle = '#2a2017'; c.fillText(s[2], x + (i % 2 ? 34 : -34) * r, y + 5 * r); });
    // 行军小旗
    if (prog !== null) { const a = this.pt(STOPS[from]), b = this.pt(STOPS[to]); const x = a[0] + (b[0] - a[0]) * prog, y = a[1] + (b[1] - a[1]) * prog; c.fillStyle = '#5a3a1a'; c.fillRect(x - 1 * r, y - 26 * r, 2 * r, 26 * r); c.fillStyle = '#b3161b'; c.fillRect(x + 1 * r, y - 26 * r, 16 * r, 10 * r); }
    c.fillStyle = 'rgba(60,40,20,.7)'; c.font = `${34 * r}px KaiTi, STKaiti, serif`; c.textAlign = 'left'; c.fillText('中央红军长征示意图', W * 0.05, H * 0.08);
  }
  async march(i, next) {
    // i: 刚完成的章节序号；下一章为 next
    const a = CH_STOP[i], b = CH_STOP[next] ?? STOPS.length - 1;
    const mc = CHAPTERS[i], nc = CHAPTERS[next];
    Music.play('calm');
    const R = S.run;
    this.side.innerHTML = `<h3>${nc ? nc.title : '吴起镇'}</h3><div class="d">${nc?.date || ''}</div><div class="r"><span>粮食 <b>${R.food}</b></span><span>士气 <b>${R.morale}</b></span><span>在队 <b>${S.alive().length}</b> 人</span><span>${nc?.place || ''}</span></div>`;
    this.w.querySelector('.tip').textContent = '一路向北。';
    const T = 4200, t0 = performance.now();
    await new Promise(res => { const step = () => { const p = Math.min(1, (performance.now() - t0) / T); this.draw(p, a, b); if (p < 1) this.raf = requestAnimationFrame(step); else res(); }; step(); });
    this.draw(1, a, b);
    Audio.sfx('page');
    const ev = EVENTS[Math.min(i, EVENTS.length - 1)];
    const o = UI.overlay(`<div class="ov-dark" style="background:rgba(10,6,3,.55)"><div class="card"><h2>${ev.title}</h2><div class="when">${mc.title} → ${nc?.title || '吴起'}</div><p>${ev.text}</p>
      <div class="choices">${ev.choices.map((c, k) => `<button class="choice" data-k="${k}">${c[0]}<small>${c[1]}</small></button>`).join('')}</div></div></div>`);
    const k = await new Promise(r => o.querySelectorAll('.choice').forEach(b2 => b2.onclick = () => r(+b2.dataset.k)));
    Audio.sfx('good');
    const eff = ev.choices[k][2];
    if (eff.food) S.add('food', eff.food); if (eff.morale) S.add('morale', eff.morale);
    if (eff.heal) for (const m of S.alive()) m.hp = Math.min(100, m.hp + eff.heal);
    S.save();
    UI.closeOverlay();
    await wait(200);
  }
  dispose() { cancelAnimationFrame(this.raf); window.removeEventListener('resize', this.onResize); this.w.remove(); }
}
