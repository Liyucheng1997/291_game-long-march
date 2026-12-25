// 画布贴图：旗帜、标语、对联、牌匾
import { THREE, canvasTex, rng } from './core.js';
const F = {}; const KAI = '"KaiTi","STKaiti","楷体",serif', SONG = '"SimSun","STSong","宋体",serif', HEI = '"SimHei","Microsoft YaHei",sans-serif';
export function star2d(g, cx, cy, R, r) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r : R; g.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); } g.closePath(); }
function weave(g, w, h, a = 0.10, seed = 3) { const R = rng(seed); for (let y = 0; y < h; y += 2) { g.fillStyle = `rgba(0,0,0,${R() * a})`; g.fillRect(0, y, w, 1); } for (let x = 0; x < w; x += 2) { g.fillStyle = `rgba(0,0,0,${R() * a})`; g.fillRect(x, 0, 1, h); } for (let i = 0; i < 40; i++) { const x = R() * w, y = R() * h, r = 30 + R() * 120, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(40,20,0,${R() * 0.10})`); q.addColorStop(1, 'rgba(40,20,0,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); } }
function hammerSickle(g, x, y, s) {
  g.save(); g.translate(x, y); g.scale(s, s); g.rotate(0);
  // 镰刀：弯刃 + 柄
  g.beginPath(); g.moveTo(-26, -62); g.bezierCurveTo(40, -70, 78, -10, 48, 34); g.bezierCurveTo(26, 66, -14, 62, -40, 44); g.lineTo(-30, 30); g.bezierCurveTo(-6, 44, 22, 42, 34, 16); g.bezierCurveTo(50, -18, 20, -52, -26, -62); g.closePath(); g.fill();
  g.save(); g.translate(-44, 48); g.rotate(0.78); g.fillRect(-7, -4, 14, 40); g.restore();
  // 锤子
  g.save(); g.rotate(-0.78); g.fillRect(-7, -40, 14, 104); g.fillRect(-30, -60, 60, 26); g.restore(); g.restore();
}
export function flagTex(type) {
  return F[type] ??= canvasTex(1024, 672, (g, w, h) => {
    if (type === 'red') { g.fillStyle = '#a81015'; g.fillRect(0, 0, w, h); g.fillStyle = '#e8b62c'; star2d(g, 330, 290, 150, 60); g.fill(); g.fillStyle = '#1b1510'; hammerSickle(g, 330, 300, 0.82); g.fillStyle = '#e8dfc8'; g.fillRect(0, 0, 74, h); g.fillStyle = '#1c1712'; g.font = `44px ${KAI}`; g.textAlign = 'center'; [...'中国工农红军第一方面军'].forEach((c, i) => g.fillText(c, 37, 62 + i * 56)); }
    else if (type === 'plain') { g.fillStyle = '#a81015'; g.fillRect(0, 0, w, h); }
    else if (type === 'cross') { g.fillStyle = '#ddd6c4'; g.fillRect(0, 0, w, h); g.fillStyle = '#a81015'; g.fillRect(w / 2 - 70, h / 2 - 210, 140, 420); g.fillRect(w / 2 - 210, h / 2 - 70, 420, 140); }
    else { g.fillStyle = '#a81a1c'; g.fillRect(0, 0, w, h); g.fillStyle = '#16286a'; g.fillRect(0, 0, w / 2, h / 2); sun12(g, w / 4, h / 4, 130, 70); }
    weave(g, w, h);
  });
}
export function sun12(g, x, y, R, r) { g.fillStyle = '#e8e6de'; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, b = 0.19; g.beginPath(); g.moveTo(x + Math.cos(a) * R, y + Math.sin(a) * R); g.lineTo(x + Math.cos(a + b) * r * 1.12, y + Math.sin(a + b) * r * 1.12); g.lineTo(x + Math.cos(a - b) * r * 1.12, y + Math.sin(a - b) * r * 1.12); g.fill(); } g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
/** 刷在墙上的字（透明底，边缘斑驳） */
export function wallText(text, { color = '#8a1512', size = 190, vertical = false, font = HEI, wear = 0.5, seed = 5, bg = null } = {}) {
  const n = [...text].length, w = vertical ? size * 1.3 : size * 1.12 * n, h = vertical ? size * 1.12 * n : size * 1.3;
  const t = canvasTex(Math.ceil(w), Math.ceil(h), (g) => {
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); } g.fillStyle = color; g.font = `bold ${size}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; const R = rng(seed);
    [...text].forEach((c, i) => { g.save(); vertical ? g.translate(w / 2, (i + 0.5) * size * 1.12) : g.translate((i + 0.5) * size * 1.12, h / 2); g.rotate((R() - 0.5) * 0.03); g.fillText(c, 0, 0); g.restore(); });
    g.globalCompositeOperation = bg ? 'source-over' : 'destination-out'; for (let i = 0; i < w * h / 900 * wear; i++) { g.fillStyle = bg ? `rgba(60,30,10,${R() * 0.14})` : `rgba(0,0,0,${R() * 0.75})`; const s = 1 + R() * R() * 13; g.beginPath(); g.ellipse(R() * w, R() * h, s, s * (0.3 + R()), R() * 3, 0, 7); g.fill(); }
  }); t.userData.aspect = w / h; return t;
}
export function decal(tex, height, o = {}) { const m = new THREE.Mesh(new THREE.PlaneGeometry(height * tex.userData.aspect, height), new THREE.MeshStandardMaterial({ map: tex, transparent: !o.opaque, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: o.side ?? THREE.FrontSide })); m.receiveShadow = true; return m; }
export { KAI, SONG, HEI };
