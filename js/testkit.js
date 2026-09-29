// 调试辅助：在控制台模拟按键 / 传送
export const T = {
  down(k) { window.dispatchEvent(new KeyboardEvent('keydown', { code: k })); },
  up(k) { window.dispatchEvent(new KeyboardEvent('keyup', { code: k })); },
  async press(k, ms = 60) { this.down(k); await new Promise(r => setTimeout(r, ms)); this.up(k); },
  tp(x, z) { const L = window.G.level; L.player.place(x, z, L.player.yaw); L.rig.snap(L.player.pos, L.player.yaw); },
};
window.T = T;
