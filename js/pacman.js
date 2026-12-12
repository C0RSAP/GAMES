'use strict';
async function pacmanMatch() {
    FX.reset();
    
    // Карта (0 - пусто, 1 - стена, 2 - точка, 3 - энерджайзер)
    const mapLayout = [
        [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
        [1,2,2,2,2,2,2,2,2,2,1,2,2,2,2,2,2,2,2,2,1],
        [1,3,1,1,1,2,1,1,1,2,1,2,1,1,1,2,1,1,1,3,1],
        [1,2,1,1,1,2,1,1,1,2,1,2,1,1,1,2,1,1,1,2,1],
        [1,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,1],
        [1,2,1,1,1,2,1,2,1,1,1,1,1,2,1,2,1,1,1,2,1],
        [1,2,2,2,2,2,1,2,2,2,1,2,2,2,1,2,2,2,2,2,1],
        [1,1,1,1,1,2,1,1,1,0,0,0,1,1,1,2,1,1,1,1,1],
        [0,0,0,0,1,2,1,0,0,0,0,0,0,0,1,2,1,0,0,0,0],
        [1,1,1,1,1,2,1,0,1,1,0,1,1,0,1,2,1,1,1,1,1],
        [0,0,0,0,0,2,0,0,1,0,0,0,1,0,0,2,0,0,0,0,0],
        [1,1,1,1,1,2,1,0,1,1,1,1,1,0,1,2,1,1,1,1,1],
        [0,0,0,0,1,2,1,0,0,0,0,0,0,0,1,2,1,0,0,0,0],
        [1,1,1,1,1,2,1,2,1,1,1,1,1,2,1,2,1,1,1,1,1],
        [1,2,2,2,2,2,2,2,2,2,1,2,2,2,2,2,2,2,2,2,1],
        [1,2,1,1,1,2,1,1,1,2,1,2,1,1,1,2,1,1,1,2,1],
        [1,3,2,2,1,2,2,2,2,2,0,2,2,2,2,2,1,2,2,3,1],
        [1,1,1,2,1,2,1,2,1,1,1,1,1,2,1,2,1,2,1,1,1],
        [1,2,2,2,2,2,1,2,2,2,1,2,2,2,1,2,2,2,2,2,1],
        [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]
    ];
    
    const cs = 24; 
    const mx = (W - mapLayout[0].length * cs) / 2;
    const my = 80;
    
    const map = mapLayout.map(row => [...row]);
    let dotsTotal = 0;
    map.forEach(row => row.forEach(cell => { if (cell === 2 || cell === 3) dotsTotal++; }));
    
    const P = { cx: 10, cy: 16, x: 0, y: 0, dx: 0, dy: 0, ndx: 0, ndy: 0, speed: 3 };
    P.x = mx + P.cx * cs + cs/2; P.y = my + P.cy * cs + cs/2;
    
    const ghosts = [
        { cx: 9, cy: 10, x: 0, y: 0, dx: 1, dy: 0, c: [255, 50, 50], name: 'Blinky' },
        { cx: 10, cy: 10, x: 0, y: 0, dx: -1, dy: 0, c: [255, 150, 200], name: 'Pinky' },
        { cx: 11, cy: 10, x: 0, y: 0, dx: 1, dy: 0, c: [50, 200, 255], name: 'Inky' },
        { cx: 10, cy: 8, x: 0, y: 0, dx: 0, dy: -1, c: [255, 180, 50], name: 'Clyde' }
    ];
    
    ghosts.forEach(g => {
        g.x = mx + g.cx * cs + cs/2; g.y = my + g.cy * cs + cs/2;
        g.speed = 2; g.frightened = 0;
    });
    
    let score = 0;
    const bestBefore = getGameStats('pacman')?.best || 0;
    let swipeOrigin = null;
    
    const isWall = (cx, cy) => {
        if (cy < 0 || cy >= map.length || cx < 0 || cx >= map[0].length) return false;
        return map[cy][cx] === 1;
    };
    
    const wallWidth = map[0].length * cs, wallHeight = map.length * cs;
    const maze = bakeSprite(wallWidth * 2, wallHeight * 2, () => {
        g.scale(2, 2);
        map.forEach((row, y) => row.forEach((cell, x) => {
            if (cell === 1) panel(x * cs + 1, y * cs + 1, cs - 2, cs - 2, {
                fill: '#294336', stroke: '#4d7258', r: 4
            });
            else if (cell === 2) disc(x * cs + cs / 2, y * cs + cs / 2, 3, [235, 217, 158]);
        }));
    });
    const drawBg = (t) => {
        backdrop();
        g.drawImage(maze, mx, my, wallWidth, wallHeight);
        for (let r = 0; r < map.length; r++) {
            for (let c = 0; c < map[r].length; c++) {
                const cell = map[r][c], x = mx + c * cs, y = my + r * cs;
                if (cell === 3) {
                    const r3 = 7 + 2 * Math.sin(t/100);
                    glow(x + cs/2, y + cs/2, 15, [235, 217, 158]);
                    disc(x + cs/2, y + cs/2, r3, [235, 217, 158]);
                }
            }
        }
        text(`Счёт: ${score}`, W/2, 40, { size: 32, bold: true, color: WHITE });
        if (bestBefore > 0) text(`Рекорд: ${Math.max(bestBefore, score)}`, W - 24, 30, { size: 15, color: MUTED, align: 'right' });
    };

    function update(t) {
        if (P.alive === false || dotsTotal <= 0) return;
        P.prevX = P.x; P.prevY = P.y;
        if (held.has('ArrowLeft') || held.has('KeyA')) { P.ndx = -1; P.ndy = 0; }
        if (held.has('ArrowRight') || held.has('KeyD')) { P.ndx = 1; P.ndy = 0; }
        if (held.has('ArrowUp') || held.has('KeyW')) { P.ndx = 0; P.ndy = -1; }
        if (held.has('ArrowDown') || held.has('KeyS')) { P.ndx = 0; P.ndy = 1; }
        if (mouse.down && mouse.x >= 0) {
            if (!swipeOrigin) swipeOrigin = { x: mouse.x, y: mouse.y };
            else {
                const dx = mouse.x - swipeOrigin.x, dy = mouse.y - swipeOrigin.y;
                if (Math.hypot(dx, dy) >= 18) {
                    if (Math.abs(dx) > Math.abs(dy)) { P.ndx = dx > 0 ? 1 : -1; P.ndy = 0; }
                    else { P.ndx = 0; P.ndy = dy > 0 ? 1 : -1; }
                    swipeOrigin = { x: mouse.x, y: mouse.y };
                }
            }
        } else swipeOrigin = null;
        
        const inCenter = (Math.abs((P.x - mx - cs/2) % cs) < 0.1) && (Math.abs((P.y - my - cs/2) % cs) < 0.1);
        
        if (inCenter) {
            P.cx = Math.round((P.x - mx - cs/2) / cs);
            P.cy = Math.round((P.y - my - cs/2) / cs);
            P.x = mx + P.cx * cs + cs/2;
            P.y = my + P.cy * cs + cs/2;
            
            if (P.cx < 0) { P.cx = map[0].length - 1; P.x = mx + P.cx * cs + cs/2; }
            if (P.cx >= map[0].length) { P.cx = 0; P.x = mx + P.cx * cs + cs/2; }
            
            if (P.ndx !== 0 || P.ndy !== 0) {
                if (!isWall(P.cx + P.ndx, P.cy + P.ndy)) { P.dx = P.ndx; P.dy = P.ndy; }
            }
            if (isWall(P.cx + P.dx, P.cy + P.dy)) { P.dx = 0; P.dy = 0; }
            
            if (P.cy >= 0 && P.cy < map.length && P.cx >= 0 && P.cx < map[0].length) {
                if (map[P.cy][P.cx] === 2) {
                    map[P.cy][P.cx] = 0; score += 10; dotsTotal--; sfx('coin');
                    maze.getContext('2d').clearRect(P.cx * cs + cs / 2 - 5, P.cy * cs + cs / 2 - 5, 10, 10);
                } else if (map[P.cy][P.cx] === 3) {
                    map[P.cy][P.cx] = 0; score += 50; dotsTotal--;
                    ghosts.forEach(g => g.frightened = t + 7000);
                    sfx('bonus'); FX.shake = 5;
                }
            }
        }
        
        P.x += P.dx * P.speed; P.y += P.dy * P.speed;
        
        if (dotsTotal <= 0) return;
        
        ghosts.forEach(g => {
            g.prevX = g.x; g.prevY = g.y;
            const inGCenter = (Math.abs((g.x - mx - cs/2) % cs) < 0.1) && (Math.abs((g.y - my - cs/2) % cs) < 0.1);
            
            if (inGCenter) {
                g.cx = Math.round((g.x - mx - cs/2) / cs);
                g.cy = Math.round((g.y - my - cs/2) / cs);
                g.x = mx + g.cx * cs + cs/2;
                g.y = my + g.cy * cs + cs/2;
                
                if (g.cx < 0) { g.cx = map[0].length - 1; g.x = mx + g.cx * cs + cs/2; }
                if (g.cx >= map[0].length) { g.cx = 0; g.x = mx + g.cx * cs + cs/2; }
                
                let possible = [];
                const dirs = [[0,-1],[1,0],[0,1],[-1,0]]; 
                dirs.forEach(d => {
                    if (d[0] === -g.dx && d[1] === -g.dy && (g.dx !== 0 || g.dy !== 0)) return; 
                    if (!isWall(g.cx + d[0], g.cy + d[1])) possible.push(d);
                });
                
                if (possible.length === 0) {
                    g.dx *= -1; g.dy *= -1;
                } else {
                    const dir = pick(possible);
                    g.dx = dir[0]; g.dy = dir[1];
                }
            }
            
            const sp = t < g.frightened ? 1 : g.speed;
            g.x += g.dx * sp; g.y += g.dy * sp;
            
            if (Math.hypot(P.x - g.x, P.y - g.y) < cs - 4) {
                if (t < g.frightened) {
                    score += 200; g.x = mx + 10 * cs + cs/2; g.y = my + 10 * cs + cs/2;
                    g.frightened = 0; burst(g.x, g.y, [100, 200, 255], 20, 5, 30); sfx('hit');
                } else {
                    sfx('boom'); FX.shake = 20; burst(P.x, P.y, GOLD, 30, 6, 50, 5);
                    P.alive = false;
                }
            }
        });
        
    }

    function draw(t, blend) {
        drawBg(t);
        const px = Math.abs(P.x - (P.prevX ?? P.x)) > cs ? P.x : interpolate(P.prevX ?? P.x, P.x, blend);
        const py = interpolate(P.prevY ?? P.y, P.y, blend);
        const mouthAng = 0.2 + 0.5 * Math.abs(Math.sin(t/100));
        let baseAng = 0;
        if (P.dx === 1) baseAng = 0; else if (P.dx === -1) baseAng = Math.PI;
        else if (P.dy === 1) baseAng = Math.PI/2; else if (P.dy === -1) baseAng = -Math.PI/2;
        
        g.fillStyle = css(GOLD); g.beginPath();
        if (P.dx === 0 && P.dy === 0) g.arc(px, py, 11, 0, Math.PI*2);
        else { g.arc(px, py, 11, baseAng + mouthAng, baseAng - mouthAng + Math.PI*2); g.lineTo(px, py); }
        g.fill(); glow(px, py, 20, GOLD);
        
        ghosts.forEach(g_obj => {
            const x = Math.abs(g_obj.x - (g_obj.prevX ?? g_obj.x)) > cs ? g_obj.x : interpolate(g_obj.prevX ?? g_obj.x, g_obj.x, blend);
            const y = Math.abs(g_obj.y - (g_obj.prevY ?? g_obj.y)) > cs ? g_obj.y : interpolate(g_obj.prevY ?? g_obj.y, g_obj.y, blend);
            const isScared = t < g_obj.frightened;
            const gc = isScared ? (t - g_obj.frightened > -2000 && (t/200|0)%2 === 0 ? WHITE : [50, 50, 255]) : g_obj.c;
            g.fillStyle = css(gc); g.beginPath();
            g.arc(x, y - 2, 10, Math.PI, 0); g.lineTo(x + 10, y + 10);
            g.lineTo(x + 3.3, y + 7); g.lineTo(x - 3.3, y + 10);
            g.lineTo(x - 10, y + 7); g.closePath(); g.fill();
            if (!isScared) {
                g.fillStyle = '#fff'; g.beginPath(); g.arc(x - 4, y - 4, 3, 0, Math.PI*2); g.fill();
                g.beginPath(); g.arc(x + 4, y - 4, 3, 0, Math.PI*2); g.fill();
                g.fillStyle = '#00f'; const ex = g_obj.dx * 1.5, ey = g_obj.dy * 1.5;
                g.beginPath(); g.arc(x - 4 + ex, y - 4 + ey, 1.5, 0, Math.PI*2); g.fill();
                g.beginPath(); g.arc(x + 4 + ex, y - 4 + ey, 1.5, 0, Math.PI*2); g.fill();
            } else {
                g.fillStyle = '#f99'; g.fillRect(x - 6, y - 5, 3, 3); g.fillRect(x + 3, y - 5, 3, 3);
                g.fillRect(x - 6, y + 2, 12, 2);
            }
        });
        
    }
    if (!await countdown(drawBg)) return 'menu';
    const step = simulationClock();
    let prevFrame = now();
    for (;;) {
        const t = now();
        if (pump().keys.some(e => is(e, 'Escape'))) return 'menu';
        draw(t, step(t, update));
        drawFx();
        if (dotsTotal <= 0) {
            recordWin('pacman');
            const record = recordBestScore('pacman', score);
            return endScreen('Победа!', [`Счёт: ${score}`], GREEN, { record });
        }
        if (P.alive === false) {
            await finishAnim(drawBg, 30);
            const record = recordBestScore('pacman', score);
            return endScreen('Съели!', [`Счёт: ${score}`], RED, { record });
        }
        await presentLive((t - prevFrame) / FRAME_MS);
        prevFrame = t;
    }
}
async function pacman() { while (await pacmanMatch() === 'again') { /* Следующая попытка. */ } }
