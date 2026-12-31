import * as THREE from 'three';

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

function makeCanvas(width, height = width) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  return { canvas, ctx };
}

function configureTexture(canvas, {
  color = true,
  repeat = false,
  repeatX = 1,
  repeatY = 1,
  anisotropy = 4,
} = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  if (repeat && (repeatX !== 1 || repeatY !== 1)) {
    tex.repeat.set(repeatX, repeatY);
  }
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function drawPeriodicRippleNoise(ctx, size, opts) {
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const twoPi = Math.PI * 2;
  const rand = mulberry32(opts.seed || 1);
  const speckles = [];
  for (let i = 0; i < (opts.speckles || 0); i++) {
    speckles.push({
      x: rand() * size,
      y: rand() * size,
      r: 0.5 + rand() * (opts.speckleRadius || 1.2),
      a: 0.4 + rand() * 0.6,
    });
  }

  for (let y = 0; y < size; y++) {
    const ny = (y / size) * twoPi;
    for (let x = 0; x < size; x++) {
      const nx = (x / size) * twoPi;
      const w1 = Math.sin(nx * 2 + ny * 1 + Math.cos(ny * 2) * 0.65);
      const w2 = Math.cos(nx * 4 - ny * 3 + Math.sin(nx * 2) * 0.45) * 0.5;
      const w3 = Math.sin(nx * 7 + ny * 5) * 0.22;
      const w4 = Math.cos(nx * 13 - ny * 11) * 0.12;
      const grain = (Math.sin((x * 12.9898 + y * 78.233) * 0.5) * 43758.5453) % 1;
      const n = (w1 * 0.48 + w2 * 0.34 + w3 * 0.18 + w4 * 0.1) * 0.5 + 0.5;
      const fine = (Math.abs(grain) - 0.5) * (opts.grain || 0.04);
      const v = Math.max(0, Math.min(1, n + fine));

      const i = (y * size + x) * 4;
      if (opts.bump) {
        const g = Math.round(v * 255);
        data[i] = g;
        data[i + 1] = g;
        data[i + 2] = g;
        data[i + 3] = 255;
      } else {
        const baseR = opts.r0 + (opts.r1 - opts.r0) * v;
        const baseG = opts.g0 + (opts.g1 - opts.g0) * v;
        const baseB = opts.b0 + (opts.b1 - opts.b0) * v;
        data[i] = Math.round(baseR);
        data[i + 1] = Math.round(baseG);
        data[i + 2] = Math.round(baseB);
        data[i + 3] = 255;
      }
    }
  }
  ctx.putImageData(img, 0, 0);

  // Subtle crystalline snow glints
  for (const s of speckles) {
    const grad = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r);
    if (opts.bump) {
      grad.addColorStop(0, `rgba(255,255,255,${s.a * 0.65})`);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
    } else {
      grad.addColorStop(0, `rgba(255,255,255,${s.a * 0.85})`);
      grad.addColorStop(0.5, `rgba(232,244,255,${s.a * 0.35})`);
      grad.addColorStop(1, 'rgba(220,238,255,0)');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, twoPi);
    ctx.fill();
  }
}

function createSnowTextures() {
  const size = 512;
  const col = makeCanvas(size);
  drawPeriodicRippleNoise(col.ctx, size, {
    seed: 101,
    r0: 214, r1: 247,
    g0: 224, g1: 250,
    b0: 238, b1: 254,
    grain: 0.045,
    speckles: 650,
    speckleRadius: 1.5,
  });

  // Soft wind-drift sweeps (tile-safe)
  const rand = mulberry32(102);
  for (let i = 0; i < 16; i++) {
    const y = rand() * size;
    const h = 18 + rand() * 44;
    const grad = col.ctx.createLinearGradient(0, y - h, 0, y + h);
    grad.addColorStop(0, 'rgba(205,220,242,0)');
    grad.addColorStop(0.5, `rgba(255,255,255,${0.12 + rand() * 0.1})`);
    grad.addColorStop(1, 'rgba(195,214,238,0)');
    col.ctx.fillStyle = grad;
    col.ctx.fillRect(0, y - h, size, h * 2);
  }

  const bmp = makeCanvas(size);
  drawPeriodicRippleNoise(bmp.ctx, size, {
    seed: 101,
    bump: true,
    grain: 0.08,
    speckles: 500,
    speckleRadius: 1.4,
  });

  return {
    snowMap: configureTexture(col.canvas, { color: true, repeat: true }),
    snowBump: configureTexture(bmp.canvas, { color: false, repeat: true }),
  };
}

function createCobbleTextures() {
  const size = 512;
  const col = makeCanvas(size);
  const bmp = makeCanvas(size);
  const c = col.ctx;
  const b = bmp.ctx;
  const rand = mulberry32(204);

  // Frosted snow-dusted mortar bed
  c.fillStyle = '#bccad9';
  c.fillRect(0, 0, size, size);
  b.fillStyle = '#383838';
  b.fillRect(0, 0, size, size);

  // Soft mortar variation
  for (let i = 0; i < 900; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1 + rand() * 5;
    const lum = 180 + Math.floor(rand() * 55);
    c.fillStyle = `rgba(${lum},${lum + 10},${Math.min(255, lum + 20)},0.25)`;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }

  const rows = 9;
  const rowH = size / rows;
  const stonePalette = [
    [136, 127, 120],
    [118, 114, 118],
    [148, 134, 122],
    [108, 108, 116],
    [129, 121, 112],
    [152, 141, 132],
  ];

  const drawStone = (x, y, w, h, rgb, shade, tilt) => {
    const drawRounded = (ctx, fill, ox = 0, oy = 0, scale = 1) => {
      ctx.save();
      ctx.translate(x + ox, y + oy);
      ctx.rotate(tilt);
      const rw = w * scale * 0.5;
      const rh = h * scale * 0.5;
      const rad = Math.min(rw, rh) * 0.45;
      ctx.beginPath();
      ctx.moveTo(-rw + rad, -rh);
      ctx.quadraticCurveTo(0, -rh * 1.06, rw - rad, -rh);
      ctx.quadraticCurveTo(rw, -rh, rw, -rh + rad);
      ctx.quadraticCurveTo(rw * 1.05, 0, rw, rh - rad);
      ctx.quadraticCurveTo(rw, rh, rw - rad, rh);
      ctx.quadraticCurveTo(0, rh * 1.05, -rw + rad, rh);
      ctx.quadraticCurveTo(-rw, rh, -rw, rh - rad);
      ctx.quadraticCurveTo(-rw * 1.05, 0, -rw, -rh + rad);
      ctx.quadraticCurveTo(-rw, -rh, -rw + rad, -rh);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.restore();
    };

    const r = Math.min(255, Math.max(0, Math.round(rgb[0] * shade)));
    const g = Math.min(255, Math.max(0, Math.round(rgb[1] * shade)));
    const bl = Math.min(255, Math.max(0, Math.round(rgb[2] * shade)));

    drawRounded(c, `rgb(${Math.round(r * 0.65)},${Math.round(g * 0.65)},${Math.round(bl * 0.68)})`, 1.5, 2, 1.02);
    drawRounded(c, `rgb(${r},${g},${bl})`, 0, 0, 0.96);

    // Subtle warm sunlit top highlight & snow frost rim
    drawRounded(
      c,
      `rgba(240,245,252,${0.26 + rand() * 0.14})`,
      -w * 0.04,
      -h * 0.08,
      0.72
    );

    // Bump stone dome
    const bg = b.createRadialGradient(x - w * 0.08, y - h * 0.1, w * 0.04, x, y, Math.max(w, h) * 0.62);
    bg.addColorStop(0, '#f2f2f2');
    bg.addColorStop(0.7, '#b5b5b5');
    bg.addColorStop(1, '#585858');
    drawRounded(b, bg, 0, 0, 0.97);
  };

  for (let row = 0; row < rows; row++) {
    const cols = row % 2 === 0 ? 7 : 6;
    const cellW = size / cols;
    const offset = row % 2 === 0 ? 0 : cellW * 0.48;
    const cy = (row + 0.5) * rowH;

    for (let colIdx = -1; colIdx <= cols; colIdx++) {
      const cx = (colIdx + 0.5) * cellW + offset;
      const w = cellW * (0.76 + rand() * 0.13);
      const h = rowH * (0.72 + rand() * 0.14);
      const rgb = stonePalette[Math.floor(rand() * stonePalette.length)];
      const shade = 0.85 + rand() * 0.28;
      const tilt = (rand() - 0.5) * 0.14;

      drawStone(cx, cy, w, h, rgb, shade, tilt);
    }
  }

  // Light powdery snow dusting across crevices
  for (let i = 0; i < 42; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 12 + rand() * 34;
    const grad = c.createRadialGradient(x, y, 0, x, y, rad);
    grad.addColorStop(0, `rgba(235,244,254,${0.18 + rand() * 0.22})`);
    grad.addColorStop(1, 'rgba(235,244,254,0)');
    c.fillStyle = grad;
    c.beginPath();
    c.arc(x, y, rad, 0, Math.PI * 2);
    c.fill();
  }

  return {
    cobbleMap: configureTexture(col.canvas, { color: true, repeat: true }),
    cobbleBump: configureTexture(bmp.canvas, { color: false, repeat: true }),
  };
}

function createWoodLogTextures() {
  const size = 512;
  const col = makeCanvas(size);
  const bmp = makeCanvas(size);
  const c = col.ctx;
  const b = bmp.ctx;
  const rand = mulberry32(309);

  const logs = 8;
  const logH = size / logs;

  for (let i = 0; i < logs; i++) {
    const y0 = i * logH;
    const hueShift = (rand() - 0.5) * 18;
    const grad = c.createLinearGradient(0, y0, 0, y0 + logH);
    grad.addColorStop(0, `rgb(${Math.round(62 + hueShift * 0.5)},${Math.round(37 + hueShift * 0.3)},22)`);
    grad.addColorStop(0.18, `rgb(${Math.round(118 + hueShift)},${Math.round(74 + hueShift * 0.6)},42)`);
    grad.addColorStop(0.42, `rgb(${Math.round(140 + hueShift)},${Math.round(90 + hueShift * 0.6)},52)`);
    grad.addColorStop(0.76, `rgb(${Math.round(98 + hueShift * 0.8)},${Math.round(59 + hueShift * 0.5)},34)`);
    grad.addColorStop(0.95, `rgb(${Math.round(50 + hueShift * 0.4)},${Math.round(30 + hueShift * 0.3)},18)`);
    grad.addColorStop(1, '#26150c');
    c.fillStyle = grad;
    c.fillRect(0, y0, size, logH);

    // Bump cylinder rounding
    const bGrad = b.createLinearGradient(0, y0, 0, y0 + logH);
    bGrad.addColorStop(0, '#1e1e1e');
    bGrad.addColorStop(0.16, '#9c9c9c');
    bGrad.addColorStop(0.48, '#f0f0f0');
    bGrad.addColorStop(0.84, '#929292');
    bGrad.addColorStop(1, '#181818');
    b.fillStyle = bGrad;
    b.fillRect(0, y0, size, logH);

    // Fine wood grain striations
    for (let g = 0; g < 18; g++) {
      const gy = y0 + 4 + rand() * (logH - 8);
      const alpha = 0.08 + rand() * 0.14;
      c.strokeStyle = rand() > 0.3 ? `rgba(52,29,14,${alpha})` : `rgba(190,138,88,${alpha * 0.7})`;
      c.lineWidth = 0.8 + rand() * 1.4;
      c.beginPath();
      b.beginPath();
      const phase = rand() * Math.PI * 2;
      for (let x = 0; x <= size; x += 16) {
        const wy = gy + Math.sin((x / size) * Math.PI * 4 + phase) * 2.1;
        if (x === 0) {
          c.moveTo(x, wy);
          b.moveTo(x, wy);
        } else {
          c.lineTo(x, wy);
          b.lineTo(x, wy);
        }
      }
      c.stroke();

      b.strokeStyle = `rgba(40,40,40,${alpha * 0.9})`;
      b.lineWidth = 1;
      b.stroke();
    }

    // Occasional knot
    if (rand() > 0.4) {
      const kx = 40 + rand() * (size - 80);
      const ky = y0 + logH * (0.3 + rand() * 0.4);
      const krx = 7 + rand() * 8;
      const kry = 4 + rand() * 4;
      c.fillStyle = 'rgba(58,31,15,0.52)';
      c.beginPath();
      c.ellipse(kx, ky, krx, kry, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = 'rgba(84,48,24,0.35)';
      c.lineWidth = 1.4;
      c.beginPath();
      c.ellipse(kx, ky, krx * 1.5, kry * 1.5, 0, 0, Math.PI * 2);
      c.stroke();
    }

    // Tiny frost seam right between logs
    c.fillStyle = 'rgba(225,238,252,0.16)';
    c.fillRect(0, y0 + 2, size, 2.2);
  }

  return {
    woodLogMap: configureTexture(col.canvas, { color: true, repeat: true }),
    woodLogBump: configureTexture(bmp.canvas, { color: false, repeat: true }),
  };
}

function createPaintedWoodTexture(baseRgb, seed) {
  const size = 512;
  const { canvas, ctx } = makeCanvas(size);
  const rand = mulberry32(seed);
  const planks = 12;
  const plankW = size / planks;

  for (let i = 0; i < planks; i++) {
    const x0 = i * plankW;
    const shade = 0.92 + rand() * 0.16;
    const r = Math.min(255, Math.round(baseRgb[0] * shade));
    const g = Math.min(255, Math.round(baseRgb[1] * shade));
    const b = Math.min(255, Math.round(baseRgb[2] * shade));

    const grad = ctx.createLinearGradient(x0, 0, x0 + plankW, 0);
    grad.addColorStop(0, `rgb(${Math.round(r * 0.78)},${Math.round(g * 0.78)},${Math.round(b * 0.82)})`);
    grad.addColorStop(0.12, `rgb(${r},${g},${b})`);
    grad.addColorStop(0.88, `rgb(${Math.round(r * 0.95)},${Math.round(g * 0.95)},${Math.round(b * 0.96)})`);
    grad.addColorStop(1, `rgb(${Math.round(r * 0.62)},${Math.round(g * 0.62)},${Math.round(b * 0.66)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(x0, 0, plankW, size);

    // Subtle vertical wood grain brushed through paint
    for (let s = 0; s < 14; s++) {
      const gx = x0 + 3 + rand() * (plankW - 6);
      ctx.strokeStyle = rand() > 0.5
        ? `rgba(255,255,255,${0.03 + rand() * 0.05})`
        : `rgba(15,20,30,${0.05 + rand() * 0.07})`;
      ctx.lineWidth = 0.8 + rand() * 1.2;
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx + (rand() - 0.5) * 3, size);
      ctx.stroke();
    }

    // Seam shadow
    ctx.fillStyle = 'rgba(18,22,32,0.42)';
    ctx.fillRect(x0, 0, 2, size);
  }

  // Subtle frost gradient along lower edge
  const frost = ctx.createLinearGradient(0, size * 0.78, 0, size);
  frost.addColorStop(0, 'rgba(232,242,254,0)');
  frost.addColorStop(1, 'rgba(232,242,254,0.22)');
  ctx.fillStyle = frost;
  ctx.fillRect(0, size * 0.78, size, size * 0.22);

  return configureTexture(canvas, { color: true, repeat: true });
}

function createPlasterWarmTexture() {
  const size = 512;
  const { canvas, ctx } = makeCanvas(size);
  const rand = mulberry32(417);

  ctx.fillStyle = '#e7d9c2';
  ctx.fillRect(0, 0, size, size);

  // Warm troweled stucco mottling
  for (let i = 0; i < 160; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 18 + rand() * 52;
    const light = rand() > 0.45;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, light ? 'rgba(250,242,226,0.18)' : 'rgba(196,174,142,0.16)');
    grad.addColorStop(1, 'rgba(231,217,194,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine mineral grain speckles
  for (let i = 0; i < 2400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const a = 0.04 + rand() * 0.08;
    ctx.fillStyle = rand() > 0.5 ? `rgba(145,120,92,${a})` : `rgba(255,250,240,${a})`;
    ctx.fillRect(x, y, 1.8, 1.8);
  }

  // Subtle frost near base
  const frost = ctx.createLinearGradient(0, size * 0.8, 0, size);
  frost.addColorStop(0, 'rgba(234,242,252,0)');
  frost.addColorStop(1, 'rgba(228,238,250,0.22)');
  ctx.fillStyle = frost;
  ctx.fillRect(0, size * 0.8, size, size * 0.2);

  return configureTexture(canvas, { color: true, repeat: true });
}

function createStoneWallTextures() {
  const size = 512;
  const col = makeCanvas(size);
  const bmp = makeCanvas(size);
  const c = col.ctx;
  const b = bmp.ctx;
  const rand = mulberry32(503);

  c.fillStyle = '#aeb9c7';
  c.fillRect(0, 0, size, size);
  b.fillStyle = '#404040';
  b.fillRect(0, 0, size, size);

  const palette = [
    [108, 112, 122],
    [128, 122, 115],
    [96, 102, 114],
    [140, 132, 120],
    [116, 114, 108],
    [88, 92, 104],
  ];

  const rows = 8;
  const rowH = size / rows;
  for (let row = 0; row < rows; row++) {
    let x = -(rand() * 30);
    const y = row * rowH;
    while (x < size + 20) {
      const w = 52 + rand() * 58;
      const h = rowH * (0.76 + rand() * 0.14);
      const pad = 4;
      const rgb = palette[Math.floor(rand() * palette.length)];
      const shade = 0.84 + rand() * 0.28;
      const r = Math.round(rgb[0] * shade);
      const g = Math.round(rgb[1] * shade);
      const bl = Math.round(rgb[2] * shade);

      const drawPoly = (ctx, fill, dx = 0, dy = 0) => {
        const px = x + pad + dx;
        const py = y + pad + dy + (rand() - 0.5) * 2;
        const pw = w - pad * 2;
        const ph = h - pad * 2;
        const rad = 8;
        ctx.beginPath();
        ctx.moveTo(px + rad, py);
        ctx.lineTo(px + pw - rad, py);
        ctx.quadraticCurveTo(px + pw, py, px + pw, py + rad);
        ctx.lineTo(px + pw, py + ph - rad);
        ctx.quadraticCurveTo(px + pw, py + ph, px + pw - rad, py + ph);
        ctx.lineTo(px + rad, py + ph);
        ctx.quadraticCurveTo(px, py + ph, px, py + ph - rad);
        ctx.lineTo(px, py + rad);
        ctx.quadraticCurveTo(px, py, px + rad, py);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
      };

      drawPoly(c, `rgb(${Math.round(r * 0.65)},${Math.round(g * 0.65)},${Math.round(bl * 0.7)})`, 1.5, 2);
      const sGrad = c.createLinearGradient(x, y, x, y + h);
      sGrad.addColorStop(0, `rgb(${Math.min(255, r + 18)},${Math.min(255, g + 18)},${Math.min(255, bl + 20)})`);
      sGrad.addColorStop(1, `rgb(${Math.max(0, r - 18)},${Math.max(0, g - 18)},${Math.max(0, bl - 14)})`);
      drawPoly(c, sGrad);

      // Subtle frost on upper edge
      c.fillStyle = 'rgba(235,244,254,0.22)';
      c.fillRect(x + 10, y + 5, Math.max(8, w - 22), 3);

      const bg = b.createLinearGradient(x, y, x, y + h);
      bg.addColorStop(0, '#f0f0f0');
      bg.addColorStop(0.5, '#c8c8c8');
      bg.addColorStop(1, '#787878');
      drawPoly(b, bg);

      x += w;
    }
  }

  return {
    stoneWallMap: configureTexture(col.canvas, { color: true, repeat: true }),
    stoneWallBump: configureTexture(bmp.canvas, { color: false, repeat: true }),
  };
}

function createRoofShingleTextures() {
  const size = 512;
  const col = makeCanvas(size);
  const bmp = makeCanvas(size);
  const c = col.ctx;
  const b = bmp.ctx;
  const rand = mulberry32(612);

  c.fillStyle = '#2a303d';
  c.fillRect(0, 0, size, size);
  b.fillStyle = '#303030';
  b.fillRect(0, 0, size, size);

  const rows = 12;
  const cols = 10;
  const rowH = size / rows;
  const colW = size / cols;

  for (let row = 0; row < rows; row++) {
    const offset = row % 2 === 0 ? 0 : colW * 0.5;
    const y = row * rowH;

    for (let colIdx = -1; colIdx <= cols; colIdx++) {
      const x = colIdx * colW + offset;
      const shade = 0.84 + rand() * 0.34;
      const warm = rand() > 0.5;
      const r = Math.round((warm ? 64 : 52) * shade);
      const g = Math.round((warm ? 58 : 58) * shade);
      const bl = Math.round((warm ? 64 : 74) * shade);

      const drawTile = (ctx, fill, dy = 0) => {
        ctx.beginPath();
        ctx.moveTo(x + 1.5, y - 3 + dy);
        ctx.lineTo(x + colW - 1.5, y - 3 + dy);
        ctx.lineTo(x + colW - 1.5, y + rowH * 0.65 + dy);
        ctx.quadraticCurveTo(x + colW * 0.5, y + rowH * 1.12 + dy, x + 1.5, y + rowH * 0.65 + dy);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
      };

      drawTile(c, 'rgba(14,18,28,0.6)', 3.5);
      const grad = c.createLinearGradient(x, y, x, y + rowH);
      grad.addColorStop(0, `rgb(${Math.max(0, r - 12)},${Math.max(0, g - 12)},${Math.max(0, bl - 10)})`);
      grad.addColorStop(0.75, `rgb(${r},${g},${bl})`);
      grad.addColorStop(1, `rgb(${Math.min(255, r + 24)},${Math.min(255, g + 26)},${Math.min(255, bl + 32)})`);
      drawTile(c, grad);

      // Tiny frost lip on shingle curve
      c.strokeStyle = `rgba(220,235,252,${0.12 + rand() * 0.16})`;
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(x + 5, y + rowH * 0.66);
      c.quadraticCurveTo(x + colW * 0.5, y + rowH * 1.07, x + colW - 5, y + rowH * 0.66);
      c.stroke();

      const bg = b.createLinearGradient(x, y, x, y + rowH);
      bg.addColorStop(0, '#505050');
      bg.addColorStop(0.85, '#dcdcdc');
      bg.addColorStop(1, '#ffffff');
      drawTile(b, bg);
    }
  }

  return {
    roofShingleMap: configureTexture(col.canvas, { color: true, repeat: true }),
    roofShingleBump: configureTexture(bmp.canvas, { color: false, repeat: true }),
  };
}

function createWindowTexture(variant = 0) {
  const size = 512;
  const { canvas, ctx } = makeCanvas(size);

  // Outer warm radiant room glow
  const bg = ctx.createRadialGradient(
    size * 0.5, size * 0.58, size * 0.04,
    size * 0.5, size * 0.52, size * 0.68
  );
  if (variant === 0) {
    bg.addColorStop(0, '#fffbe6');
    bg.addColorStop(0.28, '#ffe08b');
    bg.addColorStop(0.62, '#f59f3c');
    bg.addColorStop(0.92, '#b95c1d');
    bg.addColorStop(1, '#6f3210');
  } else {
    bg.addColorStop(0, '#fff7dc');
    bg.addColorStop(0.32, '#ffd67a');
    bg.addColorStop(0.66, '#eb8d32');
    bg.addColorStop(0.94, '#a64d19');
    bg.addColorStop(1, '#5d270c');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Subtle cozy interior glow silhouettes
  if (variant === 0) {
    // Mini glowing Christmas tree silhouette in lower-right pane
    ctx.save();
    ctx.fillStyle = 'rgba(110, 52, 22, 0.34)';
    const tx = size * 0.68;
    const ty = size * 0.92;
    const tiers = [
      [0, -220, 48, 86],
      [0, -162, 68, 92],
      [0, -100, 86, 98],
    ];
    for (const [dx, dy, hw, h] of tiers) {
      ctx.beginPath();
      ctx.moveTo(tx + dx, ty + dy);
      ctx.lineTo(tx + dx - hw, ty + dy + h);
      ctx.lineTo(tx + dx + hw, ty + dy + h);
      ctx.closePath();
      ctx.fill();
    }
    // Tiny tree lights
    const lights = [
      [0, -206], [-18, -168], [22, -148], [-32, -110], [12, -98], [40, -68], [-42, -55], [0, -45],
    ];
    for (const [lx, ly] of lights) {
      const lg = ctx.createRadialGradient(tx + lx, ty + ly, 0, tx + lx, ty + ly, 16);
      lg.addColorStop(0, 'rgba(255,252,220,0.95)');
      lg.addColorStop(1, 'rgba(255,200,90,0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(tx + lx, ty + ly, 16, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Warm candle on sill (left pane)
    const cx = size * 0.28;
    const cy = size * 0.84;
    ctx.fillStyle = 'rgba(120, 62, 26, 0.42)';
    ctx.fillRect(cx - 10, cy, 20, 60);
    const flame = ctx.createRadialGradient(cx, cy - 10, 0, cx, cy - 10, 32);
    flame.addColorStop(0, 'rgba(255,255,240,1)');
    flame.addColorStop(0.3, 'rgba(255,222,120,0.85)');
    flame.addColorStop(1, 'rgba(255,160,50,0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.arc(cx, cy - 10, 32, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Cozy warm sconce glow + subtle hanging star ornament
    const sx = size * 0.5;
    const sy = size * 0.38;
    ctx.strokeStyle = 'rgba(110, 50, 18, 0.42)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx, sy);
    ctx.stroke();

    const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, 48);
    sg.addColorStop(0, '#fffef0');
    sg.addColorStop(0.35, 'rgba(255,224,132,0.92)');
    sg.addColorStop(1, 'rgba(255,165,60,0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(sx, sy, 48, 0, Math.PI * 2);
    ctx.fill();

    // Small 5-point star silhouette glow
    ctx.fillStyle = '#fff9d6';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const ang = (i * Math.PI) / 5 - Math.PI / 2;
      const rad = i % 2 === 0 ? 22 : 9;
      const px = sx + Math.cos(ang) * rad;
      const py = sy + Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }

  // Cozy draped curtains flanking sides
  ctx.fillStyle = variant === 0 ? 'rgba(104, 38, 22, 0.52)' : 'rgba(92, 42, 24, 0.46)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(size * 0.24, 0);
  ctx.quadraticCurveTo(size * 0.14, size * 0.48, size * 0.09, size);
  ctx.lineTo(0, size);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(size, 0);
  ctx.lineTo(size * 0.76, 0);
  ctx.quadraticCurveTo(size * 0.86, size * 0.48, size * 0.91, size);
  ctx.lineTo(size, size);
  ctx.closePath();
  ctx.fill();

  // Frosted lacy ice crystals in corners
  const frostCorners = [
    [0, 0], [size, 0], [0, size], [size, size],
  ];
  for (const [fx, fy] of frostCorners) {
    const fg = ctx.createRadialGradient(fx, fy, 0, fx, fy, size * 0.28);
    fg.addColorStop(0, 'rgba(232,244,255,0.58)');
    fg.addColorStop(0.45, 'rgba(220,236,252,0.18)');
    fg.addColorStop(1, 'rgba(220,236,252,0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(fx, fy, size * 0.28, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp dark-walnut wooden frame & mullions
  const frame = 26;
  ctx.fillStyle = '#2d1b12';
  ctx.fillRect(0, 0, size, frame);
  ctx.fillRect(0, size - frame, size, frame);
  ctx.fillRect(0, 0, frame, size);
  ctx.fillRect(size - frame, 0, frame, size);

  // Inner mullions
  ctx.fillStyle = '#331f14';
  const mulW = 16;
  ctx.fillRect(size * 0.5 - mulW * 0.5, 0, mulW, size);
  if (variant === 0) {
    ctx.fillRect(0, size * 0.36 - mulW * 0.45, size, mulW * 0.9);
    ctx.fillRect(0, size * 0.69 - mulW * 0.45, size, mulW * 0.9);
  } else {
    ctx.fillRect(0, size * 0.5 - mulW * 0.45, size, mulW * 0.9);
    // Cute arch hint at top
    ctx.strokeStyle = '#331f14';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(size * 0.5, size * 0.52, size * 0.46, Math.PI, 0);
    ctx.stroke();
  }

  return configureTexture(canvas, { color: true, repeat: false });
}

function createWoodDarkTexture() {
  const size = 512;
  const { canvas, ctx } = makeCanvas(size);
  const rand = mulberry32(721);

  const base = ctx.createLinearGradient(0, 0, 0, size);
  base.addColorStop(0, '#3d2417');
  base.addColorStop(0.5, '#2d190f');
  base.addColorStop(1, '#3b2215');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  // Polished dark walnut grain waves
  for (let i = 0; i < 140; i++) {
    const y = rand() * size;
    const isLight = rand() > 0.62;
    ctx.strokeStyle = isLight
      ? `rgba(116,74,46,${0.08 + rand() * 0.14})`
      : `rgba(16,8,4,${0.18 + rand() * 0.25})`;
    ctx.lineWidth = 0.9 + rand() * 2.4;
    ctx.beginPath();
    const phase = rand() * Math.PI * 2;
    const amp = 1.5 + rand() * 4.5;
    for (let x = 0; x <= size; x += 24) {
      const wy = y + Math.sin((x / size) * Math.PI * 2 + phase) * amp;
      if (x === 0) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.stroke();
  }

  return configureTexture(canvas, { color: true, repeat: true });
}

function createBrassTexture() {
  const size = 512;
  const { canvas, ctx } = makeCanvas(size);
  const rand = mulberry32(811);

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#a67f36');
  grad.addColorStop(0.28, '#e3be6d');
  grad.addColorStop(0.52, '#c89c45');
  grad.addColorStop(0.76, '#f0cf82');
  grad.addColorStop(1, '#8c6626');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Fine brushed satin lines
  for (let i = 0; i < 420; i++) {
    const y = rand() * size;
    ctx.strokeStyle = rand() > 0.5
      ? `rgba(255,244,200,${0.04 + rand() * 0.08})`
      : `rgba(74,50,16,${0.05 + rand() * 0.08})`;
    ctx.lineWidth = 0.8 + rand() * 1.2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }

  return configureTexture(canvas, { color: true, repeat: true });
}

function drawSnowflakeGlyph(ctx, cx, cy, r, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.5, r * 0.09);
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -r);
    ctx.moveTo(0, -r * 0.56);
    ctx.lineTo(-r * 0.24, -r * 0.78);
    ctx.moveTo(0, -r * 0.56);
    ctx.lineTo(r * 0.24, -r * 0.78);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function createPlaque2027Texture() {
  const w = 1024;
  const h = 320;
  const { canvas, ctx } = makeCanvas(w, h);

  // Outer antique brass bezel frame
  const bezel = ctx.createLinearGradient(0, 0, w, h);
  bezel.addColorStop(0, '#c89b44');
  bezel.addColorStop(0.3, '#f7da92');
  bezel.addColorStop(0.6, '#b78731');
  bezel.addColorStop(0.85, '#f0ce7f');
  bezel.addColorStop(1, '#8c6422');
  ctx.fillStyle = bezel;
  ctx.fillRect(0, 0, w, h);

  // Recessed dark bronze-obsidian nameplate
  const pad = 18;
  const plateGrad = ctx.createRadialGradient(w * 0.5, h * 0.44, 40, w * 0.5, h * 0.5, w * 0.55);
  plateGrad.addColorStop(0, '#2a221c');
  plateGrad.addColorStop(0.65, '#171412');
  plateGrad.addColorStop(1, '#0e0c0a');
  ctx.fillStyle = plateGrad;
  ctx.fillRect(pad, pad, w - pad * 2, h - pad * 2);

  // Delicate inner double gold filigree border
  ctx.strokeStyle = '#e5be6d';
  ctx.lineWidth = 4;
  ctx.strokeRect(pad + 12, pad + 12, w - (pad + 12) * 2, h - (pad + 12) * 2);
  ctx.strokeStyle = 'rgba(232, 192, 108, 0.55)';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(pad + 22, pad + 22, w - (pad + 22) * 2, h - (pad + 22) * 2);

  // Corner ornamental snowflakes & rivets
  const corners = [
    [76, 76], [w - 76, 76], [76, h - 76], [w - 76, h - 76],
  ];
  for (const [cx, cy] of corners) {
    drawSnowflakeGlyph(ctx, cx, cy, 18, 'rgba(238, 200, 118, 0.72)');
  }

  // Side ornamental flourishes
  const drawFlourish = (dir) => {
    ctx.save();
    ctx.translate(w * 0.5 + dir * 270, h * 0.52);
    ctx.scale(dir, 1);
    ctx.strokeStyle = '#e8c474';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(36, -18, 72, -16, 108, 0);
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(36, 18, 72, 16, 108, 0);
    ctx.stroke();

    // Diamond accent
    ctx.fillStyle = '#f5d88f';
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.lineTo(0, -10);
    ctx.lineTo(14, 0);
    ctx.lineTo(0, 10);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
  drawFlourish(-1);
  drawFlourish(1);

  // Engraved golden typography: 2027
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Soft engraved drop shadow
  ctx.font = '700 176px Georgia, "Times New Roman", serif';
  ctx.fillStyle = 'rgba(0,0,0,0.85)';
  ctx.fillText('2027', w * 0.5 + 3, h * 0.545 + 4);

  // Metallic gold-leaf text gradient
  const goldText = ctx.createLinearGradient(0, h * 0.22, 0, h * 0.8);
  goldText.addColorStop(0, '#fff2c7');
  goldText.addColorStop(0.32, '#f1cb72');
  goldText.addColorStop(0.55, '#c79538');
  goldText.addColorStop(0.8, '#f8de9c');
  goldText.addColorStop(1, '#b8852b');
  ctx.fillStyle = goldText;
  ctx.fillText('2027', w * 0.5, h * 0.545);

  return configureTexture(canvas, { color: true, repeat: false });
}

function createGiftWrapMaps() {
  const size = 256;

  // 1. Crimson + gold stripes
  const g1 = makeCanvas(size);
  g1.ctx.fillStyle = '#8f1b2b';
  g1.ctx.fillRect(0, 0, size, size);
  g1.ctx.save();
  g1.ctx.translate(size * 0.5, size * 0.5);
  g1.ctx.rotate(-Math.PI / 4);
  for (let i = -size; i < size; i += 32) {
    g1.ctx.fillStyle = '#e6c166';
    g1.ctx.fillRect(i, -size, 8, size * 2);
    g1.ctx.fillStyle = 'rgba(255,235,175,0.45)';
    g1.ctx.fillRect(i + 12, -size, 3, size * 2);
  }
  g1.ctx.restore();

  // 2. Emerald + gold stars
  const g2 = makeCanvas(size);
  g2.ctx.fillStyle = '#15543e';
  g2.ctx.fillRect(0, 0, size, size);
  const rand2 = mulberry32(902);
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const sx = (col + (row % 2 ? 0.72 : 0.28)) * (size / 4);
      const sy = (row + 0.5) * (size / 4);
      g2.ctx.save();
      g2.ctx.translate(sx, sy);
      g2.ctx.rotate(rand2() * 0.4);
      g2.ctx.fillStyle = '#f2ce75';
      g2.ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const ang = (i * Math.PI) / 5 - Math.PI / 2;
        const rad = i % 2 === 0 ? 12 : 4.5;
        if (i === 0) g2.ctx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
        else g2.ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
      }
      g2.ctx.closePath();
      g2.ctx.fill();
      g2.ctx.restore();
    }
  }
  for (let i = 0; i < 40; i++) {
    g2.ctx.fillStyle = 'rgba(252,226,148,0.6)';
    g2.ctx.beginPath();
    g2.ctx.arc(rand2() * size, rand2() * size, 1.5 + rand2() * 1.8, 0, Math.PI * 2);
    g2.ctx.fill();
  }

  // 3. Royal blue + silver snowflakes
  const g3 = makeCanvas(size);
  g3.ctx.fillStyle = '#1a3668';
  g3.ctx.fillRect(0, 0, size, size);
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const sx = (col + (row % 2 ? 0.5 : 0.08)) * (size / 3) + 22;
      const sy = (row + 0.5) * (size / 3);
      drawSnowflakeGlyph(g3.ctx, sx, sy, 18, 'rgba(222,236,255,0.88)');
    }
  }
  drawSnowflakeGlyph(g3.ctx, size * 0.16, size * 0.22, 10, 'rgba(255,255,255,0.55)');
  drawSnowflakeGlyph(g3.ctx, size * 0.84, size * 0.78, 10, 'rgba(255,255,255,0.55)');

  // 4. Cream + burgundy plaid
  const g4 = makeCanvas(size);
  g4.ctx.fillStyle = '#efe5d4';
  g4.ctx.fillRect(0, 0, size, size);
  const drawBands = (vertical) => {
    const positions = [0, 128];
    for (const p of positions) {
      g4.ctx.fillStyle = 'rgba(130, 26, 40, 0.58)';
      if (vertical) g4.ctx.fillRect(p, 0, 28, size);
      else g4.ctx.fillRect(0, p, size, 28);

      g4.ctx.fillStyle = 'rgba(186, 146, 62, 0.72)';
      if (vertical) g4.ctx.fillRect(p + 62, 0, 5, size);
      else g4.ctx.fillRect(0, p + 62, size, 5);

      g4.ctx.fillStyle = 'rgba(30, 74, 54, 0.35)';
      if (vertical) g4.ctx.fillRect(p + 34, 0, 8, size);
      else g4.ctx.fillRect(0, p + 34, size, 8);
    }
  };
  drawBands(false);
  drawBands(true);

  return [
    configureTexture(g1.canvas, { color: true, repeat: true }),
    configureTexture(g2.canvas, { color: true, repeat: true }),
    configureTexture(g3.canvas, { color: true, repeat: true }),
    configureTexture(g4.canvas, { color: true, repeat: true }),
  ];
}

function createIceTextures() {
  const size = 512;
  const col = makeCanvas(size);
  const bmp = makeCanvas(size);
  const c = col.ctx;
  const b = bmp.ctx;
  const rand = mulberry32(1013);

  // Deep translucent arctic cyan-midnight gradient
  const grad = c.createRadialGradient(size * 0.48, size * 0.5, size * 0.04, size * 0.5, size * 0.5, size * 0.54);
  grad.addColorStop(0, '#5a9bc4');
  grad.addColorStop(0.42, '#3d749f');
  grad.addColorStop(0.76, '#6ea4c6');
  grad.addColorStop(0.92, '#b9daf0');
  grad.addColorStop(1, '#dcebf7');
  c.fillStyle = grad;
  c.fillRect(0, 0, size, size);

  b.fillStyle = '#808080';
  b.fillRect(0, 0, size, size);

  // Soft swirling frost clouds under the surface
  for (let i = 0; i < 42; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 24 + rand() * 80;
    const fg = c.createRadialGradient(x, y, 0, x, y, r);
    fg.addColorStop(0, `rgba(218,240,255,${0.12 + rand() * 0.16})`);
    fg.addColorStop(1, 'rgba(180,220,248,0)');
    c.fillStyle = fg;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }

  // Graceful ice-skating arcs & crystalline frost swirls
  for (let i = 0; i < 28; i++) {
    const cx = size * (0.2 + rand() * 0.6);
    const cy = size * (0.2 + rand() * 0.6);
    const rad = 24 + rand() * 120;
    const a0 = rand() * Math.PI * 2;
    const a1 = a0 + 0.5 + rand() * 1.4;
    c.strokeStyle = `rgba(232,247,255,${0.16 + rand() * 0.22})`;
    c.lineWidth = 0.8 + rand() * 1.4;
    c.beginPath();
    c.arc(cx, cy, rad, a0, a1);
    c.stroke();

    b.strokeStyle = 'rgba(215,215,215,0.45)';
    b.lineWidth = 1.2;
    b.beginPath();
    b.arc(cx, cy, rad, a0, a1);
    b.stroke();
  }

  // Delicate hairline cracks radiating subtly
  for (let i = 0; i < 14; i++) {
    let px = size * (0.15 + rand() * 0.7);
    let py = size * (0.15 + rand() * 0.7);
    let ang = rand() * Math.PI * 2;
    c.strokeStyle = `rgba(235,248,255,${0.28 + rand() * 0.24})`;
    c.lineWidth = 0.9;
    b.strokeStyle = 'rgba(255,255,255,0.75)';
    b.lineWidth = 1.3;
    c.beginPath();
    b.beginPath();
    c.moveTo(px, py);
    b.moveTo(px, py);
    const steps = 4 + Math.floor(rand() * 5);
    for (let s = 0; s < steps; s++) {
      ang += (rand() - 0.5) * 0.65;
      const len = 14 + rand() * 28;
      px += Math.cos(ang) * len;
      py += Math.sin(ang) * len;
      c.lineTo(px, py);
      b.lineTo(px, py);
    }
    c.stroke();
    b.stroke();
  }

  return {
    iceMap: configureTexture(col.canvas, { color: true, repeat: false }),
    iceBump: configureTexture(bmp.canvas, { color: false, repeat: false }),
  };
}

function createSoftGlowSprite() {
  const size = 256;
  const { canvas, ctx } = makeCanvas(size);
  const half = size * 0.5;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.14, 'rgba(255,250,238,0.88)');
  grad.addColorStop(0.32, 'rgba(255,235,198,0.45)');
  grad.addColorStop(0.58, 'rgba(255,218,162,0.14)');
  grad.addColorStop(0.82, 'rgba(255,210,150,0.03)');
  grad.addColorStop(1, 'rgba(255,210,150,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return configureTexture(canvas, { color: true, repeat: false });
}

function createSnowflakeSprite() {
  const size = 128;
  const { canvas, ctx } = makeCanvas(size);
  const half = size * 0.5;

  // Soft bokeh halo
  const halo = ctx.createRadialGradient(half, half, 0, half, half, half * 0.92);
  halo.addColorStop(0, 'rgba(255,255,255,0.98)');
  halo.addColorStop(0.28, 'rgba(236,246,255,0.68)');
  halo.addColorStop(0.62, 'rgba(210,232,255,0.18)');
  halo.addColorStop(1, 'rgba(210,232,255,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  // Delicate feathered 6-pointed star arms
  ctx.save();
  ctx.translate(half, half);
  ctx.strokeStyle = 'rgba(255,255,255,0.82)';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -half * 0.68);
    ctx.moveTo(0, -half * 0.36);
    ctx.lineTo(-half * 0.16, -half * 0.52);
    ctx.moveTo(0, -half * 0.36);
    ctx.lineTo(half * 0.16, -half * 0.52);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  return configureTexture(canvas, { color: true, repeat: false });
}

function createSmokeSprite() {
  const size = 128;
  const { canvas, ctx } = makeCanvas(size);
  const puffs = [
    [64, 64, 48, 0.52],
    [48, 56, 36, 0.36],
    [80, 58, 34, 0.32],
    [62, 46, 34, 0.32],
    [54, 78, 30, 0.24],
    [76, 76, 28, 0.22],
  ];
  for (const [px, py, rad, a] of puffs) {
    const grad = ctx.createRadialGradient(px, py, 0, px, py, rad);
    grad.addColorStop(0, `rgba(222,232,248,${a})`);
    grad.addColorStop(0.55, `rgba(196,212,236,${a * 0.45})`);
    grad.addColorStop(1, 'rgba(180,198,224,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  return configureTexture(canvas, { color: true, repeat: false });
}

function createSignpostTexture() {
  const w = 512;
  const h = 192;
  const { canvas, ctx } = makeCanvas(w, h);
  const rand = mulberry32(1227);

  // Dark carved alpine timber plank
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#5a3822');
  bg.addColorStop(0.5, '#422616');
  bg.addColorStop(1, '#2f1a0e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Horizontal grain lines
  for (let i = 0; i < 42; i++) {
    const y = rand() * h;
    ctx.strokeStyle = rand() > 0.5 ? 'rgba(130,84,48,0.22)' : 'rgba(20,10,4,0.3)';
    ctx.lineWidth = 1 + rand() * 1.6;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y + (rand() - 0.5) * 6);
    ctx.stroke();
  }

  // Carved warm border
  ctx.strokeStyle = '#d9b15e';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, w - 28, h - 28);

  // Side snowflakes
  drawSnowflakeGlyph(ctx, 74, h * 0.52, 22, 'rgba(235,244,255,0.82)');
  drawSnowflakeGlyph(ctx, w - 74, h * 0.52, 22, 'rgba(235,244,255,0.82)');

  // Warm cream-gold lettering: 2027
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 112px Georgia, "Times New Roman", serif';
  ctx.fillStyle = 'rgba(18,8,2,0.75)';
  ctx.fillText('2027', w * 0.5 + 3, h * 0.55 + 3);
  ctx.fillStyle = '#fae2a6';
  ctx.fillText('2027', w * 0.5, h * 0.55);

  return configureTexture(canvas, { color: true, repeat: false });
}

export function createTextures() {
  const { snowMap, snowBump } = createSnowTextures();
  const { cobbleMap, cobbleBump } = createCobbleTextures();
  const { woodLogMap, woodLogBump } = createWoodLogTextures();
  const paintedWoodBlueMap = createPaintedWoodTexture([96, 128, 158], 350);
  const paintedWoodRedMap = createPaintedWoodTexture([148, 48, 48], 360);
  const plasterWarmMap = createPlasterWarmTexture();
  const { stoneWallMap, stoneWallBump } = createStoneWallTextures();
  const { roofShingleMap, roofShingleBump } = createRoofShingleTextures();
  const windowWarmMap = createWindowTexture(0);
  const windowWarmAltMap = createWindowTexture(1);
  const woodDarkMap = createWoodDarkTexture();
  const brassMap = createBrassTexture();
  const plaque2027Map = createPlaque2027Texture();
  const giftWrapMaps = createGiftWrapMaps();
  const { iceMap, iceBump } = createIceTextures();
  const softGlowSprite = createSoftGlowSprite();
  const snowflakeSprite = createSnowflakeSprite();
  const smokeSprite = createSmokeSprite();
  const signpostMap = createSignpostTexture();

  const textures = {
    snowMap,
    snowBump,
    cobbleMap,
    cobbleBump,
    woodLogMap,
    woodLogBump,
    paintedWoodBlueMap,
    paintedWoodRedMap,
    plasterWarmMap,
    stoneWallMap,
    stoneWallBump,
    roofShingleMap,
    roofShingleBump,
    windowWarmMap,
    windowWarmAltMap,
    woodDarkMap,
    brassMap,
    plaque2027Map,
    giftWrapMaps,
    iceMap,
    iceBump,
    softGlowSprite,
    snowflakeSprite,
    smokeSprite,
    signpostMap,
    dispose() {
      const seen = new Set();
      for (const value of Object.values(textures)) {
        if (value && typeof value.dispose === 'function' && !seen.has(value)) {
          seen.add(value);
          value.dispose();
        } else if (Array.isArray(value)) {
          for (const item of value) {
            if (item && typeof item.dispose === 'function' && !seen.has(item)) {
              seen.add(item);
              item.dispose();
            }
          }
        }
      }
    },
  };

  return textures;
}
