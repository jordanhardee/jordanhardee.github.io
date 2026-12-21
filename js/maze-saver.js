// "3D Maze" screen saver, an original recreation in the spirit of the
// Windows 95/98 one: a first-person walk through a brick maze until you find
// the way out, then a new maze. Rendered by raycasting into a small buffer and
// scaled up with chunky pixels. Every texture is drawn here in code.
(function () {
  'use strict';
  window.XPSavers = window.XPSavers || {};

  const TEX = 64;

  function texture(draw) {
    const c = document.createElement('canvas');
    c.width = c.height = TEX;
    const g = c.getContext('2d');
    draw(g);
    return new Uint32Array(g.getImageData(0, 0, TEX, TEX).data.buffer.slice(0));
  }
  // Deterministic noise so the bricks look the same every run.
  function noise(seed) { let s = seed; return () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff); }

  const bricks = () => texture(g => {
    const rnd = noise(7);
    g.fillStyle = '#9c9488'; g.fillRect(0, 0, TEX, TEX); // mortar
    const rows = 8, bh = TEX / rows;
    for (let r = 0; r < rows; r++) {
      const offset = r % 2 ? 16 : 0;
      for (let x = -16; x < TEX; x += 32) {
        const tone = 120 + rnd() * 50;
        g.fillStyle = `rgb(${tone + 40 | 0},${tone * .42 | 0},${tone * .3 | 0})`;
        g.fillRect(x + offset + 1, r * bh + 1, 30, bh - 2);
        g.fillStyle = 'rgba(255,220,190,.16)'; g.fillRect(x + offset + 1, r * bh + 1, 30, 1);
        g.fillStyle = 'rgba(40,10,0,.22)'; g.fillRect(x + offset + 1, r * bh + bh - 2, 30, 1);
        for (let i = 0; i < 14; i++) { // speckles
          g.fillStyle = `rgba(${rnd() < .5 ? '60,20,10' : '230,170,140'},${.12 + rnd() * .18})`;
          g.fillRect(x + offset + 2 + rnd() * 27 | 0, r * bh + 2 + rnd() * (bh - 4) | 0, 2, 1);
        }
      }
    }
  });
  const floorTex = () => texture(g => {
    const rnd = noise(3);
    for (let y = 0; y < TEX; y += 32) for (let x = 0; x < TEX; x += 32) {
      const v = 92 + ((x + y) / 32 % 2) * 14;
      g.fillStyle = `rgb(${v},${v},${v + 6})`; g.fillRect(x, y, 32, 32);
      g.fillStyle = '#5a5a60'; g.fillRect(x, y, 32, 1); g.fillRect(x, y, 1, 32);
    }
    for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(0,0,0,${rnd() * .12})`; g.fillRect(rnd() * TEX | 0, rnd() * TEX | 0, 1, 1); }
  });
  const ceilingTex = () => texture(g => {
    const rnd = noise(11);
    g.fillStyle = '#c9c0a8'; g.fillRect(0, 0, TEX, TEX);
    for (let i = 0; i < 700; i++) { const v = rnd() < .5 ? 0 : 255; g.fillStyle = `rgba(${v},${v},${v},${rnd() * .1})`; g.fillRect(rnd() * TEX | 0, rnd() * TEX | 0, 2, 2); }
    g.strokeStyle = '#8f8670'; g.strokeRect(.5, .5, TEX - 1, TEX - 1);
  });
  const exitTex = () => texture(g => {
    g.fillStyle = '#1d5d2a'; g.fillRect(0, 0, TEX, TEX);
    g.fillStyle = '#0d3316'; g.fillRect(6, 8, TEX - 12, TEX - 8);
    g.fillStyle = '#2fd14a'; g.fillRect(10, 12, TEX - 20, 16);
    g.fillStyle = '#063b10'; g.font = 'bold 13px Arial'; g.textAlign = 'center'; g.fillText('EXIT', TEX / 2, 25);
    g.fillStyle = '#c9a227'; g.fillRect(TEX - 16, 40, 4, 4);
  });

  function makeMaze(cells) {
    const size = cells * 2 + 1;
    const map = new Uint8Array(size * size).fill(1);
    const stack = [[0, 0]];
    const seen = new Set(['0,0']);
    map[1 * size + 1] = 0;
    while (stack.length) {
      const [cx, cy] = stack[stack.length - 1];
      const options = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => {
        const nx = cx + dx, ny = cy + dy;
        return nx >= 0 && ny >= 0 && nx < cells && ny < cells && !seen.has(nx + ',' + ny);
      });
      if (!options.length) { stack.pop(); continue; }
      const [dx, dy] = options[Math.random() * options.length | 0];
      const nx = cx + dx, ny = cy + dy;
      seen.add(nx + ',' + ny);
      map[(cy * 2 + 1 + dy) * size + (cx * 2 + 1 + dx)] = 0;
      map[(ny * 2 + 1) * size + (nx * 2 + 1)] = 0;
      stack.push([nx, ny]);
    }
    // The exit is a door in the outer wall next to the far corner.
    const exit = { x: size - 1, y: size - 2 };
    map[exit.y * size + exit.x] = 2;
    return { map, size, exit };
  }

  // Wander like a visitor would: follow the right-hand wall until the exit.
  function walk(maze) {
    const { map, size, exit } = maze;
    const open = (x, y) => x >= 0 && y >= 0 && x < size && y < size && map[y * size + x] !== 1;
    const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    let x = 1, y = 1, d = open(2, 1) ? 0 : 1;
    const path = [[x, y]];
    for (let guard = 0; guard < size * size * 4; guard++) {
      if (x === exit.x - 1 && y === exit.y) break;
      for (const turn of [1, 0, 3, 2]) {
        const nd = (d + turn) % 4;
        const [dx, dy] = dirs[nd];
        if (open(x + dx, y + dy) && map[(y + dy) * size + (x + dx)] !== 2) { d = nd; x += dx; y += dy; path.push([x, y]); break; }
      }
    }
    return path;
  }

  function createMaze(W, H, options = {}) {
    const bricksT = bricks(), floorT = floorTex(), ceilT = ceilingTex(), exitT = exitTex();
    const scale = Math.max(2, Math.round(Math.min(W / 320, H / 240)));
    let RW = Math.max(160, Math.ceil(W / scale)), RH = Math.max(120, Math.ceil(H / scale));
    let buffer = document.createElement('canvas');
    let bctx, image, pixels, depth;
    function alloc() {
      buffer.width = RW; buffer.height = RH;
      bctx = buffer.getContext('2d');
      image = bctx.createImageData(RW, RH);
      pixels = new Uint32Array(image.data.buffer);
      depth = new Float32Array(RW);
    }
    alloc();

    let maze, path, step, pos, angle, finish;
    const speed = (options.speed || 1) * 2.1; // tiles per second
    function reset() {
      maze = makeMaze(options.size || 8);
      path = walk(maze);
      step = 0;
      pos = { x: path[0][0] + .5, y: path[0][1] + .5 };
      angle = path.length > 1 ? Math.atan2(path[1][1] - path[0][1], path[1][0] - path[0][0]) : 0;
      finish = 0;
    }
    reset();

    const shade = (color, f) => {
      const r = (color & 255) * f, g = (color >> 8 & 255) * f, b = (color >> 16 & 255) * f;
      return 0xff000000 | (b << 16) | (g << 8) | r;
    };

    function update(dt) {
      if (finish) { finish += dt; if (finish > 2.2) reset(); return; }
      const next = path[step + 1];
      if (!next) {
        // Walk out through the exit door, then fade to a new maze.
        const target = Math.atan2(0, 1);
        angle += Math.max(-dt * 3, Math.min(dt * 3, wrap(target - angle)));
        pos.x += Math.cos(angle) * speed * dt;
        if (pos.x > maze.exit.x - .45) finish = dt;
        return;
      }
      const tx = next[0] + .5, ty = next[1] + .5;
      const want = Math.atan2(ty - pos.y, tx - pos.x);
      const diff = wrap(want - angle);
      const turnRate = Math.PI * 1.15; // a 90° turn takes under half a second
      if (Math.abs(diff) > .02) { angle += Math.sign(diff) * Math.min(Math.abs(diff), turnRate * dt); if (Math.abs(diff) > .35) return; }
      const dist = Math.hypot(tx - pos.x, ty - pos.y);
      const move = speed * dt;
      if (move >= dist) { pos.x = tx; pos.y = ty; step++; }
      else { pos.x += (tx - pos.x) / dist * move; pos.y += (ty - pos.y) / dist * move; }
    }
    const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

    function render() {
      const { map, size } = maze;
      const fov = .66;
      const dirX = Math.cos(angle), dirY = Math.sin(angle);
      const planeX = -dirY * fov, planeY = dirX * fov;
      const half = RH / 2;
      // Floor and ceiling, row by row.
      for (let y = 0; y < half; y++) {
        const rowDist = half / (half - y + .5);
        const fx0 = pos.x + rowDist * (dirX - planeX), fy0 = pos.y + rowDist * (dirY - planeY);
        const stepX = rowDist * 2 * planeX / RW, stepY = rowDist * 2 * planeY / RW;
        const light = Math.max(.18, Math.min(1, 1.6 / rowDist));
        let fx = fx0, fy = fy0;
        const top = y * RW, bottom = (RH - 1 - y) * RW;
        for (let x = 0; x < RW; x++) {
          const tx = (fx * TEX & (TEX - 1)), ty = (fy * TEX & (TEX - 1));
          pixels[top + x] = shade(ceilT[ty * TEX + tx], light * .95);
          pixels[bottom + x] = shade(floorT[ty * TEX + tx], light);
          fx += stepX; fy += stepY;
        }
      }
      // Walls.
      for (let x = 0; x < RW; x++) {
        const cam = 2 * x / RW - 1;
        const rx = dirX + planeX * cam, ry = dirY + planeY * cam;
        let mx = pos.x | 0, my = pos.y | 0;
        const ddx = Math.abs(1 / rx), ddy = Math.abs(1 / ry);
        const sx = rx < 0 ? -1 : 1, sy = ry < 0 ? -1 : 1;
        let sdx = (rx < 0 ? pos.x - mx : mx + 1 - pos.x) * ddx;
        let sdy = (ry < 0 ? pos.y - my : my + 1 - pos.y) * ddy;
        let side = 0, cell = 0;
        for (let guard = 0; guard < 64; guard++) {
          if (sdx < sdy) { sdx += ddx; mx += sx; side = 0; } else { sdy += ddy; my += sy; side = 1; }
          if (mx < 0 || my < 0 || mx >= size || my >= size) { cell = 1; break; }
          cell = map[my * size + mx];
          if (cell) break;
        }
        const dist = Math.max(.05, side ? sdy - ddy : sdx - ddx);
        depth[x] = dist;
        const lineH = RH / dist;
        const y0 = Math.max(0, (half - lineH / 2) | 0), y1 = Math.min(RH - 1, (half + lineH / 2) | 0);
        let wallX = side ? pos.x + dist * rx : pos.y + dist * ry;
        wallX -= Math.floor(wallX);
        let tx = (wallX * TEX) | 0;
        if ((side === 0 && rx > 0) || (side === 1 && ry < 0)) tx = TEX - tx - 1;
        const tex = cell === 2 ? exitT : bricksT;
        const light = Math.max(.15, Math.min(1, 1.7 / dist)) * (side ? .78 : 1);
        const stepT = TEX / lineH;
        let tPos = (y0 - half + lineH / 2) * stepT;
        for (let y = y0; y <= y1; y++) {
          pixels[y * RW + x] = shade(tex[((tPos | 0) & (TEX - 1)) * TEX + tx], light);
          tPos += stepT;
        }
      }
      bctx.putImageData(image, 0, 0);
    }

    return {
      resize(w, h) { W = w; H = h; RW = Math.max(160, Math.ceil(W / scale)); RH = Math.max(120, Math.ceil(H / scale)); alloc(); },
      frame(ctx, dt) {
        update(Math.min(dt, .1));
        render();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(buffer, 0, 0, ctx.canvas.width, ctx.canvas.height);
        if (finish) {
          ctx.fillStyle = `rgba(0,0,0,${Math.min(1, finish / 1.6)})`;
          ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
        }
      },
    };
  }

  window.XPSavers.maze = createMaze;
})();
