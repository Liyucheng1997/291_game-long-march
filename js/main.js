// 主流程：标题 → 日记 → 关卡 → 结算 → 地图行军 → 下一关
import { THREE, renderer, scene, camera, composer, grade, input, clock, lockPointer, setEnv, sky, followShadow, adaptive, Q } from './core.js';
import { UI, wait } from './ui.js';
import { Audio, Music } from './audio.js';
import { FX } from './fx.js';
import { S, CHAPTERS } from './state.js';
import { TitleScene } from './title.js';
import { MapScreen } from './map.js';
import './testkit.js';
import { loadCache } from './cache.js';

FX.init(); FX.attach();

const QN = { high: '高', mid: '中', low: '低' };
/** 切换画质：分辨率与阴影立即生效，草木密度从下一章开始生效 */
function cycleQ(b) { const L = ['high', 'mid', 'low']; Q.set(L[(L.indexOf(Q.level) + 1) % 3]); b.textContent = '画质 · ' + QN[Q.level]; if (Game.playing) UI.toast('草木密度在进入下一章时生效'); }

const Game = window.G = {
  level: null, scene3d: null, chapterIndex: 0, paused: false, playing: false,
  async startChapter(i, restart = false) {
    this.chapterIndex = i;
    S.run.chapter = i; S.save();
    const meta = CHAPTERS[i];
    await UI.fade(1, 0.6);
    this.clearScene();
    UI.closeOverlay();
    const mod = await import(`./chapters/${meta.id}.js`);
    // 章首日记
    if (!restart && mod.diary) { await UI.fade(0, 0.3); Music.play(mod.music || 'calm'); await UI.diary(mod.diary(S), { stamp: meta.no }); await UI.fade(1, 0.3); }
    FX.reset();
    const T0 = performance.now(), tm = this.loadTimes = {}; const mark = (k) => { tm[k] = Math.round(performance.now() - T0); };
    const L = new mod.default(this, meta);
    this.level = L;
    L.build(); mark('build');
    UI.chapter(meta.no, meta.title, `${meta.date} · ${meta.place}`);
    // 预编译着色器，避免开场卡顿
    L.prewarm(); mark('prewarm');
    if (L.player?.pos) followShadow(L.player.pos);
    L.update?.(0.001); renderer.compile(scene, camera); mark('compile'); composer.render(); mark('render');
    input.enabled = true;
    UI.hud(true);
    this.playing = true;
    await UI.fade(0, 1.2);
    lockPointer(true);
    L.start?.();
  },
  clearScene() {
    if (this.level) { this.level.dispose(); this.level = null; }
    if (this.scene3d) { this.scene3d.dispose(); this.scene3d = null; }
    this.playing = false;
    UI.hud(false); UI.clearSubs();
  },
  async chapterDone(L, extra) {
    this.playing = false; lockPointer(false);
    await UI.fade(1, 1.2);
    UI.hud(false); UI.clearSubs();
    const i = this.chapterIndex;
    const meta = CHAPTERS[i];
    const mod = await import(`./chapters/${meta.id}.js`);
    S.run.chapter = i + 1; S.save();
    try { localStorage.setItem('changzheng_unlock', String(Math.max(+localStorage.getItem('changzheng_unlock') || 0, i + 1))); } catch (e) { }
    if (i === CHAPTERS.length - 1) { this.clearScene(); return this.ending(); }
    // 结算卡
    const lost = L.squad ? L.squad.list.filter(f => f.dead) : [];
    const o = UI.overlay(`<div class="ov-dark"><div class="card">
      <h2>${meta.title}</h2><div class="when">${meta.no} · 完成</div>
      ${mod.afterword ? `<p>${mod.afterword(S, L, extra)}</p>` : ''}
      ${lost.length ? `<div class="ros">${lost.map(f => `<div class="dead"><span>${f.m.name}${f.m.title ? '（' + f.m.title + '）' : ''}</span><b>${f.fate || '牺牲'}</b></div>`).join('')}</div>` : (L.squad ? '<p style="color:#9fbf80">全班都还在。</p>' : '')}
      <div class="center"><button class="btn red" id="goon">继续前进</button></div></div></div>`);
    await UI.fade(0, 0.8);
    await new Promise(r => o.querySelector('#goon').onclick = r);
    Audio.sfx('ui');
    this.clearScene();
    // 地图行军与事件
    await UI.fade(1, 0.4);
    UI.closeOverlay();
    const map = new MapScreen(this);
    await UI.fade(0, 0.6);
    await map.march(i, i + 1);
    map.dispose();
    this.startChapter(i + 1);
  },
  async ending() {
    const mod = await import('./chapters/wuqi.js');
    UI.closeOverlay();
    Music.play('hope');
    await UI.fade(0, 1.0);
    await mod.showEnding?.(this);
    await UI.fade(1, 0.6);
    this.showTitle();
  },
  async showTitle() {
    this.clearScene();
    lockPointer(false);
    this.scene3d = new TitleScene();
    Music.play('title');
    const unlocked = Math.max(S.unlocked?.() || 0, +(safeGet('changzheng_unlock') || 0));
    const hasSave = S.hasSave();
    const o = UI.overlay(`<div class="title"><div class="col">
      <h1>长<span>征</span></h1>
      <div class="sub">一个小兵的日记</div>
      <div class="date">1934.10 — 1935.10 · 二万五千里</div>
      <div class="menu">
        <button class="btn red" id="newgame">开始新的长征</button>
        ${hasSave && S.run && S.run.chapter > 0 && S.run.chapter < CHAPTERS.length ? `<button class="btn" id="cont">继续 · ${CHAPTERS[S.run.chapter].title}</button>` : ''}
        <button class="btn" id="chapters">选择章节</button>
        <button class="btn" id="help">操作说明</button>
        <button class="btn" id="quality">画质 · ${QN[Q.level] || '高'}</button>
      </div></div>
      <div class="foot">建议使用电脑版 Chrome / Edge，佩戴耳机 · 鼠标点击画面可锁定视角，Esc 暂停</div></div>`);
    UI.loaded();
    await UI.fade(0, 1.2);
    o.querySelector('#newgame').onclick = () => { Audio.init(); Audio.sfx('ui'); S.newRun(); this.prologue(); };
    o.querySelector('#cont')?.addEventListener('click', () => { Audio.init(); Audio.sfx('ui'); this.startChapter(S.run.chapter); });
    o.querySelector('#chapters').onclick = () => { Audio.init(); Audio.sfx('ui'); this.chapterSelect(unlocked); };
    o.querySelector('#quality').onclick = (e) => { Audio.init(); Audio.sfx('ui'); cycleQ(e.target); };
    o.querySelector('#help').onclick = () => { Audio.init(); Audio.sfx('ui'); this.help(() => this.showTitle()); };
    document.addEventListener('mousedown', () => Audio.init(), { once: true });
  },
  chapterSelect(unlocked) {
    const o = UI.overlay(`<div class="ov-dark"><h2 style="font-family:var(--kai);font-weight:400;font-size:34px;letter-spacing:8px;margin:0;color:#f3e7cf">选择章节</h2>
      <p style="color:#a89c86;font-size:13px;margin:6px 0 0">从中间章节开始时，战友与物资按历史大致情况设定</p>
      <div class="chap-grid">${CHAPTERS.map((c, i) => `<button data-i="${i}"><small>${c.no} · ${c.date}</small>${c.title}</button>`).join('')}</div>
      <div style="margin-top:22px"><button class="btn small" id="back">返回</button></div></div>`);
    o.querySelectorAll('.chap-grid button').forEach(b => b.onclick = () => {
      const i = +b.dataset.i; S.newRun();
      presetForChapter(i);
      this.startChapter(i);
    });
    o.querySelector('#back').onclick = () => this.showTitle();
  },
  help(back) {
    const o = UI.overlay(`<div class="ov-dark"><div class="help"><h2 style="font-family:var(--kai);font-weight:400;font-size:30px;letter-spacing:8px;text-align:center;color:#f3e7cf">操作说明</h2>
      <table>
      <tr><td><span class="kk">W</span><span class="kk">A</span><span class="kk">S</span><span class="kk">D</span></td><td>行走（方向相对镜头）</td></tr>
      <tr><td>鼠标</td><td>转动视角（点击画面锁定鼠标；未锁定时按住鼠标拖动）· 滚轮拉远拉近</td></tr>
      <tr><td><span class="kk">Shift</span></td><td>奔跑（消耗体力）</td></tr>
      <tr><td><span class="kk">空格</span></td><td>跳跃</td></tr>
      <tr><td><span class="kk">E</span></td><td>互动：扶起战友、背伤员、捡东西、说话（有的需要按住）</td></tr>
      <tr><td><span class="kk">Q</span></td><td>各章特殊动作（卧倒 / 探路 / 抱紧铁索……见右上角提示）</td></tr>
      <tr><td><span class="kk">Esc</span></td><td>暂停</td></tr>
      </table>
      <p>每一章的玩法都不一样：躲轰炸、在沙盘上调动部队、攀铁索、在风雪里保住体温、在草地里辨认泥沼和野菜、夜里攀上绝壁……</p>
      <p>你的"一班"会跟着你走。每一章都可能有人倒下——他们能不能走到陕北，取决于你。</p>
      <div style="text-align:center"><button class="btn" id="back">返回</button></div></div></div>`);
    o.querySelector('#back').onclick = back;
  },
  async prologue() {
    await UI.fade(1, 0.8);
    this.clearScene();
    Music.play('calm');
    await UI.fade(0, 0.3);
    await UI.diary([
      { head: '日记 · 第一页', date: '一九三四年十月', text: '我叫石根，江西于都人，今年十七。\n\n去年秋天报名当了红军。黄有才教我认字，他说：认了字，就要记日记，把走过的路都写下来。\n\n我问他：要走多远？\n他说：不知道。走到能停下来的地方。', fact: '1934年10月，由于第五次反"围剿"失利，中央红军主力8.6万余人被迫撤离中央革命根据地，开始战略转移——这就是后来的长征。' },
    ]);
    this.startChapter(0);
  },
  pause() {
    if (!this.playing || !this.level || this.level.done || this.level.failed || this.paused) return;
    this.paused = true; lockPointer(false);
    const o = UI.overlay(`<div class="ov-dark"><h2 style="font-family:var(--kai);font-weight:400;font-size:40px;letter-spacing:12px;color:#f3e7cf;margin:0 0 8px">暂 停</h2>
      <p style="color:#a89c86;margin:0 0 20px">${CHAPTERS[this.chapterIndex].no} · ${CHAPTERS[this.chapterIndex].title}</p>
      <button class="btn red" id="resume">继续</button>
      <button class="btn small" id="cp">回到检查点</button>
      <button class="btn small" id="restart">重新开始本章</button>
      <button class="btn small" id="help">操作说明</button>
      <button class="btn small" id="quality">画质 · ${QN[Q.level] || '高'}</button>
      <button class="btn small" id="title">回到标题</button></div>`);
    o.querySelector('#quality').onclick = (e) => cycleQ(e.target);
    o.querySelector('#resume').onclick = () => this.resume();
    o.querySelector('#cp').onclick = () => { this.resume(); this.level.restoreCheckpoint?.(); };
    o.querySelector('#restart').onclick = () => { this.paused = false; this.startChapter(this.chapterIndex, true); };
    o.querySelector('#help').onclick = () => this.help(() => { this.paused = false; this.pause(); });
    o.querySelector('#title').onclick = () => { this.paused = false; this.showTitle(); };
  },
  resume() { UI.closeOverlay(); this.paused = false; lockPointer(true); clock.getDelta(); },
};

function safeGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }

/** 从中间章节开始时的历史化设定 */
export function presetForChapter(i) {
  const r = S.run;
  const losses = [[], [], ['liu'], ['liu'], ['liu', 'zhao'], ['liu', 'zhao'], ['liu', 'zhao', 'zhou'], ['liu', 'zhao', 'zhou']][i] || [];
  const fates = { liu: '1934年11月 牺牲于湘江', zhao: '1935年5月 牺牲于大渡河畔', zhou: '1935年8月 牺牲于草地' };
  for (const id of losses) S.kill(id, fates[id]);
  r.food = [60, 55, 50, 45, 40, 30, 25, 40][i]; r.morale = [70, 60, 55, 70, 65, 55, 60, 80][i];
  r.chapter = i; S.save();
}

/* ---------------- 主循环 ---------------- */
window.addEventListener('keydown', e => {
  if (e.code === 'Escape' && Game.playing) { if (Game.paused) Game.resume(); else Game.pause(); }
  if (e.code === 'KeyN' && e.shiftKey && Game.level && Game.playing && !Game.paused) Game.level.complete();
});
document.addEventListener('pointerlockchange', () => {
  if (!document.pointerLockElement && input.wantLock && Game.playing && !Game.paused && Game.level && !Game.level.done && !Game.level.failed && !Game.level.noPauseOnUnlock) {
    // 浏览器退出指针锁定（通常是按了 Esc）
    setTimeout(() => { if (!document.pointerLockElement && Game.playing && !Game.paused) Game.pause(); }, 50);
  }
});

function frame() {
  requestAnimationFrame(frame);
  const raw = clock.getDelta(); let dt = Math.min(raw, 0.05); if (Game.playing && !Game.paused) adaptive(raw);
  grade.uniforms.uTime.value += dt;
  if (Game.level && Game.playing && !Game.paused) Game.level.update(dt);
  else if (Game.scene3d) Game.scene3d.update(dt);
  composer.render();
  input.endFrame();
}

// 调试：?ch=3 直接进入章节
(async () => {
  const q = new URLSearchParams(location.search);
  await loadCache();
  if (q.has('ch')) {
    const i = +q.get('ch'); S.newRun(); presetForChapter(i); UI.loaded();
    Game.startChapter(i, q.has('nodiary'));
  } else if (q.has('viewer')) {
    const { Viewer } = await import('./viewer.js'); UI.loaded(); Game.scene3d = new Viewer(q.get('viewer')); window.V = Game.scene3d;
  } else if (q.has('map')) {
    S.newRun(); UI.loaded(); const mp = new MapScreen(Game); await mp.march(+q.get('map'), +q.get('map') + 1); mp.dispose();
  } else {
    S.load();
    Game.showTitle();
  }
  frame();
})();
