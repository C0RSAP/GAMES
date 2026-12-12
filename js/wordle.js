'use strict';
// ===== 8. Wordle (5 или 6 букв, слова не повторяются — хранятся в localStorage) =====
const VOCAB = { 5: new Set(WORDS5), 6: new Set(WORDS6) };
const loadUsed = () => { try { const d = JSON.parse(localStorage.getItem('wordle_used')) || {}; return { 5: new Set(d[5] || []), 6: new Set(d[6] || []) }; } catch (_) { return { 5: new Set(), 6: new Set() }; } };
const saveUsed = u => { try { localStorage.setItem('wordle_used', JSON.stringify({ 5: [...u[5]], 6: [...u[6]] })); } catch (_) { } };
function freshWord(n) {
  const u = loadUsed(); const all = secretPool(n); let pool = all.filter(w => !u[n].has(w));
  if (!pool.length) { u[n].clear(); pool = all; }
  const w = pick(pool); u[n].add(w); saveUsed(u); return w;
}
const KB = ['йцукенгшщзхъ', 'фывапролджэ', 'ячсмитьбю'];
const WC = { green: GREEN, yellow: YELLOW, gray: GRAY };

async function wordle() {
  FX.reset();
  const used = loadUsed(), ACC = LIME;
  const options = [5, 6].map(n => [n, n, n + ' букв',
    'Новых слов: ' + secretPool(n).filter(word => !used[n].has(word)).length]);
  const len = await configureGame('Wordle', 'Угадай слово за шесть попыток.', 'wordle', [{ options }]);
  if (len === null) return;
  const secret = freshWord(len), TRIES = 6, CELL = 54, GAP = 6;
  const grid = Array.from({ length: TRIES }, () => Array(len).fill('')), marks = Array(TRIES).fill(null), status = {};
  const S = { row: 0, col: 0, msg: '', until: 0, shakeUntil: 0, revealTime: 0 };
  const gx = (W - (len * CELL + (len - 1) * GAP)) / 2, gy = 58;
  const toast = (m, t) => { S.msg = m; S.until = t + 1700; };
  let kbRects = [];
  function check(guess) {
    const res = Array(len).fill('gray'), left = {};
    for (const c of secret) left[c] = (left[c] || 0) + 1;
    for (let i = 0; i < len; i++) if (guess[i] === secret[i]) { res[i] = 'green'; left[guess[i]]--; }
    for (let i = 0; i < len; i++) if (res[i] === 'gray' && (left[guess[i]] || 0) > 0) { res[i] = 'yellow'; left[guess[i]]--; }
    return res;
  }
  function submitWord(t) {
    if (S.col < len) { toast('Не хватает букв', t); S.shakeUntil = t + 400; sfx('bad'); return null; }
    const guess = grid[S.row].join('');
    if (!VOCAB[len].has(guess) && !NET[len].has(guess)) { toast('Нет такого слова', t); S.shakeUntil = t + 400; sfx('bad'); return null; }
    const res = check(guess); marks[S.row] = res;
    res.forEach((m, i) => { const ch = guess[i], o = status[ch]; if (!o || (o === 'gray') || (o === 'yellow' && m === 'green')) status[ch] = m; });
    sfx('hit'); S.revealTime = t; const won = guess === secret; S.row++; S.col = 0;
    if (won || S.row === TRIES) return won ? 'win' : 'lose';
    return null;
  }
  function draw(t) {
    backdrop(); text('WORDLE', W / 2, 30, { size: 26, bold: true, color: ACC });
    for (let r = 0; r < TRIES; r++) {
      const sh = (r === S.row && t < S.shakeUntil) ? Math.sin(t / 22) * 6 : 0;
      for (let c = 0; c < len; c++) {
        const x = gx + c * (CELL + GAP) + sh, y = gy + r * (CELL + GAP);
        let m = marks[r] && marks[r][c], ch = grid[r][c], flip = 1;
        if (m && r === S.row - 1 && S.revealTime) {
            let elapsed = t - S.revealTime - c * 150;
            if (elapsed < 0) m = null;
            else if (elapsed < 300) {
                let prog = elapsed / 300;
                flip = Math.abs(Math.cos(prog * Math.PI));
                if (prog < 0.5) m = null;
            }
        }
        g.save(); g.translate(x + CELL / 2, y + CELL / 2); g.scale(1, flip);
        if (m) panel(-CELL / 2, -CELL / 2, CELL, CELL, { fill: css(WC[m]), stroke: null, r: 8 });
        else panel(-CELL / 2, -CELL / 2, CELL, CELL, { fill: 'rgba(255,255,255,.05)', stroke: ch ? 'rgba(255,255,255,.55)' : 'rgba(255,255,255,.16)', r: 8, lw: 2 });
        if (ch) text(ch.toUpperCase(), 0, 1, { size: 30, bold: true });
        g.restore();
      }
    }
    const ky = 452;
    kbRects = [];
    KB.forEach((row, i) => {
      const hasActions = i === 2;
      const keyW = 40, gap = 5, actionW = 58;
      const rowWidth = row.length * (keyW + gap) - gap + (hasActions ? (actionW + gap) * 2 : 0);
      let x = (W - rowWidth) / 2;
      const y = ky + i * 46;
      if (hasActions) {
        const enterRect = [x, y, actionW, 42];
        const hov = inRect(mouse, enterRect);
        panel(x, y, actionW, 42, { fill: hov ? '#3c5742' : '#26382b', stroke: css(LIME, .4), r: 8 });
        text('ВВОД', x + actionW / 2, y + 21, { size: 12, bold: true, color: LIME });
        kbRects.push({ action: 'enter', rect: enterRect });
        x += actionW + gap;
      }
      for (const ch of row) {
        const st = status[ch];
        const rect = [x, y, keyW, 42];
        const baseColor = st ? WC[st] : [45, 62, 49];
        const fill = inRect(mouse, rect) ? css(light(baseColor, 18)) : css(baseColor);
        panel(x, y, keyW, 42, { fill, stroke: null, r: 8 });
        text(ch.toUpperCase(), x + keyW / 2, y + 21, { size: 17, bold: true });
        kbRects.push({ ch, rect });
        x += keyW + gap;
      }
      if (hasActions) {
        const delRect = [x, y, actionW, 42];
        const hov = inRect(mouse, delRect);
        panel(x, y, actionW, 42, { fill: hov ? '#483034' : '#2f2528', stroke: 'rgba(255,255,255,.15)', r: 8 });
        text('⌫', x + actionW / 2, y + 21, { size: 18, bold: true });
        kbRects.push({ action: 'back', rect: delRect });
      }
    });
    if (t < S.until) pill(S.msg, 430, GOLD);
    hints([['Enter', 'отправить'], ['⌫', 'стереть'], ['ESC', 'в меню']], H - 30);
  }
  let painted;
  for (;;) {
    const t = now(), { keys, clicks } = pump();
    let outcome = null;
    for (const e of keys) {
      if (is(e, 'Escape')) return;
      if (is(e, 'Backspace')) { if (S.col > 0) grid[S.row][--S.col] = ''; continue; }
      if (is(e, 'Enter', 'NumpadEnter')) { outcome = submitWord(t); if (outcome) break; continue; }
      const ch = ruLetter(e); if (ch && S.col < len) grid[S.row][S.col++] = ch;
    }
    if (!outcome) {
      for (const c of clicks) {
        const hit = kbRects.find(k => inRect(c, k.rect));
        if (!hit) continue;
        if (hit.action === 'back') { if (S.col > 0) grid[S.row][--S.col] = ''; }
        else if (hit.action === 'enter') { outcome = submitWord(t); if (outcome) break; }
        else if (hit.ch && S.col < len) grid[S.row][S.col++] = hit.ch;
      }
    }
    if (outcome) {
      const won = outcome === 'win';
      if (won) recordWin('wordle');
      await finishAnim(draw, 100);
      const r = await endScreen(won ? 'Угадано!' : 'Не угадал', won ? [`Слово: ${secret.toUpperCase()}`, `Попыток: ${S.row} из ${TRIES}`] : [`Слово было: ${secret.toUpperCase()}`], won ? GREEN : RED);
      return r === 'again' ? wordle() : undefined;
    }
    const animating = t < S.shakeUntil || (S.revealTime > 0 && t < S.revealTime + 300 + 150 * (len - 1));
    const message = t < S.until ? S.msg : '';
    const hoverKey = kbRects.findIndex(k => inRect(mouse, k.rect));
    const stamp = canvasRevision + '|' + message + '|' + hoverKey;
    if (animating || keys.length || clicks.length || stamp !== painted) draw(t);
    painted = animating ? undefined : stamp;
    await present();
  }
}
