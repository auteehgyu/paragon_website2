{
'use strict';

/* ---------- Config ---------- */
const API = 'https://bjhrsslozxogkzewlshg.supabase.co/rest/v1/rpc/';
const KEY = 'sb_publishable_uEsqf-XBx_u-d17dTPdTmA_qv-ahyiF'; // public (publishable) key
const BATCH = 50; // questions fetched at a time (the whole set is loaded up front)
const TIMES = [[15, '15 sec'], [30, '30 sec'], [60, '1 min'], [120, '2 min'], [300, '5 min'], [0, '∞ No limit']]; // 0 = no clock
const DIFFS = [[1, 'Basic'], [2, 'Familiar'], [3, 'Challenging'], [4, 'Advanced'], [5, 'Exceptional']];
const TIME_LABEL = Object.fromEntries(TIMES);
const DIFF_LABEL = Object.fromEntries(DIFFS);

/* ---------- Helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const fmt = (n) => Number(n).toLocaleString('en-GB');

// Builds elements with text only (never HTML), so database text can't inject markup.
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) el.append(kid);
  return el;
};

const ICON = {
  arrow: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  up: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M8 13V3M4 7l4-4 4 4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  down: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M8 3v10M4 9l4 4 4-4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  check: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  flag: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3.5 14V2.5M3.5 3h8l-1.6 2.8L11.5 8.5h-8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>'
};
const icon = (name) => {
  const t = document.createElement('template');
  t.innerHTML = ICON[name];
  return t.content.firstChild;
};
const pips = (n) => h('span', { class: 'pips', 'aria-hidden': 'true' }, [1, 2, 3, 4, 5].map((i) => h('i', { class: i <= n ? 'on' : '' })));
const clock = (s) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
const norm = (s) => String(s).toLowerCase().replace(/[.,'"!?;:()\-]/g, '').replace(/\s+/g, ' ').trim();

async function rpc(fn, body) {
  const r = await fetch(API + fn, {
    method: 'POST',
    headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {})
  });
  if (!r.ok) throw new Error('Request failed (' + r.status + ')');
  return r.json();
}

/* ---------- Sound effects ----------
   All sounds are made in the browser (Web Audio), so there are no audio files to load.
   Browsers only allow sound after the first tap or key press, which is when this starts. */
const Sound = (() => {
  let ctx = null, master = null, on = true;
  try { on = localStorage.getItem('paragon-sound') !== 'off'; } catch (e) {}
  const ensure = () => {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!on || !AC) return null;
    if (!ctx) {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  };
  const tone = (freq, t, dur, o = {}) => {
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.gain || 0.15, t + (o.attack || 0.006));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(master);
    osc.start(t); osc.stop(t + dur + 0.03);
  };
  const noise = (t, dur, o = {}) => {
    const n = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = buf;
    f.type = o.filter || 'lowpass';
    f.frequency.setValueAtTime(o.from || 1800, t);
    f.frequency.exponentialRampToValueAtTime(o.to || 120, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.gain || 0.3, t + (o.attack || 0.01));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t); src.stop(t + dur + 0.02);
  };
  const bell = (freq, t, dur, gain) => {
    tone(freq, t, dur, { gain });
    tone(freq * 2.01, t, dur * 0.6, { gain: gain * 0.35 });
    tone(freq * 3, t, dur * 0.3, { type: 'triangle', gain: gain * 0.12 });
  };
  const lib = {
    tap: (t) => tone(520, t, 0.06, { type: 'triangle', gain: 0.1, to: 380 }),                 // any button
    select: (t) => tone(680, t, 0.07, { gain: 0.1, to: 900 }),                                 // choosing an option
    correct: (t) => { bell(659.25, t, 0.35, 0.16); bell(987.77, t + 0.09, 0.5, 0.16); },
    great: (t) => { bell(659.25, t, 0.3, 0.16); bell(830.61, t + 0.08, 0.3, 0.16); bell(1318.51, t + 0.16, 0.6, 0.17); },
    paragon: (t) => {                                                                          // thunder, then a rising chime
      noise(t, 0.09, { filter: 'highpass', from: 2500, to: 900, gain: 0.5, attack: 0.002 });
      noise(t + 0.03, 1.5, { from: 1100, to: 70, gain: 0.55, attack: 0.02 });
      tone(95, t + 0.02, 0.9, { gain: 0.35, to: 38 });
      noise(t + 0.42, 0.07, { filter: 'highpass', from: 3000, to: 1200, gain: 0.3, attack: 0.002 });
      [659.25, 830.61, 987.77, 1318.51, 1661.22].forEach((f, i) => bell(f, t + 0.16 + i * 0.075, 0.75, 0.15));
      tone(2637.02, t + 0.58, 0.9, { gain: 0.05 });
    },
    wrong: (t) => { tone(220, t, 0.22, { type: 'triangle', gain: 0.17, to: 185 }); tone(164.81, t + 0.14, 0.34, { type: 'triangle', gain: 0.17, to: 130 }); },
    skip: (t) => tone(440, t, 0.18, { gain: 0.1, to: 250 }),
    timeout: (t) => { tone(196, t, 0.13, { type: 'square', gain: 0.05 }); tone(196, t + 0.19, 0.3, { type: 'square', gain: 0.05, to: 147 }); }
  };
  return {
    get on() { return on; },
    set(v) { on = !!v; try { localStorage.setItem('paragon-sound', on ? 'on' : 'off'); } catch (e) {} },
    play(name) {
      if (!on || !lib[name]) return;
      if (window.__sfxLog) window.__sfxLog.push(name);
      try { const c = ensure(); if (c) lib[name](c.currentTime + 0.005); } catch (e) {}
    }
  };
})();

const soundToggles = $$('.sound-toggle');
const paintSound = () => soundToggles.forEach((b) => {
  const label = Sound.on ? 'Sound on' : 'Sound off';
  b.setAttribute('aria-pressed', String(Sound.on));
  // Icon buttons keep their pixel icons: only the label changes.
  const lbl = b.querySelector('.lbl');
  if (lbl) lbl.textContent = label; else if (b.querySelector('svg')) b.setAttribute('aria-label', label); else b.textContent = label;
});
paintSound();
soundToggles.forEach((b) => b.addEventListener('click', () => {
  Sound.set(!Sound.on);
  paintSound();
  Sound.play('select');
}));
// Every button and link makes a soft tap; choosing an option makes a brighter one.
document.addEventListener('click', (ev) => {
  const el = ev.target.closest && ev.target.closest('button, a[href], [role=button]');
  if (!el || el.disabled || el.classList.contains('sound-toggle')) return;
  Sound.play(el.matches('.opt, .chip, .cat, .modeopt, .step') ? 'select' : 'tap');
}, true);
document.addEventListener('change', (ev) => { if (ev.target.matches && ev.target.matches('select')) Sound.play('select'); }, true);

/* ---------- Themes ----------
   Four looks, chosen from the Theme tab. Palace is the default (no attribute on <html>). */
const root = document.documentElement;
const THEMES = [
  ['palace', 'Day sky', 'Blue sky, navy halls', 'linear-gradient(135deg,#A9DCF2 50%,#0B1428 50%)'],
  ['obsidian', 'Night', 'Stars over the palace', 'linear-gradient(135deg,#1A1640 50%,#FF5C8A 50%)'],
  ['emerald', 'Emerald', 'Green dusk, mint glow', 'linear-gradient(135deg,#1D5A48 50%,#4CF0B0 50%)'],
  ['sapphire', 'Sapphire', 'Deep blue, bright pink', 'linear-gradient(135deg,#2440A8 50%,#FF6FB0 50%)']
];
const toggles = $$('.theme-toggle');
const curTheme = () => root.dataset.theme || 'palace';
let themeMenu = null;
const closeThemes = () => {
  if (!themeMenu) return;
  themeMenu.remove();
  themeMenu = null;
  toggles.forEach((b) => b.setAttribute('aria-expanded', 'false'));
};
const applyTheme = (t) => {
  if (t === 'palace' || !THEMES.some((x) => x[0] === t)) delete root.dataset.theme; else root.dataset.theme = t;
  try { localStorage.setItem('paragon-theme', curTheme()); } catch (e) {}
};
function openThemes(btn) {
  closeThemes();
  themeMenu = h('div', { class: 'theme-menu', role: 'menu', 'aria-label': 'Theme' }, h('p', { text: 'Choose a theme' }),
    THEMES.map(([id, name, desc, sw]) => {
      const on = curTheme() === id;
      const item = h('button', { class: 'tm-item', type: 'button', role: 'menuitemradio', 'aria-checked': String(on), 'data-theme-id': id },
        h('span', { class: 'sw', style: 'background:' + sw }), h('span', {}, h('b', { text: name }), h('small', { text: desc })),
        on && h('span', { class: 'on', text: '✓', 'aria-hidden': 'true' }));
      item.addEventListener('click', () => { applyTheme(id); closeThemes(); btn.focus(); });
      return item;
    }));
  document.body.append(themeMenu);
  const r = btn.getBoundingClientRect();
  themeMenu.style.top = r.bottom + window.scrollY + 8 + 'px';
  themeMenu.style.left = Math.max(12, Math.min(r.left + window.scrollX, window.scrollX + root.clientWidth - themeMenu.offsetWidth - 12)) + 'px';
  btn.setAttribute('aria-expanded', 'true');
  const cur = themeMenu.querySelector('[aria-checked=true]');
  if (cur) cur.focus({ preventScroll: true });
}
toggles.forEach((b) => b.addEventListener('click', (ev) => { ev.stopPropagation(); if (themeMenu) closeThemes(); else openThemes(b); }));
document.addEventListener('click', (ev) => { if (themeMenu && !themeMenu.contains(ev.target)) closeThemes(); });
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') closeThemes(); });

/* ---------- Toast + "coming soon" ---------- */
const toastEl = $('.toast');
let toastTimer;
const toast = (msg) => {
  toastEl.textContent = msg;
  toastEl.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('on'), 2600);
};
const copyText = (text, okMsg) => {
  try { navigator.clipboard.writeText(text).then(() => toast(okMsg), () => toast(text)); } catch (e) { toast(text); }
};
document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-soon]');
  if (!el) return;
  ev.preventDefault();
  toast(el.dataset.soon);
});
document.addEventListener('keydown', (ev) => {
  if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches && ev.target.matches('.card.locked')) {
    ev.preventDefault();
    toast(ev.target.dataset.soon);
  }
});

/* ---------- Solo setup ----------
   Two modes:
   - classic: you choose how many questions (5–20); each question has its own clock.
   - attack:  one clock for the whole round; answer as many as you can.
   - survival: three lives, 20 seconds a question, harder every five correct answers.
   The Daily challenge (the same ten questions for everyone) starts straight from the lobby. */
const MODES = [
  ['classic', 'Classic', 'Choose how many questions to play. Each question has its own clock.'],
  ['attack', 'Time attack', 'One clock for the whole round. Answer as many as you can before it runs out.'],
  ['survival', 'Survival', 'Three lives, 20 seconds a question. It gets harder every five correct answers.']
];
const MODE_LABEL = { classic: 'Classic', attack: 'Time attack', survival: 'Survival', daily: 'Daily challenge' };
const MIN_Q = 5, MAX_Q = 20;
const settings = { mode: 'classic', count: 10, qtime: 60, rtime: 60, mtime: 60, adv: 'first', end: 'points', target: 500, cats: new Set(), diffs: new Set([1]) };
// Your last choices are remembered on this device.
try {
  const sv = JSON.parse(localStorage.getItem('paragon-settings') || 'null');
  if (sv && typeof sv === 'object') {
    if (['classic', 'attack', 'survival'].includes(sv.mode)) settings.mode = sv.mode;
    if (sv.count >= 5 && sv.count <= 20) settings.count = Math.round(sv.count);
    for (const k of ['qtime', 'rtime', 'mtime']) if ([0, 15, 30, 60, 120, 300].includes(sv[k])) settings[k] = sv[k];
    if (!settings.mtime) settings.mtime = 60;
    if (sv.adv === 'first' || sv.adv === 'all') settings.adv = sv.adv;
    if (sv.end === 'points' || sv.end === 'questions') settings.end = sv.end;
    if ([300, 500, 1000].includes(sv.target)) settings.target = sv.target;
    if (Array.isArray(sv.cats)) sv.cats.slice(0, 40).forEach((c) => settings.cats.add(String(c)));
    if (Array.isArray(sv.diffs) && sv.diffs.length) {
      settings.diffs.clear();
      sv.diffs.forEach((d) => { if (d >= 1 && d <= 5) settings.diffs.add(Number(d)); });
      if (!settings.diffs.size) settings.diffs.add(1);
    }
  }
} catch (e) {}
const saveSettings = () => {
  try { localStorage.setItem('paragon-settings', JSON.stringify(Object.assign({}, settings, { cats: [...settings.cats], diffs: [...settings.diffs] }))); } catch (e) {}
};
// The same setup screen serves Solo, Host room (private) and Create public room.
let intent = 'solo';
const INTENTS = {
  solo: { eyebrow: 'Solo · Your room', title: 'Set up your room', go: 'Enter game room', back: ['#casual', 'Casual lobby'],
    lede: 'Pick a mode, then choose at least one category and one difficulty. Pick several to mix them.' },
  host: { eyebrow: 'Host room · Private', title: 'Host a room', go: 'Create room', back: ['#casual', 'Casual lobby'],
    lede: 'Set the rules, then share the room code with friends. Everyone sees the same question at the same time.' },
  public: { eyebrow: 'Public room · Open to all', title: 'Create a public room', go: 'Create public room', back: ['#public', 'Public rooms'],
    lede: 'Set the rules. Your room appears in the Public rooms list for anyone to join.' }
};
const ADVANCE = [
  ['first', 'First correct answer', 'The question changes as soon as someone answers correctly. Only that player scores.'],
  ['all', 'Everyone answers', 'The question changes once everyone has answered. Faster answers score more.']
];
const ENDS = [
  ['points', 'Points target', 'The first player to reach the target wins.'],
  ['questions', 'All questions', 'Play a set number of questions. The highest score wins.']
];
const TARGETS = [300, 500, 1000];
const curTime = () => (intent !== 'solo' ? settings.mtime : settings.mode === 'classic' ? settings.qtime : settings.rtime);
let cats = null;
let catsState = 'idle';
let catsTouched = false;
const catsEl = $('#cats');
const confirmBtn = $('#confirm');
const allBtn = $('#all-cats');

const available = () => {
  let n = 0;
  const every = intent === 'solo' && settings.mode === 'survival';   // Survival uses every level
  for (const c of cats || []) {
    if (!settings.cats.has(c.topic)) continue;
    if (every) { n += Number(c.total) || 0; continue; }
    for (const d of settings.diffs) n += Number((c.by_difficulty || {})[d] || 0);
  }
  return n;
};

var diffUI = null;   // difficulty chips, built further down; sync() keeps their pressed state in step
function sync() {
  const nC = settings.cats.size, nD = settings.diffs.size;
  const allDiffs = nD === DIFFS.length;
  if (diffUI) {
    diffUI.chips.forEach((b, i) => b.setAttribute('aria-pressed', String(settings.diffs.has(DIFFS[i][0]))));
    diffUI.random.setAttribute('aria-pressed', String(allDiffs));
  }
  const n = available();
  const rooms = intent !== 'solo';
  const classic = settings.mode === 'classic';
  const surv = !rooms && settings.mode === 'survival';
  const t = curTime();
  const I = INTENTS[intent];
  $('#setup-eyebrow').textContent = I.eyebrow;
  $('#solo-title').textContent = I.title;
  $('#setup-lede').textContent = I.lede;
  $('#confirm-label').textContent = surv ? 'Start the run' : I.go;
  $('#setup-back').setAttribute('href', I.back[0]);
  $('#setup-back-l').textContent = I.back[1];
  $('#e-cats').hidden = !(catsTouched && nC === 0);
  $('#e-diff').hidden = nD > 0 || surv;
  $('#f-name').hidden = !rooms;
  $('#f-mode').hidden = rooms;
  $('#f-advance').hidden = !rooms;
  $('#f-end').hidden = !rooms;
  $('#targets').hidden = settings.end !== 'points';
  $('#f-count').hidden = rooms ? settings.end !== 'questions' : !classic;
  $('#f-time').hidden = surv;
  $('#f-diff').hidden = surv;
  $('#t-title').textContent = rooms || classic ? 'Time per question' : 'Round clock';
  $('#t-hint').textContent = rooms ? 'When it runs out, the question changes for everyone.'
    : classic ? 'Each question has its own clock. Choose ∞ to play without one.'
    : 'One clock for the whole round: answer as many questions as you can before it runs out. Choose ∞ to play until you press Finish.';
  modeBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(MODES[i][0] === settings.mode)));
  advBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(ADVANCE[i][0] === settings.adv)));
  endBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(ENDS[i][0] === settings.end)));
  targetChips.forEach((b, i) => b.setAttribute('aria-pressed', String(TARGETS[i] === settings.target)));
  timeChips.forEach((b, i) => { b.hidden = rooms && TIMES[i][0] === 0; b.setAttribute('aria-pressed', String(TIMES[i][0] === t)); });
  $('#q-num').textContent = String(settings.count);
  $('#q-range').value = String(settings.count);
  $('#q-less').disabled = settings.count <= MIN_Q;
  $('#q-more').disabled = settings.count >= MAX_Q;

  $('#s-mode').textContent = rooms ? (settings.adv === 'first' ? 'First correct answer' : 'Everyone answers') : MODE_LABEL[settings.mode];
  $('#s-cats').textContent = nC ? [...settings.cats].sort().join(', ') : 'None chosen';
  $('#s-count-l').textContent = rooms ? 'Game ends' : 'Questions';
  $('#s-count').textContent = rooms
    ? (settings.end === 'points' ? 'First to ' + fmt(settings.target) + ' points' : 'After ' + settings.count + ' questions')
    : surv ? 'Until three misses'
    : classic ? (n > 0 && n < settings.count ? n + ' (all that match)' : settings.count + ' questions')
    : (t ? 'As many as you can' : 'Until you press Finish');
  $('#s-time').textContent = surv ? '20 sec per question' : t ? TIME_LABEL[t] + (rooms || classic ? ' per question' : ' on the clock') : 'No time limit';
  const diffs = DIFFS.filter(([v]) => settings.diffs.has(v)).map(([v, l]) => v + ' · ' + l);
  $('#s-diff').textContent = surv ? 'Rises from level 1 to 5' : allDiffs ? 'Random · all 5 levels' : diffs.length ? diffs.join(', ') : 'None chosen';
  let note;
  if (catsState !== 'ready') note = 'Loading categories…';
  else if (rooms && !nameOk()) note = 'Enter your name to continue.';
  else if (!nC) note = 'Choose at least one category to continue.';
  else if (!nD && !surv) note = 'Choose at least one difficulty.';
  else if (!n) note = 'No questions match these choices yet.';
  else note = fmt(n) + ' questions match your choices.';
  $('#s-note').textContent = note;
  confirmBtn.disabled = !(catsState === 'ready' && nC && (nD || surv) && n > 0 && (!rooms || nameOk()));
  if (cats) allBtn.textContent = nC === cats.length ? 'Clear all' : 'Select all';
  allBtn.hidden = !cats;
  saveSettings();
}

const pressable = (el, isOn, onToggle) => {
  el.setAttribute('aria-pressed', String(isOn));
  el.addEventListener('click', () => {
    const on = el.getAttribute('aria-pressed') !== 'true';
    el.setAttribute('aria-pressed', String(on));
    onToggle(on);
    sync();
  });
  return el;
};
const setIn = (set, v, on) => { if (on) set.add(v); else set.delete(v); };

const modeBtns = MODES.map(([id, title, desc]) => {
  const b = h('button', { class: 'modeopt', type: 'button' }, h('b', { text: title }), h('small', { text: desc }));
  b.addEventListener('click', () => { settings.mode = id; sync(); });
  return b;
});
$('#mode-opts').replaceChildren(...modeBtns);
const optButtons = (list, pickFn) => list.map(([id, title, desc]) => {
  const b = h('button', { class: 'modeopt', type: 'button' }, h('b', { text: title }), h('small', { text: desc }));
  b.addEventListener('click', () => { pickFn(id); sync(); });
  return b;
});
const advBtns = optButtons(ADVANCE, (id) => { settings.adv = id; });
const endBtns = optButtons(ENDS, (id) => { settings.end = id; });
$('#adv-opts').replaceChildren(...advBtns);
$('#end-opts').replaceChildren(...endBtns);
const targetChips = TARGETS.map((v) => {
  const b = h('button', { class: 'chip', type: 'button' }, fmt(v) + ' points');
  b.addEventListener('click', () => { settings.target = v; sync(); });
  return b;
});
$('#targets').replaceChildren(...targetChips);

// One time choice per mode (per question in Classic, per round in Time attack).
const timeChips = TIMES.map(([v, label]) => {
  const b = h('button', { class: 'chip', type: 'button' }, label);
  b.addEventListener('click', () => {
    if (intent !== 'solo') settings.mtime = v; else if (settings.mode === 'classic') settings.qtime = v; else settings.rtime = v;
    sync();
  });
  return b;
});
$('#times').replaceChildren(...timeChips);

const setCount = (v) => { settings.count = Math.min(MAX_Q, Math.max(MIN_Q, Math.round(Number(v)) || 10)); sync(); };
$('#q-less').addEventListener('click', () => setCount(settings.count - 1));
$('#q-more').addEventListener('click', () => setCount(settings.count + 1));
$('#q-range').addEventListener('input', (ev) => { const was = settings.count; setCount(ev.target.value); if (settings.count !== was) Sound.play('select'); });

// Five level chips plus "Random", which turns on every level so questions come from all five.
diffUI = {
  chips: DIFFS.map(([v, label]) =>
    pressable(h('button', { class: 'chip', type: 'button' }, pips(v), v + ' · ' + label), settings.diffs.has(v), (on) => setIn(settings.diffs, v, on))),
  random: h('button', { class: 'chip chip-random', type: 'button', title: 'Mix questions from all five levels' },
    h('span', { class: 'dice', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i'), h('i')), 'Random')
};
diffUI.random.addEventListener('click', () => {
  const all = settings.diffs.size === DIFFS.length;
  settings.diffs.clear();
  if (all) settings.diffs.add(1); else DIFFS.forEach(([v]) => settings.diffs.add(v));
  sync();
});
$('#diffs').replaceChildren(...diffUI.chips, diffUI.random);

function renderCats() {
  catsEl.replaceChildren(...cats.map((c) =>
    pressable(
      h('button', { class: 'cat', type: 'button' }, h('b', { text: c.topic }), h('small', { text: fmt(c.total) + ' questions' })),
      settings.cats.has(c.topic),
      (on) => { catsTouched = true; setIn(settings.cats, c.topic, on); }
    )));
}

// Categories are kept on the device, so the setup screen opens instantly; they refresh in the background.
async function loadCats() {
  if (catsState === 'loading' || catsState === 'ready') return;
  const use = (rows) => {
    cats = rows.map((r) => ({ topic: String(r.topic), total: Number(r.total) || 0, by_difficulty: r.by_difficulty || {} }));
    [...settings.cats].forEach((t) => { if (!cats.some((c) => c.topic === t)) settings.cats.delete(t); });
    catsState = 'ready';
    renderCats();
    sync();
  };
  const fetchRows = async () => {
    const rows = await rpc('get_solo_categories');
    if (!Array.isArray(rows) || !rows.length) throw new Error('No categories');
    try { localStorage.setItem('paragon-cats', JSON.stringify({ at: Date.now(), rows })); } catch (e) {}
    return rows;
  };
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem('paragon-cats') || 'null'); } catch (e) {}
  if (saved && Array.isArray(saved.rows) && saved.rows.length) {
    use(saved.rows);
    if (Date.now() - Number(saved.at) > 600000) fetchRows().then(use).catch(() => {});
    return;
  }
  catsState = 'loading';
  catsEl.replaceChildren(h('p', { class: 'loading', text: 'Loading categories…' }));
  sync();
  try {
    use(await fetchRows());
  } catch (e) {
    catsState = 'error';
    catsEl.replaceChildren(
      h('p', { class: 'err', text: 'Categories could not be loaded. Check your connection.' }),
      h('button', { class: 'btn ghost', type: 'button', onclick: loadCats }, 'Try again'));
    sync();
  }
}

allBtn.addEventListener('click', () => {
  if (!cats) return;
  catsTouched = true;
  const all = settings.cats.size === cats.length;
  settings.cats.clear();
  if (!all) cats.forEach((c) => settings.cats.add(c.topic));
  renderCats();
  sync();
});
confirmBtn.addEventListener('click', () => { if (confirmBtn.disabled) return; if (intent === 'solo') startGame(); else createRoom(); });
sync();

/* ---------- Points ----------
   A correct answer is worth up to 100 points. Full marks if you answer within the first
   3 seconds (or the first 10% of the scoring window, whichever is longer); after that the
   value falls steadily to 10 points at the end of the window. Wrong or skipped = 0.
   Scoring window: Classic = the time per question (60 s when there is no clock);
                   Time attack = 30 s; Survival = 20 s; Daily challenge = 30 s.
   The server works out the same figure and keeps the official score (solo_answer). */
const MAX_PTS = 100, MIN_PTS = 10, ATTACK_WINDOW = 30, FREE_WINDOW = 60;
const scoreWindow = (g) => g.win;   // set when the round starts (see startGame)
function pointsFor(sec, g) {
  const W = scoreWindow(g);
  const grace = Math.max(3, W * 0.1);
  if (sec <= grace) return MAX_PTS;
  if (sec >= W) return MIN_PTS;
  return Math.round(MAX_PTS - (MAX_PTS - MIN_PTS) * (sec - grace) / (W - grace));
}

/* ---------- Result message effects ---------- */
const reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
const TITLES = {
  great: ['Brilliant', 'Spot on', 'Well played'],
  good: ['Correct', 'Got it', 'Nicely done'],
  wrong: ['Not quite', 'Not this time', 'Missed it']
};
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const MARKS = {
  correct: '<path class="tick" pathLength="1" d="M15 27l8 8 15-17"/>',
  wrong: '<path class="tick" pathLength="1" d="M18 18l16 16"/><path class="tick t2" pathLength="1" d="M34 18L18 34"/>',
  timeout: '<path class="tick" pathLength="1" d="M26 14v12l8 5"/>',
  skipped: '<path class="tick" pathLength="1" d="M17 26h18"/><path class="tick t2" pathLength="1" d="M28 19l7 7-7 7"/>'
};
const markIcon = (kind) => {
  const t = document.createElement('template');
  t.innerHTML = '<svg class="fb-mark" viewBox="0 0 52 52" aria-hidden="true"><circle class="ring" pathLength="1" cx="26" cy="26" r="24"/>' + MARKS[kind] + '</svg>';
  return t.content.firstChild;
};
// A burst of small gold diamonds flying out from the tick.
function burst(host, n) {
  if (reduceMotion) return;
  const box = h('span', { class: 'burst', 'aria-hidden': 'true' });
  for (let i = 0; i < n; i++) {
    const a = (Math.PI * 2 * i) / n + Math.random() * 0.5;
    const d = 46 + Math.random() * 74;
    const sp = h('i', { class: i % 4 === 0 ? 'soft' : i % 7 === 0 ? 'ink' : '' });
    sp.style.setProperty('--dx', Math.cos(a) * d + 'px');
    sp.style.setProperty('--dy', Math.sin(a) * d - 18 + 'px');
    sp.style.setProperty('--r', 45 + Math.floor(Math.random() * 360) + 'deg');
    sp.style.setProperty('--t', (0.65 + Math.random() * 0.5).toFixed(2) + 's');
    sp.style.setProperty('--s', (4 + Math.random() * 6).toFixed(1) + 'px');
    box.append(sp);
  }
  host.append(box);
  setTimeout(() => box.remove(), 1500);
}
// Golden lightning for a full 100-point answer: jagged bolts strike the message from all sides.
function boltPoints(x0, y0, x1, y1, rough) {
  let pts = [[x0, y0], [x1, y1]];
  for (let k = 0; k < 5; k++) {
    const next = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
      const d = (Math.random() - 0.5) * rough;
      next.push([(a[0] + b[0]) / 2 - (dy / len) * d, (a[1] + b[1]) / 2 + (dx / len) * d], b);
    }
    pts = next;
    rough *= 0.55;
  }
  return pts;
}
function storm(target) {
  if (reduceMotion) return;
  const W = window.innerWidth, H = window.innerHeight;
  const rc = target.getBoundingClientRect();
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'storm');
  svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
  svg.setAttribute('aria-hidden', 'true');
  const draw = (pts, delay, branch) => {
    const d = 'M' + pts.map((p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L');
    ['glow', 'mid', 'core'].forEach((layer) => {
      const path = document.createElementNS(NS, 'path');
      path.setAttribute('d', d);
      path.setAttribute('class', layer + (branch ? ' branch' : ''));
      path.style.animationDelay = delay.toFixed(2) + 's';
      svg.append(path);
    });
  };
  const n = W < 600 ? 7 : 11;
  for (let i = 0; i < n; i++) {
    // Each bolt lands somewhere on the edge of the message.
    const side = i % 4;   // 0,1 from the top, 2 from the left or right, 3 from below
    const tx = side === 2 ? (i % 8 < 4 ? rc.left : rc.right) : rc.left + rc.width * (0.05 + 0.9 * Math.random());
    const ty = side === 2 ? rc.top + rc.height * Math.random() : side === 3 ? rc.bottom : rc.top;
    const sx = side === 2 ? (tx === rc.left ? -20 : W + 20) : Math.min(W + 40, Math.max(-40, tx + (Math.random() - 0.5) * W * 0.5));
    const sy = side === 2 ? ty + (Math.random() - 0.5) * H * 0.5 : side === 3 ? H + 20 : -20;
    const delay = Math.random() * 0.75;
    const pts = boltPoints(sx, sy, tx, ty, Math.hypot(tx - sx, ty - sy) * 0.32);
    draw(pts, delay, false);
    const forks = 1 + Math.floor(Math.random() * 3);
    for (let f = 0; f < forks; f++) {
      const from = pts[4 + Math.floor(Math.random() * (pts.length - 8))];
      const len = 40 + Math.random() * 110, ang = Math.random() * Math.PI * 2;
      draw(boltPoints(from[0], from[1], from[0] + Math.cos(ang) * len, from[1] + Math.abs(Math.sin(ang)) * len, len * 0.5), delay + 0.03, true);
    }
  }
  const flash = h('div', { class: 'flash', 'aria-hidden': 'true' });
  document.body.append(flash, svg);
  setTimeout(() => { svg.remove(); flash.remove(); }, 1900);
}
// The points total counts up and gives a small bounce.
function countUp(el, from, to) {
  el.dataset.value = String(to);
  if (reduceMotion || from === to) { el.textContent = 'Points ' + fmt(to); return; }
  el.classList.remove('bump');
  void el.offsetWidth;
  el.classList.add('bump');
  let start;
  const step = (ts) => {
    if (start === undefined) start = ts;
    const k = Math.min(1, (ts - start) / 600);
    el.textContent = 'Points ' + fmt(Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3))));
    if (k < 1 && el.isConnected) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
const replay = (el, cls) => { el.classList.remove('win', 'lose', 'paragon'); void el.offsetWidth; el.className += ' ' + cls; };

/* ---------- Game room ----------
   The clock only runs while a question is waiting for an answer (it pauses while an answer
   is checked, while the result is shown and while a picture loads). */
const gameRoot = $('#game-root');
let game = null;
let tick = null;
const stopTimer = () => { clearInterval(tick); tick = null; };
const TEXT_TYPES = ['text_input', 'fill_blank', 'numeric', 'image_identification'];

function dropGame() {
  stopTimer();
  if (game) { clearTimeout(game.probeTimer); if (game.cur) clearTimeout(game.cur.advance); }
  game = null;
}

let lastKind = null;   // 'daily' when the last round was the Daily challenge
function gameMessage(text, withRetry) {
  gameRoot.replaceChildren(h('div', { class: 'gmsg' },
    h('p', { text }),
    h('div', { class: 'btns' },
      withRetry && h('button', { class: 'btn gold', type: 'button', onclick: () => startGame(lastKind) }, 'Try again'),
      lastKind === 'daily' ? h('a', { class: 'btn ghost', href: '#casual' }, 'Casual lobby') : h('a', { class: 'btn ghost', href: '#solo' }, 'Change settings'))));
}

// Grades an answer on the server. With a session, the server also keeps the official score.
async function gradeAnswer(g, q, answer, typing, tookSec, cut) {
  if (g.session) {
    return await rpc('solo_answer', { p_session: g.session, p_question_id: q.id, p_answer: answer, p_typing: !!typing,
      p_took_ms: Math.max(0, Math.round(tookSec * 1000)), p_cut: !!cut }) || null;
  }
  const rows = await rpc('check_answer', { p_question_id: q.id, p_answer: answer, p_lenient: true, p_typing: !!typing });
  return Array.isArray(rows) ? rows[0] : null;
}

// Survival: the next level's questions are fetched ahead of time, so levelling up needs no loading.
function prefetchLevel(g, level) {
  if (level > 5) { g.next = null; return; }
  const slot = g.next = { level, rows: null };
  rpc('get_solo_questions', { p_topics: g.topics, p_difficulties: [level], p_limit: 12, p_exclude: g.seen }).then((rows) => {
    if (game !== g || g.next !== slot) return;
    slot.rows = Array.isArray(rows) ? rows : [];
    preload(slot.rows);
  }).catch(() => { if (g.next === slot) slot.rows = []; });
}
const paintLives = (g) => {
  const el = g.room && g.room.lives;
  if (!el) return;
  [...el.children].forEach((i, n) => i.classList.toggle('lost', n >= g.lives));
  el.setAttribute('aria-label', g.lives + (g.lives === 1 ? ' life left' : ' lives left'));
};

const fetchBatch = (g, n) => rpc('get_solo_questions', { p_topics: g.topics, p_difficulties: g.diffs, p_limit: n, p_exclude: g.seen });

function refill(g) {
  if (g.fetching || g.exhausted) return;
  g.fetching = fetchBatch(g, BATCH).then((rows) => {
    rows = Array.isArray(rows) ? rows : [];
    rows.forEach((r) => { g.qs.push(r); g.seen.push(r.id); });
    preload(rows);
    if (rows.length < BATCH) g.exhausted = true;
  }).catch(() => {}).then(() => { g.fetching = null; });
}

async function startGame(kind) {
  dropGame();
  lastKind = kind === 'daily' ? 'daily' : null;
  const mode = lastKind || settings.mode;
  const limit = mode === 'daily' ? 30 : mode === 'survival' ? 20 : curTime();
  const g = game = {
    mode,
    perQ: mode !== 'attack',   // a fresh clock for every question (everything except Time attack)
    want: mode === 'classic' ? settings.count : mode === 'daily' ? 10 : mode === 'survival' ? 12 : BATCH,
    topics: mode === 'daily' ? [] : [...settings.cats],
    diffs: mode === 'survival' ? [1] : [...settings.diffs].sort((a, b) => a - b),
    limit,                 // seconds: per question, or per round in Time attack; 0 = no clock
    win: mode === 'attack' ? ATTACK_WINDOW : (limit || FREE_WINDOW),   // scoring window in seconds
    left: limit * 1000,    // ms left on the clock
    elapsed: 0, running: false, last: 0,
    qs: [], seen: [], i: 0, score: 0, right: 0, streak: 0, best: 0, log: [],
    lives: 3, level: 1, next: null, session: null, ranked: true, played: false, began: Date.now(), pills: null,
    cur: null, ui: null, room: null, ended: false, fetching: null, exhausted: mode === 'classic' || mode === 'daily', probeTimer: 0
  };
  gameRoot.replaceChildren(h('p', { class: 'loading', text: mode === 'daily' ? 'Fetching today’s challenge…' : 'Preparing your room…' }));
  if (location.hash !== '#game') { if (location.hash === '#daily') location.replace('#game'); else location.hash = '#game'; }
  window.scrollTo(0, 0);
  try {
    const res = await rpc('solo_begin', { p_player: me.id, p_name: me.name || 'Player', p_mode: mode, p_topics: g.topics, p_difficulties: g.diffs, p_limit: g.want, p_time: limit });
    if (game !== g) return;
    const rows = res && Array.isArray(res.questions) ? res.questions : [];
    if (!rows.length) { gameMessage(mode === 'daily' ? 'Today’s challenge could not be loaded.' : 'No questions match these choices yet.', mode === 'daily'); return; }
    g.session = res.session || null;
    g.ranked = res.ranked !== false;
    g.played = !!res.played;
    rows.forEach((r) => { g.qs.push(r); g.seen.push(r.id); });
    preload(rows);
    if (rows.length < g.want) g.exhausted = true;
    if (mode === 'survival') { g.exhausted = false; prefetchLevel(g, 2); }
    buildRoom(g);
    showQuestion();
  } catch (e) {
    if (game !== g) return;
    gameMessage('The game room could not be opened. Check your connection and try again.', true);
  }
}

/* Clock */
const liveElapsed = (g) => g.elapsed + (g.running ? performance.now() - g.last : 0);
function paintClock(g) {
  const r = g.room, st = g.cur;
  const onQ = st ? Math.max(0, g.elapsed - st.t0) : 0;   // ms spent on this question
  if (g.limit) {
    const left = Math.max(0, g.left);
    r.fill.style.transform = 'scaleX(' + left / (g.limit * 1000) + ')';
    r.time.textContent = clock(Math.ceil(left / 1000));
    r.timer.classList.toggle('low', left <= 5000);
  } else {
    r.time.textContent = clock(Math.floor((g.perQ ? onQ : g.elapsed) / 1000));
  }
  if (st && !st.done) r.worth.textContent = '+' + pointsFor(onQ / 1000, g) + ' pts';
}
function addTime(g) {
  const now = performance.now();
  const dt = now - g.last;
  g.last = now;
  g.elapsed += dt;
  if (g.limit) g.left -= dt;
}
const resume = (g) => { if (!g.running && !g.ended) { g.running = true; g.last = performance.now(); } };
const pause = (g) => { if (g.running) { addTime(g); g.running = false; paintClock(g); } };
function runClock(g) {
  stopTimer();
  tick = setInterval(() => {
    if (game !== g || g.ended) { stopTimer(); return; }
    if (!g.running) return;
    addTime(g);
    paintClock(g);
    if (g.limit && g.left <= 0) submit('timeout');
  }, 100);
}

/* Answer inputs for the formats you click rather than type. Each returns { el, get, lock, mark } */
function choiceUI(q, multi) {
  const opts = (Array.isArray(q.choices) ? q.choices : []).map(String);
  const picked = new Set();
  const btns = opts.map((t, i) => {
    const b = h('button', { class: 'opt', type: 'button', 'aria-pressed': 'false' },
      h('span', { class: 'key', text: String.fromCharCode(65 + i) }), h('span', { text: t }));
    b.addEventListener('click', () => {
      if (multi) { if (picked.has(t)) picked.delete(t); else picked.add(t); }
      else { picked.clear(); picked.add(t); }
      btns.forEach((x, j) => x.setAttribute('aria-pressed', String(picked.has(opts[j]))));
    });
    return b;
  });
  return {
    el: h('div', {}, multi && h('p', { class: 'qhint', text: 'Choose every answer that applies.' }),
      h('div', { class: 'opts', role: 'group', 'aria-label': multi ? 'Choose all that apply' : 'Choose one answer' }, btns)),
    get: () => opts.filter((t) => picked.has(t)).join('|'),
    lock: () => btns.forEach((b) => { b.disabled = true; }),
    mark: (res) => {
      const right = new Set((multi ? String(res.correct_answer).split('; ') : [String(res.correct_answer)]).map(norm));
      btns.forEach((b, j) => {
        if (right.has(norm(opts[j]))) b.classList.add('right');
        else if (picked.has(opts[j])) b.classList.add('wrong');
      });
    }
  };
}

function orderUI(q) {
  const items = (Array.isArray(q.choices) ? q.choices : []).map(String);
  const list = h('ol', { class: 'order' });
  let locked = false;
  const mover = (i, d) => {
    const b = h('button', { type: 'button', 'aria-label': 'Move “' + items[i] + '” ' + (d < 0 ? 'up' : 'down') }, icon(d < 0 ? 'up' : 'down'));
    b.disabled = locked || i + d < 0 || i + d >= items.length;
    b.addEventListener('click', () => {
      [items[i], items[i + d]] = [items[i + d], items[i]];
      draw();
      const moved = list.children[i + d].querySelectorAll('button');
      const target = moved[d < 0 ? 0 : 1];
      (target.disabled ? moved[d < 0 ? 1 : 0] : target).focus();
    });
    return b;
  };
  const draw = () => list.replaceChildren(...items.map((t, i) =>
    h('li', {}, h('span', { class: 'n', text: String(i + 1) }), h('span', { class: 't', text: t }), mover(i, -1), mover(i, 1))));
  draw();
  return {
    el: h('div', {}, h('p', { class: 'qhint', text: 'Use the arrows to put these in the correct order.' }), list),
    get: () => items.join('|'),
    lock: () => { locked = true; draw(); },
    mark: () => {}
  };
}

function matchUI(q) {
  const c = q.choices || {};
  const left = (Array.isArray(c.left) ? c.left : []).map(String);
  const right = (Array.isArray(c.right) ? c.right : []).map(String);
  const sels = left.map((l) => h('select', { 'aria-label': 'Match for ' + l },
    h('option', { value: '', text: 'Choose…' }), right.map((r) => h('option', { value: r, text: r }))));
  return {
    el: h('div', {}, h('p', { class: 'qhint', text: 'Match each item with its pair.' }),
      h('div', { class: 'match' }, left.map((l, i) => h('label', {}, h('span', { text: l }), sels[i])))),
    get: () => left.map((l, i) => (sels[i].value ? l + '=' + sels[i].value : '')).filter(Boolean).join('|'),
    lock: () => sels.forEach((s) => { s.disabled = true; }),
    mark: () => {}
  };
}

const showAnswer = (s, type) => String(s).split('|').map((x) => (type === 'matching' ? x.replace('=', ' = ') : x)).join(type === 'ordering' ? ' → ' : '; ');

/* The room is built once per round. The answer box stays on the page between questions,
   so on a phone the keyboard stays open from one typed question to the next. */
function buildRoom(g) {
  const score = h('span', { class: 'score', text: 'Points 0', 'data-value': '0' });
  const count = h('p', { class: 'count', style: 'margin:0' });
  let armed = false, armTimer;
  const finishBtn = h('button', { class: 'quit', type: 'button' }, 'Finish');
  finishBtn.addEventListener('click', () => {
    if (armed) { endRound('finish'); return; }
    armed = true;
    finishBtn.textContent = 'Tap again to finish';
    clearTimeout(armTimer);
    armTimer = setTimeout(() => { armed = false; finishBtn.textContent = 'Finish'; }, 3000);
  });
  const fill = h('div', { class: 'fill' });
  const time = h('time');
  const worth = h('span', { class: 'worth', 'aria-label': 'Points this question is worth now' });
  const timer = h('div', { class: 'timer' + (g.limit ? '' : ' free'), role: 'timer', 'aria-label': g.limit ? 'Time left' : 'Time taken' },
    g.limit ? h('div', { class: 'track' }, fill) : h('span', { class: 'free-label', text: 'No time limit' }),
    h('span', { style: 'display:flex;align-items:center;gap:14px' }, worth, time));

  const meta = h('div', { class: 'qmeta' });
  const qtext = h('h2', { class: 'qtext' });
  const figSlot = h('div');
  const uiSlot = h('div');
  const input = h('input', {
    class: 'answer', type: 'text', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false',
    enterkeyhint: 'send', 'aria-label': 'Your answer'
  });
  const msg = h('span', { class: 'msg', role: 'alert' });
  const skipBtn = h('button', { class: 'btn sapphire', type: 'button' }, 'Skip');
  const submitBtn = h('button', { class: 'btn gold', type: 'submit' }, 'Submit', icon('arrow'));
  const actions = h('div', { class: 'actions' }, msg, h('div', { class: 'btns' }, skipBtn, submitBtn));
  const fb = h('div', { role: 'status' });
  const form = h('form', { novalidate: true }, uiSlot, input, actions);
  const card = h('div', { class: 'qcard' }, meta, qtext, figSlot, form, fb);
  const lives = g.mode === 'survival' ? h('span', { class: 'lives', role: 'img', 'aria-label': '3 lives left' }, h('i'), h('i'), h('i')) : null;
  const notice = g.mode === 'daily' && g.played
    ? h('p', { class: 'notice', text: 'You have already played today’s challenge. This run is for practice and will not change your place.' }) : null;
  g.room = { score, count, fill, time, worth, timer, card, meta, qtext, figSlot, uiSlot, input, msg, skipBtn, submitBtn, actions, fb, lives };

  // Enter (or Submit) answers the question; once the result is showing, Enter moves on.
  const enter = () => {
    const st = g.cur;
    if (!st) return;
    if (st.waiting) { if (st.vote) st.vote(0); } else if (!st.done) submit('answer');   // Enter on a result = "Just right"
  };
  form.addEventListener('submit', (ev) => { ev.preventDefault(); enter(); });
  // Handled directly because a disabled Submit button stops Enter from submitting the form.
  input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); enter(); } });
  skipBtn.addEventListener('click', () => submit('skip'));
  input.addEventListener('beforeinput', (ev) => { if (g.cur && g.cur.done) ev.preventDefault(); });

  // Typed answers are checked as you type: a correct answer goes through without Submit.
  input.addEventListener('input', () => {
    clearTimeout(g.probeTimer);
    const st = g.cur, q = g.qs[g.i];
    const val = input.value.trim();
    if (!st || st.done || !val) return;
    const typedAt = (liveElapsed(g) - st.t0) / 1000;   // points use the moment you typed it
    g.probeTimer = setTimeout(async () => {
      try {
        const res = await gradeAnswer(g, q, val, true, typedAt, false);
        if (game !== g || g.ended || g.cur !== st || st.done || !res || !res.is_correct) return;
        st.done = true;
        pause(g);
        settle(g, st, q, res, val, 'auto', typedAt);
      } catch (e) {}
    }, 250);
  });

  gameRoot.replaceChildren(...[
    h('div', { class: 'game-top' }, count, h('div', { class: 'side' }, lives, score, finishBtn)), notice, timer, card].filter(Boolean));
  runClock(g);
}

function showQuestion() {
  const g = game, r = g.room, q = g.qs[g.i];
  const st = g.cur = { done: false, waiting: false, t0: g.elapsed, advance: 0, isText: TEXT_TYPES.includes(q.question_type) };
  if (g.perQ) g.left = g.limit * 1000;   // each question gets a fresh clock

  r.count.replaceChildren('Question ', h('b', { text: String(g.i + 1) }),
    g.mode === 'classic' || g.mode === 'daily' ? ' of ' + g.qs.length : g.mode === 'survival' ? ' · Level ' + g.level : '');
  paintLives(g);
  r.meta.replaceChildren(
    h('span', { text: q.topic + (q.deck_title ? ' · ' + q.deck_title : '') }),
    pips(Number(q.difficulty)),
    h('span', { text: 'Level ' + q.difficulty }));
  r.qtext.replaceChildren();
  String(q.question_text).split(/_{3,}/).forEach((p, i) => {
    if (i) r.qtext.append(h('span', { class: 'blank', 'aria-label': 'blank' }));
    r.qtext.append(p);
  });

  let img = null;
  if (q.media_url && /^https:\/\//.test(q.media_url)) {
    img = h('img', { src: q.media_url, alt: q.media_alt || 'Image for this question' });
    r.figSlot.replaceChildren(h('figure', { class: 'media' }, img));
  } else {
    r.figSlot.replaceChildren();
  }

  r.fb.replaceChildren();
  r.card.classList.remove('win', 'lose', 'paragon');
  r.msg.textContent = '';
  r.actions.hidden = false;
  r.skipBtn.disabled = r.submitBtn.disabled = false;
  if (st.isText) {
    r.uiSlot.replaceChildren();
    r.input.hidden = false;
    r.input.value = '';
    r.input.placeholder = q.question_type === 'numeric' ? 'Type a number' : 'Type your answer';
    g.ui = { get: () => r.input.value.trim(), lock: () => {}, mark: () => {} };
  } else {
    r.input.hidden = true;
    g.ui = q.question_type === 'ordering' ? orderUI(q) : q.question_type === 'matching' ? matchUI(q) : choiceUI(q, q.question_type === 'multi_select');
    r.uiSlot.replaceChildren(g.ui.el);
  }
  paintClock(g);

  // The clock starts once the picture (if any) is on screen, so slow images don't cost time.
  const begin = () => {
    if (game !== g || g.ended || g.cur !== st || st.done) return;
    st.t0 = g.elapsed;
    resume(g);
  };
  if (img && !img.complete) {
    img.addEventListener('load', begin, { once: true });
    img.addEventListener('error', () => {
      r.figSlot.replaceChildren(h('p', { class: 'imgnote', text: 'The image for this question could not be loaded. You can skip it.' }));
      begin();
    }, { once: true });
    setTimeout(begin, 6000);
  } else {
    begin();
  }
  if (st.isText) r.input.focus({ preventScroll: true });
  if (g.i === 0) window.scrollTo(0, 0);
}

// mode: 'answer' (Submit/Enter), 'skip', 'timeout' (clock ran out)
function submit(mode) {
  const g = game;
  if (!g || g.ended) return;
  const st = g.cur, q = g.qs[g.i], r = g.room;
  if (!st || st.done) return;
  const answer = mode === 'skip' ? '' : g.ui.get();
  if (mode === 'answer' && !answer) { r.msg.textContent = 'Give an answer first, or skip.'; return; }
  st.done = true;
  pause(g);
  const took = (g.elapsed - st.t0) / 1000;
  clearTimeout(g.probeTimer);
  r.msg.textContent = '';
  g.ui.lock();
  r.skipBtn.disabled = r.submitBtn.disabled = true;

  const check = async () => {
    r.fb.replaceChildren(h('p', { class: 'loading', text: mode === 'timeout' ? 'Time’s up…' : 'Checking…' }));
    try {
      const res = await gradeAnswer(g, q, answer, false, took, mode === 'timeout' && g.mode === 'attack');
      if (game !== g || g.ended) return;
      if (!res) throw new Error('No result');
      settle(g, st, q, res, answer, mode, took);
    } catch (e) {
      if (game !== g || g.ended) return;
      if (mode === 'timeout' && g.mode === 'attack') { endRound('time'); return; }
      r.fb.replaceChildren(h('div', { class: 'feedback bad plain' },
        h('p', { text: 'Your answer could not be checked. Check your connection.' }),
        h('p', {}, h('button', { class: 'btn ghost', type: 'button', onclick: check }, 'Try again'))));
    }
  };
  check();
}

// Records the result of a question and shows it. mode 'auto' = accepted while typing.
function settle(g, st, q, res, answer, mode, took) {
  const r = g.room;
  const ok = !!res.is_correct;
  const pts = ok ? (res.scored ? Number(res.pts) || 0 : pointsFor(took, g)) : 0;   // the server's figure when it kept score
  const before = g.score;
  const roundOver = mode === 'timeout' && g.mode === 'attack';   // the round clock ran out
  if (ok) { g.right++; g.score += pts; g.streak++; g.best = Math.max(g.best, g.streak); }
  else if (!roundOver) {
    g.streak = 0;
    if (g.mode === 'survival') { g.lives--; paintLives(g); }
  }
  g.log.push({
    q: String(q.question_text), type: q.question_type, your: answer, correct: String(res.correct_answer || ''),
    ok, mode, took, pts,
    counted: !(roundOver && !ok)   // a question cut off by the round clock is not counted as wrong
  });
  r.worth.textContent = ok ? '+' + pts + ' pts' : '+0 pts';
  if (roundOver) { Sound.play(ok ? 'correct' : 'timeout'); r.score.dataset.value = String(g.score); r.score.textContent = 'Points ' + fmt(g.score); endRound('time'); return; }

  g.ui.lock();
  g.ui.mark(res);
  r.skipBtn.disabled = r.submitBtn.disabled = true;
  r.actions.hidden = true;

  const kind = ok ? 'correct' : mode === 'timeout' ? 'timeout' : mode === 'skip' ? 'skipped' : 'wrong';
  const tier = ok ? (pts === MAX_PTS ? 'perfect' : pts >= 70 ? 'great' : 'good') : '';
  const paragon = tier === 'perfect';   // a full 100 points
  const title = paragon ? 'Paragon' : ok ? pick(TITLES[tier]) : kind === 'timeout' ? 'Time’s up' : kind === 'skipped' ? 'Skipped' : pick(TITLES.wrong);
  const titleEl = paragon
    ? h('h4', { 'aria-label': 'Paragon' }, [...'PARAGON'].map((ch, i) => h('span', { 'aria-hidden': 'true', style: 'animation-delay:' + (0.12 + i * 0.07).toFixed(2) + 's,0s', text: ch })))
    : h('h4', { text: title });
  const iconWrap = h('div', { class: 'fb-icon' }, markIcon(kind));
  const out = g.mode === 'survival' && g.lives <= 0;
  const last = out || ((g.mode === 'classic' || g.mode === 'daily') && g.i === g.qs.length - 1);
  // You rate the difficulty to move on: the three buttons take the place of "Next question".
  const vote = voteRow(q.id, { last, onDone: goNext });
  st.vote = vote.pick;
  r.fb.replaceChildren(
    h('div', { class: 'feedback ' + (ok ? 'good ' + tier : 'bad'), 'data-result': kind },
      h('span', { class: 'fb-sheen', 'aria-hidden': 'true' }),
      iconWrap,
      h('div', { class: 'fb-body' },
        h('div', { class: 'fb-head' },
          titleEl,
          ok && h('span', { class: 'pts', text: '+' + pts + ' points' }),
          ok && g.streak >= 2 && h('span', { class: 'streak', text: g.streak + ' in a row' }),
          !ok && g.mode === 'survival' && h('span', { class: 'streak', text: out ? 'No lives left' : g.lives + (g.lives === 1 ? ' life left' : ' lives left') })),
        h('p', { class: 'fb-label', text: ok ? 'Answer' : 'The answer was' }),
        h('p', { class: 'fb-answer' }, h('span', { class: 'ans', text: String(res.correct_answer || '') })),
        q.media_url && q.source && h('small', { class: 'credit', text: 'Image: ' + q.source }))),
    vote.el);
  replay(r.card, paragon ? 'win paragon' : ok ? 'win' : 'lose');
  if (ok) { burst(iconWrap, paragon ? 36 : 14); countUp(r.score, before, g.score); }
  if (paragon) storm(r.fb.firstChild);
  Sound.play(paragon ? 'paragon' : ok ? (tier === 'great' ? 'great' : 'correct') : kind === 'timeout' ? 'timeout' : kind === 'skipped' ? 'skip' : 'wrong');

  st.waiting = true;
  if (!st.isText) vote.just.focus({ preventScroll: true }); // typed questions keep the keyboard; Enter means "Just right"
  vote.el.scrollIntoView({ block: 'nearest' });

  // A correct typed answer moves on by itself after a short look at the result; no rating needed.
  // Touching the rating row (for example to flag the question) cancels the jump.
  if (ok && st.isText) {
    st.advance = setTimeout(() => { if (game === g && !g.ended && g.cur === st && st.waiting) goNext(); }, paragon ? 1800 : 1200);
    vote.el.addEventListener('pointerdown', () => clearTimeout(st.advance), { capture: true });
  }
}

function goNext() {
  const g = game;
  if (!g || g.ended) return;
  const st = g.cur;
  if (!st || !st.waiting) return;
  st.waiting = false;
  clearTimeout(st.advance);
  if (g.mode === 'attack' && g.limit && g.left <= 0) { endRound('time'); return; }
  if (g.mode === 'survival' && g.lives <= 0) { endRound('out'); return; }
  g.i++;
  if (g.mode === 'classic' || g.mode === 'daily') {
    if (g.i < g.qs.length) showQuestion(); else endRound('complete');
    return;
  }
  if (g.mode === 'survival' && g.next && g.next.rows && 1 + Math.floor(g.right / 5) > g.level) {
    // Five more correct answers: move up a level, using the questions fetched ahead of time.
    const nx = g.next;
    if (nx.rows.length) {
      g.level = nx.level;
      g.diffs = [nx.level];
      g.exhausted = false;
      g.qs.length = g.i;
      nx.rows.forEach((r) => { g.qs.push(r); g.seen.push(r.id); });
    }
    prefetchLevel(g, nx.level + 1);
  }
  if (g.qs.length - g.i <= (g.mode === 'survival' ? 4 : 8)) refill(g);
  if (g.i < g.qs.length) { showQuestion(); return; }
  if (g.fetching) {
    g.room.fb.replaceChildren(h('p', { class: 'loading', text: 'Loading more questions…' }));
    g.fetching.then(() => {
      if (game !== g || g.ended) return;
      if (g.i < g.qs.length) showQuestion(); else endRound('done');
    });
    return;
  }
  endRound('done');
}

// reason: 'complete' (all questions answered), 'time' (round clock ran out),
//         'finish' (player pressed Finish), 'done' (no questions left)
function endRound(reason) {
  const g = game;
  if (!g || g.ended) return;
  pause(g);
  g.ended = true;
  stopTimer();
  clearTimeout(g.probeTimer);
  if (g.cur) clearTimeout(g.cur.advance);
  showResults(reason);
  finishSession(g);
}

// Tells the server the round is over; it saves the result for the leaderboard and says how you placed.
async function finishSession(g) {
  if (!g.session) return;
  try {
    const res = await rpc('solo_finish', { p_session: g.session, p_duration_ms: Date.now() - g.began });
    if (game !== g || !res || !res.recorded || !g.pills) return;
    const pills = [];
    if (res.personal_best) pills.push(h('span', { class: 'pill best', text: 'New personal best' }));
    if (res.ranked) pills.push(h('span', { class: 'pill', text: 'Today: #' + res.pos_today + ' in ' + MODE_LABEL[g.mode] }));
    else pills.push(h('span', { class: 'pill', text: g.mode === 'daily' ? 'Practice run · your first score today stands' : 'Not ranked · no time limit' }));
    g.pills.replaceChildren(...pills);
    lbCache.clear();
  } catch (e) {}
}

function nameBar() {
  const input = h('input', { class: 'textin', type: 'text', maxlength: '16', autocomplete: 'nickname', placeholder: 'Your name', 'aria-label': 'Your name' });
  const save = h('button', { class: 'btn gold small', type: 'button' }, 'Save');
  const bar = h('div', { class: 'namebar' }, h('p', { text: 'Add a name to appear on the leaderboard.' }), input, save);
  const go = async () => {
    const v = input.value.trim();
    if (v.length < 2) { toast('Enter at least 2 letters.'); return; }
    setName(v);
    save.disabled = true;
    try { await rpc('player_rename', { p_player: me.id, p_name: v }); } catch (e) {}
    lbCache.clear();
    bar.replaceChildren(h('p', { text: 'Saved. You appear on the leaderboard as ' + me.name.trim() + '.' }));
  };
  save.addEventListener('click', go);
  input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); go(); } });
  return bar;
}

function showResults(reason) {
  const g = game;
  const counted = g.log.filter((r) => r.counted);
  const n = counted.length;
  const pct = n ? Math.round((g.right / n) * 100) : 0;
  const avg = n ? counted.reduce((s, r) => s + r.took, 0) / n : 0;
  const head = reason === 'complete' ? 'Round complete' : reason === 'time' ? 'Time’s up' : reason === 'out' ? 'Out of lives'
    : reason === 'done' ? 'No questions left' : 'Round finished';
  const sub = g.mode === 'survival' ? 'points · ' + g.right + ' correct · reached level ' + g.level
    : g.perQ ? 'points · ' + g.right + ' of ' + n + ' correct'
    : 'points · ' + g.right + ' correct ' + (g.limit ? 'in ' + TIME_LABEL[g.limit] : 'with no time limit · ' + clock(Math.round(g.elapsed / 1000)) + ' played');
  const stat = (v, l) => h('div', {}, h('b', { text: v }), l);
  const yours = (r) => r.mode === 'skip' ? 'Skipped' : r.your ? 'Your answer: ' + showAnswer(r.your, r.type) : 'No answer';
  g.pills = h('div', { class: 'pills', 'aria-live': 'polite' });
  const share = h('button', { class: 'btn sapphire', type: 'button' }, 'Copy result');
  share.addEventListener('click', () => copyText('Paragon · ' + MODE_LABEL[g.mode] + ': ' + fmt(g.score) + ' points, ' + g.right + '/' + n + ' correct. ' + location.origin + location.pathname, 'Result copied.'));
  gameRoot.replaceChildren(h('div', { class: 'results' },
    h('p', { class: 'eyebrow', text: head + ' · ' + MODE_LABEL[g.mode] }),
    h('p', { class: 'big' }, h('em', { text: fmt(g.score) })),
    h('h2', { text: sub }),
    g.pills,
    h('div', { class: 'stats' },
      stat(g.right + '/' + n, 'Correct'),
      stat(pct + '%', 'Accuracy'),
      stat(avg.toFixed(1) + ' s', 'Average per question'),
      stat(String(g.best), 'Best streak')),
    h('div', { class: 'res-actions' },
      h('button', { class: 'btn gold', type: 'button', onclick: () => startGame(lastKind) }, 'Play again', icon('arrow')),
      h('a', { class: 'btn emerald', href: '#leaderboard', onclick: () => { lb.mode = g.mode; } }, 'Leaderboard'),
      share,
      g.mode !== 'daily' && h('a', { class: 'btn ghost', href: '#solo' }, 'Change settings'),
      h('a', { class: 'btn ghost', href: '#casual' }, 'Casual lobby')),
    !nameOk() && g.session && nameBar(),
    h('ol', { class: 'review' }, g.log.map((r) => h('li', {},
      h('span', { class: 'mark ' + (r.ok ? 'y' : 'n'), text: r.ok ? '✓' : r.counted ? '✗' : '–', 'aria-label': r.ok ? 'Correct' : r.counted ? 'Incorrect' : 'Out of time' }),
      h('p', { text: r.q.replace(/_{3,}/g, '_____') }),
      h('small', { text: (r.counted ? (r.mode === 'timeout' && !r.ok && !r.your ? 'Out of time' : yours(r)) : 'Out of time') + (r.ok ? ' · +' + r.pts + ' points' : ' · Correct answer: ' + r.correct) }))))));
  window.scrollTo(0, 0);
}

/* ---------- Question feedback ----------
   After every question you rate its difficulty (Easier / Just right / Harder); in solo play that
   is how you move on. You can also flag a question as incorrect. Both are sent in the background. */
const FLAG_REASONS = ['Answer is wrong', 'Question is unclear', 'Mistake in the text'];
const sendFeedback = (qid, body) => { rpc('rate_question', Object.assign({ p_player: me.id, p_question_id: qid }, body)).catch(() => {}); };
// opt: { last, optional, quick, onDone }. Returns { el, pick(v), just }
function voteRow(qid, opt) {
  let done = false, flagged = false;
  const mk = (cls, label, v, ic) => {
    const b = h('button', { class: 'btn ' + cls, type: 'button', 'data-vote': String(v) }, icon(ic), label);
    b.addEventListener('click', () => pick(v));
    return b;
  };
  const btns = [mk('sapphire', 'Easier', -1, 'down'), mk('emerald just', 'Just right', 0, 'check'), mk('ruby', 'Harder', 1, 'up')];
  const pick = (v) => {
    if (done) return;
    done = true;
    sendFeedback(qid, { p_vote: v });
    btns.forEach((b) => { b.disabled = true; b.setAttribute('aria-pressed', String(b.dataset.vote === String(v))); });
    if (opt.onDone) opt.onDone(v);
  };
  const reasons = h('div', { class: 'flag-reasons', hidden: true });
  const flag = h('button', { class: 'flag', type: 'button', 'aria-pressed': 'false' }, icon('flag'), h('span', { text: 'Flag as incorrect' }));
  const setFlag = (on, reason) => {
    flagged = on;
    flag.setAttribute('aria-pressed', String(on));
    flag.lastChild.textContent = on ? 'Flagged · undo' : 'Flag as incorrect';
    sendFeedback(qid, { p_flag: on, p_reason: reason || null });
  };
  flag.addEventListener('click', () => {
    if (flagged) { setFlag(false); reasons.hidden = true; return; }
    setFlag(true);
    if (opt.quick) toast('Flagged for review. Thank you.'); else reasons.hidden = false;
  });
  reasons.append(...FLAG_REASONS.map((t) => {
    const c = h('button', { class: 'chip', type: 'button' }, t);
    c.addEventListener('click', () => { setFlag(true, t); reasons.hidden = true; toast('Flagged for review. Thank you.'); });
    return c;
  }));
  const el = h('div', { class: 'vote' },
    h('p', { class: 'vote-q', text: (opt.optional ? '' : opt.last ? 'Rate it to see your results · ' : 'Rate it to continue · ') + 'This question should be' }),
    h('div', { class: 'vote-btns', role: 'group', 'aria-label': 'Rate the difficulty of this question' }, btns),
    h('div', { class: 'vote-foot' }, flag, !opt.optional && h('small', { text: 'Keys: 1 Easier · 2 or Enter Just right · 3 Harder' })),
    reasons);
  return { el, pick, just: btns[1] };
}

// Keyboard: A–F or 1–6 pick an option and Enter submits; on the result, 1/2/3 rate the question.
document.addEventListener('keydown', (ev) => {
  if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
  const g = game;
  if (!g || g.ended || !g.cur || !g.room || !g.room.card.isConnected) return;
  const st = g.cur, k = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
  if (st.waiting) {
    if (!st.vote) return;
    const v = k === '1' ? -1 : k === '2' ? 0 : k === '3' ? 1 : null;
    if (v !== null) { ev.preventDefault(); st.vote(v); }
    else if (k === 'Enter' && !(ev.target.closest && ev.target.closest('button, a, input'))) { ev.preventDefault(); st.vote(0); }
    return;
  }
  if (st.done || st.isText || (ev.target.closest && ev.target.closest('input, select, textarea'))) return;
  const opts = $$('.opt', g.room.uiSlot);
  if (!opts.length) return;
  const i = k.length !== 1 ? -1 : k >= 'a' && k <= 'f' ? k.charCodeAt(0) - 97 : k >= '1' && k <= '6' ? Number(k) - 1 : -1;
  if (i >= 0 && i < opts.length) { ev.preventDefault(); opts[i].click(); }
  else if (k === 'Enter' && !(ev.target.closest && ev.target.closest('button, a'))) { ev.preventDefault(); submit('answer'); }
});

/* ---------- Multiplayer rooms (Host room, Join room, Public room) ----------
   Everyone in a room sees the same question at the same time. The server is the referee: it
   grades answers, awards points and decides when the question changes, then pushes the new
   room state to every player over a live connection (Supabase Realtime). A slow check-in is
   the safety net if that connection drops. The whole question set is downloaded once when
   the game starts, so changing question needs no loading. */
const SB_URL = 'https://bjhrsslozxogkzewlshg.supabase.co';
const me = (() => {
  let id = '', name = '';
  try { id = localStorage.getItem('paragon-player') || ''; name = localStorage.getItem('paragon-name') || ''; } catch (e) {}
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) {
    id = window.crypto && crypto.randomUUID ? crypto.randomUUID()
      : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));
    try { localStorage.setItem('paragon-player', id); } catch (e) {}
  }
  return { id, name };
})();
const nameInputs = $$('.name-in');
const nameOk = () => me.name.trim().length >= 2;
const setName = (v) => {
  me.name = String(v).slice(0, 16);
  try { localStorage.setItem('paragon-name', me.name.trim()); } catch (e) {}
  nameInputs.forEach((o) => { if (o.value !== me.name) o.value = me.name; });
  $$('.acc-label').forEach((el) => { el.textContent = nameOk() ? me.name.trim() : 'Account'; });
};
nameInputs.forEach((el) => { el.addEventListener('input', () => { setName(el.value); sync(); }); });
setName(me.name);

// The live-connection library is only fetched when you open a room, so the rest of the site loads faster.
let sbClient = null, sbLoading = null;
function loadRealtime() {
  if (sbClient) return Promise.resolve(sbClient);
  if (!sbLoading) {
    sbLoading = new Promise((resolve) => {
      const el = document.createElement('script');
      el.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
      el.async = true;
      el.onload = () => {
        try { sbClient = window.supabase.createClient(SB_URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } }); } catch (e) {}
        resolve(sbClient);
      };
      el.onerror = () => { sbLoading = null; resolve(null); };
      document.head.append(el);
    });
  }
  return sbLoading;
}
const mp = { code: null, sid: null, s: null, qs: null, qsGame: 0, loading: false, chan: null, live: false, poll: 0, clock: 0, offset: 0,
  stage: '', el: {}, seen: -1, tickAt: 0, gained: {}, voted: {}, done: false, busy: false, ui: null, cheered: '', rejoining: false };
const roomRoot = $('#room-root');
const srvNow = () => Date.now() + mp.offset;
const describeRoom = (st) => [
  st.advance === 'first' ? 'First correct answer' : 'Everyone answers',
  st.end === 'points' ? 'First to ' + fmt(st.target) + ' points' : st.count + ' questions',
  (TIME_LABEL[st.time] || st.time + ' sec') + ' per question',
  (st.diffs.length === DIFFS.length ? 'Random level' : 'Level ' + st.diffs.join(', ')),
  st.topics.join(', ')
].join(' · ');
// Loads pictures for the whole set ahead of time, so they appear instantly.
const preload = (rows) => rows.forEach((q, i) => {
  if (q.media_url && /^https:\/\//.test(q.media_url)) setTimeout(() => { const im = new Image(); im.src = q.media_url; }, i * 120);
});
// Short fingerprint of a typed answer. If it matches one of the question's tags, the answer is
// exactly right and is sent straight away (no Submit needed). The server still decides.
async function answerTag(id, text) {
  if (!(window.crypto && crypto.subtle)) return null;
  const key = String(text).toLowerCase().replace(/[.,'"!?;:()\-]/g, '').replace(/\s+/g, '');
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(id + ':' + key));
  return [...new Uint8Array(buf)].slice(0, 6).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function enterRoom(res) {
  leaveRoom();
  const code = res.state.code;
  Object.assign(mp, { code, sid: res.me, s: null, qs: null, qsGame: 0, loading: false, stage: '', seen: -1, gained: {}, voted: {}, cheered: '' });
  try { sessionStorage.setItem('paragon-room', code); } catch (e) {}   // lets you rejoin after a reload
  loadRealtime().then((sb) => {
    if (!sb || mp.code !== code) return;
    mp.chan = sb.channel('room:' + code);
    mp.chan.on('broadcast', { event: 'state' }, (m) => {
      const p = m && m.payload && m.payload.code ? m.payload : m && m.payload && m.payload.payload;
      applyState(p, false);
    }).subscribe((status) => { mp.live = status === 'SUBSCRIBED'; });
  });
  applyState(res.state, true);
  if (location.hash !== '#room') location.hash = '#room';
  const every = () => (mp.live ? 15000 : (window.__POLL_MS || 1500));
  const loop = async () => {
    if (!mp.code) return;
    try { applyState(await rpc('room_sync', { p_code: mp.code, p_player: me.id }), true); } catch (e) {}
    if (mp.code) mp.poll = setTimeout(loop, every());
  };
  mp.poll = setTimeout(loop, every());
  mp.clock = setInterval(paintRoom, 200);
}

function leaveRoom() {
  if (!mp.code) return;
  const code = mp.code;
  clearTimeout(mp.poll);
  clearInterval(mp.clock);
  if (mp.chan && sbClient) { try { sbClient.removeChannel(mp.chan); } catch (e) {} }
  clearTimeout(mp.holdT);
  Object.assign(mp, { code: null, chan: null, live: false, s: null, qs: null, stage: '', held: null, holdT: 0, busy: false });
  roomRoot.replaceChildren();
  try { sessionStorage.removeItem('paragon-room'); } catch (e) {}
  fetch(API + 'room_leave', {
    method: 'POST', keepalive: true,
    headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_code: code, p_player: me.id })
  }).catch(() => {});
}

function releaseHeld() {
  clearTimeout(mp.holdT); mp.holdT = 0;
  const s = mp.held; mp.held = null;
  if (s) applyState(s, false, true);
}

function applyState(s, direct, own) {
  if (!s || !mp.code || s.code !== mp.code) return;
  if (direct) mp.offset = s.now - Date.now();
  // While my own answer is on its way, hold other updates: the reply says whether I scored, and the reveal needs to know.
  if (mp.busy && !own) {
    if (!mp.held || s.version >= mp.held.version) mp.held = s;
    if (!mp.holdT) mp.holdT = setTimeout(releaseHeld, 2500);
    return;
  }
  if (mp.s && s.version < mp.s.version) return;
  mp.s = s;
  if (s.status === 'playing' && mp.qsGame !== s.game && !mp.loading) loadSet(s.game);
  paintRoom();
}

async function loadSet(gameNo) {
  mp.loading = true;
  try {
    const rows = await rpc('room_questions', { p_code: mp.code, p_player: me.id });
    if (Array.isArray(rows) && rows.length && mp.code) { mp.qs = rows; mp.qsGame = gameNo; preload(rows); }
  } catch (e) {}
  mp.loading = false;
  if (mp.code && mp.qsGame !== gameNo) setTimeout(() => { if (mp.code && mp.s && mp.s.status === 'playing' && mp.qsGame !== mp.s.game && !mp.loading) loadSet(mp.s.game); }, 1500);
  paintRoom();
}

async function joinRoom(code, errEl) {
  errEl.hidden = true;
  const fail = (t) => { errEl.textContent = t; errEl.hidden = false; };
  if (!nameOk()) { fail('Enter your name first (at least 2 letters).'); return; }
  if (!/^[A-Za-z0-9]{4,8}$/.test(code.trim())) { fail('A room code is one short word, such as TIGER.'); return; }
  try {
    const res = await rpc('room_join', { p_code: code.trim(), p_player: me.id, p_name: me.name });
    if (res && res.state) { enterRoom(res); return; }
    fail(res && res.error === 'full' ? 'That room is full.' : 'No room has that code. Check it and try again.');
  } catch (e) { fail('Could not reach the room. Check your connection.'); }
}

async function createRoom() {
  confirmBtn.disabled = true;
  try {
    const res = await rpc('room_open', {
      p_player: me.id, p_name: me.name, p_public: intent === 'public',
      p_settings: { topics: [...settings.cats], diffs: [...settings.diffs], time: settings.mtime, advance: settings.adv, end: settings.end, target: settings.target, count: settings.count }
    });
    if (!res || !res.state) throw new Error('no room');
    enterRoom(res);
  } catch (e) { toast('The room could not be created. Try again.'); }
  sync();
}

$('#join-form').addEventListener('submit', (ev) => { ev.preventDefault(); joinRoom($('#jcode').value, $('#join-err')); });

async function loadPublic() {
  const list = $('#pub-list');
  list.replaceChildren(h('p', { class: 'loading', text: 'Looking for open rooms…' }));
  try {
    const rows = await rpc('public_rooms');
    if (!Array.isArray(rows) || !rows.length) {
      list.replaceChildren(h('p', { class: 'muted', text: 'No public rooms are open right now. Create one and others can join you.' }));
      return;
    }
    list.replaceChildren(...rows.map((r) => h('div', { class: 'roomrow' },
      h('div', {},
        h('p', {}, h('b', { text: (r.host || 'Player') + '’s room' }), ' ', h('span', { class: 'badge', text: r.status === 'lobby' ? 'In lobby' : 'Playing' })),
        h('small', { text: describeRoom(r.settings) + ' · ' + r.players + '/10 players' })),
      h('button', { class: 'btn emerald', type: 'button', onclick: () => joinRoom(r.code, $('#pub-err')) }, 'Join', icon('arrow')))));
  } catch (e) {
    list.replaceChildren(h('p', { class: 'err', text: 'The room list could not be loaded. Check your connection.' }));
  }
}
$('#pub-refresh').addEventListener('click', loadPublic);

/* Room screens. paintRoom runs 5 times a second; it only rebuilds when the stage changes. */
function paintRoom() {
  const s = mp.s;
  if (!s || !mp.code) return;
  let stage;
  if (s.status === 'lobby') stage = 'lobby';
  else if (s.status === 'ended') stage = 'end:' + s.game;
  else if (!mp.qs || mp.qsGame !== s.game) stage = 'load:' + s.game;
  else if (srvNow() < s.q.starts) stage = 'wait:' + s.game + ':' + s.q.index;
  else stage = 'q:' + s.game + ':' + s.q.index;
  if (stage !== mp.stage) { mp.stage = stage; mp.seen = -1; buildStage(stage.split(':')[0], s); }
  const e = mp.el;
  if (mp.seen !== s.version) {
    mp.seen = s.version;
    if (e.plist) e.plist.replaceChildren(...s.players.map((p) => h('li', {},
      h('span', { text: p.name + (p.sid === mp.sid ? ' (you)' : '') }),
      p.sid === s.host ? h('span', { class: 'badge', text: 'Host' }) : p.away ? h('span', { class: 'badge', text: 'Away' }) : null)));
    if (e.pcount) e.pcount.textContent = 'Players · ' + s.players.length + '/10';
    if (e.board) e.board.replaceChildren(...s.players.map((p) => h('li', { class: (p.sid === mp.sid ? 'me ' : '') + (p.away ? 'away' : '') },
      h('span', { class: 'nm' }, p.name + (p.sid === mp.sid ? ' (you)' : ''), p.done ? h('span', { class: 'ok', text: '●', title: 'Has answered', 'aria-label': 'has answered' }) : null),
      h('span', { class: 'sc', text: fmt(p.score) }),
      s.settings.end === 'points' ? h('span', { class: 'prog' }, h('i', { style: 'width:' + Math.min(100, (p.score / s.settings.target) * 100) + '%' })) : null)));
    if (e.feed) e.feed.replaceChildren(...(s.feed && s.feed.length
      ? s.feed.map((f) => h('li', {}, h('b', { text: f.name }), ' ', h('span', { class: 'x', text: '✗' }), ' ' + f.text))
      : [h('li', { class: 'none', text: 'No wrong answers yet.' })]));
  }
  if (stage[0] === 'w' && e.num) e.num.textContent = String(Math.max(1, Math.ceil((s.q.starts - srvNow()) / 1000)));
  if (stage[0] === 'q' && e.fill) {
    const total = s.settings.time * 1000, left = Math.max(0, s.q.deadline - srvNow());
    e.fill.style.transform = 'scaleX(' + Math.min(1, left / total) + ')';
    e.time.textContent = clock(Math.ceil(left / 1000));
    e.timer.classList.toggle('low', left <= 5000);
    if (left <= 0 && Date.now() - mp.tickAt > 2000) {   // the timer ran out: ask the server to move on
      mp.tickAt = Date.now();
      setTimeout(() => { if (mp.code) rpc('room_tick', { p_code: mp.code }).then((st) => applyState(st, true)).catch(() => {}); }, Math.random() * 400);
    }
  }
}

function buildStage(kind, s) {
  mp.el = {};
  const leave = h('a', { class: 'back', href: '#casual' }, icon('arrow'), 'Leave room');
  leave.firstChild.style.transform = 'rotate(180deg)';
  if (kind === 'lobby') {
    const iHost = s.host === mp.sid;
    const start = h('button', { class: 'btn emerald', type: 'button' }, 'Start game', icon('arrow'));
    start.addEventListener('click', async () => {
      start.disabled = true;
      try { const st = await rpc('room_start', { p_code: mp.code, p_player: me.id }); if (st && st.error) toast('No questions match this room’s settings.'); applyState(st, true); } catch (e) {}
      start.disabled = false;
    });
    const copy = h('button', { class: 'btn ghost', type: 'button' }, 'Copy code');
    copy.addEventListener('click', () => copyText(s.code, 'Code copied.'));
    const link = location.origin + location.pathname + '#join/' + s.code;
    const invite = h('button', { class: 'btn sapphire', type: 'button' }, 'Invite link');
    invite.addEventListener('click', () => {
      if (navigator.share) navigator.share({ title: 'Paragon', text: 'Join my Paragon room: ' + s.code, url: link }).catch(() => {});
      else copyText(link, 'Invite link copied.');
    });
    mp.el.plist = h('ul', { class: 'plist' });
    mp.el.pcount = h('p', { class: 'sub' });
    roomRoot.replaceChildren(leave,
      h('p', { class: 'eyebrow', style: 'margin-bottom:6px', text: (s.kind === 'public' ? 'Public room' : 'Private room') + ' · Code' }),
      h('h2', { class: 'roomcode', text: s.code }),
      h('p', { class: 'roomset', text: s.kind === 'public' ? 'Anyone can join from the Public rooms list, or with this code.' : 'Share this code word. Friends choose Join room and type it in, or open your invite link.' }),
      h('p', { class: 'roomset', text: describeRoom(s.settings) }),
      h('div', { class: 'lobby-actions' }, iHost ? start : h('p', { class: 'soon', text: 'Waiting for the host to start…' }), copy, invite),
      mp.el.pcount, mp.el.plist);
    return;
  }
  const card = h('div', { class: 'qcard' });
  mp.el.board = h('ol', { class: 'board' });
  mp.el.feed = h('ul', { class: 'feed' });
  // While the last answer is being revealed, the header still shows that question's number.
  const qNo = kind === 'wait' ? s.q.index : s.q.index + 1;
  const label = kind === 'end' ? 'Final standings' : qNo < 1 ? 'Get ready'
    : s.settings.end === 'points' ? 'Question ' + qNo + ' · First to ' + fmt(s.settings.target) + ' points' : 'Question ' + qNo + ' of ' + s.total;
  const head = h('div', { class: 'game-top' },
    h('p', { class: 'count', style: 'margin:0', text: label }),
    h('div', { class: 'side' }, h('span', { class: 'score', text: 'Room ' + s.code })));
  const side = h('aside', { class: 'mp-side' },
    h('div', { class: 'panel' }, h('p', { class: 'sub', text: 'Players' }), mp.el.board),
    kind === 'q' ? h('div', { class: 'panel' }, h('p', { class: 'sub', text: 'Wrong answers' }), mp.el.feed) : null);
  let timer = null;
  if (kind === 'q') {
    mp.el.fill = h('div', { class: 'fill' });
    mp.el.time = h('time');
    mp.el.timer = timer = h('div', { class: 'timer', role: 'timer', 'aria-label': 'Time left' }, h('div', { class: 'track' }, mp.el.fill), mp.el.time);
  }
  roomRoot.replaceChildren(...[leave, head, timer, h('div', { class: 'mp-grid' }, card, side)].filter(Boolean));
  if (kind === 'load') card.append(h('p', { class: 'loading', text: 'Loading the question set…' }));
  else if (kind === 'wait') buildWait(card, s);
  else if (kind === 'q') buildQuestion(card, s);
  else buildEnd(card, s);
  window.scrollTo(0, 0);
}

// Result panel in the same style as solo. pts > 0 = you scored on that question.
function resultPanel(title, pts, label, answer, good, gild) {
  const paragon = pts === MAX_PTS || !!gild;
  const word = pts === MAX_PTS ? 'PARAGON' : gild;
  const iconWrap = h('div', { class: 'fb-icon' }, markIcon(good ? 'correct' : title === 'Time’s up' ? 'timeout' : 'wrong'));
  const titleEl = paragon
    ? h('h4', { 'aria-label': word === 'PARAGON' ? 'Paragon' : title }, [...word].map((ch, i) => h('span', { 'aria-hidden': 'true', style: 'animation-delay:' + (0.12 + i * 0.07).toFixed(2) + 's,0s', text: ch === ' ' ? '\u00A0' : ch })))
    : h('h4', { text: title });
  const panel = h('div', { class: 'feedback ' + (good ? 'good ' + (paragon ? 'perfect' : '') : 'bad'), 'data-result': good ? 'correct' : 'wrong', style: 'margin-top:0' },
    h('span', { class: 'fb-sheen', 'aria-hidden': 'true' }), iconWrap,
    h('div', { class: 'fb-body' },
      h('div', { class: 'fb-head' }, titleEl, pts ? h('span', { class: 'pts', text: '+' + pts + ' points' }) : null),
      h('p', { class: 'fb-label', text: label }),
      h('p', { class: 'fb-answer' }, h('span', { class: 'ans', text: answer }))));
  return { panel, iconWrap, paragon };
}

function buildWait(card, s) {
  mp.el.num = h('p', { class: 'bignum' });
  const last = s.last && s.last.index === s.q.index - 1 ? s.last : null;
  if (!last) {
    card.append(h('p', { class: 'eyebrow', style: 'margin-bottom:6px', text: 'Get ready' }), h('h2', { class: 'qtext', style: 'margin-bottom:0', text: 'The game starts in' }), mp.el.num,
      h('p', { class: 'muted', style: 'margin:0', text: describeRoom(s.settings) }));
    return;
  }
  const key = s.game + ':' + last.index, pts = mp.gained[key] || 0;
  const title = pts ? pick(TITLES[pts >= 70 ? 'great' : 'good']) : last.reason === 'correct' ? last.by + ' got it first' : last.reason === 'timeout' ? 'Time’s up' : 'Not this time';
  const r = resultPanel(title, pts, pts ? 'Answer' : 'The answer was', last.answer || '', pts > 0);
  card.append(r.panel, h('p', { class: 'mp-status', style: 'display:flex;align-items:baseline;gap:12px' }, 'Next question in ', mp.el.num));
  mp.el.num.style.cssText = 'margin:0;font-size:40px';
  const lq = mp.qs && mp.qs[last.index];
  if (lq) roomVote(card, lq.id, key);
  if (!pts && mp.cheered !== key) { mp.cheered = key; Sound.play(last.reason === 'timeout' ? 'timeout' : last.reason === 'correct' ? 'skip' : 'wrong'); }
}

// In a room the vote is optional (the room moves on by itself) and the flag is a single tap.
function roomVote(host, qid, key) {
  if (mp.voted[key] || host.querySelector('.vote')) return;
  host.append(voteRow(qid, { optional: true, quick: true, onDone: () => { mp.voted[key] = true; } }).el);
}

// Sound and effects at the moment your answer is marked correct.
function celebrate(pts, host) {
  Sound.play(pts === MAX_PTS ? 'paragon' : pts >= 70 ? 'great' : 'correct');
  if (host) { burst(host, pts === MAX_PTS ? 36 : 14); if (pts === MAX_PTS) storm(host); }
}

function buildQuestion(card, s) {
  const q = mp.qs[s.q.index];
  mp.done = false; mp.busy = false;
  if (!q) { card.append(h('p', { class: 'loading', text: 'Waiting for the next question…' })); return; }
  const isText = TEXT_TYPES.includes(q.question_type);
  const qtext = h('h2', { class: 'qtext' });
  String(q.question_text).split(/_{3,}/).forEach((p, i) => { if (i) qtext.append(h('span', { class: 'blank', 'aria-label': 'blank' })); qtext.append(p); });
  const fig = q.media_url && /^https:\/\//.test(q.media_url) ? h('figure', { class: 'media' }, h('img', { src: q.media_url, alt: q.media_alt || 'Image for this question' })) : null;
  const status = h('p', { class: 'mp-status', role: 'status' });
  const giveUp = h('button', { class: 'btn ruby', type: 'button' }, 'Give up');
  const submitBtn = h('button', { class: 'btn gold', type: 'submit' }, 'Submit', icon('arrow'));
  const actions = h('div', { class: 'actions' }, h('span'), h('div', { class: 'btns' }, giveUp, submitBtn));
  let input = null, ui;
  if (isText) {
    input = h('input', { class: 'answer', type: 'text', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'send',
      'aria-label': 'Your answer', placeholder: q.question_type === 'numeric' ? 'Type a number' : 'Type your answer' });
    ui = { el: input, get: () => input.value.trim(), lock: () => { input.readOnly = true; }, mark: () => {} };
  } else {
    ui = q.question_type === 'ordering' ? orderUI(q) : q.question_type === 'matching' ? matchUI(q) : choiceUI(q, q.question_type === 'multi_select');
  }
  const form = h('form', { novalidate: true }, ui.el, actions);
  card.append(h('div', { class: 'qmeta' }, h('span', { text: q.topic + (q.deck_title ? ' · ' + q.deck_title : '') }), pips(Number(q.difficulty)), h('span', { text: 'Level ' + q.difficulty })),
    ...[qtext, fig, form, status].filter(Boolean));

  const lock = (text, cls) => {
    mp.done = true;
    ui.lock();
    giveUp.disabled = submitBtn.disabled = true;
    status.className = 'mp-status ' + (cls || '');
    status.textContent = text;
    roomVote(card, q.id, s.game + ':' + s.q.index);
  };
  const send = async (answer, skip) => {
    const st = mp.s;
    if (!st || mp.done || mp.busy) return;
    if (!skip && !answer) { status.className = 'mp-status bad'; status.textContent = 'Give an answer first.'; return; }
    const idx = st.q.index, key = st.game + ':' + idx, mine = mp.stage;
    mp.busy = true;
    try {
      const res = await rpc('room_answer', { p_code: mp.code, p_player: me.id, p_index: idx, p_answer: skip ? null : answer, p_skip: !!skip });
      mp.busy = false;
      if (!res || !mp.code) { releaseHeld(); return; }
      const r = res.result || {};
      if (r.correct) { mp.gained[key] = r.pts; mp.cheered = key; }
      applyState(res.state, true);
      releaseHeld();
      const same = mp.stage === mine;            // still on this question (waiting for the others)
      if (r.correct) {
        celebrate(r.pts, same ? card : (roomRoot.querySelector('.fb-icon') || card));
        if (same) lock('Correct, +' + r.pts + ' points. Waiting for the others…', 'good');
      } else if (!same || r.stale) {
        return;
      } else if (skip) {
        lock('You gave up on this one. Waiting for the others…');
      } else {
        Sound.play('wrong');
        replay(card, 'lose');
        if (r.done) lock('Not this time. Waiting for the others…', 'bad');
        else { status.className = 'mp-status bad'; status.textContent = 'Not quite. Try again.'; if (input) { input.value = ''; input.focus({ preventScroll: true }); } }
      }
    } catch (e) {
      mp.busy = false;
      releaseHeld();
      status.className = 'mp-status bad';
      status.textContent = 'Could not send your answer. Try again.';
    }
  };
  form.addEventListener('submit', (ev) => { ev.preventDefault(); send(ui.get(), false); });
  giveUp.addEventListener('click', () => send(null, true));
  if (input) {
    input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); send(ui.get(), false); } });
    input.addEventListener('input', () => {
      const val = input.value.trim();
      if (!val || mp.done || !Array.isArray(q.tags)) return;
      answerTag(q.id, val).then((tag) => { if (tag && q.tags.includes(tag) && input.value.trim() === val) send(val, false); }).catch(() => {});
    });
    input.focus({ preventScroll: true });
  }
}

function buildEnd(card, s) {
  const win = s.players[0] || { name: 'Nobody', score: 0 };
  const iWon = win.sid === mp.sid && win.score > 0;
  const iHost = s.host === mp.sid;
  const again = h('button', { class: 'btn emerald', type: 'button' }, 'Play again', icon('arrow'));
  again.addEventListener('click', async () => {
    again.disabled = true;
    try { applyState(await rpc('room_start', { p_code: mp.code, p_player: me.id }), true); } catch (e) {}
    again.disabled = false;
  });
  // PARAGON and the lightning are kept for a perfect game: full marks on every question.
  const flawless = iWon && s.settings.end === 'questions' && win.score >= s.settings.count * MAX_PTS;
  const r = resultPanel(iWon ? 'You win' : win.name + ' wins', 0, 'Winning score', fmt(win.score) + ' points', true, flawless ? 'PARAGON' : iWon ? 'YOU WIN' : '');
  card.append(...[h('p', { class: 'eyebrow', style: 'margin-bottom:14px', text: 'Game over' }), r.panel,
    s.last ? h('p', { class: 'mp-status', text: 'Last answer: ' + (s.last.answer || '') }) : null,
    h('div', { class: 'actions' }, h('span'), h('div', { class: 'btns' },
      h('a', { class: 'btn ghost', href: '#casual' }, 'Leave room'),
      h('a', { class: 'btn sapphire', href: '#leaderboard', onclick: () => { lb.mode = 'rooms'; } }, 'Leaderboard'),
      iHost ? again : h('span', { class: 'soon', text: 'Waiting for the host…' })))].filter(Boolean));
  const key = 'end:' + s.game;
  if (mp.cheered !== key) {
    mp.cheered = key;
    if (flawless) { Sound.play('paragon'); burst(r.iconWrap, 36); storm(r.panel); }
    else if (iWon) { Sound.play('great'); burst(r.iconWrap, 36); }
    else Sound.play('skip');
  }
}

/* ---------- Leaderboard ----------
   Filter by game mode, rank by a type of score, over a period. Results are cached for 30 seconds. */
const LB_MODES = [['all', 'All modes'], ['daily', 'Daily challenge'], ['classic', 'Classic'], ['attack', 'Time attack'], ['survival', 'Survival'],
  ['rooms', 'Rooms (all)'], ['room_first', 'Rooms · First correct'], ['room_all', 'Rooms · Everyone answers']];
const LB_TYPES = [['best', 'Best score', 'points'], ['total', 'Total points', 'points'], ['wins', 'Room wins', 'wins'],
  ['accuracy', 'Accuracy', '%'], ['streak', 'Best streak', 'in a row'], ['games', 'Games played', 'games']];
const LB_PERIODS = [['today', 'Today'], ['week', 'Last 7 days'], ['all', 'All time']];
const LB_LABEL = Object.fromEntries(LB_MODES);
const lb = { mode: 'all', type: 'best', period: 'all', req: 0 };
const lbCache = new Map();
let lbPaint = null;
function lbChips(host, list, key) {
  const btns = list.map(([id, label]) => {
    const b = h('button', { class: 'chip', type: 'button', 'data-id': id }, label);
    b.addEventListener('click', () => { lb[key] = id; openBoard(); });
    return b;
  });
  host.replaceChildren(...btns);
  return () => btns.forEach((b, i) => b.setAttribute('aria-pressed', String(list[i][0] === lb[key])));
}
const lbRow = (r, unit, mine) => h('li', { class: 'lbrow' + (r.pos <= 3 ? ' p' + r.pos : '') + (mine ? ' me' : '') },
  h('span', { class: 'pos', text: String(r.pos) }),
  h('span', { class: 'who' }, r.name + (mine ? ' (you)' : ''), h('small', { text: fmt(r.games) + (Number(r.games) === 1 ? ' game' : ' games') })),
  h('span', { class: 'val' }, fmt(r.value), h('small', { text: unit })));
async function openBoard() {
  if (!lbPaint) {
    const a = lbChips($('#lb-modes'), LB_MODES, 'mode'), b = lbChips($('#lb-types'), LB_TYPES, 'type'), c = lbChips($('#lb-periods'), LB_PERIODS, 'period');
    lbPaint = () => { a(); b(); c(); };
  }
  if (!LB_LABEL[lb.mode]) lb.mode = 'all';
  lbPaint();
  const list = $('#lb-list'), meBox = $('#lb-me');
  const key = lb.mode + '|' + lb.type + '|' + lb.period, req = ++lb.req;
  const unit = LB_TYPES.find((t) => t[0] === lb.type)[2];
  const show = (d) => {
    const rows = d && Array.isArray(d.rows) ? d.rows : [];
    const inTop = !!(d && d.me && rows.some((r) => r.sid === d.sid));
    meBox.replaceChildren(...(d && d.me && !inTop
      ? [h('p', { class: 'sub', style: 'margin-bottom:8px', text: 'Your place' }), h('ol', { class: 'lb' }, lbRow(d.me, unit, true))] : []));
    if (!rows.length) {
      list.replaceChildren(h('p', { class: 'muted', text: lb.type === 'accuracy' ? 'Nobody has answered 20 questions here yet. Accuracy needs at least 20 answers.'
        : lb.type === 'wins' ? 'No room wins here yet. Win a room with at least two players to appear.'
        : 'No results here yet. Play a round and take first place.' }));
      return;
    }
    list.replaceChildren(h('ol', { class: 'lb' }, rows.map((r) => lbRow(r, unit, !!d.sid && r.sid === d.sid))));
  };
  const hit = lbCache.get(key);
  if (hit && Date.now() - hit.at < 30000) { show(hit.d); return; }
  list.replaceChildren(h('p', { class: 'loading', text: 'Reading the roll of honour…' }));
  try {
    const d = await rpc('leaderboard', { p_mode: lb.mode, p_type: lb.type, p_period: lb.period, p_player: me.id, p_limit: 50 });
    lbCache.set(key, { at: Date.now(), d });
    if (req === lb.req) show(d);
  } catch (e) {
    if (req === lb.req) list.replaceChildren(h('p', { class: 'err', text: 'The leaderboard could not be loaded. Check your connection.' }));
  }
}

/* ---------- Account: display name and personal record (no sign-up) ---------- */
async function loadAccount() {
  const box = $('#acc-stats');
  box.replaceChildren(h('p', { class: 'loading', text: 'Loading your record…' }));
  try {
    const d = (await rpc('player_stats', { p_player: me.id })) || {};
    if (location.hash !== '#account') return;
    const stat = (v, l) => h('div', { class: 'stat' }, h('b', { text: v }), h('span', { text: l }));
    const acc = Number(d.answered) > 0 ? Math.round(100 * Number(d.correct) / Number(d.answered)) + '%' : '–';
    const modes = Array.isArray(d.modes) ? d.modes : [];
    box.replaceChildren(
      h('div', { class: 'statgrid' }, stat(fmt(d.games || 0), 'Games played'), stat(fmt(d.points || 0), 'Total points'), stat(acc, 'Solo accuracy'),
        stat(fmt(d.streak || 0), 'Best streak'), stat(fmt(d.wins || 0), 'Room wins'), stat(fmt(d.rated || 0), 'Questions rated')),
      modes.length
        ? h('ol', { class: 'lb' }, modes.map((m) => h('li', { class: 'lbrow' },
          h('span', { class: 'pos', text: String(m.games) }),
          h('span', { class: 'who' }, LB_LABEL[m.mode] || m.mode, h('small', { text: Number(m.games) === 1 ? 'game played' : 'games played' })),
          h('span', { class: 'val' }, fmt(m.best), h('small', { text: 'best · average ' + fmt(m.avg) })))))
        : h('p', { class: 'muted', text: 'No finished games yet. Your results appear here after your first round.' }),
      h('p', { style: 'margin-top:24px' }, h('a', { class: 'btn emerald', href: '#leaderboard' }, 'See the leaderboard', icon('arrow'))));
  } catch (e) {
    box.replaceChildren(h('p', { class: 'err', text: 'Your record could not be loaded. Check your connection.' }));
  }
}
$('#acc-save').addEventListener('click', async () => {
  if (!nameOk()) { toast('Enter at least 2 letters.'); return; }
  try {
    const r = await rpc('player_rename', { p_player: me.id, p_name: me.name });
    if (r && r.name) setName(r.name);
    lbCache.clear();
    toast('Name saved.');
  } catch (e) { toast('The name could not be saved. Try again.'); }
});

/* ---------- Error log: the first few script errors of a visit are reported for the daily report ---------- */
let errCount = 0;
const logError = (msg, ctx) => {
  if (errCount++ >= 3) return;
  try {
    rpc('log_client_error', { p_player: me.id, p_message: String(msg).slice(0, 400), p_context: String(ctx || '') + ' @' + location.hash, p_ua: navigator.userAgent }).catch(() => {});
  } catch (e) {}
};
window.addEventListener('error', (ev) => { if (ev.message) logError(ev.message, String(ev.filename || '').split('/').pop() + ':' + ev.lineno); });
window.addEventListener('unhandledrejection', (ev) => logError('Unhandled: ' + ((ev.reason && ev.reason.message) || ev.reason), ''));

/* ---------- Router ---------- */
const VIEWS = ['home', 'casual', 'solo', 'game', 'host', 'newpublic', 'join', 'public', 'room', 'leaderboard', 'account', 'daily', 'survival'];
// After a reload inside a room, the saved code lets you walk straight back in with your score.
function tryRejoin() {
  if (mp.rejoining) return true;
  let code = null;
  try { code = sessionStorage.getItem('paragon-room'); } catch (e) {}
  if (!code || !nameOk()) return false;
  mp.rejoining = true;
  $$('.view').forEach((x) => { x.hidden = x.dataset.view !== 'room'; });
  roomRoot.replaceChildren(h('p', { class: 'loading', text: 'Rejoining your room…' }));
  const fail = () => { mp.rejoining = false; try { sessionStorage.removeItem('paragon-room'); } catch (e) {} location.replace('#casual'); };
  rpc('room_join', { p_code: code, p_player: me.id, p_name: me.name }).then((res) => {
    if (!(res && res.state)) { fail(); return; }
    mp.rejoining = false;
    enterRoom(res);
  }).catch(fail);
  return true;
}
function route() {
  const parts = location.hash.slice(1).split('/');
  let v = parts[0] || 'home';
  if (!VIEWS.includes(v)) v = 'home';
  closeThemes();
  if (v === 'daily') { startGame('daily'); return; }
  if (v === 'survival') { settings.mode = 'survival'; location.replace('#solo'); return; }
  if (v === 'game' && !game) { location.replace('#solo'); return; }
  if (v === 'room' && !mp.code) { if (!tryRejoin()) location.replace('#casual'); return; }
  if (v !== 'game' && game) { dropGame(); gameRoot.replaceChildren(); }
  if (v !== 'room' && mp.code) leaveRoom();
  const el = v === 'host' || v === 'newpublic' ? 'solo' : v;   // the setup screen is shared
  $$('.view').forEach((x) => { x.hidden = x.dataset.view !== el; });
  $$('[data-nav]').forEach((a) => { if (a.dataset.nav === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  if (el === 'solo') { intent = v === 'host' ? 'host' : v === 'newpublic' ? 'public' : 'solo'; loadCats(); sync(); }
  if (v === 'host' || v === 'newpublic' || v === 'join' || v === 'public') loadRealtime();   // warm up the live connection
  if (v === 'public') loadPublic();
  if (v === 'join' && parts[1]) {   // an invite link: #join/TIGER
    $('#jcode').value = parts[1].slice(0, 8).toUpperCase();
    if (nameOk()) joinRoom(parts[1], $('#join-err')); else $('#jname').focus();
  }
  if (v === 'leaderboard') openBoard();
  if (v === 'account') loadAccount();
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);
route();
}

/* ---------- Tile menu (retro skin) ----------
   The menu button opens a panel of tiles for every screen. Escape, the X, the backdrop
   or choosing a tile closes it; focus returns to the menu button. */
(() => {
  const menu = document.getElementById('menu');
  const btn = document.querySelector('.menu-btn');
  if (!menu || !btn) return;
  const panel = menu.querySelector('.menu-panel');
  const focusables = () => [...panel.querySelectorAll('a[href], button:not([disabled])')];
  const open = () => {
    menu.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    document.body.classList.add('menu-open');
    requestAnimationFrame(() => menu.classList.add('on'));
    const cur = panel.querySelector('[aria-current=page]') || focusables()[1];
    if (cur) cur.focus({ preventScroll: true });
  };
  const close = (refocus) => {
    if (menu.hidden) return;
    menu.classList.remove('on');
    menu.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('menu-open');
    if (refocus) btn.focus({ preventScroll: true });
  };
  btn.addEventListener('click', () => (menu.hidden ? open() : close(true)));
  menu.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-close]')) { close(true); return; }
    const link = ev.target.closest('a[href^="#"]');
    if (link && !link.hasAttribute('data-soon')) close(false);
  });
  document.addEventListener('keydown', (ev) => {
    if (menu.hidden) return;
    if (ev.key === 'Escape' && !document.querySelector('.theme-menu')) { close(true); return; }
    if (ev.key === 'Tab') {   // keep focus inside the open menu
      const f = focusables(), first = f[0], last = f[f.length - 1];
      if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); }
      else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
    }
  }, true);   // capture: runs before the theme menu's own Escape handler
  window.addEventListener('hashchange', () => close(false));
})();
