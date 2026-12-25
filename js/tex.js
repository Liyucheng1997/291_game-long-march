// 粒子等用到的小贴图
import { THREE, canvasTex, rng } from './core.js';
export const TEX = {};
export function texInit() {
  if (TEX.soft) return;
  const rad = (st) => canvasTex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); st.forEach(([p, a]) => r.addColorStop(p, `rgba(255,255,255,${a})`)); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
  TEX.glow = rad([[0, 1], [0.3, 0.6], [1, 0]]); TEX.soft = rad([[0, 0.9], [0.6, 0.35], [1, 0]]);
  // 烟团：多个软球叠加成蓬松的形状
  const R = rng(8); TEX.smoke = canvasTex(256, 256, (g) => { for (let i = 0; i < 46; i++) { const a = R() * 6.28, r = Math.sqrt(R()) * 74, x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r, s = 20 + R() * 34, q = g.createRadialGradient(x, y, 0, x, y, s); const v = 190 + R() * 65; q.addColorStop(0, `rgba(${v},${v},${v},.30)`); q.addColorStop(1, `rgba(${v},${v},${v},0)`); g.fillStyle = q; g.fillRect(0, 0, 256, 256); } });
  for (const k in TEX) TEX[k].userData.shared = true;
}
