'use strict';
// Морской бой против робота или вдвоём за одним компьютером.
// Классический флот: 4, 3, 3, 2, 2, 2, 1, 1, 1, 1 · поле 10×10
const BS = (() => {
  const SIZE = 10;
  const FLEET = [4, 3, 3, 2, 2, 2, 1, 1, 1, 1];
  const NAMES = { 4: 'Линкор', 3: 'Крейсер', 2: 'Эсминец', 1: 'Катер' };
  const emptyBoard = () => Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
  // 0 пусто, 1 корабль, 2 промах, 3 попадание, 4 потоплен
  function canPlace(board, x, y, len, horiz) {
    const cells = [];
    for (let i = 0; i < len; i++) {
      const cx = x + (horiz ? i : 0), cy = y + (horiz ? 0 : i);
      if (cx < 0 || cy < 0 || cx >= SIZE || cy >= SIZE) return null;
      // нельзя касаться других кораблей (включая углы)
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = cx + dx, ny = cy + dy;
        if (nx >= 0 && ny >= 0 && nx < SIZE && ny < SIZE && board[ny][nx] === 1) return null;
      }
      cells.push([cx, cy]);
    }
    return cells;
  }
  function place(board, x, y, len, horiz) {
    const cells = canPlace(board, x, y, len, horiz);
    if (!cells) return false;
    cells.forEach(([cx, cy]) => { board[cy][cx] = 1; });
    return true;
  }
  function autoPlace(board) {
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) board[y][x] = 0;
    for (const len of FLEET) {
      let ok = false;
      for (let tries = 0; tries < 400 && !ok; tries++) {
        const horiz = Math.random() < .5;
        const x = Math.floor(Math.random() * SIZE), y = Math.floor(Math.random() * SIZE);
        ok = place(board, x, y, len, horiz);
      }
      if (!ok) return autoPlace(board); // редкий тупик — переразместить
    }
    return true;
  }
  function shipCellsAround(board, x, y) {
    // BFS по попаданиям/кораблям — найти все клетки одного корабля
    const seen = new Set(), q = [[x, y]], cells = [];
    const key = (a, b) => a + ',' + b;
    while (q.length) {
      const [cx, cy] = q.pop();
      if (seen.has(key(cx, cy))) continue;
      seen.add(key(cx, cy));
      if (board[cy][cx] !== 1 && board[cy][cx] !== 3 && board[cy][cx] !== 4) continue;
      cells.push([cx, cy]);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy;
        if (nx >= 0 && ny >= 0 && nx < SIZE && ny < SIZE) q.push([nx, ny]);
      }
    }
    return cells;
  }
  function fire(board, x, y) {
    if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return 'invalid';
    const v = board[y][x];
    if (v === 2 || v === 3 || v === 4) return 'already';
    if (v === 0) { board[y][x] = 2; return 'miss'; }
    // попадание
    board[y][x] = 3;
    const cells = shipCellsAround(board, x, y);
    const alive = cells.some(([cx, cy]) => board[cy][cx] === 1);
    if (!alive) {
      cells.forEach(([cx, cy]) => { board[cy][cx] = 4; });
      // отметить воду вокруг потопленного
      cells.forEach(([cx, cy]) => {
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const nx = cx + dx, ny = cy + dy;
          if (nx >= 0 && ny >= 0 && nx < SIZE && ny < SIZE && board[ny][nx] === 0) board[ny][nx] = 2;
        }
      });
      return 'sunk';
    }
    return 'hit';
  }
  function allSunk(board) {
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) if (board[y][x] === 1) return false;
    return true;
  }
  function remaining(board) {
    // сколько «живых» кораблей: считаем компоненты из 1/3
    const seen = new Set(), key = (a, b) => a + ',' + b;
    let n = 0;
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      if ((board[y][x] === 1 || board[y][x] === 3) && !seen.has(key(x, y))) {
        n++;
        const q = [[x, y]];
        while (q.length) {
          const [cx, cy] = q.pop();
          if (seen.has(key(cx, cy))) continue;
          seen.add(key(cx, cy));
          if (board[cy][cx] !== 1 && board[cy][cx] !== 3) continue;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = cx + dx, ny = cy + dy;
            if (nx >= 0 && ny >= 0 && nx < SIZE && ny < SIZE) q.push([nx, ny]);
          }
        }
      }
    }
    return n;
  }
  // Робот получает только наблюдения: 0 — неизвестно, 2 — вода, 3/4 — попадание/потоплен.
  function chooseShot(intel, lengths) {
    const hits = [], unknown = [];
    const score = emptyBoard();
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      if (intel[y][x] === 3) hits.push([x, y]);
      if (intel[y][x] === 0) unknown.push([x, y]);
    }
    for (const len of lengths) {
      const axes = len === 1 ? [[1, 0]] : [[1, 0], [0, 1]];
      for (const [dx, dy] of axes) for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
        const endX = x + (len - 1) * dx, endY = y + (len - 1) * dy;
        if (endX >= SIZE || endY >= SIZE) continue;
        if (hits.some(([hx, hy]) => hx < x || hx > endX || hy < y || hy > endY)) continue;
        let allowed = true;
        for (let i = 0; i < len && allowed; i++) {
          const cx = x + i * dx, cy = y + i * dy;
          if (intel[cy][cx] === 2 || intel[cy][cx] === 4) allowed = false;
          // Углы от попаданий заведомо пусты.
          if (hits.some(([hx, hy]) => Math.abs(hx - cx) === 1 && Math.abs(hy - cy) === 1)) allowed = false;
        }
        if (!allowed) continue;
        for (let i = 0; i < len; i++) score[y + i * dy][x + i * dx]++;
      }
    }
    let best = -1;
    const choices = [];
    for (const [x, y] of unknown) {
      const value = score[y][x];
      if (value > best) { best = value; choices.length = 0; }
      if (value === best) choices.push([x, y]);
    }
    return choices.length ? pick(choices) : null;
  }
  return { SIZE, FLEET, NAMES, emptyBoard, canPlace, place, autoPlace, fire, allSunk, remaining, chooseShot, shipCellsAround };
})();

async function battleshipMatch(robot) {
  FX.reset();
  applySize();
  const C1 = PC[0], C2 = PC[1];
  const players = [
    { name: robot ? 'Ты' : 'Игрок 1', color: C1, board: BS.emptyBoard() },
    { name: robot ? 'Робот' : 'Игрок 2', color: C2, board: BS.emptyBoard() }
  ];

  // ---------- helpers ----------
  function boardGeom(cx, cy, cell) {
    const s = BS.SIZE, side = cell * s;
    return { x0: cx - side / 2, y0: cy - side / 2, cell, side, s };
  }
  function cellAt(geom, mx, my) {
    const x = Math.floor((mx - geom.x0) / geom.cell);
    const y = Math.floor((my - geom.y0) / geom.cell);
    if (x < 0 || y < 0 || x >= geom.s || y >= geom.s) return null;
    return [x, y];
  }
  const boardCache = new WeakMap();
  function boardState(board) {
    const signature = board.map(row => row.join('')).join('');
    const cached = boardCache.get(board);
    if (cached?.signature === signature) return cached;
    const state = { signature, images: new Map(), remaining: BS.remaining(board) };
    boardCache.set(board, state);
    return state;
  }
  const boardCount = board => boardState(board).remaining;

  function drawBoardLayer(geom, board, showShips, title, accent) {
    const { x0, y0, cell, side, s } = geom;
    // рамка
    panel(x0 - 8, y0 - 36, side + 16, side + 48, { fill: '#171f1b', stroke: css(accent, .35), r: 14, lw: 2 });
    if (title) text(title, x0 + side / 2, y0 - 18, { size: 16, bold: true, color: accent });
    // сетка
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
      const px = x0 + x * cell, py = y0 + y * cell;
      const v = board[y][x];
      let fill = '#21332d';
      if (v === 1 && showShips) fill = css(accent, .55);
      if (v === 2) fill = '#2b453b';
      if (v === 3) fill = 'rgba(220,80,70,.9)';
      if (v === 4) fill = 'rgba(120,40,50,.95)';
      g.fillStyle = fill;
      g.fillRect(px + 1, py + 1, cell - 2, cell - 2);
      g.strokeStyle = '#4c69585c';
      g.lineWidth = 1;
      g.strokeRect(px + .5, py + .5, cell - 1, cell - 1);
      // маркеры
      if (v === 2) {
        g.fillStyle = css(MUTED, .9);
        g.beginPath(); g.arc(px + cell / 2, py + cell / 2, Math.max(2, cell * .12), 0, 7); g.fill();
      }
      if (v === 3 || v === 4) {
        g.fillStyle = v === 4 ? css([255, 180, 80], .95) : css([255, 230, 120], .95);
        const cx = px + cell / 2, cy = py + cell / 2, r = cell * .28;
        g.beginPath();
        g.moveTo(cx, cy - r); g.lineTo(cx + r * .3, cy - r * .3); g.lineTo(cx + r, cy);
        g.lineTo(cx + r * .3, cy + r * .3); g.lineTo(cx, cy + r);
        g.lineTo(cx - r * .3, cy + r * .3); g.lineTo(cx - r, cy);
        g.lineTo(cx - r * .3, cy - r * .3); g.closePath(); g.fill();
      }
    }
    // буквы / цифры
    const letters = 'АБВГДЕЖЗИК';
    for (let i = 0; i < s; i++) {
      text(letters[i], x0 + i * cell + cell / 2, y0 + side + 12, { size: 11, color: MUTED });
      text(String(i + 1), x0 - 12, y0 + i * cell + cell / 2, { size: 11, color: MUTED });
    }
  }

  function drawBoard(geom, board, opts = {}) {
    const { showShips = true, ghost = null, hover = null, title = '', accent = GOLD } = opts;
    const { x0, y0, cell, side, s } = geom;
    const scale = cv.width / W > 1.35 ? 2 : 1;
    const state = boardState(board), key = [cell, showShips, title, scale, ...accent].join('|');
    let sprite = state.images.get(key);
    if (!sprite) {
      sprite = bakeSprite((side + 32) * scale, (side + 65) * scale, () => {
        g.scale(scale, scale);
        drawBoardLayer({ ...geom, x0: 20, y0: 38 }, board, showShips, title, accent);
      });
      state.images.set(key, sprite);
    }
    g.drawImage(sprite, x0 - 20, y0 - 38, side + 32, side + 65);
    // призрак корабля при расстановке
    if (ghost) {
      const { x, y, len, horiz, ok } = ghost;
      for (let i = 0; i < len; i++) {
        const cx = x + (horiz ? i : 0), cy = y + (horiz ? 0 : i);
        if (cx < 0 || cy < 0 || cx >= s || cy >= s) continue;
        const px = x0 + cx * cell, py = y0 + cy * cell;
        g.fillStyle = ok ? css([80, 220, 160], .45) : css([255, 80, 80], .4);
        g.fillRect(px + 1, py + 1, cell - 2, cell - 2);
      }
    }
    // hover при выстреле
    if (hover) {
      const [hx, hy] = hover;
      const px = x0 + hx * cell, py = y0 + hy * cell;
      g.strokeStyle = css(GOLD, .9);
      g.lineWidth = 2;
      g.strokeRect(px + 1, py + 1, cell - 2, cell - 2);
    }
  }

  async function handoff(toName, msg) {
    const next = await configureGame(toName, msg, 'battleship', [{ options: [
      [1, true, 'Продолжить', 'Передай управление следующему игроку']
    ] }]);
    return next === null ? 'menu' : 'ok';
  }

  // ---------- PLACEMENT ----------
  async function placePhase(player) {
    const board = player.board;
    let fleetIdx = 0, horiz = true, cursor = [0, 0];
    const cell = Math.min(42, Math.floor((Math.min(W - 80, 520)) / 10));
    let done = false, pointerX = -1, pointerY = -1, painted;

    while (!done) {
      applySize();
      const geom = boardGeom(W / 2 - 104, H / 2 + 16, cell);
      const hoverCell = cellAt(geom, mouse.x, mouse.y);
      if (hoverCell && (mouse.x !== pointerX || mouse.y !== pointerY)) cursor = hoverCell;
      pointerX = mouse.x;
      pointerY = mouse.y;

      const { keys, clicks } = pump();
      function deploy(x, y) {
        const len = BS.FLEET[fleetIdx];
        if (!len || !BS.place(board, x, y, len, horiz)) return;
        fleetIdx++;
        sfx(fleetIdx === BS.FLEET.length ? 'bonus' : 'hit');
      }
      for (const e of keys) {
        if (is(e, 'Escape')) return 'menu';
        if (is(e, 'KeyR', 'Space')) { horiz = !horiz; sfx('beep'); }
        if (is(e, 'KeyA')) { BS.autoPlace(board); fleetIdx = BS.FLEET.length; sfx('bonus'); }
        if (is(e, 'ArrowLeft')) cursor[0] = Math.max(0, cursor[0] - 1);
        if (is(e, 'ArrowRight')) cursor[0] = Math.min(9, cursor[0] + 1);
        if (is(e, 'ArrowUp')) cursor[1] = Math.max(0, cursor[1] - 1);
        if (is(e, 'ArrowDown')) cursor[1] = Math.min(9, cursor[1] + 1);
        if (is(e, 'Enter', 'NumpadEnter')) {
          if (fleetIdx === BS.FLEET.length) { sfx('go'); done = true; break; }
          deploy(...cursor);
        }
      }
      for (const c of clicks) {
        const cellPos = cellAt(geom, c.x, c.y);
        if (cellPos) deploy(...cellPos);
      }
      const [cx, cy] = cursor;
      const need = BS.FLEET[fleetIdx];
      const ghost = need ? { x: cx, y: cy, len: need, horiz, ok: !!BS.canPlace(board, cx, cy, need, horiz) } : null;

      const stamp = [canvasRevision, fleetIdx, horiz, cx, cy, mouse.x, mouse.y].join('|');
      if (stamp === painted && !keys.length && !clicks.length) { await present(); continue; }
      painted = stamp;
      backdrop();
      text('РАССТАНОВКА КОРАБЛЕЙ', W / 2, 36, { size: 14, bold: true, color: MUTED, spacing: 3 });
      text(player.name, W / 2, 68, { size: 32, bold: true, color: player.color });

      drawBoard(geom, board, { showShips: true, ghost, accent: player.color, title: 'Ваше поле' });

      // боковая панель — фиксированные отступы, без наложений
      const px = geom.x0 + geom.side + 42;
      const panelX = px - 12, panelY = 110, panelW = 184, panelH = 420;
      panel(panelX, panelY, panelW, panelH, { fill: '#1c2720', stroke: css(player.color, .35), r: 14, lw: 2 });

      const cxp = panelX + panelW / 2;
      let ty = panelY + 28;

      if (need) {
        text('Сейчас ставится', cxp, ty, { size: 13, color: MUTED }); ty += 26;
        text(`${BS.NAMES[need]}`, cxp, ty, { size: 22, bold: true, color: player.color }); ty += 26;
        text(`длина ${need}`, cxp, ty, { size: 14, color: FAINT }); ty += 28;
        // ориентация — отдельная плашка, не кнопка
        panel(panelX + 16, ty - 14, panelW - 32, 32, { fill: 'rgba(255,255,255,.06)', stroke: 'rgba(255,255,255,.15)', r: 10 });
        text(horiz ? '↔  горизонтально' : '↕  вертикально', cxp, ty + 2, { size: 14, bold: true, color: INK });
        ty += 40;
      } else {
        text('Все корабли', cxp, ty, { size: 18, bold: true, color: GREEN }); ty += 26;
        text('на месте!', cxp, ty, { size: 18, bold: true, color: GREEN }); ty += 36;
      }

      const btn = (x, y, w, h, label, col, active = true) => {
        const hov = active && inRect(mouse, [x, y, w, h]);
        panel(x, y, w, h, { fill: `rgba(255,255,255,${hov ? .14 : .07})`, stroke: css(col, hov ? .9 : .4), r: 12, lw: 2 });
        text(label, x + w / 2, y + h / 2, { size: 15, bold: true, color: active ? col : MUTED });
        return [x, y, w, h];
      };

      const rotBtn = btn(panelX + 12, ty, panelW - 24, 40, 'R · Повернуть', GOLD, !!need);
      ty += 52;
      const autoBtn = btn(panelX + 12, ty, panelW - 24, 40, 'A · Авто', [120, 200, 255], true);
      ty += 56;

      let readyBtn = null;
      if (fleetIdx >= BS.FLEET.length) {
        readyBtn = btn(panelX + 12, ty, panelW - 24, 46, 'Готово ✓', GREEN, true);
      } else {
        text(`Осталось: ${BS.FLEET.length - fleetIdx}`, cxp, ty + 6, { size: 14, color: MUTED });
        ty += 28;
        const sizes = {};
        BS.FLEET.forEach((l, i) => { if (i >= fleetIdx) sizes[l] = (sizes[l] || 0) + 1; });
        Object.keys(sizes).sort((a, b) => b - a).forEach(l => {
          text(`${BS.NAMES[l]}  ×${sizes[l]}`, cxp, ty, { size: 13, color: FAINT });
          ty += 20;
        });
      }

      // клики по кнопкам панели (переопределяем hit-test относительно актуальных координат)
      for (const c of clicks) {
        if (need && inRect(c, rotBtn)) { horiz = !horiz; sfx('beep'); }
        if (inRect(c, autoBtn)) { BS.autoPlace(board); fleetIdx = BS.FLEET.length; sfx('bonus'); }
        if (readyBtn && inRect(c, readyBtn)) { sfx('go'); done = true; }
      }

      hints([
        ['ЛКМ / Enter', 'поставить'],
        ['R', 'повернуть'],
        ['A', 'авто'],
        ['ESC', 'меню']
      ]);
      await present();
    }
    return 'ok';
  }

  // ---------- BATTLE ----------
  async function battle() {
    let turn = 0, fireAt = 0, lastMsg = '', lastColor = GOLD, passAt = 0, painted;
    const lengths = [...BS.FLEET];
    const cell = Math.min(36, Math.floor((Math.min(W / 2 - 50, 400)) / 10));
    const left = boardGeom(W * .27, H / 2 + 16, cell);
    const right = boardGeom(W * .73, H / 2 + 16, cell);

    if (!robot && await handoff(players[0].name, 'Начинает Игрок 1 — стреляйте по полю соперника') === 'menu') return 'menu';
    for (;;) {
      const t = now(), { keys, clicks } = pump();
      if (keys.some(e => is(e, 'Escape'))) return 'menu';
      if (passAt && t >= passAt) {
        passAt = 0;
        turn = 1 - turn;
        lastMsg = '';
        if (robot) fireAt = t + 520;
        else if (await handoff(players[turn].name, 'Ваш ход — стреляйте по правому полю') === 'menu') return 'menu';
      }
      const botTurn = robot && turn === 1;
      const me = players[turn], enemy = players[1 - turn];
      let shot = null;
      if (!passAt && botTurn && t >= fireAt) {
        const intel = enemy.board.map(row => row.map(value => value === 1 ? 0 : value));
        shot = BS.chooseShot(intel, lengths);
      } else if (!passAt && !botTurn) {
        for (const c of clicks) {
          const candidate = cellAt(right, c.x, c.y);
          if (candidate) { shot = candidate; break; }
        }
      }
      if (shot) {
        const [x, y] = shot;
        const result = BS.fire(enemy.board, x, y);
        if (result === 'miss') {
          sfx('beep');
          lastMsg = botTurn ? 'Робот промахнулся' : 'Мимо!';
          lastColor = MUTED;
          passAt = t + 550;
        } else if (result === 'hit' || result === 'sunk') {
          const sunk = result === 'sunk';
          sfx(sunk ? 'boom' : 'hit');
          FX.shake = sunk ? 12 : 6;
          lastColor = sunk ? GOLD : [255, 140, 90];
          lastMsg = sunk ? 'Корабль потоплен!' : 'Попадание!';
          if (!botTurn) lastMsg += ' Стреляйте ещё';
          const target = botTurn ? left : right;
          burst(target.x0 + (x + .5) * cell, target.y0 + (y + .5) * cell, lastColor, sunk ? 28 : 18, sunk ? 7 : 5);
          fireAt = t + 580;
          if (sunk && botTurn) {
            const len = BS.shipCellsAround(enemy.board, x, y).length;
            lengths.splice(lengths.indexOf(len), 1);
          }
          if (sunk && BS.allSunk(enemy.board)) {
            drawBattleFrame(me, enemy, left, right, 'Все корабли уничтожены!', GOLD, null, botTurn);
            if (robot && !botTurn) recordWin('battleship');
            const title = robot ? (botTurn ? 'Робот победил' : 'Победа!') : `Победил ${me.name}!`;
            return endScreen(title, players.map(player => `${player.name}: осталось ${BS.remaining(player.board)} кор.`), me.color);
          }
        } else {
          sfx('beep');
        }
      }
      const hover = passAt || botTurn ? null : cellAt(right, mouse.x, mouse.y);
      const stamp = [canvasRevision, turn, lastMsg, hover].join('|');
      if (shot || FX.p.length || stamp !== painted) drawBattleFrame(me, enemy, left, right, lastMsg, lastColor, hover, botTurn);
      painted = FX.p.length ? undefined : stamp;
      await present();
    }
  }

  function drawBattleFrame(me, enemy, left, right, lastMsg, lastColor, hover, botTurn) {
    const t = now();
    backdrop();
    text('МОРСКОЙ БОЙ', W / 2, 28, { size: 14, bold: true, color: MUTED, spacing: 4 });
    text(`Ход: ${me.name}`, W / 2, 58, { size: 28, bold: true, color: me.color });
    if (lastMsg) pill(lastMsg, 92, lastColor);

    const own = botTurn ? enemy : me, other = botTurn ? me : enemy;
    drawBoard(left, own.board, {
      showShips: true,
      accent: own.color,
      title: 'Ваш флот'
    });
    // поле врага — только выстрелы
    drawBoard(right, other.board, {
      showShips: false,
      accent: other.color,
      title: 'Поле соперника',
      hover: hover && other.board[hover[1]][hover[0]] < 2 ? hover : null
    });

    // счётчик живых кораблей
    text(`Кораблей: ${boardCount(own.board)}`, left.x0 + left.side / 2, left.y0 + left.side + 28, { size: 14, color: MUTED });
    text(`Кораблей: ${boardCount(other.board)}`, right.x0 + right.side / 2, right.y0 + right.side + 28, { size: 14, color: MUTED });

    if (botTurn) text('Робот выбирает клетку…', W / 2, H - 24, { size: 16, color: MUTED });
    else hints([['ЛКМ', 'выстрел по правому полю'], ['ESC', 'в меню']]);
    updateFx(); drawFx();
  }

  if (!robot && await handoff(players[0].name, 'Расставьте свой флот. Соперник — отвернитесь!') === 'menu') return 'menu';
  if (await placePhase(players[0]) === 'menu') return 'menu';
  if (robot) {
    BS.autoPlace(players[1].board);
  } else {
    if (await handoff(players[1].name, 'Расставьте свой флот. Соперник — отвернитесь!') === 'menu') return 'menu';
    if (await placePhase(players[1]) === 'menu') return 'menu';
  }
  return battle();
}

async function battleship() {
  const robot = await chooseOpponent('Морской бой', 'Расставь флот и потопи корабли соперника.', 'battleship');
  if (robot === null) return;
  while (await battleshipMatch(robot) === 'again');
}
