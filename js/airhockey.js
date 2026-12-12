'use strict';
// ===== Аэрохоккей: динамичная игра для двоих или против робота (до 7 шайб) =====
async function airhockey() {
  const ai = await chooseOpponent('Аэрохоккей', 'Быстрый матч до 7 голов. Защищай ворота и забивай шайбу сопернику.', 'airhockey');
  if (ai === null) return false;

  const RW = 780, RH = 440, RX = (W - RW) / 2, RY = 92;
  const GOAL_H = 148, GY1 = RY + (RH - GOAL_H) / 2, GY2 = GY1 + GOAL_H;
  const MR = 26, PR = 16, WIN = 7;

  const p1 = { x: RX + 110, y: RY + RH / 2, vx: 0, vy: 0, score: 0, col: PC[0] };
  const p2 = { x: RX + RW - 110, y: RY + RH / 2, vx: 0, vy: 0, score: 0, col: PC[1] };
  const puck = { x: RX + RW / 2, y: RY + RH / 2, vx: 0, vy: 0 };

  function resetPositions(serveDir) {
    p1.x = RX + 110; p1.y = RY + RH / 2; p1.vx = p1.vy = 0;
    p2.x = RX + RW - 110; p2.y = RY + RH / 2; p2.vx = p2.vy = 0;
    puck.x = RX + RW / 2 + serveDir * 60;
    puck.y = RY + RH / 2 + rnd(-24, 24);
    puck.vx = 0; puck.vy = 0;
  }

  function moveMallet(m, leftSide, targetX, targetY, speed, dt) {
    const minX = leftSide ? RX + MR + 4 : RX + RW / 2 + MR;
    const maxX = leftSide ? RX + RW / 2 - MR : RX + RW - MR - 4;
    const x = Math.max(minX, Math.min(maxX, targetX));
    const y = Math.max(RY + MR + 4, Math.min(RY + RH - MR - 4, targetY));
    const dx = x - m.x, dy = y - m.y;
    const distance = Math.hypot(dx, dy);
    const step = distance > 0 ? Math.min(distance, speed * dt) / distance : 0;
    m.x += dx * step;
    m.y += dy * step;
    m.vx = dt > 0 ? dx * step / dt : 0;
    m.vy = dt > 0 ? dy * step / dt : 0;
  }

  function moveWithKeys(m, leftSide, dx, dy, dt) {
    const length = Math.hypot(dx, dy);
    const span = length ? 7.2 * dt / length : 0;
    moveMallet(m, leftSide, m.x + dx * span, m.y + dy * span, 7.2, dt);
  }

  function collideMallet(m) {
    const dx = puck.x - m.x, dy = puck.y - m.y;
    const d = Math.hypot(dx, dy);
    const minD = MR + PR;
    if (d < minD && d > 0.001) {
      const nx = dx / d, ny = dy / d;
      puck.x = m.x + nx * minD;
      puck.y = m.y + ny * minD;
      const rvx = puck.vx - m.vx, rvy = puck.vy - m.vy;
      const vn = rvx * nx + rvy * ny;
      if (vn < 0) {
        const imp = -(1 + 0.92) * vn;
        puck.vx += imp * nx + m.vx * 0.35;
        puck.vy += imp * ny + m.vy * 0.35;
      } else {
        puck.vx += nx * 4 + m.vx * 0.4;
        puck.vy += ny * 4 + m.vy * 0.4;
      }
      const sp = Math.hypot(puck.vx, puck.vy);
      if (sp > 18) { puck.vx *= 18 / sp; puck.vy *= 18 / sp; }
      sfx('hit');
      burst(puck.x - nx * PR, puck.y - ny * PR, m.col, 8, 3, 20, 3);
    }
  }

  function draw() {
    backdrop();
    // Счёт
    text(`${ai ? 'Ты' : 'Игрок 1'}: ${p1.score}`, W / 2 - 150, 44, { size: 22, bold: true, color: p1.col });
    text('ДО 7', W / 2, 44, { size: 15, bold: true, color: MUTED });
    text(`${ai ? 'Робот' : 'Игрок 2'}: ${p2.score}`, W / 2 + 150, 44, { size: 22, bold: true, color: p2.col });

    // Поле
    panel(RX - 10, RY - 10, RW + 20, RH + 20, { fill: '#121a16', stroke: '#3c5742', r: 24, lw: 3 });
    panel(RX, RY, RW, RH, { fill: '#17261f', stroke: '#2c4435', r: 18, lw: 2 });

    // Разметка
    g.strokeStyle = 'rgba(211, 250, 116, 0.18)';
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(RX + RW / 2, RY); g.lineTo(RX + RW / 2, RY + RH); g.stroke();
    g.beginPath(); g.arc(RX + RW / 2, RY + RH / 2, 62, 0, 6.283); g.stroke();
    g.beginPath(); g.arc(RX, RY + RH / 2, GOAL_H / 2, -Math.PI / 2, Math.PI / 2); g.stroke();
    g.beginPath(); g.arc(RX + RW, RY + RH / 2, GOAL_H / 2, Math.PI / 2, -Math.PI / 2); g.stroke();

    // Ворота
    g.fillStyle = '#0a110d';
    g.fillRect(RX - 8, GY1, 10, GOAL_H);
    g.fillRect(RX + RW - 2, GY1, 10, GOAL_H);
    g.strokeStyle = css(p1.col, .75); g.lineWidth = 3;
    g.beginPath(); g.moveTo(RX, GY1); g.lineTo(RX, GY2); g.stroke();
    g.strokeStyle = css(p2.col, .75);
    g.beginPath(); g.moveTo(RX + RW, GY1); g.lineTo(RX + RW, GY2); g.stroke();

    // Биты и шайба
    const drawMallet = m => {
      glow(m.x, m.y, MR * 1.45, m.col);
      disc(m.x, m.y, MR, m.col);
      disc(m.x, m.y, MR * .62, dark(m.col, .45));
      disc(m.x, m.y, MR * .32, INK);
    };
    drawMallet(p1);
    drawMallet(p2);
    glow(puck.x, puck.y, PR * 1.6, LIME);
    disc(puck.x, puck.y, PR, LIME);
    disc(puck.x, puck.y, PR * .55, [240, 255, 200]);

    drawFx();
    hints(ai
      ? [['Мышь / WASD / Стрелки', 'управление'], ['ESC', 'меню']]
      : [['Мышь / WASD', 'игрок 1'], ['↑ ↓ ← →', 'игрок 2'], ['ESC', 'меню']]
    );
  }

  resetPositions(0);
  if (!await countdown(draw, 2)) return 'menu';

  const playerKeys = ['KeyA', 'KeyD', 'KeyW', 'KeyS'];
  const arrowKeys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
  let lastT = now(), freeze = 0;
  let pointerX = -1, pointerY = -1, pointerControl = false;
  for (;;) {
    const t = now(), dt = Math.min(2, (t - lastT) / FRAME_MS);
    lastT = t;
    const { keys, clicks } = pump();
    if (keys.some(e => is(e, 'Escape'))) return 'menu';

    const arrows = arrowKeys.map(key => held.has(key));
    const keys1 = playerKeys.map((key, i) => held.has(key) || (ai && arrows[i]));
    const touchPts = [...activePointers.values()].filter(p => p.type === 'touch' && inRect(p, [RX, RY, RW, RH]));
    const touchP1 = touchPts.find(p => ai || p.x < RX + RW / 2);
    const touchP2 = !ai ? touchPts.find(p => p.x >= RX + RW / 2) : null;
    const pointerMoved = pointerX !== mouse.x || pointerY !== mouse.y;
    pointerX = mouse.x;
    pointerY = mouse.y;
    if (keys1.some(Boolean)) pointerControl = false;
    else if (!mouse.touch && (pointerMoved || clicks.length)) pointerControl = inRect(mouse, [RX, RY, RW, RH]);
    const p1dx = Number(keys1[1]) - Number(keys1[0]), p1dy = Number(keys1[3]) - Number(keys1[2]);
    const p2dx = Number(arrows[1]) - Number(arrows[0]), p2dy = Number(arrows[3]) - Number(arrows[2]);

    const step = dt / 2;
    for (let s = 0; s < 2; s++) {
      if (touchP1) moveMallet(p1, true, touchP1.x, touchP1.y, 16, step);
      else if (pointerControl) moveMallet(p1, true, pointerX, pointerY, 15, step);
      else moveWithKeys(p1, true, p1dx, p1dy, step);

      if (ai) {
        const inMyHalf = puck.x > RX + RW * .48;
        const tx = inMyHalf ? Math.min(RX + RW - 50, puck.x + 12) : RX + RW - 86;
        const ty = inMyHalf ? puck.y : RY + RH / 2 + (puck.y - (RY + RH / 2)) * .45;
        if (t > freeze) moveMallet(p2, false, tx, ty, 6.3, step);
      } else if (touchP2) {
        moveMallet(p2, false, touchP2.x, touchP2.y, 16, step);
      } else {
        moveWithKeys(p2, false, p2dx, p2dy, step);
      }

      if (t <= freeze) continue;
      puck.x += puck.vx * step;
      puck.y += puck.vy * step;
      collideMallet(p1);
      collideMallet(p2);

      if (puck.y < RY + PR) { puck.y = RY + PR; puck.vy = Math.abs(puck.vy) * .95; sfx('beep'); }
      if (puck.y > RY + RH - PR) { puck.y = RY + RH - PR; puck.vy = -Math.abs(puck.vy) * .95; sfx('beep'); }

      const inGoalY = puck.y > GY1 + PR * .4 && puck.y < GY2 - PR * .4;
      if (!inGoalY) {
        if (puck.x < RX + PR) { puck.x = RX + PR; puck.vx = Math.abs(puck.vx) * .95; sfx('beep'); }
        if (puck.x > RX + RW - PR) { puck.x = RX + RW - PR; puck.vx = -Math.abs(puck.vx) * .95; sfx('beep'); }
      } else {
        if (puck.x < RX - PR * .5) {
          p2.score++; sfx('coin'); FX.shake = 10;
          burst(RX, puck.y, p2.col, 24, 5, 35, 4);
          resetPositions(-1); freeze = t + 700; break;
        }
        if (puck.x > RX + RW + PR * .5) {
          p1.score++; sfx('coin'); FX.shake = 10;
          burst(RX + RW, puck.y, p1.col, 24, 5, 35, 4);
          resetPositions(1); freeze = t + 700; break;
        }
      }
    }
    if (t > freeze) {
      puck.vx *= Math.pow(.994, dt);
      puck.vy *= Math.pow(.994, dt);
    }

    updateFx(dt);
    draw();
    if (p1.score >= WIN || p2.score >= WIN) {
      const p1Won = p1.score >= WIN;
      if (ai && p1Won) recordWin('airhockey');
      const title = ai ? (p1Won ? 'Победа!' : 'Поражение') : 'Победа!';
      const sub = ai
        ? (p1Won ? `Ты выиграл ${p1.score}:${p2.score}!` : `Робот победил ${p2.score}:${p1.score}`)
        : `${p1Won ? 'Игрок 1' : 'Игрок 2'} выиграл ${p1.score}:${p2.score}`;
      return endScreen(title, [sub], (ai && !p1Won) ? RED : LIME);
    }
    await present();
  }
}
