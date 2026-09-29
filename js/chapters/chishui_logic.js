// 四渡赤水：沙盘规则（纯逻辑，可在 node 中验证可解性）
export const NODES = {
  zunyi: { name: '遵义', x: 62, z: 22, side: 'E' },
  lsg: { name: '娄山关', x: 52, z: -6, side: 'E' },
  tongzi: { name: '桐梓', x: 44, z: -36, side: 'E' },
  tucheng: { name: '土城', x: 14, z: -30, side: 'E', ford: true },
  erlang: { name: '二郎滩', x: 10, z: -2, side: 'E', ford: true },
  renhuai: { name: '仁怀', x: 32, z: 14, side: 'E' },
  maotai: { name: '茅台', x: 12, z: 30, side: 'E', ford: true },
  yaxi: { name: '鸭溪', x: 48, z: 44, side: 'E' },
  dagu: { name: '打鼓新场', x: 28, z: 58, side: 'E' },
  wujiang: { name: '乌江渡口', x: 48, z: 76, side: 'E', goal: true },
  yuanhou: { name: '元厚', x: -14, z: -34, side: 'W', ford: true },
  xuyong: { name: '叙永', x: -46, z: -44, side: 'W' },
  zhaxi: { name: '扎西', x: -78, z: -14, side: 'W' },
  gulin: { name: '古蔺', x: -40, z: 8, side: 'W' },
  taiping: { name: '太平渡', x: -14, z: 0, side: 'W', ford: true },
  maotaiW: { name: '茅台西岸', x: -14, z: 34, side: 'W', ford: true },
  zhenxiong: { name: '镇雄', x: -70, z: 36, side: 'W' },
};
export const EDGES = [
  ['zunyi', 'lsg'], ['lsg', 'tongzi'], ['tongzi', 'tucheng'], ['tucheng', 'erlang'], ['erlang', 'renhuai'], ['renhuai', 'maotai'],
  ['renhuai', 'zunyi'], ['zunyi', 'yaxi'], ['yaxi', 'dagu'], ['dagu', 'wujiang'], ['renhuai', 'yaxi'], ['maotai', 'dagu'],
  ['yuanhou', 'xuyong'], ['xuyong', 'zhaxi'], ['zhaxi', 'gulin'], ['gulin', 'taiping'], ['gulin', 'maotaiW'], ['yuanhou', 'taiping'],
  ['taiping', 'maotaiW'], ['zhaxi', 'zhenxiong'], ['zhenxiong', 'maotaiW'], ['gulin', 'xuyong'],
  // 渡口
  ['tucheng', 'yuanhou', 'ford'], ['erlang', 'taiping', 'ford'], ['maotai', 'maotaiW', 'ford'],
];
const ADJ = {};
for (const k in NODES) ADJ[k] = [];
for (const [a, b] of EDGES) { ADJ[a].push(b); ADJ[b].push(a); }
export const adj = n => ADJ[n];
export const isFord = (a, b) => EDGES.some(e => e[2] === 'ford' && ((e[0] === a && e[1] === b) || (e[0] === b && e[1] === a)));

const E_SIDE = Object.keys(NODES).filter(k => NODES[k].side === 'E');
const W_SIDE = Object.keys(NODES).filter(k => NODES[k].side === 'W');
export const ENEMY_TYPES = {
  zyj: { name: '中央军', color: 0x2a3f7a, loss: 6000, morale: 14, every: 1 },
  cj: { name: '川军', color: 0x6a5a3a, loss: 4500, morale: 12, every: 1 },
  dj: { name: '滇军', color: 0x5a6a4a, loss: 3000, morale: 8, every: 2 },
  qj: { name: '黔军', color: 0x7a7a6a, loss: 900, morale: -10, every: 2, weak: true },
};
export function newState() {
  return {
    red: 'zunyi', seen: 'zunyi', troops: 37000, morale: 70, turn: 0, crossings: 0, forced: 2, over: null, lastBattle: null,
    enemies: [
      { id: 'z1', type: 'zyj', label: '中央军 周浑元纵队', node: 'dagu', zone: E_SIDE, alive: true },
      { id: 'z2', type: 'zyj', label: '中央军 吴奇伟纵队', node: 'wujiang', zone: E_SIDE, alive: true, guard: 'wujiang', guardR: 3 },
      { id: 'c1', type: 'cj', label: '川军 郭勋祺部', node: 'tongzi', zone: ['tongzi', 'lsg', 'tucheng', 'yuanhou', 'xuyong', 'zunyi', 'erlang', 'taiping'], alive: true },
      { id: 'c2', type: 'cj', label: '川军 潘文华部', node: 'xuyong', zone: W_SIDE, alive: true },
      { id: 'd1', type: 'dj', label: '滇军 孙渡部', node: 'zhenxiong', zone: W_SIDE, alive: true },
      { id: 'q1', type: 'qj', label: '黔军 王家烈部', node: 'renhuai', zone: ['renhuai', 'maotai', 'erlang', 'zunyi', 'lsg', 'yaxi'], alive: true },
    ],
  };
}
export function clone(s) { return { ...s, enemies: s.enemies.map(e => ({ ...e })) }; }

function bfs(from, allowed) {
  const dist = { [from]: 0 }, prev = {}, q = [from];
  while (q.length) { const n = q.shift(); for (const m of ADJ[n]) { if (allowed && !allowed.includes(m)) continue; if (dist[m] === undefined) { dist[m] = dist[n] + 1; prev[m] = n; q.push(m); } } }
  return { dist, prev };
}
const DIST = {}; for (const k in NODES) DIST[k] = bfs(k).dist;
export const dist = (a, b) => DIST[a][b] ?? 99;

/** 敌军本回合打算走向哪里（用于显示情报箭头，也用于实际移动） */
export function plan(s) {
  const occ = new Set(s.enemies.filter(e => e.alive).map(e => e.node));
  const moves = {};
  for (const e of s.enemies) {
    if (!e.alive) continue;
    const T = ENEMY_TYPES[e.type];
    if ((s.turn + 1) % T.every !== 0) { moves[e.id] = e.node; continue; }
    // 情报滞后：敌军扑向的是红军"上一回合"的位置
    const seen = s.seen;
    // 守备部队：红军靠近时死守渡口
    if (e.guard && dist(seen, e.guard) <= e.guardR) {
      if (e.node === e.guard) { moves[e.id] = e.node; continue; }
    }
    let target = e.node, best = 1e9;
    for (const n of e.zone) { const d = dist(n, seen) * 10 + dist(n, e.node) * 0.1; if (d < best) { best = d; target = n; } }
    if (e.guard && dist(seen, e.guard) <= e.guardR) target = e.guard;
    if (target === e.node) { moves[e.id] = e.node; continue; }
    const { prev } = bfs(e.node, e.zone);
    let step = target; if (prev[step] === undefined) { moves[e.id] = e.node; continue; }
    while (prev[step] !== e.node) step = prev[step];
    if (occ.has(step) && step !== s.red) step = e.node;
    else { occ.delete(e.node); occ.add(step); }
    moves[e.id] = step;
  }
  return moves;
}
function battle(s, e, attacker) {
  const T = ENEMY_TYPES[e.type];
  const moraleK = 1.3 - s.morale / 100 * 0.6;
  const loss = Math.round(T.loss * moraleK / 100) * 100;
  s.troops -= loss; s.morale = Math.max(0, Math.min(100, s.morale - T.morale));
  const res = { enemy: e, loss, win: !!T.weak, attacker };
  if (T.weak) e.alive = false;
  s.lastBattle = res;
  return res;
}
/** 红军行动：to 为相邻节点（或 null 表示原地休整）；forced 为急行军的第二步 */
export function redMove(s, to, to2 = null) {
  const ev = [];
  s.seen = s.red;
  const path = [to, to2].filter(Boolean);
  if (to2) { s.forced--; s.morale = Math.max(0, s.morale - 4); }
  if (!path.length) { s.morale = Math.min(100, s.morale + 6); ev.push({ type: 'rest' }); }
  for (const n of path) {
    if (!ADJ[s.red].includes(n)) return { error: '不相邻' };
    const foe = s.enemies.find(e => e.alive && e.node === n);
    if (foe) { const b = battle(s, foe, 'red'); ev.push({ type: 'battle', ...b }); if (!b.win) break; }
    if (isFord(s.red, n)) { s.crossings++; ev.push({ type: 'cross', n: s.crossings, at: NODES[n].side === 'W' ? NODES[s.red].name : NODES[n].name }); }
    s.red = n;
    if (NODES[n].goal) { s.over = 'win'; ev.push({ type: 'win' }); return { ev }; }
  }
  return { ev };
}
export function enemyTurn(s) {
  const ev = [];
  const moves = plan(s);
  s.turn++;
  for (const e of s.enemies) {
    if (!e.alive) continue;
    const to = moves[e.id];
    if (to === s.red || e.node === s.red) { const b = battle(s, e, 'enemy'); ev.push({ type: 'battle', ...b }); }
    else if (to !== e.node) { ev.push({ type: 'move', e, from: e.node, to }); e.node = to; }
  }
  if (s.troops < 20000) { s.over = 'lose'; ev.push({ type: 'lose', why: '兵力损失过大' }); }
  else if (ADJ[s.red].every(n => s.enemies.some(e => e.alive && e.node === n))) { s.over = 'lose'; ev.push({ type: 'lose', why: '被敌军四面合围' }); }
  else if (s.turn >= 24) { s.over = 'lose'; ev.push({ type: 'lose', why: '敌军完成了合围' }); }
  return ev;
}
