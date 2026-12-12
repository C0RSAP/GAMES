'use strict';
async function flappyMatch() {
  FX.reset();
  const birdX = 215, pipeWidth = 70;
  let y = H / 2, previousY = y, velocity = 0, score = 0, ticks = 0, lost = false, jumping = false;
  const pipes = [];
  const bestBefore = getGameStats('flappy')?.best || 0;

  function update() {
    if (lost) return;
    if (jumping) {
      jumping = false;
      velocity = -9.5;
      sfx('beep');
      burst(birdX, y + 15, WHITE, 5, 2, 15, 2);
    }
    previousY = y;
    velocity += .55;
    y += velocity;
    if (ticks++ % 100 === 0) {
      const gap = 200 - Math.min(100, score * 3);
      pipes.push({ x: W, previousX: W, y: rnd(50, H - gap - 50), gap, passed: false });
    }
    lost = y > H || y < -30;
    for (let i = pipes.length - 1; i >= 0; i--) {
      const pipe = pipes[i];
      pipe.previousX = pipe.x;
      pipe.x -= 4.5;
      if (birdX - 15 < pipe.x + pipeWidth && birdX + 15 > pipe.x && (y < pipe.y || y + 30 > pipe.y + pipe.gap)) lost = true;
      if (!lost && !pipe.passed && pipe.x + pipeWidth < birdX - 15) {
        pipe.passed = true;
        score++;
        sfx('coin');
      }
      if (pipe.x < -100) pipes.splice(i, 1);
    }
    if (lost) {
      FX.shake = 12;
      burst(birdX, y + 15, GOLD, 30, 5, 40, 5);
      sfx('boom');
    }
  }

  function draw(blend = 1) {
    backdrop();
    for (const pipe of pipes) {
      const x = interpolate(pipe.previousX, pipe.x, blend), lower = pipe.y + pipe.gap;
      panel(x, 0, pipeWidth, pipe.y, { fill: '#347350', r: 4, stroke: '#244531' });
      panel(x - 5, pipe.y - 20, pipeWidth + 10, 20, { fill: '#70a671', r: 4 });
      panel(x, lower, pipeWidth, H - lower, { fill: '#347350', r: 4, stroke: '#244531' });
      panel(x - 5, lower, pipeWidth + 10, 20, { fill: '#70a671', r: 4 });
    }
    if (!lost) {
      g.save();
      g.translate(birdX, interpolate(previousY, y, blend) + 15);
      g.rotate(Math.max(-Math.PI / 4, Math.min(Math.PI / 4, velocity * .08)));
      panel(-15, -15, 30, 30, { fill: css(LIME), r: 6, stroke: css(WHITE, .8) });
      g.fillStyle = '#171d10'; g.fillRect(2, -5, 6, 6);
      g.restore();
    }
    text(String(score), W / 2, 80, { size: 64, bold: true, shadow: true });
    if (bestBefore > 0) text(`Рекорд: ${Math.max(bestBefore, score)}`, W - 24, 30, { size: 15, color: MUTED, align: 'right' });
  }
  if (!await countdown(() => draw())) return 'menu';
  const step = simulationClock();
  let prevFrame = now();
  for (;;) {
    const t = now(), { keys, clicks } = pump();
    if (keys.some(e => is(e, 'Escape'))) return 'menu';
    if (clicks.length || keys.some(e => is(e, 'Space', 'ArrowUp', 'KeyW', 'Enter', 'NumpadEnter'))) jumping = true;
    draw(step(t, update));
    drawFx();
    if (lost) {
      await finishAnim(() => draw(), 30);
      const record = recordBestScore('flappy', score);
      return endScreen('Упал!', [`Счёт: ${score}`], GOLD, { record });
    }
    await presentLive((t - prevFrame) / FRAME_MS);
    prevFrame = t;
  }
}
async function flappy() {
  while (await flappyMatch() === 'again') { /* Следующая попытка. */ }
}
