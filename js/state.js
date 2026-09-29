// 游戏状态：一个班的战友、物资、存档
export const CHAPTERS = [
  { id: 'yudu', no: '序章', title: '于都河', date: '1934年10月17日', place: '江西 · 于都', node: 1 },
  { id: 'xiangjiang', no: '第一章', title: '血战湘江', date: '1934年11月30日', place: '广西 · 全州 凤凰嘴', node: 6 },
  { id: 'chishui', no: '第二章', title: '四渡赤水', date: '1935年1月—3月', place: '黔北 · 川南', node: 13 },
  { id: 'luding', no: '第三章', title: '飞夺泸定桥', date: '1935年5月29日', place: '四川 · 泸定', node: 21 },
  { id: 'jiajin', no: '第四章', title: '翻越夹金山', date: '1935年6月12日', place: '四川 · 宝兴', node: 23 },
  { id: 'caodi', no: '第五章', title: '过草地', date: '1935年8月21日', place: '川西北 · 松潘草地', node: 26 },
  { id: 'lazikou', no: '第六章', title: '突破腊子口', date: '1935年9月17日', place: '甘肃 · 迭部', node: 29 },
  { id: 'wuqi', no: '终章', title: '吴起镇', date: '1935年10月19日', place: '陕北 · 吴起镇', node: 33 },
];

export const SQUAD_BASE = [
  { id: 'zhou', name: '周德胜', title: '老班长', age: 41, home: '江西兴国', bio: '1930年参加红军，打过五次反"围剿"。话不多，腰里别着一根针弯成的鱼钩。', seed: 11, uniform: 0x5a6566 },
  { id: 'liu', name: '刘满仓', title: '', age: 26, home: '江西瑞金', bio: '挑夫出身，一根扁担能挑一百多斤。饭量大，笑声也大。', seed: 23 },
  { id: 'chen', name: '陈水生', title: '小司号员', age: 15, home: '福建长汀', bio: '全班年纪最小，号吹得响亮。总说到了陕北要吃一碗白米饭。', seed: 37, scale: 0.86 },
  { id: 'huang', name: '黄有才', title: '文书', age: 22, home: '湖南浏阳', bio: '读过三年私塾，行军路上教大家认字。你的日记就是他教会你写的。', seed: 41 },
  { id: 'zhao', name: '赵铁牛', title: '机枪手', age: 24, home: '江西宁都', bio: '背着全班唯一一挺轻机枪，嗓门粗，心细。', seed: 53 },
  { id: 'he', name: '何春生', title: '', age: 18, home: '江西于都', bio: '你的同村发小，和你同一天报名参军。', seed: 67 },
];

const KEY = 'changzheng_save_v2';
export const S = {
  run: null,
  newRun(diff = 'normal') {
    this.run = {
      diff, chapter: 0,
      squad: SQUAD_BASE.map(m => ({ ...m, alive: true, hp: 100, fate: null })),
      food: 60, morale: 70, medicine: 2, ammo: 40,
      stats: { saved: 0, deaths: 0, shared: 0, rescued: 0, time: 0 },
      flags: {},
      log: [],
    };
    this.save();
  },
  alive() { return this.run.squad.filter(m => m.alive); },
  member(id) { return this.run.squad.find(m => m.id === id); },
  kill(id, fate) { const m = this.member(id); if (m && m.alive) { m.alive = false; m.hp = 0; m.fate = fate; this.run.log.push(`${m.name}：${fate}`); } },
  add(k, v) { this.run[k] = Math.max(0, Math.min(k === 'food' || k === 'morale' ? 100 : 999, this.run[k] + v)); },
  save() { try { localStorage.setItem(KEY, JSON.stringify({ run: this.run, unlocked: this.unlocked() })); } catch (e) { } },
  load() { try { const d = JSON.parse(localStorage.getItem(KEY)); if (d?.run) { this.run = d.run; return true; } } catch (e) { } return false; },
  unlocked() { try { const d = JSON.parse(localStorage.getItem(KEY)); return Math.max(d?.unlocked ?? 0, this.run?.chapter ?? 0); } catch (e) { return this.run?.chapter ?? 0; } },
  hasSave() { try { return !!JSON.parse(localStorage.getItem(KEY))?.run; } catch (e) { return false; } },
};
