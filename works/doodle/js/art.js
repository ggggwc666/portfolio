/* ==========================================================================
   DOODLE MAYHEM — procedural cartoon art
   Every wall, floor tile, critter and pickup is painted at runtime on small
   offscreen canvases. No image files are needed, so the game stays offline.
   ========================================================================== */
(function (global) {
  'use strict';

  const OUT = '#2b2148';
  const TAU = Math.PI * 2;

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function rrPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function fillStroke(ctx, fill, outline, lw) {
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (outline) {
      ctx.strokeStyle = outline;
      ctx.lineWidth = lw || 8;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();
    }
  }

  function ell(ctx, cx, cy, rx, ry, rot, fill, outline, lw) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, rot || 0, 0, TAU);
    fillStroke(ctx, fill, outline, lw);
  }

  function linear(ctx, x0, y0, x1, y1, stops) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    for (let i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
    return g;
  }

  function radial(ctx, cx, cy, r0, r1, stops) {
    const g = ctx.createRadialGradient(cx, cy, r0, cx, cy, r1);
    for (let i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
    return g;
  }

  function starPath(ctx, cx, cy, outer, inner, points, rot) {
    const n = points || 4;
    ctx.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const r = i % 2 === 0 ? outer : inner;
      const a = (rot || 0) + (i * Math.PI) / n - Math.PI / 2;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function heartPath(ctx, cx, cy, s) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + s * 0.92);
    ctx.bezierCurveTo(cx - s * 0.72, cy + s * 0.38, cx - s * 1.12, cy - s * 0.12, cx - s * 0.72, cy - s * 0.56);
    ctx.bezierCurveTo(cx - s * 0.46, cy - s * 0.88, cx - s * 0.08, cy - s * 0.66, cx, cy - s * 0.32);
    ctx.bezierCurveTo(cx + s * 0.08, cy - s * 0.66, cx + s * 0.46, cy - s * 0.88, cx + s * 0.72, cy - s * 0.56);
    ctx.bezierCurveTo(cx + s * 1.12, cy - s * 0.12, cx + s * 0.72, cy + s * 0.38, cx, cy + s * 0.92);
    ctx.closePath();
  }

  function strokeCurve(ctx, pts, color, lw) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i += 3) {
      ctx.bezierCurveTo(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], pts[i + 2][0], pts[i + 2][1]);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  }

  /* ======================================================================
     WALLS — six chunky toy-block panels with bold, readable patterns.
     ====================================================================== */
  const WALL_PALETTES = {
    1: { hi: '#ffd2a1', a: '#ff9c6f', b: '#ff6b61', shadow: '#bf3550', pattern: '#fff0d4' },
    2: { hi: '#a9f2ff', a: '#57d8f1', b: '#1fa8e0', shadow: '#11639f', pattern: '#e9fdff' },
    3: { hi: '#fff6bd', a: '#ffe369', b: '#ffc13b', shadow: '#c5791d', pattern: '#fffbe6' },
    4: { hi: '#e8ccff', a: '#c695ff', b: '#8e60ea', shadow: '#542da8', pattern: '#fbf3ff' },
    5: { hi: '#e8ffc4', a: '#b9ef78', b: '#77d656', shadow: '#368638', pattern: '#f0ffdb' },
    6: { hi: '#ffd4e5', a: '#ffa1ca', b: '#ff6dab', shadow: '#c63b79', pattern: '#fff1f8' }
  };

  function makeWallTexture(type) {
    const S = 256;
    const c = makeCanvas(S, S);
    const x = c.getContext('2d');
    const p = WALL_PALETTES[type];

    x.fillStyle = linear(x, 0, 0, 0, S, [[0, p.hi], [0.42, p.a], [1, p.b]]);
    x.fillRect(0, 0, S, S);

    x.save();
    rrPath(x, 10, 10, 236, 236, 28);
    x.clip();

    if (type === 1) {
      // Four rounded toy bricks with little sheen marks.
      const bricks = [[28, 28, 96, 96], [132, 28, 96, 96], [28, 132, 96, 96], [132, 132, 96, 96]];
      for (const [bx, by, bw, bh] of bricks) {
        rrPath(x, bx, by, bw, bh, 18);
        fillStroke(x, 'rgba(255,255,255,.15)', 'rgba(58,24,70,.30)', 7);
        rrPath(x, bx + 12, by + 12, bw - 24, bh - 24, 11);
        x.strokeStyle = 'rgba(255,255,255,.22)';
        x.lineWidth = 4;
        x.beginPath();
        x.moveTo(bx + 22, by + 20);
        x.lineTo(bx + bw - 24, by + 20);
        x.stroke();
        ell(x, bx + 22, by + bh - 22, 6, 6, 0, 'rgba(255,255,255,.34)');
      }
    } else if (type === 2) {
      // Rolling aqua waves.
      for (let i = 0; i < 5; i++) {
        const y = 20 + i * 52;
        strokeCurve(x, [[-30, y], [28, y - 46], [84, y + 34], [128, y], [172, y - 34], [228, y + 46], [286, y]], p.pattern, 19);
        strokeCurve(x, [[-30, y + 24], [28, y - 22], [84, y + 58], [128, y + 24], [172, y - 10], [228, y + 70], [286, y + 24]], 'rgba(12,109,164,.20)', 7);
      }
    } else if (type === 3) {
      // Sunny polka dots.
      const dots = [[58, 54, 23], [128, 55, 24], [198, 54, 23], [93, 120, 23], [163, 120, 23], [58, 188, 23], [128, 187, 24], [198, 188, 23]];
      for (const [dx, dy, dr] of dots) {
        ell(x, dx + 4, dy + 7, dr, dr, 0, 'rgba(163,95,15,.28)');
        ell(x, dx, dy, dr, dr, 0, 'rgba(255,252,233,.82)', 'rgba(181,111,20,.46)', 5);
        ell(x, dx - 7, dy - 8, dr * 0.28, dr * 0.19, -0.6, 'rgba(255,255,255,.9)');
      }
      for (const [dx, dy] of [[93, 86], [163, 86], [128, 153], [93, 218], [163, 218]]) {
        ell(x, dx, dy, 8, 8, 0, 'rgba(255,255,255,.44)');
      }
    } else if (type === 4) {
      // Sparkly star tiles.
      starPath(x, 133, 137, 74, 28, 4, 0);
      fillStroke(x, 'rgba(58,25,116,.26)');
      starPath(x, 128, 128, 74, 28, 4, 0);
      fillStroke(x, p.pattern, 'rgba(74,37,150,.38)', 6);
      starPath(x, 128, 128, 36, 15, 4, Math.PI / 4);
      fillStroke(x, p.pattern);
      for (const [sx, sy, sr] of [[45, 45, 23], [212, 44, 21], [45, 212, 21], [212, 212, 23], [64, 126, 11], [192, 126, 11], [128, 45, 11]]) {
        starPath(x, sx + 2, sy + 3, sr, sr * 0.36, 4, 0);
        fillStroke(x, 'rgba(58,25,116,.28)');
        starPath(x, sx, sy, sr, sr * 0.36, 4, 0);
        fillStroke(x, 'rgba(255,247,255,.8)', 'rgba(74,37,150,.32)', 4);
      }
      ell(x, 108, 107, 13, 7, -0.6, 'rgba(255,255,255,.7)');
    } else if (type === 5) {
      // Candy diagonal racing stripes.
      x.save();
      x.translate(128, 128);
      x.rotate(-0.62);
      for (let i = -4; i <= 4; i++) {
        if (i % 2 === 0) {
          rrPath(x, i * 62 - 17, -220, 34, 440, 10);
          x.fillStyle = 'rgba(255,255,255,.35)';
          x.fill();
        } else {
          rrPath(x, i * 62 - 7, -220, 14, 440, 7);
          x.fillStyle = 'rgba(32,110,45,.19)';
          x.fill();
        }
      }
      x.restore();
      for (const [sx, sy, sr] of [[54, 58, 5], [204, 60, 5], [56, 200, 5], [202, 198, 5]]) {
        ell(x, sx, sy, sr, sr, 0, 'rgba(255,255,255,.6)');
      }
    } else if (type === 6) {
      // Bubbly pink hearts.
      const hearts = [[56, 62, 27], [200, 62, 27], [128, 52, 23], [128, 194, 29], [62, 200, 19], [196, 200, 19]];
      for (const [hx, hy, hs] of hearts) {
        x.save();
        x.translate(4, 6);
        heartPath(x, hx, hy, hs);
        fillStroke(x, 'rgba(150,32,94,.25)');
        x.restore();
        heartPath(x, hx, hy, hs);
        fillStroke(x, 'rgba(255,245,250,.65)', 'rgba(164,43,104,.38)', 5);
        ell(x, hx - hs * 0.38, hy - hs * 0.34, hs * 0.18, hs * 0.11, -0.5, 'rgba(255,255,255,.9)');
      }
      for (const [dx, dy] of [[128, 126], [96, 136], [160, 136], [128, 255]]) {
        ell(x, dx, dy, 9, 9, 0, 'rgba(255,255,255,.48)');
      }
    }

    // Glossy top-left sheen.
    x.fillStyle = 'rgba(255,255,255,.13)';
    x.beginPath();
    x.ellipse(60, 12, 115, 52, -0.32, 0, TAU);
    x.fill();

    // Soft lower inner shadow.
    x.fillStyle = linear(x, 0, 164, 0, 256, [[0, 'rgba(40,17,78,0)'], [1, 'rgba(40,17,78,.24)']]);
    x.fillRect(0, 150, S, 106);
    x.restore();

    // Heavy ink outline, inner highlight and playful corner bolts.
    rrPath(x, 10, 10, 236, 236, 28);
    x.strokeStyle = OUT;
    x.lineWidth = 18;
    x.lineJoin = 'round';
    x.stroke();
    rrPath(x, 24, 24, 208, 208, 19);
    x.strokeStyle = 'rgba(255,255,255,.38)';
    x.lineWidth = 4;
    x.stroke();
    for (const [bx, by] of [[36, 36], [220, 36], [36, 220], [220, 220]]) {
      ell(x, bx, by, 4.5, 4.5, 0, 'rgba(43,33,72,.38)');
      ell(x, bx - 1, by - 1, 1.6, 1.6, 0, 'rgba(255,255,255,.8)');
    }
    return c;
  }

  function createWallTextures() {
    const textures = [null];
    for (let t = 1; t <= 6; t++) textures[t] = makeWallTexture(t);
    return textures;
  }

  /* ======================================================================
     FLOOR — two checker tiles, stored as raw Uint32 pixel arrays so the
     raycaster can splat hundreds of thousands of pixels per second.
     ====================================================================== */
  function makeFloorTile(kind) {
    const S = 128;
    const c = makeCanvas(S, S);
    const x = c.getContext('2d');
    const rnd = mulberry32(kind === 0 ? 1234 : 8765);

    x.fillStyle = kind === 0 ? '#ffe9bd' : '#ffc995';
    x.fillRect(0, 0, S, S);
    x.fillStyle = linear(x, 0, 0, S, S, [[0, 'rgba(255,255,255,.16)'], [0.55, 'rgba(255,255,255,0)'], [1, 'rgba(96,43,74,.09)']]);
    x.fillRect(0, 0, S, S);

    // Soft grout frame around each floor tile.
    x.strokeStyle = 'rgba(112,60,89,.24)';
    x.lineWidth = 5;
    rrPath(x, 2.5, 2.5, S - 5, S - 5, 13);
    x.stroke();
    x.strokeStyle = 'rgba(255,255,255,.36)';
    x.lineWidth = 2;
    x.beginPath();
    x.moveTo(12, 10);
    x.lineTo(S - 14, 10);
    x.moveTo(10, 12);
    x.lineTo(10, S - 14);
    x.stroke();

    // A few confetti sprinkles, kept away from the tile edges.
    const sprinkles = ['#ff6d9f', '#54d4e8', '#8a63ea', '#7fd654'];
    for (let i = 0; i < 9; i++) {
      const px = 22 + rnd() * 84;
      const py = 22 + rnd() * 84;
      const rad = 1.6 + rnd() * 2.3;
      x.globalAlpha = 0.3 + rnd() * 0.25;
      x.fillStyle = sprinkles[Math.floor(rnd() * sprinkles.length)];
      x.beginPath();
      x.ellipse(px, py, rad * 1.45, rad, rnd() * 3, 0, TAU);
      x.fill();
    }
    x.globalAlpha = 1;

    // Tiny central doodle so close-up floor tiles are not sterile.
    x.save();
    x.translate(64, 64);
    starPath(x, 0, 0, 11, 4.2, 4, 0);
    x.fillStyle = kind === 0 ? 'rgba(255,160,92,.26)' : 'rgba(255,248,226,.46)';
    x.fill();
    x.restore();

    const img = x.getImageData(0, 0, S, S);
    return { size: S, data: new Uint32Array(img.data.buffer.slice(0)) };
  }

  function createFloorTiles() {
    return [makeFloorTile(0), makeFloorTile(1)];
  }

  /* ======================================================================
     ENEMIES — hand-built with paths so every silhouette reads instantly.
     Puff (round pink), Zippy (lemon speedster), Chonk (blue bruiser),
     Lobber (lime spitter), King Gloop (crowned purple boss).
     ====================================================================== */
  function drawPuff(x, frame) {
    const bob = frame ? -5 : 2;
    ell(x, 128, 243, 79, 11, 0, 'rgba(33,20,66,.22)');
    x.save();
    x.translate(0, bob);

    // Stubby arms behind the body.
    x.save();
    x.translate(38, 156);
    x.rotate(frame ? -0.52 : 0.22);
    ell(x, 0, 0, 21, 31, 0, linear(x, 0, -30, 0, 30, [[0, '#ff86c1'], [1, '#e43c8b']]), OUT, 8);
    x.restore();
    x.save();
    x.translate(218, 156);
    x.rotate(frame ? -0.22 : 0.52);
    ell(x, 0, 0, 21, 31, 0, linear(x, 0, -30, 0, 30, [[0, '#ff86c1'], [1, '#e43c8b']]), OUT, 8);
    x.restore();

    // Feet.
    ell(x, 92, frame ? 216 : 225, 28, 15, -0.08, '#d42f80', OUT, 8);
    ell(x, 164, frame ? 225 : 216, 28, 15, 0.08, '#d42f80', OUT, 8);
    ell(x, 84, frame ? 211 : 220, 12, 5, -0.2, 'rgba(255,255,255,.28)');
    ell(x, 172, frame ? 220 : 211, 12, 5, 0.2, 'rgba(255,255,255,.28)');

    // Gummy body.
    x.beginPath();
    x.moveTo(128, 34);
    x.bezierCurveTo(187, 34, 223, 78, 223, 136);
    x.bezierCurveTo(223, 180, 194, 208, 166, 218);
    x.bezierCurveTo(148, 230, 108, 230, 90, 218);
    x.bezierCurveTo(62, 208, 33, 180, 33, 136);
    x.bezierCurveTo(33, 78, 69, 34, 128, 34);
    x.closePath();
    fillStroke(x, radial(x, 95, 92, 8, 170, [[0, '#ffd3eb'], [0.42, '#ff7db9'], [1, '#e83a8b']]), OUT, 10);

    // Glossy highlights.
    ell(x, 89, 88, 31, 17, -0.56, 'rgba(255,255,255,.55)');
    ell(x, 69, 119, 8, 10, 0.2, 'rgba(255,255,255,.35)');
    ell(x, 186, 198, 16, 6, -0.5, 'rgba(255,255,255,.14)');

    // Grumpy brows.
    x.strokeStyle = OUT;
    x.lineWidth = 10;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(77, 98);
    x.quadraticCurveTo(97, 95, 116, 109);
    x.moveTo(179, 98);
    x.quadraticCurveTo(159, 95, 140, 109);
    x.stroke();

    // Big shiny eyes.
    ell(x, 100, 130, 23, 27, 0, '#ffffff', OUT, 7);
    ell(x, 156, 130, 23, 27, 0, '#ffffff', OUT, 7);
    ell(x, 106, 135, 10.5, 12, 0, OUT);
    ell(x, 151, 135, 10.5, 12, 0, OUT);
    ell(x, 101, 130, 4.8, 5.2, 0, '#ffffff');
    ell(x, 146, 130, 4.8, 5.2, 0, '#ffffff');
    ell(x, 111, 142, 2.2, 2.2, 0, 'rgba(255,255,255,.65)');
    ell(x, 156, 142, 2.2, 2.2, 0, 'rgba(255,255,255,.65)');

    // Rosy cheeks.
    ell(x, 68, 161, 13, 8, -0.12, 'rgba(255,255,255,.25)');
    ell(x, 188, 161, 13, 8, 0.12, 'rgba(255,255,255,.25)');

    // Cheeky open grin + tiny fang.
    x.beginPath();
    x.moveTo(105, 160);
    x.quadraticCurveTo(128, 173, 151, 160);
    x.quadraticCurveTo(154, 190, 128, 194);
    x.quadraticCurveTo(102, 190, 105, 160);
    x.closePath();
    fillStroke(x, '#641340', OUT, 8);
    rrPath(x, 112, 163, 12, 11, 3);
    fillStroke(x, '#fff8ef', OUT, 3.5);
    rrPath(x, 132, 163, 12, 11, 3);
    fillStroke(x, '#fff8ef', OUT, 3.5);
    ell(x, 129, 186, 13, 7, 0, '#ff6c9b', OUT, 4);

    x.restore();
  }

  function drawZippy(x, frame) {
    const bob = frame ? -4 : 2;
    ell(x, 128, 244, 65, 11, 0, 'rgba(33,20,66,.22)');
    x.save();
    x.translate(128, 120 + bob);
    x.rotate(-0.1 + (frame ? 0.045 : -0.015));

    // Sprout leaves behind the lemon body.
    x.save();
    x.translate(0, -79);
    x.rotate(0.38);
    ell(x, 0, -13, 14, 24, 0, '#76dc58', OUT, 8);
    x.strokeStyle = 'rgba(40,112,46,.55)';
    x.lineWidth = 3.5;
    x.beginPath();
    x.moveTo(0, -31);
    x.lineTo(0, 3);
    x.stroke();
    x.restore();
    x.save();
    x.translate(4, -79);
    x.rotate(-0.55);
    ell(x, 0, -8, 12, 20, 0, '#9aec63', OUT, 8);
    x.strokeStyle = 'rgba(40,112,46,.5)';
    x.lineWidth = 3.5;
    x.beginPath();
    x.moveTo(0, -23);
    x.lineTo(0, 5);
    x.stroke();
    x.restore();

    // Skinny running legs.
    x.lineCap = 'round';
    x.strokeStyle = OUT;
    x.lineWidth = 19;
    x.beginPath();
    x.moveTo(-30, 78);
    x.quadraticCurveTo(-38, frame ? 86 : 92, -45, frame ? 94 : 103);
    x.moveTo(30, 78);
    x.quadraticCurveTo(38, 88, 44, frame ? 99 : 96);
    x.stroke();
    x.strokeStyle = '#ffb62f';
    x.lineWidth = 8;
    x.beginPath();
    x.moveTo(-30, 80);
    x.quadraticCurveTo(-38, frame ? 86 : 92, -45, frame ? 94 : 103);
    x.moveTo(30, 80);
    x.quadraticCurveTo(38, 88, 44, frame ? 99 : 96);
    x.stroke();

    // Bouncy cyan sneakers.
    ell(x, -49, frame ? 99 : 107, 28, 16, -0.16, '#3bcdf0', OUT, 8);
    ell(x, 48, frame ? 102 : 99, 28, 16, 0.16, '#3bcdf0', OUT, 8);
    ell(x, -57, frame ? 95 : 103, 12, 4.5, -0.2, 'rgba(255,255,255,.5)');
    ell(x, 40, frame ? 98 : 95, 12, 4.5, 0.2, 'rgba(255,255,255,.5)');
    x.strokeStyle = 'rgba(255,255,255,.75)';
    x.lineWidth = 4;
    x.beginPath();
    x.moveTo(-66, frame ? 107 : 115);
    x.lineTo(-37, frame ? 102 : 110);
    x.moveTo(33, frame ? 110 : 107);
    x.lineTo(62, frame ? 105 : 102);
    x.stroke();

    // Skinny arms: left one waves hello, right one trails behind.
    x.strokeStyle = OUT;
    x.lineWidth = 18;
    x.beginPath();
    x.moveTo(-67, -4);
    x.quadraticCurveTo(-96, 6, -103, frame ? -22 : -12);
    x.stroke();
    x.strokeStyle = '#ffc43d';
    x.lineWidth = 8;
    x.beginPath();
    x.moveTo(-67, -4);
    x.quadraticCurveTo(-96, 6, -103, frame ? -22 : -12);
    x.stroke();
    ell(x, frame ? -107 : -106, frame ? -31 : -21, 12, 12, 0, '#fff3bd', OUT, 7);

    x.strokeStyle = OUT;
    x.lineWidth = 18;
    x.beginPath();
    x.moveTo(67, 4);
    x.quadraticCurveTo(88, 24, 99, 18);
    x.stroke();
    x.strokeStyle = '#ffc43d';
    x.lineWidth = 8;
    x.beginPath();
    x.moveTo(67, 4);
    x.quadraticCurveTo(88, 24, 99, 18);
    x.stroke();
    ell(x, 103, 17, 12, 12, 0, '#fff3bd', OUT, 7);

    // Lemon body.
    x.beginPath();
    x.moveTo(0, -105);
    x.bezierCurveTo(42, -80, 83, -36, 82, 14);
    x.bezierCurveTo(80, 62, 44, 97, 0, 104);
    x.bezierCurveTo(-44, 97, -80, 62, -82, 14);
    x.bezierCurveTo(-83, -36, -42, -80, 0, -105);
    x.closePath();
    fillStroke(x, radial(x, -27, -36, 5, 150, [[0, '#fffab0'], [0.4, '#ffe34f'], [0.8, '#f9b72a'], [1, '#e99a1c']]), OUT, 10);
    ell(x, -33, -46, 20, 34, 0.35, 'rgba(255,255,255,.55)');
    ell(x, -51, -4, 7, 10, 0.1, 'rgba(255,255,255,.33)');
    ell(x, 48, 54, 8, 5, 0.5, 'rgba(255,122,44,.28)');
    ell(x, -51, 50, 6, 4, -0.4, 'rgba(255,122,44,.26)');
    ell(x, 46, -36, 5, 3.5, 0.2, 'rgba(255,122,44,.22)');

    // Excited eyes.
    x.strokeStyle = OUT;
    x.lineWidth = 9;
    x.beginPath();
    x.moveTo(-50, -31);
    x.quadraticCurveTo(-33, -42, -12, -32);
    x.moveTo(52, -31);
    x.quadraticCurveTo(35, -42, 14, -32);
    x.stroke();
    ell(x, -29, -8, 21, 25, 0, '#ffffff', OUT, 7);
    ell(x, 30, -8, 21, 25, 0, '#ffffff', OUT, 7);
    ell(x, -24, -4, 10, 12, 0, OUT);
    ell(x, 25, -4, 10, 12, 0, OUT);
    ell(x, -29, -10, 4.4, 5, 0, '#ffffff');
    ell(x, 20, -10, 4.4, 5, 0, '#ffffff');
    ell(x, -55, 24, 11, 7, -0.2, 'rgba(255,108,80,.38)');
    ell(x, 55, 24, 11, 7, 0.2, 'rgba(255,108,80,.38)');

    // Sugary citrus grin.
    x.beginPath();
    x.moveTo(-37, 29);
    x.quadraticCurveTo(-3, 45, 37, 26);
    x.quadraticCurveTo(28, 68, -2, 69);
    x.quadraticCurveTo(-27, 67, -37, 29);
    x.closePath();
    fillStroke(x, '#752444', OUT, 8);
    ell(x, -2, 60, 16, 8, 0, '#ff7b96', OUT, 4);
    rrPath(x, -27, 34, 20, 12, 4);
    fillStroke(x, '#fff8ef', OUT, 3.5);
    rrPath(x, 3, 34, 22, 12, 4);
    fillStroke(x, '#fff8ef', OUT, 3.5);

    x.restore();
  }

  function drawChonk(x, frame) {
    const bob = frame ? -3 : 2;
    ell(x, 160, 304, 102, 14, 0, 'rgba(33,20,66,.24)');
    x.save();
    x.translate(0, bob);

    // Horns behind the head.
    x.beginPath();
    x.moveTo(79, 87);
    x.quadraticCurveTo(78, 45, 88, 31);
    x.quadraticCurveTo(102, 34, 127, 72);
    x.closePath();
    fillStroke(x, linear(x, 78, 32, 114, 84, [[0, '#fff59a'], [1, '#ffc63d']]), OUT, 10);
    x.beginPath();
    x.moveTo(241, 87);
    x.quadraticCurveTo(242, 45, 232, 31);
    x.quadraticCurveTo(218, 34, 193, 72);
    x.closePath();
    fillStroke(x, linear(x, 242, 32, 206, 84, [[0, '#fff59a'], [1, '#ffc63d']]), OUT, 10);

    // Big bruiser fists.
    ell(x, 47, 181, 35, 42, -0.16, linear(x, 25, 140, 72, 225, [[0, '#a5d8ff'], [0.55, '#5f95f5'], [1, '#3e60d4']]), OUT, 11);
    ell(x, 273, 181, 35, 42, 0.16, linear(x, 248, 140, 295, 225, [[0, '#a5d8ff'], [0.55, '#5f95f5'], [1, '#3e60d4']]), OUT, 11);
    x.strokeStyle = 'rgba(36,45,126,.55)';
    x.lineWidth = 5;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(31, 188);
    x.lineTo(52, 191);
    x.moveTo(63, 185);
    x.lineTo(67, 205);
    x.moveTo(289, 188);
    x.lineTo(268, 191);
    x.moveTo(257, 185);
    x.lineTo(253, 205);
    x.stroke();
    ell(x, 33, 161, 11, 15, -0.4, 'rgba(255,255,255,.3)');
    ell(x, 287, 161, 11, 15, 0.4, 'rgba(255,255,255,.3)');

    // Clompy feet.
    ell(x, 110, 278, 36, 21, 0, '#334eb8', OUT, 10);
    ell(x, 210, 278, 36, 21, 0, '#334eb8', OUT, 10);
    ell(x, 97, 273, 14, 6, -0.1, 'rgba(255,255,255,.22)');
    ell(x, 223, 273, 14, 6, 0.1, 'rgba(255,255,255,.22)');

    // Chunky rounded-square body.
    x.beginPath();
    x.moveTo(160, 52);
    x.bezierCurveTo(212, 52, 250, 78, 254, 132);
    x.bezierCurveTo(263, 168, 261, 212, 242, 238);
    x.bezierCurveTo(224, 263, 198, 268, 160, 268);
    x.bezierCurveTo(122, 268, 96, 263, 78, 238);
    x.bezierCurveTo(59, 212, 57, 168, 66, 132);
    x.bezierCurveTo(70, 78, 108, 52, 160, 52);
    x.closePath();
    fillStroke(x, radial(x, 123, 109, 8, 200, [[0, '#c4e7ff'], [0.36, '#72a6f9'], [0.75, '#4c77e6'], [1, '#3956c4']]), OUT, 11);
    ell(x, 112, 99, 31, 17, -0.58, 'rgba(255,255,255,.48)');
    ell(x, 91, 132, 8, 12, -0.18, 'rgba(255,255,255,.3)');
    ell(x, 223, 197, 13, 7, -0.5, 'rgba(255,255,255,.13)');

    // Dense eyebrows.
    x.strokeStyle = OUT;
    x.lineWidth = 13;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(94, 109);
    x.lineTo(140, 124);
    x.moveTo(226, 109);
    x.lineTo(180, 124);
    x.stroke();

    // Small determined eyes.
    ell(x, 126, 140, 23, 26, 0, '#ffffff', OUT, 8);
    ell(x, 194, 140, 23, 26, 0, '#ffffff', OUT, 8);
    ell(x, 131, 146, 11.5, 13, 0, OUT);
    ell(x, 189, 146, 11.5, 13, 0, OUT);
    ell(x, 126, 140, 5, 5.5, 0, '#ffffff');
    ell(x, 184, 140, 5, 5.5, 0, '#ffffff');
    ell(x, 137, 153, 2.2, 2.2, 0, 'rgba(255,255,255,.6)');
    ell(x, 195, 153, 2.2, 2.2, 0, 'rgba(255,255,255,.6)');

    // Snout and underbite jaw.
    ell(x, 160, 163, 20, 13, 0, '#9fcaff', OUT, 6);
    ell(x, 153, 164, 3.4, 4.5, 0, OUT);
    ell(x, 167, 164, 3.4, 4.5, 0, OUT);
    x.beginPath();
    x.moveTo(82, 186);
    x.quadraticCurveTo(160, 169, 238, 186);
    x.lineTo(235, 218);
    x.quadraticCurveTo(229, 248, 196, 249);
    x.lineTo(124, 249);
    x.quadraticCurveTo(91, 248, 85, 218);
    x.closePath();
    fillStroke(x, linear(x, 0, 176, 0, 250, [[0, '#effaff'], [1, '#a9d1ff']]), OUT, 10);
    ell(x, 121, 199, 18, 5, 0.1, 'rgba(255,255,255,.5)');
    x.strokeStyle = 'rgba(43,33,72,.4)';
    x.lineWidth = 5;
    x.beginPath();
    x.moveTo(98, 210);
    x.quadraticCurveTo(160, 222, 222, 210);
    x.stroke();
    // Upturned tusks.
    x.beginPath();
    x.moveTo(106, 198);
    x.lineTo(121, 164);
    x.lineTo(135, 198);
    x.closePath();
    fillStroke(x, '#fffdf6', OUT, 8);
    x.beginPath();
    x.moveTo(185, 198);
    x.lineTo(199, 164);
    x.lineTo(214, 198);
    x.closePath();
    fillStroke(x, '#fffdf6', OUT, 8);
    ell(x, 180, 235, 15, 5, -0.1, 'rgba(75,119,230,.3)');

    x.restore();
  }

  function drawLobber(x, frame) {
    const bob = frame ? -4 : 2;
    ell(x, 144, 285, 86, 12, 0, 'rgba(33,20,66,.24)');
    x.save();
    x.translate(0, bob);

    // Leaf on a curly stalk.
    x.strokeStyle = OUT;
    x.lineWidth = 18;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(162, 62);
    x.quadraticCurveTo(176, 38, 194, 32);
    x.stroke();
    x.strokeStyle = '#78d957';
    x.lineWidth = 7;
    x.beginPath();
    x.moveTo(162, 62);
    x.quadraticCurveTo(176, 38, 194, 32);
    x.stroke();
    x.save();
    x.translate(194, 32);
    x.rotate(0.34);
    ell(x, 8, -4, 23, 12, 0, '#9aec63', OUT, 8);
    x.strokeStyle = 'rgba(40,112,46,.5)';
    x.lineWidth = 3.5;
    x.beginPath();
    x.moveTo(-6, -1);
    x.lineTo(22, -7);
    x.stroke();
    x.restore();

    // Stubby arms.
    x.save();
    x.translate(48, 184);
    x.rotate(0.56);
    ell(x, 0, 0, 21, 34, 0, linear(x, 0, -32, 0, 32, [[0, '#c6f68e'], [1, '#5bc449']]), OUT, 9);
    x.restore();
    x.save();
    x.translate(240, 184);
    x.rotate(-0.56);
    ell(x, 0, 0, 21, 34, 0, linear(x, 0, -32, 0, 32, [[0, '#c6f68e'], [1, '#5bc449']]), OUT, 9);
    x.restore();

    // Pear-shaped lime body.
    x.beginPath();
    x.moveTo(144, 40);
    x.bezierCurveTo(190, 40, 212, 76, 216, 124);
    x.bezierCurveTo(223, 168, 250, 194, 248, 232);
    x.bezierCurveTo(246, 270, 192, 290, 144, 290);
    x.bezierCurveTo(96, 290, 42, 270, 40, 232);
    x.bezierCurveTo(38, 194, 65, 168, 72, 124);
    x.bezierCurveTo(76, 76, 98, 40, 144, 40);
    x.closePath();
    fillStroke(x, radial(x, 104, 104, 8, 190, [[0, '#e0ffb5'], [0.38, '#94e665'], [0.76, '#4fc34b'], [1, '#288b4c']]), OUT, 10);
    ell(x, 93, 112, 24, 15, -0.56, 'rgba(255,255,255,.42)');
    ell(x, 70, 166, 8, 11, -0.18, 'rgba(255,255,255,.27)');

    // Sour warts.
    for (const [sx, sy, rx, ry] of [[78, 206, 10, 7], [92, 246, 8, 6], [220, 160, 8, 6], [212, 240, 9, 6], [68, 148, 6, 5]]) {
      ell(x, sx, sy, rx, ry, 0.3, 'rgba(255,217,92,.62)', 'rgba(122,104,39,.34)', 3.5);
    }

    // Purple beret.
    x.beginPath();
    x.moveTo(82, 97);
    x.quadraticCurveTo(89, 44, 144, 38);
    x.quadraticCurveTo(180, 37, 193, 65);
    x.quadraticCurveTo(155, 61, 121, 88);
    x.quadraticCurveTo(101, 104, 82, 97);
    x.closePath();
    fillStroke(x, linear(x, 91, 43, 170, 88, [[0, '#ca9fff'], [0.55, '#9b6df0'], [1, '#7644d4']]), OUT, 9);
    x.strokeStyle = 'rgba(255,255,255,.32)';
    x.lineWidth = 5;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(108, 65);
    x.quadraticCurveTo(137, 46, 165, 53);
    x.stroke();
    ell(x, 145, 40, 8, 8, 0, '#b48bff', OUT, 7);

    // Mismatched eyes.
    x.strokeStyle = OUT;
    x.lineWidth = 11;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(83, 111);
    x.quadraticCurveTo(102, 100, 127, 118);
    x.moveTo(204, 99);
    x.quadraticCurveTo(188, 99, 164, 116);
    x.stroke();
    ell(x, 111, 140, 25, 29, 0, '#ffffff', OUT, 8);
    ell(x, 177, 134, 20, 24, 0, '#ffffff', OUT, 8);
    ell(x, 117, 147, 12, 14, 0, OUT);
    ell(x, 172, 140, 10, 12, 0, OUT);
    ell(x, 111, 140, 5, 5.6, 0, '#ffffff');
    ell(x, 167, 134, 4.4, 5, 0, '#ffffff');
    ell(x, 129, 155, 2.3, 2.3, 0, 'rgba(255,255,255,.65)');
    ell(x, 181, 149, 2, 2, 0, 'rgba(255,255,255,.65)');

    // Spit-cannon mouth.
    ell(x, 146, 228, 47, 45, 0, radial(x, 129, 208, 5, 72, [[0, '#d9ffa7'], [0.5, '#86de59'], [1, '#3da54a']]), OUT, 10);
    ell(x, 146, frame ? 232 : 234, frame ? 29 : 25, frame ? 32 : 27, 0, frame ? '#c48cff' : '#1d3c34', OUT, 8);
    ell(x, frame ? 154 : 152, frame ? 243 : 243, 10, 6, -0.2, frame ? 'rgba(255,255,255,.55)' : '#a6ff58', OUT, 3.5);
    x.strokeStyle = 'rgba(255,255,255,.55)';
    x.lineWidth = 6;
    x.lineCap = 'round';
    x.beginPath();
    x.arc(146, 225, 38, Math.PI * 1.08, Math.PI * 1.42);
    x.stroke();
    if (frame) {
      ell(x, 179, 205, 7, 9, 0.3, '#d3b0ff', OUT, 4);
    } else {
      x.strokeStyle = '#74d24e';
      x.lineWidth = 8;
      x.beginPath();
      x.moveTo(166, 257);
      x.quadraticCurveTo(170, 271, 165, 279);
      x.stroke();
    }

    x.restore();
  }

  function drawBoss(x, frame) {
    const bob = frame ? -4 : 2;
    ell(x, 200, 385, 150, 16, 0, 'rgba(33,20,66,.26)');
    x.save();
    x.translate(0, bob);

    // Heavy royal fists.
    x.save();
    x.translate(76, 284);
    x.rotate(frame ? 0.24 : 0.4);
    ell(x, 0, 0, 43, 50, 0, linear(x, -30, -48, 28, 48, [[0, '#c193ff'], [0.55, '#925af0'], [1, '#6334bf']]), OUT, 12);
    x.strokeStyle = 'rgba(48,22,108,.55)';
    x.lineWidth = 6;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(-21, 10);
    x.lineTo(-2, 15);
    x.moveTo(9, 4);
    x.lineTo(14, 25);
    x.stroke();
    ell(x, -15, -22, 13, 19, -0.35, 'rgba(255,255,255,.22)');
    x.restore();
    x.save();
    x.translate(324, 284);
    x.rotate(frame ? -0.24 : -0.4);
    ell(x, 0, 0, 43, 50, 0, linear(x, 30, -48, -28, 48, [[0, '#c193ff'], [0.55, '#925af0'], [1, '#6334bf']]), OUT, 12);
    x.strokeStyle = 'rgba(48,22,108,.55)';
    x.lineWidth = 6;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(21, 10);
    x.lineTo(2, 15);
    x.moveTo(-9, 4);
    x.lineTo(-14, 25);
    x.stroke();
    ell(x, 15, -22, 13, 19, 0.35, 'rgba(255,255,255,.22)');
    x.restore();

    // Feet.
    ell(x, 140, 368, 47, 23, 0, '#492498', OUT, 11);
    ell(x, 260, 368, 47, 23, 0, '#492498', OUT, 11);
    ell(x, 124, 360, 16, 6, -0.1, 'rgba(255,255,255,.2)');
    ell(x, 276, 360, 16, 6, 0.1, 'rgba(255,255,255,.2)');

    // Globulous royal body.
    x.beginPath();
    x.moveTo(200, 92);
    x.bezierCurveTo(273, 92, 334, 146, 342, 224);
    x.bezierCurveTo(350, 286, 327, 344, 278, 361);
    x.bezierCurveTo(269, 392, 131, 392, 122, 361);
    x.bezierCurveTo(73, 344, 50, 286, 58, 224);
    x.bezierCurveTo(66, 146, 127, 92, 200, 92);
    x.closePath();
    fillStroke(x, radial(x, 137, 165, 10, 310, [[0, '#edd5ff'], [0.32, '#ba8bff'], [0.64, '#8a55eb'], [0.88, '#6535c4'], [1, '#4a229e']]), OUT, 13);
    ell(x, 126, 184, 37, 22, -0.62, 'rgba(255,255,255,.28)');
    ell(x, 90, 234, 10, 16, -0.25, 'rgba(255,255,255,.18)');
    ell(x, 316, 300, 14, 8, -0.55, 'rgba(255,255,255,.13)');
    for (const [sx, sy, rx, ry] of [[88, 322, 13, 9], [307, 340, 12, 8], [110, 360, 9, 6], [286, 208, 8, 5]]) {
      ell(x, sx, sy, rx, ry, 0.2, 'rgba(74,34,150,.36)');
    }

    // Crown — big, silly, unmissable.
    x.beginPath();
    x.moveTo(124, 124);
    x.lineTo(112, 47);
    x.quadraticCurveTo(111, 35, 122, 42);
    x.lineTo(154, 69);
    x.lineTo(172, 24);
    x.quadraticCurveTo(177, 12, 183, 24);
    x.lineTo(203, 63);
    x.lineTo(227, 24);
    x.quadraticCurveTo(233, 13, 238, 26);
    x.lineTo(252, 71);
    x.lineTo(282, 44);
    x.quadraticCurveTo(292, 36, 290, 49);
    x.lineTo(278, 124);
    x.closePath();
    fillStroke(x, linear(x, 0, 20, 0, 124, [[0, '#fff5a1'], [0.45, '#ffd94f'], [1, '#f5a623']]), OUT, 12);
    x.strokeStyle = 'rgba(255,255,255,.48)';
    x.lineWidth = 6;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(130, 58);
    x.lineTo(134, 95);
    x.moveTo(229, 39);
    x.lineTo(238, 94);
    x.stroke();
    ell(x, 177, 26, 9, 9, 0, '#ff6b9f', OUT, 6);
    ell(x, 233, 26, 9, 9, 0, '#64e4ff', OUT, 6);
    ell(x, 119, 43, 8, 8, 0, '#b9f56a', OUT, 6);
    ell(x, 286, 45, 8, 8, 0, '#ff8b5f', OUT, 6);
    rrPath(x, 117, 100, 166, 38, 16);
    fillStroke(x, linear(x, 0, 100, 0, 138, [[0, '#ffe875'], [1, '#ffb52d']]), OUT, 11);
    ell(x, 144, 119, 10, 12, 0, '#ff5b93', OUT, 5);
    ell(x, 200, 119, 13, 15, 0, '#58e4ff', OUT, 5);
    ell(x, 256, 119, 10, 12, 0, '#a9ee66', OUT, 5);
    ell(x, 197, 114, 4, 5, 0, 'rgba(255,255,255,.8)');
    ell(x, 141, 115, 3, 4, 0, 'rgba(255,255,255,.8)');
    ell(x, 253, 115, 3, 4, 0, 'rgba(255,255,255,.8)');

    // Furious brows.
    x.strokeStyle = OUT;
    x.lineWidth = 21;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(128, 167);
    x.quadraticCurveTo(155, 150, 184, 170);
    x.moveTo(272, 167);
    x.quadraticCurveTo(245, 150, 216, 170);
    x.stroke();
    x.strokeStyle = '#6333b6';
    x.lineWidth = 10;
    x.beginPath();
    x.moveTo(130, 166);
    x.quadraticCurveTo(155, 153, 181, 169);
    x.moveTo(270, 166);
    x.quadraticCurveTo(245, 153, 219, 169);
    x.stroke();

    // Eyes with purple irises.
    ell(x, 161, 196, 27, 31, 0, '#ffffff', OUT, 8);
    ell(x, 239, 196, 27, 31, 0, '#ffffff', OUT, 8);
    ell(x, 169, 201, 15, 17, 0, '#6d38c9', OUT, 4);
    ell(x, 232, 201, 15, 17, 0, '#6d38c9', OUT, 4);
    ell(x, 170, 202, 8, 9.5, 0, OUT);
    ell(x, 231, 202, 8, 9.5, 0, OUT);
    ell(x, 163, 195, 5, 6, 0, '#ffffff');
    ell(x, 226, 195, 5, 6, 0, '#ffffff');
    ell(x, 167, 221, 11, 5, 0, 'rgba(84,40,160,.22)');
    ell(x, 233, 221, 11, 5, 0, 'rgba(84,40,160,.22)');

    // Nose and theatrical handlebar moustache.
    ell(x, 200, 224, 23, 18, 0, linear(x, 188, 208, 212, 242, [[0, '#b186ff'], [1, '#7c4bd9']]), OUT, 8);
    ell(x, 191, 217, 8, 4, -0.4, 'rgba(255,255,255,.48)');
    fillStroke(x, '#452481', OUT, 9);
    // Left curl.
    x.beginPath();
    x.moveTo(201, 243);
    x.bezierCurveTo(180, 226, 150, 228, 128, 240);
    x.bezierCurveTo(104, 254, 86, 243, 84, 218);
    x.bezierCurveTo(100, 238, 113, 230, 132, 216);
    x.bezierCurveTo(158, 198, 188, 210, 204, 233);
    x.closePath();
    fillStroke(x, '#452481', OUT, 9);
    // Right curl.
    x.beginPath();
    x.moveTo(199, 243);
    x.bezierCurveTo(220, 226, 250, 228, 272, 240);
    x.bezierCurveTo(296, 254, 314, 243, 316, 218);
    x.bezierCurveTo(300, 238, 287, 230, 268, 216);
    x.bezierCurveTo(242, 198, 212, 210, 196, 233);
    x.closePath();
    fillStroke(x, '#452481', OUT, 9);
    x.strokeStyle = '#8759d6';
    x.lineWidth = 5;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(95, 228);
    x.quadraticCurveTo(120, 238, 148, 221);
    x.moveTo(305, 228);
    x.quadraticCurveTo(280, 238, 252, 221);
    x.stroke();

    // Huge laughing maw.
    x.beginPath();
    x.moveTo(155, 266);
    x.quadraticCurveTo(200, 282, 245, 266);
    x.quadraticCurveTo(241, 310, 200, 322);
    x.quadraticCurveTo(159, 310, 155, 266);
    x.closePath();
    fillStroke(x, frame ? '#371a4e' : '#291538', OUT, 9);
    ell(x, 200, 311, frame ? 31 : 27, 12, 0, '#ff70ae', OUT, 6);
    rrPath(x, 217, 273, 17, 14, 4);
    fillStroke(x, '#ffe26c', OUT, 4);
    rrPath(x, 166, 274, 13, 11, 3);
    fillStroke(x, '#fff8ef', OUT, 3.5);

    // Angry little highlights.
    ell(x, 108, 248, 17, 9, -0.2, 'rgba(255,128,190,.24)');
    ell(x, 292, 248, 17, 9, 0.2, 'rgba(255,128,190,.24)');

    x.restore();
  }

  function makeFlashSprite(src) {
    const c = makeCanvas(src.width, src.height);
    const x = c.getContext('2d');
    x.drawImage(src, 0, 0);
    x.globalCompositeOperation = 'source-atop';
    x.fillStyle = '#fffaf0';
    x.fillRect(0, 0, c.width, c.height);
    return c;
  }

  function createEnemySprites() {
    const painters = { puff: drawPuff, zippy: drawZippy, chonk: drawChonk, lobber: drawLobber, boss: drawBoss };
    const dims = { puff: [256, 256], zippy: [256, 256], chonk: [320, 320], lobber: [288, 300], boss: [400, 400] };
    const sprites = {};
    for (const key of Object.keys(painters)) {
      const frames = [];
      const flashFrames = [];
      for (let f = 0; f < 2; f++) {
        const c = makeCanvas(dims[key][0], dims[key][1]);
        const x = c.getContext('2d');
        x.lineJoin = 'round';
        x.lineCap = 'round';
        painters[key](x, f);
        frames.push(c);
        flashFrames.push(makeFlashSprite(c));
      }
      sprites[key] = { frames, flashFrames };
    }
    return sprites;
  }

  /* ======================================================================
     PICKUPS / PROJECTILES
     ====================================================================== */
  function makeHeartSprite() {
    const c = makeCanvas(128, 128);
    const x = c.getContext('2d');
    x.lineJoin = 'round';
    ell(x, 64, 113, 27, 6, 0, 'rgba(33,20,66,.22)');
    x.save();
    x.translate(0, 3);
    heartPath(x, 67, 62, 39);
    fillStroke(x, 'rgba(43,33,72,.25)');
    x.restore();
    heartPath(x, 64, 58, 38);
    fillStroke(x, linear(x, 25, 25, 95, 100, [[0, '#ff9eb2'], [0.45, '#ff5487'], [1, '#e92f68']]), OUT, 9);
    ell(x, 47, 42, 10, 6, -0.62, 'rgba(255,255,255,.7)');
    ell(x, 36, 56, 4, 5.5, 0.1, 'rgba(255,255,255,.4)');
    ell(x, 86, 82, 9, 4, -0.5, 'rgba(255,255,255,.16)');
    starPath(x, 105, 24, 9, 3.2, 4, 0);
    fillStroke(x, '#fff3a4', OUT, 3.5);
    starPath(x, 20, 87, 7, 2.6, 4, 0);
    fillStroke(x, '#fff3a4', OUT, 3.5);
    return c;
  }

  function makeGlobSprite(colors) {
    const c = makeCanvas(96, 96);
    const x = c.getContext('2d');
    x.lineJoin = 'round';
    ell(x, 48, 49, 29, 29, 0, 'rgba(33,20,66,.2)');
    // Drippy tail.
    x.beginPath();
    x.moveTo(25, 60);
    x.quadraticCurveTo(39, 72, 36, 85);
    x.quadraticCurveTo(47, 81, 50, 68);
    x.closePath();
    fillStroke(x, colors[2], OUT, 7);
    ell(x, 48, 47, 30, 30, 0, radial(x, 38, 35, 3, 45, [[0, colors[0]], [0.55, colors[1]], [1, colors[2]]]), OUT, 8);
    ell(x, 38, 35, 10, 7, -0.55, 'rgba(255,255,255,.72)');
    ell(x, 57, 59, 8, 4, -0.4, 'rgba(255,255,255,.22)');
    ell(x, 30, 34, 3.3, 3.3, 0, 'rgba(255,255,255,.6)');
    ell(x, 66, 52, 4, 4, 0, 'rgba(255,255,255,.28)');
    return c;
  }

  function createProjectileSprites() {
    return {
      lime: makeGlobSprite(['#edffb2', '#9af251', '#3eb640']),
      purple: makeGlobSprite(['#eed7ff', '#b17aff', '#6939cb']),
      pink: makeGlobSprite(['#ffe0ed', '#ff88b7', '#e44683'])
    };
  }

  /* ======================================================================
     FIRST-PERSON BLASTER — the "Rainbow Splasher MK-I".
     Painted directly in screen space so it stays razor sharp at every size.
     Local art space is roughly 0..600 × 0..455; the muzzle sits near (48,186).
     ====================================================================== */
  const BLASTER_MUZZLE = { x: 46, y: 185 };

  function drawBlaster(x, time, opts) {
    opts = opts || {};
    const flash = opts.flash || 0;
    const seed = opts.flashSeed || 0;

    // Soft drop shadow under the whole toy.
    x.save();
    x.globalAlpha = 0.18;
    ell(x, 392, 398, 172, 48, -0.14, '#150c36');
    x.restore();

    // ---- Grip (drawn first, tucked behind the body) ----
    x.beginPath();
    x.moveTo(396, 288);
    x.lineTo(476, 294);
    x.quadraticCurveTo(508, 342, 524, 448);
    x.lineTo(416, 448);
    x.quadraticCurveTo(403, 372, 378, 326);
    x.closePath();
    fillStroke(x, linear(x, 392, 294, 502, 448, [[0, '#4b6fc8'], [0.45, '#334a9f'], [0.82, '#253576'], [1, '#1c2960']]), OUT, 12);
    x.save();
    x.beginPath();
    x.moveTo(396, 288);
    x.lineTo(476, 294);
    x.quadraticCurveTo(508, 342, 524, 448);
    x.lineTo(416, 448);
    x.quadraticCurveTo(403, 372, 378, 326);
    x.closePath();
    x.clip();
    x.strokeStyle = 'rgba(190,220,255,.2)';
    x.lineWidth = 8;
    x.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const gy = 342 + i * 23;
      x.beginPath();
      x.moveTo(414 + i * 10, gy);
      x.lineTo(497 + i * 12, gy - 7);
      x.stroke();
    }
    // Warm bounce light from the body.
    x.fillStyle = linear(x, 380, 280, 455, 360, [[0, 'rgba(255,158,84,.48)'], [1, 'rgba(255,158,84,0)']]);
    x.fillRect(372, 278, 130, 96);
    x.restore();
    // Butt cap stripe.
    x.save();
    x.translate(470, 426);
    x.rotate(-0.11);
    rrPath(x, -51, -15, 102, 31, 12);
    fillStroke(x, linear(x, 0, -15, 0, 16, [[0, '#fff08a'], [0.5, '#ffd54f'], [1, '#ffb334']]), OUT, 10);
    x.strokeStyle = 'rgba(255,255,255,.6)';
    x.lineWidth = 5;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(-30, -5);
    x.lineTo(22, -5);
    x.stroke();
    x.restore();

    // ---- Pressure tank: a glass orb full of pink paint-bubbles ----
    const tankX = 454;
    const tankY = 150;
    ell(x, tankX, tankY, 64, 64, 0, '#fff7e8', OUT, 12);
    x.save();
    x.beginPath();
    x.arc(tankX, tankY, 58, 0, TAU);
    x.clip();
    const slosh = Math.sin(time * 2.2) * 4.5;
    x.beginPath();
    x.moveTo(384, 164 + slosh);
    x.quadraticCurveTo(418, 150 + slosh, 452, 164 + slosh);
    x.quadraticCurveTo(485, 177 + slosh, 524, 160 + slosh);
    x.lineTo(526, 226);
    x.lineTo(382, 226);
    x.closePath();
    fillStroke(x, linear(x, 0, 160 + slosh, 0, 218, [[0, '#ffa1ce'], [0.5, '#ff5fa2'], [1, '#d93687']]));
    x.strokeStyle = 'rgba(255,255,255,.64)';
    x.lineWidth = 5;
    x.beginPath();
    x.moveTo(399, 175 + slosh);
    x.quadraticCurveTo(426, 165 + slosh, 454, 175 + slosh);
    x.quadraticCurveTo(479, 183 + slosh, 500, 174 + slosh);
    x.stroke();
    // Floating bubbles.
    for (let i = 0; i < 5; i++) {
      const bubbleLife = (time * 0.34 + i * 0.21) % 1;
      const bx = 414 + i * 18 + Math.sin(time * 2.2 + i * 1.7) * 4;
      const by = 208 - bubbleLife * 38;
      const br = 3.2 + (i % 3) * 1.3;
      ell(x, bx, by, br, br, 0, 'rgba(255,255,255,.45)');
    }
    // Glass gleam in the empty top part.
    ell(x, 424, 122, 15, 24, -0.62, 'rgba(255,255,255,.62)');
    ell(x, 405, 138, 5, 8, -0.3, 'rgba(255,255,255,.4)');
    x.restore();
    ell(x, tankX, tankY, 64, 64, 0, null, OUT, 12);
    // Tank valve and little handle.
    rrPath(x, 436, 71, 36, 29, 10);
    fillStroke(x, linear(x, 0, 71, 0, 100, [[0, '#fff18b'], [1, '#ffb42f']]), OUT, 9);
    rrPath(x, 427, 62, 54, 16, 8);
    fillStroke(x, '#fff3b8', OUT, 8);
    ell(x, 445, 84, 5, 9, 0, 'rgba(255,255,255,.55)');

    // Hose connecting tank and body.
    strokeCurve(x, [[404, 188], [378, 192], [368, 215], [396, 240]], OUT, 25);
    strokeCurve(x, [[404, 188], [378, 192], [368, 215], [396, 240]], '#54d8f2', 12);
    strokeCurve(x, [[397, 190], [378, 199], [375, 214], [392, 227]], 'rgba(255,255,255,.35)', 4);

    // ---- Long turquoise barrel ----
    x.beginPath();
    x.moveTo(333, 226);
    x.lineTo(91, 169);
    x.quadraticCurveTo(57, 178, 77, 222);
    x.lineTo(317, 284);
    x.closePath();
    fillStroke(x, linear(x, 104, 164, 298, 280, [[0, '#b9f6ff'], [0.3, '#6ae0f5'], [0.7, '#2eb5e5'], [1, '#168fca']]), OUT, 12);
    // Barrel highlight and seam.
    x.strokeStyle = 'rgba(255,255,255,.48)';
    x.lineWidth = 6;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(303, 235);
    x.lineTo(122, 187);
    x.stroke();
    x.strokeStyle = 'rgba(11,89,141,.36)';
    x.lineWidth = 4;
    x.beginPath();
    x.moveTo(310, 270);
    x.lineTo(112, 215);
    x.stroke();

    // Chunky stripe bands around the barrel.
    const band = function (tt, colour) {
      const ux = -0.97;
      const uy = -0.242;
      const px = 0.242;
      const py = -0.97;
      const cx = 324 + ux * 250 * tt;
      const cy = 255 + uy * 250 * tt;
      x.beginPath();
      x.moveTo(cx - ux * 9 + px * 31, cy - uy * 9 + py * 31);
      x.lineTo(cx + ux * 9 + px * 31, cy + uy * 9 + py * 31);
      x.lineTo(cx + ux * 9 - px * 31, cy + uy * 9 - py * 31);
      x.lineTo(cx - ux * 9 - px * 31, cy - uy * 9 - py * 31);
      x.closePath();
      fillStroke(x, colour, OUT, 7);
    };
    band(0.25, linear(x, 230, 200, 290, 280, [[0, '#fff18e'], [1, '#ffc23d']]));
    band(0.62, linear(x, 150, 190, 210, 260, [[0, '#ff9d84'], [1, '#ff5f55']]));
    // White stripe near the nose.
    band(0.8, '#fff8e8');

    // Cute star decal on the barrel.
    x.save();
    x.translate(232, 223);
    x.rotate(0.25);
    starPath(x, 3, 4, 20, 7, 5, 0);
    fillStroke(x, 'rgba(43,33,72,.35)');
    starPath(x, 0, 0, 20, 7, 5, 0);
    fillStroke(x, '#fff7d9', OUT, 5);
    x.restore();

    // Yellow sight fin.
    x.beginPath();
    x.moveTo(235, 211);
    x.quadraticCurveTo(241, 181, 260, 170);
    x.quadraticCurveTo(277, 176, 283, 204);
    x.closePath();
    fillStroke(x, linear(x, 250, 167, 270, 210, [[0, '#fff49a'], [1, '#ffc03a']]), OUT, 9);
    x.strokeStyle = 'rgba(255,255,255,.55)';
    x.lineWidth = 5;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(253, 194);
    x.quadraticCurveTo(258, 183, 266, 180);
    x.stroke();

    // ---- Chunky muzzle brake ----
    x.save();
    x.translate(84, 195);
    x.rotate(0.245);
    rrPath(x, -35, -40, 62, 80, 20);
    fillStroke(x, linear(x, 0, -40, 0, 41, [[0, '#ffc457'], [0.45, '#ff8a46'], [1, '#ea5540']]), OUT, 12);
    // Side slot and highlight.
    rrPath(x, -8, -34, 24, 68, 9);
    fillStroke(x, 'rgba(255,244,205,.28)', 'rgba(43,33,72,.35)', 5);
    rrPath(x, -23, -29, 9, 34, 4.5);
    fillStroke(x, 'rgba(255,255,255,.58)');
    // Bore hole peeking around the nose.
    ell(x, -35, 1, 11, 30, 0, '#30204f', OUT, 7);
    ell(x, -38, -7, 3.5, 10, 0.1, 'rgba(255,255,255,.25)');
    x.restore();

    // ---- Rounded toy-like receiver body ----
    x.beginPath();
    x.moveTo(294, 254);
    x.bezierCurveTo(294, 221, 323, 203, 357, 203);
    x.lineTo(489, 202);
    x.bezierCurveTo(535, 202, 568, 229, 562, 276);
    x.lineTo(554, 318);
    x.bezierCurveTo(549, 349, 520, 361, 486, 353);
    x.lineTo(328, 316);
    x.bezierCurveTo(300, 310, 285, 283, 294, 254);
    x.closePath();
    fillStroke(x, linear(x, 310, 202, 535, 354, [[0, '#ffc757'], [0.3, '#ff9a47'], [0.68, '#ff7048'], [1, '#de4b3f']]), OUT, 12);
    // Glossy top edge.
    strokeCurve(x, [[317, 230], [342, 212], [454, 209], [535, 223]], 'rgba(255,255,255,.5)', 8);
    strokeCurve(x, [[336, 245], [360, 233], [455, 229], [511, 239]], 'rgba(255,255,255,.18)', 5);
    // Lower shaded belly.
    strokeCurve(x, [[334, 299], [372, 318], [488, 336], [538, 322]], 'rgba(145,36,43,.28)', 8);
    // Panel outline.
    x.save();
    x.translate(426, 273);
    x.rotate(-0.035);
    rrPath(x, -92, -47, 184, 92, 25);
    x.strokeStyle = 'rgba(43,33,72,.25)';
    x.lineWidth = 4.5;
    x.stroke();
    rrPath(x, -87, -42, 174, 82, 21);
    x.strokeStyle = 'rgba(255,255,255,.2)';
    x.lineWidth = 4;
    x.stroke();
    x.restore();
    // Vent slots.
    for (let i = 0; i < 3; i++) {
      rrPath(x, 337 + i * 21, 278 - i * 4.5, 12, 29, 6);
      fillStroke(x, 'rgba(43,33,72,.34)');
    }
    // Star sticker badge.
    ell(x, 491, 277, 29, 29, 0, 'rgba(43,33,72,.25)');
    ell(x, 487, 273, 29, 29, 0, '#fff2c9', OUT, 8);
    starPath(x, 487, 273, 18, 7.8, 5, -0.12);
    fillStroke(x, '#ffc73f', OUT, 4.5);
    ell(x, 478, 262, 5, 3.2, -0.6, 'rgba(255,255,255,.8)');
    // Little rivets.
    for (const [rx, ry] of [[324, 244], [534, 250], [530, 318], [342, 284]]) {
      ell(x, rx + 1, ry + 1.5, 5.2, 5.2, 0, 'rgba(43,33,72,.35)');
      ell(x, rx, ry, 5.2, 5.2, 0, '#ffe7a0', OUT, 3.5);
    }

    // Trigger and guard.
    x.strokeStyle = OUT;
    x.lineWidth = 17;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(403, 343);
    x.quadraticCurveTo(399, 366, 422, 371);
    x.stroke();
    x.strokeStyle = '#ffd24b';
    x.lineWidth = 8;
    x.beginPath();
    x.moveTo(403, 343);
    x.quadraticCurveTo(399, 366, 422, 371);
    x.stroke();
    x.strokeStyle = OUT;
    x.lineWidth = 13;
    x.beginPath();
    x.moveTo(368, 332);
    x.quadraticCurveTo(372, 396, 423, 396);
    x.quadraticCurveTo(463, 394, 459, 348);
    x.stroke();
    x.strokeStyle = '#ffcf50';
    x.lineWidth = 5;
    x.beginPath();
    x.moveTo(368, 332);
    x.quadraticCurveTo(372, 396, 423, 396);
    x.quadraticCurveTo(463, 394, 459, 348);
    x.stroke();

    // ---- Muzzle flash ----
    if (flash > 0.015) {
      const fs = 0.82 + flash * 0.24;
      x.save();
      x.translate(BLASTER_MUZZLE.x - 10, BLASTER_MUZZLE.y + 4);
      x.rotate(seed * TAU);
      starPath(x, 0, 0, 72 * fs, 27 * fs, 9, 0);
      fillStroke(x, '#ffb13d', OUT, 11);
      starPath(x, 0, 0, 54 * fs, 19 * fs, 9, 0.16);
      fillStroke(x, '#ffe66d');
      starPath(x, 0, 0, 35 * fs, 12 * fs, 9, 0.34);
      fillStroke(x, '#fffbe6');
      ell(x, 0, 0, 15 * fs, 15 * fs, 0, '#ffffff');
      // A few paint beads flying off the muzzle.
      ell(x, -30 * fs, -62 * fs, 8 * fs, 8 * fs, 0, '#63e7ff', OUT, 4);
      ell(x, 46 * fs, -48 * fs, 6 * fs, 6 * fs, 0, '#ff7bb8', OUT, 4);
      ell(x, -62 * fs, 12 * fs, 5 * fs, 5 * fs, 0, '#ffe66d', OUT, 3.5);
      x.restore();
    }
  }

  /* ======================================================================
     PUBLIC API
     ====================================================================== */
  global.DoodleArt = {
    OUT: OUT,
    createWallTextures: createWallTextures,
    createFloorTiles: createFloorTiles,
    createEnemySprites: createEnemySprites,
    createHeartSprite: makeHeartSprite,
    createProjectileSprites: createProjectileSprites,
    makeCanvas: makeCanvas,
    drawBlaster: drawBlaster,
    BLASTER_MUZZLE: BLASTER_MUZZLE,
    drawPuff: drawPuff,
    drawZippy: drawZippy,
    drawChonk: drawChonk,
    drawLobber: drawLobber,
    drawBoss: drawBoss
  };
})(window);
