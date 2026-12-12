'use strict';
// Общий холст, ввод, звук и эффекты.
let W = 960;
const H = 640, cv = document.getElementById('game');
let g = cv.getContext('2d');
let sizeLocked = false;
let renderQuality = 1;
let canvasRevision = 0;
let stageLayer;
let activeGameId = null;
let paused = false, pauseStartedAt = null, pausedTotalMs = 0, pauseResume = null, pauseOverlay = null;
const playArea = document.querySelector('.play-area');
const stage = document.querySelector('#play');
const touchDeck = document.querySelector('#touch-deck');
let touchMode = false;
try {
  touchMode = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
} catch (_) { }
document.documentElement.classList.toggle('touch-ui', touchMode);

function setTouchMode(next) {
  if (touchMode === next) return;
  touchMode = next;
  document.documentElement.classList.toggle('touch-ui', touchMode);
  updatePlayControls();
  if (sizeLocked) fit();
}
addEventListener('touchstart', () => setTouchMode(true), { passive: true, once: true });

async function runGame(entry, gameId = null) {
  activeGameId = gameId;
  if (gameId) recordGamePlay(gameId);
  paused = false;
  pauseStartedAt = null;
  pausedTotalMs = 0;
  pauseResume = null;
  pump();
  held.clear();
  activePointers.clear();
  Object.assign(mouse, { x: -1, y: -1, down: false, up: false, touch: false });
  applySize();
  FX.reset();
  sizeLocked = true;
  renderQuality = 1;
  lastPaint = nextPaint = undefined;
  slowFrames = sampleFrames = 0;
  renderTouchDeck(gameId);
  fit();
  updatePlayControls();
  cv.focus({ preventScroll: true });
  try {
    return await entry();
  } finally {
    closePause(false);
    activeGameId = null;
    if (touchDeck) { touchDeck.hidden = true; touchDeck.innerHTML = ''; touchDeck.dataset.game = ''; }
    sizeLocked = false;
    FX.reset();
    cv.style.transform = '';
    stageLayer?.remove();
    stageLayer = undefined;
    held.clear();
    activePointers.clear();
    pump();
  }
}
function fit() {
  const scale = Math.min(playArea.clientWidth / W, playArea.clientHeight / H);
  cv.style.width = W * scale + 'px';
  cv.style.height = H * scale + 'px';
  if (stageLayer) {
    stageLayer.style.width = cv.style.width;
    stageLayer.style.height = cv.style.height;
  }
  const maxScale = Math.sqrt(2300000 / (W * H));
  const pixelScale = Math.min(maxScale, scale * (devicePixelRatio || 1)) * renderQuality;
  if (pixelScale <= 0) return;
  const width = Math.round(W * pixelScale), height = Math.round(H * pixelScale);
  if (cv.width === width && cv.height === height && g.getTransform().a === width / W) return;
  canvasRevision++;
  cv.width = width;
  cv.height = height;
  g.setTransform(width / W, 0, 0, height / H, 0, 0);
}
function applySize() {
  if (sizeLocked) return;
  const aspect = playArea.clientWidth / Math.max(1, playArea.clientHeight);
  W = Math.round(H * Math.max(1.5, Math.min(3.2, aspect)));
}
function onViewportChange() {
  if (sizeLocked) fit();
}
addEventListener('resize', onViewportChange);
document.addEventListener('fullscreenchange', onViewportChange);
if (typeof ResizeObserver !== 'undefined' && playArea) {
  new ResizeObserver(() => { if (sizeLocked) fit(); }).observe(playArea);
}
async function toggleFull() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch (_) { }
}
cv.addEventListener('dblclick', toggleFull);
const FF = '"Segoe UI",system-ui,-apple-system,Roboto,Arial,sans-serif';
const INK = [245, 248, 238], MUTED = [166, 176, 167], FAINT = [124, 141, 127], LIME = [211, 250, 116], GOLD = [249, 207, 123],
  GREEN = [70, 199, 134], YELLOW = [214, 174, 89], GRAY = [57, 68, 60], RED = [255, 96, 110], WHITE = [255, 255, 255];
const PN = ['Зелёный', 'Синий', 'Оранжевый', 'Розовый'];
const PC = [[52, 232, 158], [88, 166, 255], [255, 159, 67], [255, 107, 190]];
const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const dark = (c, k) => c.map(v => v * k);
const light = (c, d = 60) => c.map(v => Math.min(255, v + d));
const ease = t => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const now = () => (pauseStartedAt !== null ? pauseStartedAt : performance.now()) - pausedTotalMs;

// ----- ввод -----
const held = new Set(), keyQ = [], clickQ = [], rclickQ = [], activePointers = new Map();
const mouse = { x: -1, y: -1, down: false, up: false, touch: false };
const pos = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height }; };
addEventListener('keydown', e => {
  if (e.code === 'F11') { e.preventDefault(); toggleFull(); return; }
  if (e.code === 'KeyM' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const tag = document.activeElement?.tagName;
    if (tag !== 'INPUT' && tag !== 'TEXTAREA' && activeGameId !== 'wordle' && activeGameId !== 'hangman') {
      toggleSound();
    }
  }
  if (!sizeLocked || paused || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target.closest?.('button, a') && !is(e, 'Escape')) return;
  if (e.code.startsWith('Arrow') || e.code === 'Space' || e.code === 'Backspace') e.preventDefault();
  if (!e.repeat) { held.add(e.code); keyQ.push(e); }
});
addEventListener('keyup', e => held.delete(e.code));
addEventListener('blur', () => {
  held.clear();
  activePointers.clear();
  mouse.down = false;
});
cv.addEventListener('contextmenu', e => { if (sizeLocked) e.preventDefault(); });
cv.addEventListener('pointerdown', e => {
  const isTouchPtr = e.pointerType === 'touch';
  if (isTouchPtr) setTouchMode(true);
  else if (e.pointerType === 'mouse' && touchMode && !matchMedia('(pointer: coarse)').matches) setTouchMode(false);
  const p = pos(e);
  if (e.button === 2) {
    if (e.isPrimary) Object.assign(mouse, p, { touch: isTouchPtr });
    rclickQ.push(p);
    return;
  }
  if (e.button !== 0 && !isTouchPtr) return;
  activePointers.set(e.pointerId, { x: p.x, y: p.y, type: e.pointerType });
  try { cv.setPointerCapture(e.pointerId); } catch (_) { }
  if (e.isPrimary) {
    Object.assign(mouse, p, { down: true, touch: isTouchPtr });
    clickQ.push(p);
  }
});
cv.addEventListener('pointermove', e => {
  const p = pos(e);
  if (activePointers.has(e.pointerId)) {
    activePointers.set(e.pointerId, { x: p.x, y: p.y, type: e.pointerType });
  }
  if (e.isPrimary) Object.assign(mouse, p, { touch: e.pointerType === 'touch' });
});
function releasePointer(e) {
  activePointers.delete(e.pointerId);
  if (e.isPrimary && (e.button === 0 || e.pointerType === 'touch' || e.type === 'lostpointercapture')) {
    mouse.down = false;
    mouse.up = true;
  }
}
cv.addEventListener('lostpointercapture', releasePointer);
addEventListener('pointerup', releasePointer);
addEventListener('pointercancel', releasePointer);
const pump = () => ({ keys: keyQ.splice(0), clicks: clickQ.splice(0), rclicks: rclickQ.splice(0) });
const is = (e, ...codes) => codes.includes(e.code);
const inRect = (p, r) => p.x >= r[0] && p.x <= r[0] + r[2] && p.y >= r[1] && p.y <= r[1] + r[3];
const RU = { KeyQ: 'й', KeyW: 'ц', KeyE: 'у', KeyR: 'к', KeyT: 'е', KeyY: 'н', KeyU: 'г', KeyI: 'ш', KeyO: 'щ', KeyP: 'з', BracketLeft: 'х', BracketRight: 'ъ', KeyA: 'ф', KeyS: 'ы', KeyD: 'в', KeyF: 'а', KeyG: 'п', KeyH: 'р', KeyJ: 'о', KeyK: 'л', KeyL: 'д', Semicolon: 'ж', Quote: 'э', KeyZ: 'я', KeyX: 'ч', KeyC: 'с', KeyV: 'м', KeyB: 'и', KeyN: 'т', KeyM: 'ь', Comma: 'б', Period: 'ю', Backquote: 'е' };
function ruLetter(e) { // русская буква при любой раскладке; ё -> е
  const k = (e.key || '').toLowerCase();
  if (k.length === 1 && /[а-яё]/.test(k)) return k === 'ё' ? 'е' : k;
  if (k.length === 1 && !/[a-z]/.test(k)) return null;
  return RU[e.code] || null;
}

// ----- звук (WebAudio) -----
let ac = null;
const STATE = { mute: false };
try { STATE.mute = localStorage.getItem('arcada_mute') === '1'; } catch (_) { }
function syncSoundButtons() {
  const lobbySound = document.querySelector('#sound');
  if (lobbySound) {
    lobbySound.setAttribute('aria-pressed', String(!STATE.mute));
    lobbySound.textContent = STATE.mute ? 'Звук: выкл' : 'Звук: вкл';
  }
  const playSound = document.querySelector('#play-sound');
  if (playSound) {
    playSound.setAttribute('aria-pressed', String(!STATE.mute));
    playSound.textContent = STATE.mute ? '🔇' : '🔊';
    playSound.setAttribute('aria-label', STATE.mute ? 'Включить звук' : 'Выключить звук');
  }
}
function toggleSound() {
  STATE.mute = !STATE.mute;
  try { localStorage.setItem('arcada_mute', STATE.mute ? '1' : '0'); } catch (_) { }
  syncSoundButtons();
}
syncSoundButtons();

// ----- статистика и рекорды -----
const STATS_KEY = 'arcada_stats_v1';
function loadStats() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STATS_KEY));
    if (parsed && typeof parsed === 'object') {
      return { games: parsed.games || {}, recent: Array.isArray(parsed.recent) ? parsed.recent : [] };
    }
  } catch (_) { }
  return { games: {}, recent: [] };
}
function saveStats(stats) {
  try { localStorage.setItem(STATS_KEY, JSON.stringify(stats)); } catch (_) { }
  window.dispatchEvent(new CustomEvent('arcada:stats'));
}
function recordGamePlay(id) {
  if (!id) return;
  const stats = loadStats();
  const entry = stats.games[id] || { plays: 0, wins: 0 };
  entry.plays = (entry.plays || 0) + 1;
  entry.lastPlayed = Date.now();
  stats.games[id] = entry;
  stats.recent = [id, ...stats.recent.filter(item => item !== id)].slice(0, 5);
  saveStats(stats);
}
function recordWin(id) {
  if (!id) return;
  const stats = loadStats();
  const entry = stats.games[id] || { plays: 0, wins: 0 };
  entry.wins = (entry.wins || 0) + 1;
  stats.games[id] = entry;
  saveStats(stats);
}
function recordBestScore(id, value, opts = {}) {
  if (!id || typeof value !== 'number' || Number.isNaN(value)) return null;
  const { lowerIsBetter = false, label = String(value) } = opts;
  const stats = loadStats();
  const entry = stats.games[id] || { plays: 0, wins: 0 };
  const prev = entry.best;
  const isNewBest = prev === undefined || (lowerIsBetter ? value < prev : value > prev);
  if (isNewBest) {
    entry.best = value;
    entry.bestLabel = label;
    stats.games[id] = entry;
    saveStats(stats);
  }
  return { isNewBest, best: entry.best, bestLabel: entry.bestLabel || String(entry.best) };
}
function getGameStats(id) {
  return loadStats().games[id] || null;
}
function tone(f, ms, vol = .2, type = 'square', slide = 0) {
  if (STATE.mute) return;
  try {
    ac = ac || new AudioContext(); if (ac.state === 'suspended') ac.resume();
    const o = ac.createOscillator(), v = ac.createGain(), t = ac.currentTime, d = ms / 1000;
    o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(Math.max(20, f + slide * d), t + d);
    v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(.001, t + d);
    o.connect(v).connect(ac.destination); o.start(t); o.stop(t + d);
  } catch (_) { }
}
const SND = { shoot: [700, 100, .16, 'square', -4000], coin: [880, 80, .18, 'square', 2500], hit: [220, 90, .26, 'square', -600], boom: [90, 350, .4, 'sawtooth', -60], bonus: [500, 220, .22, 'sine', 2500], bad: [160, 250, .26, 'square', -250], go: [1000, 300, .26, 'square', 0], beep: [440, 120, .18, 'sine', 0] };
const sfx = n => tone(...SND[n]);

// ----- эффекты -----
const FX = { p: [], f: [], shake: 0, reset() { applySize(); this.p.length = 0; this.f.length = 0; this.shake = 0; } };
function burst(x, y, c, n = 14, speed = 4, life = 40, size = 4) {
  for (let i = 0; i < n; i++) { const a = rnd(0, 6.283), s = rnd(.3, 1) * speed; FX.p.push([x, y, Math.cos(a) * s, Math.sin(a) * s, life, life, c, size]); }
}
function floater(x, y, s, c) { FX.f.push([x, y, s, c, 48]); }
function updateFx(step = 1) {
  let live = 0;
  for (const f of FX.f) {
    f[1] -= 1.1 * step;
    f[4] -= step;
    if (f[4] > 0) FX.f[live++] = f;
  }
  FX.f.length = live;
  live = 0;
  const drag = Math.pow(.96, step);
  for (const p of FX.p) {
    p[0] += p[2] * step; p[1] += p[3] * step; p[2] *= drag; p[3] *= drag;
    p[4] -= step;
    if (p[4] > 0) FX.p[live++] = p;
  }
  FX.p.length = live;
}
function drawFx() { for (const [x, y, s, c, l] of FX.f) text(s, x, y, { size: 26, bold: true, color: c, shadow: true, alpha: Math.min(1, l / 28) }); for (const [x, y, , , l, m, c, s] of FX.p) { g.fillStyle = css(c, l / m); g.beginPath(); g.arc(x, y, Math.max(1, s * l / m), 0, 6.283); g.fill(); } }

// ----- рисование -----
function text(s, x, y, o = {}) {
  const { size = 19, bold = false, color = INK, align = 'center', base = 'middle', alpha = 1, shadow = false } = o;
  g.font = `${bold ? '700 ' : ''}${size}px ${FF}`; g.textAlign = align; g.textBaseline = base;
  if (shadow) { g.fillStyle = 'rgba(0,0,0,.45)'; g.fillText(s, x + 1, y + 2); }
  const previousAlpha = g.globalAlpha;
  g.globalAlpha = previousAlpha * alpha; g.fillStyle = css(color); g.fillText(s, x, y); g.globalAlpha = previousAlpha;
}
const textWidths = new Map();
function tw(s, size = 19, bold = false) {
  const font = `${bold ? '700 ' : ''}${size}px ${FF}`, key = font + '|' + s;
  if (textWidths.has(key)) return textWidths.get(key);
  g.font = font;
  const width = g.measureText(s).width;
  if (textWidths.size >= 256) textWidths.clear();
  textWidths.set(key, width);
  return width;
}
function panel(x, y, w, h, o = {}) {
  const { fill = '#191f1b', stroke = '#303932', r = 13, lw = 1 } = o;
  g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill();
  if (stroke) { g.lineWidth = lw; g.strokeStyle = stroke; g.stroke(); }
}
function line(x1, y1, x2, y2, color, width) {
  g.strokeStyle = css(color);
  g.lineWidth = width;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x1, y1);
  g.lineTo(x2, y2);
  g.stroke();
}
function disc(x, y, r, c) { g.beginPath(); g.arc(x, y, Math.max(0, r), 0, 6.283); g.fillStyle = css(c); g.fill(); }
const glowSprites = new Map();
function glow(x, y, r, c) {
  if (r <= 0) return;
  const key = css(c);
  let sprite = glowSprites.get(key);
  if (!sprite) {
    sprite = document.createElement('canvas');
    sprite.width = sprite.height = 96;
    const ctx = sprite.getContext('2d');
    const gr = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
    gr.addColorStop(0, css(c, .9));
    gr.addColorStop(1, css(c, 0));
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, 96, 96);
    if (glowSprites.size >= 48) glowSprites.delete(glowSprites.keys().next().value);
    glowSprites.set(key, sprite);
  }
  g.globalCompositeOperation = 'lighter';
  g.drawImage(sprite, x - r, y - r, 2 * r, 2 * r);
  g.globalCompositeOperation = 'source-over';
}
function backdrop() {
  g.clearRect(0, 0, W, H);
}

// Перерисовываем фон отдельно от движущихся элементов.
function paintStageLayer(draw) {
  if (!stageLayer) {
    stageLayer = document.createElement('canvas');
    stageLayer.className = 'stage-layer';
    stageLayer.setAttribute('aria-hidden', 'true');
    playArea.prepend(stageLayer);
  }
  stageLayer.style.width = cv.style.width;
  stageLayer.style.height = cv.style.height;
  if (stageLayer.width !== cv.width) stageLayer.width = cv.width;
  if (stageLayer.height !== cv.height) stageLayer.height = cv.height;
  const previous = g;
  g = stageLayer.getContext('2d');
  g.save();
  try {
    g.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
    g.clearRect(0, 0, W, H);
    draw();
  } finally {
    g.restore();
    g = previous;
  }
}
const utilityTheme = getComputedStyle(document.documentElement);
const hintButton = {
  fill: utilityTheme.getPropertyValue('--utility-bg').trim(),
  stroke: utilityTheme.getPropertyValue('--border').trim(),
  r: parseFloat(utilityTheme.getPropertyValue('--utility-radius'))
};
function hints(items, y = H - 36) {
  if (!items.length || (touchMode && touchDeck && !touchDeck.hidden)) return;
  const gap = 18, labelGap = 8;
  const parts = items.map(([key, label]) => ({
    key, label, keyWidth: Math.max(28, tw(key, 13, true) + 18), labelWidth: tw(label, 14)
  }));
  const width = parts.reduce((sum, part) => sum + part.keyWidth + labelGap + part.labelWidth, 0) + gap * (parts.length - 1);
  let x = (W - width) / 2;
  for (const { key, label, keyWidth, labelWidth } of parts) {
    panel(x, y, keyWidth, 26, hintButton);
    text(key, x + keyWidth / 2, y + 13, { size: 13, bold: true });
    text(label, x + keyWidth + labelGap, y + 13, { size: 14, color: MUTED, align: 'left' });
    x += keyWidth + labelGap + labelWidth + gap;
  }
}
function chip(x, y, label, c, align = 'left') {
  const w = tw(label, 19) + 46, rx = align === 'left' ? x : x - w;
  panel(rx, y, w, 36, { fill: '#191f1b', stroke: css(c, .6), r: 18 });
  disc(rx + 19, y + 18, 6, c); text(label, rx + 33, y + 18, { align: 'left' });
}
function pill(label, y, c = GOLD) {
  const w = tw(label, 19) + 40; panel(W / 2 - w / 2, y - 18, w, 36, { fill: '#191f1b', stroke: css(c, .5), r: 18 });
  text(label, W / 2, y, { color: c });
}
const FRAME_MS = 1000 / 60;
let lastPaint, nextPaint, slowFrames = 0, sampleFrames = 0;
async function waitWhilePaused() {
  if (!paused) return;
  await new Promise(resolve => { pauseResume = resolve; });
  lastPaint = nextPaint = undefined;
}
async function frame() {
  if (paused) await waitWhilePaused();
  return new Promise(resolve => {
    function tick(t) {
      // Сохраняем 60 шагов игры в секунду и на экранах 120/144 Гц.
      if (nextPaint !== undefined && t + 1.5 < nextPaint) {
        requestAnimationFrame(tick);
        return;
      }
      const gap = t - lastPaint;
      nextPaint = nextPaint === undefined || gap > 100
        ? t + FRAME_MS
        : nextPaint + FRAME_MS;
      if (nextPaint <= t) nextPaint = t + FRAME_MS;
      lastPaint = t;
      if (gap > 0 && gap < 100) {
        if (gap > 24) slowFrames++;
        if (++sampleFrames === 120) {
          if (slowFrames >= 35 && renderQuality > .78) {
            renderQuality = Math.max(.78, renderQuality * .89);
            fit();
          }
          slowFrames = sampleFrames = 0;
        }
      }
      resolve(t);
    }
    requestAnimationFrame(tick);
  });
}
async function displayFrame() {
  if (paused) await waitWhilePaused();
  return new Promise(resolve => requestAnimationFrame(resolve));
}

function simulationClock() {
  let prev = now(), accumulated = 0;
  return (time, update) => {
    accumulated += Math.min(FRAME_MS * 3, Math.max(0, time - prev));
    prev = time;
    while (accumulated + .01 >= FRAME_MS) {
      accumulated -= FRAME_MS;
      update(time - Math.max(0, accumulated));
      updateFx();
    }
    return Math.max(0, accumulated / FRAME_MS);
  };
}
const interpolate = (previous, current, mix) => previous + (current - previous) * mix;

function shakeStage(step = 1) {
  if (FX.shake > .5) {
    cv.style.transform = `translate(${rnd(-1, 1) * FX.shake}px,${rnd(-1, 1) * FX.shake}px)`;
    FX.shake *= Math.pow(.88, step);
  } else {
    FX.shake = 0;
    if (cv.style.transform) cv.style.transform = '';
  }
}
function present() { shakeStage(); return frame(); }
function presentLive(step) { shakeStage(step); return displayFrame(); }
async function finishAnim(draw, frames = 45) { for (let i = 0; i < frames; i++) { pump(); draw(now()); updateFx(); drawFx(); await present(); } }
async function countdown(draw, secs = 3) { // 3-2-1-GO; false если нажали Esc
  const t0 = now(); let last = -1;
  for (;;) {
    if (pump().keys.some(e => is(e, 'Escape'))) return false;
    const t = now(), el = (t - t0) / 1000;
    if (el >= secs + .5) return true;
    draw(t);
    const step = el < secs ? Math.floor(el) : secs;
    if (step !== last) { last = step; sfx(step === secs ? 'go' : 'beep'); }
    const fr = el < secs ? el % 1 : (el - secs) / .5;
    g.save(); g.translate(W / 2, H / 2); const k = 1.25 - .25 * ease(fr * 2); g.scale(k, k);
    g.globalAlpha = 1 - Math.max(0, fr - .55) / .45;
    text(el < secs ? String(secs - step) : 'GO!', 0, 0, { size: 112, bold: true, color: el < secs ? GOLD : GREEN });
    g.restore(); await present();
  }
}
async function endScreen(title, lines, accent = GOLD, meta = {}) {
  sfx('bonus');
  const menu = document.createElement('section');
  menu.className = 'mode-picker result-picker';
  menu.innerHTML = `
    <div class="result-card">
      <span class="record-badge" hidden></span>
      <h2></h2>
      <div class="result-lines"></div>
      <div class="result-actions">
        <button type="button" class="primary">Ещё раз</button>
        <button type="button" class="utility">В меню</button>
      </div>
    </div>`;
  const badge = menu.querySelector('.record-badge');
  if (meta.record) {
    badge.hidden = false;
    badge.textContent = meta.record.isNewBest ? '🏆 Новый рекорд!' : `Рекорд: ${meta.record.bestLabel}`;
  }
  const heading = menu.querySelector('h2');
  heading.textContent = title;
  heading.style.color = css(accent);
  for (const line of lines) {
    const paragraph = document.createElement('p');
    paragraph.textContent = line;
    menu.querySelector('.result-lines').append(paragraph);
  }
  const [again, exit] = menu.querySelectorAll('button');
  again.addEventListener('click', () => menu.dispatchEvent(new Event('again')));
  exit.addEventListener('click', () => menu.dispatchEvent(new Event('cancel')));
  return (await showGameMenu(menu, again, event => {
    if (is(event, 'KeyR') || (is(event, 'Enter', 'NumpadEnter', 'Space') && !event.target.closest('button, a'))) {
      menu.dispatchEvent(new Event('again'));
    }
  })) ?? 'menu';
}

function updatePlayControls() {
  const pauseBtn = document.querySelector('#play-pause');
  const inMenu = !!playArea.querySelector('.mode-picker:not(.pause-picker)');
  if (pauseBtn) {
    pauseBtn.hidden = inMenu;
    pauseBtn.textContent = paused ? '▶' : '⏸';
    pauseBtn.setAttribute('aria-label', paused ? 'Продолжить' : 'Пауза');
  }
  if (touchDeck) {
    const hasControls = touchDeck.childElementCount > 0;
    const shouldShow = touchMode && hasControls && !inMenu && !paused;
    if (touchDeck.hidden === shouldShow) {
      touchDeck.hidden = !shouldShow;
      if (sizeLocked) fit();
    }
  }
}

function touchBtn(label, opts = {}) {
  const { code, tap, toggle, className = '', ariaLabel } = opts;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `touch-btn ${className}`.trim();
  btn.textContent = label;
  if (ariaLabel) btn.setAttribute('aria-label', ariaLabel);
  if (toggle) {
    btn.setAttribute('aria-pressed', 'false');
    btn.addEventListener('pointerdown', e => {
      e.preventDefault();
      const next = btn.getAttribute('aria-pressed') !== 'true';
      btn.setAttribute('aria-pressed', String(next));
      if (next) held.add(toggle);
      else held.delete(toggle);
    });
    return btn;
  }
  if (tap) {
    btn.addEventListener('pointerdown', e => {
      e.preventDefault();
      btn.classList.add('is-active');
      keyQ.push({ code: tap });
    });
    const clear = () => btn.classList.remove('is-active');
    btn.addEventListener('pointerup', clear);
    btn.addEventListener('pointercancel', clear);
    return btn;
  }
  if (code) {
    const activePtrs = new Set();
    const down = e => {
      e.preventDefault();
      activePtrs.add(e.pointerId);
      try { btn.setPointerCapture(e.pointerId); } catch (_) { }
      btn.classList.add('is-active');
      if (!held.has(code)) {
        held.add(code);
        keyQ.push({ code });
      }
    };
    const up = e => {
      activePtrs.delete(e.pointerId);
      if (activePtrs.size === 0) {
        btn.classList.remove('is-active');
        held.delete(code);
      }
    };
    btn.addEventListener('pointerdown', down);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('lostpointercapture', up);
  }
  return btn;
}

function makeDpad(codes, className = '') {
  const pad = document.createElement('div');
  pad.className = `touch-dpad ${className}`.trim();
  const [up, down, left, right] = codes;
  pad.append(
    touchBtn('▲', { code: up, className: 'dpad-up', ariaLabel: 'Вверх' }),
    touchBtn('◀', { code: left, className: 'dpad-left', ariaLabel: 'Влево' }),
    touchBtn('▶', { code: right, className: 'dpad-right', ariaLabel: 'Вправо' }),
    touchBtn('▼', { code: down, className: 'dpad-down', ariaLabel: 'Вниз' })
  );
  return pad;
}

function renderTouchDeck(gameId) {
  if (!touchDeck) return;
  touchDeck.innerHTML = '';
  touchDeck.dataset.game = gameId || '';
  touchDeck.className = 'touch-deck';
  if (!gameId) { touchDeck.hidden = true; return; }

  if (gameId === 'pacman') {
    touchDeck.classList.add('touch-deck-center');
    const tip = document.createElement('span');
    tip.className = 'touch-tip';
    tip.textContent = 'Свайп по экрану или кнопки';
    touchDeck.append(makeDpad(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']), tip);
  } else if (gameId === 'race') {
    touchDeck.classList.add('touch-deck-split');
    touchDeck.append(
      touchBtn('◀ Влево', { code: 'ArrowLeft', className: 'touch-wide' }),
      touchBtn('Вправо ▶', { code: 'ArrowRight', className: 'touch-wide' })
    );
  } else if (gameId === 'flappy') {
    touchDeck.classList.add('touch-deck-center');
    touchDeck.append(touchBtn('ПРЫЖОК ▲', { tap: 'Space', className: 'touch-primary touch-wide' }));
  } else if (gameId === 'pong') {
    touchDeck.classList.add('touch-deck-split');
    const left = document.createElement('div');
    left.className = 'touch-col';
    left.innerHTML = '<span class="touch-label">Игрок 1</span>';
    left.append(touchBtn('▲', { code: 'KeyW', ariaLabel: 'Вверх' }), touchBtn('▼', { code: 'KeyS', ariaLabel: 'Вниз' }));
    const right = document.createElement('div');
    right.className = 'touch-col';
    right.innerHTML = '<span class="touch-label">Игрок 2</span>';
    right.append(touchBtn('▲', { code: 'ArrowUp', ariaLabel: 'Вверх' }), touchBtn('▼', { code: 'ArrowDown', ariaLabel: 'Вниз' }));
    touchDeck.append(left, right);
  } else if (gameId === 'duel') {
    touchDeck.classList.add('touch-deck-split');
    touchDeck.append(
      touchBtn('⚡ ИГРОК 1', { tap: 'KeyA', className: 'touch-wide touch-p1' }),
      touchBtn('⚡ ИГРОК 2', { tap: 'KeyL', className: 'touch-wide touch-p2' })
    );
  } else if (gameId === 'sumo') {
    touchDeck.classList.add('touch-deck-split');
    const p1 = document.createElement('div');
    p1.className = 'touch-group';
    p1.innerHTML = '<span class="touch-label">Игрок 1</span>';
    p1.append(makeDpad(['KeyW', 'KeyS', 'KeyA', 'KeyD'], 'touch-dpad-compact'));
    const p2 = document.createElement('div');
    p2.className = 'touch-group';
    p2.innerHTML = '<span class="touch-label">Игрок 2</span>';
    p2.append(makeDpad(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'], 'touch-dpad-compact'));
    touchDeck.append(p1, p2);
  } else if (gameId === 'billiards' || gameId === 'billiards-3d') {
    touchDeck.classList.add('touch-deck-pool');
    const aimRow = document.createElement('div');
    aimRow.className = 'touch-row';
    aimRow.append(
      touchBtn('◀ Прицел', { code: 'ArrowLeft' }),
      touchBtn('Точно', { toggle: 'ShiftLeft' }),
      touchBtn('Прицел ▶', { code: 'ArrowRight' })
    );
    const actRow = document.createElement('div');
    actRow.className = 'touch-row';
    actRow.append(
      touchBtn('🎱 УДАР (держи)', { code: 'Space', className: 'touch-primary touch-grow' }),
      touchBtn('Поставить', { tap: 'Enter' }),
      touchBtn('Луза', { tap: 'KeyP' })
    );
    touchDeck.append(aimRow, actRow);
  } else if (gameId === 'slots') {
    touchDeck.classList.add('touch-deck-slots');
    const row = document.createElement('div');
    row.className = 'touch-row';
    row.append(
      touchBtn('− Ставка', { tap: 'ArrowDown' }),
      touchBtn('КРУТИТЬ', { tap: 'Space', className: 'touch-primary touch-grow' }),
      touchBtn('+ Ставка', { tap: 'ArrowUp' }),
      touchBtn('Авто', { tap: 'KeyA' })
    );
    touchDeck.append(row);
  } else if (gameId === 'mines') {
    touchDeck.classList.add('touch-deck-center');
    const row = document.createElement('div');
    row.className = 'touch-row';
    row.append(touchBtn('⛏ / 🚩 Переключить режим', { tap: 'KeyF', className: 'touch-wide' }));
    touchDeck.append(row);
  } else if (gameId === 'airhockey') {
    touchDeck.classList.add('touch-deck-center');
    const tip = document.createElement('span');
    tip.className = 'touch-tip';
    tip.textContent = 'Води пальцем по своей половине поля';
    touchDeck.append(tip);
  }
}

function closePause(exitToMenu = false) {
  if (!paused && !pauseOverlay) return;
  if (pauseStartedAt !== null) {
    pausedTotalMs += performance.now() - pauseStartedAt;
    pauseStartedAt = null;
  }
  paused = false;
  pauseOverlay?.remove();
  pauseOverlay = null;
  window.removeEventListener('keydown', onPauseKey, true);
  held.clear();
  pump();
  if (exitToMenu) keyQ.push({ code: 'Escape' });
  const resume = pauseResume;
  pauseResume = null;
  updatePlayControls();
  cv.focus({ preventScroll: true });
  resume?.();
}

function onPauseKey(e) {
  if (!paused || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  if (is(e, 'Escape')) {
    e.preventDefault();
    e.stopImmediatePropagation();
    closePause(false);
  }
}

function openPause() {
  if (!sizeLocked || paused || playArea.querySelector('.mode-picker')) return;
  paused = true;
  pauseStartedAt = performance.now();
  held.clear();
  mouse.down = false;
  const overlay = document.createElement('section');
  overlay.className = 'mode-picker result-picker pause-picker';
  overlay.innerHTML = `
    <div class="result-card">
      <h2>Пауза</h2>
      <div class="result-lines"><p></p></div>
      <div class="result-actions">
        <button type="button" class="primary">Продолжить</button>
        <button type="button" class="utility" data-sound-btn></button>
        <button type="button" class="utility">В меню</button>
      </div>
    </div>`;
  const titleText = document.querySelector('#play-title')?.textContent || 'Игра';
  overlay.querySelector('.result-lines p').textContent = titleText;
  const [resumeBtn, soundBtn, exitBtn] = overlay.querySelectorAll('button');
  const syncOverlaySound = () => {
    soundBtn.textContent = STATE.mute ? 'Звук: выкл' : 'Звук: вкл';
  };
  syncOverlaySound();
  resumeBtn.addEventListener('click', () => closePause(false));
  soundBtn.addEventListener('click', () => { toggleSound(); syncOverlaySound(); });
  exitBtn.addEventListener('click', () => closePause(true));
  pauseOverlay = overlay;
  playArea.append(overlay);
  updatePlayControls();
  window.addEventListener('keydown', onPauseKey, true);
  resumeBtn.focus({ preventScroll: true });
}

function showGameMenu(menu, initial, handleKey) {
  closePause(false);
  playArea.append(menu);
  updatePlayControls();
  cv.setAttribute('aria-hidden', 'true');
  initial.focus({ preventScroll: true });
  return new Promise(resolve => {
    const back = document.querySelector('#back');
    function finish(value) {
      stage.removeEventListener('keydown', onKey);
      back.removeEventListener('click', cancel);
      menu.remove();
      updatePlayControls();
      cv.removeAttribute('aria-hidden');
      cv.focus({ preventScroll: true });
      pump();
      held.clear();
      resolve(value);
    }
    const cancel = () => finish(null);
    function onKey(e) {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (is(e, 'Escape')) {
        e.preventDefault();
        cancel();
      } else handleKey(e);
    }
    stage.addEventListener('keydown', onKey);
    back.addEventListener('click', cancel);
    menu.addEventListener('cancel', cancel, { once: true });
    menu.addEventListener('again', () => finish('again'), { once: true });
    menu.addEventListener('submit', event => {
      event.preventDefault();
      finish(menu.getValues());
    }, { once: true });
  });
}

function configureGame(title, description, art, groups, instant = true) {
  const menu = document.createElement('form');
  menu.className = 'mode-picker';
  const wordArt = art === 'hangman' || art === 'wordle';
  if (wordArt) menu.classList.add('mode-word-art');
  menu.setAttribute('aria-labelledby', 'mode-title');
  menu.innerHTML = `
    <div class="mode-shell">
      <div class="mode-media"><canvas class="mode-art" aria-hidden="true"></canvas></div>
      <div class="mode-content">
        <h1 id="mode-title"></h1>
        <p></p>
        <div class="mode-groups"></div>
      </div>
    </div>`;
  menu.querySelector('h1').textContent = title;
  menu.querySelector('p').textContent = description;
  const canvas = menu.querySelector('canvas');
  const pool = art === 'pool' || art === 'pool-3d';
  const artHeight = wordArt ? 200 : 110;
  canvas.width = pool ? 780 : 540;
  canvas.height = pool ? 360 : artHeight * 2;
  if (pool) drawFeatureArt(canvas, art === 'pool-3d');
  else {
    const ctx = canvas.getContext('2d');
    ctx.scale(2, 2);
    drawGameArt(canvas, art, '#a7d69e', artHeight);
  }
  const values = groups.map(group => group.initial);
  const buttons = [];
  const groupRoot = menu.querySelector('.mode-groups');
  for (const [i, group] of groups.entries()) {
    const row = document.createElement('fieldset');
    row.className = 'mode-options';
    if (group.label) {
      const legend = document.createElement('legend');
      legend.textContent = group.label;
      row.append(legend);
    }
    const choices = [];
    for (const [key, value, label, detail] of group.options) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'mode-option';
      button.innerHTML = '<strong></strong><small></small><kbd></kbd>';
      button.querySelector('strong').textContent = label;
      button.querySelector('small').textContent = detail;
      button.querySelector('kbd').textContent = key;
      if (!instant) button.setAttribute('aria-pressed', String(value === group.initial));
      button.addEventListener('click', () => {
        values[i] = value;
        if (instant) menu.requestSubmit();
        else for (const item of choices) item.setAttribute('aria-pressed', String(item === button));
      });
      choices.push(button);
      buttons.push({ key, button });
      row.append(button);
    }
    groupRoot.append(row);
  }
  if (!instant) {
    const start = document.createElement('button');
    start.type = 'submit';
    start.className = 'primary';
    start.textContent = 'Начать игру';
    groupRoot.append(start);
  }
  menu.getValues = () => instant ? values[0] : values;
  return showGameMenu(menu, buttons[0].button, event => {
    const shortcut = buttons.find(({ key }) => is(event, 'Digit' + key, 'Numpad' + key));
    if (shortcut) {
      event.preventDefault();
      shortcut.button.focus();
      shortcut.button.click();
      return;
    }
    if (!instant && is(event, 'Enter', 'NumpadEnter')) {
      event.preventDefault();
      menu.requestSubmit();
    }
    const direction = is(event, 'ArrowDown', 'ArrowRight') ? 1 : is(event, 'ArrowUp', 'ArrowLeft') ? -1 : 0;
    if (direction) {
      event.preventDefault();
      const index = buttons.findIndex(({ button }) => button === document.activeElement);
      buttons[(index + direction + buttons.length) % buttons.length].button.focus();
    }
  });
}

function chooseOpponent(title, description, art = 'pool') {
  return configureGame(title, description, art, [{ options: [
    [1, true, 'Против робота', 'Одиночная партия'],
    [2, false, 'Вдвоём', 'По очереди за одним экраном']
  ] }]);
}


document.querySelector('#back').addEventListener('click', () => {
  if (paused) closePause(true);
  else keyQ.push({ code: 'Escape' });
});
document.querySelector('#play-pause')?.addEventListener('click', () => {
  if (paused) closePause(false);
  else openPause();
});
document.querySelector('#play-sound')?.addEventListener('click', () => {
  toggleSound();
  if (!playArea.querySelector('.mode-picker')) cv.focus({ preventScroll: true });
});
document.querySelector('#play-fullscreen').addEventListener('click', () => {
  toggleFull();
  if (!playArea.querySelector('.mode-picker')) cv.focus({ preventScroll: true });
});
document.querySelector('#pool-camera').addEventListener('click', () => {
  keyQ.push({ code: 'KeyV' });
  cv.focus({ preventScroll: true });
});

function bakeSprite(width, height, draw) {
  const sprite = document.createElement('canvas');
  sprite.width = width;
  sprite.height = height;
  const previous = g;
  try {
    g = sprite.getContext('2d');
    draw();
  } finally {
    g = previous;
  }
  return sprite;
}
