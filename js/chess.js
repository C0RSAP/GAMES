'use strict';
// ===== Шахматы: полные правила + сильный робот (Alpha-Beta + Quiescence) и режим на двоих =====
async function chess() {
  const mode = await configureGame('Шахматы', 'Классические шахматы со всеми правилами: рокировка, взятие на проходе и превращение пешки.', 'chess', [{
    options: [
      [1, 'ai-med', 'Против робота (средний)', 'Быстрая партия с умным ботом'],
      [2, 'ai-hard', 'Против робота (сильный)', 'Глубокий расчёт и тактика'],
      [3, 'pvp', 'Вдвоём', 'По очереди за одним экраном']
    ]
  }]);
  if (!mode) return false;

  const isAI = mode !== 'pvp';
  const aiDepth = mode === 'ai-hard' ? 3 : 2;

  // Фигуры: 1..6 белые (P,N,B,R,Q,K), -1..-6 чёрные
  const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
  const VAL = [0, 100, 320, 330, 500, 900, 20000];
  const GLYPH = {
    1: '♙', 2: '♘', 3: '♗', 4: '♖', 5: '♕', 6: '♔',
    [-1]: '♟', [-2]: '♞', [-3]: '♝', [-4]: '♜', [-5]: '♛', [-6]: '♚'
  };
  const FILES = 'abcdefgh';

  // Таблицы оценки позиций (от белых, индекс r*8+c где r=0 — 8-я горизонталь)
  const PST = {
    [P]: [
      0,  0,  0,  0,  0,  0,  0,  0,
      50, 50, 50, 50, 50, 50, 50, 50,
      10, 10, 20, 30, 30, 20, 10, 10,
      5,  5, 10, 27, 27, 10,  5,  5,
      0,  0,  0, 24, 24,  0,  0,  0,
      5, -5,-10,  0,  0,-10, -5,  5,
      5, 10, 10,-22,-22, 10, 10,  5,
      0,  0,  0,  0,  0,  0,  0,  0
    ],
    [N]: [
      -50,-40,-30,-30,-30,-30,-40,-50,
      -40,-20,  0,  0,  0,  0,-20,-40,
      -30,  0, 12, 16, 16, 12,  0,-30,
      -30,  5, 16, 22, 22, 16,  5,-30,
      -30,  0, 16, 22, 22, 16,  0,-30,
      -30,  5, 12, 16, 16, 12,  5,-30,
      -40,-20,  0,  5,  5,  0,-20,-40,
      -50,-40,-30,-30,-30,-30,-40,-50
    ],
    [B]: [
      -20,-10,-10,-10,-10,-10,-10,-20,
      -10,  0,  0,  0,  0,  0,  0,-10,
      -10,  0,  8, 12, 12,  8,  0,-10,
      -10,  6,  6, 12, 12,  6,  6,-10,
      -10,  0, 12, 12, 12, 12,  0,-10,
      -10, 10, 10, 10, 10, 10, 10,-10,
      -10,  6,  0,  0,  0,  0,  6,-10,
      -20,-10,-10,-10,-10,-10,-10,-20
    ],
    [R]: [
      0,  0,  0,  0,  0,  0,  0,  0,
      8, 14, 14, 14, 14, 14, 14,  8,
      -5,  0,  0,  0,  0,  0,  0, -5,
      -5,  0,  0,  0,  0,  0,  0, -5,
      -5,  0,  0,  0,  0,  0,  0, -5,
      -5,  0,  0,  0,  0,  0,  0, -5,
      -5,  0,  0,  0,  0,  0,  0, -5,
      0,  0,  0,  6,  6,  0,  0,  0
    ],
    [Q]: [
      -20,-10,-10, -5, -5,-10,-10,-20,
      -10,  0,  0,  0,  0,  0,  0,-10,
      -10,  0,  5,  5,  5,  5,  0,-10,
      -5,  0,  5,  5,  5,  5,  0, -5,
       0,  0,  5,  5,  5,  5,  0, -5,
      -10,  5,  5,  5,  5,  5,  0,-10,
      -10,  0,  5,  0,  0,  0,  0,-10,
      -20,-10,-10, -5, -5,-10,-10,-20
    ],
    [K]: [
      -30,-40,-40,-50,-50,-40,-40,-30,
      -30,-40,-40,-50,-50,-40,-40,-30,
      -30,-40,-40,-50,-50,-40,-40,-30,
      -30,-40,-40,-50,-50,-40,-40,-30,
      -20,-30,-30,-40,-40,-30,-30,-20,
      -10,-20,-20,-20,-20,-20,-20,-10,
       20, 20,  0,  0,  0,  0, 20, 20,
       20, 30, 10,  0,  0, 10, 30, 20
    ]
  };

  function createState() {
    const board = new Int8Array(64);
    const back = [R, N, B, Q, K, B, N, R];
    for (let c = 0; c < 8; c++) {
      board[c] = -back[c];
      board[8 + c] = -P;
      board[48 + c] = P;
      board[56 + c] = back[c];
    }
    return {
      board,
      turn: 1, // 1 белые, -1 чёрные
      castle: 15, // биты: 1=WK, 2=WQ, 4=BK, 8=BQ
      ep: -1, // клетка взятия на проходе
      half: 0,
      full: 1,
      history: [],
      rep: new Map(),
      lastMove: null,
      movesLog: []
    };
  }

  function posKey(st) {
    let s = st.turn + '|' + st.castle + '|' + st.ep + '|';
    for (let i = 0; i < 64; i++) s += String.fromCharCode(72 + st.board[i]);
    return s;
  }

  function isAttacked(board, sq, bySide) {
    const r = sq >> 3, c = sq & 7;
    // Пешки
    const pr = r + bySide;
    if (pr >= 0 && pr < 8) {
      if (c > 0 && board[pr * 8 + c - 1] === bySide * P) return true;
      if (c < 7 && board[pr * 8 + c + 1] === bySide * P) return true;
    }
    // Кони
    const nd = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
    for (const [dr, dc] of nd) {
      const nr = r + dr, nc = c + dc;
      if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && board[nr * 8 + nc] === bySide * N) return true;
    }
    // Король
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      const nr = r + dr, nc = c + dc;
      if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && board[nr * 8 + nc] === bySide * K) return true;
    }
    // Ладья / Ферзь (прямые)
    for (const [dr, dc] of [[-1,0],[1,0],[0,-1],[0,1]]) {
      let nr = r + dr, nc = c + dc;
      while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
        const p = board[nr * 8 + nc];
        if (p) {
          if (p === bySide * R || p === bySide * Q) return true;
          break;
        }
        nr += dr; nc += dc;
      }
    }
    // Слон / Ферзь (диагонали)
    for (const [dr, dc] of [[-1,-1],[-1,1],[1,-1],[1,1]]) {
      let nr = r + dr, nc = c + dc;
      while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
        const p = board[nr * 8 + nc];
        if (p) {
          if (p === bySide * B || p === bySide * Q) return true;
          break;
        }
        nr += dr; nc += dc;
      }
    }
    return false;
  }

  function findKing(board, side) {
    const target = side * K;
    for (let i = 0; i < 64; i++) if (board[i] === target) return i;
    return -1;
  }

  function pseudoMoves(st, capturesOnly = false) {
    const { board, turn, castle, ep } = st;
    const moves = [];
    const add = (from, to, promo = 0, flags = 0) => moves.push({ from, to, promo, flags });

    for (let sq = 0; sq < 64; sq++) {
      const p = board[sq];
      if (!p || Math.sign(p) !== turn) continue;
      const type = Math.abs(p), r = sq >> 3, c = sq & 7;

      if (type === P) {
        const dir = -turn, startR = turn === 1 ? 6 : 1, promoR = turn === 1 ? 0 : 7;
        const f1 = (r + dir) * 8 + c;
        if (!capturesOnly && f1 >= 0 && f1 < 64 && !board[f1]) {
          if (r + dir === promoR) {
            for (const pr of [Q, R, B, N]) add(sq, f1, pr);
          } else {
            add(sq, f1);
            if (r === startR) {
              const f2 = (r + 2 * dir) * 8 + c;
              if (!board[f2]) add(sq, f2, 0, 1); // double push
            }
          }
        }
        for (const dc of [-1, 1]) {
          const nc = c + dc, nr = r + dir;
          if (nc < 0 || nc > 7 || nr < 0 || nr > 7) continue;
          const to = nr * 8 + nc;
          if (board[to] && Math.sign(board[to]) === -turn) {
            if (nr === promoR) {
              for (const pr of [Q, R, B, N]) add(sq, to, pr);
            } else add(sq, to);
          } else if (to === ep) {
            add(sq, to, 0, 2); // en passant
          }
        }
      } else if (type === N) {
        for (const [dr, dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) {
          const nr = r + dr, nc = c + dc;
          if (nr < 0 || nr > 7 || nc < 0 || nc > 7) continue;
          const to = nr * 8 + nc;
          if (Math.sign(board[to]) !== turn && (!capturesOnly || board[to])) add(sq, to);
        }
      } else if (type === K) {
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const nr = r + dr, nc = c + dc;
          if (nr < 0 || nr > 7 || nc < 0 || nc > 7) continue;
          const to = nr * 8 + nc;
          if (Math.sign(board[to]) !== turn && (!capturesOnly || board[to])) add(sq, to);
        }
        if (!capturesOnly) {
          if (turn === 1 && sq === 60) {
            if ((castle & 1) && !board[61] && !board[62] && board[63] === R &&
              !isAttacked(board, 60, -1) && !isAttacked(board, 61, -1) && !isAttacked(board, 62, -1))
              add(60, 62, 0, 4);
            if ((castle & 2) && !board[59] && !board[58] && !board[57] && board[56] === R &&
              !isAttacked(board, 60, -1) && !isAttacked(board, 59, -1) && !isAttacked(board, 58, -1))
              add(60, 58, 0, 4);
          } else if (turn === -1 && sq === 4) {
            if ((castle & 4) && !board[5] && !board[6] && board[7] === -R &&
              !isAttacked(board, 4, 1) && !isAttacked(board, 5, 1) && !isAttacked(board, 6, 1))
              add(4, 6, 0, 4);
            if ((castle & 8) && !board[3] && !board[2] && !board[1] && board[0] === -R &&
              !isAttacked(board, 4, 1) && !isAttacked(board, 3, 1) && !isAttacked(board, 2, 1))
              add(4, 2, 0, 4);
          }
        }
      } else {
        const dirs = type === B
          ? [[-1,-1],[-1,1],[1,-1],[1,1]]
          : type === R
            ? [[-1,0],[1,0],[0,-1],[0,1]]
            : [[-1,-1],[-1,1],[1,-1],[1,1],[-1,0],[1,0],[0,-1],[0,1]];
        for (const [dr, dc] of dirs) {
          let nr = r + dr, nc = c + dc;
          while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
            const to = nr * 8 + nc, target = board[to];
            if (!target) {
              if (!capturesOnly) add(sq, to);
            } else {
              if (Math.sign(target) !== turn) add(sq, to);
              break;
            }
            nr += dr; nc += dc;
          }
        }
      }
    }
    return moves;
  }

  function makeMove(st, m) {
    const { board, turn } = st;
    const piece = board[m.from];
    let captured = board[m.to];
    const undo = {
      m, piece, captured, castle: st.castle, ep: st.ep, half: st.half,
      full: st.full, lastMove: st.lastMove
    };
    board[m.to] = m.promo ? turn * m.promo : piece;
    board[m.from] = 0;

    if (m.flags === 2) { // en passant
      const capSq = m.to + turn * 8;
      undo.epCap = board[capSq];
      undo.epSq = capSq;
      board[capSq] = 0;
      captured = undo.epCap;
    } else if (m.flags === 4) { // castling
      if (m.to === 62) { board[61] = board[63]; board[63] = 0; }
      else if (m.to === 58) { board[59] = board[56]; board[56] = 0; }
      else if (m.to === 6) { board[5] = board[7]; board[7] = 0; }
      else if (m.to === 2) { board[3] = board[0]; board[0] = 0; }
    }

    // Обновляем права рокировки
    let c = st.castle;
    if (piece === K) c &= ~3;
    else if (piece === -K) c &= ~12;
    if (m.from === 63 || m.to === 63) c &= ~1;
    if (m.from === 56 || m.to === 56) c &= ~2;
    if (m.from === 7 || m.to === 7) c &= ~4;
    if (m.from === 0 || m.to === 0) c &= ~8;
    st.castle = c;

    st.ep = m.flags === 1 ? (m.from + m.to) >> 1 : -1;
    st.half = (Math.abs(piece) === P || captured) ? 0 : st.half + 1;
    if (turn === -1) st.full++;
    st.turn = -turn;
    st.lastMove = m;
    return undo;
  }

  function unmakeMove(st, u) {
    const { board } = st;
    const { m } = u;
    st.turn = -st.turn;
    board[m.from] = u.piece;
    board[m.to] = u.captured;
    if (m.flags === 2) board[u.epSq] = u.epCap;
    else if (m.flags === 4) {
      if (m.to === 62) { board[63] = board[61]; board[61] = 0; }
      else if (m.to === 58) { board[56] = board[59]; board[59] = 0; }
      else if (m.to === 6) { board[7] = board[5]; board[5] = 0; }
      else if (m.to === 2) { board[0] = board[3]; board[3] = 0; }
    }
    st.castle = u.castle;
    st.ep = u.ep;
    st.half = u.half;
    st.full = u.full;
    st.lastMove = u.lastMove;
  }

  function legalMoves(st, capturesOnly = false) {
    const side = st.turn;
    const list = pseudoMoves(st, capturesOnly);
    const out = [];
    for (const m of list) {
      const u = makeMove(st, m);
      const ks = findKing(st.board, side);
      if (ks >= 0 && !isAttacked(st.board, ks, -side)) out.push(m);
      unmakeMove(st, u);
    }
    return out;
  }

  function evaluate(st) {
    const { board } = st;
    let score = 0, wb = 0, bb = 0;
    for (let sq = 0; sq < 64; sq++) {
      const p = board[sq];
      if (!p) continue;
      const side = Math.sign(p), type = Math.abs(p);
      const idx = side === 1 ? sq : ((7 - (sq >> 3)) << 3) + (sq & 7);
      const v = VAL[type] + PST[type][idx];
      score += side * v;
      if (p === B) wb++;
      else if (p === -B) bb++;
    }
    if (wb >= 2) score += 32;
    if (bb >= 2) score -= 32;
    return score * st.turn;
  }

  function orderMoves(st, moves) {
    const { board } = st;
    return moves.sort((a, b) => {
      const sa = (board[a.to] ? VAL[Math.abs(board[a.to])] * 10 - VAL[Math.abs(board[a.from])] : 0) + (a.promo ? VAL[a.promo] * 8 : 0);
      const sb = (board[b.to] ? VAL[Math.abs(board[b.to])] * 10 - VAL[Math.abs(board[b.from])] : 0) + (b.promo ? VAL[b.promo] * 8 : 0);
      return sb - sa;
    });
  }

  function quiescence(st, alpha, beta, qdepth = 0) {
    const stand = evaluate(st);
    if (stand >= beta) return beta;
    if (stand > alpha) alpha = stand;
    if (qdepth >= 4) return alpha;
    const caps = orderMoves(st, legalMoves(st, true));
    for (const m of caps) {
      const u = makeMove(st, m);
      const sc = -quiescence(st, -beta, -alpha, qdepth + 1);
      unmakeMove(st, u);
      if (sc >= beta) return beta;
      if (sc > alpha) alpha = sc;
    }
    return alpha;
  }

  function negamax(st, depth, alpha, beta, ply) {
    if (depth <= 0) return quiescence(st, alpha, beta);
    const moves = orderMoves(st, legalMoves(st));
    if (!moves.length) {
      const ks = findKing(st.board, st.turn);
      return isAttacked(st.board, ks, -st.turn) ? -100000 + ply : 0;
    }
    for (const m of moves) {
      const u = makeMove(st, m);
      const sc = -negamax(st, depth - 1, -beta, -alpha, ply + 1);
      unmakeMove(st, u);
      if (sc >= beta) return beta;
      if (sc > alpha) alpha = sc;
    }
    return alpha;
  }

  function chooseAIMove(st) {
    const moves = orderMoves(st, legalMoves(st));
    if (!moves.length) return null;
    let bestScore = -Infinity;
    let bestMoves = [];
    for (const m of moves) {
      const u = makeMove(st, m);
      const sc = -negamax(st, aiDepth - 1, -100000, 100000, 1);
      unmakeMove(st, u);
      if (sc > bestScore + 4) {
        bestScore = sc;
        bestMoves = [m];
      } else if (sc >= bestScore - 4) {
        bestMoves.push(m);
      }
    }
    return bestMoves[Math.floor(Math.random() * bestMoves.length)];
  }

  function notation(stBefore, m, inCheckAfter, mateAfter) {
    if (m.flags === 4) return (m.to & 7) === 6 ? 'O-O' : 'O-O-O';
    const p = Math.abs(stBefore.board[m.from]);
    const cap = stBefore.board[m.to] || m.flags === 2;
    const names = ['', '', 'N', 'B', 'R', 'Q', 'K'];
    let s = names[p];
    if (p === P && cap) s += FILES[m.from & 7];
    if (cap) s += 'x';
    s += FILES[m.to & 7] + (8 - (m.to >> 3));
    if (m.promo) s += '=' + names[m.promo];
    if (mateAfter) s += '#';
    else if (inCheckAfter) s += '+';
    return s;
  }

  function insufficientMaterial(board) {
    const pieces = [];
    for (let i = 0; i < 64; i++) {
      const p = board[i];
      if (p && Math.abs(p) !== K) pieces.push([p, (i >> 3) + (i & 7)]);
    }
    if (!pieces.length) return true;
    if (pieces.length === 1 && (Math.abs(pieces[0][0]) === N || Math.abs(pieces[0][0]) === B)) return true;
    if (pieces.length === 2 && Math.abs(pieces[0][0]) === B && Math.abs(pieces[1][0]) === B &&
      pieces[0][0] === -pieces[1][0] && (pieces[0][1] & 1) === (pieces[1][1] & 1)) return true;
    return false;
  }

  let st = createState();
  st.rep.set(posKey(st), 1);
  let selected = -1, legal = legalMoves(st), promoChoice = null, aiThinking = false;

  const SQ = 62, BX = Math.round((W - SQ * 8) / 2), BY = 68;
  const sqAt = (px, py) => {
    const c = Math.floor((px - BX) / SQ), r = Math.floor((py - BY) / SQ);
    return (c >= 0 && c < 8 && r >= 0 && r < 8) ? r * 8 + c : -1;
  };

  function capturedList() {
    const start = { [P]: 8, [N]: 2, [B]: 2, [R]: 2, [Q]: 1 };
    const curW = { [P]: 0, [N]: 0, [B]: 0, [R]: 0, [Q]: 0 };
    const curB = { [P]: 0, [N]: 0, [B]: 0, [R]: 0, [Q]: 0 };
    let mat = 0;
    for (let i = 0; i < 64; i++) {
      const p = st.board[i];
      if (!p || Math.abs(p) === K) continue;
      if (p > 0) { curW[p]++; mat += VAL[p]; }
      else { curB[-p]++; mat -= VAL[-p]; }
    }
    const lostW = [], lostB = [];
    for (const t of [Q, R, B, N, P]) {
      for (let k = 0; k < start[t] - curW[t]; k++) lostW.push(t);
      for (let k = 0; k < start[t] - curB[t]; k++) lostB.push(-t);
    }
    return { lostW, lostB, mat: Math.round(mat / 100) };
  }

  function applyMove(m) {
    const note = notation(st, m, false, false);
    const u = makeMove(st, m);
    st.history.push(u);
    const key = posKey(st);
    st.rep.set(key, (st.rep.get(key) || 0) + 1);
    legal = legalMoves(st);
    const ks = findKing(st.board, st.turn);
    const chk = isAttacked(st.board, ks, -st.turn);
    const mate = chk && !legal.length;
    const suffix = mate ? '#' : chk ? '+' : '';
    st.movesLog.push(note.replace(/[+#]$/, '') + suffix);
    sfx(u.captured || m.flags === 2 ? 'hit' : 'beep');
    selected = -1;
  }

  function checkEnd() {
    const ks = findKing(st.board, st.turn);
    const chk = isAttacked(st.board, ks, -st.turn);
    if (!legal.length) {
      if (chk) {
        const winner = st.turn === 1 ? 'Чёрные' : 'Белые';
        return { title: 'Мат!', lines: [`Победили ${winner.toLowerCase()}`, `Ходов в партии: ${st.full}`], accent: (isAI && st.turn === 1) ? RED : LIME };
      }
      return { title: 'Пат!', lines: ['Ничья — нет доступных ходов'], accent: GOLD };
    }
    if (st.half >= 100) return { title: 'Ничья', lines: ['Правило 50 ходов без взятий и ходов пешек'], accent: GOLD };
    if ((st.rep.get(posKey(st)) || 0) >= 3) return { title: 'Ничья', lines: ['Троекратное повторение позиции'], accent: GOLD };
    if (insufficientMaterial(st.board)) return { title: 'Ничья', lines: ['Недостаточно фигур для мата'], accent: GOLD };
    return null;
  }

  function drawPiece(p, x, y, size = 44) {
    const white = p > 0;
    g.save();
    g.font = `${size}px "Segoe UI Symbol", "Apple Symbols", "DejaVu Sans", system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineWidth = 3.2;
    g.strokeStyle = white ? '#101813' : '#090d0b';
    g.strokeText(GLYPH[p], x, y + 2);
    g.fillStyle = white ? '#f7faef' : '#2b362f';
    g.fillText(GLYPH[p], x, y + 2);
    if (!white) {
      g.lineWidth = 1;
      g.strokeStyle = '#9db3a0';
      g.strokeText(GLYPH[p], x, y + 2);
    }
    g.restore();
  }

  function draw() {
    backdrop();
    // Рамка доски
    panel(BX - 24, BY - 22, SQ * 8 + 48, SQ * 8 + 44, { fill: '#161d18', stroke: '#3c5041', r: 16 });
    const ks = findKing(st.board, st.turn);
    const inCheck = isAttacked(st.board, ks, -st.turn);
    const targets = selected >= 0 ? legal.filter(m => m.from === selected) : [];

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const sq = r * 8 + c;
        const x = BX + c * SQ, y = BY + r * SQ;
        const lightSq = (r + c) % 2 === 0;
        let fill = lightSq ? '#45614e' : '#24352b';
        if (st.lastMove && (st.lastMove.from === sq || st.lastMove.to === sq)) {
          fill = lightSq ? '#688547' : '#41592c';
        }
        if (sq === selected) fill = '#769a47';
        g.fillStyle = fill;
        g.fillRect(x, y, SQ, SQ);

        if (inCheck && sq === ks) {
          glow(x + SQ / 2, y + SQ / 2, SQ * .55, RED);
        }

        const p = st.board[sq];
        if (p) drawPiece(p, x + SQ / 2, y + SQ / 2);

        const mv = targets.find(m => m.to === sq);
        if (mv) {
          if (st.board[sq] || mv.flags === 2) {
            g.strokeStyle = css(LIME, .85);
            g.lineWidth = 3;
            g.beginPath();
            g.arc(x + SQ / 2, y + SQ / 2, SQ * .42, 0, 6.283);
            g.stroke();
          } else {
            disc(x + SQ / 2, y + SQ / 2, 8.5, [...LIME, .75]);
            g.fillStyle = css(LIME, .75);
            g.beginPath();
            g.arc(x + SQ / 2, y + SQ / 2, 8, 0, 6.283);
            g.fill();
          }
        }
      }
    }

    // Координаты
    for (let i = 0; i < 8; i++) {
      text(FILES[i], BX + i * SQ + SQ / 2, BY + SQ * 8 + 12, { size: 12, bold: true, color: MUTED });
      text(String(8 - i), BX - 13, BY + i * SQ + SQ / 2, { size: 12, bold: true, color: MUTED });
    }

    // Боковые панели
    const { lostW, lostB, mat } = capturedList();
    const lw = Math.min(188, BX - 42);
    if (lw >= 120) {
      // Левая панель: игроки
      const lx = BX - 24 - lw - 14;
      const topTurn = st.turn === -1, botTurn = st.turn === 1;
      panel(lx, BY - 22, lw, 118, { fill: topTurn ? '#223129' : '#191f1b', stroke: topTurn ? css(LIME, .75) : '#303932', r: 14, lw: topTurn ? 2 : 1 });
      disc(lx + 18, BY + 2, 6, PC[1]);
      text(isAI ? 'Робот (чёрные)' : 'Чёрные', lx + 32, BY + 2, { align: 'left', size: 15, bold: true });
      if (mat < 0) text(`+${-mat}`, lx + lw - 14, BY + 2, { align: 'right', size: 14, bold: true, color: LIME });
      text(lostW.map(p => GLYPH[p]).join(''), lx + 14, BY + 42, { align: 'left', size: 18, color: INK });
      if (topTurn && aiThinking) text('Думает…', lx + 14, BY + 74, { align: 'left', size: 13, color: LIME });

      panel(lx, BY + SQ * 8 - 96, lw, 118, { fill: botTurn ? '#223129' : '#191f1b', stroke: botTurn ? css(LIME, .75) : '#303932', r: 14, lw: botTurn ? 2 : 1 });
      disc(lx + 18, BY + SQ * 8 - 72, 6, PC[0]);
      text(isAI ? 'Ты (белые)' : 'Белые', lx + 32, BY + SQ * 8 - 72, { align: 'left', size: 15, bold: true });
      if (mat > 0) text(`+${mat}`, lx + lw - 14, BY + SQ * 8 - 72, { align: 'right', size: 14, bold: true, color: LIME });
      text(lostB.map(p => GLYPH[p]).join(''), lx + 14, BY + SQ * 8 - 34, { align: 'left', size: 18, color: MUTED });

      // Правая панель: история ходов
      const rx = BX + SQ * 8 + 38;
      panel(rx, BY - 22, lw, SQ * 8 + 44, { fill: '#191f1b', stroke: '#303932', r: 14 });
      text('ХОДЫ', rx + 16, BY + 2, { align: 'left', size: 13, bold: true, color: LIME });
      const pairs = [];
      for (let i = 0; i < st.movesLog.length; i += 2) {
        pairs.push(`${(i >> 1) + 1}. ${st.movesLog[i]}  ${st.movesLog[i + 1] || ''}`);
      }
      const visible = pairs.slice(-16);
      visible.forEach((lineStr, idx) => {
        text(lineStr, rx + 16, BY + 32 + idx * 27, { align: 'left', size: 14, color: idx === visible.length - 1 ? INK : MUTED });
      });
    }

    // Выбор превращения пешки
    if (promoChoice) {
      panel(W / 2 - 140, H / 2 - 52, 280, 104, { fill: '#141a16', stroke: css(LIME, .8), r: 16, lw: 2 });
      text('Превращение пешки', W / 2, H / 2 - 28, { size: 14, bold: true, color: LIME });
      [Q, R, B, N].forEach((pr, i) => {
        const px = W / 2 - 114 + i * 58, py = H / 2 - 6;
        panel(px, py, 50, 48, { fill: '#223129', stroke: '#46624d', r: 10 });
        drawPiece(st.turn * pr, px + 25, py + 24, 34);
      });
    }

    hints(aiThinking ? [['ESC', 'меню']] : [['ЛКМ', 'ход'], ['Z', 'отменить'], ['ESC', 'меню']]);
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
      if (is(e, 'KeyZ') && !promoChoice && st.history.length) {
        const steps = isAI && st.turn === 1 && st.history.length >= 2 ? 2 : 1;
        for (let k = 0; k < steps; k++) {
          const key = posKey(st);
          st.rep.set(key, Math.max(0, (st.rep.get(key) || 1) - 1));
          unmakeMove(st, st.history.pop());
          st.movesLog.pop();
        }
        legal = legalMoves(st);
        selected = -1;
        sfx('beep');
      }
    }

    for (const p of clicks) {
      if (isAI && st.turn === -1) break;
      if (promoChoice) {
        const opts = [Q, R, B, N];
        for (let i = 0; i < 4; i++) {
          const px = W / 2 - 114 + i * 58, py = H / 2 - 6;
          if (inRect(p, [px, py, 50, 48])) {
            const mv = promoChoice.find(m => m.promo === opts[i]);
            promoChoice = null;
            if (mv) applyMove(mv);
            break;
          }
        }
        continue;
      }
      const sq = sqAt(p.x, p.y);
      if (sq < 0) { selected = -1; continue; }
      const matches = selected >= 0 ? legal.filter(m => m.from === selected && m.to === sq) : [];
      if (matches.length) {
        if (matches.length > 1) promoChoice = matches;
        else applyMove(matches[0]);
      } else if (st.board[sq] && Math.sign(st.board[sq]) === st.turn) {
        selected = sq;
        sfx('beep');
      } else {
        selected = -1;
      }
    }

    const end = checkEnd();
    if (end) {
      if (isAI && end.title === 'Мат!' && st.turn === -1) recordWin('chess');
      draw();
      return endScreen(end.title, end.lines, end.accent);
    }

    if (isAI && st.turn === -1) {
      aiThinking = true;
      draw();
      await displayFrame();
      await new Promise(r => setTimeout(r, 80));
      if (pump().keys.some(key => is(key, 'Escape'))) return 'menu';
      const m = chooseAIMove(st);
      aiThinking = false;
      paintedRevision = -1;
      if (m) applyMove(m);
      continue;
    }

    draw();
    paintedRevision = canvasRevision;
    await displayFrame();
  }
}
