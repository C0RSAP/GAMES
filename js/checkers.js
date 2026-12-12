'use strict';
// ===== Шашки (русские правила): дальнобойные дамки, обязательное взятие + сильный робот =====
async function checkers() {
  const mode = await configureGame('Шашки', 'Русские шашки: обязательное взятие, длинные ходы дамок и превращение на последней линии.', 'checkers', [{
    options: [
      [1, 'ai-med', 'Против робота (средний)', 'Просчёт на 4 хода вперёд'],
      [2, 'ai-hard', 'Против робота (сильный)', 'Глубокий поиск Alpha-Beta'],
      [3, 'pvp', 'Вдвоём', 'По очереди за одним экраном']
    ]
  }]);
  if (!mode) return false;

  const isAI = mode !== 'pvp';
  const aiDepth = mode === 'ai-hard' ? 6 : 4;

  function initBoard() {
    const b = new Int8Array(64);
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        if ((r + c) % 2 === 1) {
          if (r < 3) b[r * 8 + c] = -1;
          else if (r > 4) b[r * 8 + c] = 1;
        }
      }
    }
    return b;
  }

  const DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];

  function captureChains(board, sq, piece, side, capturedSet) {
    const r = sq >> 3, c = sq & 7;
    const isKing = Math.abs(piece) === 2;
    const promoRow = side === 1 ? 0 : 7;
    const chains = [];

    if (!isKing) {
      for (const [dr, dc] of DIRS) {
        const mr = r + dr, mc = c + dc;
        const lr = r + 2 * dr, lc = c + 2 * dc;
        if (lr < 0 || lr > 7 || lc < 0 || lc > 7) continue;
        const msq = mr * 8 + mc, lsq = lr * 8 + lc;
        if (board[msq] && Math.sign(board[msq]) === -side && !capturedSet.has(msq) && !board[lsq]) {
          const nextPiece = lr === promoRow ? side * 2 : piece;
          capturedSet.add(msq);
          const orig = board[sq];
          board[sq] = 0;
          board[lsq] = nextPiece;
          const sub = captureChains(board, lsq, nextPiece, side, capturedSet);
          if (sub.length) {
            for (const s of sub) chains.push({ path: [sq, ...s.path], caps: [msq, ...s.caps], promo: nextPiece !== piece || s.promo });
          } else {
            chains.push({ path: [sq, lsq], caps: [msq], promo: nextPiece !== piece });
          }
          board[lsq] = 0;
          board[sq] = orig;
          capturedSet.delete(msq);
        }
      }
    } else {
      for (const [dr, dc] of DIRS) {
        let nr = r + dr, nc = c + dc;
        let enemySq = -1;
        while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
          const nsq = nr * 8 + nc;
          const v = board[nsq];
          if (v) {
            if (Math.sign(v) === side || capturedSet.has(nsq)) break;
            if (enemySq >= 0) break;
            enemySq = nsq;
          } else if (enemySq >= 0) {
            capturedSet.add(enemySq);
            const orig = board[sq];
            board[sq] = 0;
            board[nsq] = piece;
            const sub = captureChains(board, nsq, piece, side, capturedSet);
            if (sub.length) {
              for (const s of sub) chains.push({ path: [sq, ...s.path], caps: [enemySq, ...s.caps], promo: false });
            } else {
              chains.push({ path: [sq, nsq], caps: [enemySq], promo: false });
            }
            board[nsq] = 0;
            board[sq] = orig;
            capturedSet.delete(enemySq);
          }
          nr += dr; nc += dc;
        }
      }
    }
    return chains;
  }

  function legalMoves(board, side) {
    const caps = [];
    for (let sq = 0; sq < 64; sq++) {
      const p = board[sq];
      if (p && Math.sign(p) === side) {
        const ch = captureChains(board, sq, p, side, new Set());
        for (const c of ch) caps.push(c);
      }
    }
    if (caps.length) return caps;

    const quiet = [];
    const promoRow = side === 1 ? 0 : 7;
    for (let sq = 0; sq < 64; sq++) {
      const p = board[sq];
      if (!p || Math.sign(p) !== side) continue;
      const r = sq >> 3, c = sq & 7;
      if (Math.abs(p) === 1) {
        const dr = -side;
        for (const dc of [-1, 1]) {
          const nr = r + dr, nc = c + dc;
          if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && !board[nr * 8 + nc]) {
            quiet.push({ path: [sq, nr * 8 + nc], caps: [], promo: nr === promoRow });
          }
        }
      } else {
        for (const [dr, dc] of DIRS) {
          let nr = r + dr, nc = c + dc;
          while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && !board[nr * 8 + nc]) {
            quiet.push({ path: [sq, nr * 8 + nc], caps: [], promo: false });
            nr += dr; nc += dc;
          }
        }
      }
    }
    return quiet;
  }

  function applyMove(board, m, side) {
    const from = m.path[0], to = m.path[m.path.length - 1];
    const orig = board[from];
    const capPieces = m.caps.map(sq => [sq, board[sq]]);
    board[from] = 0;
    for (const [sq] of capPieces) board[sq] = 0;
    board[to] = (m.promo || Math.abs(orig) === 2) ? side * 2 : side;
    return { from, to, orig, capPieces };
  }

  function undoMove(board, u) {
    board[u.to] = 0;
    board[u.from] = u.orig;
    for (const [sq, p] of u.capPieces) board[sq] = p;
  }

  function evaluate(board, side) {
    let score = 0;
    for (let sq = 0; sq < 64; sq++) {
      const p = board[sq];
      if (!p) continue;
      const s = Math.sign(p), r = sq >> 3, c = sq & 7;
      let v = Math.abs(p) === 2 ? 330 : 100;
      if (Math.abs(p) === 1) {
        const adv = s === 1 ? (7 - r) : r;
        v += adv * 6;
        if ((s === 1 && r === 7) || (s === -1 && r === 0)) v += 14; // защита дамочного ряда
      } else {
        if (r >= 2 && r <= 5 && c >= 2 && c <= 5) v += 24;
      }
      if (c >= 2 && c <= 5 && r >= 2 && r <= 5) v += 10;
      if (c === 0 || c === 7) v -= 6;
      score += s * v;
    }
    return score * side;
  }

  function negamax(board, side, depth, alpha, beta, ply) {
    const moves = legalMoves(board, side);
    if (!moves.length) return -100000 + ply;
    if (depth <= 0 && !moves[0].caps.length) return evaluate(board, side);
    if (depth <= -4) return evaluate(board, side);

    moves.sort((a, b) => (b.caps.length * 10 + (b.promo ? 5 : 0)) - (a.caps.length * 10 + (a.promo ? 5 : 0)));
    for (const m of moves) {
      const u = applyMove(board, m, side);
      const sc = -negamax(board, -side, depth - 1, -beta, -alpha, ply + 1);
      undoMove(board, u);
      if (sc >= beta) return beta;
      if (sc > alpha) alpha = sc;
    }
    return alpha;
  }

  function chooseAIMove(board, side) {
    const moves = legalMoves(board, side);
    if (!moves.length) return null;
    moves.sort((a, b) => b.caps.length - a.caps.length);
    let best = -Infinity, top = [];
    for (const m of moves) {
      const u = applyMove(board, m, side);
      const sc = -negamax(board, -side, aiDepth - 1, -100000, 100000, 1);
      undoMove(board, u);
      if (sc > best + 3) { best = sc; top = [m]; }
      else if (sc >= best - 3) top.push(m);
    }
    return top[Math.floor(Math.random() * top.length)];
  }

  let board = initBoard(), turn = 1, selected = -1, stepIdx = 0;
  let allLegal = legalMoves(board, turn);
  let activeChains = [], lastMove = null, history = [], aiThinking = false;

  const SQ = 62, BX = Math.round((W - SQ * 8) / 2), BY = 68;
  const sqAt = (px, py) => {
    const c = Math.floor((px - BX) / SQ), r = Math.floor((py - BY) / SQ);
    return (c >= 0 && c < 8 && r >= 0 && r < 8) ? r * 8 + c : -1;
  };

  function drawChecker(p, x, y) {
    const white = p > 0, king = Math.abs(p) === 2;
    g.save();
    // Тень
    g.fillStyle = 'rgba(0,0,0,0.38)';
    g.beginPath(); g.arc(x + 2, y + 4, 22, 0, 6.283); g.fill();
    // Основа шашки
    g.fillStyle = white ? '#efebd6' : '#28342c';
    g.strokeStyle = white ? '#b5af92' : '#738c7b';
    g.lineWidth = 2.5;
    g.beginPath(); g.arc(x, y, 22, 0, 6.283); g.fill(); g.stroke();
    // Внутренний рельеф
    g.strokeStyle = white ? '#d4ceb0' : '#43574a';
    g.lineWidth = 1.5;
    g.beginPath(); g.arc(x, y, 15, 0, 6.283); g.stroke();
    if (king) {
      text('♛', x, y + 1, { size: 22, bold: true, color: white ? [168, 120, 28] : GOLD });
    }
    g.restore();
  }

  function draw() {
    backdrop();
    panel(BX - 20, BY - 20, SQ * 8 + 40, SQ * 8 + 40, { fill: '#161d18', stroke: '#3c5041', r: 16 });
    const mustCapture = allLegal.length > 0 && allLegal[0].caps.length > 0;
    const captureSources = mustCapture ? new Set(allLegal.map(m => m.path[0])) : null;
    const nextTargets = new Set(activeChains.map(m => m.path[stepIdx + 1]));

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const sq = r * 8 + c, x = BX + c * SQ, y = BY + r * SQ;
        const darkSq = (r + c) % 2 === 1;
        let fill = darkSq ? '#24352b' : '#45614e';
        if (lastMove && (lastMove.from === sq || lastMove.to === sq)) fill = darkSq ? '#3c542b' : '#658044';
        if (sq === selected) fill = '#6d8f40';
        g.fillStyle = fill;
        g.fillRect(x, y, SQ, SQ);

        if (captureSources && captureSources.has(sq) && selected < 0) {
          g.strokeStyle = css(GOLD, .85);
          g.lineWidth = 2.5;
          g.strokeRect(x + 2, y + 2, SQ - 4, SQ - 4);
        }

        const p = board[sq];
        if (p) drawChecker(p, x + SQ / 2, y + SQ / 2);

        if (nextTargets.has(sq)) {
          g.fillStyle = css(LIME, .82);
          g.beginPath();
          g.arc(x + SQ / 2, y + SQ / 2, 8.5, 0, 6.283);
          g.fill();
        }
      }
    }

    // Боковая сводка
    const lw = Math.min(188, BX - 42);
    if (lw >= 120) {
      let cw = 0, cb = 0;
      for (let i = 0; i < 64; i++) { if (board[i] > 0) cw++; else if (board[i] < 0) cb++; }
      const lx = BX - 20 - lw - 14;
      const topT = turn === -1, botT = turn === 1;
      panel(lx, BY - 20, lw, 108, { fill: topT ? '#223129' : '#191f1b', stroke: topT ? css(LIME, .75) : '#303932', r: 14, lw: topT ? 2 : 1 });
      disc(lx + 18, BY + 4, 6, PC[1]);
      text(isAI ? 'Робот (чёрные)' : 'Чёрные', lx + 32, BY + 4, { align: 'left', size: 15, bold: true });
      text(`Шашек: ${cb}`, lx + 16, BY + 42, { align: 'left', size: 14, color: MUTED });
      if (topT && aiThinking) text('Думает…', lx + 16, BY + 68, { align: 'left', size: 13, color: LIME });

      panel(lx, BY + SQ * 8 - 88, lw, 108, { fill: botT ? '#223129' : '#191f1b', stroke: botT ? css(LIME, .75) : '#303932', r: 14, lw: botT ? 2 : 1 });
      disc(lx + 18, BY + SQ * 8 - 64, 6, PC[0]);
      text(isAI ? 'Ты (белые)' : 'Белые', lx + 32, BY + SQ * 8 - 64, { align: 'left', size: 15, bold: true });
      text(`Шашек: ${cw}`, lx + 16, BY + SQ * 8 - 26, { align: 'left', size: 14, color: MUTED });
    }

    if (mustCapture && !aiThinking) pill('Обязательное взятие!', 32, GOLD);
    hints(aiThinking ? [['ESC', 'меню']] : [['ЛКМ', 'ход / взятие'], ['Z', 'отменить'], ['ESC', 'меню']]);
  }

  function commitMove(m) {
    const u = applyMove(board, m, turn);
    history.push({ u, turn, lastMove });
    lastMove = { from: m.path[0], to: m.path[m.path.length - 1] };
    sfx(m.caps.length ? 'hit' : 'beep');
    turn = -turn;
    selected = -1;
    stepIdx = 0;
    activeChains = [];
    allLegal = legalMoves(board, turn);
  }

  let paintedRevision = -1;
  for (;;) {
    const { keys, clicks } = pump();
    if (keys.some(key => is(key, 'Escape'))) return 'menu';
    if (!keys.length && !clicks.length && paintedRevision === canvasRevision) {
      await displayFrame();
      continue;
    }

    for (const e of keys) {
      if (is(e, 'KeyZ') && history.length && stepIdx === 0) {
        const steps = isAI && turn === 1 && history.length >= 2 ? 2 : 1;
        for (let k = 0; k < steps; k++) {
          const prev = history.pop();
          undoMove(board, prev.u);
          turn = prev.turn;
          lastMove = prev.lastMove;
        }
        selected = -1;
        activeChains = [];
        allLegal = legalMoves(board, turn);
        sfx('beep');
      }
    }

    for (const p of clicks) {
      if (isAI && turn === -1) break;
      const sq = sqAt(p.x, p.y);
      if (sq < 0) {
        if (stepIdx === 0) { selected = -1; activeChains = []; }
        continue;
      }
      const matching = activeChains.filter(m => m.path[stepIdx + 1] === sq);
      if (matching.length) {
        if (matching.length === 1 && stepIdx + 1 === matching[0].path.length - 1) {
          commitMove(matching[0]);
        } else {
          // Продолжение серии взятий
          stepIdx++;
          selected = sq;
          activeChains = matching;
          sfx('hit');
        }
      } else if (stepIdx === 0 && board[sq] && Math.sign(board[sq]) === turn) {
        const ch = allLegal.filter(m => m.path[0] === sq);
        if (ch.length) {
          selected = sq;
          activeChains = ch;
          sfx('beep');
        } else {
          selected = -1;
          activeChains = [];
        }
      } else if (stepIdx === 0) {
        selected = -1;
        activeChains = [];
      }
    }

    if (!allLegal.length) {
      draw();
      const whiteWon = turn === -1;
      if (isAI && whiteWon) recordWin('checkers');
      const title = isAI ? (whiteWon ? 'Победа!' : 'Поражение') : 'Победа!';
      const msg = isAI ? (whiteWon ? 'Ты победил робота!' : 'Робот выиграл партию') : (whiteWon ? 'Победили белые!' : 'Победили чёрные!');
      return endScreen(title, [msg], (isAI && !whiteWon) ? RED : LIME);
    }

    if (isAI && turn === -1) {
      aiThinking = true;
      draw();
      await displayFrame();
      await new Promise(r => setTimeout(r, 90));
      if (pump().keys.some(key => is(key, 'Escape'))) return 'menu';
      const m = chooseAIMove(board, -1);
      aiThinking = false;
      paintedRevision = -1;
      if (m) commitMove(m);
      continue;
    }

    draw();
    paintedRevision = canvasRevision;
    await displayFrame();
  }
}
