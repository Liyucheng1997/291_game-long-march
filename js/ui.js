// 界面：HUD、字幕、提示、横幅、日记、面板
import { THREE, camera } from './core.js';
import { Audio } from './audio.js';

const $ = id => document.getElementById(id);
const wait = ms => new Promise(r => setTimeout(r, ms));
export { wait };

export const UI = {
  hud(on) { $('hud').classList.toggle('on', on); if (!on) { this.prompt(null); $('marker').style.display = 'none'; } },
  chapter(no, title, sub) { $('chapNo').textContent = no; $('chapTitle').textContent = title; $('chapSub').textContent = sub; },
  objective(text, sub = '') {
    const o = $('objective');
    if (!text) { o.style.opacity = 0; return; }
    o.style.opacity = 1;
    if ($('objText').textContent !== text) { o.classList.remove('flash'); void o.offsetWidth; o.classList.add('flash'); Audio.sfx('ui'); }
    $('objText').textContent = text; $('objSub').textContent = sub;
  },
  objSub(sub) { $('objSub').textContent = sub; },
  _mv: new THREE.Vector3(),
  marker(pos, label = '') {
    const m = $('marker');
    if (!pos) { m.style.display = 'none'; return; }
    const v = this._mv.copy(pos).project(camera);
    const W = innerWidth, H = innerHeight;
    let x = (v.x * 0.5 + 0.5) * W, y = (-v.y * 0.5 + 0.5) * H;
    const behind = v.z > 1;
    if (behind) { x = W - x; y = H - 40; }
    const pad = 50;
    const off = behind || x < pad || x > W - pad || y < 80 || y > H - pad;
    x = Math.min(W - pad, Math.max(pad, x)); y = Math.min(H - pad, Math.max(80, y));
    m.style.display = 'flex'; m.style.left = x + 'px'; m.style.top = y + 'px';
    m.style.opacity = off ? 0.75 : 1;
    m.querySelector('span').textContent = label;
  },
  meters(list) {
    const el = $('meters');
    const key = list.map(m => m.id).join();
    if (el.dataset.key !== key) {
      el.dataset.key = key;
      el.innerHTML = list.map(m => `<div class="meter" id="mt_${m.id}"><div class="l"><span>${m.label}</span><em></em></div><div class="t"><div class="g"></div><div class="f" style="background:${m.color}"></div></div></div>`).join('');
    }
    for (const m of list) {
      const d = $('mt_' + m.id); if (!d) continue;
      const p = Math.max(0, Math.min(100, m.value / (m.max || 100) * 100));
      d.querySelector('.f').style.width = p + '%'; d.querySelector('.g').style.width = p + '%';
      d.querySelector('em').textContent = m.text ?? Math.round(m.value);
      d.classList.toggle('warn', !!m.warn);
    }
  },
  squad(list) {
    const html = '<div class="h">一班</div>' + list.map(f => {
      const st = f.dead ? 'dead' : f.down ? 'down' : '';
      return `<div class="m ${st}">${f.tag ? `<small style="color:#e0b25a">${f.tag}</small>` : ''}<span>${f.name}</span><i><b style="width:${f.dead ? 0 : Math.max(0, f.hp)}%"></b></i></div>`;
    }).join('');
    if ($('squad').innerHTML !== html) $('squad').innerHTML = html;
  },
  special(html) { if ($('special').innerHTML !== html) $('special').innerHTML = html; },
  prompt(text, prog = 0, key = 'E') {
    const p = $('prompt');
    if (!text) { p.style.display = 'none'; return; }
    p.style.display = 'flex'; p.querySelector('span').textContent = text; p.querySelector('kbd').textContent = key;
    p.querySelector('.fg').style.strokeDashoffset = 100.5 * (1 - prog);
  },
  hint(html) { $('hint').innerHTML = html || ''; $('hint').style.opacity = html ? 1 : 0; },
  cross(on) { $('cross').style.display = on ? 'block' : 'none'; },
  _subQ: Promise.resolve(),
  say(name, text, dur) {
    dur = dur ?? Math.max(2.2, text.length * 0.16);
    const el = document.createElement('div');
    el.innerHTML = (name ? `<b>${name}</b>` : '') + text;
    const box = $('subs');
    box.appendChild(el);
    while (box.children.length > 2) box.firstChild.remove();
    setTimeout(() => { el.classList.add('fade'); setTimeout(() => el.remove(), 600); }, dur * 1000);
    return wait(dur * 1000);
  },
  clearSubs() { $('subs').innerHTML = ''; },
  toast(text, bad = false) {
    const el = document.createElement('div'); el.textContent = text; if (bad) el.className = 'bad';
    $('toasts').appendChild(el);
    setTimeout(() => { el.style.opacity = 0; setTimeout(() => el.remove(), 600); }, 2600);
  },
  async banner(small, title, sub, dur = 3.6) {
    const b = $('banner'); b.querySelector('small').textContent = small; b.querySelector('h1').textContent = title; b.querySelector('p').textContent = sub;
    b.classList.add('on'); await wait(dur * 1000); b.classList.remove('on');
  },
  fade(v, dur = 0.8) { const f = $('fade'); f.style.transition = `opacity ${dur}s`; f.style.opacity = v; return wait(dur * 1000); },
  overlay(html) { const o = $('overlay'); o.innerHTML = html; o.classList.add('on'); return o; },
  closeOverlay() { const o = $('overlay'); o.classList.remove('on'); o.innerHTML = ''; },
  loaded() { $('loading').classList.add('hide'); },

  /** 日记：逐字书写，可点击加速；pages: [{head, date, text, fact}] */
  diary(pages, { stamp } = {}) {
    return new Promise(async (resolve) => {
      for (let i = 0; i < pages.length; i++) {
        const pg = pages[i];
        const o = this.overlay(`<div class="ov-dark"><div class="paper">${stamp && i === 0 ? `<div class="stamp">${stamp}</div>` : ''}
          <div class="head"><b>${pg.head || '日记'}</b><span>${pg.date || ''}</span></div>
          <div class="body"></div>${pg.fact ? `<div class="fact">${pg.fact}</div>` : ''}<div class="next" style="display:none">点击继续 ▸</div></div></div>`);
        Audio.sfx('page');
        const body = o.querySelector('.body'), next = o.querySelector('.next'), fact = o.querySelector('.fact');
        let skip = false, done = false;
        const click = () => { if (!done) skip = true; else o.dispatchEvent(new Event('go')); };
        o.addEventListener('click', click);
        const key = e => { if (e.code === 'Space' || e.code === 'Enter') click(); };
        window.addEventListener('keydown', key);
        const txt = pg.text;
        for (let k = 0; k <= txt.length; k++) {
          if (skip) { body.textContent = txt; break; }
          body.innerHTML = escapeHtml(txt.slice(0, k)) + '<span class="caret"></span>';
          const ch = txt[k - 1];
          if (k % 2 === 0) Audio.sfx('pen');
          await wait(ch === '。' || ch === '\n' ? 260 : ch === '，' ? 120 : 42);
        }
        body.textContent = txt; done = true;
        if (fact) fact.classList.add('on');
        next.style.display = 'block';
        await new Promise(r => o.addEventListener('go', r, { once: true }));
        window.removeEventListener('keydown', key);
      }
      this.closeOverlay();
      resolve();
    });
  },
};
function escapeHtml(s) { return s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])); }
