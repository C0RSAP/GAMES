'use strict';

async function raceMatch() {
  FX.reset();
  const car = { x: W / 2 - 23, y: H - 120, w: 46, h: 80, vx: 0 };
  const traffic = [];
  const colors = [[248, 105, 154], [101, 218, 223], [240, 218, 121], [253, 155, 95]];
  const bestBefore = getGameStats('race')?.best || 0;
  let previousX = car.x, score = 0, speed = 1, road = 0, previousRoad = 0, crashed = false, spawnCooldown = 0;

  function paintCar(width, height, color, player) {
    panel(0, 0, width, height, { fill: player ? '#2d432a' : css(dark(color, .23)), r: 12, stroke: css(color, .85), lw: 2 });
    panel(7, 16, width - 14, 21, { fill: '#0d1916', r: 5, stroke: null });
    panel(7, height - 23, width - 14, 13, { fill: '#0d1916', r: 5, stroke: null });
    g.fillStyle = player ? '#fbffe6' : '#ff766d';
    g.fillRect(6, 4, 9, 4);
    g.fillRect(width - 15, 4, 9, 4);
  }
  function carSprite(width, height, color, player = false) {
    return bakeSprite(2 * (width + 4), 2 * (height + 4), () => {
      g.scale(2, 2);
      g.translate(2, 2);
      paintCar(width, height, color, player);
    });
  }
  const mainCar = carSprite(car.w, car.h, LIME, true);
  const variants = colors.map((color, i) => {
    const w = 42 + i * 5, h = 72 + i * 6;
    return { color, w, h, sprite: carSprite(w, h, color) };
  });
  const spacing = 60;
  const verticalLines = new Path2D();
  for (let x = W / 2 % spacing; x <= W; x += spacing) {
    verticalLines.moveTo(x, 0);
    verticalLines.lineTo(x, H);
  }

  const laneCount = Math.max(5, Math.floor((W - 40) / 92));
  const laneWidth = (W - 40) / laneCount;

  function canSpawnInLane(lane, type) {
    const x = 20 + lane * laneWidth + (laneWidth - type.w) / 2;
    const minY = 120;
    for (const other of traffic) {
      if (other.y < minY && Math.abs(other.x - x) < Math.max(type.w, other.type.w) + 12) return false;
    }
    const nearTop = traffic.filter(other => other.y < 140).length;
    return nearTop < laneCount - 2;
  }

  function update() {
    if (crashed) return;
    previousX = car.x; previousRoad = road;
    const touchLeft = mouse.down && mouse.x >= 0 && mouse.x < W / 2;
    const touchRight = mouse.down && mouse.x >= W / 2;
    if (held.has('ArrowLeft') || held.has('KeyA') || touchLeft) car.vx -= 1.8;
    if (held.has('ArrowRight') || held.has('KeyD') || touchRight) car.vx += 1.8;
    car.vx *= .82;
    car.x = Math.max(20, Math.min(W - car.w - 20, car.x + car.vx));
    speed = 1 + score * .01;
    road += 10 * speed;
    if (spawnCooldown > 0) spawnCooldown--;
    if (spawnCooldown <= 0 && Math.random() < Math.min(.075, .025 + score * .0008)) {
      const type = pick(variants);
      const lane = Math.floor(Math.random() * laneCount);
      if (canSpawnInLane(lane, type)) {
        const x = 20 + lane * laneWidth + (laneWidth - type.w) / 2;
        traffic.push({ type, lane, x, y: -150, prevY: -150, speed: rnd(4.5, 8.2) * speed });
        spawnCooldown = Math.max(8, Math.round(18 / speed));
      }
    }

    for (let i = traffic.length - 1; i >= 0; i--) {
      const other = traffic[i], { w, h } = other.type;
      other.prevY = other.y;
      other.y += other.speed;
      const margin = 6;
      if (car.x + margin < other.x + w - margin && car.x + car.w - margin > other.x + margin &&
          car.y + margin < other.y + h - margin && car.y + car.h - margin > other.y + margin) {
        crashed = true;
        sfx('boom');
        FX.shake = 20;
        burst(car.x + car.w / 2, car.y + car.h / 2, LIME, 60, 8, 60, 6);
        break;
      }
      if (other.y > H + 50) {
        traffic.splice(i, 1);
        score++;
        sfx('coin');
      }
    }
    if (!crashed) burst(car.x + car.w / 2, car.y + car.h, LIME, 2, 2, 12, 4);
  }

  function draw(blend = 1) {
    backdrop();
    g.strokeStyle = '#64947344';
    g.lineWidth = 2;
    g.stroke(verticalLines);
    g.beginPath();
    for (let y = interpolate(previousRoad, road, blend) % spacing; y <= H; y += spacing) {
      g.moveTo(0, y);
      g.lineTo(W, y);
    }
    g.stroke();
    text(`Счёт: ${score}`, W / 2, 50, { size: 38, bold: true, shadow: true });
    if (bestBefore > 0) text(`Рекорд: ${Math.max(bestBefore, score)}`, W - 24, 30, { size: 15, color: MUTED, align: 'right' });

    for (const other of traffic) {
      const { w, h, sprite } = other.type;
      g.drawImage(sprite, other.x - 2, interpolate(other.prevY, other.y, blend) - 2, w + 4, h + 4);
    }
    const x = interpolate(previousX, car.x, blend);
    g.save();
    g.translate(x + car.w / 2, car.y + car.h / 2);
    g.rotate(car.vx * .04);
    g.drawImage(mainCar, -car.w / 2 - 2, -car.h / 2 - 2, car.w + 4, car.h + 4);
    g.restore();
  }

  if (!await countdown(() => draw())) return 'menu';
  const step = simulationClock();
  let prevFrame = now();
  for (;;) {
    const t = now();
    if (pump().keys.some(e => is(e, 'Escape'))) return 'menu';
    draw(step(t, update));
    drawFx();
    if (crashed) {
      await finishAnim(() => draw(), 40);
      const record = recordBestScore('race', score);
      return endScreen('Авария!', [`Счёт: ${score}`], LIME, { record });
    }
    await presentLive((t - prevFrame) / FRAME_MS);
    prevFrame = t;
  }
}
async function race() {
  while (await raceMatch() === 'again') { /* Следующая попытка. */ }
}
