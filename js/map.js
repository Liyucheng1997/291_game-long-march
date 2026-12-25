// 行军地图：章节之间沿路线行军，并处理一次路上的事件抉择
import { UI, wait } from './ui.js';
import { Audio, Music } from './audio.js';
import { S, CHAPTERS } from './state.js';
import { fbm, ridged, rng } from './core.js';

// 真实经纬度（东经，北纬）
const STOPS = [
  [115.4, 25.95, '于都'], [111.05, 25.95, '湘江'], [109.8, 26.2, '通道'], [106.95, 27.7, '遵义'], [106.1, 28.05, '赤水'],
  [102.4, 26.3, '金沙江'], [102.23, 29.92, '泸定'], [102.7, 30.87, '夹金山'], [102.95, 33.0, '草地'], [103.9, 34.1, '腊子口'], [108.2, 36.9, '吴起'],
];
// 站点之间的行军折线（示意）
const VIA = { 0: [[113.7, 25.5], [112.4, 25.6]], 1: [], 2: [[108.6, 26.5], [107.6, 27.2]], 3: [], 4: [[106.6, 27.0], [105.6, 26.0], [103.9, 25.6], [103.0, 25.9]], 5: [[102.3, 27.4], [102.2, 28.6], [102.2, 29.3]], 6: [[102.6, 30.3]], 7: [[102.3, 31.6], [102.6, 32.3]], 8: [[103.3, 33.6]], 9: [[104.4, 34.7], [105.6, 35.4], [106.4, 35.9], [107.2, 36.5]] };
const RIVERS = [
  ['长 江', 3.4, [[97, 33.4], [98.9, 31.6], [99.1, 29.6], [99.4, 27.6], [100.2, 26.8], [100.9, 26.1], [102.4, 26.25], [102.9, 27.2], [104, 28.4], [104.7, 28.8], [105.6, 28.9], [106.55, 29.55], [107.8, 30.1], [108.6, 30.9], [110.2, 31.05], [111.3, 30.6], [112.4, 29.8], [113.3, 29.5], [114.3, 30.55], [115.2, 30.0], [116.1, 29.75], [117.4, 30.7], [118.5, 31.6], [120, 32.1], [121.8, 31.5]]],
  ['黄 河', 3.2, [[96.8, 34.9], [99.2, 33.9], [101.4, 33.5], [102.4, 33.5], [101.6, 34.2], [100.4, 35.1], [101.2, 35.9], [103.2, 36.0], [104.3, 36.5], [105.4, 37.5], [106.3, 38.3], [106.8, 39.6]]], ['', 3.2, [[111.2, 39.6], [110.8, 38.2], [110.45, 36.8], [110.6, 35.6], [110.3, 34.65], [111.8, 34.9], [113.6, 34.9], [115, 35.4], [117, 36.7], [119.1, 37.8]]],
  ['大渡河', 1.7, [[101.9, 32.4], [102.05, 31.2], [102.2, 29.9], [102.3, 29.25], [103.7, 29.5], [104.6, 28.8]]], ['', 1.6, [[105.0, 27.75], [105.8, 27.75], [106.35, 27.85], [106.0, 28.4], [105.8, 28.85]]], ['乌 江', 1.8, [[105.2, 26.7], [106.5, 27.1], [107.5, 27.6], [108.3, 28.5], [107.8, 29.3], [107.4, 29.75]]], ['湘 江', 1.8, [[110.6, 25.4], [111.1, 26.0], [112.2, 26.5], [112.7, 27.4], [112.95, 28.4], [113.1, 29.3]]], ['', 1.8, [[115.4, 25.95], [114.9, 25.9], [114.9, 27.1], [115.7, 28.3], [116.1, 29.3]]], ['', 1.6, [[104.2, 34.2], [106.1, 32.9], [106.1, 31.0], [106.55, 29.55]]],
];
const LAT0 = 38.6, LAT1 = 23.2, LONC = 107.4, KX = Math.cos(31 * Math.PI / 180);
const bell = (v, c, w) => Math.exp(-((v - c) * (v - c)) / (w * w)), sst = (a, b, v) => { let t = (v - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
function elev(lon, lat) {
  const edge = 103.6 - (lat < 29 ? (29 - lat) * 0.55 : 0) + (lat > 33.5 ? (lat - 33.5) * -0.35 : 0) + (fbm(lat * 1.3, 4) - 0.5) * 1.2; let e = 0.10 + 0.85 * sst(edge + 0.6, edge - 1.4, lon);
  e += 0.34 * sst(111.5, 107.5, lon) * sst(29.4, 27.8, lat) * sst(23, 25, lat); e += 0.42 * bell(lat, 33.8 - (lon - 108) * 0.03, 0.75) * sst(112.6, 110, lon) + 0.28 * bell(lat, 32.0, 0.7) * sst(111, 109, lon) * sst(105, 106.5, lon); e += 0.24 * sst(34.8, 36, lat) * sst(114, 110.5, lon); e += 0.22 * bell(lat, 25.3 + (lon - 112) * 0.12, 0.8) * sst(109, 110.5, lon) + 0.24 * bell(lon - (lat - 27) * 0.7, 117.2, 0.8) * sst(31, 29, lat) + 0.15 * bell(lon, 114.1, 0.6) * bell(lat, 27.2, 1.6) + 0.2 * bell(lon, 113.6, 0.9) * sst(35, 36.5, lat);
  e *= 1 - 0.85 * bell(lon, 105.3, 1.7) * bell(lat, 30.4, 1.35); return e;
}
let relief = null;
/** 山势晕渲底图（只算一次） */
function bakeRelief(W, H) {
  const w = 760, h = Math.round(w * H / W), cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d'), im = c.createImageData(w, h), Z = new Float32Array((w + 1) * (h + 1)), s = (LAT0 - LAT1) / h;
  for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) { const lon = LONC + (i - w / 2) * s / KX, lat = LAT0 - j * s, e = elev(lon, lat), wx = fbm(lon * 0.9 + 3, lat * 0.9, 4) * 1.6, wy = fbm(lon * 0.9, lat * 0.9 + 8, 4) * 1.6, u = (lon * 0.83 + lat * 0.56) * 1.25 + wx, v = (lat * 0.83 - lon * 0.56) * 1.25 + wy; let a = 0.5, q = 0, tt = 0, px = u, py = v; for (let o = 0; o < 6; o++) { q += a * (1 - Math.abs(fbm(px, py, 1) * 2 - 1)); tt += a; a *= 0.52; const nx = px * 1.62 + py * 1.18 + 1.7; py = py * 1.62 - px * 1.18 + 4.3; px = nx; } Z[j * (w + 1) + i] = e * 0.75 + q / tt * (0.05 + e * 0.60); }
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = j * (w + 1) + i, z = Z[k], dx = (Z[k + 1] - z) * 26, dy = (Z[k + w + 1] - z) * 26, l = 1 / Math.hypot(dx, dy, 1), sh = Math.max(0, (-dx * -0.62 - dy * -0.62 + 0.48) * l) * 1.25, t = Math.min(1, z / 1.05), lon = LONC + (i - w / 2) * s / KX, lat = LAT0 - j * s;
    let r = 196 + t * 14, g = 186 - t * 22, b = 142 - t * 38; const sn = sst(1.06, 1.34, z) * 0.85; r += (236 - r) * sn; g += (232 - g) * sn; b += (222 - b) * sn; const q = 0.42 + 0.62 * Math.min(1.25, sh); r *= q; g *= q; b *= q * 0.98;
    const sea = Math.max(sst(0.0, 0.5, lon - (121.6 - Math.max(0, 30.5 - lat) * 0.72 - Math.max(0, 25 - lat) * 2.4) + (fbm(lat * 3, 1) - 0.5) * 0.7), sst(0, 0.4, lon - 119.6 - Math.max(0, lat - 36.6) * -0.5) * (lat > 34.6 ? 1 : 0)); r += (150 - r) * sea; g += (160 - g) * sea; b += (150 - b) * sea; const n = (fbm(i * 0.9, j * 0.9, 2) - 0.5) * 16, st = (fbm(i * 0.012 + 3, j * 0.012, 4) - 0.5) * 34; const p = (j * w + i) * 4; im.data[p] = r + n + st; im.data[p + 1] = g + n + st * 0.9; im.data[p + 2] = b + n + st * 0.7; im.data[p + 3] = 255;
  }
  c.putImageData(im, 0, 0); return cv;
}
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
  pt(s) { const W = this.cv.width, H = this.cv.height, k = H / (LAT0 - LAT1); return [W / 2 + (s[0] - LONC) * KX * k, (LAT0 - s[1]) * k]; }
  /** 两站之间的折线点 */
  leg(i) { return [STOPS[i], ...(VIA[i] || []), STOPS[i + 1]].map(p => this.pt(p)); }
  base() {
    const W = this.cv.width, H = this.cv.height, r = this.r; if (this.bg && this.bg.width === W && this.bg.height === H) return this.bg;
    if (!relief || Math.abs(relief.a - W / H) > 0.01) { relief = bakeRelief(W, H); relief.a = W / H; }
    const b = this.bg = document.createElement('canvas'); b.width = W; b.height = H; const c = b.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(relief, 0, 0, W, H);
    const curve = (P) => { c.beginPath(); P.forEach((p, i) => { if (!i) c.moveTo(...p); else if (i < P.length - 1) c.quadraticCurveTo(...p, (p[0] + P[i + 1][0]) / 2, (p[1] + P[i + 1][1]) / 2); else c.lineTo(...p); }); };
    c.lineCap = c.lineJoin = 'round'; for (const [name, w, L] of RIVERS) { const P = L.map(p => this.pt(p)); c.strokeStyle = 'rgba(236,226,196,.55)'; c.lineWidth = (w + 2) * r; curve(P); c.stroke(); c.strokeStyle = '#4c7078'; c.lineWidth = w * r; curve(P); c.stroke(); if (name) { const m = P[Math.floor(P.length * (name === '长 江' ? 0.72 : name === '黄 河' ? 0.45 : 0.5))]; c.font = `italic ${14 * r}px KaiTi, STKaiti, serif`; c.fillStyle = '#2c4a52'; c.textAlign = 'center'; c.fillText(name, m[0] + 6 * r, m[1] - 9 * r); } }
    // 省区与地貌名
    const lab = (t, lon, lat, z, col = 'rgba(48,28,10,.72)') => { const p = this.pt([lon, lat]); c.font = `${z * r}px KaiTi, STKaiti, serif`; c.fillStyle = col; c.textAlign = 'center'; c.fillText(t, ...p); };
    for (const [t, a, d] of [['江 西', 116.2, 27.6], ['湖 南', 111.7, 27.9], ['广 西', 108.6, 24.3], ['贵 州', 107.9, 26.75], ['云 南', 101.5, 24.7], ['四 川', 104.9, 30.7], ['西 康', 100.3, 30.2], ['甘 肃', 105.0, 35.6], ['陕 西', 108.9, 34.4], ['青 海', 98.6, 35.7], ['湖 北', 112.6, 31.4]]) lab(t, a, d, 25); for (const [t, a, d] of [['大雪山', 101.4, 29.4], ['松潘草地', 104.2, 33.0], ['秦 岭', 107.2, 33.55], ['南 岭', 112.7, 24.9], ['六盘山', 106.9, 35.4]]) lab(t, a, d, 14, 'rgba(70,40,16,.62)');
    // 纸张：折痕、污渍、暗角、边框
    for (const f of [1 / 3, 2 / 3]) for (const v of [0, 1]) { const g = v ? c.createLinearGradient(W * f - 16 * r, 0, W * f + 16 * r, 0) : c.createLinearGradient(0, H * f - 16 * r, 0, H * f + 16 * r); g.addColorStop(0, 'rgba(40,24,8,0)'); g.addColorStop(0.49, 'rgba(40,24,8,.20)'); g.addColorStop(0.51, 'rgba(255,244,214,.20)'); g.addColorStop(1, 'rgba(255,244,214,0)'); c.fillStyle = g; v ? c.fillRect(W * f - 16 * r, 0, 32 * r, H) : c.fillRect(0, H * f - 16 * r, W, 32 * r); }
    const R = rng(4); for (let i = 0; i < 9; i++) { const x = R() * W, y = R() * H, q = (60 + R() * 190) * r, g = c.createRadialGradient(x, y, q * 0.2, x, y, q); g.addColorStop(0, 'rgba(90,54,18,.10)'); g.addColorStop(0.92, 'rgba(90,54,18,.12)'); g.addColorStop(1, 'rgba(90,54,18,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H); }
    const v = c.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, W * 0.66); v.addColorStop(0, 'rgba(30,16,6,0)'); v.addColorStop(1, 'rgba(30,16,6,.62)'); c.fillStyle = v; c.fillRect(0, 0, W, H); c.strokeStyle = 'rgba(50,28,10,.65)'; c.lineWidth = 3 * r; c.strokeRect(16 * r, 16 * r, W - 32 * r, H - 32 * r); c.lineWidth = 1 * r; c.strokeRect(22 * r, 22 * r, W - 44 * r, H - 44 * r);
    // 图名与指北针
    c.save(); c.translate(50 * r, 52 * r); c.fillStyle = 'rgba(238,224,190,.86)'; c.fillRect(0, 0, 74 * r, 372 * r); c.strokeStyle = '#4a2c12'; c.lineWidth = 2 * r; c.strokeRect(5 * r, 5 * r, 64 * r, 362 * r); c.fillStyle = '#2a1a0c'; c.font = `${33 * r}px KaiTi, STKaiti, serif`; c.textAlign = 'center'; [...'中央红军长征图'].forEach((t, i) => c.fillText(t, 37 * r, (46 + i * 42) * r)); c.fillStyle = '#a81418'; c.fillRect(19 * r, 322 * r, 36 * r, 36 * r); c.fillStyle = '#f0e2c4'; c.font = `${15 * r}px KaiTi, STKaiti, serif`; c.fillText('一九', 37 * r, 337 * r); c.fillText('三四', 37 * r, 353 * r); c.restore();
    c.save(); c.translate(W - 92 * r, H - 104 * r); c.strokeStyle = c.fillStyle = 'rgba(50,28,10,.8)'; c.lineWidth = 1.4 * r; c.beginPath(); c.arc(0, 0, 36 * r, 0, 7); c.stroke(); for (let i = 0; i < 8; i++) { c.save(); c.rotate(i * Math.PI / 4); c.beginPath(); c.moveTo(0, -(i % 2 ? 26 : 46) * r); c.lineTo(6 * r, -7 * r); c.lineTo(0, 0); c.fill(); c.beginPath(); c.moveTo(0, -(i % 2 ? 26 : 46) * r); c.lineTo(-6 * r, -7 * r); c.lineTo(0, 0); c.stroke(); c.restore(); } c.font = `${20 * r}px KaiTi, STKaiti, serif`; c.textAlign = 'center'; c.fillText('北', 0, -52 * r); c.restore(); return b;
  }
  draw(prog = null, from = 0, to = 0) {
    const c = this.cv.getContext('2d'), r = this.r; c.setLineDash([]); c.drawImage(this.base(), 0, 0); c.lineCap = c.lineJoin = 'round';
    const pts = (a, b) => { let P = []; for (let i = a; i < b; i++) { const L = this.leg(i); P = P.concat(i > a ? L.slice(1) : L); } return P; };
    // 沿折线取前 f 部分，返回末端与方向
    const cut = (P, f) => { let L = 0; const d = []; for (let i = 1; i < P.length; i++) { const q = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); d.push(q); L += q; } let t = L * f; const o = [P[0]]; for (let i = 0; i < d.length; i++) { if (t >= d[i]) { o.push(P[i + 1]); t -= d[i]; } else { const k = t / d[i]; o.push([P[i][0] + (P[i + 1][0] - P[i][0]) * k, P[i][1] + (P[i + 1][1] - P[i][1]) * k]); break; } } return o; };
    const brush = (P) => { if (P.length < 2) return; for (const [w, col] of [[9, 'rgba(255,236,200,.38)'], [6, '#8c0f13'], [3.6, '#c8201f']]) { c.lineWidth = w * r; c.strokeStyle = col; c.beginPath(); P.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.stroke(); } };
    c.setLineDash([3 * r, 10 * r]); c.strokeStyle = 'rgba(90,20,12,.60)'; c.lineWidth = 3 * r; c.beginPath(); pts(from, STOPS.length - 1).forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.stroke(); c.setLineDash([]);
    if (from > 0) brush(pts(0, from)); let tip = this.pt(STOPS[from]); if (prog !== null && to > from) { const P = cut(pts(from, to), prog * prog * (3 - 2 * prog)); brush(P); tip = P[P.length - 1]; }
    STOPS.forEach((s, i) => { const [x, y] = this.pt(s), done = i <= from || (prog === 1 && i <= to); c.fillStyle = '#efe0bc'; c.beginPath(); c.arc(x, y, 8 * r, 0, 7); c.fill(); c.fillStyle = done ? '#b3161b' : '#5a4430'; c.beginPath(); c.arc(x, y, 5.2 * r, 0, 7); c.fill(); const L = [0, 0, 1, 0, 1, 0, 1, 0, 1, 1, 0][i] ? -1 : 1, up = [1, 1, 0, 1, -1.3, 0, 0, 0, 0, 0, 1][i]; c.font = `${20 * r}px KaiTi, STKaiti, serif`; c.textAlign = L > 0 ? 'left' : 'right'; const tx = x + L * 13 * r, ty = y + (7 - up * -12) * r; c.lineWidth = 4.5 * r; c.strokeStyle = 'rgba(240,226,190,.88)'; c.strokeText(s[2], tx, ty); c.fillStyle = done ? '#7a0c10' : '#2a1a0c'; c.fillText(s[2], tx, ty); });
    if (prog !== null) { // 行军的红旗
      const [x, y] = tip, t = performance.now() / 1000, g = c.createRadialGradient(x, y, 0, x, y, 34 * r); g.addColorStop(0, 'rgba(200,30,20,.45)'); g.addColorStop(1, 'rgba(200,30,20,0)'); c.fillStyle = g; c.fillRect(x - 40 * r, y - 40 * r, 80 * r, 80 * r); c.strokeStyle = '#3a2210'; c.lineWidth = 3 * r; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 2 * r, y - 52 * r); c.stroke(); c.fillStyle = '#c01418'; c.beginPath(); c.moveTo(x + 2 * r, y - 52 * r); for (let i = 0; i <= 10; i++) c.lineTo(x + (2 + i * 3.8) * r, y - (52 - Math.sin(t * 6 - i * 0.7) * 2.4 * i / 10) * r); for (let i = 10; i >= 0; i--) c.lineTo(x + (2 + i * 3.8) * r, y - (27 - Math.sin(t * 6 - i * 0.7) * 2.4 * i / 10) * r); c.fill(); c.fillStyle = '#f0c040'; c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = (i % 2 ? 2.6 : 6.4) * r; c.lineTo(x + 13 * r + Math.cos(a) * q, y - 40 * r + Math.sin(a) * q); } c.fill();
    }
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
