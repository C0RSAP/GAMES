'use strict';
// ===== 21. Бильярд: американский пул «8-ball» (1 игрок против компьютера или 2 игрока) =====
// ===CORE-START=== (чистая физика и правила, без рисования — их удобно тестировать отдельно)
const BIL = (() => {
  const TW = 760, TH = 380, R = 10, VMAX = 28, SUB = 5;
  const RAIL = .76, REST = .95, ROLL_DRAG = .075, SLIDE_DRAG = .15, STOP = .035;
  const POCKETS = [[0, 0, 20], [TW / 2, 0, 18], [TW, 0, 20], [0, TH, 20], [TW / 2, TH, 18], [TW, TH, 20]];
  const LONG_RAILS = [[24, TW / 2 - 23], [TW / 2 + 23, TW - 24]];
  const SHORT_RAIL = [24, TH - 24];
  const JAWS = [
    ...LONG_RAILS.flatMap(range => range.flatMap(x => [[x, -2], [x, TH + 2]])),
    ...SHORT_RAIL.flatMap(y => [[-2, y], [TW + 2, y]])
  ];
  const kind = id => id === 0 ? 'cue' : id === 8 ? 'eight' : id < 8 ? 'solid' : 'stripe';
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const mk = (id, x, y) => ({ id, x, y, vx: 0, vy: 0, slip: 0, in: true });

  function rack() { // треугольник: 8 в центре, в углах основания — один сплошной и один полосатый
    const balls = [mk(0, TW * .25, TH / 2)], ax = TW * .72, dx = R * 1.732 + .3, dy = 2 * R + .3, slots = [];
    for (let r = 0; r < 5; r++) for (let k = 0; k <= r; k++) slots.push([ax + r * dx, TH / 2 + (k - r / 2) * dy]);
    const sol = shuffle([1, 2, 3, 4, 5, 6, 7]), str = shuffle([9, 10, 11, 12, 13, 14, 15]), ids = new Array(15).fill(null);
    ids[4] = 8; ids[10] = sol.pop(); ids[14] = str.pop();
    const rest = shuffle([...sol, ...str]); for (let i = 0; i < 15; i++) if (ids[i] === null) ids[i] = rest.pop();
    slots.forEach((s, i) => balls.push(mk(ids[i], s[0], s[1])));
    return balls;
  }

  function railImpulse(ball, nx, ny, ev) {
    const normal = ball.vx * nx + ball.vy * ny;
    if (normal >= 0) return;
    const tx = ball.vx - normal * nx, ty = ball.vy - normal * ny;
    ball.vx = tx * .96 - normal * RAIL * nx;
    ball.vy = ty * .96 - normal * RAIL * ny;
    ball.slip = Math.max(ball.slip, Math.min(1, -normal / 18));
    ev.maxRail = Math.max(ev.maxRail, -normal);
    if (ev.first !== null) ev.rail = true;
  }

  function step(balls, dt, ev) {
    for (const b of balls) {
      if (!b.in || (!b.vx && !b.vy)) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y < R || b.y > TH - R || b.x < R || b.x > TW - R) {
        const pocket = POCKETS.find(([px, py, radius]) =>
          (b.x - px) ** 2 + (b.y - py) ** 2 < (radius - 2) ** 2
        );
        if (pocket) {
          b.in = false; b.vx = b.vy = b.slip = 0;
          ev.potted.push(b.id); ev.pots.push([pocket[0], pocket[1], b.id, POCKETS.indexOf(pocket)]);
          continue;
        }
        if (LONG_RAILS.some(([min, max]) => b.x >= min && b.x <= max)) {
          if (b.y < R) { b.y = R; railImpulse(b, 0, 1, ev); }
          if (b.y > TH - R) { b.y = TH - R; railImpulse(b, 0, -1, ev); }
        }
        if (b.y >= SHORT_RAIL[0] && b.y <= SHORT_RAIL[1]) {
          if (b.x < R) { b.x = R; railImpulse(b, 1, 0, ev); }
          if (b.x > TW - R) { b.x = TW - R; railImpulse(b, -1, 0, ev); }
        }
        for (const [jx, jy] of JAWS) {
          const dx = b.x - jx, dy = b.y - jy, d2 = dx * dx + dy * dy, radius = R + 2;
          if (d2 >= radius * radius || d2 === 0) continue;
          const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
          b.x = jx + nx * radius;
          b.y = jy + ny * radius;
          railImpulse(b, nx, ny, ev);
        }
        // Кромка за устьем: шар, прошедший губки лузы, падает в карман.
        if (b.x < -R || b.x > TW + R || b.y < -R || b.y > TH + R) {
          const px = b.x < TW / 4 ? 0 : b.x > TW * .75 ? TW : TW / 2;
          const py = b.y < TH / 2 ? 0 : TH;
          b.in = false; b.vx = b.vy = b.slip = 0;
          ev.potted.push(b.id); ev.pots.push([px, py, b.id, POCKETS.findIndex(([x, y]) => x === px && y === py)]);
        }
      }
    }
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < balls.length; i++) {
      const a = balls[i];
      if (!a.in) continue;
      for (let j = i + 1; j < balls.length; j++) {
        const b = balls[j];
        if (!b.in || (!a.vx && !a.vy && !b.vx && !b.vy)) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        if (Math.abs(dx) >= 2 * R || Math.abs(dy) >= 2 * R) continue;
        const d2 = dx * dx + dy * dy;
        if (d2 >= 4 * R * R || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
        const projection = dx * rvx + dy * rvy;
        const relativeSpeed2 = rvx * rvx + rvy * rvy;
        let nx = dx / d, ny = dy / d, earlier = 0;
        if (projection < 0 && relativeSpeed2 > 1e-8) {
          earlier = Math.min(dt, (projection + Math.sqrt(projection ** 2 + relativeSpeed2 * (4 * R * R - d2))) / relativeSpeed2);
          const cx = dx - rvx * earlier, cy = dy - rvy * earlier, contact = Math.hypot(cx, cy);
          nx = cx / contact;
          ny = cy / contact;
        }
        const vn = -rvx * nx - rvy * ny;
        if (vn <= 0) {
          const overlap = (2 * R - d) / (2 * d);
          a.x -= dx * overlap; a.y -= dy * overlap;
          b.x += dx * overlap; b.y += dy * overlap;
          continue;
        }
        const impulse = vn * (1 + REST) / 2, ix = impulse * nx, iy = impulse * ny;
        // Учитываем новое направление движения с момента столкновения.
        a.x -= ix * earlier; a.y -= iy * earlier;
        b.x += ix * earlier; b.y += iy * earlier;
        a.vx -= ix; a.vy -= iy; b.vx += ix; b.vy += iy;
        a.slip = Math.max(a.slip, Math.min(1, impulse / 17));
        b.slip = Math.max(b.slip, Math.min(1, impulse / 17));
        ev.maxHit = Math.max(ev.maxHit, vn);
        if (ev.first === null && (a.id === 0 || b.id === 0)) ev.first = a.id === 0 ? b.id : a.id;
      }
    }
    for (const b of balls) {
      if (!b.in || (!b.vx && !b.vy)) continue;
      const speed = Math.hypot(b.vx, b.vy);
      const next = speed - (ROLL_DRAG + SLIDE_DRAG * b.slip + speed * .0018) * dt;
      b.slip = Math.max(0, b.slip - dt * .065);
      if (next < STOP) b.vx = b.vy = b.slip = 0;
      else { b.vx *= next / speed; b.vy *= next / speed; }
    }
  }
  const frame = (balls, ev) => { for (let k = 0; k < SUB; k++) step(balls, 1 / SUB, ev); };
  const moving = balls => balls.some(b => b.in && (b.vx || b.vy));
  const newEv = (ownBefore, isBreak, calledPocket = null) => ({
    potted: [], pots: [], first: null, rail: false, maxHit: 0, maxRail: 0, ownBefore, isBreak, calledPocket
  });
  const speed = pw => Math.max(.5, VMAX * Math.pow(pw, 1.6));
  const pwOf = v => Math.min(1, Math.pow(v / VMAX, 1 / 1.6));
  const ownLeft = (balls, grp) => grp ? balls.filter(b => b.in && kind(b.id) === grp).length : 99;

  // Правила: возвращает foul, over/winner, keep (ход остаётся), groups, respot8
  function judge(groups, turn, ev) {
    groups = groups.slice(); const me = groups[turn], potted = ev.potted;
    const cueIn = potted.includes(0); let eight = potted.includes(8), respot8 = false;
    if (ev.isBreak && eight) { respot8 = true; eight = false; }
    const obj = potted.filter(i => i && i !== 8);
    let foul = null;
    if (cueIn) foul = 'биток в лузе';
    else if (ev.first === null) foul = 'нет касания шара';
    else if (me) { const fk = kind(ev.first); if (!(fk === me || (fk === 'eight' && ev.ownBefore === 0))) foul = 'не тот шар'; }
    else if (ev.first === 8) foul = 'не тот шар';
    if (!foul && !obj.length && !eight && !respot8 && !ev.rail) foul = 'нет борта';
    if (eight) {
      const ready = !!me && ev.ownBefore === 0;
      const correctPocket = Number.isInteger(ev.calledPocket) && ev.pots.some(([, , id, pocket]) => id === 8 && pocket === ev.calledPocket);
      const win = ready && !foul && correctPocket;
      const msg = win ? 'Восьмёрка забита в выбранную лузу' : foul ? 'Восьмёрка забита с фолом'
        : !ready ? 'Восьмёрка забита раньше времени' : 'Восьмёрка забита в другую лузу';
      return { foul, over: true, winner: win ? turn : 1 - turn, groups, keep: false, respot8, msg };
    }
    let assigned = null;
    if (!me && !foul && !ev.isBreak && obj.length) {
      const k = kind(obj[0]); groups[turn] = k; groups[1 - turn] = k === 'solid' ? 'stripe' : 'solid'; assigned = k;
    }
    const g2 = groups[turn];
    const keep = !foul && (g2 ? obj.some(i => kind(i) === g2) : obj.length > 0);
    return { foul, over: false, winner: null, groups, keep, respot8, assigned };
  }

  const freeAt = (balls, x, y, skipCue = true) => x >= R && x <= TW - R && y >= R && y <= TH - R &&
    POCKETS.every(([px, py, radius]) => Math.hypot(x - px, y - py) > radius + 1) &&
    balls.every(b => !b.in || (skipCue && b.id === 0) || Math.hypot(b.x - x, b.y - y) > 2 * R + .5);
  function findFree(balls, x, y) {
    if (freeAt(balls, x, y)) return [x, y];
    for (let d = 4; d < 400; d += 4) for (let a = 0; a < 6.283; a += .35) {
      const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d; if (freeAt(balls, px, py)) return [px, py];
    }
    return [TW * .25, TH / 2];
  }

  // ----- компьютерный игрок -----
  const segDist = (px, py, ax, ay, bx, by) => {
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy; let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0; t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  };
  const clear = (balls, ax, ay, bx, by, skip, minD) => balls.every(o => !o.in || skip.includes(o.id) || segDist(o.x, o.y, ax, ay, bx, by) >= minD);
  function targets(balls, groups, turn) {
    const me = groups[turn], own = balls.filter(b => b.in && b.id > 0 && b.id !== 8);
    if (!me) return own;
    const mine = own.filter(b => kind(b.id) === me);
    return mine.length ? mine : balls.filter(b => b.in && b.id === 8);
  }
  function bestShot(balls, cx, cy, tg) {
    let best = null;
    for (const t of tg) for (const [pocket, [px, py]] of POCKETS.entries()) {
      let tx = px - t.x, ty = py - t.y; const tl = Math.hypot(tx, ty); if (tl < 1) continue; tx /= tl; ty /= tl;
      const gx = t.x - tx * 2 * R, gy = t.y - ty * 2 * R;
      if (gx < R - 1 || gx > TW - R + 1 || gy < R - 1 || gy > TH - R + 1) continue;
      const vx = gx - cx, vy = gy - cy, cl = Math.hypot(vx, vy); if (cl < 1) continue;
      const cosA = (vx / cl) * tx + (vy / cl) * ty; if (cosA < .3) continue;
      if (!clear(balls, cx, cy, gx, gy, [0, t.id], 2 * R - .2)) continue;
      if (!clear(balls, t.x, t.y, px, py, [0, t.id], 2 * R - .2)) continue;
      const corner = Math.abs(px - TW / 2) > 5, inx = corner ? (px ? -1 : 1) / 1.414 : 0, iny = (py ? -1 : 1) / (corner ? 1.414 : 1);
      const ent = tx * -inx + ty * -iny; if (ent < (corner ? .5 : .62)) continue;
      const dist = cl + tl, score = cosA * cosA + ent * .25 - dist / 1600 - (corner ? 0 : .06);
      if (!best || score > best.score) best = { score, ang: Math.atan2(vy, vx), cueDistance: cl, objectDistance: tl, cosA, pocket };
    }
    return best;
  }
  const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 2;
  function aiPlan(balls, groups, turn, isBreak) {
    const c = balls[0], sg = .004;
    if (isBreak) return { ang: Math.atan2(TH / 2 - c.y, TW * .72 - c.x) + gauss() * sg * .5, v: VMAX * .92, shot: false };
    const tg = targets(balls, groups, turn), s = bestShot(balls, c.x, c.y, tg);
    if (s) {
      const objectSpeed = Math.sqrt(.205 * s.objectDistance + 8);
      const v = Math.min(VMAX, Math.sqrt(.21 * s.cueDistance + (objectSpeed / (.95 * s.cosA)) ** 2) + 1.5);
      return { ang: s.ang + gauss() * sg, v, pocket: s.pocket };
    }
    const direct = tg.filter(t => clear(balls, c.x, c.y, t.x, t.y, [0, t.id], 2 * R - .2));
    let near = null;
    for (const t of direct.length ? direct : tg) {
      const d = Math.hypot(t.x - c.x, t.y - c.y);
      if (!near || d < near.d) near = { d, t };
    }
    const t = near ? near.t : balls.find(b => b.in && b.id), d = Math.hypot(t.x - c.x, t.y - c.y);
    const pocket = POCKETS.reduce((closest, [x, y], i) => {
      const [px, py] = POCKETS[closest];
      return Math.hypot(t.x - x, t.y - y) < Math.hypot(t.x - px, t.y - py) ? i : closest;
    }, 0);
    return { ang: Math.atan2(t.y - c.y, t.x - c.x) + gauss() * sg, v: Math.min(VMAX, Math.sqrt(.21 * d) + 5), pocket };
  }
  function aiPlace(balls, groups, turn) {
    const tg = targets(balls, groups, turn); let best = null;
    for (let i = 0; i < 40; i++) {
      const x = R + Math.random() * (TW - 2 * R), y = R + Math.random() * (TH - 2 * R); if (!freeAt(balls, x, y)) continue;
      const s = bestShot(balls, x, y, tg), sc = s ? s.score : -9; if (!best || sc > best.sc) best = { x, y, sc };
    }
    return best || { x: findFree(balls, TW * .25, TH / 2)[0], y: findFree(balls, TW * .25, TH / 2)[1] };
  }
  return { TW, TH, R, VMAX, SUB, POCKETS, LONG_RAILS, SHORT_RAIL, kind, rack, step, frame, moving, newEv, speed, pwOf, ownLeft, judge, freeAt, findFree, aiPlan, aiPlace, bestShot, targets };
})();
// ===CORE-END===

// ----- рисование -----
const BCOL = [null, [245, 200, 30], [30, 90, 200], [220, 40, 40], [120, 40, 160], [240, 120, 30], [30, 140, 70], [130, 30, 30], [20, 20, 24]];
const poolBalls = new Map();
function bilBall(b, alpha = 1) {
  let sprite = poolBalls.get(b.id);
  if (!sprite) {
    sprite = bakeSprite(96, 96, () => {
      g.scale(3, 3);
      const col = b.id ? BCOL[b.id > 8 ? b.id - 8 : b.id] : null;
      const base = !b.id || b.id > 8 ? '#f0ecd8' : css(col);
      poolArtBall(g, 14, 14, BIL.R, base, null);
      g.save();
      g.translate(14, 14);
      g.beginPath(); g.arc(0, 0, BIL.R, 0, 7); g.clip();
      if (b.id > 8) {
        g.fillStyle = css(col); g.fillRect(-10, -5, 20, 10);
        g.fillStyle = '#fff3'; g.fillRect(-10, -4.5, 20, 1);
      }
      if (b.id) {
        disc(0, .6, 4.7, [247, 241, 218]);
        text(String(b.id), 0, .6, { size: 7.7, bold: true, color: [23, 24, 21] });
      }
      g.restore();
    });
    poolBalls.set(b.id, sprite);
  }
  g.globalAlpha = alpha;
  g.drawImage(sprite, b.x - 14, b.y - 14, 32, 32);
  g.globalAlpha = 1;
}
function bilTable() {
  const { TW, TH, POCKETS } = BIL;
  const wood = g.createLinearGradient(0, -43, 0, TH + 43);
  wood.addColorStop(0, '#a4764b'); wood.addColorStop(.10, '#613c25');
  wood.addColorStop(.9, '#4f2c1a'); wood.addColorStop(1, '#25160f');
  panel(-43, -43, TW + 86, TH + 86, { fill: '#150e0b', stroke: '#120f0a', r: 36, lw: 5 });
  panel(-39, -39, TW + 78, TH + 78, { fill: wood, stroke: '#b3825158', r: 31, lw: 2 });
  g.save();
  g.beginPath(); g.roundRect(-38, -38, TW + 76, TH + 76, 31); g.clip();
  for (let i = 0; i < 36; i++) {
    g.beginPath(); g.moveTo(-44, -37 + i * 1.1); g.bezierCurveTo(206, -49 + i * 1.5, 565, -26 + i, TW + 44, -33 + i);
    g.strokeStyle = i % 3 ? '#dba36913' : '#1a0e0845'; g.lineWidth = 1; g.stroke();
  }
  for (let i = 0; i < 30; i++) {
    g.beginPath(); g.moveTo(-44, TH + 6 + i); g.bezierCurveTo(180, TH + 4 + i, 570, TH + 19 + i, TW + 44, TH + 4 + i);
    g.strokeStyle = i % 3 ? '#dba36918' : '#1a0e084f'; g.stroke();
  }
  g.restore();

  const felt = g.createRadialGradient(TW * .49, TH * .4, 26, TW * .49, TH * .4, TW * .62);
  felt.addColorStop(0, '#357a58'); felt.addColorStop(.7, '#215d44'); felt.addColorStop(1, '#183d32');
  panel(-16, -16, TW + 32, TH + 32, { fill: '#173c2c', stroke: '#24170e', r: 18, lw: 3 });
  g.fillStyle = felt; g.fillRect(0, 0, TW, TH);
  let seed = 59;
  for (let i = 0; i < 11500; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    g.fillStyle = i % 2 ? '#0b29181d' : '#dbebbc12';
    g.fillRect(seed % TW, (seed >>> 12) % TH, 1 + i % 2, 1);
  }
  function cushion(x, y, length, angle) {
    g.save();
    g.translate(x, y); g.rotate(angle);
    const rubber = g.createLinearGradient(0, -13, 0, 8);
    rubber.addColorStop(0, '#34654b'); rubber.addColorStop(.66, '#214333'); rubber.addColorStop(1, '#10312690');
    g.beginPath();
    g.moveTo(-10, -15); g.lineTo(length + 10, -15); g.lineTo(length, 0); g.lineTo(0, 0); g.closePath();
    g.fillStyle = rubber; g.fill();
    g.strokeStyle = '#102d24'; g.lineWidth = 1.5; g.stroke();
    g.fillStyle = '#102e2448'; g.fillRect(0, 1, length, 4);
    g.restore();
  }
  for (const [from, to] of BIL.LONG_RAILS) {
    cushion(from, 0, to - from, 0); cushion(to, TH, to - from, Math.PI);
  }
  const [near, far] = BIL.SHORT_RAIL;
  cushion(0, far, far - near, -Math.PI / 2);
  cushion(TW, near, far - near, Math.PI / 2);

  for (const [x, y, r] of POCKETS) {
    const leather = g.createRadialGradient(x, y + 6, 3, x, y, r + 4);
    leather.addColorStop(0, '#080d0a'); leather.addColorStop(.7, '#14110e'); leather.addColorStop(1, '#5d4231');
    g.beginPath(); g.arc(x, y, r + 3, 0, 7); g.fillStyle = leather; g.fill();
    g.strokeStyle = '#15150f'; g.lineWidth = 1.5; g.stroke();
  }
  const diamond = (x, y) => {
    g.save(); g.translate(x, y); g.rotate(Math.PI / 4);
    g.fillStyle = '#dbc6a0'; g.fillRect(-2.2, -2.2, 4.4, 4.4); g.restore();
  };
  for (let i = 1; i < 8; i++) if (i !== 4) {
    diamond(TW * i / 8, -27); diamond(TW * i / 8, TH + 27);
  }
  for (let i = 1; i < 4; i++) {
    diamond(-27, TH * i / 4); diamond(TW + 27, TH * i / 4);
  }
  disc(TW * .25, TH / 2, 2, [148, 180, 138]);
  disc(TW * .72, TH / 2, 2, [148, 180, 138]);
}
function poolCuePose(balls, cue, angle, pull, reachPull = pull) {
  const { R } = BIL, length = 310;
  const dx = -Math.cos(angle), dy = -Math.sin(angle);
  const clearance = R + 5.2;
  let slope = 0;
  for (const ball of balls) {
    if (!ball.in || ball.id === 0) continue;
    const x = ball.x - cue.x, y = ball.y - cue.y;
    const along = x * dx + y * dy, across = x * dy - y * dx;
    if (along <= 0 || along > R + 4 + reachPull + length + clearance || Math.abs(across) >= clearance) continue;
    const rise = Math.sqrt(clearance ** 2 - across ** 2);
    // Tangent to the clearance circle in the vertical plane of the cue.
    slope = Math.max(slope, rise / Math.sqrt(Math.max(1, along ** 2 - rise ** 2)));
  }
  const projection = Math.hypot(1, slope);
  const tip = (R + 4 + pull) / projection;
  return { dx, dy, slope, tip, length: length / projection };
}

function classicPoolView() {
  const { TW, TH } = BIL;
  const ox = (W - TW) / 2, oy = 322 - TH / 2;
  let revision = -1;
  return {
    point: (x, y) => [ox + x, oy + y],
    unproject: (x, y) => [x - ox, y - oy],
    draw(balls, cue, angle, pull, placing, reachPull = pull) {
      if (revision !== canvasRevision) {
        revision = canvasRevision;
        paintStageLayer(() => {
          g.translate(ox, oy);
          bilTable();
        });
      }
      g.save();
      g.translate(ox, oy);
      if (placing !== null) glow(cue.x, cue.y, 26, placing ? LIME : RED);
      for (const ball of balls) if (ball.in) bilBall(ball);
      if (angle !== null) bilCue(cue, angle, poolCuePose(balls, cue, angle, pull, reachPull));
      g.restore();
    }
  };
}
function bilCue(cue, angle, { tip, length, slope }) {
  const end = tip + length;
  g.save();
  g.translate(cue.x, cue.y);
  g.rotate(angle + Math.PI);
  const shaft = (tipShift, endShift, width) => {
    g.beginPath();
    g.moveTo(tip, tipShift - width);
    g.lineTo(end, endShift - 4.7);
    g.lineTo(end, endShift + 4.7);
    g.lineTo(tip, tipShift + width);
    g.closePath();
    g.fill();
  };
  g.fillStyle = '#06181066';
  shaft(2 + tip * slope * .12, 2 + end * slope * .12, 2.4);
  const wood = g.createLinearGradient(tip, 0, end, 0);
  wood.addColorStop(0, '#f1d9a8');
  wood.addColorStop(.7, '#c58a4a');
  wood.addColorStop(1, '#3a2312');
  g.fillStyle = wood;
  shaft(0, 0, 2);
  g.fillStyle = '#5aa8ff';
  g.fillRect(tip, -2, 6, 4);
  g.restore();
}
async function billiardsMatch(ai, createView) {
  FX.reset();
  const B = BIL, { TW, TH, R } = B, names = [ai ? 'Ты' : 'Игрок 1', ai ? 'Робот' : 'Игрок 2'], cols = [PC[0], PC[1]];
  const GN = { solid: 'Сплошные', stripe: 'Полосатые' };
  let balls = B.rack(), groups = [null, null], turn = 0, state = 'aim', isBreak = true, inHand = false, ev = null;
  const view = createView();
  const ballsById = [...balls].sort((a, b) => a.id - b.id);
  const stepTime = FRAME_MS / B.SUB;
  const rendered = balls.map(b => ({ ...b }));
  const previous = balls.map(b => ({ x: b.x, y: b.y }));
  const powerGradient = g.createLinearGradient(W / 2 - 150, 0, W / 2 + 150, 0);
  powerGradient.addColorStop(0, '#9de4ad');
  powerGradient.addColorStop(.7, '#dbeb89');
  powerGradient.addColorStop(1, '#ff9976');
  let tickAt = 0, elapsed = 0, lastDisplay = now();
  let calledPocket = null, stroke = null;
  let aimX = mouse.x, aimY = mouse.y, redrawCamera = false;
  let ang = 0, pw = 0, charging = false, charge0 = 0, needRel = false, msg = ['', 0], aiS = null, rollF = 0, potsSeen = 0, over = null;
  const cue = () => balls[0], clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const normA = a => { while (a > Math.PI) a -= 6.283; while (a < -Math.PI) a += 6.283; return a; };

  function beginTurn() {
    needRel = mouse.down || held.has('Space'); charging = false; pw = 0; calledPocket = null;
    const live = balls.filter(b => b.in && b.id), c = cue();
    ang = live.length ? Math.atan2(live.reduce((s, b) => s + b.y, 0) / live.length - c.y, live.reduce((s, b) => s + b.x, 0) / live.length - c.x) : 0;
    if (view.onTurn) view.onTurn(c, ang);
    if (turn === 1 && ai) { state = 'ai'; aiS = { phase: 'think', t: now() + 900 }; }
    else if (inHand) state = 'place';
    else if (onEight()) choosePocket();
    else state = 'aim';
  }
  const onEight = () => !isBreak && B.ownLeft(balls, groups[turn]) === 0;
  function choosePocket() {
    state = 'pocket';
    view.selectingPocket?.(true);
    charging = false;
    pw = 0;
  }
  function selectPocket(pocket) {
    calledPocket = pocket;
    view.selectingPocket?.(false);
    state = 'aim';
    needRel = true;
  }
  function startStroke(a, v, t) {
    stroke = { angle: a, speed: v, pull: pw * 70, time: t };
    ang = a;
    state = 'stroke';
  }
  function shoot(a, v) {
    const c = cue(); c.vx = Math.cos(a) * v; c.vy = Math.sin(a) * v; c.slip = 1;
    tickAt = now(); elapsed = 0;
    balls.forEach((b, i) => { previous[i].x = b.x; previous[i].y = b.y; });
    ev = B.newEv(B.ownLeft(balls, groups[turn]), isBreak, calledPocket); state = 'roll'; pw = 0; rollF = 0; potsSeen = 0;
    view.followShot?.();
    tone(260, 70, .25, 'triangle', -600);
  }
  function settle(t) {
    const r = B.judge(groups, turn, ev); groups = r.groups;
    if (r.respot8) { const e = balls.find(b => b.id === 8), p = B.findFree(balls, TW * .72, TH / 2); e.in = true; e.x = p[0]; e.y = p[1]; e.vx = e.vy = 0; }
    if (r.over) { over = { winner: r.winner, msg: r.msg }; state = 'over'; return; }
    inHand = !!r.foul; isBreak = false;
    if (r.foul) { msg = [`Фол: ${r.foul} • шар в руке`, t + 3500]; sfx('bad'); }
    else if (r.assigned) msg = [`${names[turn]}: ${GN[r.assigned]}`, t + 3000];
    else if (r.respot8) msg = ['«8» возвращена на стол', t + 2500];
    if (!r.keep) turn = 1 - turn;
    const c = cue();
    if (!c.in) {
      const [x, y] = B.findFree(balls, TW * .25, TH / 2);
      Object.assign(c, { in: true, x, y, vx: 0, vy: 0 });
    }
    beginTurn();
  }
  function draw(t) {
    backdrop();
    // шапка: два игрока
    [0, 1].forEach(i => {
      const x = i ? W / 2 + 120 : W / 2 - 420, act = turn === i && state !== 'over', grp = groups[i];
      panel(x, 16, 300, 62, { fill: act ? '#253627' : '#191f1b', stroke: act ? css(LIME, .75) : '#344039', r: 16, lw: act ? 2 : 1 });
      disc(x + 20, 34, 7, cols[i]); text(names[i], x + 36, 34, { align: 'left', bold: true, size: 19 });
      text(grp ? GN[grp] : 'стол открыт', x + 288, 34, { align: 'right', size: 15, color: MUTED });
      for (let k = 0; k < 7 && grp; k++) {
        const id = grp === 'solid' ? k + 1 : k + 9, inPlay = ballsById[id].in;
        bilBall({ id, x: x + 28 + k * 36, y: 62 }, inPlay ? 1 : .22);
      }
    });
    text('8-BALL', W / 2, 47, { size: 23, bold: true, color: LIME });
    const c = cue();
    const aiming = (state === 'aim' || state === 'stroke' || (state === 'ai' && aiS.phase !== 'think')) && c.in;
    const blend = state === 'roll' ? elapsed / stepTime : 1;
    for (let i = 0; i < balls.length; i++) {
      const ball = balls[i], prior = previous[i], visual = rendered[i];
      visual.x = prior.x + (ball.x - prior.x) * blend;
      visual.y = prior.y + (ball.y - prior.y) * blend;
      visual.in = ball.in;
    }
    const pull = state === 'stroke' ? stroke.pull + (-4 - stroke.pull) * ease((t - stroke.time) / 110) : pw * 70;
    view.draw(rendered, rendered[0], aiming ? ang : null, pull, state === 'place' ? B.freeAt(balls, c.x, c.y) : null,
      state === 'stroke' ? stroke.pull : pull);
    for (const [i, [x, y, radius]] of B.POCKETS.entries()) {
      if (state !== 'pocket' && calledPocket !== i) continue;
      const [sx, sy, k = 1] = view.point(x, y, 10);
      if (k > 5 || sx < 0 || sy < 0 || sx > W || sy > H) continue;
      disc(sx, sy, Math.max(12, radius * k), i === calledPocket ? LIME : GOLD);
      text(String(i + 1), sx, sy, { size: 15, bold: true, color: [20, 28, 10] });
    }
    if (t < msg[1]) pill(msg[0], 112, GOLD);
    // шкала силы
    const bx = W / 2 - 150, by = 566;
    panel(bx, by, 300, 14, { fill: 'rgba(255,255,255,.07)', stroke: 'rgba(255,255,255,.2)', r: 7 });
    if (pw > 0) {
      g.beginPath();
      g.roundRect(bx + 1, by + 1, 298 * pw, 12, 6);
      g.fillStyle = powerGradient;
      g.fill();
    }
    text('СИЛА', bx - 30, by + 8, { size: 13, bold: true, color: MUTED });
    if (state === 'place') hints([['Мышь', 'поставить биток'], ['Клик', 'подтвердить'], ['ESC', 'меню']]);
    else if (state === 'pocket') hints([['Клик / 1–6', 'выбрать лузу для восьмёрки'], ['ESC', 'меню']]);
    else if (state === 'aim') {
      const keys = [[view.relativeAim?.() ? 'Мышь ↔ / A D' : 'Мышь / A D', 'прицел'], ['ЛКМ / Пробел', 'держать и отпустить']];
      if (onEight()) keys.push(['P', 'сменить лузу ' + (calledPocket + 1)]);
      keys.push(['ESC', 'меню']);
      hints(keys);
    }
    else if (state === 'ai') text('Робот готовит удар…', W / 2, H - 23, { size: 17, color: MUTED });
    else hints([['ESC', 'меню']]);
  }

  turn = 0; beginTurn();
  if (!await countdown(draw, 1)) return 'menu';
  aimX = mouse.x; aimY = mouse.y; lastDisplay = now();
  let painted;
  for (;;) {
    const t = now(), { keys, clicks } = pump();
    let confirm = false, picked = null;
    const frameScale = Math.min(2, (t - lastDisplay) / FRAME_MS);
    lastDisplay = t;
    for (const e of keys) {
      if (is(e, 'Escape')) return 'menu';
      if (is(e, 'Enter', 'NumpadEnter', 'Space')) confirm = true;
      if (is(e, 'KeyV') && state !== 'pocket' && view.rotate) { view.rotate(); redrawCamera = true; }
      if (is(e, 'KeyP') && state === 'aim' && !charging && onEight()) choosePocket();
      if (state === 'pocket') {
        const pocket = /^(?:Digit|Numpad)([1-6])$/.exec(e.code);
        if (pocket) picked = Number(pocket[1]) - 1;
      }
    }
    const freshTouch = mouse.touch && clicks.length > 0;
    const moved = !freshTouch && (mouse.x !== aimX || mouse.y !== aimY);
    const moveX = mouse.x - (aimX < 0 ? W / 2 : aimX);
    if (moved || freshTouch) { aimX = mouse.x; aimY = mouse.y; }
    let aimingInput = false;
    const c = cue();
    if (state === 'aim') {
      if (!charging) {
        const previousAngle = ang;
        if (moved && !redrawCamera && mouse.x >= 0) {
          if (view.relativeAim?.()) {
            // In the following camera the cursor moves relative to the cue, independently of camera rotation.
            ang += moveX * .0045;
          } else {
            const [mx, my] = view.unproject(aimX, aimY);
            if (Math.hypot(mx - c.x, my - c.y) > 6) ang = Math.atan2(my - c.y, mx - c.x);
          }
        }
        const sp = frameScale * ((held.has('ShiftLeft') || held.has('ShiftRight')) ? .0025 : .014);
        if (held.has('KeyA') || held.has('ArrowLeft')) ang -= sp;
        if (held.has('KeyD') || held.has('ArrowRight')) ang += sp;
        aimingInput = ang !== previousAngle;
      }
      const press = (!mouse.touch && mouse.down && mouse.x >= 0) || held.has('Space');
      if (needRel) { if (!press) needRel = false; }
      else if (!charging && press) { charging = true; charge0 = t; }
      if (charging) { pw = Math.min(1, (t - charge0) / 1200); if (!press) { charging = false; if (pw > .04) startStroke(ang, B.speed(pw), t); else pw = 0; } }
    } else if (state === 'place') {
      if (moved && mouse.x >= 0) {
        const [mx, my] = view.unproject(aimX, aimY);
        c.x = clamp(mx, R, TW - R);
        c.y = clamp(my, R, TH - R);
      }
      const sp = frameScale * ((held.has('ShiftLeft') || held.has('ShiftRight')) ? 1 : 3.5);
      if (held.has('KeyA') || held.has('ArrowLeft')) c.x -= sp; if (held.has('KeyD') || held.has('ArrowRight')) c.x += sp;
      if (held.has('KeyW') || held.has('ArrowUp')) c.y -= sp; if (held.has('KeyS') || held.has('ArrowDown')) c.y += sp;
      c.x = clamp(c.x, R, TW - R); c.y = clamp(c.y, R, TH - R);
      if ((clicks.length || confirm) && B.freeAt(balls, c.x, c.y)) {
        inHand = false;
        needRel = true;
        if (onEight()) choosePocket();
        else state = 'aim';
        sfx('beep');
      }
    } else if (state === 'pocket') {
      if (picked === null && clicks.length) {
        const click = clicks.at(-1);
        const index = B.POCKETS.findIndex(([x, y, radius]) => {
          const [sx, sy, k = 1] = view.point(x, y, 10);
          return Math.hypot(click.x - sx, click.y - sy) <= Math.max(18, (radius + 7) * k);
        });
        if (index >= 0) picked = index;
      }
      if (picked !== null) selectPocket(picked);
    } else if (state === 'ai') {
      if (aiS.phase === 'think' && t > aiS.t) {
        if (inHand) { const p = B.aiPlace(balls, groups, turn); c.x = p.x; c.y = p.y; inHand = false; }
        aiS.plan = B.aiPlan(balls, groups, turn, isBreak);
        if (onEight()) calledPocket = aiS.plan.pocket;
        aiS.phase = 'aim'; aiS.t = t; aiS.a0 = ang; aiS.d = normA(aiS.plan.ang - ang);
      } else if (aiS.phase === 'aim') {
        const k = Math.min(1, (t - aiS.t) / 700); ang = aiS.a0 + aiS.d * ease(k); if (k >= 1) { aiS.phase = 'pull'; aiS.t = t; }
      } else if (aiS.phase === 'pull') {
        const k = Math.min(1, (t - aiS.t) / 500); pw = B.pwOf(aiS.plan.v) * k; if (k >= 1) startStroke(aiS.plan.ang, aiS.plan.v, t);
      }
    } else if (state === 'stroke') {
      if (t - stroke.time >= 115) shoot(stroke.angle, stroke.speed);
    } else if (state === 'roll') {
      const gap = t - tickAt;
      if (gap < 150) elapsed += Math.min(50, gap);
      tickAt = t;
      while (elapsed >= stepTime && B.moving(balls)) {
        for (let i = 0; i < balls.length; i++) {
          previous[i].x = balls[i].x;
          previous[i].y = balls[i].y;
        }
        B.step(balls, 1 / B.SUB, ev);
        elapsed -= stepTime;
        rollF++;
      }
      if (ev.maxHit > .4) { tone(300 + ev.maxHit * 25, 45, Math.min(.3, ev.maxHit / 30), 'sine'); } if (ev.maxRail > .5) tone(130, 40, Math.min(.25, ev.maxRail / 40), 'square');
      ev.maxHit = 0; ev.maxRail = 0;
      for (; potsSeen < ev.pots.length; potsSeen++) { const [px, py, id] = ev.pots[potsSeen]; const [x, y] = view.point(px, py); burst(x, y, id ? BCOL[id > 8 ? id - 8 : id] : WHITE, 14, 3, 30, 3); sfx('coin'); }
      if (!B.moving(balls) || rollF > 2400 * B.SUB) { for (const b of balls) b.vx = b.vy = 0; settle(t); }
    }
    if (state === 'over') {
      await finishAnim(draw, 40);
      const w = over.winner, human = !ai || w === 0;
      if (ai && human && activeGameId) recordWin(activeGameId);
      return endScreen(!ai ? 'Победа!' : (human ? 'Победа!' : 'Поражение'), [!ai ? names[w] + ' выиграл' : (human ? 'Ты выиграл!' : 'Выиграл робот'), over.msg], human ? cols[w] : RED);
    }
    const cameraMoving = view.update?.(c, ang, state, frameScale, aimingInput);
    const stamp = [canvasRevision, state, turn, ang, pw, c.x, c.y, calledPocket, t < msg[1] ? msg[0] : ''].join('|');
    const animate = state === 'roll' || state === 'stroke' || FX.p.length > 0 || cameraMoving;
    if (animate || redrawCamera || painted !== stamp) {
      draw(t);
      updateFx(frameScale);
      drawFx();
    }
    redrawCamera = false;
    painted = animate ? undefined : stamp;
    await displayFrame();
  }
}
async function playPool(title, createView, camera = false) {
  const ai = await chooseOpponent(title, 'Американский пул. Забей шары своей группы, а затем чёрную восьмёрку.', camera ? 'pool-3d' : 'pool');
  if (ai === null) return false;
  const control = document.querySelector('#pool-camera');
  if (camera) control.hidden = false;
  try {
    while (await billiardsMatch(ai, createView) === 'again') { /* Партия с тем же соперником. */ }
    return true;
  } finally {
    if (camera) control.hidden = true;
  }
}
async function billiards() {
  return playPool('Бильярд', classicPoolView);
}
