'use strict';

function drawFeatureArt(canvas, teal = false) {
  const ctx = canvas.getContext('2d');
  const felt = ctx.createLinearGradient(0, 0, 740, 330);
  felt.addColorStop(0, teal ? '#1b3630' : '#243e2a');
  felt.addColorStop(.58, teal ? '#227774' : '#367849');
  felt.addColorStop(1, teal ? '#153a37' : '#1b4733');
  ctx.fillStyle = felt;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  let seed = 41;
  for (let i = 0; i < 5400; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    ctx.fillStyle = i % 2 ? '#f2ffdc12' : '#0a211d25';
    ctx.fillRect(seed % 780, (seed >>> 12) % 360, 1 + i % 2, 1);
  }
  ctx.save();
  ctx.translate(575, 175);
  ctx.rotate(-.29);
  ctx.strokeStyle = '#0e3125';
  ctx.lineWidth = 26;
  ctx.strokeRect(-520, -222, 960, 440);
  ctx.strokeStyle = '#98c56d55';
  ctx.lineWidth = 2;
  ctx.strokeRect(-505, -207, 930, 410);
  ctx.fillStyle = '#10251e';
  ctx.beginPath();
  ctx.arc(0, 204, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(372, 316);
  ctx.rotate(-.68);
  const wood = ctx.createLinearGradient(0, -6, 0, 8);
  wood.addColorStop(0, '#f2d5a1');
  wood.addColorStop(.48, '#c28a4f');
  wood.addColorStop(1, '#673d22');
  ctx.fillStyle = '#09281d80';
  ctx.fillRect(-360, 4, 435, 14);
  ctx.fillStyle = wood;
  ctx.beginPath();
  ctx.moveTo(-360, -9); ctx.lineTo(82, -4); ctx.lineTo(82, 4); ctx.lineTo(-360, 10); ctx.fill();
  ctx.fillStyle = '#e9e9c9'; ctx.fillRect(72, -4, 11, 8);
  ctx.fillStyle = '#395c62'; ctx.fillRect(83, -4, 5, 8);
  ctx.restore();

  poolArtBall(ctx, 527, 241, 53, '#e3b948', '1');
  poolArtBall(ctx, 640, 176, 76, '#282b29', '8');
  poolArtBall(ctx, 713, 65, 36, '#b14d3c', '3');
  poolArtBall(ctx, 464, 115, 24, '#edead6');
}

function poolArtBall(ctx, x, y, radius, color, number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#10271b80';
  ctx.beginPath();
  ctx.ellipse(radius * .22, radius * .57, radius * 1.08, radius * .67, .33, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, radius, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill();
  if (number) {
    ctx.beginPath(); ctx.ellipse(0, radius * .04, radius * .46, radius * .49, -.21, 0, Math.PI * 2);
    ctx.fillStyle = '#f6f1dc'; ctx.fill();
    ctx.rotate(-.21);
    ctx.fillStyle = '#171a15'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `900 ${radius * .67}px system-ui`;
    ctx.fillText(number, 0, radius * .06);
    ctx.rotate(.21);
  }
  const gloss = ctx.createRadialGradient(-radius * .36, -radius * .43, 0, 0, 0, radius);
  gloss.addColorStop(0, '#ffffecad');
  gloss.addColorStop(.42, '#ffffff00');
  gloss.addColorStop(1, '#0000009e');
  ctx.fillStyle = gloss; ctx.beginPath(); ctx.arc(0, 0, radius, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawGameArt(canvas, id, color, height = 110) {
  const ctx = canvas.getContext('2d');
  const bg = ctx.createLinearGradient(0, height, 260, 0);
  bg.addColorStop(0, '#141d19');
  bg.addColorStop(1, color + '53');
  ctx.fillStyle = '#15221b'; ctx.fillRect(0, 0, 270, height);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 270, height);
  ctx.strokeStyle = color + '20';
  for (let x = 5; x < 280; x += 16) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
  }
  for (let y = 7; y < height + 2; y += 16) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(270, y); ctx.stroke();
  }
  ctx.translate(135, height / 2);
  const rect = (x, y, w, h, fill = color) => { ctx.fillStyle = fill; ctx.fillRect(x, y, w, h); };
  const circle = (x, y, r, fill = color) => {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill();
  };
  const path = (points, width = 3, stroke = color) => {
    ctx.beginPath();
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.lineJoin = 'round'; ctx.stroke();
  };
  const letter = (value, x, y, size, fill = color) => {
    ctx.font = `800 ${size}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = fill; ctx.fillText(value, x, y);
  };
  switch (id) {
    case 'billiards-3d':
      path([[-92, 27], [-62, -30], [62, -30], [92, 27], [87, 38], [-87, 38], [-92, 27]], 4);
      path([[-92, 27], [92, 27]], 2, color + '88');
      poolArtBall(ctx, 22, -9, 15, '#292e27', '8');
      poolArtBall(ctx, -32, 3, 10, '#e5e9d5');
      break;
    case 'billiards':
      poolArtBall(ctx, -43, 7, 26, '#d4a84e', '1');
      poolArtBall(ctx, 7, -3, 35, '#252d25', '8');
      poolArtBall(ctx, 55, 9, 20, '#e5e9d5');
      break;
    case 'battleship':
      path([[-72, 10], [-52, 23], [52, 23], [76, 2], [-76, 2], [-72, 10]], 4);
      rect(-26, -14, 53, 16); rect(-10, -26, 21, 14); rect(1, -35, 3, 13);
      path([[-91, 33], [-62, 33], [-49, 38], [-24, 38], [-12, 33], [27, 33], [39, 38], [65, 38], [82, 33]], 2, color + '88');
      break;
    case 'pong':
      rect(-77, -26, 9, 50); rect(68, -9, 9, 49);
      for (let y = -40; y < 48; y += 12) rect(-1, y, 2, 6, color + '50');
      path([[-36, 20], [-7, 1], [29, -16]], 3, color + '80'); circle(31, -18, 8);
      break;
    case 'sumo':
      circle(0, 0, 43, color + '45'); circle(0, 0, 37, '#41263b');
      circle(-15, 2, 15); circle(16, 1, 13, '#94deff');
      path([[-54, -12], [-36, -8]], 3); path([[48, 6], [65, 11]], 3);
      break;
    case 'duel':
      path([[-21, -32], [-31, -31], [-31, 31], [-21, 32]], 3);
      path([[21, -32], [31, -31], [31, 31], [21, 32]], 3);
      path([[4, -35], [-14, 4], [3, 4], [-4, 35], [17, -7], [0, -7]], 4);
      break;
    case 'hangman':
    case 'wordle':
      (id === 'wordle' ? 'СЛОВО' : 'СЛ_ВО').split('').forEach((value, i) => {
        const x = (i - 2) * 35;
        rect(x - 15, -16, 30, 32, i % 2 ? color : color + '55');
        letter(value, x, 1, 18, i % 2 ? '#18251e' : '#fff');
      });
      break;
    case 'race':
      path([[-91, 48], [-26, -24], [26, -24], [91, 48]], 4);
      path([[0, -20], [0, 8]], 2, color + '85'); path([[0, 23], [0, 45]], 3, color + '85');
      rect(-20, 1, 40, 23); rect(-10, -7, 20, 13); rect(-16, 14, 7, 4, '#fff'); rect(9, 14, 7, 4, '#fff');
      break;
    case 'flappy':
      rect(-67, -55, 20, 39, color + '72'); rect(-67, 25, 20, 31, color + '72');
      rect(53, -55, 20, 62, color + '72'); rect(53, 42, 20, 20, color + '72');
      ctx.rotate(-.2); rect(-15, -20, 32, 32); rect(5, -14, 6, 7, '#211d13');
      break;
    case 'pacman':
      ctx.beginPath(); ctx.moveTo(-25, 1); ctx.arc(-25, 1, 28, .55, Math.PI * 2 - .55);
      ctx.fillStyle = color; ctx.fill();
      circle(19, 1, 4); circle(37, 1, 4); circle(55, 1, 4);
      break;
    case 'mines':
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4;
        path([[Math.cos(a) * 16, Math.sin(a) * 16], [Math.cos(a) * 35, Math.sin(a) * 35]], 5);
      }
      circle(0, 0, 26); circle(-8, -9, 6, '#fff1db');
      break;
    case 'slots':
      for (let i = -1; i <= 1; i++) {
        rect(i * 42 - 19, -22, 38, 44, color + '55');
        letter(i === 0 ? '✦' : '7', i * 42, 0, 28);
      }
      break;
    case 'tictactoe':
      path([[-15, -39], [-15, 39]], 2, color + '75'); path([[15, -39], [15, 39]], 2, color + '75');
      path([[-44, -13], [44, -13]], 2, color + '75'); path([[-44, 13], [44, 13]], 2, color + '75');
      letter('×', -30, -26, 27); letter('○', 0, 0, 23, '#93dccc'); letter('×', 30, 26, 27);
      break;
    case 'chess':
      for (let r = -1; r <= 1; r++) for (let c = -1; c <= 1; c++) {
        rect(c * 24 - 12, r * 24 - 12, 24, 24, (r + c) % 2 ? color + '25' : color + '55');
      }
      letter('♞', -14, 2, 34, '#f5f8ee');
      letter('♔', 18, -2, 34, color);
      break;
    case 'checkers':
      for (let r = -1; r <= 1; r++) for (let c = -1; c <= 1; c++) {
        rect(c * 24 - 12, r * 24 - 12, 24, 24, (r + c) % 2 ? color + '22' : color + '48');
      }
      circle(-18, 10, 14, '#f0edd8'); circle(-18, 10, 9, '#c7c1a5');
      circle(18, -10, 14, color); circle(18, -10, 9, '#19241d');
      break;
    case 'airhockey':
      path([[-68, -28], [68, -28], [68, 28], [-68, 28], [-68, -28]], 3, color + '70');
      path([[0, -28], [0, 28]], 2, color + '45');
      circle(-38, 6, 13, '#34e89e'); circle(38, -6, 13, '#58a6ff');
      circle(0, 0, 8, '#d3fa74');
      break;
  }
}
