'use strict';

function perspectivePoolView() {
  const { TW, TH, R, POCKETS, LONG_RAILS, SHORT_RAIL } = BIL;
  const staticCameras = [
    { yaw: .30, pitch: .59, height: 282, focal: 990, distance: 1140 },
    { yaw: 0, pitch: .34, height: 295, focal: 905, distance: 1070 }
  ];
  const ballHeight = R + 2;
  const feltGrain = [[], []];
  let seed = 41;
  for (let i = 0; i < 6500; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    feltGrain[i % 2].push([seed % TW, (seed >>> 12) % TH]);
  }
  // cameraIndex: 0 = За киём (динамическая, как в Steam 3D), 1 = Сбоку 3D, 2 = Сверху 3D
  let cameraIndex = 0, selectedCamera = 0, paintedCanvas = -1;

  // Состояние динамической камеры «За киём»
  const cam = {
    x: TW * .25, y: TH / 2, yaw: 0, pitch: .40, dist: 450, focal: 740,
    gx: TW * .25, gy: TH / 2, gyaw: 0, gpitch: .40, gdist: 450
  };
  const normA = a => { while (a > Math.PI) a -= 6.283185; while (a < -Math.PI) a += 6.283185; return a; };

  let yawSin, yawCos, pitchSin, pitchCos, centerY, centerX, focal, distance;
  let fx, fy, rx, ry, targetX, targetY;

  function syncCameraVars() {
    centerX = W / 2;
    if (cameraIndex === 0) {
      fx = Math.cos(cam.yaw); fy = Math.sin(cam.yaw);
      rx = -fy; ry = fx;
      pitchSin = Math.sin(cam.pitch); pitchCos = Math.cos(cam.pitch);
      centerY = H * .56;
      focal = cam.focal;
      distance = cam.dist;
      targetX = cam.x;
      targetY = cam.y;
    } else {
      const sc = staticCameras[cameraIndex - 1];
      yawSin = Math.sin(sc.yaw); yawCos = Math.cos(sc.yaw);
      pitchSin = Math.sin(sc.pitch); pitchCos = Math.cos(sc.pitch);
      centerY = sc.height;
      focal = sc.focal;
      distance = sc.distance;
    }
  }
  syncCameraVars();

  function toCam(x, y, z = 2) {
    if (cameraIndex === 0) {
      const dx = x - targetX, dy = y - targetY;
      const lateral = dx * rx + dy * ry;
      const forward = dx * fx + dy * fy;
      const dz = z - ballHeight;
      const camY = forward * pitchSin + dz * pitchCos;
      const camZ = distance + forward * pitchCos - dz * pitchSin;
      return [lateral, camY, camZ];
    }
    const dx = x - TW / 2, dy = y - TH / 2;
    const lateral = dx * yawCos - dy * yawSin;
    const longitudinal = dx * yawSin + dy * yawCos;
    const camZ = distance - longitudinal * pitchSin - z * pitchCos;
    const camY = -(longitudinal * pitchCos - z * pitchSin);
    return [lateral, camY, camZ];
  }

  function projectCam([cx, cy, cz]) {
    const z = Math.max(24, cz);
    const scale = focal / z;
    return [centerX + cx * scale, centerY - cy * scale, scale, cz];
  }

  function project(x, y, z = 2) {
    return projectCam(toCam(x, y, z));
  }

  function unproject(sx, sy) {
    if (cameraIndex === 0) {
      const ux = (sx - centerX) / focal;
      const uy = (centerY - sy) / focal;
      const denom = Math.max(.08, pitchSin - uy * pitchCos);
      const forward = (uy * distance) / denom;
      const camZ = Math.max(24, distance + forward * pitchCos);
      const lateral = ux * camZ;
      return [
        targetX + lateral * rx + forward * fx,
        targetY + lateral * ry + forward * fy
      ];
    }
    const rayY = (sy - centerY) / focal;
    const longitudinal = (rayY * (distance - ballHeight * pitchCos) + ballHeight * pitchSin) /
      (pitchCos + rayY * pitchSin);
    const depth = distance - longitudinal * pitchSin - ballHeight * pitchCos;
    const lateral = (sx - centerX) * depth / focal;
    return [
      TW / 2 + lateral * yawCos + longitudinal * yawSin,
      TH / 2 - lateral * yawSin + longitudinal * yawCos
    ];
  }

  function face(points, fill, edge) {
    const nearZ = 28;
    const camPts = points.map(p => toCam(p[0], p[1], p[2] ?? 2));
    const clipped = [];
    for (let i = 0; i < camPts.length; i++) {
      const a = camPts[i], b = camPts[(i + 1) % camPts.length];
      const aIn = a[2] >= nearZ, bIn = b[2] >= nearZ;
      if (aIn) clipped.push(a);
      if (aIn !== bIn) {
        const t = (nearZ - a[2]) / (b[2] - a[2]);
        clipped.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, nearZ]);
      }
    }
    if (clipped.length < 3) return;
    g.beginPath();
    for (let i = 0; i < clipped.length; i++) {
      const [sx, sy] = projectCam(clipped[i]);
      if (i) g.lineTo(sx, sy);
      else g.moveTo(sx, sy);
    }
    g.closePath();
    g.fillStyle = fill;
    g.fill();
    if (edge) {
      g.strokeStyle = edge;
      g.lineWidth = .75;
      g.stroke();
    }
  }

  const rectangle = (x1, y1, x2, y2, z) => [[x1, y1, z], [x2, y1, z], [x2, y2, z], [x1, y2, z]];
  function outline(inset, z, chamfer = 15) {
    const x = TW - inset, y = TH - inset;
    return [[inset + chamfer, inset, z], [x - chamfer, inset, z], [x, inset + chamfer, z],
      [x, y - chamfer, z], [x - chamfer, y, z], [inset + chamfer, y, z],
      [inset, y - chamfer, z], [inset, inset + chamfer, z]];
  }
  function body(lower, upper, top, front, side) {
    for (let i = 0; i < lower.length; i++) {
      const j = (i + 1) % lower.length;
      const a = toCam(...lower[i]), b = toCam(...lower[j]), c = toCam(...upper[i]);
      const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (cameraIndex === 0 ? cross < 0 : [6, 5, 2, 4, 3].includes(i)) {
        face([lower[i], lower[j], upper[j], upper[i]], i % 2 === 0 ? front : side);
      }
    }
    face(upper, top);
  }
  function box(x1, y1, x2, y2, bottom, top, front, side) {
    const base = rectangle(x1, y1, x2, y2, bottom);
    const lid = rectangle(x1, y1, x2, y2, top);
    face([base[0], base[1], lid[1], lid[0]], side);
    face([base[1], base[2], lid[2], lid[1]], side);
    face([base[2], base[3], lid[3], lid[2]], front);
    face([base[3], base[0], lid[0], lid[3]], front);
    face(lid, side);
  }
  function circle(x, y, radius, z, fill, outlineColor) {
    const ring = Array.from({ length: 24 }, (_, i) => {
      const angle = i * Math.PI / 12;
      return [x + radius * Math.cos(angle), y + radius * Math.sin(angle), z];
    });
    face(ring, fill, outlineColor);
  }

  function paintTable() {
    syncCameraVars();
    if (cameraIndex !== 0) {
      const shadow = g.createRadialGradient(0, 0, 72, 0, 0, 435);
      shadow.addColorStop(0, '#020705db');
      shadow.addColorStop(1, '#02070500');
      g.save();
      g.translate(centerX + 10, cameraIndex === 2 ? 475 : 490);
      g.scale(1, .2);
      g.fillStyle = shadow;
      g.fillRect(-435, -435, 870, 870);
      g.restore();
    }

    const cabinet = g.createLinearGradient(0, 260, 0, 560);
    cabinet.addColorStop(0, '#515650');
    cabinet.addColorStop(.64, '#262d28');
    cabinet.addColorStop(1, '#111813');
    if (cameraIndex !== 0) {
      for (const x of [38, TW - 93]) {
        box(x + 7, TH - 66, x + 47, TH - 16, -100, -78, '#88704c', '#413b2b');
        box(x, TH - 71, x + 54, TH - 12, -84, -26, cabinet, '#161b18');
      }
    }
    body(outline(-22, -53), outline(-37, -13), '#2d3430', cabinet, '#1a231e');
    body(outline(-36, -14), outline(-38, -7), '#8f7955', '#806748', '#524735');
    body(outline(-38, -7), outline(-40, 10), '#3e4740', cabinet, '#27332d');

    const [f1x, f1y] = project(0, 0, 2);
    const [f2x, f2y] = project(TW, TH, 2);
    const felt = g.createLinearGradient(f1x, f1y, f2x, f2y);
    felt.addColorStop(0, '#124f50');
    felt.addColorStop(.46, '#237a76');
    felt.addColorStop(.72, '#1b6a65');
    felt.addColorStop(1, '#0f4e4b');
    face(outline(-16, 2, 17), felt, '#092d2b');

    const spotsPerColor = cameraIndex === 0 ? 700 : 3250;
    for (const [i, color] of ['#ddf7e821', '#061c241d'].entries()) {
      const spots = feltGrain[i];
      g.beginPath();
      for (let j = 0; j < spotsPerColor; j++) {
        const [px, py] = spots[j];
        const [x, y, scale, depth] = project(px, py);
        if (depth < 32 || x >= W || y >= H || x + 1.7 * scale < 0 || y + .62 * scale < 0) continue;
        g.rect(x, y, 1.7 * scale, .62 * scale);
      }
      g.fillStyle = color;
      g.fill();
    }

    const rail = g.createLinearGradient(centerX - 320, 130, centerX + 400, 440);
    rail.addColorStop(0, '#555b4e');
    rail.addColorStop(.53, '#38433a');
    rail.addColorStop(1, '#4e594d');
    function longRail(from, to, y, sign) {
      const outer = y + 34 * sign, middle = y + 15 * sign;
      face([[from - 9, outer, 14], [to + 9, outer, 14], [to, middle, 14], [from, middle, 14]], rail, '#717663');
      face([[from, middle, 14], [to, middle, 14], [to - 2, y, 7], [from + 2, y, 7]], sign > 0 ? '#145453' : '#317f78', '#174643');
      face([[from + 2, y, 7], [to - 2, y, 7], [to - 2, y - 2 * sign, 2.2],
        [from + 2, y - 2 * sign, 2.2]], '#103b38');
    }
    for (const [from, to] of LONG_RAILS) {
      longRail(from, to, 0, -1);
      longRail(from, to, TH, 1);
    }
    const [start, end] = SHORT_RAIL;
    for (const x of [0, TW]) {
      const sign = x === 0 ? -1 : 1, outer = x + 34 * sign, middle = x + 15 * sign;
      face([[outer, start - 6, 14], [outer, end + 6, 14], [middle, end, 14], [middle, start, 14]], rail, '#717663');
      face([[middle, start, 14], [middle, end, 14], [x, end - 2, 7], [x, start + 2, 7]], '#20645e', '#174643');
    }
    for (const [x, y, radius] of POCKETS) {
      circle(x, y, radius + 3, 10, '#211e17', '#7f795f');
      circle(x, y, radius + .5, 10.1, '#77664d');
      circle(x, y, radius - 1, 10.2, '#0b1413');
      circle(x, y + 1, radius - 4.5, 8, '#030907');
    }
    function diamond(x, y) {
      const d = 3.2;
      face([[x - d, y, 14.2], [x, y - d, 14.2], [x + d, y, 14.2], [x, y + d, 14.2]], '#d9c99d');
    }
    for (let i = 1; i < 8; i++) if (i !== 4) {
      diamond(TW * i / 8, -24);
      diamond(TW * i / 8, TH + 24);
    }
    for (let i = 1; i < 4; i++) {
      diamond(-24, TH * i / 4);
      diamond(TW + 24, TH * i / 4);
    }
    circle(TW * .25, TH / 2, 1.8, 2.2, '#bad9c5');
    circle(TW * .72, TH / 2, 1.8, 2.2, '#bad9c5');
  }

  function onTurn(cue, angle) {
    cam.gx = cue.x;
    cam.gy = cue.y;
    cam.gyaw = normA(angle);
    cam.gpitch = .40;
    cam.gdist = 450;
  }

  function update(cue, angle, state, frameScale, aimingInput) {
    if (cameraIndex !== 0) return false;
    if (state === 'place') {
      cam.gx = TW / 2; cam.gy = TH / 2;
      cam.gpitch = .72; cam.gdist = 760;
    } else if (state === 'roll') {
      cam.gx = cue.x * .4 + TW * .3; cam.gy = cue.y * .4 + TH * .3;
      cam.gpitch = .54; cam.gdist = 600;
    } else {
      cam.gx = cue.x; cam.gy = cue.y;
      cam.gpitch = .40; cam.gdist = 450;
      cam.gyaw = normA(angle);
    }
    const blend = Math.min(1, .14 * (frameScale || 1));
    const dx = cam.gx - cam.x, dy = cam.gy - cam.y;
    const dyaw = normA(cam.gyaw - cam.yaw);
    const dp = cam.gpitch - cam.pitch, dd = cam.gdist - cam.dist;
    if (!dx && !dy && !dyaw && !dp && !dd) return false;
    cam.x = Math.abs(dx) <= .2 ? cam.gx : cam.x + dx * blend;
    cam.y = Math.abs(dy) <= .2 ? cam.gy : cam.y + dy * blend;
    cam.yaw = aimingInput || Math.abs(dyaw) <= .002 ? normA(cam.gyaw) : normA(cam.yaw + dyaw * blend);
    cam.pitch = Math.abs(dp) <= .001 ? cam.gpitch : cam.pitch + dp * blend;
    cam.dist = Math.abs(dd) <= .3 ? cam.gdist : cam.dist + dd * blend;
    syncCameraVars();
    paintedCanvas = -1;
    return true;
  }

  const items = [];
  function draw(balls, cue, angle, pull, placing, reachPull = pull) {
    if (paintedCanvas !== canvasRevision) {
      paintStageLayer(paintTable);
      paintedCanvas = canvasRevision;
    }
    if (placing !== null) {
      const [x, y, k] = project(cue.x, cue.y, 2);
      glow(x, y, 23 * k, placing ? LIME : RED);
    }

    items.length = 0;
    for (const ball of balls) {
      if (!ball.in) continue;
      const camPos = toCam(ball.x, ball.y, ballHeight);
      if (camPos[2] < 24) continue;
      const [x, y, scale] = projectCam(camPos);
      items.push({ kind: 'ball', depth: camPos[2], id: ball.id, x, y, scale });
    }

    if (angle !== null) {
      const { dx, dy, tip: gap, length, slope } = poolCuePose(balls, cue, angle, pull, reachPull);

      const cueAt = (offset, halfWidth, z) => [
        cue.x + dx * offset - dy * halfWidth,
        cue.y + dy * offset + dx * halfWidth,
        z
      ];
      // Тень кия на сукне
      face([
        cueAt(gap, -2.5, 2.3),
        cueAt(gap + length, -5.5, 2.3),
        cueAt(gap + length, 5.5, 2.3),
        cueAt(gap, 2.5, 2.3)
      ], 'rgba(4, 16, 12, 0.34)');

      const stops = [0, .012, .032, .15, .3, .46, .63, .67, .81, 1];
      const colors = ['#65adae', '#e8e4d7', '#d6ae81', '#d6ae81', '#d6ae81', '#d6ae81', '#af8454', '#29211b', '#211c19'];
      for (let i = 0; i < colors.length; i++) {
        const t0 = stops[i], t1 = stops[i + 1];
        const a = gap + t0 * length, b = gap + t1 * length;
        const wa = 2 + t0 * 2.9, wb = 2 + t1 * 2.9;
        const za = ballHeight + a * slope, zb = ballHeight + b * slope;
        const midpoint = cueAt((a + b) / 2, 0, (za + zb) / 2);
        items.push({
          kind: 'cue',
          depth: toCam(...midpoint)[2],
          pts: [cueAt(a, -wa, za), cueAt(b, -wb, zb), cueAt(b, wb, zb), cueAt(a, wa, za)],
          color: colors[i]
        });
      }
    }

    // Painter's algorithm: рисуем от дальних к ближним
    items.sort((a, b) => b.depth - a.depth);
    for (const it of items) {
      if (it.kind === 'ball') drawPoolSphere(it.id, it.x, it.y, it.scale);
      else face(it.pts, it.color, '#0e191690');
    }
  }

  function setCamera(index) {
    cameraIndex = index;
    syncCameraVars();
    paintedCanvas = -1;
  }

  return {
    point: project,
    unproject,
    draw,
    onTurn,
    update,
    relativeAim: () => cameraIndex === 0,
    rotate() {
      selectedCamera = (selectedCamera + 1) % 3;
      setCamera(selectedCamera);
    },
    selectingPocket(active) { setCamera(active ? 1 : selectedCamera); },
    followShot() {
      selectedCamera = 0;
      setCamera(0);
    }
  };
}

const sphereSprites = new Map();
function drawPoolSphere(id, x, y, scale) {
  let sprite = sphereSprites.get(id);
  if (!sprite) {
    sprite = bakeSprite(120, 120, () => {
      g.scale(4, 4);
      const color = id ? BCOL[id > 8 ? id - 8 : id] : null;
      g.fillStyle = '#061a1675';
      g.beginPath(); g.ellipse(17, 18.5, 11, 6, .16, 0, Math.PI * 2); g.fill();
      g.translate(13, 13);
      g.beginPath(); g.arc(0, 0, 10, 0, Math.PI * 2); g.clip();
      g.fillStyle = !id || id > 8 ? '#f5f1df' : css(color);
      g.fillRect(-10, -10, 20, 20);
      if (id > 8) {
        g.fillStyle = css(color);
        g.beginPath(); g.moveTo(-10, -5); g.quadraticCurveTo(0, -1.6, 10, -5);
        g.lineTo(10, 5); g.quadraticCurveTo(0, 8, -10, 5); g.fill();
      }
      if (id) {
        disc(.5, .6, 4.8, [248, 243, 219]);
        text(String(id), .5, .6, { size: 7.8, bold: true, color: [15, 25, 19] });
      }
      const light = g.createRadialGradient(-4, -5, .5, -2, -3, 13.5);
      light.addColorStop(0, '#ffffefc7');
      light.addColorStop(.23, '#ffffef29');
      light.addColorStop(.46, '#ffffff00');
      light.addColorStop(.87, '#12251c45');
      light.addColorStop(1, '#07130cb5');
      g.fillStyle = light;
      g.fillRect(-10, -10, 20, 20);
    });
    sphereSprites.set(id, sprite);
  }
  g.drawImage(sprite, x - 13 * scale, y - 13 * scale, 30 * scale, 30 * scale);
}

async function billiards3d() {
  return playPool('Бильярд 3D', perspectivePoolView, true);
}
